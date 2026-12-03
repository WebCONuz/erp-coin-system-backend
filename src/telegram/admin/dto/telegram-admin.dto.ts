import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { NotificationType } from 'src/generated/prisma/enums';
import { ALL_NOTIFICATION_TYPES } from 'src/notifications/constants/notification-types';

export class QueryTelegramLinksDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: "Faqat shu o'quvchiga ulangan ota-onalar",
  })
  @IsOptional()
  @IsUUID()
  studentId?: string;
}

export class NotificationSettingItemDto {
  @ApiProperty({ enum: NotificationType, example: 'attendance_present' })
  @IsEnum(NotificationType)
  type: NotificationType;

  @ApiProperty({ example: true })
  @IsBoolean()
  enabled: boolean;
}

export class UpdateNotificationSettingsDto {
  @ApiProperty({
    type: [NotificationSettingItemDto],
    description: "Faqat o'zgartiriladigan turlar; yuborilmagani o'zgarmaydi",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ALL_NOTIFICATION_TYPES.length)
  @ValidateNested({ each: true })
  @Type(() => NotificationSettingItemDto)
  settings: NotificationSettingItemDto[];
}
