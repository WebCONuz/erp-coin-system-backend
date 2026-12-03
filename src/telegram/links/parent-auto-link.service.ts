import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { TelegramLinkKind, TelegramLinkVia } from 'src/generated/prisma/enums';
import { TelegramBotService } from '../bot/telegram-bot.service';
import { MAX_PARENTS_PER_STUDENT } from '../constants/telegram';
import { messages } from '../i18n';

export interface AutoLinkedParents {
  telegramIds: bigint[];
  // Xabar matni uchun (faqat kimdir ulangan bo'lsa to'ldiriladi)
  student: { name: string; tenantName: string } | null;
}

const NONE: AutoLinkedParents = { telegramIds: [], student: null };

/**
 * Admin o'quvchiga `parentPhone` yozganda (yaratish yoki o'zgartirish): shu raqamni avval
 * Telegram kontakti orqali tasdiqlagan ota-ona akkauntlari bu o'quvchiga ham avtomatik
 * ulanadi — ota-ona botda qayta raqam ulashishi shart emas. Raqam egaligi kontakt bilan
 * isbotlangan, raqamni o'quvchiga admin biriktirgan — telefon orqali qo'lda ulash bilan bir xil
 * ishonch darajasi.
 */
@Injectable()
export class ParentAutoLinkService {
  private readonly logger = new Logger(ParentAutoLinkService.name);

  constructor(private readonly bot: TelegramBotService) {}

  /**
   * Biznes tx ichida chaqiriladi (user yozuvi bilan birga). O'quvchi faol student ekanini
   * chaqiruvchi tekshiradi. Limit (`MAX_PARENTS_PER_STUDENT`) saqlanadi: joy qolmasa qolganlari
   * ulanmaydi. Allaqachon faol ulangan akkaunt o'zgarmaydi.
   */
  async linkKnownParents(
    tx: Prisma.TransactionClient,
    student: { id: string; tenantId: string; parentPhone: string },
  ): Promise<AutoLinkedParents> {
    const phone = student.parentPhone;
    // Shu raqam bilan telefon orqali faol ulangan (raqamini tasdiqlagan) ota-onalar
    const accounts = await tx.telegramAccount.findMany({
      where: {
        links: {
          some: {
            kind: TelegramLinkKind.parent,
            linkedVia: TelegramLinkVia.phone,
            phone,
            isDeleted: false,
          },
        },
      },
      select: { id: true, telegramId: true },
      orderBy: { createdAt: 'asc' },
      take: MAX_PARENTS_PER_STUDENT,
    });
    if (!accounts.length) return NONE;

    // Limit tekshiruvi parallel ulanishlar bilan to'qnashmasligi uchun (assertParentSlot kabi)
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${student.id}::uuid FOR UPDATE`;
    const active = await tx.telegramLink.findMany({
      where: {
        userId: student.id,
        kind: TelegramLinkKind.parent,
        isDeleted: false,
      },
      select: { accountId: true },
    });
    const activeIds = new Set(active.map((l) => l.accountId));
    let slots = MAX_PARENTS_PER_STUDENT - activeIds.size;

    const telegramIds: bigint[] = [];
    for (const acc of accounts) {
      if (activeIds.has(acc.id)) continue;
      if (slots <= 0) break;
      const data = {
        kind: TelegramLinkKind.parent,
        linkedVia: TelegramLinkVia.phone,
        phone,
        tenantId: student.tenantId,
        isDeleted: false,
        deletedAt: null,
      };
      await tx.telegramLink.upsert({
        where: { accountId_userId: { accountId: acc.id, userId: student.id } },
        create: { ...data, accountId: acc.id, userId: student.id },
        update: data,
      });
      slots--;
      telegramIds.push(acc.telegramId);
    }
    if (!telegramIds.length) return NONE;

    const row = await tx.user.findUniqueOrThrow({
      where: { id: student.id },
      select: { fullName: true, tenant: { select: { name: true } } },
    });
    return {
      telegramIds,
      student: { name: row.fullName, tenantName: row.tenant.name },
    };
  }

  // Tx'dan keyin, ixtiyoriy: xabar ketmasa ham ulanish saqlangan
  async notify(result: AutoLinkedParents | null): Promise<void> {
    if (!result?.student || !this.bot.isEnabled()) return;
    const text = messages().link.childAutoLinked(result.student);
    for (const id of result.telegramIds) {
      await this.bot.api
        .sendMessage(Number(id), text, { parse_mode: 'HTML' })
        .catch((err: unknown) =>
          this.logger.warn(
            `Yangi farzand xabari yuborilmadi: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
    }
  }
}
