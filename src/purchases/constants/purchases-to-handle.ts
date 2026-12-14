import { Prisma } from 'src/generated/prisma/client';
import { PurchaseStatus } from 'src/generated/prisma/enums';

/**
 * Admin harakatini kutayotgan xaridlar: tasdiqlash (`pending`) va topshirish (`approved`).
 * Admin dashboard (`needsAttention`) va `GET /auth/me` → `badges` shu shartdan hisoblaydi —
 * ikkalasida son bir xil chiqishi uchun. Bitta status kerak bo'lsa: `{ ...where, status }`.
 */
export const PURCHASES_TO_HANDLE_STATUSES: PurchaseStatus[] = [
  PurchaseStatus.pending,
  PurchaseStatus.approved,
];

export const purchasesToHandleWhere = (tenantId: string) =>
  ({
    tenantId,
    isDeleted: false,
    status: { in: PURCHASES_TO_HANDLE_STATUSES },
  }) satisfies Prisma.PurchaseWhereInput;
