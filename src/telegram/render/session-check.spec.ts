import {
  AttendanceStatus,
  NotificationType,
  SessionType,
} from 'src/generated/prisma/enums';
import { uz } from '../i18n/uz';
import {
  buildSessionCheckMessage,
  SessionCheckState,
  SessionCheckView,
  sameState,
} from './session-check';

const T = NotificationType;
const DEFAULT_PARENT = new Set([
  T.attendance_absent,
  T.attendance_late,
  T.homework_missed,
  T.exam_result,
]);

const view = (state: SessionCheckState): SessionCheckView => ({
  state,
  tenantName: 'Markaz <A>',
  studentName: 'Ali Valiyev',
  title: 'Matematika',
  sessionDate: '2026-12-03',
  startTime: '14:00',
  sessionType: SessionType.lesson,
  maxScore: null,
});

const attendance = (
  status: AttendanceStatus,
  homework: boolean | null = null,
): SessionCheckState => ({ mode: 'attendance', status, homework });

describe('buildSessionCheckMessage', () => {
  it('kelmadi — xabar, sarlavha va HTML escape bilan', () => {
    const text = buildSessionCheckMessage(
      view(attendance(AttendanceStatus.absent)),
      DEFAULT_PARENT,
      false,
      uz,
    )!;
    expect(text).toContain('Markaz &lt;A&gt;');
    expect(text).toContain('Matematika — 3-dekabr, 14:00');
    expect(text).toContain(uz.check.status.absent);
    expect(text).not.toContain(uz.check.correction);
  });

  it('keldi — standart holatda yuborilmaydi', () => {
    expect(
      buildSessionCheckMessage(
        view(attendance(AttendanceStatus.present, true)),
        DEFAULT_PARENT,
        false,
        uz,
      ),
    ).toBeNull();
  });

  it('keldi, lekin uy vazifasi bajarilmagan — vazifa xabari ketadi', () => {
    const text = buildSessionCheckMessage(
      view(attendance(AttendanceStatus.present, false)),
      DEFAULT_PARENT,
      false,
      uz,
    )!;
    expect(text).toContain(uz.check.status.present);
    expect(text).toContain(uz.check.homeworkMissed);
  });

  it('uy vazifasi berilmagan darsda (homework: null) vazifa qatori yo‘q', () => {
    const text = buildSessionCheckMessage(
      view(attendance(AttendanceStatus.late)),
      DEFAULT_PARENT,
      false,
      uz,
    )!;
    expect(text).toContain(uz.check.status.late);
    expect(text).not.toContain('Uy vazifasi');
  });

  it('sababli kelmadi — "kelmadi" sozlamasi bilan', () => {
    const enabled = new Set([T.attendance_absent]);
    expect(
      buildSessionCheckMessage(
        view(attendance(AttendanceStatus.excused)),
        enabled,
        false,
        uz,
      ),
    ).toContain(uz.check.status.excused);
    expect(
      buildSessionCheckMessage(
        view(attendance(AttendanceStatus.excused)),
        new Set([T.attendance_late]),
        false,
        uz,
      ),
    ).toBeNull();
  });

  it('tuzatish belgisi', () => {
    expect(
      buildSessionCheckMessage(
        view(attendance(AttendanceStatus.absent)),
        DEFAULT_PARENT,
        true,
        uz,
      ),
    ).toContain(uz.check.correction);
  });

  it('natija (scored) — ball va maksimal ball', () => {
    const v = {
      ...view({ mode: 'scored', isPresent: true, score: 85 }),
      sessionType: SessionType.exam,
      maxScore: 100,
    };
    const text = buildSessionCheckMessage(v, DEFAULT_PARENT, false, uz)!;
    expect(text).toContain('Imtihon');
    expect(text).toContain('<b>85</b> / 100');
    expect(
      buildSessionCheckMessage(v, new Set([T.attendance_absent]), false, uz),
    ).toBeNull();
  });
});

describe('sameState', () => {
  it('kalitlar tartibidan qat’i nazar solishtiradi (JSONB)', () => {
    expect(
      sameState(
        { mode: 'attendance', status: 'absent', homework: null },
        { homework: null, status: 'absent', mode: 'attendance' },
      ),
    ).toBe(true);
    expect(
      sameState(
        { mode: 'attendance', status: 'absent', homework: null },
        { mode: 'attendance', status: 'late', homework: null },
      ),
    ).toBe(false);
    expect(sameState(null, { a: 1 })).toBe(false);
  });
});
