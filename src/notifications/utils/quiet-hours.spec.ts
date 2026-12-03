import { quietHoursEnd } from './quiet-hours';

const TZ = 'Asia/Tashkent'; // UTC+5
// Toshkent mahalliy vaqti → UTC instant
const local = (date: string, time: string) =>
  new Date(`${date}T${time}:00+05:00`);

describe('quietHoursEnd (22:00–07:00)', () => {
  it('kunduzi — null', () => {
    expect(quietHoursEnd(TZ, local('2026-12-03', '14:30'))).toBeNull();
    expect(quietHoursEnd(TZ, local('2026-12-03', '07:00'))).toBeNull();
    expect(quietHoursEnd(TZ, local('2026-12-03', '21:59'))).toBeNull();
  });

  it('kechqurun — ertasi kuni 07:00', () => {
    expect(quietHoursEnd(TZ, local('2026-12-03', '22:00'))).toEqual(
      local('2026-12-04', '07:00'),
    );
    expect(quietHoursEnd(TZ, local('2026-12-31', '23:45'))).toEqual(
      local('2027-01-01', '07:00'),
    );
  });

  it('tunda (yarim tundan keyin) — shu kuni 07:00', () => {
    expect(quietHoursEnd(TZ, local('2026-12-04', '03:10'))).toEqual(
      local('2026-12-04', '07:00'),
    );
  });

  it('yarim tundan o‘tmaydigan oraliq', () => {
    const quiet = { start: '13:00', end: '14:00' };
    expect(quietHoursEnd(TZ, local('2026-12-03', '13:30'), quiet)).toEqual(
      local('2026-12-03', '14:00'),
    );
    expect(quietHoursEnd(TZ, local('2026-12-03', '14:00'), quiet)).toBeNull();
  });
});
