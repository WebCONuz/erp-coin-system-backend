import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationDeliveryStatus } from 'src/generated/prisma/enums';
import { Prisma } from 'src/generated/prisma/client';
import { TelegramBotService } from '../bot/telegram-bot.service';
import {
  SEND_BATCH,
  SEND_GAP_MS,
  SENDING_LOCK_MS,
} from '../constants/telegram';
import { classifySendError } from '../utils/send-error';

interface ClaimedDelivery {
  id: string;
  text: string;
  reply_markup: Prisma.JsonValue | null;
  attempts: number;
  account_id: string;
  telegram_id: bigint;
  is_blocked: boolean;
}

const ERROR_MAX = 500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Yetkazishlarni Telegram'ga yuboradi. Qatorlar `sending` holatiga shartli o'tkazib olinadi
 * (`SKIP LOCKED`) — bir nechta instance bir xabarni ikki marta yubormaydi; worker yiqilsa
 * `lockedUntil` o'tgach boshqasi qayta oladi.
 */
@Injectable()
export class DeliverySenderService {
  private readonly logger = new Logger(DeliverySenderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly bot: TelegramBotService,
  ) {}

  // Yuborishga olingan xabarlar soni (0 — navbat bo'sh)
  async run(): Promise<number> {
    const lockedUntil = new Date(Date.now() + SENDING_LOCK_MS);
    const rows = await this.prisma.$queryRaw<ClaimedDelivery[]>`
      UPDATE notification_deliveries d
      SET status = 'sending', locked_until = ${lockedUntil}, attempts = d.attempts + 1
      FROM telegram_accounts a
      WHERE a.id = d.account_id AND d.id IN (
        SELECT id FROM notification_deliveries
        WHERE (status = 'pending' AND next_attempt_at <= now())
           OR (status = 'sending' AND locked_until < now())
        ORDER BY next_attempt_at
        LIMIT ${SEND_BATCH}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING d.id, d.text, d.reply_markup, d.attempts, d.account_id,
                a.telegram_id, a.is_blocked`;

    for (const row of rows) {
      await this.sendOne(row);
      await sleep(SEND_GAP_MS);
    }
    return rows.length;
  }

  private async sendOne(row: ClaimedDelivery) {
    if (row.is_blocked) {
      await this.finish(row.id, NotificationDeliveryStatus.skipped, {
        lastError: 'blocked',
      });
      return;
    }

    try {
      const msg = await this.bot.api.sendMessage(
        Number(row.telegram_id),
        row.text,
        {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          ...(row.reply_markup
            ? { reply_markup: row.reply_markup as never }
            : {}),
        },
      );
      await this.finish(row.id, NotificationDeliveryStatus.sent, {
        sentAt: new Date(),
        telegramMessageId: BigInt(msg.message_id),
        lastError: null,
      });
    } catch (err) {
      const failure = classifySendError(err, row.attempts);
      const lastError = failure.error.slice(0, ERROR_MAX);

      if (failure.kind === 'blocked') {
        await this.prisma.telegramAccount.update({
          where: { id: row.account_id },
          data: { isBlocked: true, blockedAt: new Date() },
        });
        await this.finish(row.id, NotificationDeliveryStatus.skipped, {
          lastError,
        });
      } else if (failure.kind === 'retry') {
        await this.finish(row.id, NotificationDeliveryStatus.pending, {
          nextAttemptAt: new Date(Date.now() + failure.afterMs),
          lastError,
          // 429 — urinish hisoblanmaydi
          ...(failure.countAttempt ? {} : { attempts: { decrement: 1 } }),
        });
      } else {
        this.logger.warn(
          `Telegram xabar yuborilmadi [${row.id}]: ${lastError}`,
        );
        await this.finish(row.id, NotificationDeliveryStatus.failed, {
          lastError,
        });
      }
    }
  }

  private async finish(
    id: string,
    status: NotificationDeliveryStatus,
    data: Prisma.NotificationDeliveryUpdateInput,
  ) {
    await this.prisma.notificationDelivery.update({
      where: { id },
      data: { ...data, status, lockedUntil: null },
    });
  }
}
