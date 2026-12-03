import { randomBytes } from 'crypto';

// 32 bayt → 43 belgili base64url: Telegram `?start=` parametri (≤64, A-Z a-z 0-9 _ -) ga mos
export function generateLinkToken(): string {
  return randomBytes(32).toString('base64url');
}

const LINK_TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

export function isLinkTokenFormat(value: string): boolean {
  return LINK_TOKEN_REGEX.test(value);
}

export function buildDeepLink(botUsername: string, token: string): string {
  return `https://t.me/${botUsername}?start=${token}`;
}
