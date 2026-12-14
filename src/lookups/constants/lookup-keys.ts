// GET /lookups?include=... — dropdown/filtrlar uchun yengil ro'yxatlar (id + nom).
// Yangi to'plam qo'shilsa: shu ro'yxatga kalit, LookupsService dagi loader va
// (kerak bo'lsa) ADMIN_ONLY_LOOKUPS ga yoziladi.
export const LOOKUP_KEYS = [
  'groups',
  'teachers',
  'rooms',
  'subjects',
  'courses',
  'roles',
  'coinRules',
] as const;

export type LookupKey = (typeof LOOKUP_KEYS)[number];

// Teacher so'ray olmaydigan to'plamlar (admin va undan yuqori uchun)
export const ADMIN_ONLY_LOOKUPS: readonly LookupKey[] = ['teachers', 'roles'];

export const LOOKUP_ERROR_CODES = {
  LOOKUP_INCLUDE_REQUIRED: 'LOOKUP_INCLUDE_REQUIRED',
  LOOKUP_FORBIDDEN: 'LOOKUP_FORBIDDEN',
} as const;
