import { Global, Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

// Global — xabar hosil qiladigan modullar (sessiyalar, xaridlar) navbatga yozadi. Faqat
// Prisma'ga bog'liq: Telegram moduli bilan aylanma bog'liqlik bo'lmaydi
@Global()
@Module({
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
