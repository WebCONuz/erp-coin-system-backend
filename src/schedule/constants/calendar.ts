// GET /schedule-templates/calendar — `groupId` berilmasa backend tanlagan guruh shu header'da
// qaytadi. Javob tanasi (`{ "YYYY-MM-DD": [...] }`) o'zgarmasligi uchun header ishlatiladi.
// main.ts dagi CORS `exposedHeaders` ga qo'shilgan — frontend o'qiy oladi.
export const CALENDAR_GROUP_ID_HEADER = 'X-Calendar-Group-Id';
