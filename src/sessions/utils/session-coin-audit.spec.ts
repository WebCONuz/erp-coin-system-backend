import {
  CoinDirection,
  EvaluationMode,
  SourceType,
} from 'src/generated/prisma/enums';
import { ReplaceSessionCoinsResult } from 'src/common/types';
import { buildSessionCoinAudit } from './session-coin-audit';

const unchanged: ReplaceSessionCoinsResult = {
  skipped: false,
  reversed: 0,
  created: 0,
  transactions: [],
  skippedItems: [],
};

const changed = (
  reversed: number,
  ...amounts: [string, number, CoinDirection?][]
): ReplaceSessionCoinsResult => ({
  skipped: false,
  reversed,
  created: amounts.length,
  transactions: amounts.map(([transactionId, amount, direction]) => ({
    transactionId,
    amount,
    direction: direction ?? CoinDirection.earn,
    sourceType: SourceType.attendance,
  })),
  skippedItems: [],
});

describe('buildSessionCoinAudit', () => {
  it("coin o'zgarmagan qayta saqlash — audit yozilmaydi", () => {
    const results = new Map([
      ['s1', unchanged],
      ['s2', { ...unchanged, skipped: true, code: 'COINS_ALREADY_SPENT' }],
    ]);
    expect(
      buildSessionCoinAudit(
        EvaluationMode.attendance,
        ['s1', 's2'],
        results,
        1,
      ),
    ).toBeNull();
  });

  it("bitta yozuvda barcha o'quvchilar tranzaksiyalari, tartib saqlanadi", () => {
    const results = new Map([
      ['s2', changed(0, ['t3', 10])],
      ['s1', changed(1, ['t1', 5], ['t2', 2, CoinDirection.deduct])],
      ['s3', unchanged],
    ]);
    expect(
      buildSessionCoinAudit(
        EvaluationMode.attendance,
        ['s1', 's2', 's3'],
        results,
        2,
      ),
    ).toEqual({
      kind: 'attendance',
      transactions: [
        { studentId: 's1', transactionId: 't1', amount: 5, direction: 'earn' },
        {
          studentId: 's1',
          transactionId: 't2',
          amount: 2,
          direction: 'deduct',
        },
        { studentId: 's2', transactionId: 't3', amount: 10, direction: 'earn' },
      ],
      reversedCount: 1,
      skippedCount: 2,
    });
  });

  it('faqat bekor qilish (masalan keldi → sababli) — audit yoziladi', () => {
    const results = new Map([['s1', changed(2)]]);
    expect(
      buildSessionCoinAudit(EvaluationMode.attendance, ['s1'], results, 0),
    ).toMatchObject({ transactions: [], reversedCount: 2 });
  });

  it("natija rejimi — kind: 'results'", () => {
    const results = new Map([['s1', changed(0, ['t1', 20])]]);
    expect(
      buildSessionCoinAudit(EvaluationMode.scored, ['s1'], results, 0)?.kind,
    ).toBe('results');
  });
});
