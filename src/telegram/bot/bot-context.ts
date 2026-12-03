import { Context } from 'grammy';
import type { TelegramAccount } from 'src/generated/prisma/client';

// Har bir update'da middleware akkauntni (upsert) topib qo'yadi
export type BotContext = Context & { account: TelegramAccount };
