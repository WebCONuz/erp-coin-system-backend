import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { TelegramBotService } from '../bot/telegram-bot.service';
import { WORKER_INTERVAL_MS } from '../constants/telegram';
import { NotificationDispatcherService } from './notification-dispatcher.service';
import { DeliverySenderService } from './delivery-sender.service';

/**
 * Har WORKER_INTERVAL_MS da: vaqti kelgan hodisalarni tarqatadi, keyin xabarlarni yuboradi.
 * Navbat to'la bo'lsa kutmasdan davom etadi. Bot o'chiq bo'lsa ishga tushmaydi.
 * Har bir instance'da ishlaydi — DB qulflari takroriy yuborishning oldini oladi.
 */
@Injectable()
export class TelegramWorkerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(TelegramWorkerService.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private stopped = false;

  constructor(
    private readonly bot: TelegramBotService,
    private readonly dispatcher: NotificationDispatcherService,
    private readonly sender: DeliverySenderService,
  ) {}

  onApplicationBootstrap() {
    if (!this.bot.isEnabled()) return;
    this.timer = setInterval(() => {
      if (!this.running) {
        this.running = this.tick().finally(() => (this.running = null));
      }
    }, WORKER_INTERVAL_MS);
  }

  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  private async tick() {
    try {
      // Bir aylanishda chegaralangan miqdor — navbat to'la bo'lsa keyingi to'plam darhol olinadi
      for (let i = 0; i < 10 && !this.stopped; i++) {
        const dispatched = await this.dispatcher.run();
        const sent = await this.sender.run();
        if (!dispatched && !sent) break;
      }
    } catch (err) {
      this.logger.error(
        `Telegram worker xatosi: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
