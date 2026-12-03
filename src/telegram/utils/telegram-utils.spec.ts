import { GrammyError } from 'grammy';
import { NotificationType } from 'src/generated/prisma/enums';
import { DELIVERY_MAX_ATTEMPTS } from '../constants/telegram';
import { callbackData, parseCallbackData } from './callback-data';
import { generateLinkToken, isLinkTokenFormat } from './link-token';
import { normalizeUzPhone } from './phone';
import { classifySendError } from './send-error';

const ID = '3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42';

describe('normalizeUzPhone', () => {
  it.each([
    ['998901234567', '+998901234567'],
    ['+998 90 123 45 67', '+998901234567'],
    ['901234567', '+998901234567'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeUzPhone(raw)).toBe(expected);
  });

  it("O'zbekiston raqami bo'lmasa — null", () => {
    expect(normalizeUzPhone('+79161234567')).toBeNull();
    expect(normalizeUzPhone('12345')).toBeNull();
  });
});

describe('link token', () => {
  it('43 belgili, ?start= uchun yaroqli va har safar boshqa', () => {
    const a = generateLinkToken();
    expect(isLinkTokenFormat(a)).toBe(true);
    expect(a).not.toBe(generateLinkToken());
  });

  it('boshqa formatlar rad etiladi', () => {
    expect(isLinkTokenFormat('short')).toBe(false);
    expect(isLinkTokenFormat(`${'a'.repeat(42)}!`)).toBe(false);
  });
});

describe('callback data', () => {
  it('yasalgani qayta o‘qiladi', () => {
    expect(parseCallbackData(callbackData.purchase('a', ID))).toEqual({
      kind: 'purchase',
      action: 'a',
      purchaseId: ID,
    });
    expect(
      parseCallbackData(
        callbackData.prefToggle(ID, NotificationType.attendance_present),
      ),
    ).toEqual({
      kind: 'prefToggle',
      linkId: ID,
      type: NotificationType.attendance_present,
    });
    expect(parseCallbackData(callbackData.unlinkNo())).toEqual({
      kind: 'unlinkNo',
    });
  });

  it('soxta yoki buzuq ma’lumot — null', () => {
    expect(parseCallbackData(`pa:z:${ID}`)).toBeNull();
    expect(parseCallbackData('pa:a:not-a-uuid')).toBeNull();
    expect(parseCallbackData(`pt:${ID}:unknown_type`)).toBeNull();
    expect(parseCallbackData(`ul:${ID}:extra`)).toBeNull();
    expect(parseCallbackData('xx')).toBeNull();
  });

  it('eng uzun callback 64 baytdan oshmaydi', () => {
    const longest = callbackData.prefToggle(
      ID,
      NotificationType.attendance_present,
    );
    expect(Buffer.byteLength(longest)).toBeLessThanOrEqual(64);
  });
});

const grammyError = (
  error_code: number,
  description: string,
  retry_after?: number,
) =>
  new GrammyError(
    description,
    {
      ok: false,
      error_code,
      description,
      parameters: retry_after ? { retry_after } : {},
    },
    'sendMessage',
    {},
  );

describe('classifySendError', () => {
  it('429 — retry_after bo‘yicha, urinish hisoblanmaydi', () => {
    expect(classifySendError(grammyError(429, 'Too Many', 7), 1)).toMatchObject(
      {
        kind: 'retry',
        afterMs: 7000,
        countAttempt: false,
      },
    );
  });

  it('403 va "chat not found" — bloklangan', () => {
    expect(
      classifySendError(grammyError(403, 'Forbidden: bot was blocked'), 1).kind,
    ).toBe('blocked');
    expect(
      classifySendError(grammyError(400, 'Bad Request: chat not found'), 1)
        .kind,
    ).toBe('blocked');
  });

  it('boshqa 400 — qayta urinilmaydi', () => {
    expect(
      classifySendError(grammyError(400, "can't parse entities"), 1).kind,
    ).toBe('failed');
  });

  it('5xx/tarmoq — oshib boruvchi kutish, urinishlar tugasa failed', () => {
    const first = classifySendError(grammyError(502, 'Bad Gateway'), 1);
    const second = classifySendError(new Error('timeout'), 2);
    expect(first).toMatchObject({ kind: 'retry', countAttempt: true });
    expect(second.kind).toBe('retry');
    if (first.kind === 'retry' && second.kind === 'retry') {
      expect(second.afterMs).toBe(first.afterMs * 2);
    }
    expect(
      classifySendError(new Error('timeout'), DELIVERY_MAX_ATTEMPTS).kind,
    ).toBe('failed');
  });
});
