import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsOptional } from 'class-validator';
import { TenantQueryDto } from 'src/common/dto/tenant-query.dto';
import { parseCommaList } from 'src/common/utils/parse-comma-list';

// GET /groups/:id?include=... — javobga qo'shimcha bloklar
export const GROUP_DETAIL_INCLUDES = ['stats'] as const;
export type GroupDetailInclude = (typeof GROUP_DETAIL_INCLUDES)[number];

export class QueryGroupDetailDto extends TenantQueryDto {
  @ApiPropertyOptional({
    description:
      "Qo'shimcha bloklar, vergul bilan. stats — GET /groups/:id/stats bilan bir xil statistika",
    example: 'stats',
  })
  @IsOptional()
  @Transform(({ value }) => parseCommaList(value))
  @IsArray()
  @IsIn(GROUP_DETAIL_INCLUDES, {
    each: true,
    message: `include faqat quyidagilardan iborat bo'lishi mumkin: ${GROUP_DETAIL_INCLUDES.join(', ')}`,
  })
  include?: GroupDetailInclude[];
}
