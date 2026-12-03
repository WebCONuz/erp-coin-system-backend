import { HttpException, Injectable, Logger } from '@nestjs/common';
import { Api } from 'grammy';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  NotificationDeliveryStatus,
  PurchaseStatus,
  TelegramLinkKind,
} from 'src/generated/prisma/enums';
import { ACTIVE_ACCOUNT_WHERE } from 'src/auth/constants/active-account';
import { requestContext } from 'src/common/context/request-context';
import { PurchasesService } from 'src/purchases/purchases.service';
import { AdminSettablePurchaseStatus } from 'src/purchases/dto/update-purchase-status.dto';
import { messages } from '../i18n';
import { buildPurchaseMessage, purchaseKeyboard } from '../render/purchase';
import { TelegramRenderService } from '../render/telegram-render.service';
import { PurchaseAction } from '../utils/callback-data';

const ACTION_STATUS: Partial<
  Record<PurchaseAction, AdminSettablePurchaseStatus>
> = {
  a: PurchaseStatus.approved,
  d: PurchaseStatus.delivered,
  x: PurchaseStatus.cancelled,
};

export interface PurchaseActionReply {
  // callback javobi (qisqa bildirishnoma)
  answer: string;
  alert: boolean;
  // Bosilgan xabarning yangi ko'rinishi (null — o'zgartirilmaydi)
  text: string | null;
  replyMarkup: ReturnType<typeof purchaseKeyboard> | null;
}

/**
 * Admin Telegram'da xarid tugmasini bosdi. Har safar qayta tekshiriladi: akkaunt shu
 * tenantning faol `admin` useriga ulangan. Holat mavjud `PurchasesService.updateStatus()`
 * orqali o'zgaradi (audit, coin qaytarish, ikki marta bosishdan himoya — o'sha yerda).
 */
@Injectable()
export class PurchaseActionsService {
  private readonly logger = new Logger(PurchaseActionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly purchases: PurchasesService,
    private readonly render: TelegramRenderService,
  ) {}

  async handle(
    accountId: string,
    action: PurchaseAction,
    purchaseId: string,
    api: Api,
    clickedMessage: { chatId: number; messageId: number } | null,
  ): Promise<PurchaseActionReply> {
    const t = messages();
    const purchase = await this.prisma.purchase.findFirst({
      where: { id: purchaseId, isDeleted: false },
      select: { tenantId: true },
    });
    if (!purchase) {
      return {
        answer: t.purchase.notFound,
        alert: true,
        text: null,
        replyMarkup: null,
      };
    }

    const link = await this.prisma.telegramLink.findFirst({
      where: {
        accountId,
        tenantId: purchase.tenantId,
        kind: TelegramLinkKind.admin,
        isDeleted: false,
        user: { ...ACTIVE_ACCOUNT_WHERE, role: { name: 'admin' } },
      },
      select: { userId: true },
    });
    if (!link) {
      return {
        answer: t.purchase.noAccess,
        alert: true,
        text: null,
        replyMarkup: null,
      };
    }

    let answer = t.purchase.done;
    let alert = false;
    const status = ACTION_STATUS[action];
    if (status) {
      try {
        // Audit yozuvida manba ko'rinsin (IP yo'q, user-agent — bot)
        await requestContext.run({ userAgent: 'telegram-bot' }, () =>
          this.purchases.updateStatus(
            purchaseId,
            purchase.tenantId,
            link.userId,
            {
              status,
            },
          ),
        );
      } catch (err) {
        if (!(err instanceof HttpException)) throw err;
        // Masalan, boshqa admin allaqachon o'zgartirgan — joriy holat ko'rsatiladi
        answer = httpMessage(err);
        alert = true;
      }
    }

    const view = await this.prisma.$transaction((tx) =>
      this.render.purchaseView(tx, purchaseId),
    );
    if (!view) {
      return {
        answer: t.purchase.notFound,
        alert: true,
        text: null,
        replyMarkup: null,
      };
    }
    const text = buildPurchaseMessage(view, t);

    // Holat o'zgargan bo'lsa — boshqa adminlardagi xabarlar ham yangilanadi
    if (status && !alert) {
      await this.refreshOtherMessages(
        api,
        purchaseId,
        text,
        view,
        clickedMessage,
      );
    }

    return {
      answer: action === 'c' || action === 'b' ? '' : answer,
      alert,
      text,
      replyMarkup: purchaseKeyboard(view, t, action === 'c'),
    };
  }

  private async refreshOtherMessages(
    api: Api,
    purchaseId: string,
    text: string,
    view: Parameters<typeof purchaseKeyboard>[0],
    clicked: { chatId: number; messageId: number } | null,
  ) {
    const deliveries = await this.prisma.notificationDelivery.findMany({
      where: {
        status: NotificationDeliveryStatus.sent,
        telegramMessageId: { not: null },
        notification: { purchaseId },
      },
      select: {
        telegramMessageId: true,
        account: { select: { telegramId: true } },
      },
    });
    const replyMarkup = purchaseKeyboard(view, messages());

    for (const d of deliveries) {
      const chatId = Number(d.account.telegramId);
      const messageId = Number(d.telegramMessageId);
      if (
        clicked &&
        clicked.chatId === chatId &&
        clicked.messageId === messageId
      ) {
        continue;
      }
      try {
        await api.editMessageText(chatId, messageId, text, {
          parse_mode: 'HTML',
          reply_markup: replyMarkup,
        });
      } catch (err) {
        // Xabar o'chirilgan yoki o'zgarmagan — muhim emas
        this.logger.debug(`Xarid xabari yangilanmadi: ${String(err)}`);
      }
    }
  }
}

function httpMessage(err: HttpException): string {
  const body = err.getResponse();
  const message =
    typeof body === 'object' && body !== null && 'message' in body
      ? body.message
      : err.message;
  const text = Array.isArray(message) ? message.join(', ') : String(message);
  // callback javobi 200 belgigacha
  return text.slice(0, 200);
}
