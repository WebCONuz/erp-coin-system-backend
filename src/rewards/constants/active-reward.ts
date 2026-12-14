import { Prisma } from 'src/generated/prisma/client';

/**
 * Do'konda sotuvda turgan sovg'a. Student daraja chegaralari (`GET /auth/me` → `rewardLevels`,
 * `GET /students/me/dashboard` → `rewards`) shu sovg'alar narxidan hisoblanadi.
 */
export const ACTIVE_REWARD_WHERE = {
  isDeleted: false,
  isActive: true,
} satisfies Prisma.RewardWhereInput;
