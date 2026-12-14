import { isUUID } from 'class-validator';
import { PurchaseStatus } from 'src/generated/prisma/enums';

// GET /auth/me — frontend har sahifada chaqiradigan "bootstrap" javobi.
// Bu yerda faqat sof logika (qaysi rolga nima qo'shiladi, natijani shakllantirish);
// DB so'rovlari AuthService.getMe da.

const ELEVATED_ROLE_NAMES = ['super_admin', 'creator'];
const BADGE_ROLE_NAMES = ['admin', 'super_admin', 'creator'];

export interface BootstrapParts {
  /** Admin sidebar'idagi xaridlar badge'i */
  badges: boolean;
  /** Student daraja chegaralari (do'kondagi sovg'alar narxidan) */
  rewardLevels: boolean;
  /** Faol tenant `?tenantId=` dan olinadi (aks holda — userning o'z tenanti) */
  activeTenantFromQuery: boolean;
}

export function resolveBootstrapParts(roleName: string): BootstrapParts {
  return {
    badges: BADGE_ROLE_NAMES.includes(roleName),
    rewardLevels: roleName === 'student',
    activeTenantFromQuery: ELEVATED_ROLE_NAMES.includes(roleName),
  };
}

/**
 * Faol tenant ID si. super_admin/creator — `?tenantId=` (UUID bo'lmasa yoki berilmasa `null`,
 * xato qaytarilmaydi: buzilgan localStorage qiymati foydalanuvchini tizimdan chiqarmasin).
 * Qolgan rollar — doim o'z tenanti (query e'tiborga olinmaydi).
 */
export function resolveActiveTenantId(
  roleName: string,
  ownTenantId: string,
  rawQueryTenantId: unknown,
): string | null {
  if (!ELEVATED_ROLE_NAMES.includes(roleName)) return ownTenantId;
  const value = Array.isArray(rawQueryTenantId)
    ? (rawQueryTenantId as unknown[])[0]
    : rawQueryTenantId;
  return typeof value === 'string' && isUUID(value) ? value : null;
}

export interface PurchaseBadges {
  pendingPurchases: number;
  approvedPurchases: number;
  /** pending + approved — sidebar'dagi "Xaridlar" badge'i */
  purchasesToHandle: number;
}

export function toPurchaseBadges(
  rows: { status: PurchaseStatus; _count: { _all: number } }[],
): PurchaseBadges {
  const count = (status: PurchaseStatus) =>
    rows.find((r) => r.status === status)?._count._all ?? 0;
  const pendingPurchases = count(PurchaseStatus.pending);
  const approvedPurchases = count(PurchaseStatus.approved);
  return {
    pendingPurchases,
    approvedPurchases,
    purchasesToHandle: pendingPurchases + approvedPurchases,
  };
}

export interface RewardLevels {
  minPrice: number | null;
  maxPrice: number | null;
  activeCount: number;
}

export function toRewardLevels(agg: {
  _min: { coinPrice: number | null };
  _max: { coinPrice: number | null };
  _count: { _all: number };
}): RewardLevels {
  return {
    minPrice: agg._min.coinPrice ?? null,
    maxPrice: agg._max.coinPrice ?? null,
    activeCount: agg._count._all,
  };
}
