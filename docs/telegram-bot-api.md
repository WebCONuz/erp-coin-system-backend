# Telegram Bot (Ota-onalar va Adminlar) — Frontend API Qo'llanmasi

> Barcha tenantlar uchun **bitta umumiy Telegram bot** qo'shildi. Ota-onalar farzandining davomati, uy vazifasi, imtihon natijalari va sovg'a xaridlari haqida xabar oladi. Tenant admini yangi sovg'a xaridlarini botda ko'radi va shu yerning o'zida tasdiqlaydi. Hujjatda admin paneli uchun kerakli endpointlar, ulash jarayoni va bitta breaking change berilgan.

**Base URL:** `http://localhost:3031/api`
**Auth:** HttpOnly Cookie (`access_token`, `refresh_token`) — `withCredentials: true` shart
**Format:** JSON
**Ruxsat:** `admin`, `super_admin`, `creator` (oxirgi ikkisi `?tenantId=` bilan). Istisno: `POST /telegram/invites/me` va `POST /telegram/me/requests/:id/confirm` faqat `admin` roli uchun.

---

## Mundarija

- [Umumiy mantiq](#umumiy-mantiq)
- [1. `POST /telegram/invites/student/:studentId`](#1-post-telegraminvitesstudentstudentid) — yangi
- [2. `GET /telegram/links`](#2-get-telegramlinks) — yangi
- [3. `DELETE /telegram/links/:id`](#3-delete-telegramlinksid) — yangi
- [4. `POST /telegram/invites/me`](#4-post-telegraminvitesme) — yangi
- [5. `GET /telegram/me` va `DELETE /telegram/me`](#5-get-telegramme-va-delete-telegramme) — yangi
- [5.1. `POST /telegram/me/requests/:id/confirm`](#51-post-telegrammerequestsidconfirm) — yangi
- [6. `GET /telegram/settings` va `PATCH /telegram/settings`](#6-get-telegramsettings-va-patch-telegramsettings) — yangi
- [7. `GET /telegram/stats`](#7-get-telegramstats) — yangi
- [8. `PATCH /users/me` — `parentPhone` olib tashlandi](#8-patch-usersme--parentphone-olib-tashlandi) — **breaking**
- [Xato kodlari (i18n)](#xato-kodlari-i18n)
- [Frontendda ishlatish tavsiyalari](#frontendda-ishlatish-tavsiyalari)
- [Deploy eslatmasi](#deploy-eslatmasi)
- [O'zgarishlar jurnali](#ozgarishlar-jurnali)

---

## Umumiy mantiq

### Ota-ona qanday ulanadi

| Yo'l | Jarayon |
| --- | --- |
| **Havola / QR** | Admin o'quvchi profilida havola yaratadi ([1](#1-post-telegraminvitesstudentstudentid)) va uni ota-onaga yuboradi yoki QR qilib beradi. Ota-ona havolani ochib **Start** ni bosadi. Havola **bir martalik**, 7 kun amal qiladi. Har bir ota-onaga alohida havola kerak. |
| **Telefon** | Ota-ona botda `/start` → "📱 Raqamni ulashish" tugmasini bosadi. Raqam o'quvchining `parentPhone` maydoniga mos kelsa, ota-ona barcha markazlardagi shu raqamli farzandlariga ulanadi. |

- Bitta o'quvchiga ko'pi bilan **4 ta** ota-ona ulanadi.
- Admin `parentPhone` ni o'zgartirsa, eski raqam orqali **telefon bilan** ulangan ota-onalar avtomatik uziladi. Havola orqali ulanganlar qoladi.
- Admin o'quvchiga `parentPhone` yozsa (`POST /users` yoki `PATCH /users/:id`), shu raqamni botda **avval tasdiqlagan** (telefon orqali ulangan) ota-onalar bu o'quvchiga ham **avtomatik ulanadi** va botda "✅ Yangi farzand ulandi" xabarini oladi. Frontendda qo'shimcha amal kerak emas. 4 ta ota-ona chegarasi saqlanadi.
- Ota-ona `/start` da istalgan vaqtda raqamini qayta ulashib, shu raqamga yozilgan yangi farzandlarni qo'shishi mumkin.
- Ota-ona botda `/uzish` bilan, admin esa panelda ([3](#3-delete-telegramlinksid)) ulanishni uza oladi.

### Ota-onaga qanday xabarlar boradi

Yo'qlama yoki natija saqlangach xabar **5 daqiqadan keyin** ketadi. Teacher shu orada yo'qlamani tuzatsa, eskirgan xabar yuborilmaydi. Xabar ketgandan keyin holat o'zgarsa, "✏️ Tuzatish" xabari boradi. Holat o'zgarmagan qayta saqlashda hech narsa ketmaydi.

| `type` | Kimga | Standart holat | Qachon |
| --- | --- | --- | --- |
| `attendance_absent` | ota-ona | yoqiq | Darsga kelmadi (sababli kelmagani ham shu sozlama bilan) |
| `attendance_late` | ota-ona | yoqiq | Darsga kechikdi |
| `attendance_present` | ota-ona | **o'chiq** | Darsga keldi |
| `homework_missed` | ota-ona | yoqiq | Keldi, lekin uy vazifasini bajarmadi |
| `exam_result` | ota-ona | yoqiq | Imtihon/musobaqa (`scored`) natijasi: ball |
| `purchase_status` | ota-ona | yoqiq | Farzandi sovg'a sotib oldi; xarid tasdiqlandi / topshirildi / bekor qilindi (darhol, kechiktirilmaydi) |
| `purchase_new` | admin | yoqiq | O'quvchi sovg'a sotib oldi |

- **Tenant sozlamasi** ([6](#6-get-telegramsettings-va-patch-telegramsettings)): tenant admini turni o'chirsa, u hech kimga yuborilmaydi va ota-ona sozlamalarida ham ko'rinmaydi.
- **Ota-ona sozlamasi** botda `/sozlamalar` orqali, har bir farzand bo'yicha alohida. Masalan, "keldi" xabarini ota-ona o'zi yoqadi.
- Uy vazifasi qatori faqat shu darsda kamida bitta o'quvchiga "bajardi" belgilangan bo'lsa chiqadi. Vazifa yuritmaydigan markazda har darsdan keyin "bajarilmagan" degan xabar ketmaydi.
- **Sokin soatlar:** 22:00–07:00 (tenant timezone'i) oralig'idagi xabarlar 07:00 da yuboriladi.

### Admin bot orqali nima qiladi

Admin botga o'zini ikki yo'l bilan ulaydi:

| Yo'l | Jarayon |
| --- | --- |
| **Havola / QR** | Panelda "Botni ulash" ([4](#4-post-telegraminvitesme)) → QR/havola → Telegram'da **Start**. Darhol ulanadi. |
| **Telefon + panelda tasdiq** | Admin botda `/start` → "📱 Raqamni ulashish". Raqam admin userning `phone` maydoniga mos kelsa, bot "15 daqiqa ichida panelda tasdiqlang" deydi. Admin panelga kirib ([5](#5-get-telegramme-va-delete-telegramme) → `pendingRequest`) **Tasdiqlash** ni bosadi ([5.1](#51-post-telegrammerequestsidconfirm)). Shundan keyin bot "✅ ulandingiz" xabarini yuboradi. |

Telefonning o'zi admin huquqini bermaydi: raqam boshqa odamga o'tgan bo'lishi mumkin, shuning uchun parol bilan kirilgan panelda tasdiq so'raladi.

Ulangandan keyin har bir yangi xarid botga tugmalar bilan keladi:

```
🛍 Yangi sovg'a xaridi
🏫 Markaz X
👤 O'quvchi: Ali Valiyev
🎁 Sovg'a: Daftar (50 coin)

⏳ Holat: tasdiq kutilmoqda
[✅ Tasdiqlash] [❌ Bekor qilish]
```

Tugmalar `PATCH /purchases/:id/status` bilan bir xil ishlaydi: audit log yoziladi, bekor qilinganda coin va zaxira qaytariladi. Bir admin tasdiqlasa, xabar boshqa adminlarda ham yangilanadi. Panelda allaqachon ko'rib chiqilgan xaridni botdan o'zgartirib bo'lmaydi: bot joriy holatni ko'rsatadi.

Botga xodimlardan **faqat `admin` roli** ulanadi. `super_admin`, `creator` va `teacher` ulanmaydi.

---

## 1. `POST /telegram/invites/student/:studentId`

Ota-ona uchun bir martalik ulash havolasi. QR kodni frontend `url` dan yasaydi (masalan `qrcode` kutubxonasi bilan).

**Ruxsat:** `admin`, `super_admin` / `creator` (`?tenantId=` bilan)

### Response (`201`)

```json
{
  "message": "Ota-ona uchun Telegram havola yaratildi",
  "data": {
    "id": "b5c1…",
    "url": "https://t.me/coinlearn_bot?start=Qm9vU2x…43-belgi",
    "expiresAt": "2026-12-10T09:00:00.000Z",
    "maxParents": 4
  }
}
```

- `url` faqat shu javobda keladi, DB'da faqat hash saqlanadi. Havolani keyin qayta olib bo'lmaydi, kerak bo'lsa yangisi yaratiladi. Eskisi muddati tugaguncha amal qiladi.
- Havola ishlatilgach yoki muddati o'tgach ota-ona botda "Havola yaroqsiz" xabarini ko'radi.

### Xatolar

| Status | `code` | Sabab |
| --- | --- | --- |
| `404` | — | O'quvchi topilmadi yoki faol emas |
| `503` | `TELEGRAM_DISABLED` | Bot serverda o'chiq (`TELEGRAM_MODE=off`) |

---

## 2. `GET /telegram/links`

Tenantdagi ulangan ota-onalar ro'yxati.

**Query:** `studentId?` (uuid — bitta o'quvchi), `page?` (1), `limit?` (20, max 100), `tenantId?` (super_admin)

### Response (`200`)

```json
{
  "data": [
    {
      "id": "2a7e…",
      "kind": "parent",
      "linkedVia": "invite",
      "createdAt": "2026-12-03T10:15:00.000Z",
      "user": { "id": "st-uuid", "fullName": "Ali Valiyev" },
      "account": {
        "username": "valiyev_dad",
        "firstName": "Vali",
        "lastName": null,
        "isBlocked": false
      }
    }
  ],
  "meta": { "total": 1, "page": 1, "limit": 20, "totalPages": 1 }
}
```

- `linkedVia`: `invite` — havola orqali, `phone` — telefon orqali ulangan.
- `account.isBlocked: true` — ota-ona botni bloklagan, xabar bormaydi. Botda `/start` bossa, yana `false` bo'ladi.
- `account.username` bo'lmasligi mumkin (Telegram'da username ixtiyoriy).

---

## 3. `DELETE /telegram/links/:id`

Ota-ona ulanishini uzish (soft delete + audit log). Ota-ona havola yoki telefon orqali qayta ulana oladi.

### Response (`200`)

```json
{ "message": "Ulanish uzildi" }
```

`404` — ulanish topilmadi. Admin ulanishlari bu endpoint orqali uzilmaydi, ularni egasi [5](#5-get-telegramme-va-delete-telegramme) orqali uzadi.

---

## 4. `POST /telegram/invites/me`

Admin o'zini botga ulashi uchun havola. **15 daqiqa** amal qiladi va bir martalik.

**Ruxsat:** faqat `admin` roli (`super_admin` va `creator` → `403 TELEGRAM_ADMIN_ONLY`)

### Response (`201`)

```json
{
  "message": "Telegram havola yaratildi",
  "data": {
    "id": "c9d0…",
    "url": "https://t.me/coinlearn_bot?start=…",
    "expiresAt": "2026-12-03T10:30:00.000Z"
  }
}
```

Admin boshqa Telegram akkaunt bilan ulansa, avvalgi akkaunt uziladi: bitta admin userga bitta akkaunt.

---

## 5. `GET /telegram/me` va `DELETE /telegram/me`

Adminning o'z ulanishi.

```json
// GET /telegram/me — 200
{
  "data": {
    "linked": true,
    "link": {
      "id": "…",
      "kind": "admin",
      "linkedVia": "invite",
      "createdAt": "…",
      "user": { "id": "…", "fullName": "Admin Ism" },
      "account": { "username": "admin_tg", "firstName": "Admin", "lastName": null, "isBlocked": false }
    },
    "pendingRequest": null
  }
}
```

Ulanmagan bo'lsa: `{ "data": { "linked": false, "link": null, "pendingRequest": null } }`.

`pendingRequest` — admin botda raqamini ulashgan, lekin hali tasdiqlamagan so'rov (muddati o'tmagan). Bo'lmasa `null`:

```json
"pendingRequest": {
  "id": "5b1e…",
  "createdAt": "2026-12-03T10:00:00.000Z",
  "updatedAt": "2026-12-03T10:00:00.000Z",
  "expiresAt": "2026-12-03T10:15:00.000Z",
  "account": { "username": "admin_tg", "firstName": "Admin", "lastName": null }
}
```

UI: "Telegram'da @admin_tg akkaunti ulanmoqchi. Bu sizmisiz?" + **Tasdiqlash** tugmasi. Sahifa ochiq turganda so'rovni ko'rish uchun `GET /telegram/me` ni bir necha soniyada qayta so'rash mumkin.

`DELETE /telegram/me` → `200 { "message": "Telegram ulanishi uzildi" }`, ulanish yo'q bo'lsa `404`.

---

## 5.1. `POST /telegram/me/requests/:id/confirm`

Botda telefon orqali yaratilgan admin ulanish so'rovini tasdiqlash. Body yo'q.

**Ruxsat:** faqat `admin` roli va faqat so'rov egasi.

```json
// 201
{ "message": "Telegram ulanishi tasdiqlandi" }
```

- Tasdiqlangach admin botda ulanadi va bot unga "✅ ulandingiz" xabarini yuboradi. Avval boshqa Telegram akkaunt ulangan bo'lsa, u uziladi.
- `link.linkedVia` — `"phone"`.

### Xatolar

| Status | Holat |
| --- | --- |
| `404` | So'rov topilmadi, boshqa userniki, allaqachon tasdiqlangan yoki 15 daqiqa o'tgan (`"So'rov topilmadi yoki muddati o'tgan"`). Admin botda raqamini qayta ulashadi. |
| `403` `TELEGRAM_ADMIN_ONLY` | `super_admin` / `creator` |

---

## 6. `GET /telegram/settings` va `PATCH /telegram/settings`

Tenant bo'yicha xabar turlari.

### `GET` — Response (`200`)

```json
{
  "data": [
    { "type": "attendance_absent",  "audience": "parent", "enabled": true, "defaultEnabled": true },
    { "type": "attendance_late",    "audience": "parent", "enabled": true, "defaultEnabled": true },
    { "type": "attendance_present", "audience": "parent", "enabled": true, "defaultEnabled": false },
    { "type": "homework_missed",    "audience": "parent", "enabled": true, "defaultEnabled": true },
    { "type": "exam_result",        "audience": "parent", "enabled": true, "defaultEnabled": true },
    { "type": "purchase_status",    "audience": "parent", "enabled": true, "defaultEnabled": true },
    { "type": "purchase_new",       "audience": "admin",  "enabled": true, "defaultEnabled": true }
  ]
}
```

- `enabled` — tenant bu turga ruxsat beradimi. Standart holatda barcha turlar ruxsat etilgan.
- `defaultEnabled` — ota-ona o'zi sozlamagan bo'lsa tur yoqiq bo'ladimi. Masalan, `attendance_present` ruxsat etilgan, lekin ota-ona botda o'zi yoqmaguncha kelmaydi. UI'da yordamchi matn sifatida ko'rsatish mumkin: "ota-ona o'zi yoqadi".

### `PATCH` — Request Body

Faqat o'zgaradigan turlar yuboriladi:

```json
{
  "settings": [
    { "type": "attendance_present", "enabled": false },
    { "type": "purchase_new", "enabled": true }
  ]
}
```

### Response (`200`)

`GET` bilan bir xil ro'yxat va `"message": "Xabar sozlamalari saqlandi"`.

`400` — noma'lum `type`, bo'sh massiv yoki bir tur ikki marta yuborilgan. O'zgarish audit log'ga yoziladi.

---

## 7. `GET /telegram/stats`

Ulanish statistikasi (admin dashboard yoki Telegram sahifasi uchun).

```json
{
  "data": {
    "botEnabled": true,
    "studentsTotal": 120,
    "studentsWithParent": 85,
    "studentsWithoutParent": 35,
    "parentAccounts": 97,
    "adminsLinked": 2
  }
}
```

`botEnabled: false` bo'lsa, havola tugmalarini disable qiling va "Telegram bot sozlanmagan" deb ko'rsating.

---

## 8. `PATCH /users/me` — `parentPhone` olib tashlandi

**Breaking change.** O'quvchi endi `parentPhone` ni o'zi o'zgartira olmaydi: bot ota-onani shu raqam orqali ulaydi, o'quvchi esa o'z raqamini yozib xabarlarni o'zi olib qo'yishi mumkin edi.

- `PATCH /users/me` body'sida `parentPhone` yuborilsa → `400` (`property parentPhone should not exist`). Profil formasidan bu maydonni olib tashlang yoki faqat o'qish uchun qoldiring.
- `parentPhone` ni endi faqat admin `PATCH /users/:id` orqali o'zgartiradi (o'zgarishsiz).

---

## Xato kodlari (i18n)

| `code` | Status | Ma'nosi | Tavsiya etilgan matn |
| --- | --- | --- | --- |
| `TELEGRAM_DISABLED` | `503` | Bot serverda o'chiq | "Telegram bot hozircha sozlanmagan" |
| `TELEGRAM_ADMIN_ONLY` | `403` | Botga faqat `admin` roli ulanadi | "Botga faqat markaz admini ulanadi" |

---

## Frontendda ishlatish tavsiyalari

1. **O'quvchi profili → "Telegram" bloki:**
   - `GET /telegram/links?studentId=` dan ulangan ota-onalar ro'yxati: ism yoki username, `linkedVia`, sana va "Uzish" tugmasi.
   - "Havola yaratish" tugmasi `POST /telegram/invites/student/:id` ni chaqiradi.
   - Modal'da QR kod, havola, "Nusxalash" tugmasi va `expiresAt` ko'rsatiladi.
   - 4 ta ota-ona ulangan bo'lsa tugmani disable qiling.
2. **O'quvchi formasi:** `parentPhone` maydoni yonida "Ota-ona shu raqam bilan Telegram botga ulanadi" degan izoh bering.
3. **Admin sozlamalari → "Telegram":**
   - "Botni ulash" tugmasi (`POST /telegram/invites/me`): QR va havola ko'rsatiladi, havola 15 daqiqa amal qiladi.
   - Ulangan bo'lsa (`GET /telegram/me`): akkaunt va "Uzish" tugmasi.
   - `pendingRequest` bo'lsa: "@username ulanmoqchi" kartasi va "Tasdiqlash" tugmasi (`POST /telegram/me/requests/:id/confirm`). Admin uchun yordamchi matn: "Yoki botda raqamingizni ulashing — keyin shu yerda tasdiqlaysiz".
   - Xabar turlari: `GET/PATCH /telegram/settings` dan `audience` bo'yicha guruhlangan switchlar.
4. **Dashboard:** `GET /telegram/stats` dan "Ota-onasi botga ulanmagan: 35" kartasi. Bosilganda o'quvchilar ro'yxatiga o'tadi.
5. Tur nomlari uchun tarjima kalitlari — `type` qiymatlari.

---

## Deploy eslatmasi

1. **Migration:** `20261203120000_telegram_bot`. Faqat yangi jadval va enumlar hamda `users.parent_phone` indeksi qo'shiladi, mavjud ma'lumot o'zgarmaydi.
   Keyin `20261203160000_telegram_admin_phone_purchase_status`: enumlarga `purchase_status` qiymati va `telegram_link_requests` jadvali qo'shiladi, mavjud ma'lumot o'zgarmaydi. Ikkalasi `prisma migrate deploy` bilan tartib bo'yicha qo'llanadi.
2. **`.env`:**

   ```env
   TELEGRAM_MODE="webhook"            # webhook | polling (lokal dev) | off (standart)
   TELEGRAM_BOT_TOKEN="123456:ABC…"   # @BotFather
   TELEGRAM_BOT_USERNAME="coinlearn_bot"
   TELEGRAM_WEBHOOK_SECRET="…"        # 32+ belgi: A-Z a-z 0-9 _ -
   PUBLIC_API_URL="https://api.example.uz"
   ```

   - `webhook` rejimida server ishga tushganda webhook (`<PUBLIC_API_URL>/api/telegram/webhook`) va bot buyruqlari avtomatik o'rnatiladi.
   - Telegram faqat 443, 80, 88 yoki 8443 portlariga va haqiqiy HTTPS sertifikatiga yuboradi. nginx `/api/telegram/webhook` ni backendga o'tkazishi kerak.
   - Lokalda alohida test bot bilan `TELEGRAM_MODE=polling` ishlating: bitta botda webhook va polling bir vaqtda ishlamaydi.
3. **Frontend:** `PATCH /users/me` dan `parentPhone` olib tashlanadi ([8](#8-patch-usersme--parentphone-olib-tashlandi)). Backend deploy qilinishidan oldin yoki u bilan birga chiqarilishi kerak.

---

## O'zgarishlar jurnali

| Sana | O'zgarish |
| --- | --- |
| 2026-12-03 | Telegram bot (1-versiya): ota-ona ulash (havola/QR, telefon), davomat/uy vazifasi/natija xabarlari, admin xarid tugmalari |
| 2026-12-03 | `/telegram/*` admin endpointlari: havolalar, ulanishlar, xabar sozlamalari, statistika |
| 2026-12-03 | **Breaking:** `PATCH /users/me` dan `parentPhone` olib tashlandi; admin `parentPhone` ni o'zgartirsa, telefon orqali ulangan ota-onalar uziladi |
| 2026-12-03 | Admin telefon orqali ulanadi (botda raqam ulashish + panelda tasdiq): `GET /telegram/me` ga `pendingRequest`, yangi `POST /telegram/me/requests/:id/confirm` |
| 2026-12-03 | Yangi xabar turi `purchase_status` (ota-onaga: sovg'a sotib olindi / tasdiqlandi / topshirildi / bekor qilindi) |
| 2026-12-03 | Admin `parentPhone` yozganda shu raqamni tasdiqlagan ota-onalar avtomatik ulanadi; botda `/start` ulangan foydalanuvchiga ham "Raqamni ulashish" tugmasini ko'rsatadi |
