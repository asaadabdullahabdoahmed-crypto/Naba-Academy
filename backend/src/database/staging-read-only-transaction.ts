import { QueryRunner } from 'typeorm';

export async function runStagingReadOnlyTransaction<T>(
  queryRunner: QueryRunner,
  inspect: () => Promise<T>,
): Promise<T> {
  await queryRunner.startTransaction('REPEATABLE READ');
  try {
    await queryRunner.query('SET TRANSACTION READ ONLY');
    const result = await inspect();
    await queryRunner.rollbackTransaction();
    return result;
  } catch (error) {
    if (queryRunner.isTransactionActive) {
      await queryRunner.rollbackTransaction();
    }
    throw error;
  }
}
