import { Module } from '@nestjs/common';
import { PurchasesModule } from 'src/purchases/purchases.module';
import { TelegramBotService } from './bot/telegram-bot.service';
import { TelegramUpdatesService } from './bot/telegram-updates.service';
import { PurchaseActionsService } from './bot/purchase-actions.service';
import { TelegramLinksService } from './links/telegram-links.service';
import { TelegramPreferencesService } from './links/telegram-preferences.service';
import { ParentAutoLinkService } from './links/parent-auto-link.service';
import { TelegramRenderService } from './render/telegram-render.service';
import { NotificationDispatcherService } from './delivery/notification-dispatcher.service';
import { DeliverySenderService } from './delivery/delivery-sender.service';
import { TelegramWorkerService } from './delivery/telegram-worker.service';
import { TelegramAdminService } from './admin/telegram-admin.service';
import { TelegramAdminController } from './admin/telegram-admin.controller';
import { TelegramWebhookController } from './telegram-webhook.controller';

/**
 * Telegram bot (ota-onalar va tenant adminlari). Navbatga yozish — NotificationsModule
 * (global); bu modul navbatni o'qib yuboradi, bot update'larini qayta ishlaydi va admin
 * paneli uchun API beradi. Xarid tugmalari PurchasesService orqali ishlaydi.
 */
@Module({
  imports: [PurchasesModule],
  controllers: [TelegramAdminController, TelegramWebhookController],
  providers: [
    TelegramBotService,
    TelegramUpdatesService,
    PurchaseActionsService,
    TelegramLinksService,
    TelegramPreferencesService,
    TelegramRenderService,
    NotificationDispatcherService,
    DeliverySenderService,
    TelegramWorkerService,
    TelegramAdminService,
    ParentAutoLinkService,
  ],
  // UsersModule: admin `parentPhone` yozganda ota-onani avtomatik ulash
  exports: [ParentAutoLinkService],
})
export class TelegramModule {}
