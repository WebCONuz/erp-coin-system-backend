import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { TenantContext } from 'src/auth/decorators/tenant-context.decorator';
import { ReqUserType } from 'src/common/types';
import { TenantQueryDto } from 'src/common/dto/tenant-query.dto';
import { TelegramAdminService } from './telegram-admin.service';
import {
  QueryTelegramLinksDto,
  UpdateNotificationSettingsDto,
} from './dto/telegram-admin.dto';

@ApiTags('Telegram bot')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('telegram')
export class TelegramAdminController {
  constructor(private readonly service: TelegramAdminService) {}

  @Post('invites/student/:studentId')
  @Roles('admin')
  @ApiOperation({
    summary:
      'Ota-ona uchun bir martalik Telegram havola (7 kun). QR kodni frontend `url` dan yasaydi',
  })
  @ApiParam({ name: 'studentId', format: 'uuid' })
  @ApiResponse({ status: 404, description: "O'quvchi topilmadi" })
  @ApiResponse({ status: 503, description: 'TELEGRAM_DISABLED — bot o‘chiq' })
  createStudentInvite(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @TenantContext() tenantId: string,
    @CurrentUser() actor: ReqUserType,
  ) {
    return this.service.createStudentInvite(tenantId, studentId, actor);
  }

  @Post('invites/me')
  @Roles('admin')
  @ApiOperation({
    summary:
      "Admin o'zini botga ulashi uchun havola (15 daqiqa). Faqat `admin` roli",
  })
  @ApiResponse({ status: 403, description: 'TELEGRAM_ADMIN_ONLY' })
  @ApiResponse({ status: 503, description: 'TELEGRAM_DISABLED' })
  createAdminInvite(@CurrentUser() actor: ReqUserType) {
    return this.service.createAdminInvite(actor);
  }

  @Get('links')
  @Roles('admin')
  @ApiOperation({
    summary: "Ulangan ota-onalar (?studentId= — bitta o'quvchi)",
  })
  findLinks(
    @TenantContext() tenantId: string,
    @Query() query: QueryTelegramLinksDto,
  ) {
    return this.service.findLinks(tenantId, query);
  }

  @Delete('links/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Ota-ona ulanishini uzish' })
  @ApiParam({ name: 'id', format: 'uuid' })
  removeLink(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantContext() tenantId: string,
    @CurrentUser() actor: ReqUserType,
  ) {
    return this.service.removeLink(tenantId, id, actor);
  }

  @Get('me')
  @Roles('admin')
  @ApiOperation({ summary: "Adminning o'z Telegram ulanishi" })
  getMyLink(@CurrentUser() actor: ReqUserType) {
    return this.service.getMyLink(actor);
  }

  @Post('me/requests/:id/confirm')
  @Roles('admin')
  @ApiOperation({
    summary:
      "Botda raqam ulashib yaratilgan admin ulanish so'rovini tasdiqlash (15 daqiqa)",
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  confirmMyRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: ReqUserType,
  ) {
    return this.service.confirmMyRequest(actor, id);
  }

  @Delete('me')
  @Roles('admin')
  @ApiOperation({ summary: "Adminning o'z Telegram ulanishini uzish" })
  removeMyLink(@CurrentUser() actor: ReqUserType) {
    return this.service.removeMyLink(actor);
  }

  @Get('settings')
  @Roles('admin')
  @ApiOperation({ summary: 'Tenant xabar turlari sozlamalari' })
  getSettings(
    @TenantContext() tenantId: string,
    @Query() _query: TenantQueryDto,
  ) {
    return this.service.getSettings(tenantId);
  }

  @Patch('settings')
  @Roles('admin')
  @ApiOperation({
    summary:
      "Xabar turlarini yoqish/o'chirish (tenant bo'yicha; o'chirilgan turni ota-ona yoqa olmaydi)",
  })
  updateSettings(
    @TenantContext() tenantId: string,
    @Body() dto: UpdateNotificationSettingsDto,
    @CurrentUser() actor: ReqUserType,
  ) {
    return this.service.updateSettings(tenantId, dto, actor);
  }

  @Get('stats')
  @Roles('admin')
  @ApiOperation({
    summary:
      "Nechta o'quvchining ota-onasi ulangan / ulanmagan, ulangan adminlar",
  })
  getStats(@TenantContext() tenantId: string, @Query() _query: TenantQueryDto) {
    return this.service.getStats(tenantId);
  }
}
