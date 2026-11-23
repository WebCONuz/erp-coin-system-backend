import { CoinDirection, EvaluationMode } from 'src/generated/prisma/enums';
import { ReplaceSessionCoinsResult } from 'src/common/types';

export interface SessionCoinAuditChanges {
  // attendance — yo'qlama, results — imtihon/musobaqa natijasi
  kind: 'attendance' | 'results';
  transactions: {
    studentId: string;
    transactionId: string;
    amount: number;
    direction: CoinDirection;
  }[];
  // Bekor qilingan (teskari yozuv bilan) avvalgi tranzaksiyalar soni
  reversedCount: number;
  // coinsSkippedFor dagi yozuvlar soni (coin sarflangan, jarimaga balans yetmagan)
  skippedCount: number;
}

/**
 * Yo'qlama/natija saqlanganda sessiya bo'yicha **bitta** audit yozuvi mazmuni (har bir
 * o'quvchiga alohida emas — 300 kishilik guruh audit jadvalini to'ldirmasin).
 * Coin o'zgarmagan bo'lsa (yangi ham, bekor qilingan ham yo'q) — null: audit yozilmaydi.
 * `studentIds` — natija tartibi (persistCheck dagi studentId tartibi).
 */
export function buildSessionCoinAudit(
  mode: EvaluationMode,
  studentIds: string[],
  results: Map<string, ReplaceSessionCoinsResult>,
  skippedCount: number,
): SessionCoinAuditChanges | null {
  const transactions: SessionCoinAuditChanges['transactions'] = [];
  let reversedCount = 0;

  for (const studentId of studentIds) {
    const result = results.get(studentId);
    if (!result) continue;
    reversedCount += result.reversed;
    for (const t of result.transactions) {
      transactions.push({
        studentId,
        transactionId: t.transactionId,
        amount: t.amount,
        direction: t.direction,
      });
    }
  }

  if (!transactions.length && !reversedCount) return null;

  return {
    kind: mode === EvaluationMode.scored ? 'results' : 'attendance',
    transactions,
    reversedCount,
    skippedCount,
  };
}
