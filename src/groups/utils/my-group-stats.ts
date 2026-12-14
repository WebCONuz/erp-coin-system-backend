import { AttendanceStatus, CoinDirection } from 'src/generated/prisma/enums';

// Student "Guruhlarim" kartasi statistikasi (GET /groups/me, student).
// Davomat/uy vazifasi — oxirgi MY_GROUP_STATS_PERIOD_DAYS kun, coin — tenant oyining boshidan.

export const MY_GROUP_STATS_PERIOD_DAYS = 30;

// Darsga kelgan hisoblanadigan holatlar (isPresent bilan sinxron)
const PRESENT_STATUSES: AttendanceStatus[] = [
  AttendanceStatus.present,
  AttendanceStatus.late,
];

export interface MyGroupStats {
  /** Shu oy shu guruhda: olingan − ayirilgan (amaldagi tranzaksiyalar) */
  coinThisMonth: number;
  /** 0–100; davrda yozuv bo'lmasa `null` */
  attendanceRate: number | null;
  homeworkDone: number;
  /** Davrdagi yo'qlama yozuvlari soni */
  homeworkTotal: number;
  periodDays: number;
}

export interface CoinGroupRow {
  groupId: string | null;
  direction: CoinDirection;
  _sum: { amount: number | null };
}

export interface AttendanceGroupRow {
  status: AttendanceStatus;
  homeworkDone: boolean;
  session: { groupId: string };
}

export function buildMyGroupStats(
  groupIds: string[],
  coinRows: CoinGroupRow[],
  attendanceRows: AttendanceGroupRow[],
): Map<string, MyGroupStats> {
  const result = new Map<string, MyGroupStats>();

  for (const groupId of groupIds) {
    const coinThisMonth = coinRows
      .filter((r) => r.groupId === groupId)
      .reduce(
        (sum, r) =>
          sum +
          (r.direction === CoinDirection.earn ? 1 : -1) * (r._sum.amount ?? 0),
        0,
      );

    const records = attendanceRows.filter((r) => r.session.groupId === groupId);
    const present = records.filter((r) =>
      PRESENT_STATUSES.includes(r.status),
    ).length;

    result.set(groupId, {
      coinThisMonth,
      attendanceRate: records.length
        ? Math.round((present / records.length) * 100)
        : null,
      homeworkDone: records.filter((r) => r.homeworkDone).length,
      homeworkTotal: records.length,
      periodDays: MY_GROUP_STATS_PERIOD_DAYS,
    });
  }

  return result;
}
