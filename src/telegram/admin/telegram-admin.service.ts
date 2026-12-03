import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditActionType, Prisma } from 'src/generated/prisma/client';
import { TelegramLinkKind, TelegramLinkVia } from 'src/generated/prisma/enums';
import { AuditLogService } from 'src/audit-log/audit-log.service';
import { AUDIT_ENTITY } from 'src/audit-log/utils/audit-entry';
import { hashToken } from 'src/common/utils/token-hash';
import {
  ACTIVE_STUDENT_WHERE,
  assertActiveStudent,
} from 'src/common/utils/user-role-checks';
import { ReqUserType } from 'src/common/types';
import {
  ALL_NOTIFICATION_TYPES,
  NOTIFICATION_TYPES,
} from 'src/notifications/constants/notification-types';
import { isTenantTypeEnabled } from 'src/notifications/utils/notification-settings';
import { TelegramBotService } from '../bot/telegram-bot.service';
import {
  ADMIN_INVITE_TTL_MS,
  MAX_PARENTS_PER_STUDENT,
  PARENT_INVITE_TTL_MS,
  TELEGRAM_ERROR_CODES,
} from '../constants/telegram';
import { generateLinkToken } from '../utils/link-token';
import { messages } from '../i18n';
import {
  QueryTelegramLinksDto,
  UpdateNotificationSettingsDto,
} from './dto/telegram-admin.dto';

const LINK_SELECT = {
  id: true,
  kind: true,
  linkedVia: true,
  createdAt: true,
  user: { select: { id: true, fullName: true } },
  account: {
    select: {
      username: true,
      firstName: true,
      lastName: true,
      isBlocked: true,
    },
  },
} satisfies Prisma.TelegramLinkSelect;

@Injectable()
export class TelegramAdminService {
  private readonly logger = new Logger(TelegramAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly bot: TelegramBotService,
  ) {}

  // Ota-ona uchun bir martalik havola (7 kun). Har bir ota-onaga alohida havola
  async createStudentInvite(
    tenantId: string,
    studentId: string,
    actor: ReqUserType,
  ) {
    this.assertBotEnabled();
    await assertActiveStudent(this.prisma, tenantId, studentId);
    const invite = await this.createToken({
      tenantId,
      userId: studentId,
      kind: TelegramLinkKind.parent,
      ttlMs: PARENT_INVITE_TTL_MS,
      actor,
    });
    return {
      message: 'Ota-ona uchun Telegram havola yaratildi',
      data: { ...invite, maxParents: MAX_PARENTS_PER_STUDENT },
    };
  }

  // Admin o'zini botga ulashi uchun (15 daqiqa). Xodimlardan faqat `admin` roli
  async createAdminInvite(actor: ReqUserType) {
    this.assertBotEnabled();
    this.assertAdminRole(actor);
    const invite = await this.createToken({
      tenantId: actor.tenantId,
      userId: actor.id,
      kind: TelegramLinkKind.admin,
      ttlMs: ADMIN_INVITE_TTL_MS,
      actor,
    });
    return { message: 'Telegram havola yaratildi', data: invite };
  }

  async findLinks(tenantId: string, query: QueryTelegramLinksDto) {
    const { page = 1, limit = 20, studentId } = query;
    const where: Prisma.TelegramLinkWhereInput = {
      tenantId,
      kind: TelegramLinkKind.parent,
      isDeleted: false,
      ...(studentId ? { userId: studentId } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.telegramLink.findMany({
        where,
        select: LINK_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.telegramLink.count({ where }),
    ]);
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // Ota-ona ulanishini uzish (admin ulanishi — faqat egasi, /telegram/me orqali)
  async removeLink(tenantId: string, id: string, actor: ReqUserType) {
    const link = await this.prisma.telegramLink.findFirst({
      where: {
        id,
        tenantId,
        kind: TelegramLinkKind.parent,
        isDeleted: false,
      },
      select: { id: true, userId: true, linkedVia: true },
    });
    if (!link) throw new NotFoundException('Ulanish topilmadi');

    await this.prisma.$transaction([
      this.prisma.telegramLink.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: this.audit.data({
          tenantId,
          actorId: actor.id,
          action: AuditActionType.delete,
          entityType: AUDIT_ENTITY.telegramLink,
          entityId: id,
          changes: { studentId: link.userId, linkedVia: link.linkedVia },
        }),
      }),
    ]);
    return { message: 'Ulanish uzildi' };
  }

  async getMyLink(actor: ReqUserType) {
    const [link, pendingRequest] = await this.prisma.$transaction([
      this.prisma.telegramLink.findFirst({
        where: {
          userId: actor.id,
          kind: TelegramLinkKind.admin,
          isDeleted: false,
        },
        select: LINK_SELECT,
      }),
      // Botda raqam ulashilgan, hali tasdiqlanmagan eng oxirgi so'rov
      this.prisma.telegramLinkRequest.findFirst({
        where: {
          userId: actor.id,
          tenantId: actor.tenantId,
          confirmedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: {
          id: true,
          createdAt: true,
          updatedAt: true,
          expiresAt: true,
          account: {
            select: { username: true, firstName: true, lastName: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);
    return { data: { linked: !!link, link, pendingRequest } };
  }

  /**
   * Botda telefon raqamini ulashgan adminning so'rovini tasdiqlash. Faqat so'rov egasi (panelga
   * parol bilan kirgan admin) tasdiqlaydi — raqamning o'zi ulanish uchun yetarli emas.
   */
  async confirmMyRequest(actor: ReqUserType, requestId: string) {
    this.assertAdminRole(actor);
    const result = await this.prisma.$transaction(async (tx) => {
      // Shartli band qilish — so'rov ikki marta tasdiqlanmaydi
      const { count } = await tx.telegramLinkRequest.updateMany({
        where: {
          id: requestId,
          userId: actor.id,
          tenantId: actor.tenantId,
          confirmedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { confirmedAt: new Date() },
      });
      if (!count) {
        throw new NotFoundException("So'rov topilmadi yoki muddati o'tgan");
      }
      const request = await tx.telegramLinkRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: {
          accountId: true,
          phone: true,
          account: { select: { telegramId: true } },
          user: { select: { fullName: true } },
          tenant: { select: { name: true } },
        },
      });

      // Bitta admin userga bitta Telegram akkaunt — boshqa akkauntdagi ulanish uziladi
      await tx.telegramLink.updateMany({
        where: {
          userId: actor.id,
          kind: TelegramLinkKind.admin,
          isDeleted: false,
          accountId: { not: request.accountId },
        },
        data: { isDeleted: true, deletedAt: new Date() },
      });
      const linkData = {
        kind: TelegramLinkKind.admin,
        linkedVia: TelegramLinkVia.phone,
        phone: request.phone,
        tenantId: actor.tenantId,
        isDeleted: false,
        deletedAt: null,
      };
      const link = await tx.telegramLink.upsert({
        where: {
          accountId_userId: { accountId: request.accountId, userId: actor.id },
        },
        create: { ...linkData, accountId: request.accountId, userId: actor.id },
        update: linkData,
        select: { id: true },
      });
      await tx.auditLog.create({
        data: this.audit.data({
          tenantId: actor.tenantId,
          actorId: actor.id,
          action: AuditActionType.create,
          entityType: AUDIT_ENTITY.telegramLink,
          entityId: link.id,
          changes: {
            kind: TelegramLinkKind.admin,
            linkedVia: TelegramLinkVia.phone,
            requestId,
          },
        }),
      });
      return request;
    });

    // Botga xabar — ixtiyoriy: yuborilmasa ham ulanish saqlangan
    if (this.bot.isEnabled()) {
      await this.bot.api
        .sendMessage(
          Number(result.account.telegramId),
          messages().link.adminConfirmed(
            result.user.fullName,
            result.tenant.name,
          ),
          { parse_mode: 'HTML' },
        )
        .catch((err: unknown) =>
          this.logger.warn(
            `Tasdiq xabari yuborilmadi: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
    }
    return { message: 'Telegram ulanishi tasdiqlandi' };
  }

  async removeMyLink(actor: ReqUserType) {
    const { count } = await this.prisma.telegramLink.updateMany({
      where: {
        userId: actor.id,
        kind: TelegramLinkKind.admin,
        isDeleted: false,
      },
      data: { isDeleted: true, deletedAt: new Date() },
    });
    if (!count) throw new NotFoundException('Ulanish topilmadi');
    return { message: 'Telegram ulanishi uzildi' };
  }

  async getSettings(tenantId: string) {
    const rows = await this.tenantSettings(tenantId);
    return {
      data: ALL_NOTIFICATION_TYPES.map((type) => ({
        type,
        audience: NOTIFICATION_TYPES[type].audience,
        enabled: isTenantTypeEnabled(type, rows),
        defaultEnabled: NOTIFICATION_TYPES[type].defaultEnabled,
      })),
    };
  }

  async updateSettings(
    tenantId: string,
    dto: UpdateNotificationSettingsDto,
    actor: ReqUserType,
  ) {
    const types = dto.settings.map((s) => s.type);
    if (new Set(types).size !== types.length) {
      throw new BadRequestException('Bir tur bir marta yuborilishi kerak');
    }

    await this.prisma.$transaction([
      ...dto.settings.map((s) =>
        this.prisma.tenantNotificationSetting.upsert({
          where: { tenantId_type: { tenantId, type: s.type } },
          create: {
            tenantId,
            type: s.type,
            enabled: s.enabled,
            updatedById: actor.id,
          },
          update: { enabled: s.enabled, updatedById: actor.id },
        }),
      ),
      this.prisma.auditLog.create({
        data: this.audit.data({
          tenantId,
          actorId: actor.id,
          action: AuditActionType.update,
          entityType: AUDIT_ENTITY.tenant,
          entityId: tenantId,
          changes: {
            notificationSettings: dto.settings.map((s) => ({
              type: s.type,
              enabled: s.enabled,
            })),
          },
        }),
      }),
    ]);
    return {
      message: 'Xabar sozlamalari saqlandi',
      ...(await this.getSettings(tenantId)),
    };
  }

  async getStats(tenantId: string) {
    const activeParentLink = {
      kind: TelegramLinkKind.parent,
      isDeleted: false,
    } as const;
    const [studentsTotal, studentsWithParent, parentAccounts, adminsLinked] =
      await this.prisma.$transaction([
        this.prisma.user.count({
          where: { tenantId, ...ACTIVE_STUDENT_WHERE },
        }),
        this.prisma.user.count({
          where: {
            tenantId,
            ...ACTIVE_STUDENT_WHERE,
            telegramLinks: { some: activeParentLink },
          },
        }),
        this.prisma.telegramAccount.count({
          where: { links: { some: { tenantId, ...activeParentLink } } },
        }),
        this.prisma.telegramLink.count({
          where: {
            tenantId,
            kind: TelegramLinkKind.admin,
            isDeleted: false,
          },
        }),
      ]);
    return {
      data: {
        botEnabled: this.bot.isEnabled(),
        studentsTotal,
        studentsWithParent,
        studentsWithoutParent: studentsTotal - studentsWithParent,
        parentAccounts,
        adminsLinked,
      },
    };
  }

  private tenantSettings(tenantId: string) {
    return this.prisma.tenantNotificationSetting.findMany({
      where: { tenantId },
      select: { type: true, enabled: true },
    });
  }

  // Botga xodimlardan faqat `admin` roli ulanadi (super_admin/creator emas)
  private assertAdminRole(actor: ReqUserType) {
    if (actor.role === 'admin') return;
    throw new HttpException(
      {
        statusCode: HttpStatus.FORBIDDEN,
        message: 'Botga xodimlardan faqat tenant admini ulanadi',
        code: TELEGRAM_ERROR_CODES.TELEGRAM_ADMIN_ONLY,
      },
      HttpStatus.FORBIDDEN,
    );
  }

  private assertBotEnabled() {
    if (this.bot.isEnabled()) return;
    throw new HttpException(
      {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: "Telegram bot sozlanmagan yoki o'chiq",
        code: TELEGRAM_ERROR_CODES.TELEGRAM_DISABLED,
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  private async createToken(params: {
    tenantId: string;
    userId: string;
    kind: TelegramLinkKind;
    ttlMs: number;
    actor: ReqUserType;
  }) {
    const token = generateLinkToken();
    const expiresAt = new Date(Date.now() + params.ttlMs);

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.telegramLinkToken.create({
        data: {
          tokenHash: hashToken(token),
          kind: params.kind,
          expiresAt,
          tenantId: params.tenantId,
          userId: params.userId,
          createdById: params.actor.id,
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: this.audit.data({
          tenantId: params.tenantId,
          actorId: params.actor.id,
          action: AuditActionType.create,
          entityType: AUDIT_ENTITY.telegramLinkToken,
          entityId: row.id,
          changes: { kind: params.kind, userId: params.userId, expiresAt },
        }),
      });
      return row;
    });

    // Token faqat javobda — DB'da hash. QR kodni frontend shu `url` dan yasaydi
    return { id: created.id, url: this.bot.deepLink(token), expiresAt };
  }
}
