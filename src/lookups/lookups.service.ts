import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { teacherGroupAccessWhere } from 'src/common/utils/teacher-group-access';
import { LOOKUP_ERROR_CODES, LookupKey } from './constants/lookup-keys';
import { findForbiddenLookups } from './utils/lookup-access';

interface LookupContext {
  tenantId: string;
  role: string;
  userId: string;
}

@Injectable()
export class LookupsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Dropdown/filtrlar uchun yengil ro'yxatlar — faqat so'ralgan to'plamlar.
   * Hammasi bitta DB ulanishida (`$transaction`) — pool'ni band qilmaydi.
   * Har bir to'plam: tenant bo'yicha, o'chirilmagan, faqat kerakli maydonlar, sahifalashsiz.
   */
  async getLookups(
    keys: LookupKey[] | undefined,
    tenantId: string,
    role: string,
    userId: string,
  ) {
    if (!keys?.length) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'include parametri majburiy (masalan: ?include=groups,rooms)',
        code: LOOKUP_ERROR_CODES.LOOKUP_INCLUDE_REQUIRED,
      });
    }

    const forbidden = findForbiddenLookups(role, keys);
    if (forbidden.length) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        message: `Sizga ruxsat yo'q: ${forbidden.join(', ')}`,
        code: LOOKUP_ERROR_CODES.LOOKUP_FORBIDDEN,
        forbidden,
      });
    }

    const ctx: LookupContext = { tenantId, role, userId };
    const results = await this.prisma.$transaction(
      keys.map((key) => this.query(key, ctx)),
    );

    return {
      status: 'success',
      data: Object.fromEntries(keys.map((key, i) => [key, results[i]])),
    };
  }

  private query(
    key: LookupKey,
    { tenantId, role, userId }: LookupContext,
  ): Prisma.PrismaPromise<unknown> {
    const base = { tenantId, isDeleted: false };

    switch (key) {
      case 'groups':
        // Teacher — faqat kira oladigan guruhlari (asosiy o'qituvchi / sessiya / jadval orqali)
        return this.prisma.group.findMany({
          where: {
            ...base,
            isActive: true,
            ...(role === 'teacher' ? teacherGroupAccessWhere(userId) : {}),
          },
          select: { id: true, name: true, courseId: true, teacherId: true },
          orderBy: { name: 'asc' },
        });
      case 'teachers':
        // Arxivdagilar ham (isActive: false) — sessiya filtrlarida eski darslar uchun kerak;
        // forma'larda frontend `isActive: true` larini oladi
        return this.prisma.user.findMany({
          where: { ...base, role: { name: 'teacher' } },
          select: { id: true, fullName: true, isActive: true },
          orderBy: { fullName: 'asc' },
        });
      case 'rooms':
        return this.prisma.room.findMany({
          where: { ...base, isActive: true },
          select: { id: true, name: true, capacity: true },
          orderBy: { name: 'asc' },
        });
      case 'subjects':
        return this.prisma.subject.findMany({
          where: { ...base, isActive: true },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        });
      case 'courses':
        return this.prisma.course.findMany({
          where: { ...base, isActive: true },
          select: { id: true, title: true },
          orderBy: { title: 'asc' },
        });
      case 'roles':
        return this.prisma.role.findMany({
          where: { ...base, isActive: true },
          select: { id: true, name: true, displayName: true, level: true },
          orderBy: { level: 'desc' },
        });
      case 'coinRules':
        return this.prisma.coinRule.findMany({
          where: { ...base, isActive: true },
          select: {
            id: true,
            name: true,
            coinAmount: true,
            direction: true,
            triggerType: true,
            sourceType: true,
            groupId: true,
            isBuiltIn: true,
          },
          orderBy: { name: 'asc' },
        });
    }
  }
}
