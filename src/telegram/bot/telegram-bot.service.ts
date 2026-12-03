import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { Api, Bot } from 'grammy';
import type { Update } from 'grammy/types';
import { TelegramMode } from 'src/config/env.validation';
import {
  TELEGRAM_ALLOWED_UPDATES,
  TELEGRAM_WEBHOOK_PATH,
} from '../constants/telegram';
import { messages } from '../i18n';
import { buildDeepLink } from '../utils/link-token';
import { BotContext } from './bot-context';
import { TelegramUpdatesService } from './telegram-updates.service';

/**
 * Yagona bot nusxasi. `TELEGRAM_MODE`:
 *  - webhook — ishga tushishda webhook o'rnatiladi, update'lar TelegramWebhookController orqali;
 *  - polling — lokal dev (bitta instance), webhook o'chiriladi;
 *  - off — bot yaratilmaydi, havola yaratish 503, worker ishlamaydi.
 * Telegram ishlamasa ham server ishga tushadi (sozlash fon rejimida, xato faqat logda).
 */
@Injectable()
export class TelegramBotService
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(TelegramBotService.name);
  private bot: Bot<BotContext> | null = null;
  readonly mode: TelegramMode;

  constructor(
    private readonly config: ConfigService,
    private readonly updates: TelegramUpdatesService,
  ) {
    this.mode = this.config.get<TelegramMode>('TELEGRAM_MODE') ?? 'off';
  }

  onModuleInit() {
    const token = this.config.get<string>('TELEGRAM_BOT_TOKEN');
    if (this.mode === 'off' || !token) return;

    this.bot = new Bot<BotContext>(token);
    this.updates.register(this.bot);
    this.bot.catch((err) =>
      this.logger.error(
        `Telegram update xatosi [${err.ctx.update.update_id}]: ${err.message}`,
      ),
    );
  }

  onApplicationBootstrap() {
    if (!this.bot) {
      this.logger.log('Telegram bot o‘chiq (TELEGRAM_MODE=off)');
      return;
    }
    void this.setup(this.bot);
  }

  async onModuleDestroy() {
    if (this.bot?.isRunning()) await this.bot.stop();
  }

  private async setup(bot: Bot<BotContext>) {
    try {
      await bot.init();
      await bot.api.setMyCommands(messages().commands);

      if (this.mode === 'webhook') {
        const base = this.config.getOrThrow<string>('PUBLIC_API_URL');
        const url = `${base.replace(/\/+$/, '')}/api/${TELEGRAM_WEBHOOK_PATH}`;
        await bot.api.setWebhook(url, {
          secret_token: this.config.getOrThrow<string>(
            'TELEGRAM_WEBHOOK_SECRET',
          ),
          allowed_updates: TELEGRAM_ALLOWED_UPDATES,
        });
        this.logger.log(`Telegram webhook o'rnatildi: ${url}`);
        return;
      }

      // polling: webhook o'rnatilgan bo'lsa getUpdates 409 beradi
      await bot.api.deleteWebhook();
      void bot
        .start({
          allowed_updates: TELEGRAM_ALLOWED_UPDATES,
          onStart: (info) =>
            this.logger.log(`Telegram polling boshlandi: @${info.username}`),
        })
        .catch((err: unknown) =>
          this.logger.error(`Telegram polling to'xtadi: ${String(err)}`),
        );
    } catch (err) {
      this.logger.error(
        `Telegram botni sozlab bo'lmadi: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  isEnabled(): boolean {
    return this.bot !== null;
  }

  get api(): Api {
    if (!this.bot) throw new Error('Telegram bot o‘chiq');
    return this.bot.api;
  }

  deepLink(token: string): string {
    return buildDeepLink(
      this.config.getOrThrow<string>('TELEGRAM_BOT_USERNAME'),
      token,
    );
  }

  // Webhook so'rovi haqiqatan Telegram'dan (setWebhook'dagi secret_token)
  verifyWebhookSecret(header: string | undefined): boolean {
    const secret = this.config.get<string>('TELEGRAM_WEBHOOK_SECRET');
    if (this.mode !== 'webhook' || !secret || !header) return false;
    const a = Buffer.from(header);
    const b = Buffer.from(secret);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async handleWebhookUpdate(update: Update): Promise<void> {
    if (!this.bot) return;
    if (!this.bot.isInited()) await this.bot.init();
    await this.bot.handleUpdate(update);
  }
}
