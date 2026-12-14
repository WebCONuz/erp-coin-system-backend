import { PurchaseStatus } from 'src/generated/prisma/enums';
import {
  resolveActiveTenantId,
  resolveBootstrapParts,
  toPurchaseBadges,
  toRewardLevels,
} from './me-bootstrap';

const OWN = '11111111-1111-4111-8111-111111111111';
const OTHER = '3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42';

describe('resolveBootstrapParts', () => {
  it.each([
    ['creator', true, false, true],
    ['super_admin', true, false, true],
    ['admin', true, false, false],
    ['teacher', false, false, false],
    ['student', false, true, false],
  ])('%s', (role, badges, rewardLevels, activeTenantFromQuery) => {
    expect(resolveBootstrapParts(role)).toEqual({
      badges,
      rewardLevels,
      activeTenantFromQuery,
    });
  });
});

describe('resolveActiveTenantId', () => {
  it("oddiy rollar — doim o'z tenanti, query e'tiborsiz", () => {
    expect(resolveActiveTenantId('admin', OWN, OTHER)).toBe(OWN);
    expect(resolveActiveTenantId('teacher', OWN, undefined)).toBe(OWN);
    expect(resolveActiveTenantId('student', OWN, 'xato')).toBe(OWN);
  });

  it('super_admin/creator — query dagi UUID', () => {
    expect(resolveActiveTenantId('super_admin', OWN, OTHER)).toBe(OTHER);
    expect(resolveActiveTenantId('creator', OWN, [OTHER, OWN])).toBe(OTHER);
  });

  it('super_admin — berilmagan yoki UUID emas → null (400 emas)', () => {
    expect(resolveActiveTenantId('super_admin', OWN, undefined)).toBeNull();
    expect(resolveActiveTenantId('super_admin', OWN, '')).toBeNull();
    expect(resolveActiveTenantId('creator', OWN, 'null')).toBeNull();
    expect(resolveActiveTenantId('creator', OWN, { a: 1 })).toBeNull();
  });
});

describe('toPurchaseBadges', () => {
  it("statuslar bo'yicha sanaydi, yig'indi — purchasesToHandle", () => {
    expect(
      toPurchaseBadges([
        { status: PurchaseStatus.pending, _count: { _all: 3 } },
        { status: PurchaseStatus.approved, _count: { _all: 2 } },
      ]),
    ).toEqual({
      pendingPurchases: 3,
      approvedPurchases: 2,
      purchasesToHandle: 5,
    });
  });

  it("yo'q status — 0", () => {
    expect(
      toPurchaseBadges([
        { status: PurchaseStatus.approved, _count: { _all: 1 } },
      ]),
    ).toEqual({
      pendingPurchases: 0,
      approvedPurchases: 1,
      purchasesToHandle: 1,
    });
    expect(toPurchaseBadges([])).toEqual({
      pendingPurchases: 0,
      approvedPurchases: 0,
      purchasesToHandle: 0,
    });
  });
});

describe('toRewardLevels', () => {
  it('aggregate natijasini tekis obyektga aylantiradi', () => {
    expect(
      toRewardLevels({
        _min: { coinPrice: 50 },
        _max: { coinPrice: 400 },
        _count: { _all: 7 },
      }),
    ).toEqual({ minPrice: 50, maxPrice: 400, activeCount: 7 });
  });

  it("faol sovg'a yo'q — narxlar null", () => {
    expect(
      toRewardLevels({
        _min: { coinPrice: null },
        _max: { coinPrice: null },
        _count: { _all: 0 },
      }),
    ).toEqual({ minPrice: null, maxPrice: null, activeCount: 0 });
  });
});
