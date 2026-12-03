import { Injectable } from '@nestjs/common';
import type { User as TelegramUser } from 'grammy/types';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import type { TelegramAccount } from 'src/generated/prisma/client';
import { TelegramLinkKind, TelegramLinkVia } from 'src/generated/prisma/enums';
import { hashToken } from 'src/common/utils/token-hash';
import { ACTIVE_STUDENT_WHERE } from 'src/common/utils/user-role-checks';
import { ACTIVE_ACCOUNT_WHERE } from 'src/auth/constants/active-account';
import {
  ADMIN_PHONE_REQUEST_TTL_MS,
  MAX_PARENTS_PER_STUDENT,
} from '../constants/telegram';
import { isLinkTokenFormat } from '../utils/link-token';
import { normalizeUzPhone } from '../utils/phone';
import { LinkedItem } from '../i18n';

export type LinkErrorCode = 'invalid' | 'inactive' | 'limit';

// Bot foydalanuvchiga tushunarli matn bilan javob beradigan xato
export class LinkError extends Error {
  constructor(readonly code: LinkErrorCode) {
    super(code);
  }
}

export interface TokenLinkResult {
  kind: TelegramLinkKind;
  name: string;
  tenantName: string;
}

export type PhoneLinkResult =
  | { kind: 'notOwn' }
  | { kind: 'invalid' }
  | { kind: 'notFound' }
  | {
      kind: 'linked';
      linked: LinkedItem[];
      limited: LinkedItem[];
      // Raqam admin `phone` iga mos keldi — panelda tasdiqlash kutiladi
      adminRequests: LinkedItem[];
    };

// Faol tenant va (rolga mos) faol user — ulanish shu shartda amal qiladi
const ACTIVE_TENANT = { isActive: true, isDeleted: false } as const;

// Bitta ota-ona telefon orqali ulanadigan o'quvchilar soni chegarasi (noto'g'ri ma'lumotdan himoya)
const MAX_PHONE_MATCHES = 20;

/**
 * Telegram akkaunti ↔ tenant useri bog'lanishlari. Uzish — soft delete, qayta ulanganda
 * shu qator tiklanadi (`@@unique([accountId, userId])`).
 */
@Injectable()
export class TelegramLinksService {
  constructor(private readonly prisma: PrismaService) {}

  // Har bir update'da: akkaunt ma'lumoti yangilanadi; foydalanuvchi yozgan — demak bloklamagan
  touchAccount(from: TelegramUser): Promise<TelegramAccount> {
    const data = {
      username: from.username ?? null,
      firstName: from.first_name.slice(0, 128),
      lastName: from.last_name?.slice(0, 128) ?? null,
      languageCode: from.language_code ?? null,
    };
    return this.prisma.telegramAccount.upsert({
      where: { telegramId: BigInt(from.id) },
      create: { telegramId: BigInt(from.id), ...data },
      update: {
        ...data,
        lastSeenAt: new Date(),
        isBlocked: false,
        blockedAt: null,
      },
    });
  }

  async setBlocked(accountId: string, blocked: boolean): Promise<void> {
    await this.prisma.telegramAccount.update({
      where: { id: accountId },
      data: { isBlocked: blocked, blockedAt: blocked ? new Date() : null },
    });
  }

  /**
   * Bir martalik havola orqali ulash. Token, rol va limit tekshiruvi bitta tx'da: xato
   * bo'lsa token ishlatilmagan holda qoladi.
   */
  async consumeToken(
    account: TelegramAccount,
    rawToken: string,
  ): Promise<TokenLinkResult> {
    if (!isLinkTokenFormat(rawToken)) throw new LinkError('invalid');
    const tokenHash = hashToken(rawToken);

    return this.prisma.$transaction(async (tx) => {
      // Shartli band qilish — bir token ikki marta ishlatilmaydi (parallel /start)
      const { count } = await tx.telegramLinkToken.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (count === 0) throw new LinkError('invalid');

      const token = await tx.telegramLinkToken.findUniqueOrThrow({
        where: { tokenHash },
        select: {
          kind: true,
          tenantId: true,
          user: {
            select: {
              id: true,
              fullName: true,
              tenantId: true,
              isActive: true,
              isDeleted: true,
              role: { select: { name: true } },
              tenant: {
                select: { name: true, isActive: true, isDeleted: true },
              },
            },
          },
        },
      });
      const { user } = token;
      const expectedRole =
        token.kind === TelegramLinkKind.parent ? 'student' : 'admin';
      if (
        !user.isActive ||
        user.isDeleted ||
        user.tenantId !== token.tenantId ||
        !user.tenant.isActive ||
        user.tenant.isDeleted ||
        user.role.name !== expectedRole
      ) {
        throw new LinkError('inactive');
      }

      if (token.kind === TelegramLinkKind.parent) {
        await this.assertParentSlot(tx, user.id, account.id);
      } else {
        // Bitta admin userga bitta Telegram akkaunt — boshqa akkauntdagi ulanish uziladi
        await tx.telegramLink.updateMany({
          where: {
            userId: user.id,
            kind: TelegramLinkKind.admin,
            isDeleted: false,
            accountId: { not: account.id },
          },
          data: { isDeleted: true, deletedAt: new Date() },
        });
      }

      await this.upsertLink(tx, {
        accountId: account.id,
        tenantId: user.tenantId,
        userId: user.id,
        kind: token.kind,
        linkedVia: TelegramLinkVia.invite,
        phone: null,
        overwriteActive: true,
      });

      return {
        kind: token.kind,
        name: user.fullName,
        tenantName: user.tenant.name,
      };
    });
  }

  /**
   * Kontakt orqali ulash: kontakt foydalanuvchining o'ziniki bo'lishi shart. Barcha tenantlardan
   * `parentPhone` shu raqamga teng faol o'quvchilar ulanadi. Raqam faol admin `phone` iga mos
   * kelsa — ulanish darhol bo'lmaydi, tasdiqlash so'rovi yaratiladi (admin panelda tasdiqlaydi:
   * raqamning o'zi admin huquqini berishi uchun yetarli dalil emas).
   */
  async linkByPhone(
    account: TelegramAccount,
    contact: { phone_number: string; user_id?: number },
  ): Promise<PhoneLinkResult> {
    if (
      contact.user_id === undefined ||
      BigInt(contact.user_id) !== account.telegramId
    ) {
      return { kind: 'notOwn' };
    }
    const phone = normalizeUzPhone(contact.phone_number);
    if (!phone) return { kind: 'invalid' };

    const students = await this.prisma.user.findMany({
      where: {
        parentPhone: phone,
        ...ACTIVE_STUDENT_WHERE,
        tenant: ACTIVE_TENANT,
      },
      select: {
        id: true,
        fullName: true,
        tenantId: true,
        tenant: { select: { name: true } },
      },
      orderBy: { id: 'asc' },
      take: MAX_PHONE_MATCHES,
    });
    const admins = await this.prisma.user.findMany({
      where: { phone, ...ACTIVE_ACCOUNT_WHERE, role: { name: 'admin' } },
      select: {
        id: true,
        fullName: true,
        tenantId: true,
        tenant: { select: { name: true } },
      },
      orderBy: { id: 'asc' },
      take: MAX_PHONE_MATCHES,
    });
    if (!students.length && !admins.length) return { kind: 'notFound' };

    const adminRequests: LinkedItem[] = [];
    const expiresAt = new Date(Date.now() + ADMIN_PHONE_REQUEST_TTL_MS);
    for (const a of admins) {
      // Qayta ulashilsa so'rov yangilanadi (muddat qaytadan boshlanadi)
      await this.prisma.telegramLinkRequest.upsert({
        where: { accountId_userId: { accountId: account.id, userId: a.id } },
        create: {
          accountId: account.id,
          userId: a.id,
          tenantId: a.tenantId,
          phone,
          expiresAt,
        },
        update: { tenantId: a.tenantId, phone, expiresAt, confirmedAt: null },
      });
      adminRequests.push({ name: a.fullName, tenantName: a.tenant.name });
    }

    const linked: LinkedItem[] = [];
    const limited: LinkedItem[] = [];
    // Har bir o'quvchi alohida tx'da: biriga limit tushsa, boshqalari ulanadi
    for (const s of students) {
      const item = { name: s.fullName, tenantName: s.tenant.name };
      try {
        await this.prisma.$transaction(async (tx) => {
          await this.assertParentSlot(tx, s.id, account.id);
          await this.upsertLink(tx, {
            accountId: account.id,
            tenantId: s.tenantId,
            userId: s.id,
            kind: TelegramLinkKind.parent,
            linkedVia: TelegramLinkVia.phone,
            phone,
            // Havola orqali allaqachon ulangan bo'lsa — o'zgartirilmaydi
            overwriteActive: false,
          });
        });
        linked.push(item);
      } catch (err) {
        if (err instanceof LinkError && err.code === 'limit')
          limited.push(item);
        else throw err;
      }
    }
    return { kind: 'linked', linked, limited, adminRequests };
  }

  // Akkauntning faol ulanishlari (user va tenant faol bo'lganlari)
  activeLinks(accountId: string, kind?: TelegramLinkKind) {
    return this.prisma.telegramLink.findMany({
      where: {
        accountId,
        isDeleted: false,
        ...(kind ? { kind } : {}),
        user: { isActive: true, isDeleted: false, tenant: ACTIVE_TENANT },
      },
      select: {
        id: true,
        kind: true,
        tenantId: true,
        userId: true,
        user: { select: { fullName: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  findActiveLink(accountId: string, linkId: string) {
    return this.prisma.telegramLink.findFirst({
      where: { id: linkId, accountId, isDeleted: false },
      select: {
        id: true,
        kind: true,
        tenantId: true,
        user: { select: { fullName: true } },
        tenant: { select: { name: true } },
      },
    });
  }

  async unlink(accountId: string, linkId: string): Promise<boolean> {
    const { count } = await this.prisma.telegramLink.updateMany({
      where: { id: linkId, accountId, isDeleted: false },
      data: { isDeleted: true, deletedAt: new Date() },
    });
    return count > 0;
  }

  /**
   * O'quvchiga yana bitta ota-ona ulana oladimi. O'quvchi qatori qulflanadi — parallel
   * ulanishlar limitdan oshib ketmaydi.
   */
  private async assertParentSlot(
    tx: Prisma.TransactionClient,
    studentId: string,
    accountId: string,
  ) {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId}::uuid FOR UPDATE`;
    const others = await tx.telegramLink.count({
      where: {
        userId: studentId,
        kind: TelegramLinkKind.parent,
        isDeleted: false,
        accountId: { not: accountId },
      },
    });
    if (others >= MAX_PARENTS_PER_STUDENT) throw new LinkError('limit');
  }

  private async upsertLink(
    tx: Prisma.TransactionClient,
    data: {
      accountId: string;
      tenantId: string;
      userId: string;
      kind: TelegramLinkKind;
      linkedVia: TelegramLinkVia;
      phone: string | null;
      overwriteActive: boolean;
    },
  ) {
    const existing = await tx.telegramLink.findUnique({
      where: {
        accountId_userId: { accountId: data.accountId, userId: data.userId },
      },
      select: { id: true, isDeleted: true },
    });

    if (!existing) {
      await tx.telegramLink.create({
        data: {
          accountId: data.accountId,
          tenantId: data.tenantId,
          userId: data.userId,
          kind: data.kind,
          linkedVia: data.linkedVia,
          phone: data.phone,
        },
      });
      return;
    }
    if (!existing.isDeleted && !data.overwriteActive) return;

    await tx.telegramLink.update({
      where: { id: existing.id },
      data: {
        kind: data.kind,
        linkedVia: data.linkedVia,
        phone: data.phone,
        isDeleted: false,
        deletedAt: null,
      },
    });
  }
}
