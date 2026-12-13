import { QueryRunner } from 'typeorm';
import { runStagingReadOnlyTransaction } from './staging-read-only-transaction';

describe('staging read-only transaction', () => {
  it('sets the database transaction read-only and always rolls it back', async () => {
    const statements: string[] = [];
    const queryRunner = {
      startTransaction: jest.fn().mockResolvedValue(undefined),
      query: jest.fn(async (sql: string) => {
        statements.push(sql);
        return [];
      }),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      isTransactionActive: true,
    } as unknown as QueryRunner;

    await runStagingReadOnlyTransaction(queryRunner, async () => {
      await queryRunner.query('SELECT account_status FROM users');
      return 'inspected';
    });

    expect(queryRunner.startTransaction).toHaveBeenCalledWith('REPEATABLE READ');
    expect(statements).toEqual([
      'SET TRANSACTION READ ONLY',
      'SELECT account_status FROM users',
    ]);
    expect(statements.some((sql) => /\b(?:INSERT|UPDATE|DELETE|ALTER|CREATE|DROP)\b/i.test(sql))).toBe(false);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('rolls back after a failed inspection and rethrows the failure', async () => {
    const queryRunner = {
      startTransaction: jest.fn().mockResolvedValue(undefined),
      query: jest.fn().mockResolvedValue([]),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      isTransactionActive: true,
    } as unknown as QueryRunner;

    await expect(
      runStagingReadOnlyTransaction(queryRunner, async () => {
        throw new Error('inspection failed');
      }),
    ).rejects.toThrow('inspection failed');
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
  });
});
