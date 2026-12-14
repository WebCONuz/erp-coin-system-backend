import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { LookupsService } from './lookups.service';
import { LOOKUP_KEYS } from './constants/lookup-keys';

const TENANT = 'tenant-1';
const USER = 'user-1';

// Har bir model findMany'si o'z argumentini va model nomini qaytaradi —
// shu orqali qaysi so'rov qanday filtr bilan tuzilgani tekshiriladi. DB'siz.
function makePrisma() {
  const model = (name: string) => ({
    findMany: jest.fn((args: unknown) => ({ model: name, args })),
  });
  const prisma = {
    group: model('group'),
    user: model('user'),
    room: model('room'),
    subject: model('subject'),
    course: model('course'),
    role: model('role'),
    coinRule: model('coinRule'),
    $transaction: jest.fn((queries: unknown[]) => Promise.resolve(queries)),
  };
  return prisma;
}

type QueryResult = { model: string; args: { where: Record<string, unknown> } };

describe('LookupsService.getLookups', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: LookupsService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new LookupsService(prisma as unknown as PrismaService);
  });

  it("include bo'sh — 400 LOOKUP_INCLUDE_REQUIRED", async () => {
    for (const keys of [undefined, []]) {
      const err = await service
        .getLookups(keys, TENANT, 'admin', USER)
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toMatchObject({
        code: 'LOOKUP_INCLUDE_REQUIRED',
      });
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("teacher teachers/roles so'rasa — 403 LOOKUP_FORBIDDEN, DB'ga murojaat yo'q", async () => {
    const err = await service
      .getLookups(['groups', 'teachers', 'roles'], TENANT, 'teacher', USER)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect((err as ForbiddenException).getResponse()).toMatchObject({
      code: 'LOOKUP_FORBIDDEN',
      forbidden: ['teachers', 'roles'],
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("faqat so'ralgan kalitlar, so'ralgan tartibda, bitta $transaction da", async () => {
    const res = await service.getLookups(
      ['rooms', 'groups'],
      TENANT,
      'admin',
      USER,
    );
    expect(Object.keys(res.data)).toEqual(['rooms', 'groups']);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.subject.findMany).not.toHaveBeenCalled();
  });

  it("admin — barcha to'plamlar tenant bo'yicha va o'chirilmaganlar", async () => {
    const res = await service.getLookups(
      [...LOOKUP_KEYS],
      TENANT,
      'admin',
      USER,
    );
    for (const key of LOOKUP_KEYS) {
      const q = (res.data as Record<string, QueryResult>)[key];
      expect(q.args.where).toMatchObject({
        tenantId: TENANT,
        isDeleted: false,
      });
    }
  });

  it("admin uchun guruhlar — kirish filtri yo'q", async () => {
    const res = await service.getLookups(['groups'], TENANT, 'admin', USER);
    const q = (res.data as Record<string, QueryResult>).groups;
    expect(q.args.where).not.toHaveProperty('OR');
    expect(q.args.where).toMatchObject({ isActive: true });
  });

  it('teacher uchun guruhlar — teacherGroupAccessWhere (OR) qo‘shiladi', async () => {
    const res = await service.getLookups(['groups'], TENANT, 'teacher', USER);
    const q = (res.data as Record<string, QueryResult>).groups;
    expect(q.args.where).toHaveProperty('OR');
    expect(JSON.stringify(q.args.where.OR)).toContain(USER);
  });

  it("teachers — arxivdagilar ham (isActive filtri yo'q), faqat teacher roli", async () => {
    const res = await service.getLookups(['teachers'], TENANT, 'admin', USER);
    const q = (res.data as Record<string, QueryResult>).teachers;
    expect(q.args.where).not.toHaveProperty('isActive');
    expect(q.args.where).toMatchObject({ role: { name: 'teacher' } });
  });
});
