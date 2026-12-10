import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAdministrativePersistence1793780000000 implements MigrationInterface {
  name = 'AddAdministrativePersistence1793780000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "platform_settings" (
        "key" varchar(100) PRIMARY KEY,
        "value" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "updated_by_user_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_platform_settings_actor" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );

      CREATE TABLE "study_plans" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "program_id" uuid NOT NULL,
        "name_ar" varchar(255) NOT NULL,
        "name_en" varchar(255) NOT NULL,
        "version" integer NOT NULL DEFAULT 1,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "effective_from" timestamptz NULL,
        "effective_to" timestamptz NULL,
        "created_by_user_id" uuid NOT NULL,
        "approved_by_user_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_study_plan_status" CHECK ("status" IN ('draft','active','retired')),
        CONSTRAINT "chk_study_plan_window" CHECK ("effective_to" IS NULL OR "effective_from" IS NULL OR "effective_to" > "effective_from"),
        CONSTRAINT "chk_study_plan_version" CHECK ("version" > 0),
        CONSTRAINT "uq_study_plan_program_version" UNIQUE ("program_id","version"),
        CONSTRAINT "fk_study_plan_program" FOREIGN KEY ("program_id") REFERENCES "academic_programs"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_study_plan_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_study_plan_approver" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );

      CREATE TABLE "study_plan_courses" (
        "study_plan_id" uuid NOT NULL,
        "course_id" uuid NOT NULL,
        "recommended_term" integer NOT NULL,
        "course_type" varchar(16) NOT NULL DEFAULT 'required',
        "required" boolean NOT NULL DEFAULT true,
        "minimum_grade" varchar(16) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY ("study_plan_id","course_id"),
        CONSTRAINT "chk_study_plan_course_type" CHECK ("course_type" IN ('required','elective','general')),
        CONSTRAINT "chk_study_plan_term" CHECK ("recommended_term" > 0),
        CONSTRAINT "fk_study_plan_course_plan" FOREIGN KEY ("study_plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_study_plan_course_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT
      );

      CREATE TABLE "migration_179378_role_permission_grants" (
        "role_id" uuid NOT NULL,
        "permission_id" uuid NOT NULL,
        "granted_at" timestamptz NOT NULL,
        PRIMARY KEY ("role_id", "permission_id")
      );

      CREATE TABLE "migration_179378_permissions" (
        "code" varchar(120) PRIMARY KEY,
        "name_ar" varchar(160) NOT NULL,
        "name_en" varchar(160) NOT NULL,
        "description_ar" text NULL,
        "description_en" text NULL
      );
    `);

    await queryRunner.query(`
      WITH inserted_permissions AS (
        INSERT INTO "permissions"
          ("code","name_ar","name_en","description_ar","description_en")
      VALUES
        ('system.health.read','عرض صحة النظام','Read system health','عرض حالة قاعدة البيانات والذاكرة والتخزين','View database, cache, and storage health'),
        ('academic.users.manage','إدارة المستخدمين','Manage users','عرض وتعديل حالة الحسابات وتعيين الأدوار','View accounts, update account status, and assign roles'),
        ('academic.roles.manage','إدارة الأدوار','Manage roles','عرض الأدوار والصلاحيات وإدارة منحها','View roles and permissions and manage grants'),
        ('academic.students.read','عرض السجلات الطلابية','Read student records','عرض السجلات الأكاديمية للطلاب المصرح بها','View authorized student academic records'),
        ('academic.structure.manage','إدارة الهيكل الأكاديمي','Manage academic structure','إدارة الجامعات والكليات والأقسام والبرامج','Manage universities, colleges, departments, and programs'),
        ('academic.catalog.read','عرض الدليل الأكاديمي','Read academic catalog','عرض المقررات والفصول والعروض','Read courses, terms, and course offerings'),
        ('academic.sections.manage','إدارة الشعب','Manage sections','إدارة الشعب والتعيينات والتسجيل','Manage sections, teacher assignments, and enrollments'),
        ('academic.sections.read','عرض الشعب','Read sections','عرض بيانات الشعب المصرح بها','Read authorized section data'),
        ('academic.enrollments.manage','إدارة التسجيل','Manage enrollments','إدارة تسجيل الطلاب وإلغاءه','Manage and cancel student enrollments'),
        ('academic.admissions.manage','إدارة القبول','Manage admissions','مراجعة طلبات القبول واتخاذ القرار','Review and decide admission applications'),
        ('academic.registration.manage','إدارة التسجيل الأكاديمي','Manage registration','إدارة إعدادات التسجيل والضوابط','Manage registration settings and controls'),
        ('academic.grades.manage','إدارة الدرجات','Manage grades','اعتماد الدرجات والمراجعة المركزية','Approve grades and perform central grade review'),
        ('academic.assessments.manage','إدارة التقييمات','Manage assessments','إدارة الاختبارات والتقويم','Manage examinations and assessments'),
        ('academic.finance.manage','إدارة الشؤون المالية','Manage finance','إضافة قيود مالية ومراجعة الأرصدة','Post finance entries and review balances'),
        ('academic.documents.manage','إدارة الوثائق الأكاديمية','Manage academic documents','إدارة الطلبات والتحقق من الوثائق','Manage document requests and verification'),
        ('academic.graduation.manage','إدارة التخرج','Manage graduation','مراجعة الإخلاء والخريجين والشهادات','Review clearance and graduation records'),
        ('academic.library.manage','إدارة المكتبة','Manage library','إدارة الموارد والحجوزات','Manage library resources and reservations'),
        ('academic.reports.read','عرض التقارير المؤسسية','Read institutional reports','عرض الملخصات والتقارير المؤسسية','View institutional summaries and reports'),
        ('academic.audit.read','عرض سجل التدقيق','Read audit logs','عرض السجل المؤسسي للتدقيق','View institutional audit events'),
        ('academic.security.manage','إدارة الأمان','Manage security','مراجعة الأمان والجلسات والإعدادات الحساسة','Review security, sessions, and sensitive settings'),
        ('academic.support.manage','إدارة الدعم','Manage support','عرض وتحديث تذاكر الدعم','View and update support tickets'),
        ('academic.settings.manage','إدارة إعدادات المنصة','Manage platform settings','تعديل إعدادات المنصة والإعلانات والعمليات','Update platform settings and operational configuration')
        ON CONFLICT ("code") DO NOTHING
        RETURNING "code","name_ar","name_en","description_ar","description_en"
      )
      INSERT INTO "migration_179378_permissions"
        ("code","name_ar","name_en","description_ar","description_en")
      SELECT "code","name_ar","name_en","description_ar","description_en"
      FROM inserted_permissions;
    `);

    await queryRunner.query(`
      WITH intended_grants AS (
        SELECT r.id AS role_id, p.id AS permission_id
        FROM "roles" r
        CROSS JOIN "permissions" p
        WHERE r.code = 'system_admin'
          AND (p.code LIKE 'academic.%' OR p.code = 'system.health.read')
        UNION
        SELECT r.id AS role_id, p.id AS permission_id
        FROM "roles" r
        CROSS JOIN "permissions" p
        WHERE r.code = 'department_head'
          AND p.code IN (
            'academic.students.read',
            'academic.structure.manage',
            'academic.catalog.read',
            'academic.sections.manage',
            'academic.sections.read',
            'academic.enrollments.manage',
            'academic.admissions.manage',
            'academic.registration.manage',
            'academic.grades.manage',
            'academic.assessments.manage',
            'academic.reports.read',
            'academic.audit.read',
            'academic.support.manage'
          )
      ),
      inserted_grants AS (
        INSERT INTO "role_permissions" ("role_id", "permission_id")
        SELECT role_id, permission_id
        FROM intended_grants
        ON CONFLICT DO NOTHING
        RETURNING "role_id", "permission_id", "granted_at"
      )
      INSERT INTO "migration_179378_role_permission_grants"
        ("role_id", "permission_id", "granted_at")
      SELECT "role_id", "permission_id", "granted_at"
      FROM inserted_grants;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const tables = ['study_plan_courses', 'study_plans', 'platform_settings'];
    const ownsTransaction = !queryRunner.isTransactionActive;
    if (ownsTransaction) await queryRunner.startTransaction();

    try {
      for (const table of tables) {
        await queryRunner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
      }

      for (const table of tables) {
        const [result] = (await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "${table}" LIMIT 1) AS "has_data"`,
        )) as Array<{ has_data: boolean }>;
        if (result?.has_data) {
          throw new Error(
            `Refusing to revert administrative persistence: ${table} contains records. Use a reviewed forward migration instead.`,
          );
        }
      }

      await queryRunner.query(`
        DELETE FROM "role_permissions" role_permission
        USING "migration_179378_role_permission_grants" migration_grant
        WHERE role_permission."role_id" = migration_grant."role_id"
          AND role_permission."permission_id" = migration_grant."permission_id"
          AND role_permission."granted_at" = migration_grant."granted_at";
      `);
      await queryRunner.query(`
        DELETE FROM "permissions" permission
        USING "migration_179378_permissions" migration_permission
        WHERE permission."code" = migration_permission."code"
          AND permission."name_ar" = migration_permission."name_ar"
          AND permission."name_en" = migration_permission."name_en"
          AND permission."description_ar" IS NOT DISTINCT FROM migration_permission."description_ar"
          AND permission."description_en" IS NOT DISTINCT FROM migration_permission."description_en"
          AND NOT EXISTS (
            SELECT 1
            FROM "role_permissions" role_permission
            WHERE role_permission."permission_id" = permission."id"
          );
      `);
      await queryRunner.query(
        `DROP TABLE "migration_179378_role_permission_grants";`,
      );
      await queryRunner.query(`DROP TABLE "migration_179378_permissions";`);
      await queryRunner.query(`DROP TABLE "study_plan_courses";`);
      await queryRunner.query(`DROP TABLE "study_plans";`);
      await queryRunner.query(`DROP TABLE "platform_settings";`);

      if (ownsTransaction) await queryRunner.commitTransaction();
    } catch (error) {
      if (ownsTransaction && queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    }
  }
}
