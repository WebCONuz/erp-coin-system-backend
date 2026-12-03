import { NotificationType } from 'src/generated/prisma/enums';

export type NotificationAudience = 'parent' | 'admin';

export interface NotificationTypeConfig {
  audience: NotificationAudience;
  // Qabul qiluvchi (ota-ona/admin) o'zi sozlamagan bo'lsa. Tenant darajasida yozuv
  // bo'lmasa tur doim ruxsat etilgan — tenant admini uni faqat o'chira oladi
  defaultEnabled: boolean;
}

/**
 * Barcha xabar turlari. Yangi tur qo'shish: `NotificationType` enumiga qiymat + migration,
 * shu yerga bitta qator va matni `src/telegram/i18n/uz.ts` (`notificationTypes`) ga.
 * Tartib — bot sozlamalarida ko'rsatilish tartibi.
 */
export const NOTIFICATION_TYPES: Record<
  NotificationType,
  NotificationTypeConfig
> = {
  [NotificationType.attendance_absent]: {
    audience: 'parent',
    defaultEnabled: true,
  },
  [NotificationType.attendance_late]: {
    audience: 'parent',
    defaultEnabled: true,
  },
  // "Keldi" xabari ko'p — standart holatda o'chiq (foydalanuvchi qarori)
  [NotificationType.attendance_present]: {
    audience: 'parent',
    defaultEnabled: false,
  },
  [NotificationType.homework_missed]: {
    audience: 'parent',
    defaultEnabled: true,
  },
  [NotificationType.exam_result]: { audience: 'parent', defaultEnabled: true },
  // Farzandi sovg'a sotib oldi / xarid tasdiqlandi / topshirildi / bekor qilindi
  [NotificationType.purchase_status]: {
    audience: 'parent',
    defaultEnabled: true,
  },
  [NotificationType.purchase_new]: { audience: 'admin', defaultEnabled: true },
};

export const ALL_NOTIFICATION_TYPES = Object.keys(
  NOTIFICATION_TYPES,
) as NotificationType[];

export function notificationTypesFor(
  audience: NotificationAudience,
): NotificationType[] {
  return ALL_NOTIFICATION_TYPES.filter(
    (t) => NOTIFICATION_TYPES[t].audience === audience,
  );
}

// Yo'qlama saqlangach ota-onaga xabar shuncha kechikib ketadi: teacher shu orada tuzatsa
// eskirgan xabar yuborilmaydi (qayta saqlash muddatni yangilaydi)
export const SESSION_CHECK_DEBOUNCE_MS = 5 * 60 * 1000;

// Tenant timezone'ida — bu oraliqdagi xabarlar oxiriga suriladi
export const QUIET_HOURS = { start: '22:00', end: '07:00' } as const;
