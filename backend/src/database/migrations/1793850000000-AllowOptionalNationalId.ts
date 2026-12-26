import { MigrationInterface, QueryRunner } from 'typeorm';
export class AllowOptionalNationalId1793850000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE users ALTER COLUMN national_id DROP NOT NULL');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE users ALTER COLUMN national_id SET NOT NULL');
  }
}
