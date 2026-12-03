import { NotificationType } from 'src/generated/prisma/enums';

/**
 * Inline tugmalar `callback_data` si (Telegram: ≤64 bayt). Format — `prefiks:qism:qism`.
 * Tugma bosilganda ma'lumot foydalanuvchidan keladi — har doim shu yerda tekshiriladi.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// a — tasdiqlash, d — topshirildi, c — bekor qilishni so'rash, x — bekor qilish (tasdiqlangan), b — orqaga
export const PURCHASE_ACTIONS = ['a', 'd', 'c', 'x', 'b'] as const;
export type PurchaseAction = (typeof PURCHASE_ACTIONS)[number];

export type CallbackAction =
  | { kind: 'purchase'; action: PurchaseAction; purchaseId: string }
  | { kind: 'prefShow'; linkId: string }
  | { kind: 'prefToggle'; linkId: string; type: NotificationType }
  | { kind: 'unlinkAsk'; linkId: string }
  | { kind: 'unlinkYes'; linkId: string }
  | { kind: 'unlinkNo' };

export const callbackData = {
  purchase: (action: PurchaseAction, purchaseId: string) =>
    `pa:${action}:${purchaseId}`,
  prefShow: (linkId: string) => `ps:${linkId}`,
  prefToggle: (linkId: string, type: NotificationType) =>
    `pt:${linkId}:${type}`,
  unlinkAsk: (linkId: string) => `ul:${linkId}`,
  unlinkYes: (linkId: string) => `uy:${linkId}`,
  unlinkNo: () => 'un',
};

const isUuid = (v: string | undefined): v is string =>
  !!v && UUID_REGEX.test(v);

export function parseCallbackData(data: string): CallbackAction | null {
  const [prefix, a, b, ...rest] = data.split(':');
  if (rest.length) return null;

  switch (prefix) {
    case 'pa':
      return (PURCHASE_ACTIONS as readonly string[]).includes(a ?? '') &&
        isUuid(b)
        ? { kind: 'purchase', action: a as PurchaseAction, purchaseId: b }
        : null;
    case 'ps':
      return isUuid(a) && b === undefined
        ? { kind: 'prefShow', linkId: a }
        : null;
    case 'pt':
      return isUuid(a) &&
        (Object.values(NotificationType) as string[]).includes(b ?? '')
        ? { kind: 'prefToggle', linkId: a, type: b as NotificationType }
        : null;
    case 'ul':
      return isUuid(a) && b === undefined
        ? { kind: 'unlinkAsk', linkId: a }
        : null;
    case 'uy':
      return isUuid(a) && b === undefined
        ? { kind: 'unlinkYes', linkId: a }
        : null;
    case 'un':
      return a === undefined ? { kind: 'unlinkNo' } : null;
    default:
      return null;
  }
}
