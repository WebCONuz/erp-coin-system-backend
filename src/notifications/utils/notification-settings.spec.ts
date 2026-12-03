import { NotificationType } from 'src/generated/prisma/enums';
import {
  enabledTypes,
  isTenantTypeEnabled,
  isTypeEnabled,
} from './notification-settings';

const T = NotificationType;

describe('notification settings', () => {
  it("sozlama bo'lmasa — standart holat ('keldi' o'chiq, 'kelmadi' yoqiq)", () => {
    expect(isTypeEnabled(T.attendance_present, [])).toBe(false);
    expect(isTypeEnabled(T.attendance_absent, [])).toBe(true);
    expect(isTypeEnabled(T.purchase_new, [])).toBe(true);
  });

  it('ota-ona standart holatni o‘zgartira oladi', () => {
    expect(
      isTypeEnabled(
        T.attendance_present,
        [],
        [{ type: T.attendance_present, enabled: true }],
      ),
    ).toBe(true);
    expect(
      isTypeEnabled(
        T.attendance_absent,
        [],
        [{ type: T.attendance_absent, enabled: false }],
      ),
    ).toBe(false);
  });

  it('tenant o‘chirgan turni ota-ona yoqa olmaydi', () => {
    const tenant = [{ type: T.attendance_late, enabled: false }];
    expect(isTenantTypeEnabled(T.attendance_late, tenant)).toBe(false);
    expect(
      isTypeEnabled(T.attendance_late, tenant, [
        { type: T.attendance_late, enabled: true },
      ]),
    ).toBe(false);
  });

  it('tenant yoqgan "keldi" — ota-ona sozlamasi bo‘lmasa standart (o‘chiq)', () => {
    const tenant = [{ type: T.attendance_present, enabled: true }];
    expect(isTypeEnabled(T.attendance_present, tenant)).toBe(false);
  });

  it('enabledTypes faqat auditoriya turlarini qaytaradi', () => {
    const parent = enabledTypes('parent', []);
    expect(parent.has(T.purchase_new)).toBe(false);
    expect([...parent].sort()).toEqual(
      [
        T.attendance_absent,
        T.attendance_late,
        T.homework_missed,
        T.exam_result,
        T.purchase_status,
      ].sort(),
    );
    expect([...enabledTypes('admin', [])]).toEqual([T.purchase_new]);
  });
});
