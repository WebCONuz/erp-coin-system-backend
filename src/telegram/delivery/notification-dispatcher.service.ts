import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import {
  NotificationEvent,
  NotificationStatus,
} from 'src/generated/prisma/enums';
import { getTenantTimezone } from 'src/common/utils/tenant-time';
import { quietHoursEnd } from 'src/notifications/utils/quiet-hours';
import { DISPATCH_BATCH } from '../constants/telegram';
import { sameState } from '../render/session-check';
import {
  DispatchResult,
  TelegramRenderService,
} from '../render/telegram-render.service';

/**
 * Vaqti kelgan hodisalarni (`pending`, `sendAfter <= now`) yetkazishlarga tarqatadi.
 * Bir nechta instance xavfsiz: qatorlar `FOR UPDATE SKIP LOCKED` bilan olinadi. Biznes tx
 * shu hodisani qayta saqlasa, u qulf bo'shashini kutadi va hodisa yana `pending` bo'ladi.
 */
@Injectable()
export class NotificationDispatcherService {
  private readonly logger = new Logger(NotificationDispatcherService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly render: TelegramRenderService,
  ) {}

  // Tarqatilgan hodisalar soni (0 — navbat bo'sh)
  async run(): Promise<number> {
    let count = 0;
    while (count < DISPATCH_BATCH) {
      // Har bir hodisa alohida tx'da: DB xatosi tx'ni buzadi, boshqa hodisalarga ta'sir qilmasin
      const claimed: { id: string | null } = { id: null };
      try {
        const found = await this.prisma.$transaction(async (tx) => {
          const [row] = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM notifications
            WHERE status = 'pending' AND send_after <= now()
            ORDER BY send_after
            LIMIT 1
            FOR UPDATE SKIP LOCKED`;
          if (!row) return false;
          claimed.id = row.id;
          await this.dispatchOne(tx, row.id);
          return true;
        });
        if (!found) break;
        count++;
      } catch (err) {
        if (!claimed.id) throw err;
        // Buzuq hodisa navbatni to'xtatmasin — bir daqiqadan keyin qayta urinadi
        this.logger.error(
          `Hodisani tarqatib bo'lmadi [${claimed.id}]: ${err instanceof Error ? err.message : String(err)}`,
        );
        await this.prisma.notification
          .update({
            where: { id: claimed.id },
            data: { sendAfter: new Date(Date.now() + 60_000) },
          })
          .catch(() => undefined);
        count++;
      }
    }
    return count;
  }

  private async dispatchOne(tx: Prisma.TransactionClient, id: string) {
    const n = await tx.notification.findUniqueOrThrow({ where: { id } });

    // Sokin soatlar (tenant timezone'i) — xabar ertalabga suriladi
    const tz = await getTenantTimezone(this.prisma, n.tenantId);
    const deferTo = quietHoursEnd(tz, new Date());
    if (deferTo) {
      await tx.notification.update({
        where: { id },
        data: { sendAfter: deferTo },
      });
      return;
    }

    const isCorrection = n.notifiedAt !== null;
    let result: DispatchResult | null = null;
    if (
      n.event === NotificationEvent.session_check &&
      n.sessionId &&
      n.studentId
    ) {
      result = await this.render.sessionCheck(
        tx,
        {
          tenantId: n.tenantId,
          sessionId: n.sessionId,
          studentId: n.studentId,
        },
        isCorrection,
      );
    } else if (
      n.event === NotificationEvent.purchase_status &&
      n.purchaseId &&
      n.studentId
    ) {
      result = await this.render.purchaseStatus(tx, {
        tenantId: n.tenantId,
        purchaseId: n.purchaseId,
        studentId: n.studentId,
      });
    } else if (n.event === NotificationEvent.purchase_new && n.purchaseId) {
      result = await this.render.purchaseNew(tx, {
        tenantId: n.tenantId,
        purchaseId: n.purchaseId,
      });
    }

    if (!result) {
      await tx.notification.update({
        where: { id },
        data: { status: NotificationStatus.skipped },
      });
      return;
    }

    // Qayta saqlangan, lekin holat o'zgarmagan — xabar takrorlanmaydi
    if (n.lastState !== null && sameState(n.lastState, result.state)) {
      await tx.notification.update({
        where: { id },
        data: { status: NotificationStatus.dispatched },
      });
      return;
    }

    if (result.messages.length) {
      await tx.notificationDelivery.createMany({
        data: result.messages.map((m) => ({
          notificationId: id,
          accountId: m.accountId,
          text: m.text,
          replyMarkup: (m.replyMarkup ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
        })),
      });
    }

    await tx.notification.update({
      where: { id },
      data: {
        status: NotificationStatus.dispatched,
        lastState: result.state,
        ...(result.messages.length ? { notifiedAt: new Date() } : {}),
      },
    });
  }
}
