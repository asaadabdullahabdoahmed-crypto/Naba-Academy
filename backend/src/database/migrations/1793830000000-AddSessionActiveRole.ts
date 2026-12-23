import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSessionActiveRole1793830000000
  implements MigrationInterface {

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE user_sessions
      ADD COLUMN active_role VARCHAR(50)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE user_sessions
      DROP COLUMN active_role
    `);
  }
}
