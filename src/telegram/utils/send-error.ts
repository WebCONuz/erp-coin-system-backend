import { GrammyError, HttpError } from 'grammy';
import {
  DELIVERY_MAX_ATTEMPTS,
  DELIVERY_RETRY_BASE_MS,
} from '../constants/telegram';

export type SendFailure =
  // Keyinroq qayta urinish. `countAttempt: false` — 429 (limit), urinish hisoblanmaydi
  | { kind: 'retry'; afterMs: number; countAttempt: boolean; error: string }
  // Foydalanuvchi botni bloklagan yoki chat yo'q — akkaunt bloklangan deb belgilanadi
  | { kind: 'blocked'; error: string }
  // Qayta urinishdan foyda yo'q (noto'g'ri so'rov yoki urinishlar tugadi)
  | { kind: 'failed'; error: string };

/**
 * Telegram yuborish xatosini tasniflaydi. `attempts` — shu urinish bilan birga nechanchi.
 */
export function classifySendError(err: unknown, attempts: number): SendFailure {
  const retryOrFail = (error: string): SendFailure =>
    attempts >= DELIVERY_MAX_ATTEMPTS
      ? { kind: 'failed', error }
      : {
          kind: 'retry',
          afterMs: DELIVERY_RETRY_BASE_MS * 2 ** (attempts - 1),
          countAttempt: true,
          error,
        };

  if (err instanceof GrammyError) {
    const error = `${err.error_code}: ${err.description}`;
    if (err.error_code === 429) {
      const seconds = err.parameters?.retry_after ?? 5;
      return {
        kind: 'retry',
        afterMs: seconds * 1000,
        countAttempt: false,
        error,
      };
    }
    if (err.error_code === 403) return { kind: 'blocked', error };
    if (err.error_code === 400 && /chat not found/i.test(err.description)) {
      return { kind: 'blocked', error };
    }
    if (err.error_code >= 500) return retryOrFail(error);
    return { kind: 'failed', error };
  }

  if (err instanceof HttpError) return retryOrFail(`network: ${err.message}`);
  return retryOrFail(err instanceof Error ? err.message : String(err));
}
