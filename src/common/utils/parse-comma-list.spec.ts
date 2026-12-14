import { parseCommaList } from './parse-comma-list';

describe('parseCommaList', () => {
  it('vergul bilan ajratilgan qator', () => {
    expect(parseCommaList('groups,teachers')).toEqual(['groups', 'teachers']);
  });

  it("bo'sh joy, bo'sh element va takrorlar tozalanadi", () => {
    expect(parseCommaList(' groups , ,rooms,groups,')).toEqual([
      'groups',
      'rooms',
    ]);
  });

  it('takrorlangan query parametr (massiv)', () => {
    expect(parseCommaList(['groups,rooms', 'courses'])).toEqual([
      'groups',
      'rooms',
      'courses',
    ]);
  });

  it("berilmagan yoki string emas — bo'sh", () => {
    expect(parseCommaList(undefined)).toEqual([]);
    expect(parseCommaList('')).toEqual([]);
    expect(parseCommaList(5)).toEqual([]);
  });
});
