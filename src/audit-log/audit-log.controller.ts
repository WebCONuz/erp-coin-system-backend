import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuditLogService, QueryAuditLogDto } from './audit-log.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { TenantContext } from 'src/auth/decorators/tenant-context.decorator';

@ApiTags('Audit Log')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  // Yuqori nazorat — tenant adminlari ustidan ham, shuning uchun faqat super_admin va creator
  // (RolesGuard level bo'yicha: super_admin=90 va undan yuqori). Admin o'z amallari izini ko'rmaydi
  @Get()
  @Roles('super_admin')
  @ApiOperation({
    summary:
      "Audit log tarixi — kim, qachon, qanday amal bajarganini ko'rish (faqat super_admin va creator, ?tenantId= majburiy)",
  })
  findAll(@TenantContext() tenantId: string, @Query() query: QueryAuditLogDto) {
    return this.auditLogService.findAll(query, tenantId);
  }
}
