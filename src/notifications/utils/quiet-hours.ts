import {
  addDays,
  nowInTimeZone,
  zonedDayStart,
} from 'src/common/utils/tenant-time';
import { QUIET_HOURS } from '../constants/notification-types';

const toMinutes = (hhmm: string) =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * `at` tenant timezone'ida sokin soatlarga to'g'ri kelsa — xabar yuboriladigan vaqt
 * (sokin soatlar tugashi), aks holda null. Oraliq yarim tundan o'tishi mumkin (22:00–07:00).
 */
export function quietHoursEnd(
  tz: string,
  at: Date,
  quiet: { start: string; end: string } = QUIET_HOURS,
): Date | null {
  const { date, time } = nowInTimeZone(tz, at);
  const now = toMinutes(time);
  const start = toMinutes(quiet.start);
  const end = toMinutes(quiet.end);
  if (start === end) return null;

  const crossesMidnight = start > end;
  const inQuiet = crossesMidnight
    ? now >= start || now < end
    : now >= start && now < end;
  if (!inQuiet) return null;

  // Kechqurungi qism (start..24:00) — sokinlik ertasi kuni tugaydi
  const endDate = crossesMidnight && now >= start ? addDays(date, 1) : date;
  const endDay = zonedDayStart(tz, endDate);
  return new Date(endDay.getTime() + end * 60_000);
}
