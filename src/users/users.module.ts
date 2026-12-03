import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { TelegramModule } from 'src/telegram/telegram.module';

@Module({
  imports: [TelegramModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService], // auth moduli ham ishlatadi
})
export class UsersModule {}
