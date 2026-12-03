import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { SESSION_CHECK_DEBOUNCE_MS } from './constants/notification-types';

/**
 * Xabar navbatiga (outbox) yozish — biznes tranzaksiyasi ichida chaqiriladi: amal bekor
 * bo'lsa xabar ham yozilmaydi, Telegram ishlamasa ham amal saqlanadi. Matn bu yerda
 * yasalmaydi — worker yuborish paytida DB'dagi joriy holatdan yasaydi.
 * Ulangan qabul qiluvchi bo'lmasa qator yozilmaydi (navbat bo'sh hodisalar bilan to'lmaydi).
 */
@Injectable()
export class NotificationsService {
  /**
   * Yo'qlama/natija saqlandi. Har bir o'quvchi uchun bitta qator (`chk:<sessionId>:<studentId>`):
   * qayta saqlashda u yana `pending` bo'ladi va muddati yangilanadi. O'quvchilar soniga
   * bog'liq bo'lmagan bitta so'rov.
   */
  async enqueueSessionCheck(
    tx: Prisma.TransactionClient,
    params: { tenantId: string; sessionId: string; studentIds: string[] },
  ): Promise<void> {
    if (!params.studentIds.length) return;
    const sendAfter = new Date(Date.now() + SESSION_CHECK_DEBOUNCE_MS);
    const keyPrefix = `chk:${params.sessionId}:`;

    await tx.$executeRaw`
      INSERT INTO notifications
        (id, event, dedupe_key, status, send_after, created_at, updated_at,
         tenant_id, student_id, session_id)
      SELECT gen_random_uuid(), 'session_check'::"NotificationEvent",
             ${keyPrefix} || s.id::text, 'pending'::"NotificationStatus",
             ${sendAfter}, now(), now(),
             ${params.tenantId}::uuid, s.id, ${params.sessionId}::uuid
      FROM unnest(${params.studentIds}::uuid[]) AS s(id)
      WHERE EXISTS (
        SELECT 1 FROM telegram_links l
        WHERE l.user_id = s.id AND l.kind = 'parent' AND l.is_deleted = false
      )
      ON CONFLICT (dedupe_key) DO UPDATE
        SET status = 'pending', send_after = EXCLUDED.send_after, updated_at = now()`;
  }

  /**
   * Ota-onaga xarid holati (sotib oldi / tasdiqlandi / topshirildi / bekor qilindi). Bitta
   * xarid — bitta qator (`pst:<purchaseId>`): har bir o'zgarishda yana `pending` bo'ladi, worker
   * joriy holatni yuboradi (tez ketma-ket o'zgarishda faqat oxirgisi ketadi).
   */
  async enqueuePurchaseStatus(
    tx: Prisma.TransactionClient,
    params: { tenantId: string; purchaseId: string; studentId: string },
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO notifications
        (id, event, dedupe_key, status, send_after, created_at, updated_at,
         tenant_id, student_id, purchase_id)
      SELECT gen_random_uuid(), 'purchase_status'::"NotificationEvent",
             ${`pst:${params.purchaseId}`}, 'pending'::"NotificationStatus",
             now(), now(), now(), ${params.tenantId}::uuid,
             ${params.studentId}::uuid, ${params.purchaseId}::uuid
      WHERE EXISTS (
        SELECT 1 FROM telegram_links l
        WHERE l.user_id = ${params.studentId}::uuid AND l.kind = 'parent'
          AND l.is_deleted = false
      )
      ON CONFLICT (dedupe_key) DO UPDATE
        SET status = 'pending', send_after = now(), updated_at = now()`;
  }

  // Yangi xarid — tenantda ulangan admin bo'lsa darhol (sokin soatlardan tashqari) yuboriladi
  async enqueuePurchase(
    tx: Prisma.TransactionClient,
    params: { tenantId: string; purchaseId: string },
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO notifications
        (id, event, dedupe_key, status, send_after, created_at, updated_at,
         tenant_id, purchase_id)
      SELECT gen_random_uuid(), 'purchase_new'::"NotificationEvent",
             ${`pur:${params.purchaseId}`}, 'pending'::"NotificationStatus",
             now(), now(), now(), ${params.tenantId}::uuid, ${params.purchaseId}::uuid
      WHERE EXISTS (
        SELECT 1 FROM telegram_links l
        WHERE l.tenant_id = ${params.tenantId}::uuid AND l.kind = 'admin'
          AND l.is_deleted = false
      )
      ON CONFLICT (dedupe_key) DO NOTHING`;
  }
}
