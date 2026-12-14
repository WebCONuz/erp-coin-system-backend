import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  ParseIntPipe,
  UseGuards,
  HttpCode,
  Res,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { Response } from 'express';
import { ScheduleService } from './schedule.service';
import { CALENDAR_GROUP_ID_HEADER } from './constants/calendar';
import { CreateScheduleTemplateDto } from './dto/create-schedule-template.dto';
import { UpdateScheduleTemplateDto } from './dto/update-schedule-template.dto';
import {
  CreateScheduleExceptionDto,
  UpdateScheduleExceptionDto,
} from './dto/create-schedule-exception.dto';
import { GenerateSessionsDto } from './dto/generate-sessions.dto';
import { QueryScheduleDto } from './dto/query-schedule.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { TenantContext } from 'src/auth/decorators/tenant-context.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';

@ApiTags('Dars Jadvali (Schedule)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('schedule-templates')
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  // ─── ScheduleTemplate CRUD ─────────────────────────────────────

  @Post()
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: "Yangi haftalik dars vaqtini jadvalga qo'shish" })
  createTemplate(
    @Body() dto: CreateScheduleTemplateDto,
    @TenantContext() tenantId: string,
    @CurrentUser('id') createdById: string,
  ) {
    return this.scheduleService.createTemplate(dto, tenantId, createdById);
  }

  @Get()
  @Roles('admin', 'super_admin', 'teacher')
  @ApiOperation({
    summary: "Dars jadvallari ro'yxati (filter: groupId, weekday, roomId)",
  })
  findAllTemplates(
    @TenantContext() tenantId: string,
    @Query() query: QueryScheduleDto,
    @CurrentUser('role') role: string,
    @CurrentUser('id') requesterId: string,
  ) {
    return this.scheduleService.findAllTemplates(
      query,
      tenantId,
      role,
      requesterId,
    );
  }

  @Get('calendar')
  @Roles('admin', 'super_admin', 'teacher')
  @ApiOperation({
    summary: "Oylik kalandar ko'rinishi — bir guruhning oylik dars jadvali",
  })
  @ApiQuery({
    name: 'groupId',
    required: false,
    description:
      "Berilmasa — ruxsat etilgan birinchi faol guruh (nomi bo'yicha, GET /lookups dagi tartib). Tanlangan guruh X-Calendar-Group-Id header'ida qaytadi",
  })
  @ApiQuery({ name: 'year', required: true, example: 2026 })
  @ApiQuery({ name: 'month', required: true, example: 9 })
  async getCalendar(
    @TenantContext() tenantId: string,
    @Query('groupId', new ParseUUIDPipe({ optional: true }))
    groupId: string | undefined,
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
    @CurrentUser('role') role: string,
    @CurrentUser('id') requesterId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    // groupId yo'q bo'lsa — standart guruh (frontend /groups ni kutmasdan kalendarni so'raydi)
    const resolvedGroupId =
      groupId ??
      (await this.scheduleService.findDefaultCalendarGroupId(
        tenantId,
        role,
        requesterId,
      ));
    if (!resolvedGroupId) return {};

    res.setHeader(CALENDAR_GROUP_ID_HEADER, resolvedGroupId);
    return this.scheduleService.getCalendar(
      resolvedGroupId,
      year,
      month,
      tenantId,
      role,
      requesterId,
    );
  }

  @Get('calendar/me')
  @ApiOperation({
    summary:
      "Tizimga kirgan talabaning o'z oylik kalendari — barcha faol guruhlari birlashtirilgan holda",
  })
  @ApiQuery({ name: 'year', required: true, example: 2026 })
  @ApiQuery({ name: 'month', required: true, example: 9 })
  getMyCalendar(
    @TenantContext() tenantId: string,
    @CurrentUser('id') studentId: string,
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
  ) {
    return this.scheduleService.getMyCalendar(studentId, year, month, tenantId);
  }

  @Post('generate-sessions')
  @Roles('admin', 'super_admin')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Jadval shablonlaridan muayyan oy/davr uchun Session yozuvlarini avtomatik yaratish',
  })
  generateSessions(
    @Body() dto: GenerateSessionsDto,
    @TenantContext() tenantId: string,
    @CurrentUser('id') createdById: string,
  ) {
    return this.scheduleService.generateSessions(dto, tenantId, createdById);
  }

  @Get(':id')
  @Roles('admin', 'super_admin', 'teacher')
  @ApiOperation({
    summary: 'Bitta dars jadvali (barcha istisno kunlari bilan)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  findOneTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @CurrentUser('role') role: string,
    @CurrentUser('id') requesterId: string,
  ) {
    return this.scheduleService.findOneTemplate(
      id,
      tenantId,
      role,
      requesterId,
    );
  }

  @Patch(':id')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Dars jadvalini yangilash (vaqt, xona)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @Body() dto: UpdateScheduleTemplateDto,
  ) {
    return this.scheduleService.updateTemplate(id, tenantId, dto);
  }

  @Delete(':id')
  @Roles('admin', 'super_admin')
  @HttpCode(200)
  @ApiOperation({ summary: "Dars jadvalini o'chirish (soft-delete)" })
  @ApiParam({ name: 'id', format: 'uuid' })
  removeTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
  ) {
    return this.scheduleService.removeTemplate(id, tenantId);
  }

  // ─── ScheduleException CRUD ────────────────────────────────────

  @Post(':id/exceptions')
  @Roles('admin', 'super_admin')
  @ApiOperation({
    summary:
      "Jadvalga istisno qo'shish: darsni bekor qilish yoki vaqtini o'zgartirish",
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    description: 'ScheduleTemplate IDsi',
  })
  createException(
    @Param('id', ParseUUIDPipe) templateId: string,
    @TenantContext() tenantId: string,
    @Body() dto: CreateScheduleExceptionDto,
    @CurrentUser('id') createdById: string,
  ) {
    return this.scheduleService.createException(
      templateId,
      tenantId,
      dto,
      createdById,
    );
  }

  @Get(':id/exceptions')
  @Roles('admin', 'super_admin', 'teacher')
  @ApiOperation({ summary: 'Bitta dars jadvali uchun barcha istisno kunlar' })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    description: 'ScheduleTemplate IDsi',
  })
  findExceptions(
    @Param('id', ParseUUIDPipe) templateId: string,
    @TenantContext() tenantId: string,
    @CurrentUser('role') role: string,
    @CurrentUser('id') requesterId: string,
  ) {
    return this.scheduleService.findExceptions(
      templateId,
      tenantId,
      role,
      requesterId,
    );
  }
}

// ─── ScheduleException alohida controller (patch/delete) ────────

import { Controller as NestController } from '@nestjs/common';

@ApiTags('Dars Jadvali (Schedule)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@NestController('schedule-exceptions')
export class ScheduleExceptionController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Patch(':id')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Istisno kunni yangilash' })
  @ApiParam({ name: 'id', format: 'uuid' })
  updateException(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @Body() dto: UpdateScheduleExceptionDto,
  ) {
    return this.scheduleService.updateException(id, tenantId, dto);
  }

  @Delete(':id')
  @Roles('admin', 'super_admin')
  @HttpCode(200)
  @ApiOperation({ summary: "Istisno kunni o'chirish" })
  @ApiParam({ name: 'id', format: 'uuid' })
  removeException(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
  ) {
    return this.scheduleService.removeException(id, tenantId);
  }
}
