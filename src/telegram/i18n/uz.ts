import { escapeHtml as e } from 'src/common/utils/html-escape';
import {
  AttendanceStatus,
  NotificationType,
  PurchaseStatus,
  SessionType,
} from 'src/generated/prisma/enums';

/**
 * Botning barcha matnlari (o'zbekcha). Boshqa til qo'shish: shu shakldagi obyekt
 * (`Messages` tipiga mos) va `i18n/index.ts` da tanlash. Xabarlar HTML (`parse_mode: HTML`):
 * foydalanuvchi/DB'dan kelgan qiymatlar shu yerda `e()` bilan xavfsizlantiriladi.
 */

const MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentyabr',
  'oktyabr',
  'noyabr',
  'dekabr',
];

export interface LinkedItem {
  name: string;
  tenantName: string;
}

const list = (items: LinkedItem[]) =>
  items.map((i) => `• ${e(i.name)} — ${e(i.tenantName)}`).join('\n');

export const uz = {
  // 'YYYY-MM-DD' → '3-dekabr'
  formatDate(date: string): string {
    const month = Number(date.slice(5, 7));
    const day = Number(date.slice(8, 10));
    return `${day}-${MONTHS[month - 1]}`;
  },

  notificationTypes: {
    [NotificationType.attendance_absent]: 'Darsga kelmadi',
    [NotificationType.attendance_late]: 'Darsga kechikdi',
    [NotificationType.attendance_present]: 'Darsga keldi',
    [NotificationType.homework_missed]: 'Uy vazifasi bajarilmadi',
    [NotificationType.exam_result]: 'Imtihon va musobaqa natijasi',
    [NotificationType.purchase_status]: "Sovg'a xaridlari",
    [NotificationType.purchase_new]: "Yangi sovg'a xaridi",
  } satisfies Record<NotificationType, string>,

  commands: [
    { command: 'start', description: 'Boshlash' },
    { command: 'farzandlarim', description: 'Ulangan farzandlar' },
    { command: 'sozlamalar', description: 'Xabar sozlamalari' },
    { command: 'uzish', description: 'Ulanishni uzish' },
    { command: 'yordam', description: 'Yordam' },
  ],

  start: {
    welcome:
      "Assalomu alaykum! 👋\n\nBu bot orqali farzandingizning davomati, uy vazifasi va natijalari haqida xabar olasiz.\n\nUlanish uchun:\n• o'quv markazi bergan havola yoki QR kodni oching, yoki\n• pastdagi tugma orqali telefon raqamingizni ulashing (raqam markazdagi ota-ona raqamiga mos bo'lishi kerak).",
    welcomeBack: (items: LinkedItem[]) =>
      `Assalomu alaykum! 👋\n\nUlangan:\n${list(items)}\n\n/sozlamalar — xabar turlari\n/uzish — ulanishni uzish

Farzand ro'yxatda yo'q bo'lsa, pastdagi tugma orqali raqamingizni qayta ulashing — shu raqamga yozilgan barcha farzandlar qo'shiladi.`,
    shareContactButton: '📱 Raqamni ulashish',
  },

  link: {
    parentLinked: (studentName: string, tenantName: string) =>
      `✅ Siz <b>${e(studentName)}</b> (${e(tenantName)}) ga ulandingiz.\n\nDavomat va natijalar haqida xabarlar shu yerga keladi. /sozlamalar — xabar turlarini tanlash.`,
    adminLinked: (fullName: string, tenantName: string) =>
      `✅ <b>${e(fullName)}</b>, siz ${e(tenantName)} admini sifatida ulandingiz.\n\nYangi sovg'a xaridlari shu yerga keladi va ularni shu yerdan tasdiqlashingiz mumkin.`,
    invalidToken:
      "❌ Havola yaroqsiz yoki muddati o'tgan. O'quv markazidan yangi havola so'rang.",
    inactive: '❌ Bu havola endi amal qilmaydi (foydalanuvchi faol emas).',
    limit: (max: number) =>
      `❌ Bu o'quvchiga ${max} ta ota-ona allaqachon ulangan. O'quv markaziga murojaat qiling.`,
    phoneNotOwn: "❌ Iltimos, o'zingizning raqamingizni tugma orqali ulashing.",
    phoneInvalid:
      "❌ Faqat O'zbekiston raqami (+998...) bilan ulanish mumkin. Boshqa holatda o'quv markazidan havola so'rang.",
    phoneNotFound:
      "Bu raqamga bog'langan o'quvchi topilmadi. O'quv markazida ota-ona raqami to'g'ri yozilganini tekshiring yoki havola so'rang.",
    phoneLinked: (items: LinkedItem[]) =>
      `✅ Ulandingiz:\n${list(items)}\n\n/sozlamalar — xabar turlarini tanlash.`,
    adminRequested: (items: LinkedItem[]) =>
      `🛠 Siz admin sifatida topildingiz:
${list(items)}

Ulanishni tasdiqlash uchun 15 daqiqa ichida admin panelga kiring: <b>Sozlamalar → Telegram → Tasdiqlash</b>.`,
    adminConfirmed: (fullName: string, tenantName: string) =>
      `✅ <b>${e(fullName)}</b>, siz ${e(tenantName)} admini sifatida ulandingiz.

Yangi sovg'a xaridlari shu yerga keladi va ularni shu yerdan tasdiqlashingiz mumkin.`,
    // Admin o'quvchiga shu ota-onaning (avval tasdiqlangan) raqamini yozdi
    childAutoLinked: (item: LinkedItem) =>
      `✅ Yangi farzand ulandi:
${list([item])}

/sozlamalar — xabar turlarini tanlash.`,
    phoneLimited: (items: LinkedItem[], max: number) =>
      `⚠️ Quyidagilarga ulanib bo'lmadi (${max} ta ota-ona allaqachon ulangan):\n${list(items)}`,
  },

  children: {
    none: "Sizga hali hech qaysi o'quvchi ulanmagan. /start — ulanish yo'llari.",
    list: (items: LinkedItem[]) => `👨‍👩‍👧 Ulangan farzandlar:\n${list(items)}`,
  },

  settings: {
    noParentLinks:
      "Sozlamalar ota-onalar uchun. Sizga hali o'quvchi ulanmagan — /start.",
    chooseChild: "Qaysi farzand bo'yicha sozlaysiz?",
    title: (studentName: string, tenantName: string) =>
      `⚙️ <b>${e(studentName)}</b> (${e(tenantName)})\n\nQaysi xabarlar kelsin? Tugmani bosib yoqing yoki o'chiring:\n ✅ - yoniq,\n ❌ - o'chirilgan.`,
    allDisabledByTenant:
      "O'quv markazi hozircha ota-onalarga xabar yuborishni o'chirib qo'ygan.",
    notFound: 'Ulanish topilmadi.',
    saved: 'Saqlandi',
  },

  unlink: {
    none: "Sizda ulanish yo'q.",
    choose: 'Qaysi ulanishni uzasiz?',
    adminItem: (tenantName: string) => `🛠 Admin — ${tenantName}`,
    parentItem: (studentName: string, tenantName: string) =>
      `👤 ${studentName} — ${tenantName}`,
    // Oddiy matn (parse_mode yo'q)
    confirm: (label: string) =>
      `${label}\n\nUlanishni uzasizmi? Bu bo'yicha xabarlar kelmaydi.`,
    yes: 'Ha, uzish',
    no: "Yo'q",
    done: '✅ Ulanish uzildi.',
    cancelled: 'Bekor qilindi.',
  },

  help: "Buyruqlar:\n/farzandlarim — ulangan farzandlar\n/sozlamalar — qaysi xabarlar kelsin\n/uzish — ulanishni uzish\n\nYangi farzandni ulash uchun o'quv markazi bergan havolani oching yoki /start orqali raqamingizni ulashing.",
  unknown: "Buyruqlar ro'yxati — /yordam",

  check: {
    correction: '✏️ <b>Tuzatish</b>',
    status: {
      [AttendanceStatus.present]: '✅ Darsga keldi',
      [AttendanceStatus.late]: '⏰ Darsga kechikdi',
      [AttendanceStatus.excused]: '🟡 Sababli kelmadi',
      [AttendanceStatus.absent]: '❌ Darsga kelmadi',
    } satisfies Record<AttendanceStatus, string>,
    homeworkDone: '📝 Uy vazifasi: bajarilgan',
    homeworkMissed: '📝 Uy vazifasi: bajarilmagan',
    resultTitle: {
      [SessionType.exam]: 'Imtihon',
      [SessionType.competition]: 'Musobaqa',
      [SessionType.lesson]: 'Natija',
      [SessionType.extra]: 'Natija',
    } satisfies Record<SessionType, string>,
    participated: '✅ Qatnashdi',
    notParticipated: '❌ Qatnashmadi',
    score: (score: number, maxScore: number | null) =>
      maxScore !== null
        ? `📊 Ball: <b>${score}</b> / ${maxScore}`
        : `📊 Ball: <b>${score}</b>`,
  },

  purchase: {
    title: "🛍 <b>Yangi sovg'a xaridi</b>",
    student: (name: string) => `👤 O'quvchi: ${e(name)}`,
    reward: (title: string, coins: number) =>
      `🎁 Sovg'a: ${e(title)} (${coins} coin)`,
    status: {
      [PurchaseStatus.pending]: '⏳ Holat: tasdiq kutilmoqda',
      [PurchaseStatus.approved]: '✅ Holat: tasdiqlandi',
      [PurchaseStatus.delivered]: '📦 Holat: topshirildi',
      [PurchaseStatus.cancelled]: '❌ Holat: bekor qilindi (coin qaytarildi)',
    } satisfies Record<PurchaseStatus, string>,
    by: (name: string) => `👤 ${e(name)}`,
    approveButton: '✅ Tasdiqlash',
    deliverButton: '📦 Topshirildi',
    cancelButton: '❌ Bekor qilish',
    confirmCancelButton: '❌ Ha, bekor qilish',
    backButton: '↩️ Orqaga',
    confirmCancel: "Xarid bekor qilinsinmi? O'quvchiga coin qaytariladi.",
    done: 'Bajarildi',
    noAccess: "Bu amal uchun ruxsatingiz yo'q.",
    notFound: 'Xarid topilmadi.',
  },

  // Ota-onaga: farzandining sovg'a xaridi holati
  purchaseStatus: {
    title: "🛍 <b>Sovg'a xaridi</b>",
    reward: (title: string, coins: number) => `🎁 ${e(title)} (${coins} coin)`,
    status: {
      [PurchaseStatus.pending]: "⏳ Sotib oldi, markaz tasdig'i kutilmoqda",
      [PurchaseStatus.approved]: "✅ Tasdiqlandi — sovg'a tayyorlanmoqda",
      [PurchaseStatus.delivered]: "📦 Sovg'a topshirildi",
      [PurchaseStatus.cancelled]: '❌ Bekor qilindi, coin qaytarildi',
    } satisfies Record<PurchaseStatus, string>,
  },

  errors: {
    generic: "Xatolik yuz berdi. Birozdan keyin qayta urinib ko'ring.",
  },
};

export type Messages = typeof uz;
