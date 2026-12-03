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
  HttpCode,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import {
  UpdateUserDto,
  UpdateOwnProfileDto,
  ChangePasswordDto,
} from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { TenantContext } from 'src/auth/decorators/tenant-context.decorator';
import { ReqUserType } from 'src/common/types';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ─── Yaratish ───────────────────────────────────────────────
  @Post()
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Yangi foydalanuvchi yaratish' })
  @ApiResponse({ status: 201, description: 'Muvaffaqiyatli yaratildi' })
  @ApiResponse({
    status: 409,
    description: 'Username band yoki telefon shu tenantda band',
  })
  create(
    @Body() dto: CreateUserDto,
    @TenantContext() tenantId: string,
    @CurrentUser() requester: ReqUserType,
  ) {
    return this.usersService.create(dto, tenantId, requester);
  }

  // ─── Ro'yxat ────────────────────────────────────────────────
  @Get()
  @Roles('admin', 'super_admin', 'teacher')
  @ApiOperation({ summary: "Foydalanuvchilar ro'yxati (filter + pagination)" })
  findAll(
    @Query() query: QueryUserDto,
    @TenantContext() tenantId: string,
    @CurrentUser('id') requesterId: string,
    @CurrentUser('role') role: string,
  ) {
    return this.usersService.findAll(query, tenantId, requesterId, role);
  }

  // ─── Xodimlar (student dan boshqa) ──────────────────────────────
  @Get('staff')
  @Roles('admin')
  @ApiOperation({
    summary:
      "Xodimlar ro'yxati — student dan boshqa barcha (rol iyerarxiyasi bo'yicha filtrlangan)",
  })
  findAllStaff(
    @Query() query: QueryUserDto,
    @CurrentUser('role') role: string,
    @CurrentUser('tenantId') userTenantId: string,
  ) {
    return this.usersService.findAllStaff(query, role, userTenantId);
  }

  @Get('teachers')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: "O'qituvchilar ro'yxati (filter + pagination)" })
  findAllTeachers(
    @Query() query: QueryUserDto,
    @CurrentUser('role') role: string,
    @CurrentUser('tenantId') userTenantId: string,
  ) {
    return this.usersService.findAllTeachers(query, role, userTenantId);
  }

  @Get('teachers/:id')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: "O'qituvchi tafsilotlari (guruhlari bilan)" })
  @ApiParam({ name: 'id', description: 'Teacher UUID' })
  findOneTeacher(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('role') role: string,
    @CurrentUser('tenantId') userTenantId: string,
  ) {
    return this.usersService.findOneTeacher(id, role, userTenantId);
  }

  // ─── O'z profili ─────────────────────────────────────────────
  @Get('me')
  @ApiOperation({
    summary:
      "O'z profil ma'lumotlari — barcha rollar (student, teacher, admin, super_admin, creator). Teacher uchun taughtGroups bilan",
  })
  getMe(@CurrentUser('id') userId: string) {
    // Barcha rollar o'z profilini ko'ra oladi
    return this.usersService.getProfile(userId);
  }

  // ─── O'zini o'zi tahrirlash (faqat xavfsiz maydonlar) ─────────
  @Patch('me')
  @ApiOperation({
    summary:
      "O'z profilini tahrirlash — barcha rollar. Maydonlar: username, fullName, phone, email, avatarUrl (rol/tenant/parol/parentPhone shu yerdan o'zgarmaydi — parentPhone faqat admin orqali)",
  })
  @ApiResponse({
    status: 409,
    description: 'Username band yoki telefon shu tenantda band',
  })
  updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateOwnProfileDto,
  ) {
    return this.usersService.updateOwnProfile(userId, dto);
  }

  // ─── Bitta user ──────────────────────────────────────────────
  @Get(':id')
  @Roles('admin', 'super_admin', 'teacher')
  @ApiOperation({ summary: "Bitta foydalanuvchi ma'lumotlari" })
  @ApiParam({ name: 'id', description: 'User UUID' })
  @ApiResponse({ status: 404, description: 'Topilmadi' })
  @ApiResponse({ status: 403, description: "Ruxsat yo'q" })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @CurrentUser('id') requesterId: string,
    @CurrentUser('role') role: string,
  ) {
    return this.usersService.findOne(id, tenantId, role, requesterId);
  }

  // ─── Yangilash ───────────────────────────────────────────────
  @Patch(':id')
  @Roles('admin', 'super_admin')
  @ApiOperation({
    summary: "Foydalanuvchi ma'lumotlarini yangilash (Faqat Admin)",
  })
  @ApiParam({ name: 'id', description: 'User UUID' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @TenantContext() tenantId: string,
    @CurrentUser() requester: ReqUserType,
  ) {
    return this.usersService.update(id, dto, tenantId, requester);
  }

  // ─── Parol o'zgartirish ──────────────────────────────────────
  @Patch(':id/change-password')
  @HttpCode(200)
  @ApiOperation({ summary: "Parol o'zgartirish" })
  @ApiParam({ name: 'id', description: 'User UUID' })
  @ApiResponse({
    status: 400,
    description: "O'z parolida eski parol berilmagan",
  })
  @ApiResponse({
    status: 403,
    description: "Eski parol noto'g'ri yoki user sizdan past darajada emas",
  })
  changePassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangePasswordDto,
    @CurrentUser() requester: ReqUserType,
  ) {
    return this.usersService.changePassword(id, dto, requester);
  }

  // ─── Arxivlash (soft delete) ─────────────────────────────────
  @Delete(':id')
  @Roles('admin', 'super_admin')
  @HttpCode(200)
  @ApiOperation({ summary: "Foydalanuvchini arxivlash (o'chirish emas)" })
  @ApiParam({ name: 'id', description: 'User UUID' })
  @ApiResponse({
    status: 403,
    description: "Faqat o'zingizdan past darajadagi userni arxivlash mumkin",
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @CurrentUser() requester: ReqUserType,
  ) {
    return this.usersService.remove(id, tenantId, requester);
  }

  // ─── Arxivdan qaytarish ──────────────────────────────────────
  @Patch(':id/restore')
  @Roles('admin', 'super_admin')
  @HttpCode(200)
  @ApiOperation({ summary: 'Arxivlangan foydalanuvchini tiklash' })
  @ApiParam({ name: 'id', description: 'User UUID' })
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @CurrentUser() requester: ReqUserType,
  ) {
    return this.usersService.restore(id, tenantId, requester);
  }
}
