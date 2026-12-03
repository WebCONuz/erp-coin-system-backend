import { PurchaseStatus } from 'src/generated/prisma/enums';
import { uz } from '../i18n/uz';
import {
  buildPurchaseMessage,
  buildPurchaseStatusMessage,
  purchaseKeyboard,
  PurchaseView,
} from './purchase';

const ID = '3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42';
const view = (
  status: PurchaseStatus,
  actorName: string | null = null,
): PurchaseView => ({
  id: ID,
  tenantName: 'Markaz',
  studentName: 'Ali & Vali',
  rewardTitle: 'Daftar',
  coinSpent: 50,
  status,
  actorName,
});

const callbacks = (status: PurchaseStatus, confirm = false) =>
  purchaseKeyboard(view(status), uz, confirm)
    .inline_keyboard.flat()
    .map((b) => b.callback_data);

describe('purchase message', () => {
  it('ota-onaga holat xabari — har bir holat matni, escape', () => {
    for (const status of Object.values(PurchaseStatus)) {
      const text = buildPurchaseStatusMessage(view(status), uz);
      expect(text).toContain(uz.purchaseStatus.status[status]);
      expect(text).toContain('Ali &amp; Vali');
      expect(text).toContain('Markaz');
    }
  });

  it('matn — escape, narx, holat', () => {
    const text = buildPurchaseMessage(view(PurchaseStatus.pending), uz);
    expect(text).toContain('Ali &amp; Vali');
    expect(text).toContain('Daftar (50 coin)');
    expect(text).toContain(uz.purchase.status.pending);
  });

  it('kim tasdiqlagani — faqat pending bo‘lmaganda', () => {
    expect(
      buildPurchaseMessage(view(PurchaseStatus.approved, 'Admin'), uz),
    ).toContain('Admin');
  });

  it('tugmalar xarid oqimiga mos', () => {
    expect(callbacks(PurchaseStatus.pending)).toEqual([
      `pa:a:${ID}`,
      `pa:c:${ID}`,
    ]);
    expect(callbacks(PurchaseStatus.approved)).toEqual([
      `pa:d:${ID}`,
      `pa:c:${ID}`,
    ]);
    expect(callbacks(PurchaseStatus.pending, true)).toEqual([
      `pa:x:${ID}`,
      `pa:b:${ID}`,
    ]);
    expect(callbacks(PurchaseStatus.delivered)).toEqual([]);
    expect(callbacks(PurchaseStatus.cancelled)).toEqual([]);
  });

  it('callback_data 64 baytdan oshmaydi', () => {
    for (const data of callbacks(PurchaseStatus.pending)) {
      expect(Buffer.byteLength(data)).toBeLessThanOrEqual(64);
    }
  });
});
