# API so'rovlarini kamaytirish — Frontend qo'llanmasi

> Sahifa yuklanganda ketadigan so'rovlar sonini kamaytirish uchun backend'ga yangi maydon va endpointlar qo'shildi: `GET /auth/me` "bootstrap" ma'lumotlarini qaytaradi, dropdown'lar uchun yagona `GET /lookups` endpointi bor, ba'zi sahifalar uchun ketma-ket so'rovlar bitta javobga birlashtirildi.
>
> **Hech narsa buzilmagan:** barcha eski endpointlar va javob maydonlari o'z joyida. Frontend bu hujjatdagi o'zgarishlarni bosqichma-bosqich, istalgan tartibda joriy qila oladi.

**Base URL:** `http://localhost:3031/api`
**Auth:** HttpOnly Cookie (`access_token`, `refresh_token`) — `withCredentials: true` shart
**Format:** JSON
**`?tenantId=`:** super_admin/creator uchun — axios interceptor allaqachon har so'rovga qo'shadi (`src/services/api/axios.ts`), qo'shimcha ish kerak emas.

---

## Mundarija

- [Nega bu o'zgarish kerak](#nega-bu-ozgarish-kerak)
- [Qisqacha: nima o'zgardi](#qisqacha-nima-ozgardi)
- [1. `GET /auth/me` — bootstrap maydonlari](#1-get-authme--bootstrap-maydonlari) — yangi maydonlar
- [2. `GET /lookups` — dropdown'lar bitta so'rovda](#2-get-lookups--dropdownlar-bitta-sorovda) — yangi endpoint
- [3. `GET /sessions/:id/roster` — to'liq sessiya bilan](#3-get-sessionsidroster--toliq-sessiya-bilan) — kengaytirildi
- [4. `GET /groups/me` (student) — statistika va keyingi dars](#4-get-groupsme-student--statistika-va-keyingi-dars) — kengaytirildi
- [5. `GET /students/me/dashboard` — eng arzon sovg'a](#5-get-studentsmedashboard--eng-arzon-sovga) — kengaytirildi
- [6. `GET /groups/:id?include=stats`](#6-get-groupsidincludestats) — yangi parametr
- [7. `GET /schedule-templates/calendar` — `groupId` ixtiyoriy](#7-get-schedule-templatescalendar--groupid-ixtiyoriy) — kengaytirildi
- [8. Sahifama-sahifa migratsiya qo'llanmasi](#8-sahifama-sahifa-migratsiya-qollanmasi)
- [9. Backend'siz frontend tuzatishlari](#9-backendsiz-frontend-tuzatishlari)
- [10. React Query: kalitlar va invalidatsiya](#10-react-query-kalitlar-va-invalidatsiya)
- [11. TypeScript tiplari (tayyor)](#11-typescript-tiplari-tayyor)
- [12. Natija: so'rovlar soni](#12-natija-sorovlar-soni)
- [13. Tekshiruv ro'yxati](#13-tekshiruv-royxati)
- [Xato kodlari (i18n)](#xato-kodlari-i18n)
- [Deploy eslatmasi](#deploy-eslatmasi)
- [O'zgarishlar jurnali](#ozgarishlar-jurnali)

---

## Nega bu o'zgarish kerak

Hozir admin sahifasi birinchi marta (yoki refresh'dan keyin) ochilganda **7–12 ta** so'rov ketadi, super_admin'da yana +2. Ulardan **6 tasi har bir admin sahifasida takrorlanadi** va `AdminLayout` dan keladi:

| So'rov                              | Kim chaqiradi                                           | Muammo                                                                                    |
| ----------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /auth/me`                      | `ProtectedRoute`                                        | Kerak — qoladi                                                                            |
| `GET /dashboard/admin`              | `useAdminNavItems` (sidebar, bottom nav)                | Faqat "Xaridlar" badge'idagi 2 ta son uchun butun dashboard (backend'da 15 ta DB so'rovi) |
| `GET /roles`                        | `StudentFormModal` (layout'dagi **yopiq** tezkor modal) | Modal ochilmasa ham ketadi                                                                |
| `GET /courses`                      | `GroupFormModal` (yopiq)                                | Modal ochilmasa ham ketadi                                                                |
| `GET /users/teachers?isActive=true` | `GroupFormModal` (yopiq)                                | Modal ochilmasa ham ketadi                                                                |
| `GET /sessions/types`               | `SessionFormModal` (yopiq)                              | Statik ro'yxat — har doim bir xil                                                         |
| `GET /tenants/:id` (super_admin)    | `useCurrentTenant`                                      | Faqat `tenant.type` uchun                                                                 |

Bundan tashqari:

- bir xil `GET /groups?isActive=true` 4 xil query key bilan alohida so'raladi;
- sessiya sahifasi ketma-ket ikki so'rov yuboradi: avval `/sessions/:id`, keyin `/roster`;
- student "Guruhlarim" sahifasi 4 ta so'rov yuborib, statistikani brauzerda hisoblaydi (100 tadan ortiq yozuvda natija noto'g'ri).

Backend'da `ThrottlerGuard` limiti **10 so'rov / 1 soniya** (IP bo'yicha). 10–12 ta parallel so'rov bu limitga yaqin — ayniqsa bitta Wi-Fi/NAT ortidagi o'quv markazida `429` xavfi bor.

---

## Qisqacha: nima o'zgardi

| #   | Endpoint                           | O'zgarish                                                                                                                  | Frontendda nimaning o'rnini bosadi                                                                                                                            |
| --- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `GET /auth/me`                     | `activeTenant`, `sessionTypes`, `badges`, `rewardLevels` qo'shildi; `tenant` ga `timezone`, `teacherCoinLimit`, `isActive` | `/sessions/types`, `/tenants/:id`, `/tenant-settings` (o'qish), sidebar'dagi `/dashboard/admin`, student sidebar'idagi `/students/me/dashboard`               |
| 2   | `GET /lookups?include=...`         | **Yangi**                                                                                                                  | `/groups?isActive`, `/users/teachers?isActive`, `/rooms?isActive`, `/subjects?isActive`, `/courses`, `/roles` (forma uchun), `/coin-rules?isActive&limit=100` |
| 3   | `GET /sessions/:id/roster`         | `session` — to'liq sessiya obyekti                                                                                         | Sessiya sahifasidagi `/sessions/:id`                                                                                                                          |
| 4   | `GET /groups/me` (student)         | Har guruhga `stats` va `nextSession`                                                                                       | `/coin-transactions/my-history?limit=100`, `/sessions/me/attendance?limit=100`, `/students/me/dashboard` ("Guruhlarim"da)                                     |
| 5   | `GET /students/me/dashboard`       | `rewards.cheapest`                                                                                                         | `WeeklyOfferCard` dagi butun `/rewards`                                                                                                                       |
| 6   | `GET /groups/:id?include=stats`    | **Yangi parametr**                                                                                                         | `/groups/:id/stats`                                                                                                                                           |
| 7   | `GET /schedule-templates/calendar` | `groupId` ixtiyoriy + `X-Calendar-Group-Id` header                                                                         | Kalendardan oldingi `/groups` kutishi                                                                                                                         |

---

## 1. `GET /auth/me` — bootstrap maydonlari

Ruxsat: **barcha rollar**. Frontend uni allaqachon har sahifada chaqiradi (`useAuth`, `src/features/auth/hooks/useLogin.ts`, `staleTime: 15 daqiqa`). Endi javobda sessiya davomida kerak bo'ladigan qo'shimcha ma'lumotlar ham bor.

### Query

| Parametr   | Tur  | Kim uchun            | Izoh                                                                                                                                                                       |
| ---------- | ---- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenantId` | UUID | super_admin, creator | Faol tenant. Interceptor o'zi qo'shadi. Noto'g'ri yoki bo'sh bo'lsa **xato qaytmaydi** — `activeTenant: null`, `badges: null` bo'ladi. Boshqa rollarda e'tiborga olinmaydi |

### Response (`200`) — admin

```json
{
  "status": "success",
  "message": "Your full datas",
  "data": {
    "id": "6b1f...",
    "username": "admin.center",
    "fullName": "Ali Valiyev",
    "phone": "+998901234567",
    "tenantId": "3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42",
    "role": {
      "id": "...",
      "name": "admin",
      "displayName": "Administrator",
      "level": 60
    },
    "wallet": null,
    "tenant": {
      "id": "3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42",
      "name": "Bilim markazi",
      "slug": "bilim",
      "type": "learning_center",
      "isActive": true,
      "timezone": "Asia/Tashkent",
      "teacherCoinLimit": 50
    },

    "activeTenant": {
      "id": "3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42",
      "name": "Bilim markazi",
      "slug": "bilim",
      "type": "learning_center",
      "isActive": true,
      "timezone": "Asia/Tashkent",
      "teacherCoinLimit": 50
    },
    "sessionTypes": [
      {
        "type": "lesson",
        "defaultMode": "attendance",
        "allowedModes": ["attendance"],
        "scoredSourceType": "exam"
      },
      {
        "type": "exam",
        "defaultMode": "scored",
        "allowedModes": ["scored"],
        "scoredSourceType": "exam"
      },
      {
        "type": "competition",
        "defaultMode": "scored",
        "allowedModes": ["scored"],
        "scoredSourceType": "competition"
      },
      {
        "type": "extra",
        "defaultMode": "attendance",
        "allowedModes": ["attendance", "scored"],
        "scoredSourceType": "exam"
      }
    ],
    "badges": {
      "pendingPurchases": 3,
      "approvedPurchases": 2,
      "purchasesToHandle": 5
    },
    "rewardLevels": null
  }
}
```

### Response — student (faqat farq qiladigan maydonlar)

```json
{
  "data": {
    "...": "...",
    "wallet": { "balance": 240 },
    "activeTenant": {
      "id": "...",
      "type": "school",
      "timezone": "Asia/Tashkent",
      "teacherCoinLimit": null,
      "...": "..."
    },
    "badges": null,
    "rewardLevels": { "minPrice": 50, "maxPrice": 400, "activeCount": 7 }
  }
}
```

### Yangi maydonlar

| Maydon                          | Tur                      | Kim uchun to'ladi           | Ma'nosi                                                                                                                                                           |
| ------------------------------- | ------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenant.timezone`               | `string`                 | hamma                       | Userning **o'z** tenanti timezone'i (super_admin uchun — system tenant)                                                                                           |
| `tenant.teacherCoinLimit`       | `number \| null`         | hamma                       | O'z tenantining limiti                                                                                                                                            |
| `tenant.isActive`               | `boolean`                | hamma                       |                                                                                                                                                                   |
| `activeTenant`                  | `ActiveTenant \| null`   | hamma                       | **Ishlash kerak bo'lgan tenant.** admin/teacher/student — `tenant` bilan bir xil. super_admin/creator — `?tenantId=` dagi tenant. Topilmasa yoki berilmasa `null` |
| `activeTenant.timezone`         | `string`                 |                             | "Bugun", "dars boshlandimi" hisoblari uchun (`/tenant-settings` dagi bilan bir xil qiymat)                                                                        |
| `activeTenant.teacherCoinLimit` | `number \| null`         |                             | Teacher bir martada bitta o'quvchiga bera oladigan maksimal coin. `null` — cheklov yo'q                                                                           |
| `activeTenant.type`             | `TenantOrgType \| null`  |                             | `isLearningCenter` hisobi uchun (`/tenants/:id` o'rniga)                                                                                                          |
| `sessionTypes`                  | `SessionTypeConfig[]`    | hamma                       | `GET /sessions/types` javobi bilan **aynan bir xil**                                                                                                              |
| `badges`                        | `PurchaseBadges \| null` | admin, super_admin, creator | `activeTenant` dagi admin harakatini kutayotgan xaridlar. Boshqa rollarda, yoki super_admin tenant tanlamagan bo'lsa — `null`                                     |
| `badges.pendingPurchases`       | `number`                 |                             | Tasdiqlanishi kerak (`status: pending`)                                                                                                                           |
| `badges.approvedPurchases`      | `number`                 |                             | Topshirilishi kerak (`status: approved`)                                                                                                                          |
| `badges.purchasesToHandle`      | `number`                 |                             | Ikkalasi yig'indisi — sidebar badge'i                                                                                                                             |
| `rewardLevels`                  | `RewardLevels \| null`   | faqat student               | `GET /students/me/dashboard` → `rewards` bilan bir xil (`minPrice`, `maxPrice`, `activeCount`). `buildStudentLevels()` ga to'g'ridan-to'g'ri beriladi             |

> **Raqamlar mosligi:** `badges` admin dashboard'dagi `needsAttention.pendingPurchases` / `approvedPurchases` bilan aynan bir xil shartdan hisoblanadi. `rewardLevels` esa student dashboard'dagi `rewards` bilan bir xil.

### Xatolar

O'zgarmagan: `401` (token yo'q yoki muddati o'tgan), `404` (user topilmadi). `?tenantId=` noto'g'ri bo'lsa ham **`200`**.

---

## 2. `GET /lookups` — dropdown'lar bitta so'rovda

Ruxsat: `teacher`, `admin`, `super_admin`, `creator`. Student → `403`.

Forma va filtrlardagi tanlov ro'yxatlari (id + nom) bitta so'rovda keladi. Faqat so'ralgan to'plamlar qaytadi. Ro'yxatlar **sahifalashsiz**, faqat yengil maydonlar bilan, nomi bo'yicha tartiblangan.

### Query

| Parametr   | Tur    | Majburiy            | Izoh                                                                                                                   |
| ---------- | ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `include`  | string | **ha**              | Vergul bilan: `groups,teachers,rooms`. Bo'sh joy va takrorlar e'tiborsiz. `?include=groups&include=rooms` ham ishlaydi |
| `tenantId` | UUID   | super_admin/creator | Interceptor qo'shadi                                                                                                   |

### To'plamlar

| Kalit       | admin+ | teacher | Qaysilari keladi                                                                                                      | Maydonlar                                                                      | Tartib       |
| ----------- | ------ | ------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------ |
| `groups`    | ✅     | ✅      | **Faol** guruhlar. Teacher — faqat o'zi kira oladiganlari (asosiy o'qituvchi, yoki unga sessiya/jadval biriktirilgan) | `id, name, courseId, teacherId`                                                | `name` ↑     |
| `teachers`  | ✅     | ❌      | Barcha o'qituvchilar — **faol va arxivdagilar**. Formada faqat `isActive: true` larini ko'rsating                     | `id, fullName, isActive`                                                       | `fullName` ↑ |
| `rooms`     | ✅     | ✅      | Faol xonalar                                                                                                          | `id, name, capacity`                                                           | `name` ↑     |
| `subjects`  | ✅     | ✅      | Faol fanlar                                                                                                           | `id, name`                                                                     | `name` ↑     |
| `courses`   | ✅     | ✅      | Faol kurslar                                                                                                          | `id, title`                                                                    | `title` ↑    |
| `roles`     | ✅     | ❌      | Tenant rollari                                                                                                        | `id, name, displayName, level`                                                 | `level` ↓    |
| `coinRules` | ✅     | ✅      | Faol coin qoidalari (auto va manual)                                                                                  | `id, name, coinAmount, direction, triggerType, sourceType, groupId, isBuiltIn` | `name` ↑     |

### Request

```http
GET /api/lookups?include=groups,teachers,rooms,subjects
```

### Response (`200`)

```json
{
  "status": "success",
  "data": {
    "groups": [
      {
        "id": "a1...",
        "name": "Frontend 1",
        "courseId": "c1...",
        "teacherId": "t1..."
      },
      {
        "id": "a2...",
        "name": "Ingliz tili B1",
        "courseId": "c2...",
        "teacherId": "t2..."
      }
    ],
    "teachers": [
      { "id": "t1...", "fullName": "Aziz Karimov", "isActive": true },
      { "id": "t9...", "fullName": "Eski O'qituvchi", "isActive": false }
    ],
    "rooms": [{ "id": "r1...", "name": "101-xona", "capacity": 20 }],
    "subjects": [{ "id": "s1...", "name": "Matematika" }]
  }
}
```

`data` da **faqat so'ralgan kalitlar** bo'ladi (bu misolda `courses`, `roles`, `coinRules` yo'q).

### Xatolar

| Status | `code`                    | Qachon                                     | Javob misoli                                                                                                                                              |
| ------ | ------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | `LOOKUP_INCLUDE_REQUIRED` | `include` berilmagan yoki bo'sh            | `{ "statusCode": 400, "message": "include parametri majburiy (masalan: ?include=groups,rooms)", "code": "LOOKUP_INCLUDE_REQUIRED" }`                      |
| `400`  | — (validatsiya)           | Noma'lum kalit, masalan `students`         | `{ "statusCode": 400, "message": ["include faqat quyidagilardan iborat bo'lishi mumkin: groups, teachers, rooms, subjects, courses, roles, coinRules"] }` |
| `403`  | `LOOKUP_FORBIDDEN`        | Teacher `teachers` yoki `roles` ni so'radi | `{ "statusCode": 403, "message": "Sizga ruxsat yo'q: teachers", "code": "LOOKUP_FORBIDDEN", "forbidden": ["teachers"] }`                                  |
| `403`  | —                         | Student so'radi                            | Standart rol xatosi                                                                                                                                       |

### Qanday ishlatish tavsiya etiladi

**Har bir rol uchun bitta standart to'plam** so'rang va komponentda `select` bilan keraklisini oling. Shunda butun ilovada bitta keshlangan so'rov bo'ladi (har xil `include` kombinatsiyasi — alohida kesh yozuvi va alohida so'rov):

```ts
// src/features/lookups/constants/index.ts
export const LOOKUP_SETS = {
  admin: [
    'groups',
    'teachers',
    'rooms',
    'subjects',
    'courses',
    'roles',
    'coinRules',
  ],
  teacher: ['groups', 'rooms', 'subjects', 'courses', 'coinRules'],
} as const;
```

To'liq hook namunasi: [10-bo'lim](#10-react-query-kalitlar-va-invalidatsiya).

> **Teacher filtrlari haqida:** hozir teacher filtrlari (`TeacherSessionsFilterBar`, `TeacherStudentsFilterBar`) `/groups/me` dan foydalanadi, u **arxivdagi guruhlarni ham** qaytaradi. `lookups.groups` esa faqat faollarini beradi. Arxivdagi guruh bo'yicha filtrlash kerak bo'lsa, o'sha joyda `/groups/me` qolsin. `/groups/me` ni "Guruhlarim" sahifasi baribir yuklaydi, shuning uchun u keshda bo'ladi.

---

## 3. `GET /sessions/:id/roster` — to'liq sessiya bilan

Ruxsat: `admin`, `super_admin`, `teacher` (o'zgarmagan).

Javobdagi `session` endi `GET /sessions/:id` javobi bilan **aynan bir xil** to'liq obyekt. Oldingi `id`, `sessionDate`, `evaluationMode` maydonlari ham bor, ya'ni hozirgi kod buzilmaydi.

### Response (`200`)

```json
{
  "session": {
    "id": "5e0c...",
    "sessionDate": "2026-12-14T00:00:00.000Z",
    "startTime": "09:00",
    "endTime": "10:30",
    "sessionType": "lesson",
    "evaluationMode": "attendance",
    "maxScore": null,
    "topic": "Funksiyalar",
    "isLocked": false,
    "isChecked": true,
    "checkedAt": "2026-12-14T05:40:00.000Z",
    "templateId": "9e82...",
    "isDeleted": false,
    "lockedAt": null,
    "deletedAt": null,
    "tenantId": "3f2c...",
    "groupId": "a1...",
    "group": { "id": "a1...", "name": "Frontend 1" },
    "room": { "id": "r1...", "name": "101-xona" },
    "teacher": { "id": "t1...", "fullName": "Aziz Karimov" },
    "subject": null
  },
  "students": [
    {
      "student": {
        "id": "st1...",
        "fullName": "Bobur Aliyev",
        "avatarUrl": null
      },
      "joinedAt": "2026-09-01T00:00:00.000Z",
      "leftAt": null,
      "record": {
        "status": "present",
        "isPresent": true,
        "homeworkDone": true,
        "score": null,
        "note": null
      },
      "coinAwarded": 15
    }
  ]
}
```

**Foydasi:** sessiya sahifasi `/sessions/:id` ni kutmasdan bitta so'rov yuboradi. Qanday qilish: [8-bo'lim → Sessiya detali](#admin-va-teacher-sessiya-detali--adminsessionsid-teachersessionsid).

Xatolar o'zgarmagan (`403` — ruxsat yo'q, `404` — sessiya topilmadi).

---

## 4. `GET /groups/me` (student) — statistika va keyingi dars

Ruxsat: barcha rollar. **Teacher javobi o'zgarmagan.** Student javobidagi har bir guruh elementiga 2 ta maydon qo'shildi.

### Response (`200`) — student

```json
[
  {
    "membershipId": "m1...",
    "joinedAt": "2026-09-01T00:00:00.000Z",
    "membershipActive": true,
    "id": "a1...",
    "name": "Frontend 1",
    "isActive": true,
    "course": { "id": "c1...", "title": "Frontend" },
    "teacher": {
      "id": "t1...",
      "fullName": "Aziz Karimov",
      "phone": "+998901112233"
    },
    "_count": { "students": 14 },

    "stats": {
      "coinThisMonth": 45,
      "attendanceRate": 92,
      "homeworkDone": 11,
      "homeworkTotal": 12,
      "periodDays": 30
    },
    "nextSession": {
      "id": "5e0c...",
      "sessionDate": "2026-12-15T00:00:00.000Z",
      "startTime": "09:00",
      "endTime": "10:30",
      "sessionType": "lesson",
      "topic": null,
      "room": { "id": "r1...", "name": "101-xona" },
      "subject": null,
      "teacher": { "id": "t1...", "fullName": "Aziz Karimov" }
    }
  }
]
```

### Maydonlar

| Maydon                 | Tur                               | Hisob qoidasi                                                                                                                                                                                                                          |
| ---------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stats.coinThisMonth`  | `number` (manfiy bo'lishi mumkin) | Shu guruh bo'yicha **joriy oy** (tenant timezone'idagi oy boshidan): olingan − ayirilgan. Bekor qilingan tranzaksiyalar hisobga olinmaydi                                                                                              |
| `stats.attendanceRate` | `number \| null`                  | **Oxirgi 30 kun** yo'qlama yozuvlaridan `present` + `late` ulushi, 0–100 (butun songa yaxlitlangan). Yozuv bo'lmasa — **`null`** ("—" ko'rsating, 0 emas)                                                                              |
| `stats.homeworkDone`   | `number`                          | Oxirgi 30 kunda uy vazifasi bajarilgan yozuvlar                                                                                                                                                                                        |
| `stats.homeworkTotal`  | `number`                          | Oxirgi 30 kundagi yo'qlama yozuvlari soni                                                                                                                                                                                              |
| `stats.periodDays`     | `number`                          | Hozir `30`. UI matnida ishlatish uchun ("oxirgi 30 kun")                                                                                                                                                                               |
| `nextSession`          | `object \| null`                  | Eng yaqin **hali tugamagan** dars: kelajakdagi kun yoki bugun `endTime` hali o'tmagan (vaqti yo'q bo'lsa ham kiradi). Muddat cheklovi yo'q (7 kundan keyingisi ham). Bekor qilingan (o'chirilgan) darslar kirmaydi. Yo'q bo'lsa `null` |

> **Hozirgi frontend hisobidan farqlar** (`useMyGroupsOverview`):
>
> |                           | Hozir (frontend)                               | Endi (backend)                    |
> | ------------------------- | ---------------------------------------------- | --------------------------------- |
> | Davomat davri             | Oxirgi 100 ta yozuv (barcha guruhlar bo'yicha) | Oxirgi 30 kun, shu guruh bo'yicha |
> | Yozuv yo'q bo'lsa         | `0`                                            | `null`                            |
> | Oy                        | Brauzer vaqti                                  | Tenant timezone'i                 |
> | `nextSession`             | Faqat 7 kun ichida                             | Muddat cheklovisiz                |
> | 100 dan ortiq tranzaksiya | Natija kesiladi                                | To'g'ri                           |

---

## 5. `GET /students/me/dashboard` — eng arzon sovg'a

Ruxsat: student (o'zgarmagan). `rewards` ga `cheapest` qo'shildi.

```json
{
  "rewards": {
    "minPrice": 50,
    "maxPrice": 400,
    "activeCount": 7,
    "cheapest": {
      "id": "rw1...",
      "title": "Ruchka",
      "coinPrice": 50,
      "imageUrl": "/uploads/rewards/pen.webp"
    }
  }
}
```

| Maydon                      | Tur              | Izoh                                                                                                 |
| --------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------- |
| `rewards.cheapest`          | `object \| null` | Eng arzon **faol** sovg'a (narxlari teng bo'lsa — avval qo'shilgani). Faol sovg'a yo'q bo'lsa `null` |
| `rewards.cheapest.imageUrl` | `string \| null` | Nisbiy yo'l — oldiga `VITE_API_URL` qo'shiladi                                                       |

**Foydasi:** `WeeklyOfferCard` endi butun `/rewards` ro'yxatini yuklamaydi.

---

## 6. `GET /groups/:id?include=stats`

Ruxsat: o'zgarmagan (admin, super_admin, teacher — kira oladigan guruh, student — a'zo bo'lgan guruh).

### Query

| Parametr   | Tur    | Izoh                                                 |
| ---------- | ------ | ---------------------------------------------------- |
| `include`  | string | Hozircha faqat `stats`. Berilmasa — javob avvalgidek |
| `tenantId` | UUID   | super_admin/creator                                  |

### Response (`200`)

Oddiy `GET /groups/:id` javobi + `stats` maydoni. `stats` — `GET /groups/:id/stats` javobi bilan **aynan bir xil**:

```json
{
  "id": "a1...",
  "name": "Frontend 1",
  "maxStudents": 20,
  "course": { "...": "..." },
  "teacher": { "...": "..." },
  "students": ["..."],
  "stats": {
    "avgBalance": {
      "current": 120,
      "trend": [{ "date": "2026-11-15", "value": 98 }]
    },
    "weeklyActivity": { "totalTransactions": 42, "trend": ["..."] }
  }
}
```

### Xatolar

| Status        | Qachon                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `400`         | `include` da noma'lum qiymat (`include faqat quyidagilardan iborat bo'lishi mumkin: stats`) yoki boshqa noma'lum query parametr |
| `403` / `404` | Avvalgidek                                                                                                                      |

**Foydasi:** admin guruh sahifasida `/groups/:id` va `/groups/:id/stats` o'rniga bitta so'rov.

---

## 7. `GET /schedule-templates/calendar` — `groupId` ixtiyoriy

Ruxsat: `admin`, `super_admin`, `teacher` (o'zgarmagan).

| Query           | Tur    | Izoh                                                                                                                                                                                                  |
| --------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `groupId`       | UUID   | **Endi ixtiyoriy.** Berilmasa — foydalanuvchiga ruxsat etilgan **birinchi faol guruh** nomi bo'yicha (teacher uchun — o'zi kira oladiganlaridan). Bu `GET /lookups` → `groups[0]` bilan bir xil guruh |
| `year`, `month` | number | Majburiy (o'zgarmagan)                                                                                                                                                                                |

### Javob

- **Tana o'zgarmagan:** `{ "YYYY-MM-DD": CalendarDayEntry[] }`.
- **Yangi header:** `X-Calendar-Group-Id: <uuid>` — qaysi guruhning kalendari qaytgani. Header har doim yuboriladi (`groupId` berilganda ham), CORS orqali ochilgan. axios'da: `res.headers["x-calendar-group-id"]` (kichik harfda).
- Tenantda (yoki teacherda) faol guruh umuman bo'lmasa: `{}` va header **yo'q**.

> Nega header: javob kalitlari sanalar bo'lgan xarita (`Record<string, CalendarDayEntry[]>`). Unga `groupId` kalitini qo'shsak, frontend uni sana deb o'qiydi.

**Foydasi:** admin dashboard va Plans kalendari guruhlar ro'yxatini kutmasdan darhol yuklanadi. Qanday ishlatish: [8-bo'lim → Kalendar](#admin-dashboard--admin-va-plans-kalendar--adminplanstabcalendar).

---

## 8. Sahifama-sahifa migratsiya qo'llanmasi

Har bir bo'limda: **hozir** qaysi so'rovlar bor → **nima qilish kerak** (frontend fayl yo'llari bilan) → **natija**. Yo'llar `src/` ga nisbatan.

### Umumiy qoida: hook'ning ichini almashtiring, komponentlarni emas

Ko'p joyda komponentlarga tegish shart emas. Hook interfeysi (qaytaradigan qiymati) saqlanib, ichidagi ma'lumot manbai almashtiriladi. Quyidagi hook'lar shunday o'zgaradi va ularni ishlatadigan barcha komponentlar avtomatik yangi manbaga o'tadi:

| Hook                  | Fayl                                                | Hozir                           | Endi                                                |
| --------------------- | --------------------------------------------------- | ------------------------------- | --------------------------------------------------- |
| `useSessionTypes`     | `features/sessions/hooks/useHook.ts`                | `GET /sessions/types`           | `useAuth().user?.sessionTypes`                      |
| `useTeacherCoinLimit` | `features/tenant-settings/hooks/useHook.ts`         | `GET /tenant-settings`          | `useAuth().user?.activeTenant?.teacherCoinLimit`    |
| `useCurrentTenant`    | `features/tenants/hooks/useCurrentTenant.ts`        | super_admin: `GET /tenants/:id` | `useAuth().user?.activeTenant?.type` (hamma rollar) |
| `useStudentLevel`     | `features/student-profile/hooks/useStudentLevel.ts` | `GET /students/me/dashboard`    | `useAuth().user?.rewardLevels`                      |
| `useAdminNavItems`    | `widgets/sidebar/useAdminNavItems.ts`               | `GET /dashboard/admin`          | `useAuth().user?.badges?.purchasesToHandle`         |

Namunalar:

```ts
// features/sessions/hooks/useHook.ts
// Interfeys useQuery'ga o'xshash qoladi ({ data }) — SessionForm, SessionFormModal,
// SessionsFilterBar, TeacherSessionsFilterBar o'zgarmaydi.
export const useSessionTypes = () => {
  const { user } = useAuth();
  return { data: user?.sessionTypes };
};
```

```ts
// features/tenant-settings/hooks/useHook.ts
export const useTeacherCoinLimit = () => {
  const { user } = useAuth();
  const isTeacher = user?.role?.name === ROLES.TEACHER;
  return {
    isTeacher,
    limit: isTeacher ? (user?.activeTenant?.teacherCoinLimit ?? null) : null,
  };
};
// useTenantSettings — faqat Settings sahifasi (TenantSettingsForm) uchun qoladi.
```

```ts
// features/tenants/hooks/useCurrentTenant.ts
// super_admin uchun ham /tenants/:id kerak emas — activeTenant ?tenantId= bo'yicha keladi.
export const useCurrentTenant = () => {
  const { user, isLoading } = useAuth();
  const tenantType = user?.activeTenant?.type;
  return {
    tenantType,
    isLoading,
    isLearningCenter: tenantType === 'learning_center',
  };
};
```

```ts
// features/student-profile/hooks/useStudentLevel.ts
export const useStudentLevel = (balance: number) => {
  const { user, isLoading } = useAuth();
  const rewards = user?.rewardLevels;
  const progress = useMemo(() => {
    const levels = buildStudentLevels(rewards);
    return levels ? getLevelProgress(balance, levels) : null;
  }, [rewards, balance]);
  return { progress, isLoading };
};
```

```ts
// widgets/sidebar/useAdminNavItems.ts
const { user } = useAuth();
// useAdminDashboard() chaqiruvini olib tashlang
const purchasesToHandle = user?.badges?.purchasesToHandle ?? 0;
```

> `useCurrentTenant` va `/auth/me` keshi: `queryKeyHashFn` har query hash'iga faol tenantni qo'shadi, `AdminLayout` esa tenant almashganda qayta mount bo'ladi. Shuning uchun super_admin tenant almashtirganda `/auth/me` yangi `?tenantId=` bilan qayta so'raladi va `activeTenant`/`badges` yangilanadi. Qo'shimcha ish kerak emas.

---

### Barcha admin sahifalari — `AdminLayout`

**Hozir (har sahifada):** `/auth/me`, `/dashboard/admin`, `/roles`, `/courses`, `/users/teachers?isActive=true`, `/sessions/types` (+ super_admin: `/tenants`, `/tenants/:id`).

**Qilish kerak:**

1. `widgets/sidebar/useAdminNavItems.ts` — badge `user.badges` dan (yuqoridagi namuna). `/dashboard/admin` endi faqat Dashboard sahifasida ketadi.
2. `features/tenants/hooks/useCurrentTenant.ts` — `activeTenant` dan (yuqoridagi namuna).
3. `useSessionTypes` — `me` dan (yuqoridagi namuna).
4. `app/layouts/AdminLayout.tsx` dagi 3 ta tezkor modal ochilmaguncha so'rov yubormasin — [9-bo'lim, 1-band](#9-backendsiz-frontend-tuzatishlari).

**Natija:** admin — **1** so'rov (`/auth/me`), super_admin — **2** (`/auth/me`, `/tenants` — tenant tanlash uchun kerak).

---

### Admin dashboard — `/admin` va Plans kalendar — `/admin/plans?tab=calendar`

**Hozir:** `/dashboard/admin` + `MonthlyCalendar`: avval `/groups` (guruh tanlash uchun), u kelgach `/schedule-templates/calendar?groupId=...` — ketma-ket.

**Qilish kerak** (`features/plans/components/MonthlyCalendar.tsx`, `features/plans/api/plan.api.ts`, `features/plans/hooks/useHook.ts`):

1. Guruh select'i uchun `useGroups()` o'rniga `useLookups` → `groups` ([10-bo'lim](#10-react-query-kalitlar-va-invalidatsiya)).
2. `groupId` hali tanlanmagan bo'lsa, kalendarni **`groupId` siz** so'rang. Backend tanlagan guruhni header'dan oling va o'sha kalit bilan keshga yozing (aks holda `groupId` o'zgarganda bir xil ma'lumot ikkinchi marta so'raladi):

```ts
// features/plans/api/plan.api.ts
export const getScheduleCalendar = async (params: {
  groupId?: string; // endi ixtiyoriy
  year: number;
  month: number;
}): Promise<{ calendar: CalendarResponse; groupId: string | null }> => {
  const res = await request.get<CalendarResponse>(
    `${ENDPOINTS.SCHEDULE_TEMPLATES}/calendar`,
    { params: { ...params, groupId: params.groupId || undefined } },
  );
  return {
    calendar: res.data,
    groupId: (res.headers['x-calendar-group-id'] as string | undefined) ?? null,
  };
};
```

```ts
// MonthlyCalendar.tsx — guruh tanlanmagan holat
const queryClient = useQueryClient();
const { data, isLoading } = useQuery({
  queryKey: scheduleTemplateKeys.calendar({
    groupId: groupId || 'default',
    year,
    month,
  }),
  queryFn: () => getScheduleCalendar({ groupId, year, month }),
});

useEffect(() => {
  if (!groupId && data?.groupId) {
    // Backend tanlagan guruh uchun keshni oldindan to'ldiramiz — qayta so'rov ketmaydi
    queryClient.setQueryData(
      scheduleTemplateKeys.calendar({ groupId: data.groupId, year, month }),
      data,
    );
    setGroupId(data.groupId); // select va URL (?groupId=) shu guruhni ko'rsatadi
  }
}, [groupId, data, year, month, queryClient, setGroupId]);
```

> Soddaroq yo'l: `lookups.groups[0].id` ni standart guruh sifatida olish ham to'g'ri natija beradi (backend aynan shu guruhni tanlaydi), lekin unda kalendar lookups kelishini kutadi. Header yo'li kutmaydi.

**Natija:** `/admin` — **3** so'rov (`/auth/me`, `/dashboard/admin`, calendar), ketma-ketlik yo'q. Lookups boshqa sahifadan keshda bo'lsa, qo'shimcha so'rov ketmaydi.

---

### Plans — `/admin/plans` (kanban)

**Hozir:** `/groups` → `/schedule-templates?groupId=...` (ketma-ket) + yopiq `TemplateFormModal` dan `/rooms`, `/users/teachers?isActive=true`, `/subjects`.

**Qilish kerak:**

- `features/plans/components/WeeklyKanban.tsx`: `useGroups()` → `useLookups` → `groups`. Standart guruh — `groups[0]`.
- `features/plans/components/TemplateFormModal.tsx`: `useGroups`, `useRooms`, `useTeachers({ isActive: "true" })`, `useSubjects` → bitta `useLookups` (`enabled: open`). O'qituvchilar: `teachers.filter(t => t.isActive)`.
- `features/plans/components/ExceptionModal.tsx`: `useSessionRoomOptions(open)`, `useSessionTeacherOptions(open)` → `useLookups` (`rooms`, `teachers`).

**Natija:** 10 → **3** (`/auth/me`, lookups, templates). `/schedule-templates` endpointi o'zgarmagan: `groupId` siz u **barcha** shablonlarni qaytaradi, shuning uchun bu yerda guruh baribir kerak.

---

### Guruh detali — `/admin/groups/:id`

**Hozir:** `/groups/:id`, `/groups/:id/stats`, `/sessions?groupId=`, `/students?limit=100` (yopiq `AddStudentDrawer`), `/groups?isActive` (yashirin filtr), `/users/teachers` (filtr).

**Qilish kerak:**

1. `features/groups/api/group.api.ts` — `getGroupById(groupId, { includeStats: true })` → `GET /groups/:id?include=stats`.
2. `pages/groups/admin/GroupDetail.tsx` — `useGroup` natijasidagi `group.stats` ni `StudentBalance` ga prop sifatida bering. `features/groups/components/section/StudentBalance.tsx` dagi `useGroupStats(groupId)` ni olib tashlang (yoki `useGroupStats` ni `initialData` bilan seed qiling).
3. `AddStudentDrawer` — [9-bo'lim](#9-backendsiz-frontend-tuzatishlari).
4. `SessionsFilterBar` (`pageName="group"`) — yashirin guruh select'i uchun so'rov yubormasin; teacher select'i → `useLookups` → `teachers`.

> **Kesh mosligi:** `useGroupStats` boshqa joyda ishlatilsa, `stats` kelganda `queryClient.setQueryData(groupKeys.groupStats(id), group.stats)` bilan uni ham to'ldiring. Guruhga o'quvchi qo'shilgan/chiqarilganda `groupKeys.oneGroupById(id)` allaqachon invalidate qilinadi — `include=stats` bilan statistika ham u bilan birga yangilanadi.

**Natija:** 12 → **3** (`/auth/me`, group+stats, sessions) + lookups (keshda bo'lmasa).

---

### Admin va teacher sessiya detali — `/admin/sessions/:id`, `/teacher/sessions/:id`

**Hozir:** `/sessions/:id` → (kelgach) `/sessions/:id/roster`, `/tenant-settings`, `/rooms?isActive`, `/users/teachers`, `/subjects?isActive`, `/sessions/types` — ikki pog'onali ketma-ketlik.

**Qilish kerak:**

1. `pages/sessions/admin/SessionDetailPage.tsx` va `pages/sessions/teacher/SessionDetailPage.tsx`: `useSession(id)` o'rniga `useSessionRoster(id)` ni chaqiring va `data.session` dan foydalaning. Roster kelganda sessiya keshini to'ldiring — `useSession` ishlatadigan boshqa joylar qayta so'ramaydi:

```ts
// features/sessions/hooks/useHook.ts
export const useSessionRoster = (id: string) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: sessionKeys.rosterBySessionId(id),
    queryFn: async () => {
      const roster = await getSessionRoster(id);
      queryClient.setQueryData(sessionKeys.oneSessionById(id), roster.session);
      return roster;
    },
    enabled: !!id,
  });
};
```

2. `features/sessions/hooks/useSessionEvaluation.ts`: `useTenantSettings()` → `useAuth().user?.activeTenant?.timezone` (faqat timezone uchun ishlatilgan).
3. `features/sessions/components/SessionForm.tsx`: `useSessionRoomOptions`, `useSessionTeacherOptions`, `useSessionSubjectOptions` → bitta `useLookups`. `useSessionTypes` — `me` dan (umumiy qoida).
4. `features/teacher-profile/components/sessions/TeacherSessionForm.tsx`: `useSessionRoomOptions()` → `useLookups` → `rooms`.
5. `SessionRoster` tipini yangilang ([11-bo'lim](#11-typescript-tiplari-tayyor)).

> Roster sahifasi uchun `isLoading` endi bitta: sarlavha (`SessionHeader`) va forma bir vaqtda chiqadi. Sarlavhani tezroq ko'rsatish kerak bo'lsa, `sessions` ro'yxatidan kelgan sessiyani `initialData` qilib berish mumkin.

**Natija:** admin 12 → **3** (`/auth/me`, roster, lookups); teacher 5 → **2–3**. Ketma-ketlik yo'q.

---

### Sessiyalar ro'yxati — `/admin/sessions`, `/teacher/sessions`, teacher detali — `/admin/teachers/:id`

**Hozir:** `/sessions` + filtr uchun `/groups?isActive` (yoki teacher'da `/groups/me`), `/users/teachers`, `/sessions/types`.

**Qilish kerak:**

- `features/sessions/components/SessionsFilterBar.tsx`: `useSessionGroupOptions()` va `useSessionTeacherOptions(true, false)` → `useLookups` → `groups`, `teachers`. Filtrda arxivdagi o'qituvchilar ham kerak — `teachers` ning hammasi (filtrsiz) ishlatiladi. `pageName="teacher"` da o'qituvchi select'i yashirin — `teachers` uchun so'rov kerak emas.
- `features/sessions/components/SessionFormModal.tsx`: option hook'lari → `useLookups` (`enabled: open`).
- `features/teacher-profile/components/sessions/TeacherSessionsFilterBar.tsx`: `useSessionTypes` — `me` dan; guruhlar — `useMyTaughtGroups` qolishi mumkin (arxiv guruhlari kerak bo'lsa) yoki `useLookups` → `groups`.

**Natija:** admin 9 → **3**, teacher 4 → **2–3**.

---

### O'quvchilar — `/admin/students`, `/teacher/students`

**Hozir (admin):** `/students`, `/groups?isActive` (filtr, `student-filter-groups` kaliti), `/coin-rules?isActive&limit=100` (yopiq `BulkGiveCoinModal`).

**Qilish kerak:**

- `features/students/components/partials/StudentDataFilter.tsx`: `useStudentGroupOptions()` → `useLookups` → `groups`.
- `features/students/hooks/useBulkGiveCoin.ts`: `useActiveCoinRulesList()` → `useLookups` → `coinRules` (`enabled: open`). Hozirgi `triggerType === "manual"` filtri saqlanadi.
- Teacher: `features/teacher-profile/components/students/GiveCoinModal.tsx` — `useTeacherCoinLimit` endi `me` dan (umumiy qoida), shuning uchun har kartadagi yopiq modal `/tenant-settings` so'ramaydi.

**Natija:** admin 9 → **3**, teacher 4 → **3**.

---

### O'quvchi detali — `/admin/students/:id`

**Hozir:** `/students/:id`, `/purchases?studentId=` (ochilmagan "Sovg'alar" tabidan).

**Qilish kerak:** [9-bo'lim → GiftTab](#9-backendsiz-frontend-tuzatishlari).

**Natija:** 8 → **2**.

---

### Teacher guruh detali — `/teacher/groups/:id`, teacher o'quvchi detali — `/teacher/students/:id`

**Hozir:** `/groups/:id` (yoki `/students/:id`), `/coin-rules?isActive&limit=100` (yopiq modal), `/tenant-settings`, `/groups/me`.

**Qilish kerak:** `useBulkGiveCoin` → `useLookups` → `coinRules` (`enabled: open`); `useTeacherCoinLimit` — `me` dan.

**Natija:** 4 → **2–3**.

---

### Student "Guruhlarim" — `/student/groups`

**Hozir** (`features/student-profile/hooks/useMyGroupsOverview.ts`): `/groups/me`, `/coin-transactions/my-history?limit=100&from=...`, `/sessions/me/attendance?limit=100`, `/students/me/dashboard` — hammasi brauzerda birlashtiriladi.

**Qilish kerak:** `useMyGroupsOverview` faqat `useMyGroups()` dan foydalansin:

```ts
// features/student-profile/hooks/useMyGroupsOverview.ts
export const useMyGroupsOverview = () => {
  const { data, isLoading } = useMyGroups();
  return { data: data ?? [], isLoading };
};
```

`GroupOverview` tipi o'rniga `MyGroupItem` ([11-bo'lim](#11-typescript-tiplari-tayyor)) ishlatiladi. `features/student-profile/components/groups/MyGroupCard.tsx` dagi o'qish:

| Hozir                                    | Endi                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `group.coinThisMonth`                    | `group.stats.coinThisMonth`                                                                                            |
| `group.attendanceRate`                   | `group.stats.attendanceRate` — **`null` bo'lishi mumkin**, `"—"` ko'rsating                                            |
| `group.homeworkDone` / `homeworkTotal`   | `group.stats.homeworkDone` / `homeworkTotal`                                                                           |
| `group.nextSession` (`DashboardSession`) | `group.nextSession` (`MyGroupNextSession`: `room`, `subject`, `teacher`, `topic` bor; `group` yo'q — u kartaning o'zi) |

**Natija:** 5 → **2** (`/auth/me`, `/groups/me`).

---

### Student dashboard — `/student`

**Hozir:** `/students/me/dashboard` + `WeeklyOfferCard` dan `/rewards` (barcha sovg'alar).

**Qilish kerak:** `features/student-profile/components/dashboard/WeeklyOfferCard.tsx` — `useRewards()` o'rniga prop yoki `useDashboard()` dan `data.rewards.cheapest`:

```tsx
export const WeeklyOfferCard = () => {
  const { t } = useTranslation();
  const { data } = useDashboard(); // keshda — qo'shimcha so'rov yo'q
  const featured = data?.rewards.cheapest;
  if (!featured) return null;
  // featured.title, featured.coinPrice — avvalgidek
};
```

**Natija:** 3 → **2**. Student layout (sidebar daraja) — `useStudentLevel` `me` dan, shuning uchun boshqa student sahifalarida ham `/students/me/dashboard` ketmaydi.

---

### Xaridlar — `/admin/purchases`

**Hozir:** `/purchases` + `PurchasesDataFilter` dan `/dashboard/admin` (tab'lardagi sonlar uchun).

**Qilish kerak:** `features/purchases/components/PurchasesDataFilter.tsx`:

```ts
const { user } = useAuth();
const counts: Partial<Record<PurchaseStatus, number>> = {
  pending: user?.badges?.pendingPurchases,
  approved: user?.badges?.approvedPurchases,
};
```

**Natija:** 7 → **2**.

---

### Sabablar (coin qoidalari) — `/admin/control/reasons`, teacher — `/teacher/coin-rules`

- `pages/control/admin/ReasonsPage.tsx`: `useActiveGroups()` (guruh nomlari uchun) → `useLookups` → `groups`.
- `features/coin-rules/components/CoinRuleFormModal.tsx`: `useActiveGroups(open)` → `useLookups` (`enabled: open`).
- Asosiy ro'yxat (`/coin-rules` — sahifalash va filtrlar bilan) **o'zgarmaydi**.

---

### Xodimlar / o'qituvchilar formalari

- `features/employees/components/EmployeeDataFilter.tsx`, `features/employees/components/modal/EmployeeFormModal.tsx`, `features/teachers/hooks/useCreateEditTeacher.ts`, `features/students/hooks/useCreateEditStudent.ts`: `useRoles()` → `useLookups` → `roles` (formalarda `enabled: open`). `roleId` topish: `roles.find(r => r.name === ROLES.X)?.id` — avvalgidek.
- **Rollar sahifasi** (`pages/control/admin/RolesPage.tsx`) `GET /roles` da qoladi (u jadval va pagination ishlatadi).

---

## 9. Backend'siz frontend tuzatishlari

Bu tuzatishlar backend o'zgarishini talab qilmaydi, lekin keraksiz so'rovlarni olib tashlaydi. Asosiy sabab — **komponent mount bo'lishi bilan ishga tushadigan `useQuery`**. Radix `Dialog`/`Sheet` ning kontenti yopiq holatda render qilinmaydi, lekin modal komponentining **o'zida** chaqirilgan hook'lar baribir ishlaydi.

| #   | Joy (fayl)                                                                                                                     | Muammo                                                                                                                             | Tuzatish                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `app/layouts/AdminLayout.tsx` → `StudentFormModal`, `GroupFormModal`, `SessionFormModal`                                       | Har admin sahifasida `/roles`, `/courses`, `/users/teachers`, `/sessions/types`                                                    | Modal ichidagi so'rovlarga `enabled: open` (yoki `useLookups(..., { enabled: open })`). Muqobil: layout'da `{quickAction === "student" && <StudentFormModal open ... />}` — faqat ochilganda mount qilish |
| 2   | `features/groups/components/drawers/AddStudentDrawer.tsx`                                                                      | Drawer yopiq bo'lsa ham `/students?limit=100`                                                                                      | `useStudents` ga `enabled` parametri qo'shib, `enabled: open`                                                                                                                                             |
| 3   | `features/students/hooks/useBulkGiveCoin.ts` (`BulkGiveCoinModal`)                                                             | Yopiq modal `/coin-rules?limit=100`                                                                                                | `useLookups(["coinRules"], { enabled: open })`                                                                                                                                                            |
| 4   | `features/plans/components/TemplateFormModal.tsx`                                                                              | Yopiq modal 4 ta so'rov                                                                                                            | `useLookups(..., { enabled: open })`                                                                                                                                                                      |
| 5   | `features/teacher-profile/components/students/GiveCoinModal.tsx`                                                               | Har kartadagi yopiq modal `/tenant-settings`                                                                                       | `useTeacherCoinLimit` → `me` ([8-bo'lim](#umumiy-qoida-hookning-ichini-almashtiring-komponentlarni-emas))                                                                                                 |
| 6   | `features/teachers/hooks/useCreateEditTeacher.ts`, `features/employees/components/modal/EmployeeFormModal.tsx`                 | Yopiq modal `/roles`                                                                                                               | `enabled: open`                                                                                                                                                                                           |
| 7   | `features/students/components/tab-contents/GiftTab.tsx`                                                                        | `usePurchases` `TabsContent` dan **tashqarida** — "Sovg'alar" tabi ochilmasa ham so'rov ketadi                                     | So'rovni `TabsContent` ichidagi alohida komponentga ko'chiring (Radix faol bo'lmagan tab kontentini mount qilmaydi)                                                                                       |
| 8   | `features/sessions/components/SessionsFilterBar.tsx`                                                                           | `pageName="group"` da guruh select'i, `pageName="teacher"` da o'qituvchi select'i yashirin, lekin so'rov ketadi                    | Lookups `include` ni `pageName` ga qarab tuzing yoki yashirin select uchun ma'lumot so'ramang                                                                                                             |
| 9   | Bir xil `GET /groups?isActive=true` — `session-form-groups`, `student-filter-groups`, `coin-rule-form-groups` va `useGroups()` | 4 xil kalit — React Query dedup qilmaydi                                                                                           | Hammasini bitta `useLookups` ga o'tkazing                                                                                                                                                                 |
| 10  | `features/groups/components/section/GroupInfo.tsx`                                                                             | O'qituvchi havolasi `?teacherId=` siz: `TeacherDetail` sahifasidagi sessiyalar butun tenant bo'yicha olinadi (xato + og'ir so'rov) | `to={teacherProfilePath(group.teacher.id)}` (`features/teachers/constants`)                                                                                                                               |

---

## 10. React Query: kalitlar va invalidatsiya

### Yangi feature: `src/features/lookups`

```ts
// api/lookups.api.ts
import { request } from '@/services/api/axios';
import { ENDPOINTS } from '@/services/endpoints';
import type { LookupKey, LookupsData } from '../types';

export const getLookups = async <K extends LookupKey>(keys: readonly K[]) => {
  const res = await request.get<{ status: string; data: Pick<LookupsData, K> }>(
    ENDPOINTS.LOOKUPS,
    { params: { include: keys.join(',') } },
  );
  return res.data.data;
};
```

```ts
// constants/index.ts
export const lookupKeys = {
  all: () => ['lookups'] as const,
  byInclude: (keys: readonly string[]) =>
    ['lookups', [...keys].sort().join(',')] as const,
};
```

```ts
// hooks/useLookups.ts
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useLogin';
import { ROLES } from '@/assets/constants';

const ADMIN_SET = [
  'groups',
  'teachers',
  'rooms',
  'subjects',
  'courses',
  'roles',
  'coinRules',
] as const;
const TEACHER_SET = [
  'groups',
  'rooms',
  'subjects',
  'courses',
  'coinRules',
] as const;

/**
 * Rol bo'yicha standart to'plam — butun ilovada BITTA kesh yozuvi.
 * Komponent `select` bilan o'ziga keraklisini oladi.
 */
export const useLookups = <T>(
  select: (data: LookupsData) => T,
  options: { enabled?: boolean } = {},
) => {
  const { user } = useAuth();
  const keys = user?.role?.name === ROLES.TEACHER ? TEACHER_SET : ADMIN_SET;
  return useQuery({
    queryKey: lookupKeys.byInclude(keys),
    queryFn: () => getLookups(keys) as Promise<LookupsData>,
    select,
    staleTime: 1000 * 60 * 5,
    enabled:
      (options.enabled ?? true) && !!user && user.role.name !== ROLES.STUDENT,
  });
};

// Ishlatish:
const { data: rooms } = useLookups((d) => d.rooms, { enabled: open });
const { data: activeTeachers } = useLookups((d) =>
  d.teachers.filter((t) => t.isActive),
);
```

`ENDPOINTS` ga qo'shing (`src/services/endpoints/api-endpoints.ts`): `LOOKUPS: "/api/lookups"`.

> Teacher uchun `TEACHER_SET` da `teachers` va `roles` yo'q — ularni so'rash `403 LOOKUP_FORBIDDEN` beradi.

### Invalidatsiya jadvali

| Mutatsiya (hook)                                                                             | Qo'shiladigan invalidatsiya | Nega                                                     |
| -------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------- |
| Xarid statusi o'zgarishi — `useUpdatePurchaseStatus` (`features/purchases/hooks/useHook.ts`) | `authQueryKeys.getMe()`     | `badges` (sidebar va Xaridlar tab sonlari)               |
| Tenant sozlamalari — `useUpdateTenantSettings` (`features/tenant-settings/hooks/useHook.ts`) | `authQueryKeys.getMe()`     | `activeTenant.timezone`, `teacherCoinLimit`              |
| Tenant tahrirlash — `useUpdateTenant` (`features/tenants/hooks/useHook.ts`)                  | `authQueryKeys.getMe()`     | `activeTenant.type`, `name`                              |
| Guruh yaratish/tahrirlash/arxivlash (`features/groups/hooks`)                                | `lookupKeys.all()`          | `lookups.groups`                                         |
| Xona CRUD (`features/rooms/hooks`)                                                           | `lookupKeys.all()`          | `lookups.rooms`                                          |
| Fan CRUD (`features/subjects/hooks`)                                                         | `lookupKeys.all()`          | `lookups.subjects`                                       |
| Kurs CRUD (`features/groups/hooks` — `course`)                                               | `lookupKeys.all()`          | `lookups.courses`                                        |
| Coin qoidasi CRUD (`features/coin-rules/hooks`)                                              | `lookupKeys.all()`          | `lookups.coinRules`                                      |
| O'qituvchi yaratish/tahrirlash/arxivlash/tiklash (`features/teachers/hooks`)                 | `lookupKeys.all()`          | `lookups.teachers`                                       |
| Jadval shabloni/sessiya yaratish (teacher biriktirilsa)                                      | `lookupKeys.all()`          | Teacher'ning `lookups.groups` ro'yxati o'zgarishi mumkin |

> **`/auth/me` keshi 15 daqiqa** (`staleTime`). Boshqa admin yoki student tomonidan yaratilgan yangi xarid shu vaqt ichida badge'da darhol ko'rinmasligi mumkin. React Query oyna fokusga qaytganda eskirgan keshni o'zi yangilaydi (`refetchOnWindowFocus` — standart). Badge tezroq yangilanishi kerak bo'lsa, admin rollari uchun `useAuth` da `staleTime` ni kamaytiring (masalan 1–2 daqiqa). `/purchases` sahifasidagi ro'yxat har doim yangi.

---

## 11. TypeScript tiplari (tayyor)

```ts
// features/auth/types/auth.types.ts — UserMe ga qo'shiladi
export interface ActiveTenant {
  id: string;
  name: string;
  slug: string;
  type: TenantOrgType | null;
  isActive: boolean;
  timezone: string;
  teacherCoinLimit: number | null;
}

export interface UserMe {
  // ...mavjud maydonlar
  tenant: ActiveTenant | null; // timezone, teacherCoinLimit, isActive qo'shildi
  activeTenant: ActiveTenant | null;
  sessionTypes: SessionTypeConfig[]; // features/sessions/types dagi mavjud tip
  badges: {
    pendingPurchases: number;
    approvedPurchases: number;
    purchasesToHandle: number;
  } | null;
  rewardLevels: DashboardRewards | null; // features/student-profile/types (minPrice, maxPrice, activeCount)
}
```

```ts
// features/lookups/types/index.ts
export type LookupKey =
  | 'groups'
  | 'teachers'
  | 'rooms'
  | 'subjects'
  | 'courses'
  | 'roles'
  | 'coinRules';

export interface LookupsData {
  groups: { id: string; name: string; courseId: string; teacherId: string }[];
  teachers: { id: string; fullName: string; isActive: boolean }[];
  rooms: { id: string; name: string; capacity: number }[];
  subjects: { id: string; name: string }[];
  courses: { id: string; title: string }[];
  roles: { id: string; name: string; displayName: string; level: number }[];
  coinRules: {
    id: string;
    name: string;
    coinAmount: number;
    direction: 'earn' | 'deduct';
    triggerType: 'auto' | 'manual';
    sourceType: string | null;
    groupId: string | null;
    isBuiltIn: boolean;
  }[];
}
```

```ts
// features/sessions/types/session.types.ts
export interface SessionRoster {
  /** GET /sessions/:id bilan bir xil to'liq obyekt */
  session: SessionItem & { groupId: string };
  students: RosterStudent[];
}
```

```ts
// features/student-profile/types/groups.types.ts
export interface MyGroupStats {
  coinThisMonth: number;
  /** 0–100; davrda yozuv bo'lmasa null */
  attendanceRate: number | null;
  homeworkDone: number;
  homeworkTotal: number;
  periodDays: number;
}

export interface MyGroupNextSession {
  id: string;
  sessionDate: string;
  startTime: string | null;
  endTime: string | null;
  sessionType: SessionType;
  topic: string | null;
  room: { id: string; name: string };
  subject: { id: string; name: string } | null;
  teacher: { id: string; fullName: string };
}

export interface MyGroupItem {
  // ...mavjud maydonlar
  stats: MyGroupStats;
  nextSession: MyGroupNextSession | null;
}
```

```ts
// features/student-profile/types/dashboard.types.ts
export interface DashboardRewards {
  minPrice: number | null;
  maxPrice: number | null;
  activeCount: number;
  cheapest: {
    id: string;
    title: string;
    coinPrice: number;
    imageUrl: string | null;
  } | null;
}
```

```ts
// features/groups/types — GroupDetail
export interface GroupDetail {
  // ...mavjud maydonlar
  /** Faqat ?include=stats bilan */
  stats?: GroupStats;
}
```

---

## 12. Natija: so'rovlar soni

Sahifa birinchi marta ochilganda (sovuq kesh). "Keyin" — 8- va 9-bo'limlar bajarilgandan keyin.

| Sahifa                                                    | Hozir          | Keyin         |
| --------------------------------------------------------- | -------------- | ------------- |
| Admin layout (admin / super_admin)                        | 6 / 8          | 1 / 2         |
| `/admin`                                                  | 8              | 3             |
| `/admin/groups`                                           | 7              | 2–3           |
| `/admin/groups/:id`                                       | 12             | 3 (+ lookups) |
| `/admin/students`                                         | 9              | 3             |
| `/admin/students/:id`                                     | 8              | 2             |
| `/admin/teachers/:id`                                     | 10             | 3–4           |
| `/admin/sessions`                                         | 9              | 3             |
| `/admin/sessions/:id`                                     | 12 (ketma-ket) | 3             |
| `/admin/plans`                                            | 10             | 3             |
| `/admin/purchases`                                        | 7              | 2             |
| Oddiy ro'yxat sahifalari (xonalar, fanlar, xodimlar, ...) | 7              | 2             |
| `/teacher/sessions/:id`                                   | 5 (ketma-ket)  | 2–3           |
| `/teacher/students/:id`                                   | 4              | 2–3           |
| `/student`                                                | 3              | 2             |
| `/student/groups`                                         | 5              | 2             |

Bir sahifadan boshqasiga o'tganda `me` va `lookups` keshda bo'ladi — ko'p sahifalarda faqat sahifaning asosiy ro'yxati so'raladi (**1** so'rov).

---

## 13. Tekshiruv ro'yxati

Topshirishdan oldin DevTools → Network (Disable cache, refresh) bilan tekshiring:

- [ ] Admin: har qanday sahifada `/dashboard/admin`, `/roles`, `/courses`, `/users/teachers`, `/sessions/types` **ketmaydi** (Dashboard sahifasida `/dashboard/admin` ketadi — bu to'g'ri)
- [ ] super_admin: `/tenants/:id` ketmaydi; tenant almashtirilganda sidebar badge'i va `isLearningCenter` menyusi yangi tenantga mos
- [ ] Sidebar "Xaridlar" badge'i va Xaridlar sahifasidagi tab sonlari dashboard'dagi "kutilayotgan" sonlari bilan bir xil; xarid tasdiqlangandan keyin kamayadi
- [ ] Teacher: sessiya sahifasi va "Coin berish" modali `/tenant-settings` so'ramaydi; coin limiti avvalgidek ishlaydi
- [ ] Sessiya detali: bitta `/roster` so'rovi, `/sessions/:id` alohida ketmaydi; yo'qlama saqlangandan keyin ma'lumot yangilanadi
- [ ] Dashboard va Plans kalendari: `/groups` ni kutmasdan yuklanadi; guruh select'ida backend tanlagan guruh ko'rinadi; guruh o'zgartirilganda ishlaydi; kalendar ikki marta so'ralmaydi
- [ ] Barcha dropdown'lar (guruh, o'qituvchi, xona, fan, kurs, rol, coin qoidasi) `/lookups` dan to'ladi; butun ilovada bitta `/lookups` so'rovi (5 daqiqa ichida)
- [ ] Guruh/xona/fan/kurs/coin qoidasi/o'qituvchi yaratilgandan keyin dropdown'larda darhol ko'rinadi (invalidatsiya)
- [ ] Teacher `teachers`/`roles` ni so'ramaydi (aks holda `403 LOOKUP_FORBIDDEN`)
- [ ] Student "Guruhlarim": bitta `/groups/me`; davomat yozuvi bo'lmagan guruhda "—" (0 emas)
- [ ] Student dashboard: `/rewards` ketmaydi; "Haftalik taklif" kartasi ko'rinadi (faol sovg'a bo'lsa)
- [ ] Admin o'quvchi detali: "Sovg'alar" tabi ochilmaguncha `/purchases` ketmaydi
- [ ] Guruh sahifasidan o'qituvchi havolasi `?teacherId=` bilan ochiladi, sessiyalar faqat shu o'qituvchiniki
- [ ] Yopiq modal/drawer'lar ochilmaguncha so'rov yubormaydi
- [ ] `npm run build` va `npm run lint` — 0 xato

---

## Xato kodlari (i18n)

| `code`                    | Status | Endpoint       | Tavsiya etilgan matn (uz)                                                                            |
| ------------------------- | ------ | -------------- | ---------------------------------------------------------------------------------------------------- |
| `LOOKUP_INCLUDE_REQUIRED` | 400    | `GET /lookups` | "So'rovda kerakli ro'yxatlar ko'rsatilmagan" (dasturchi xatosi — foydalanuvchiga odatda ko'rinmaydi) |
| `LOOKUP_FORBIDDEN`        | 403    | `GET /lookups` | "Bu ma'lumotni ko'rishga ruxsatingiz yo'q"                                                           |

Boshqa endpointlarda yangi xato kodi yo'q.

---

## Deploy eslatmasi

1. **Migratsiya yo'q** — DB o'zgarmagan, faqat kod.
2. **Tartib:** avval backend, keyin frontend. Eski frontend yangi backend bilan to'liq ishlaydi (hamma o'zgarishlar qo'shimcha).
3. **CORS:** `X-Calendar-Group-Id` header backend'da `exposedHeaders` ga qo'shilgan — nginx yoki proxy header'larni kesmasligiga ishonch hosil qiling.
4. Eski endpointlar (`/sessions/types`, `/tenant-settings`, `/groups/:id/stats`, `/tenants/:id`, `/dashboard/admin`) saqlanadi — Telegram bot va boshqa mijozlar ishlayveradi.

---

## O'zgarishlar jurnali

| Sana       | O'zgarish                                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-14 | `GET /auth/me`: `activeTenant`, `sessionTypes`, `badges`, `rewardLevels`; `tenant` ga `timezone`, `teacherCoinLimit`, `isActive` |
| 2026-12-14 | Yangi `GET /lookups?include=` (groups, teachers, rooms, subjects, courses, roles, coinRules)                                     |
| 2026-12-14 | `GET /sessions/:id/roster`: `session` — to'liq sessiya obyekti                                                                   |
| 2026-12-14 | `GET /groups/me` (student): `stats`, `nextSession`                                                                               |
| 2026-12-14 | `GET /students/me/dashboard`: `rewards.cheapest`                                                                                 |
| 2026-12-14 | `GET /groups/:id?include=stats`                                                                                                  |
| 2026-12-14 | `GET /schedule-templates/calendar`: `groupId` ixtiyoriy, `X-Calendar-Group-Id` header                                            |
