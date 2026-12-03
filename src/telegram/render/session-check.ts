import { escapeHtml as e } from 'src/common/utils/html-escape';
import {
  AttendanceStatus,
  NotificationType,
  SessionType,
} from 'src/generated/prisma/enums';
import { Messages } from '../i18n';

/**
 * Yo'qlama/natija holati — navbatdagi `Notification.lastState` ga yoziladi: qayta saqlashda
 * holat o'zgarmagan bo'lsa xabar takrorlanmaydi, o'zgargan bo'lsa "Tuzatish" ketadi.
 * `homework: null` — darsda uy vazifasi belgilanmagan (hech kimga "bajardi" qo'yilmagan).
 */
export type SessionCheckState =
  | { mode: 'attendance'; status: AttendanceStatus; homework: boolean | null }
  | { mode: 'scored'; isPresent: boolean; score: number | null };

export interface SessionCheckView {
  state: SessionCheckState;
  tenantName: string;
  studentName: string;
  // Fan nomi, bo'lmasa guruh nomi
  title: string;
  sessionDate: string; // 'YYYY-MM-DD'
  startTime: string | null;
  sessionType: SessionType;
  maxScore: number | null;
}

const ATTENDED: AttendanceStatus[] = [
  AttendanceStatus.present,
  AttendanceStatus.late,
];

// Holat qaysi xabar turiga tegishli (excused — "kelmadi" sozlamasi bilan)
export function attendanceTypeOf(status: AttendanceStatus): NotificationType {
  if (status === AttendanceStatus.present)
    return NotificationType.attendance_present;
  if (status === AttendanceStatus.late) return NotificationType.attendance_late;
  return NotificationType.attendance_absent;
}

/**
 * Bitta ota-ona uchun xabar matni (HTML). Ota-ona/tenant sozlamasi bo'yicha yuboriladigan
 * narsa bo'lmasa — null.
 */
export function buildSessionCheckMessage(
  view: SessionCheckView,
  enabled: Set<NotificationType>,
  isCorrection: boolean,
  t: Messages,
): string | null {
  const body = bodyLines(view, enabled, t);
  if (!body) return null;

  const when = view.startTime
    ? `${t.formatDate(view.sessionDate)}, ${view.startTime}`
    : t.formatDate(view.sessionDate);
  const header = [
    ...(isCorrection ? [t.check.correction] : []),
    `🏫 <b>${e(view.tenantName)}</b>`,
    `📚 ${e(view.title)} — ${when}`,
    `👤 ${e(view.studentName)}`,
  ];
  return [...header, '', ...body].join('\n');
}

function bodyLines(
  view: SessionCheckView,
  enabled: Set<NotificationType>,
  t: Messages,
): string[] | null {
  const { state } = view;

  if (state.mode === 'scored') {
    if (!enabled.has(NotificationType.exam_result)) return null;
    const title = `🏆 ${t.check.resultTitle[view.sessionType]}`;
    if (!state.isPresent) return [title, t.check.notParticipated];
    return [
      title,
      t.check.participated,
      ...(state.score !== null
        ? [t.check.score(state.score, view.maxScore)]
        : []),
    ];
  }

  const attended = ATTENDED.includes(state.status);
  const homeworkMissed = attended && state.homework === false;
  const send =
    enabled.has(attendanceTypeOf(state.status)) ||
    (homeworkMissed && enabled.has(NotificationType.homework_missed));
  if (!send) return null;

  const lines = [t.check.status[state.status]];
  if (attended && state.homework !== null) {
    lines.push(state.homework ? t.check.homeworkDone : t.check.homeworkMissed);
  }
  return lines;
}

/**
 * Ikki holat bir xilmi. JSONB kalitlar tartibini o'zgartiradi — shuning uchun matn
 * sifatida emas, maydonma-maydon solishtiriladi (holat — tekis obyekt).
 */
export function sameState(a: unknown, b: unknown): boolean {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
  for (const key of keys) {
    if (ra[key] !== rb[key]) return false;
  }
  return true;
}
