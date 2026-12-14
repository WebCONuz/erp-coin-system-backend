import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { QueryGroupDto } from './dto/query-group.dto';
import { GroupDetailInclude } from './dto/query-group-detail.dto';
import { AddStudentDto } from './dto/add-student.dto';
import { AddStudentsBulkDto } from './dto/add-students-bulk.dto';
import { Prisma } from 'src/generated/prisma/client';
import { CoinDirection } from 'src/generated/prisma/enums';
import {
  canTeacherAccessGroup,
  teacherGroupAccessWhere,
} from 'src/common/utils/teacher-group-access';
import {
  assertActiveStudent,
  assertActiveStudents,
  assertTeachingUser,
} from 'src/common/utils/user-role-checks';
import {
  addDays,
  getTenantToday,
  localDateOf,
  nowInTimeZone,
  startOfMonth,
  zonedDayStart,
} from 'src/common/utils/tenant-time';
import { EFFECTIVE_COIN_TX_WHERE } from 'src/coin-transaction/constants/effective-transaction';
import {
  buildMyGroupStats,
  MY_GROUP_STATS_PERIOD_DAYS,
} from './utils/my-group-stats';

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, createdById: string, dto: CreateGroupDto) {
    // 1. Kurs mavjudligini va shu tenantga tegishliligini tekshiramiz
    const course = await this.prisma.course.findFirst({
      where: { id: dto.courseId, tenantId, isDeleted: false },
    });
    if (!course) throw new NotFoundException('Kurs topilmadi');

    // 2. O'qituvchi shu tenantdagi faol teacher/admin bo'lishi shart (student emas)
    await assertTeachingUser(this.prisma, tenantId, dto.teacherId);

    return this.prisma.group.create({
      data: {
        name: dto.name,
        maxStudents: dto.maxStudents,
        courseId: dto.courseId,
        teacherId: dto.teacherId,
        tenantId,
        createdById,
      },
      select: {
        id: true,
        name: true,
        maxStudents: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        course: { select: { id: true, title: true, description: true } },
        teacher: { select: { id: true, fullName: true, phone: true } },
        _count: { select: { students: { where: { isDeleted: false } } } },
      },
    });
  }

  async findAll(
    query: QueryGroupDto,
    tenantId: string,
    requesterRole?: string,
    requesterId?: string,
  ) {
    const {
      page = 1,
      limit = 10,
      search,
      courseId,
      teacherId,
      isActive,
    } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.GroupWhereInput = { tenantId, isDeleted: false };

    if (isActive !== undefined) where.isActive = isActive;
    else where.isActive = true;

    if (courseId) where.courseId = courseId;
    if (teacherId) where.teacherId = teacherId;
    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }

    // Student faqat o'zi a'zo bo'lgan guruhlarni ko'ra oladi
    if (requesterRole === 'student') {
      where.students = {
        some: { studentId: requesterId, isDeleted: false },
      };
    }

    // Teacher o'zi dars beradigan va unga sessiya/jadval biriktirilgan guruhlarni ko'radi
    if (requesterRole === 'teacher' && requesterId) {
      Object.assign(where, teacherGroupAccessWhere(requesterId));
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.group.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          maxStudents: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          course: { select: { id: true, title: true } },
          teacher: { select: { id: true, fullName: true, phone: true } },
          _count: { select: { students: { where: { isDeleted: false } } } }, // Faol o'quvchilar soni
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.group.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(
    id: string,
    tenantId: string,
    requesterRole?: string,
    requesterId?: string,
  ) {
    const group = await this.prisma.group.findFirst({
      where: { id, tenantId, isDeleted: false },
      select: {
        id: true,
        name: true,
        maxStudents: true,
        createdAt: true,
        updatedAt: true,
        course: { select: { id: true, title: true, description: true } },
        teacher: { select: { id: true, fullName: true, phone: true } },
        students: {
          where: { isDeleted: false },
          select: {
            id: true,
            joinedAt: true,
            addedById: true,
            student: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                wallet: { select: { balance: true } },
              },
            },
          },
        },
      },
    });

    if (!group) throw new NotFoundException('Guruh topilmadi');

    // Student faqat o'zi a'zo bo'lgan guruhni ko'ra oladi
    if (requesterRole === 'student') {
      const isMember = group.students.some((s) => s.student.id === requesterId);
      if (!isMember) {
        throw new ForbiddenException("Siz bu guruhni ko'ra olmaysiz");
      }
      // Guruhdoshlarning telefon raqami studentga ko'rsatilmaydi (o'ziniki qoladi)
      return {
        ...group,
        students: group.students.map((s) =>
          s.student.id === requesterId
            ? s
            : { ...s, student: { ...s.student, phone: null } },
        ),
      };
    }

    // Teacher o'zi dars beradigan, yoki shu guruhda unga sessiya/jadval
    // biriktirilgan guruhni ko'ra oladi
    if (
      requesterRole === 'teacher' &&
      group.teacher?.id !== requesterId &&
      !(
        requesterId &&
        (await canTeacherAccessGroup(this.prisma, id, requesterId, tenantId))
      )
    ) {
      throw new ForbiddenException("Siz bu guruhni ko'ra olmaysiz");
    }

    return group;
  }

  // ─── Guruh statistikasi (o'rtacha balans va haftalik faollik trendlari) ──
  async getStats(
    id: string,
    tenantId: string,
    requesterRole?: string,
    requesterId?: string,
  ) {
    // Mavjudligi va ko'rish ruxsati findOne'dagi bilan bir xil mantiqda tekshiriladi
    await this.findOne(id, tenantId, requesterRole, requesterId);
    return this.computeStats(id, tenantId);
  }

  /**
   * GET /groups/:id?include=stats — guruh tafsiloti va statistikasi bitta javobda
   * (ruxsat bir marta tekshiriladi). `stats` — GET /groups/:id/stats bilan bir xil.
   */
  async findOneWithInclude(
    id: string,
    tenantId: string,
    include: GroupDetailInclude[] | undefined,
    requesterRole?: string,
    requesterId?: string,
  ) {
    const group = await this.findOne(id, tenantId, requesterRole, requesterId);
    if (!include?.includes('stats')) return group;
    return { ...group, stats: await this.computeStats(id, tenantId) };
  }

  // Ruxsat tekshirilgandan keyin chaqiriladi
  private async computeStats(id: string, tenantId: string) {
    const memberships = await this.prisma.groupStudent.findMany({
      where: { groupId: id, isDeleted: false },
      select: { studentId: true },
    });
    const studentIds = memberships.map((m) => m.studentId);
    const studentCount = studentIds.length;

    if (studentCount === 0) {
      return {
        avgBalance: { current: 0, trend: [] },
        weeklyActivity: { totalTransactions: 0, trend: [] },
      };
    }

    // Kunlar tenant timezone'ida: tranzaksiya (createdAt — instant) mahalliy sanasi bo'yicha
    // guruhlanadi, oraliq boshi — mahalliy yarim tunning UTC instant'i
    const { tz, today } = await getTenantToday(this.prisma, tenantId);
    const thirtyDaysAgoStart = zonedDayStart(tz, addDays(today, -29)); // bugun bilan birga 30 kun
    const sevenDaysAgoStart = zonedDayStart(tz, addDays(today, -6)); // bugun bilan birga 7 kun

    const [walletAgg, transactions] = await this.prisma.$transaction([
      this.prisma.wallet.aggregate({
        where: { userId: { in: studentIds } },
        _sum: { balance: true },
      }),
      this.prisma.coinTransaction.findMany({
        where: {
          studentId: { in: studentIds },
          isDeleted: false,
          createdAt: { gte: thirtyDaysAgoStart },
        },
        select: {
          amount: true,
          direction: true,
          createdAt: true,
          reversalOfId: true,
          reversal: { select: { id: true } },
        },
      }),
    ]);

    const currentSum = walletAgg._sum.balance ?? 0;

    // Bekor qilingan juftlik (asl + teskari) faoliyat statistikasiga kirmaydi,
    // lekin balans tarixini tiklashda ikkalasi ham hisobga olinadi (balansga ta'sir qilgan)
    const isEffective = (t: (typeof transactions)[number]) =>
      !t.reversalOfId && !t.reversal;

    // Kunlik net o'zgarish (earn - deduct) va earn/deduct alohida yig'indisi
    const dailyNet = new Map<string, number>();
    const dailyEarn = new Map<string, number>();
    const dailyDeduct = new Map<string, number>();

    for (const t of transactions) {
      const dateStr = localDateOf(tz, t.createdAt);
      const delta = t.direction === CoinDirection.earn ? t.amount : -t.amount;
      dailyNet.set(dateStr, (dailyNet.get(dateStr) ?? 0) + delta);
      if (!isEffective(t)) continue;
      if (t.direction === CoinDirection.earn) {
        dailyEarn.set(dateStr, (dailyEarn.get(dateStr) ?? 0) + t.amount);
      } else {
        dailyDeduct.set(dateStr, (dailyDeduct.get(dateStr) ?? 0) + t.amount);
      }
    }

    // avgBalance.trend — Wallet.balance tarixi saqlanmaydi, lekin balans
    // faqat CoinTransaction orqali o'zgargani uchun (invariant), joriy yig'indidan
    // orqaga qarab har kunning net o'zgarishini ayirib borish orqali tiklanadi
    const avgBalanceTrend: { date: string; avgBalance: number }[] = [];
    let runningSum = currentSum;
    for (let i = 0; i < 30; i++) {
      const dateStr = addDays(today, -i);
      avgBalanceTrend.unshift({
        date: dateStr,
        avgBalance: Math.round((runningSum / studentCount) * 100) / 100,
      });
      runningSum -= dailyNet.get(dateStr) ?? 0;
    }

    // weeklyActivity.trend — oxirgi 7 kun, eskisidan yangisiga qarab
    const weeklyTrend: { date: string; earned: number; deducted: number }[] =
      [];
    for (let i = 6; i >= 0; i--) {
      const dateStr = addDays(today, -i);
      weeklyTrend.push({
        date: dateStr,
        earned: dailyEarn.get(dateStr) ?? 0,
        deducted: dailyDeduct.get(dateStr) ?? 0,
      });
    }

    const totalTransactions = transactions.filter(
      (t) => isEffective(t) && t.createdAt >= sevenDaysAgoStart,
    ).length;

    return {
      avgBalance: {
        current: Math.round((currentSum / studentCount) * 100) / 100,
        trend: avgBalanceTrend,
      },
      weeklyActivity: {
        totalTransactions,
        trend: weeklyTrend,
      },
    };
  }

  // ─── Talabaning o'z guruhlari (Shaxsiy profil uchun) ───────────
  async findMyGroups(userId: string, tenantId: string, role: string) {
    if (role === 'teacher') {
      return this.prisma.group.findMany({
        where: {
          tenantId,
          isDeleted: false,
          ...teacherGroupAccessWhere(userId),
        },
        select: {
          id: true,
          name: true,
          maxStudents: true,
          isActive: true,
          course: { select: { id: true, title: true } },
          teacher: { select: { id: true, fullName: true } },
          _count: { select: { students: { where: { isDeleted: false } } } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    const memberships = await this.prisma.groupStudent.findMany({
      where: {
        studentId: userId,
        isDeleted: false,
        group: { tenantId, isDeleted: false },
      },
      select: {
        id: true,
        joinedAt: true,
        isActive: true,
        group: {
          select: {
            id: true,
            name: true,
            isActive: true,
            course: { select: { id: true, title: true } },
            teacher: { select: { id: true, fullName: true, phone: true } },
            _count: {
              select: { students: { where: { isDeleted: false } } },
            },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    if (!memberships.length) return [];

    const { stats, nextSessions } = await this.myGroupsOverview(
      userId,
      tenantId,
      memberships.map((m) => m.group.id),
    );

    return memberships.map((m) => ({
      membershipId: m.id,
      joinedAt: m.joinedAt,
      membershipActive: m.isActive,
      ...m.group,
      // Kartadagi statistika — frontend endi my-history/me/attendance/dashboard'dan yig'maydi
      stats: stats.get(m.group.id),
      nextSession: nextSessions.get(m.group.id) ?? null,
    }));
  }

  /**
   * Student guruhlari bo'yicha: shu oydagi coin (tenant oyi), oxirgi 30 kun davomati va
   * uy vazifasi, eng yaqin (hali tugamagan) dars. So'rovlar soni guruhlar soniga bog'liq
   * emas, faqat nextSession — har guruhga bitta yengil findFirst (bitta tranzaksiyada).
   */
  private async myGroupsOverview(
    studentId: string,
    tenantId: string,
    groupIds: string[],
  ) {
    const { tz, today } = await getTenantToday(this.prisma, tenantId);
    const nowTime = nowInTimeZone(tz).time;
    const monthStartAt = zonedDayStart(tz, startOfMonth(today));
    // sessionDate — @db.Date (UTC yarim tun sifatida kodlangan kalendar sana)
    const todayDate = new Date(today);
    const periodStart = new Date(addDays(today, -MY_GROUP_STATS_PERIOD_DAYS));

    const [coinRows, attendanceRows, nextSessionList] = await Promise.all([
      this.prisma.coinTransaction.groupBy({
        by: ['groupId', 'direction'],
        where: {
          tenantId,
          studentId,
          groupId: { in: groupIds },
          createdAt: { gte: monthStartAt },
          ...EFFECTIVE_COIN_TX_WHERE,
        },
        _sum: { amount: true },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          tenantId,
          studentId,
          isDeleted: false,
          session: {
            groupId: { in: groupIds },
            isDeleted: false,
            sessionDate: { gte: periodStart },
          },
        },
        select: {
          status: true,
          homeworkDone: true,
          session: { select: { groupId: true } },
        },
      }),
      this.prisma.$transaction(
        groupIds.map((groupId) =>
          this.prisma.session.findFirst({
            where: {
              tenantId,
              groupId,
              isDeleted: false,
              // Kelajakdagi kun, yoki bugun — hali tugamagan (vaqti yo'q bo'lsa ham)
              OR: [
                { sessionDate: { gt: todayDate } },
                {
                  sessionDate: todayDate,
                  OR: [{ endTime: { gt: nowTime } }, { endTime: null }],
                },
              ],
            },
            orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
            select: {
              id: true,
              groupId: true,
              sessionDate: true,
              startTime: true,
              endTime: true,
              sessionType: true,
              topic: true,
              room: { select: { id: true, name: true } },
              subject: { select: { id: true, name: true } },
              teacher: { select: { id: true, fullName: true } },
            },
          }),
        ),
      ),
    ]);

    const nextSessions = new Map(
      nextSessionList
        .filter((s): s is NonNullable<typeof s> => s !== null)
        .map(({ groupId, ...session }) => [groupId, session]),
    );

    return {
      stats: buildMyGroupStats(groupIds, coinRows, attendanceRows),
      nextSessions,
    };
  }

  async update(id: string, dto: UpdateGroupDto, tenantId: string) {
    await this.findOne(id, tenantId);

    if (dto.courseId) {
      const course = await this.prisma.course.findFirst({
        where: { id: dto.courseId, tenantId, isDeleted: false },
      });
      if (!course) throw new NotFoundException('Kurs topilmadi');
    }

    if (dto.teacherId) {
      await assertTeachingUser(this.prisma, tenantId, dto.teacherId);
    }

    return this.prisma.group.update({
      where: { id },
      data: dto,
      select: {
        id: true,
        updatedAt: true,
      },
    });
  }

  async remove(id: string, tenantId: string) {
    await this.findOne(id, tenantId);

    // Guruh o'chirilishidan oldin unga biriktirilgan dars jadvali shablonlari bormi?
    const schedules = await this.prisma.scheduleTemplate.count({
      where: { groupId: id, isDeleted: false },
    });
    if (schedules > 0) {
      throw new BadRequestException(
        'Guruhda faol dars jadvallari mavjud, avval ularni o‘chiring.',
      );
    }

    const deleted = await this.prisma.group.update({
      where: { id },
      data: { isDeleted: true, isActive: false, deletedAt: new Date() },
    });

    return { message: 'Guruh muvaffaqiyatli o‘chirildi', id: deleted.id };
  }

  // ─────────────────────────────────────────
  // GROUP STUDENTS LOGIC (Guruh o'quvchilari)
  // ─────────────────────────────────────────

  async addStudent(
    groupId: string,
    tenantId: string,
    addedById: string,
    dto: AddStudentDto,
  ) {
    const group = await this.findOne(groupId, tenantId);

    // 1. Shu tenantdagi faol student bo'lishi shart (xodim yoki boshqa tenant useri emas)
    await assertActiveStudent(this.prisma, tenantId, dto.studentId);

    // Sig'im tekshiruvi va yozish guruh qatori qulfi ostida — parallel qo'shishlar
    // maxStudents dan oshib ketmaydi
    return this.prisma.$transaction(async (tx) => {
      await this.lockGroup(tx, groupId);

      // 2. O'quvchi allaqachon shu guruhda bormi (o'chirilmagan holatda)?
      const membership = await tx.groupStudent.findUnique({
        where: {
          groupId_studentId: { groupId, studentId: dto.studentId },
        },
        select: { id: true, isDeleted: true },
      });
      if (membership && !membership.isDeleted)
        throw new BadRequestException('O‘quvchi allaqachon ushbu guruhga a’zo');

      // 3. Guruhda bo'sh joy bormi?
      const currentStudentsCount = await tx.groupStudent.count({
        where: { groupId, isDeleted: false },
      });
      if (currentStudentsCount >= group.maxStudents) {
        throw new BadRequestException(
          'Guruhda bo‘sh joy qolmagan (Maksimal sig‘imga yetdi)',
        );
      }

      // 4. Oldin chiqarilgan a'zolik bo'lsa — tiklanadi (Restore), bo'lmasa yangi ochiladi
      if (membership) {
        return tx.groupStudent.update({
          where: { id: membership.id },
          data: {
            isDeleted: false,
            isActive: true,
            joinedAt: new Date(),
            addedById,
            archivedAt: null,
            leftAt: null,
          },
          select: { id: true },
        });
      }

      return tx.groupStudent.create({
        data: { groupId, studentId: dto.studentId, addedById },
        select: { id: true },
      });
    });
  }

  // Guruh qatorini tx oxirigacha qulflaydi (a'zolar sonini tekshirib, keyin qo'shish uchun)
  private async lockGroup(tx: Prisma.TransactionClient, groupId: string) {
    await tx.$queryRaw`SELECT id FROM groups WHERE id = ${groupId}::uuid FOR UPDATE`;
  }

  async removeStudent(groupId: string, studentId: string, tenantId: string) {
    await this.findOne(groupId, tenantId);

    const membership = await this.prisma.groupStudent.findFirst({
      where: { groupId, studentId, isDeleted: false },
    });

    if (!membership)
      throw new NotFoundException('O‘quvchi ushbu guruh a’zosi emas');

    await this.prisma.groupStudent.update({
      where: { id: membership.id },
      // leftAt — shu vaqtgacha bo'lgan darslarda o'quvchi yo'qlama ro'yxatida qoladi
      data: {
        isDeleted: true,
        isActive: false,
        archivedAt: new Date(),
        leftAt: new Date(),
      },
    });

    return { message: 'O‘quvchi guruhdan muvaffaqiyatli chiqarildi' };
  }

  async addStudentsBulk(
    groupId: string,
    tenantId: string,
    addedById: string,
    dto: AddStudentsBulkDto,
  ) {
    const { studentIds } = dto;

    // 1. Guruhni topamiz va sig'imini tekshiramiz
    const group = await this.findOne(groupId, tenantId);

    // 1a. Barcha ID'lar shu tenantdagi faol student bo'lishi shart — aks holda boshqa
    // tenant o'quvchisini (yoki xodimni) guruhga qo'shib, uning ma'lumotini ko'rish va
    // yo'qlama orqali unga coin yozish mumkin bo'lardi
    await assertActiveStudents(this.prisma, tenantId, studentIds);

    // 2–7. Sig'im tekshiruvi va yozish guruh qatori qulfi ostida bitta tx'da —
    // parallel qo'shishlar maxStudents dan oshib ketmaydi
    return this.prisma.$transaction(async (tx) => {
      await this.lockGroup(tx, groupId);
      return this.addStudentsLocked(tx, group, groupId, addedById, studentIds);
    });
  }

  private async addStudentsLocked(
    tx: Prisma.TransactionClient,
    group: { maxStudents: number },
    groupId: string,
    addedById: string,
    studentIds: string[],
  ) {
    // 2. Guruhda hozir nechta faol o'quvchi borligini aniqlaymiz
    const currentStudentsCount = await tx.groupStudent.count({
      where: { groupId, isDeleted: false },
    });

    // 3. Bazada yuborilgan IDlar bo'yicha eski a'zolik tarixi bor-yo'qligini tekshiramiz
    const existingRecords = await tx.groupStudent.findMany({
      where: {
        groupId,
        studentId: { in: studentIds },
      },
      select: { studentId: true, isDeleted: true },
    });

    // 4. Talabalarni statuslariga qarab 3 ta guruhga ajratamiz:
    const alreadyActiveIds: string[] = []; // Hozir ham faol bo'lganlar
    const softDeletedIds: string[] = []; // Oldin o'chirib yuborilganlar (Tiklanishi kerak)

    existingRecords.forEach((rec) => {
      if (rec.isDeleted === false) {
        alreadyActiveIds.push(rec.studentId);
      } else {
        softDeletedIds.push(rec.studentId);
      }
    });

    // Mutloq yangi bo'lgan (bazada umuman yozuvi yo'q) o'quvchilar ID-lari
    const knownIds = new Set(existingRecords.map((r) => r.studentId));
    const brandNewIds = studentIds.filter((id) => !knownIds.has(id));

    // 5. Guruhga haqiqatda qo'shilayotgan jami yangi o'quvchilar soni
    const totalToInsertOrRestore = softDeletedIds.length + brandNewIds.length;

    if (totalToInsertOrRestore === 0) {
      throw new BadRequestException(
        "Barcha yuborilgan o‘quvchilar allaqachon ushbu guruhga qo'shilgan.",
      );
    }

    // 6. Guruh sig'imi tekshiruvi (Maksimal joydan oshib ketmasligi shart)
    if (currentStudentsCount + totalToInsertOrRestore > group.maxStudents) {
      const availableSeats = group.maxStudents - currentStudentsCount;
      throw new BadRequestException(
        `Guruhda joy yetarli emas. Maksimal sig‘im: ${group.maxStudents}, faol o‘quvchilar: ${currentStudentsCount}, bo‘sh joy: ${availableSeats} ta. Siz esa ${totalToInsertOrRestore} ta o‘quvchi qo‘shmoqchisiz.`,
      );
    }

    // 7. Yozish (shu tx ichida — hammasi yoki hech biri)
    // A. Oldin o'chirilganlarni TIKLAYMIZ (Soft-delete bekor qilinadi)
    if (softDeletedIds.length > 0) {
      await tx.groupStudent.updateMany({
        where: {
          groupId,
          studentId: { in: softDeletedIds },
        },
        data: {
          isDeleted: false,
          isActive: true,
          joinedAt: new Date(), // Qo'shilgan vaqtini yangilaymiz
          addedById,
          archivedAt: null, // Eski o'chirilgan vaqtini tozalaymiz
          leftAt: null,
        },
      });
    }

    // B. Umuman yangi bo'lgan o'quvchilarni YARATAMIZ (Bulk Insert)
    if (brandNewIds.length > 0) {
      await tx.groupStudent.createMany({
        data: brandNewIds.map((studentId) => ({
          groupId,
          studentId,
          addedById,
        })),
      });
    }

    // 8. Administratorga to'liq va shaffof hisobot qaytaramiz
    return {
      message: `${studentIds.length}ta o'quvchi guruhga biriktirildi`,
      summary: {
        totalRequested: studentIds.length,
        brandNewAdded: brandNewIds.length, // Mutloq yangi qo'shilganlar
        restoredFromDeleted: softDeletedIds.length, // O'chirilgan joyidan qayta tiklanganlar
        skippedAlreadyActive: alreadyActiveIds.length, // Allaqachon borligi uchun tashlab ketilganlar
      },
    };
  }
}
