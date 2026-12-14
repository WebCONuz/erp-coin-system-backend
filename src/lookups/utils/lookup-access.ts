import { ADMIN_ONLY_LOOKUPS, LookupKey } from '../constants/lookup-keys';

const FULL_ACCESS_ROLES = ['admin', 'super_admin', 'creator'];

/**
 * Rol so'ray olmaydigan kalitlar (bo'sh massiv — hammasiga ruxsat).
 * admin/super_admin/creator — hammasi; teacher — `ADMIN_ONLY_LOOKUPS` dan tashqari;
 * boshqa rollar (student) — hech biri (RolesGuard ham kirgizmaydi, bu — ikkinchi himoya).
 */
export function findForbiddenLookups(
  roleName: string,
  keys: readonly LookupKey[],
): LookupKey[] {
  if (FULL_ACCESS_ROLES.includes(roleName)) return [];
  if (roleName === 'teacher') {
    return keys.filter((k) => ADMIN_ONLY_LOOKUPS.includes(k));
  }
  return [...keys];
}
