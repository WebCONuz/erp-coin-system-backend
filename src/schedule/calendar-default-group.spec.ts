import { PrismaService } from 'src/prisma/prisma.service';
import { ScheduleService } from './schedule.service';

// GET /schedule-templates/calendar — groupId berilmaganda standart guruh tanlash.
// Filtr va tartib GET /lookups → groups bilan bir xil bo'lishi shart.

type FindFirstArgs = {
  where: Record<string, unknown>;
  orderBy: unknown;
};

function setup(found: { id: string } | null) {
  const findFirst = jest
    .fn<Promise<{ id: string } | null>, [FindFirstArgs]>()
    .mockResolvedValue(found);
  const prisma = { group: { findFirst } } as unknown as PrismaService;
  return { service: new ScheduleService(prisma), findFirst };
}

describe('ScheduleService.findDefaultCalendarGroupId', () => {
  it("admin — tenantdagi birinchi faol guruh (nomi bo'yicha), kirish filtrisiz", async () => {
    const { service, findFirst } = setup({ id: 'g-1' });
    await expect(
      service.findDefaultCalendarGroupId('t-1', 'admin', 'u-1'),
    ).resolves.toBe('g-1');

    const [args] = findFirst.mock.calls[0];
    expect(args.where).toEqual({
      tenantId: 't-1',
      isDeleted: false,
      isActive: true,
    });
    expect(args.orderBy).toEqual({ name: 'asc' });
  });

  it('teacher — faqat kira oladigan guruhlar (teacherGroupAccessWhere)', async () => {
    const { service, findFirst } = setup({ id: 'g-2' });
    await service.findDefaultCalendarGroupId('t-1', 'teacher', 'teacher-1');

    const [args] = findFirst.mock.calls[0];
    expect(args.where).toHaveProperty('OR');
    expect(JSON.stringify(args.where.OR)).toContain('teacher-1');
  });

  it("guruh yo'q — null", async () => {
    const { service } = setup(null);
    await expect(
      service.findDefaultCalendarGroupId('t-1', 'admin', 'u-1'),
    ).resolves.toBeNull();
  });

  it("teacher ID'siz — DB'ga murojaatsiz null", async () => {
    const { service, findFirst } = setup({ id: 'g-1' });
    await expect(
      service.findDefaultCalendarGroupId('t-1', 'teacher', undefined),
    ).resolves.toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });
});
