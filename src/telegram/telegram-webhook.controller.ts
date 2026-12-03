import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Logger,
  NotFoundException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Update } from 'grammy/types';
import { TelegramBotService } from './bot/telegram-bot.service';
import {
  TELEGRAM_SECRET_HEADER,
  TELEGRAM_WEBHOOK_PATH,
} from './constants/telegram';

/**
 * Telegram webhook. JWT yo'q — so'rov haqiqiyligi `X-Telegram-Bot-Api-Secret-Token`
 * (setWebhook'dagi secret) bilan tekshiriladi. IP throttler o'chiq: barcha update'lar
 * Telegram serverlaridan keladi. Body DTO emas (Telegram tuzilmasi) — ValidationPipe tekshirmaydi.
 * Handler xatosida ham 200: aks holda Telegram shu update'ni qayta-qayta yuboradi.
 */
@ApiExcludeController()
@SkipThrottle({ short: true, long: true, auth: true })
@Controller(TELEGRAM_WEBHOOK_PATH)
export class TelegramWebhookController {
  private readonly logger = new Logger(TelegramWebhookController.name);

  constructor(private readonly bot: TelegramBotService) {}

  @Post()
  @HttpCode(200)
  async handle(
    @Headers(TELEGRAM_SECRET_HEADER) secret: string | undefined,
    @Body() update: Update,
  ) {
    if (this.bot.mode !== 'webhook') throw new NotFoundException();
    if (!this.bot.verifyWebhookSecret(secret))
      throw new UnauthorizedException();

    try {
      await this.bot.handleWebhookUpdate(update);
    } catch (err) {
      this.logger.error(
        `Telegram update xatosi [${update?.update_id}]: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return { ok: true };
  }
}
