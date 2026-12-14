/**
 * Query'dagi ro'yxat: `?include=a,b` yoki `?include=a&include=b` → `['a', 'b']`.
 * Bo'sh joylar olib tashlanadi, takrorlar bitta bo'ladi, tartib saqlanadi.
 * Qiymat tekshirilmaydi — buni DTO dagi `@IsIn(...)` qiladi. `@Transform` ichida ishlatiladi.
 */
export function parseCommaList(value: unknown): string[] {
  const parts = (Array.isArray(value) ? value : [value])
    .filter((v): v is string => typeof v === 'string')
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}
