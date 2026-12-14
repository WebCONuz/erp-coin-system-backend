import { AttendanceStatus, CoinDirection } from 'src/generated/prisma/enums';
import {
  AttendanceGroupRow,
  buildMyGroupStats,
  MY_GROUP_STATS_PERIOD_DAYS,
} from './my-group-stats';

const rec = (
  groupId: string,
  status: AttendanceStatus,
  homeworkDone = false,
): AttendanceGroupRow => ({ status, homeworkDone, session: { groupId } });

describe('buildMyGroupStats', () => {
  it('coin: earn − deduct, faqat shu guruh', () => {
    const stats = buildMyGroupStats(
      ['g1', 'g2'],
      [
        { groupId: 'g1', direction: CoinDirection.earn, _sum: { amount: 50 } },
        { groupId: 'g1', direction: CoinDirection.deduct, _sum: { amount: 5 } },
        { groupId: 'g2', direction: CoinDirection.earn, _sum: { amount: 7 } },
        { groupId: null, direction: CoinDirection.earn, _sum: { amount: 99 } },
      ],
      [],
    );
    expect(stats.get('g1')?.coinThisMonth).toBe(45);
    expect(stats.get('g2')?.coinThisMonth).toBe(7);
  });

  it("davomat: present va late kelgan hisoblanadi, excused/absent — yo'q", () => {
    const stats = buildMyGroupStats(
      ['g1'],
      [],
      [
        rec('g1', AttendanceStatus.present, true),
        rec('g1', AttendanceStatus.late, true),
        rec('g1', AttendanceStatus.excused),
        rec('g1', AttendanceStatus.absent),
        rec('g2', AttendanceStatus.absent),
      ],
    );
    expect(stats.get('g1')).toEqual({
      coinThisMonth: 0,
      attendanceRate: 50,
      homeworkDone: 2,
      homeworkTotal: 4,
      periodDays: MY_GROUP_STATS_PERIOD_DAYS,
    });
  });

  it("yozuv yo'q — attendanceRate null, qolgani 0", () => {
    const stats = buildMyGroupStats(['g1'], [], []);
    expect(stats.get('g1')).toEqual({
      coinThisMonth: 0,
      attendanceRate: null,
      homeworkDone: 0,
      homeworkTotal: 0,
      periodDays: MY_GROUP_STATS_PERIOD_DAYS,
    });
  });

  it('foiz yaxlitlanadi', () => {
    const stats = buildMyGroupStats(
      ['g1'],
      [],
      [
        rec('g1', AttendanceStatus.present),
        rec('g1', AttendanceStatus.present),
        rec('g1', AttendanceStatus.absent),
      ],
    );
    expect(stats.get('g1')?.attendanceRate).toBe(67);
  });
});
