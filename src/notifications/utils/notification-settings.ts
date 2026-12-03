import { NotificationType } from 'src/generated/prisma/enums';
import {
  NOTIFICATION_TYPES,
  NotificationAudience,
  notificationTypesFor,
} from '../constants/notification-types';

export interface TypeToggle {
  type: NotificationType;
  enabled: boolean;
}

// Tenant ruxsat berganmi. Yozuv bo'lmasa — ruxsat bor: tenant admini turni faqat o'chiradi,
// qabul qiluvchi standart holati (`defaultEnabled`) alohida (masalan "keldi" — ruxsat bor,
// lekin ota-ona o'zi yoqmaguncha kelmaydi)
export function isTenantTypeEnabled(
  type: NotificationType,
  tenantSettings: TypeToggle[],
): boolean {
  const row = tenantSettings.find((s) => s.type === type);
  return row ? row.enabled : true;
}

/**
 * Amaldagi holat: tenant yoqqan VA (ota-ona sozlamasi bo'lsa) u o'chirmagan.
 * Tenant o'chirgan turni ota-ona o'zida yoqa olmaydi.
 */
export function isTypeEnabled(
  type: NotificationType,
  tenantSettings: TypeToggle[],
  preferences: TypeToggle[] = [],
): boolean {
  if (!isTenantTypeEnabled(type, tenantSettings)) return false;
  const pref = preferences.find((p) => p.type === type);
  return pref ? pref.enabled : NOTIFICATION_TYPES[type].defaultEnabled;
}

export function enabledTypes(
  audience: NotificationAudience,
  tenantSettings: TypeToggle[],
  preferences: TypeToggle[] = [],
): Set<NotificationType> {
  return new Set(
    notificationTypesFor(audience).filter((t) =>
      isTypeEnabled(t, tenantSettings, preferences),
    ),
  );
}
