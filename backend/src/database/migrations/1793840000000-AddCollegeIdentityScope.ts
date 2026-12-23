import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCollegeIdentityScope1793840000000
  implements MigrationInterface {

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE constraint_record RECORD;
      BEGIN
        FOR constraint_record IN
          SELECT conname
          FROM pg_constraint
          WHERE conrelid = 'user_role_assignments'::regclass
            AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%scope_type%'
            AND pg_get_constraintdef(oid) LIKE '%course_offering%'
        LOOP
          EXECUTE format(
            'ALTER TABLE user_role_assignments DROP CONSTRAINT %I',
            constraint_record.conname
          );
        END LOOP;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE user_role_assignments
      ADD CONSTRAINT chk_identity_scope_with_college
      CHECK (
        scope_type IN (
          'global', 'college', 'department',
          'program', 'course_offering'
        )
        AND (
          (scope_type = 'global' AND scope_id IS NULL)
          OR
          (scope_type <> 'global' AND scope_id IS NOT NULL)
        )
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE user_role_assignments
      DROP CONSTRAINT chk_identity_scope_with_college
    `);

    await queryRunner.query(`
      ALTER TABLE user_role_assignments
      ADD CONSTRAINT chk_identity_scope_without_college
      CHECK (
        scope_type IN (
          'global', 'department',
          'program', 'course_offering'
        )
        AND (
          (scope_type = 'global' AND scope_id IS NULL)
          OR
          (scope_type <> 'global' AND scope_id IS NOT NULL)
        )
      )
    `);
  }
}
