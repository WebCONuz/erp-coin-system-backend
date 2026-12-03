import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationType, TelegramLinkKind } from 'src/generated/prisma/enums';
import { notificationTypesFor } from 'src/notifications/constants/notification-types';
import {
  isTenantTypeEnabled,
  isTypeEnabled,
} from 'src/notifications/utils/notification-settings';

export interface PreferenceItem {
  type: NotificationType;
  enabled: boolean;
}

export interface PreferencesView {
  linkId: string;
  studentName: string;
  tenantName: string;
  // Faqat tenant yoqqan turlar (tenant o'chirgani ota-onaga ko'rsatilmaydi)
  items: PreferenceItem[];
}

/**
 * Ota-onaning har bir farzand bo'yicha xabar sozlamalari. Tenant o'chirgan turni
 * ota-ona yoqa olmaydi (`isTypeEnabled`).
 */
@Injectable()
export class TelegramPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async view(
    accountId: string,
    linkId: string,
  ): Promise<PreferencesView | null> {
    const link = await this.prisma.telegramLink.findFirst({
      where: {
        id: linkId,
        accountId,
        kind: TelegramLinkKind.parent,
        isDeleted: false,
      },
      select: {
        id: true,
        tenantId: true,
        user: { select: { fullName: true } },
        tenant: { select: { name: true } },
        preferences: { select: { type: true, enabled: true } },
      },
    });
    if (!link) return null;

    const tenantSettings = await this.tenantSettings(link.tenantId);
    const items = notificationTypesFor('parent')
      .filter((type) => isTenantTypeEnabled(type, tenantSettings))
      .map((type) => ({
        type,
        enabled: isTypeEnabled(type, tenantSettings, link.preferences),
      }));

    return {
      linkId: link.id,
      studentName: link.user.fullName,
      tenantName: link.tenant.name,
      items,
    };
  }

  // Turni teskari holatga o'tkazadi; yangi ko'rinishni qaytaradi (ulanish yo'q — null)
  async toggle(
    accountId: string,
    linkId: string,
    type: NotificationType,
  ): Promise<PreferencesView | null> {
    const current = await this.view(accountId, linkId);
    if (!current) return null;
    const item = current.items.find((i) => i.type === type);
    // Ota-ona turi emas yoki tenant o'chirgan — o'zgartirilmaydi
    if (!item) return current;

    await this.prisma.telegramLinkPreference.upsert({
      where: { linkId_type: { linkId, type } },
      create: { linkId, type, enabled: !item.enabled },
      update: { enabled: !item.enabled },
    });
    return this.view(accountId, linkId);
  }

  private tenantSettings(tenantId: string) {
    return this.prisma.tenantNotificationSetting.findMany({
      where: { tenantId },
      select: { type: true, enabled: true },
    });
  }
}
