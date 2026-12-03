import { escapeHtml as e } from 'src/common/utils/html-escape';
import { PurchaseStatus } from 'src/generated/prisma/enums';
import { Messages } from '../i18n';
import { callbackData } from '../utils/callback-data';

export interface PurchaseView {
  id: string;
  tenantName: string;
  studentName: string;
  rewardTitle: string;
  coinSpent: number;
  status: PurchaseStatus;
  // Oxirgi holatni kim o'rnatgan (tasdiqlagan / topshirgan)
  actorName: string | null;
}

export interface InlineButton {
  text: string;
  callback_data: string;
}

export interface InlineKeyboard {
  inline_keyboard: InlineButton[][];
}

export function buildPurchaseMessage(view: PurchaseView, t: Messages): string {
  return [
    t.purchase.title,
    `🏫 ${e(view.tenantName)}`,
    t.purchase.student(view.studentName),
    t.purchase.reward(view.rewardTitle, view.coinSpent),
    '',
    t.purchase.status[view.status],
    ...(view.actorName && view.status !== PurchaseStatus.pending
      ? [t.purchase.by(view.actorName)]
      : []),
  ].join('\n');
}

/**
 * Holatga mos tugmalar (xarid oqimi: pending → approved → delivered, ikkalasidan cancelled).
 * `confirmCancel` — "Bekor qilish" bosilgan, tasdiq so'ralmoqda. Yakuniy holatda — tugma yo'q.
 */
export function purchaseKeyboard(
  view: Pick<PurchaseView, 'id' | 'status'>,
  t: Messages,
  confirmCancel = false,
): InlineKeyboard {
  const btn = (
    text: string,
    action: Parameters<typeof callbackData.purchase>[0],
  ) => ({
    text,
    callback_data: callbackData.purchase(action, view.id),
  });

  const finished =
    view.status === PurchaseStatus.delivered ||
    view.status === PurchaseStatus.cancelled;
  if (finished) return { inline_keyboard: [] };

  if (confirmCancel) {
    return {
      inline_keyboard: [
        [
          btn(t.purchase.confirmCancelButton, 'x'),
          btn(t.purchase.backButton, 'b'),
        ],
      ],
    };
  }

  const main =
    view.status === PurchaseStatus.pending
      ? btn(t.purchase.approveButton, 'a')
      : btn(t.purchase.deliverButton, 'd');
  return { inline_keyboard: [[main, btn(t.purchase.cancelButton, 'c')]] };
}

// Ota-onaga: farzandining xaridi holati
export function buildPurchaseStatusMessage(
  view: Pick<
    PurchaseView,
    'tenantName' | 'studentName' | 'rewardTitle' | 'coinSpent' | 'status'
  >,
  t: Messages,
): string {
  return [
    t.purchaseStatus.title,
    `🏫 <b>${e(view.tenantName)}</b>`,
    `👤 ${e(view.studentName)}`,
    t.purchaseStatus.reward(view.rewardTitle, view.coinSpent),
    '',
    t.purchaseStatus.status[view.status],
  ].join('\n');
}
