// Bitta o'quvchiga ulana oladigan ota-ona akkauntlari soni
export const MAX_PARENTS_PER_STUDENT = 4;

// Ulash havolasi muddati: ota-onaga (QR chop etilishi mumkin) — 7 kun, adminga — 15 daqiqa
export const PARENT_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ADMIN_INVITE_TTL_MS = 15 * 60 * 1000;

// Admin botda raqamini ulashgach, panelda tasdiqlash uchun muddat
export const ADMIN_PHONE_REQUEST_TTL_MS = 15 * 60 * 1000;

// Bot qabul qiladigan update turlari (setWebhook / polling)
export const TELEGRAM_ALLOWED_UPDATES = [
  'message',
  'callback_query',
  'my_chat_member',
] as const;

export const TELEGRAM_WEBHOOK_PATH = 'telegram/webhook';
export const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';

// ─── Worker ────────────────────────────────────────────────────
export const WORKER_INTERVAL_MS = 3000;
// Bir aylanishda tarqatiladigan hodisalar va yuboriladigan xabarlar soni
export const DISPATCH_BATCH = 20;
export const SEND_BATCH = 25;
// Telegram limiti ~30 xabar/soniya — xabarlar orasida pauza
export const SEND_GAP_MS = 40;
// `sending` holatidagi yetkazish shuncha vaqtdan keyin boshqa worker tomonidan qayta olinadi
export const SENDING_LOCK_MS = 2 * 60 * 1000;
export const DELIVERY_MAX_ATTEMPTS = 5;
export const DELIVERY_RETRY_BASE_MS = 30_000;

// Frontend tayanadigan xato kodlari
export const TELEGRAM_ERROR_CODES = {
  // Bot o'chiq (TELEGRAM_MODE=off) — havola yaratib bo'lmaydi
  TELEGRAM_DISABLED: 'TELEGRAM_DISABLED',
  // Botga xodimlardan faqat `admin` roli ulanadi
  TELEGRAM_ADMIN_ONLY: 'TELEGRAM_ADMIN_ONLY',
} as const;
