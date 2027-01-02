import {
  CITY_NAME_GROUPS,
  cityMatchNames,
  citySuggestionNames,
  foldCityName,
  normalizedTextSql,
} from './city-aliases';

describe('city name matching (parts market)', () => {
  it('expands a place to its Arabic and English names, either way', () => {
    expect(cityMatchNames('القاهرة')).toContain('cairo');
    expect(cityMatchNames('Cairo')).toContain(foldCityName('القاهرة'));
    expect(cityMatchNames('cairo')).toEqual(cityMatchNames('القاهره'));
    expect(cityMatchNames('الاسكندريه')).toContain('alexandria');
    expect(cityMatchNames('Alexandria')).toContain(foldCityName('الإسكندرية'));
    expect(cityMatchNames('اسيوط')).toContain('asyut');
    expect(cityMatchNames('Assiut')).toContain(foldCityName('أسيوط'));
    expect(cityMatchNames('Qene')).toContain('qena');
    expect(cityMatchNames('قنا')).toContain('qena');
  });

  it('folds hamza, ة/ه, ى/ي, case and the definite article', () => {
    expect(foldCityName('الإسكندرية')).toBe(foldCityName('الاسكندريه'));
    expect(foldCityName('القاهرة')).toBe(foldCityName('قاهرة'));
    expect(foldCityName('المنصورة')).toBe(foldCityName('منصوره'));
    expect(foldCityName('مرسى مطروح')).toBe(foldCityName('مرسي مطروح'));
    expect(foldCityName('CAIRO')).toBe('cairo');
    expect(foldCityName('٦ أكتوبر')).toBe(foldCityName('6 اكتوبر'));
    expect(foldCityName('الى')).toBe('الي');
  });

  it('never merges a city with its governorate', () => {
    expect(cityMatchNames('طنطا')).not.toContain(foldCityName('الغربية'));
    expect(cityMatchNames('Tanta')).not.toContain('gharbia');
    expect(cityMatchNames('الغربية')).not.toContain('tanta');
    expect(cityMatchNames('المنصورة')).not.toContain(foldCityName('الدقهلية'));
    expect(cityMatchNames('الغردقة')).not.toContain(foldCityName('البحر الأحمر'));
    expect(cityMatchNames('القاهرة الجديدة')).not.toContain('cairo');
    expect(cityMatchNames('Cairo')).not.toContain('new cairo');
  });

  it('an unknown city matches only its own folded spelling', () => {
    expect(cityMatchNames('قرية النور')).toEqual([foldCityName('قرية النور')]);
    expect(cityMatchNames('')).toEqual([]);
  });

  it('no folded name belongs to two places', () => {
    const seen = new Map<string, number>();
    CITY_NAME_GROUPS.forEach((group, i) => {
      for (const name of group) {
        const folded = foldCityName(name);
        if (seen.has(folded) && seen.get(folded) !== i) {
          throw new Error(`${name} (${folded}) is in two groups`);
        }
        seen.set(folded, i);
      }
    });
  });

  it('suggestions expand across languages but not to the governorate', () => {
    expect(citySuggestionNames('القاه')).toContain('cairo');
    expect(citySuggestionNames('Cai')).toContain(foldCityName('القاهرة'));
    expect(citySuggestionNames('الاسكندريه')).toContain('alexandria');
    expect(citySuggestionNames('طنط')).toContain('tanta');
    expect(citySuggestionNames('طنط')).not.toContain('gharbia');
    expect(citySuggestionNames('طنط')).not.toContain(foldCityName('الغربية'));
    /* A one-letter needle does not expand to half the table. */
    expect(citySuggestionNames('ق')).toEqual([foldCityName('ق')]);
    expect(citySuggestionNames('')).toEqual([]);
  });

  it('the SQL fold mirrors the term fold, city variant included', () => {
    const column = normalizedTextSql('d.market_name');
    expect(column).toContain("translate(lower(coalesce(d.market_name, '')), 'أإآٱةىؤئ'");
    expect(column).toContain("'[^[:alnum:]]+'");
    const city = normalizedTextSql('o.city', { city: true });
    expect(city).toContain('٠١٢٣٤٥٦٧٨٩');
    expect(city).toContain('(^| )ال');
  });
});
