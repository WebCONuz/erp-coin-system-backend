import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { TenantContext } from 'src/auth/decorators/tenant-context.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { LookupsService } from './lookups.service';
import { QueryLookupsDto } from './dto/query-lookups.dto';

@ApiTags('Lookups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('lookups')
export class LookupsController {
  constructor(private readonly lookupsService: LookupsService) {}

  @Get()
  // Level bo'yicha: teacher va undan yuqori (student — 403)
  @Roles('teacher')
  @ApiOperation({
    summary:
      "Forma/filtr dropdown'lari uchun yengil ro'yxatlar bitta so'rovda (groups, teachers, rooms, subjects, courses, roles, coinRules)",
  })
  @ApiResponse({
    status: 400,
    description: "include bo'sh yoki noma'lum kalit",
  })
  @ApiResponse({
    status: 403,
    description: "Rolga ruxsat yo'q kalit (teacher: teachers, roles)",
  })
  getLookups(
    @TenantContext() tenantId: string,
    @CurrentUser('role') role: string,
    @CurrentUser('id') userId: string,
    @Query() query: QueryLookupsDto,
  ) {
    return this.lookupsService.getLookups(
      query.include,
      tenantId,
      role,
      userId,
    );
  }
}
