import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  gluedBrandRest,
  isPendingBareModel,
  isPendingModel,
  PENDING_MODELS,
  stripModelIdentityTokens,
} from './pending-models.mjs';

test('the held ten match however spelled', () => {
  assert.equal(PENDING_MODELS.length, 10);
  for (const [make, model] of PENDING_MODELS) {
    assert.equal(isPendingModel(make, model), true, `${make} ${model}`);
    assert.equal(isPendingModel(make.toUpperCase(), model.replace('-', ' ')), true);
  }
  assert.equal(isPendingModel('Chevrolet', 'Chevrolet Optra'), true);
  assert.equal(isPendingModel('Daihatsu Motor Corporation', 'ErgaJ'), true);
  assert.equal(isPendingModel('Chevrolet', 'Cruze'), false);
  assert.equal(isPendingModel('Mitsubishi', 'Outlander'), false);
  assert.equal(isPendingModel('Toyota', 'Corolla'), false);
});

test('trim or year folded into the model field still holds', () => {
  assert.equal(isPendingModel('Chevrolet', 'Optra LS', 'LS'), true);
  assert.equal(isPendingModel('Mitsubishi', 'ASX 2024'), true);
  assert.equal(isPendingModel('Bentley', 'Continental GT'), true);
  /* Any suffix holds until the export resolves the model: a longer
     folded name is not proof of a distinct model. */
  assert.equal(isPendingModel('Chevrolet', 'Optra Sedan Deluxe', 'Sedan'), true);
});

test('Ram Trucks is Ram, not a second brand escaping the hold', () => {
  assert.equal(isPendingModel('Ram Trucks', 'Van'), true);
  assert.equal(isPendingModel('Ram Trucks', 'Ram Van'), true);
  assert.equal(isPendingModel('Ram Trucks', '1500'), false);
});

test('suffix, body variant and brand alias do not release a held model', () => {
  assert.equal(isPendingModel('Chevrolet', 'Optra LS', 'LT'), true);
  assert.equal(isPendingModel('Chevrolet', 'Optra Magnum'), true);
  assert.equal(isPendingModel('Chevrolet', 'Optra Sedan'), true);
  assert.equal(isPendingModel('Chevy', 'Optra'), true);
  assert.equal(isPendingModel('VW', 'Golf'), false);
  assert.equal(isPendingModel('Toyota', 'Corolla'), false);
});

test('a suffix glued on without a separator still holds', () => {
  assert.equal(isPendingModel('Chevrolet', 'OptraLS'), true);
  assert.equal(isPendingModel('Mitsubishi', 'ASX2024'), true);
  assert.equal(isPendingModel('Bentley', 'ContinentalGT'), true);
  assert.equal(isPendingModel('Daihatsu', 'BoonX'), true);
  assert.equal(isPendingModel('Mitsubishi', 'ColtPlus'), true);
});

test('Arabic spelling holds, paired with its brand', () => {
  assert.equal(isPendingModel('Chevrolet', 'أوبترا'), true);
  assert.equal(isPendingModel('شيفروليه', 'أوبترا LS'), true);
  assert.equal(isPendingModel('Chevrolet', 'أوبترا 2024'), true);
  assert.equal(isPendingModel('Daihatsu', 'بون 2024'), true);
  assert.equal(isPendingModel('Ram', 'فان 1500'), true);
  /* Another brand carrying the same Arabic word is not the held model. */
  assert.equal(isPendingModel('Toyota', 'فان'), false);
  assert.equal(isPendingModel('Hyundai', 'بون'), false);
  assert.equal(isPendingModel('Hyundai', 'كولت'), false);
});

test('brand prefix in alias, Arabic or glued spelling still holds', () => {
  assert.equal(isPendingModel('Chevrolet', 'Chevy Optra'), true);
  assert.equal(isPendingModel('Chevy', 'Chevrolet Optra'), true);
  assert.equal(isPendingModel('Chevrolet', 'ChevroletOptra'), true);
  assert.equal(isPendingModel('Chevrolet', 'ChevyOptra'), true);
  assert.equal(isPendingModel('Chevrolet', 'شيفروليه أوبترا'), true);
  assert.equal(isPendingModel('Ram', 'RamVan'), true);
  /* Arabic brand with a Latin model name is the same pairing. */
  assert.equal(isPendingModel('شيفروليه', 'Optra'), true);
  /* Glued stripping is held-name-only: no general collapse. */
  assert.equal(isPendingModel('Ram', 'Rampage'), false);
  assert.equal(isPendingModel('Chevrolet', 'Cruze'), false);
});

test('a brandless glued brand+held name still holds in the pool', () => {
  assert.equal(isPendingBareModel('ChevroletOptra'), true);
  assert.equal(isPendingBareModel('ChevyOptra'), true);
  assert.equal(isPendingBareModel('RamVan'), true);
  assert.equal(isPendingBareModel('شيفروليهأوبترا'), true);
  assert.equal(isPendingBareModel('ChevroletCruze'), false);
  assert.equal(isPendingBareModel('RamRampage'), false);
});

test('glued brand rest strips only long brand spellings', () => {
  assert.equal(gluedBrandRest('chevroletcruze', 'Chevrolet'), 'cruze');
  assert.equal(gluedBrandRest('chevycruze', 'Chevrolet'), 'cruze');
  assert.equal(gluedBrandRest('toyotacorolla', 'Toyota'), 'corolla');
  assert.equal(gluedBrandRest('mg5', 'MG'), '');
  assert.equal(gluedBrandRest('rampage', 'Ram'), '');
  assert.equal(gluedBrandRest('cruze', 'Chevrolet'), '');
});

test('second held model per brand holds in Arabic, longest brand spelling strips', () => {
  assert.equal(isPendingBareModel('دايهاتسو ارجا جي'), true);
  assert.equal(isPendingBareModel('ميتسوبيشيكولت'), true);
  assert.equal(gluedBrandRest('mercedesbenzglc', 'Mercedes'), 'glc');
  assert.equal(gluedBrandRest('شيفروليهكورولا', 'Chevrolet'), 'كورولا');
  assert.equal(gluedBrandRest('كورولا', 'Chevrolet'), '');
});

test('field boundaries do not release a held model', () => {
  /* Full held name inside the model field under another brand, inside
     the brand field, or split between model and trim. */
  assert.equal(isPendingModel('Toyota', 'Chevrolet Optra'), true);
  assert.equal(isPendingModel('Toyota', 'Chevy Optra'), true);
  assert.equal(isPendingModel('Ram Van', '1500'), true);
  assert.equal(isPendingModel('Daihatsu', 'Erga', 'J'), true);
  assert.equal(isPendingModel('شيفروليهأوبترا', 'LS'), true);
  /* The bare model word under an explicit other brand stays free. */
  assert.equal(isPendingModel('Toyota', 'Optra'), false);
  assert.equal(isPendingModel('Daihatsu', 'Erga', 'K'), false);
  assert.equal(isPendingModel('Ram', '1500'), false);
});

test('parent-company brand prefix and qualifier prefix stay held', () => {
  assert.equal(isPendingModel('Dodge Ram', 'Van'), true);
  assert.equal(isPendingModel('GM Chevrolet', 'Optra'), true);
  assert.equal(isPendingModel('DodgeRam', 'Van'), true);
  assert.equal(isPendingModel('Chevrolet', 'New Optra'), true);
  assert.equal(isPendingModel('Chevrolet', '2024 Optra'), true);
  assert.equal(isPendingModel('Chevrolet', 'NewOptra'), true);
  assert.equal(isPendingModel('Ram', 'Rampage'), false);
  assert.equal(isPendingModel('Toyota', 'Van'), false);
});

test('article, homoglyph and parent-suffix spellings stay held', () => {
  assert.equal(isPendingModel('Chevrolet', 'The Optra'), true);
  assert.equal(isPendingModel('Chevrolet', 'الاوبترا'), true);
  assert.equal(isPendingModel('Chevrolet', 'Оptra'), true);
  assert.equal(isPendingModel('Chevrolet GM', 'Optra'), true);
});

test('trim/qualifier prefix, leet and Arabic spelling variants stay held', () => {
  assert.equal(isPendingModel('Chevrolet', 'LS Optra', 'LS'), true);
  assert.equal(isPendingModel('Chevrolet', 'Classic Optra'), true);
  assert.equal(isPendingModel('Bentley', 'GT Continental', 'GT'), true);
  assert.equal(isPendingModel('Daihatsu', 'J Erga', 'J'), true);
  assert.equal(isPendingModel('Chevrolet', '0ptra'), true);
  assert.equal(isPendingModel('Chevrolet', 'Optгa'), true);
  assert.equal(isPendingModel('شيفروليت', 'Optra'), true);
  assert.equal(isPendingModel('متسوبيشي', 'ASX'), true);
  assert.equal(isPendingModel('Chevrolet', 'جديد أوبترا'), true);
  assert.equal(isPendingModel('Chevrolet', 'كلاسيك أوبترا'), true);
  assert.equal(isPendingModel('Chevrolet', 'أوبتيرا'), true);
  assert.equal(isPendingBareModel('LS Optra'), true);
  assert.equal(isPendingModel('Toyota', 'Optra'), false);
  assert.equal(isPendingModel('Ram', 'Rampage'), false);
});

test('small-caps, digit-lookalike and Persian spellings stay held', () => {
  assert.equal(isPendingModel('Chevrolet', 'ᴏᴘᴛʀᴀ'), true);
  assert.equal(isPendingModel('Mitsubishi', 'ᴄᴏʟᴛ'), true);
  assert.equal(isPendingBareModel('ᴏᴘᴛʀᴀ'), true);
  assert.equal(isPendingModel('Mitsubishi', 'Co1t'), true);
  assert.equal(isPendingModel('Chevro1et', 'Optra'), true);
  assert.equal(isPendingModel('Mitsubishi', 'کولت'), true);
  assert.equal(isPendingModel('Chrysler', 'فویاجر'), true);
  /* A real trailing digit is not folded into a letter. */
  assert.equal(isPendingModel('BMW', 'X1'), false);
});

test('ligature and extended-Arabic spellings stay held', () => {
  assert.equal(isPendingModel('Dongfeng', 'Æolus'), true);
  assert.equal(isPendingBareModel('Æolus'), true);
  assert.equal(isPendingModel('Ram', 'ڤان'), true);
  assert.equal(isPendingModel('Chrysler', 'ڤوياجر'), true);
  assert.equal(isPendingModel('Isuzu', 'بيكاپ'), true);
  assert.equal(isPendingModel('Daihatsu', 'ارجا چي'), true);
  assert.equal(isPendingModel('شيڤروليه', 'Optra'), true);
  assert.equal(isPendingModel('Mitsubishi', 'اي اس اكس'), true);
  assert.equal(isPendingModel('Toyota', 'ڤان'), false);
});

test('Armenian/Coptic/Cherokee lookalikes stay held', () => {
  assert.equal(isPendingModel('Mitsubishi', 'ԱSX'), true);
  assert.equal(isPendingModel('Dongfeng', 'Աeolus'), true);
  assert.equal(isPendingModel('Chevrolet', 'Ⲟptra'), true);
  assert.equal(isPendingModel('Mitsubishi', 'Ꮯolt'), true);
  assert.equal(isPendingModel('Ram', 'Ꮙan'), true);
  assert.equal(isPendingModel('Ꮯhevrolet', 'Optra'), true);
  assert.equal(isPendingModel('Toyota', 'ԱSX'), false);
});

test('short brand abbreviations stay held / one brand', () => {
  assert.equal(isPendingModel('Chev', 'Optra'), true);
  assert.equal(isPendingModel('Chev', 'Cruze'), false);
});

test('parent company alone in the brand field stays held', () => {
  assert.equal(isPendingModel('GM', 'Optra'), true);
  assert.equal(isPendingModel('General Motors', 'Optra'), true);
  assert.equal(isPendingModel('Stellantis', 'Voyager'), true);
  assert.equal(isPendingModel('FCA', 'Van'), true);
  assert.equal(isPendingModel('GM', 'Sierra'), false);
  assert.equal(isPendingModel('Stellantis', 'Compass'), false);
});

test('swapped brand/model fields, DFM/MMC and كونتنتال stay held', () => {
  assert.equal(isPendingModel('Optra', 'Chevrolet'), true);
  assert.equal(isPendingModel('Van', 'Ram'), true);
  assert.equal(isPendingModel('Toyota', 'Optra'), false);
  assert.equal(isPendingModel('DFM', 'Aeolus'), true);
  assert.equal(isPendingModel('MMC', 'Colt'), true);
  assert.equal(isPendingModel('Bentley', 'كونتنتال'), true);
});

test('full held name after a qualifier in either field stays held', () => {
  assert.equal(isPendingModel('Toyota', 'New Chevrolet Optra'), true);
  assert.equal(isPendingModel('Toyota', 'LS Chevrolet Optra'), true);
  assert.equal(isPendingModel('Toyota', '2024 Chevrolet Optra'), true);
  assert.equal(isPendingModel('Toyota', 'جديد شيفروليه أوبترا'), true);
  assert.equal(isPendingModel('Toyota', 'NewChevroletOptra'), true);
  assert.equal(isPendingModel('New Chevrolet Optra', 'LS'), true);
  assert.equal(isPendingModel('Toyota', 'New Chevrolet Cruze'), false);
  assert.equal(isPendingModel('Toyota', 'Optra'), false);
});

test('Coptic/Greek lookalikes, Mitsu/Merc and Arabic long-vowel spellings stay held', () => {
  assert.equal(isPendingModel('Mitsubishi', 'Ⲥolt'), true);
  assert.equal(isPendingModel('Chevrolet', 'Oⲣtra'), true);
  assert.equal(isPendingModel('Dongfeng', 'Aeoluς'), true);
  assert.equal(isPendingModel('Mitsubishi', 'ⲀSX'), true);
  assert.equal(isPendingModel('Mitsu', 'Colt'), true);
  assert.equal(isPendingModel('Daihatsu', 'بوون'), true);
  assert.equal(isPendingModel('Daihatsu', 'ارجا جاي'), true);
  assert.equal(isPendingModel('ميتسوبيشي', 'كوولت'), true);
  assert.equal(isPendingModel('دونغفينغ', 'Aeolus'), true);
  assert.equal(isPendingModel('Toyota', 'Ⲥorolla'), false);
});

test('boundary shifted one token into the full held name stays held', () => {
  assert.equal(isPendingModel('Daihatsu Erga', 'J'), true);
  assert.equal(isPendingModel('Mitsubishi AS', 'X'), true);
  assert.equal(isPendingModel('Chevrolet Op', 'tra'), true);
  assert.equal(isPendingModel('Toyota', 'Optra'), false);
  assert.equal(isPendingModel('Daihatsu Erga', 'Something'), false);
});

test('leet digit spellings of the held ten stay held', () => {
  assert.equal(isPendingModel('Mitsubishi', 'A5X'), true);
  assert.equal(isPendingModel('Ram', 'V4n'), true);
  assert.equal(isPendingModel('Chrysler', 'Voy4ger'), true);
  assert.equal(isPendingModel('Bentley', 'Contin3ntal'), true);
  assert.equal(isPendingModel('Dongfeng', 'Aeolu5'), true);
  assert.equal(isPendingModel('Daihatsu', 'Erg4-J'), true);
  /* Numeric names and other brands are untouched by the fold. */
  assert.equal(isPendingModel('Ram', '1500'), false);
  assert.equal(isPendingModel('BMW', 'X5'), false);
  assert.equal(isPendingModel('Toyota', 'Optra'), false);
});

test('generation/facelift/cab/door configurations fold to the base model', () => {
  const strip = (name) =>
    stripModelIdentityTokens(
      name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean),
    ).join(' ');
  for (const name of [
    'Corolla Generation 12',
    'Generation 12 Corolla',
    'Corolla 12th Generation',
    '12th Generation Corolla',
    'Corolla Facelift',
    'Corolla Pre-Facelift',
    'Pre-Facelift Corolla',
    'Corolla 5dr',
    '5dr Corolla',
  ])
    assert.equal(strip(name), 'corolla', name);
  for (const name of ['Hilux Single Cab', 'Hilux Crew Cab', 'Single Cab Hilux'])
    assert.equal(strip(name), 'hilux', name);
  /* Distinct models and lone body words stay themselves. */
  assert.equal(strip('Corolla Cross'), 'corolla cross');
  assert.equal(strip('Pickup'), 'pickup');
  assert.equal(strip('Van'), 'van');
});
