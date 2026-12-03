/**
 * Telegram kontaktidagi raqamni `parentPhone` formatiga (`+998XXXXXXXXX`) keltiradi.
 * Telegram raqamni `998901234567` yoki `+998 90 123 45 67` ko'rinishida berishi mumkin.
 * O'zbekiston raqami bo'lmasa — null.
 */
export function normalizeUzPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  if (digits.length === 9) return `+998${digits}`;
  return null;
}
