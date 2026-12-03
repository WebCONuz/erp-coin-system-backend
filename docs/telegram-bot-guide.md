# Telegram bot — foydalanish yo'riqnomasi

Barcha o'quv markazlari uchun **bitta umumiy Telegram bot** ishlaydi. Bot orqali:

- **ota-onalar** farzandining davomati, uy vazifasi, imtihon natijalari va sovg'a xaridlari haqida xabar oladi;
- **markaz admini** yangi sovg'a xaridlarini ko'radi va ularni botning o'zida tasdiqlaydi.

Yo'riqnomada har bir rol nima qilishi bosqichma-bosqich yozilgan.

---

## Mundarija

- [Qisqacha: kim nima qiladi](#qisqacha-kim-nima-qiladi)
- [Ota-ona](#ota-ona)
- [Markaz admini](#markaz-admini)
- [O'qituvchi](#oqituvchi)
- [O'quvchi](#oquvchi)
- [Super admin va creator](#super-admin-va-creator)
- [Bot buyruqlari](#bot-buyruqlari)
- [Ko'p so'raladigan savollar](#kop-soraladigan-savollar)

---

## Qisqacha: kim nima qiladi

| Rol | Botdan foydalanadimi | Nima qiladi |
| --- | --- | --- |
| Ota-ona | ✅ Ha | Xabar oladi, qaysi xabarlar kelishini o'zi tanlaydi |
| Admin | ✅ Ha | Xaridlarni botda tasdiqlaydi; ota-onalarni ulaydi; xabar turlarini boshqaradi |
| O'qituvchi | ❌ Yo'q | Yo'qlama va natija kiritadi — xabarlar shundan avtomatik ketadi |
| O'quvchi | ❌ Yo'q | Sovg'a sotib oladi — ota-onasiga xabar boradi |
| Super admin, creator | ❌ Yo'q | Botga ulanmaydi; panelda markaz nomidan sozlamalarni ko'ra oladi |

---

## Ota-ona

### 1. Botga ulanish

Ikki yo'l bor — qaysi biri qulay bo'lsa.

**A. Telefon raqami orqali (eng oson)**

1. Telegram'da botni oching va **Start** ni bosing.
2. Pastdagi **📱 Raqamni ulashish** tugmasini bosing.
3. Agar markazda o'quvchining "ota-ona telefoni" sifatida shu raqam yozilgan bo'lsa, bot darhol ulaydi: "✅ Ulandingiz".

> Raqam o'zingizning Telegram akkauntingiznikini bo'lishi kerak va faqat O'zbekiston raqami (+998…) qabul qilinadi.
> Bir nechta farzandingiz (hatto turli markazlarda) shu raqam bilan yozilgan bo'lsa — hammasiga birdan ulanasiz.

**B. Havola yoki QR kod orqali**

1. Markaz admini sizga havola yuboradi yoki QR kod beradi.
2. Havolani oching (QR'ni telefon kamerasi bilan skanerlang) va **Start** ni bosing.

> Havola **bir martalik** va **7 kun** amal qiladi. Ikkala ota-ona ulanmoqchi bo'lsa — har biriga alohida havola kerak.

**Yangi farzand qo'shilsa:** markaz o'quvchiga sizning raqamingizni ota-ona telefoni sifatida yozsa va siz avval telefon orqali ulangan bo'lsangiz — farzand **avtomatik** ulanadi, bot "✅ Yangi farzand ulandi" deb yozadi. Havola orqali ulangan bo'lsangiz yoki farzand ko'rinmasa: `/start` → **📱 Raqamni ulashish** — shu raqamga yozilgan barcha farzandlar qo'shiladi.

Bitta o'quvchiga ko'pi bilan **4 ta** ota-ona akkaunti ulanadi.

### 2. Qanday xabarlar keladi

| Xabar | Qachon | Standart holatda |
| --- | --- | --- |
| ❌ Darsga kelmadi | O'qituvchi yo'qlamada "kelmadi" yoki "sababli kelmadi" belgilasa | yoqiq |
| ⏰ Darsga kechikdi | "Kechikdi" belgilansa | yoqiq |
| ✅ Darsga keldi | "Keldi" belgilansa | **o'chiq** (xohlasangiz yoqing) |
| 📝 Uy vazifasi bajarilmadi | Darsga keldi, lekin vazifa bajarilmagan | yoqiq |
| 📊 Imtihon / musobaqa natijasi | Ball kiritilganda | yoqiq |
| 🛍 Sovg'a xaridlari | Farzand sovg'a sotib oldi; xarid tasdiqlandi, topshirildi yoki bekor qilindi | yoqiq |

Xabar namunasi:

```
🏫 Markaz nomi
📚 Matematika — 3-dekabr, 14:00
👤 Ali Valiyev

⏰ Darsga kechikdi
📝 Uy vazifasi: bajarilmagan
```

Bilish foydali:

- Yo'qlama xabari **5 daqiqa kechikib** keladi — o'qituvchi xato belgilagan bo'lsa, shu orada tuzatib ulguradi va sizga noto'g'ri xabar bormaydi.
- Xabar ketgandan keyin o'qituvchi yo'qlamani o'zgartirsa, **"✏️ Tuzatish"** belgili yangi xabar keladi.
- **Kechasi 22:00 dan 07:00 gacha** xabar yuborilmaydi — ular ertalab 07:00 da keladi.
- Uy vazifasi qatori faqat markaz shu darsda uy vazifasini belgilagan bo'lsa chiqadi.

### 3. Xabarlarni sozlash

1. Botga **/sozlamalar** deb yozing.
2. Bir nechta farzand bo'lsa — kerakli farzandni tanlang.
3. Tugmalarni bosib xabar turini yoqing (✅) yoki o'chiring (❌). Har bir farzand uchun alohida sozlanadi.

> Markaz biror xabar turini o'chirib qo'ygan bo'lsa, u sozlamalarda ko'rinmaydi va yoqib bo'lmaydi.

### 4. Ulanishni uzish

**/uzish** → farzandni tanlang → **Ha, uzish**. Shu farzand bo'yicha xabarlar endi kelmaydi. Qayta ulanish uchun yana raqam ulashing yoki yangi havola so'rang.

---

## Markaz admini

### 1. Ota-onalarni ulash

**Telefon orqali (admin hech narsa qilmaydi):** o'quvchi kartasida **ota-ona telefoni** to'g'ri yozilgan bo'lsa, ota-ona botda raqamini ulashib o'zi ulanadi. Shuning uchun bu maydonni to'ldirib qo'ying. Ota-ona shu raqam bilan botga avval ulangan bo'lsa (masalan, boshqa farzandi orqali), yangi o'quvchi unga **avtomatik** ulanadi.

**Havola / QR orqali:**

1. O'quvchi profilini oching → **Telegram** bloki → **Havola yaratish**.
2. Chiqqan QR kodni ko'rsating yoki havolani nusxalab ota-onaga yuboring.
3. Har bir ota-onaga alohida havola yarating (havola bir martalik, 7 kun amal qiladi).

**Kim ulanganini ko'rish va uzish:** o'quvchi profilidagi **Telegram** blokida ulangan ota-onalar ro'yxati va **Uzish** tugmasi bor.

> O'quvchining ota-ona telefonini o'zgartirsangiz, eski raqam orqali **telefon bilan** ulangan ota-onalar avtomatik uziladi. Havola orqali ulanganlar qoladi.
> O'quvchi ota-ona telefonini o'zi o'zgartira olmaydi — buni faqat admin qiladi.

### 2. O'zingizni botga ulash

Ulangan admin yangi xaridlar haqida xabar oladi. Ikki yo'l bor:

**A. Havola / QR orqali (darhol)**

1. Panel → **Sozlamalar → Telegram → Botni ulash**.
2. QR kodni telefon bilan skanerlang yoki havolani oching → **Start**.
3. Havola **15 daqiqa** amal qiladi.

**B. Telefon raqami orqali (panelda tasdiq bilan)**

1. Botda **Start** → **📱 Raqamni ulashish**. Raqam paneldagi profilingizdagi telefon bilan bir xil bo'lishi kerak.
2. Bot "Siz admin sifatida topildingiz… 15 daqiqa ichida panelda tasdiqlang" deydi.
3. Panelga kiring → **Sozlamalar → Telegram**. U yerda "@username ulanmoqchi" kartasi chiqadi → **Tasdiqlash**.
4. Bot "✅ … admini sifatida ulandingiz" deb yozadi.

> Nega tasdiq kerak: telefon raqami boshqa odamga o'tgan bo'lishi mumkin. Admin huquqi faqat parol bilan panelga kirgan odamga beriladi.

- Bitta admin — bitta Telegram akkaunt: boshqa akkaunt bilan ulansangiz, eskisi uziladi.
- Bir markazda bir nechta admin ulanishi mumkin.
- Uzish: panelda **Sozlamalar → Telegram → Uzish** yoki botda **/uzish**.

### 3. Xaridlarni botda boshqarish

O'quvchi sovg'a sotib olganda barcha ulangan adminlarga xabar keladi:

```
🛍 Yangi sovg'a xaridi
🏫 Markaz nomi
👤 O'quvchi: Ali Valiyev
🎁 Sovg'a: Daftar (50 coin)

⏳ Holat: tasdiq kutilmoqda
[✅ Tasdiqlash] [❌ Bekor qilish]
```

| Holat | Tugmalar |
| --- | --- |
| Tasdiq kutilmoqda | ✅ Tasdiqlash, ❌ Bekor qilish |
| Tasdiqlandi | 📦 Topshirildi, ❌ Bekor qilish |
| Topshirildi / bekor qilindi | tugma yo'q |

- **Bekor qilish** qayta so'raydi ("Ha, bekor qilish" / "Orqaga"). Bekor qilinganda o'quvchiga coin qaytariladi.
- Bir admin bosgan zahoti boshqa adminlardagi xabar ham yangilanadi — xarid ikki marta ko'rib chiqilmaydi.
- Xarid panelda allaqachon ko'rib chiqilgan bo'lsa, bot faqat joriy holatni ko'rsatadi.
- Botdagi har bir amal panel tarixida (audit) ham saqlanadi.

### 4. Xabar turlarini boshqarish

Panel → **Sozlamalar → Telegram → Xabar turlari**. Har bir turni markaz bo'yicha yoqish yoki o'chirish mumkin. O'chirilgan tur hech bir ota-onaga yuborilmaydi va ularning sozlamalarida ko'rinmaydi.

### 5. Statistika

Panel dashboardida: nechta o'quvchining ota-onasi botga ulangan, nechtasiniki ulanmagan. Ulanmaganlarga havola yuborishni shu yerdan boshlash qulay.

---

## O'qituvchi

O'qituvchi botdan foydalanmaydi, lekin uning ishi ota-onaga xabar bo'lib boradi:

- Yo'qlama yoki natijani **saqlaganingizdan 5 daqiqa keyin** ota-onalarga xabar ketadi. Xato qilgan bo'lsangiz — shu 5 daqiqa ichida tuzating, ota-onaga faqat to'g'ri holat boradi.
- 5 daqiqadan keyin tuzatsangiz ham bo'ladi — ota-onaga "✏️ Tuzatish" xabari ketadi.
- Holatni o'zgartirmasdan qayta saqlasangiz, ota-onaga hech narsa ketmaydi.
- Uy vazifasini belgilasangiz, xabarda "Uy vazifasi: bajarilgan/bajarilmagan" qatori chiqadi.

---

## O'quvchi

- O'quvchi botga ulanmaydi.
- Profilda **ota-ona telefonini o'zgartira olmaydi** — xato bo'lsa, markaz adminiga ayting.
- Sovg'a sotib olganingizda va xarid holati o'zgarganda ota-onangizga xabar boradi.

---

## Super admin va creator

- Botga ulanmaydi (botga xodimlardan faqat markaz admini ulanadi).
- Panelda istalgan markazni tanlab, uning Telegram sozlamalari, ulanishlari va statistikasini ko'rishi, ota-ona uchun havola yaratishi mumkin.

---

## Bot buyruqlari

| Buyruq | Kim uchun | Nima qiladi |
| --- | --- | --- |
| `/start` | hamma | Boshlash; raqamni ulashish tugmasi |
| `/farzandlarim` | ota-ona | Ulangan farzandlar ro'yxati |
| `/sozlamalar` | ota-ona | Qaysi xabarlar kelishini tanlash |
| `/uzish` | ota-ona, admin | Ulanishni uzish |
| `/yordam` | hamma | Buyruqlar ro'yxati |

---

## Ko'p so'raladigan savollar

**Ikkinchi farzandim botda ko'rinmayapti.**
Markazda uning ota-ona telefoni sizning raqamingiz bilan yozilganini tekshiring. Keyin botda `/start` → **📱 Raqamni ulashish**. Agar avval havola orqali ulangan bo'lsangiz, avtomatik ulanish ishlamaydi — raqamni bir marta ulashish kerak.

**"Bu raqamga bog'langan o'quvchi topilmadi" chiqdi.**
Markazda o'quvchining ota-ona telefoni boshqa raqam bilan yozilgan yoki umuman yozilmagan. Adminga murojaat qiling — u raqamni tuzatadi yoki havola beradi.

**"Havola yaroqsiz yoki muddati o'tgan".**
Havola allaqachon ishlatilgan yoki muddati tugagan (ota-onaga 7 kun, adminga 15 daqiqa). Yangisini yarating/so'rang.

**"4 ta ota-ona allaqachon ulangan".**
Admin panelda keraksiz ulanishlardan birini uzsin, keyin qayta ulaning.

**Xabarlar kelmayapti.**
- `/farzandlarim` — farzand ulanganmi?
- `/sozlamalar` — shu xabar turi yoqiqmi?
- Botni bloklamaganmisiz? Bloklagan bo'lsangiz, blokdan chiqarib `/start` bosing.
- Kechasi (22:00–07:00) xabarlar ertalab keladi; yo'qlama xabari 5 daqiqa kechikadi.

**Admin: xarid xabarlari kelmayapti.**
Panelda **Sozlamalar → Telegram** da akkauntingiz ulanganini va "Yangi sovg'a xaridi" turi yoqiqligini tekshiring.

**Admin: telefon orqali ulandim, lekin bot tasdiq so'rayapti.**
Bu to'g'ri — 15 daqiqa ichida panelda **Tasdiqlash** ni bosing. Muddat o'tsa, botda raqamni qayta ulashing.
