import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsOptional } from 'class-validator';
import { TenantQueryDto } from 'src/common/dto/tenant-query.dto';
import { LOOKUP_KEYS, LookupKey } from '../constants/lookup-keys';
import { parseCommaList } from 'src/common/utils/parse-comma-list';

export class QueryLookupsDto extends TenantQueryDto {
  // DTO'da ixtiyoriy (query-dto-tenant.spec faqat `tenantId` bilan tekshiradi);
  // bo'sh bo'lsa servis 400 LOOKUP_INCLUDE_REQUIRED qaytaradi.
  @ApiPropertyOptional({
    description: `Kerakli to'plamlar, vergul bilan: ${LOOKUP_KEYS.join(', ')}`,
    example: 'groups,teachers,rooms',
  })
  @IsOptional()
  @Transform(({ value }) => parseCommaList(value))
  @IsArray()
  @IsIn(LOOKUP_KEYS, {
    each: true,
    message: `include faqat quyidagilardan iborat bo'lishi mumkin: ${LOOKUP_KEYS.join(', ')}`,
  })
  include?: LookupKey[];
}
