-- Telegram bot (1.1): admin telefon orqali ulanishi (panelda tasdiqlanadigan so'rov — telegram_link_requests)
-- va ota-onaga xarid holati xabari (purchase_status). Faqat yangi jadval va enum qiymatlari.

-- AlterEnum
ALTER TYPE "NotificationEvent" ADD VALUE 'purchase_status';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'purchase_status';

-- CreateTable
CREATE TABLE "telegram_link_requests" (
    "id" UUID NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "confirmed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "account_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "telegram_link_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "telegram_link_requests_user_id_idx" ON "telegram_link_requests"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_requests_account_id_user_id_key" ON "telegram_link_requests"("account_id", "user_id");

-- AddForeignKey
ALTER TABLE "telegram_link_requests" ADD CONSTRAINT "telegram_link_requests_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "telegram_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_link_requests" ADD CONSTRAINT "telegram_link_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_link_requests" ADD CONSTRAINT "telegram_link_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

