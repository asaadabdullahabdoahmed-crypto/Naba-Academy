import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTeacherAssignmentPermission1793790000000 implements MigrationInterface {
  name = 'AddTeacherAssignmentPermission1793790000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "permissions"
        ("code", "name_ar", "name_en", "description_ar", "description_en")
      VALUES (
        'academic.teacher_assignments.manage',
        'إدارة تعيينات المدرسين',
        'Manage teacher assignments',
        'تعيين المدرسين للشعب وإلغاء تعييناتهم ضمن القسم المصرح به',
        'Assign and revoke teachers for sections within the authorized department'
      )
      ON CONFLICT ("code") DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "permissions" permission
      WHERE permission."code" = 'academic.teacher_assignments.manage'
        AND permission."name_en" = 'Manage teacher assignments'
        AND NOT EXISTS (
          SELECT 1
          FROM "role_permissions" role_permission
          WHERE role_permission."permission_id" = permission."id"
        );
    `);
  }
}
