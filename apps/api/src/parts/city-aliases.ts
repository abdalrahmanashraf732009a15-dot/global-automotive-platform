import { normalizeText } from './parts-marketplace.domain';

/**
 * Same-place city names for the parts market, Arabic beside English.
 *
 * An offer's city is dealer-typed free text and stays stored exactly as
 * written; nothing here rewrites it. What this table changes is matching:
 * a buyer who asks for «القاهرة» is asking for the offers stored as
 * `Cairo`, `القاهره` or `cairo` too, and a buyer who asks for `Cairo`
 * is asking for the «القاهرة» rows — proximity ordering and the city
 * suggestions both expand through these groups, folding hamza/ة/ى and
 * case the way the free-text search already folds its terms.
 *
 * Each group is one place under its several names, and only that place:
 * a city is never grouped with its governorate (طنطا is not الغربية,
 * المنصورة is not الدقهلية, الغردقة is not البحر الأحمر, القاهرة
 * الجديدة is not القاهرة), because an offer in the governorate is not
 * an offer in its capital and the stored values keep that distinction.
 * A city the table does not know matches only its own folded spelling,
 * so an unlisted place still finds its همزة/ة/ى variants.
 */
export const CITY_NAME_GROUPS: string[][] = [
  ['Cairo', 'القاهرة'],
  ['Giza', 'الجيزة'],
  ['Alexandria', 'الإسكندرية', 'Alex'],
  ['Port Said', 'بورسعيد'],
  ['Suez', 'السويس'],
  ['Ismailia', 'الإسماعيلية'],
  ['Damietta', 'دمياط'],
  ['Dakahlia', 'الدقهلية'],
  ['Sharqia', 'الشرقية', 'Sharkia'],
  ['Qalyubia', 'القليوبية', 'Kalubia'],
  ['Kafr El Sheikh', 'كفر الشيخ'],
  ['Gharbia', 'الغربية', 'Gharbiya'],
  ['Menoufia', 'المنوفية', 'Monufia', 'Minufiya'],
  ['Beheira', 'البحيرة', 'Behera'],
  ['Fayoum', 'الفيوم', 'Faiyum'],
  ['Beni Suef', 'بني سويف', 'Beni Sueif'],
  ['Minya', 'المنيا', 'Menia'],
  ['Asyut', 'أسيوط', 'Assiut', 'Assuit'],
  ['Sohag', 'سوهاج', 'Suhag'],
  ['Qena', 'قنا', 'Qene'],
  ['Luxor', 'الأقصر'],
  ['Aswan', 'أسوان', 'Aswen'],
  ['Red Sea', 'البحر الأحمر'],
  ['New Valley', 'الوادي الجديد'],
  ['Matrouh', 'مطروح', 'Matruh'],
  ['North Sinai', 'شمال سيناء'],
  ['South Sinai', 'جنوب سيناء', 'South Sainai'],
  /* Cities distinct from their governorates above. */
  ['Tanta', 'طنطا'],
  ['Mansoura', 'المنصورة'],
  ['Zagazig', 'الزقازيق'],
  ['Benha', 'بنها', 'Banha'],
  ['Shibin El Kom', 'شبين الكوم', 'Shebin El Kom'],
  ['Damanhour', 'دمنهور', 'Damanhur'],
  ['Hurghada', 'الغردقة'],
  ['Sharm El Sheikh', 'شرم الشيخ'],
  ['El Arish', 'العريش', 'Arish'],
  ['Kharga', 'الخارجة', 'El Kharga'],
  ['Marsa Matrouh', 'مرسى مطروح'],
  ['New Cairo', 'القاهرة الجديدة', 'El Tagamoa', 'التجمع'],
  ['Nasr City', 'مدينة نصر'],
  ['Heliopolis', 'مصر الجديدة'],
  ['Maadi', 'المعادي'],
  ['Helwan', 'حلوان'],
  ['Shubra', 'شبرا'],
  ['Shubra El Kheima', 'شبرا الخيمة'],
  ['Mahalla', 'المحلة الكبرى', 'El Mahalla'],
  ['Kafr El Dawar', 'كفر الدوار'],
  ['Desouk', 'دسوق', 'Disuq'],
  ['Mit Ghamr', 'ميت غمر'],
  ['Bilbeis', 'بلبيس', 'Belbeis'],
  ['10th of Ramadan', 'العاشر من رمضان', 'Tenth of Ramadan'],
  ['Sadat City', 'مدينة السادات'],
  ['Borg El Arab', 'برج العرب'],
  ['6th of October', 'السادس من أكتوبر', '6 October', 'مدينة 6 أكتوبر', 'October City'],
  ['Sheikh Zayed', 'الشيخ زايد', 'El Sheikh Zayed'],
  ['New Administrative Capital', 'العاصمة الإدارية', 'New Capital'],
  ['Ain Sokhna', 'العين السخنة', 'El Sokhna'],
  ['Dahab', 'دهب'],
  ['Nuweiba', 'نويبع'],
  ['Taba', 'طابا'],
  ['Safaga', 'سفاجا'],
  ['Quseir', 'القصير', 'El Quseir'],
  ['Marsa Alam', 'مرسى علم'],
  ['El Gouna', 'الجونة', 'Gouna'],
  ['Abu Simbel', 'أبو سمبل'],
  ['Edfu', 'إدفو'],
  ['Kom Ombo', 'كوم أمبو'],
  ['Mallawi', 'ملوي'],
];

/**
 * A city name folded for matching: the free-text fold (hamza, ة/ه, ى/ي,
 * diacritics, case, punctuation) plus Arabic-Indic digits (`٦ أكتوبر`)
 * and the definite article, which writers drop freely (قاهرة for
 * القاهرة, منصورة for المنصورة, بحر أحمر for البحر الأحمر). The SQL
 * twin below folds a stored column the same way, so both sides of a
 * comparison always meet in this shape.
 */
export function foldCityName(value: string): string {
  return (
    normalizeText(
      value
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)),
    )
      .split(' ')
      /* Only when at least two letters remain, exactly the SQL twin's
       lookahead: a three-letter word («الى» → «الي») keeps its article
       on both sides instead of folding to a single letter here. */
      .map((word) => (word.length > 3 && word.startsWith('ال') ? word.slice(2) : word))
      .join(' ')
  );
}

const FOLDED_GROUPS: string[][] = CITY_NAME_GROUPS.map((group) => [
  ...new Set(group.map(foldCityName).filter(Boolean)),
]);

/**
 * Every folded name of the place `city` names — its Arabic and English
 * spellings — or just its own folded spelling when the table does not
 * know it. Proximity compares a stored city, folded in SQL, against
 * this set, so the stored value itself is never rewritten.
 */
export function cityMatchNames(city: string): string[] {
  const folded = foldCityName(city);
  if (!folded) return [];
  const group = FOLDED_GROUPS.find((names) => names.includes(folded));
  return group ? [...group] : [folded];
}

/**
 * The folded names a city-suggestion needle may match: the needle itself
 * (a stored city containing it, in any همزة/ة/ى spelling) plus every
 * name of each place one of whose names contains the needle, so typing
 * «القاه» or `Cai` suggests the stored `Cairo` and «القاهرة» alike,
 * while «طنط» suggests طنطا/Tanta and never الغربية. A one-letter
 * needle expands to nothing beyond itself: it is a prefix of half the
 * table and would suggest every city in the market.
 */
export function citySuggestionNames(needle: string): string[] {
  const folded = foldCityName(needle);
  if (!folded) return [];
  const names = new Set([folded]);
  if (folded.length >= 2) {
    for (const group of FOLDED_GROUPS) {
      if (group.some((name) => name.includes(folded))) {
        for (const name of group) names.add(name);
      }
    }
  }
  return [...names];
}

/**
 * A stored text column folded in SQL the way `normalizeText` folds a
 * search term in JS — diacritics/tatweel dropped, أإآٱ→ا, ة→ه, ى→ي,
 * ؤ→و, ئ→ي, lower-cased, punctuation to spaces, runs collapsed — so a
 * term the query already folded («مرايه» from «مراية») can match the
 * column as stored («مراية», «إكسسوارات») instead of only matching
 * columns that happen to be stored pre-folded. With `city: true` it
 * additionally folds Arabic-Indic digits and drops the definite
 * article per word, exactly `foldCityName` above.
 *
 * The expression is built only from fixed fragments and the column
 * expression the caller names; user text always rides as a parameter.
 */
export function normalizedTextSql(column: string, options: { city?: boolean } = {}): string {
  const digits = options.city
    ? `translate(${column}, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')`
    : column;
  const folded = `translate(lower(coalesce(${digits}, '')), 'أإآٱةىؤئ', 'ااااهيوي')`;
  const stripped = `translate(${folded}, 'ًٌٍَُِّْٰٕٓٔـ', '')`;
  const spaced = `btrim(regexp_replace(${stripped}, '[^[:alnum:]]+', ' ', 'g'))`;
  if (!options.city) return spaced;
  /* Drop a leading ال per word longer than the article itself, mirroring
     foldCityName: '(^| )ال(?=..)' keeps a bare «ال» and two-letter words. */
  return `regexp_replace(${spaced}, '(^| )ال(?=[^ ][^ ])', '\\1', 'g')`;
}
