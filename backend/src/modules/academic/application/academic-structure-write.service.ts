import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { CreateAcademicTermDto, CreateCourseOfferingDto, CreateStructureDto, RenameStructureDto, StructureKind } from '../presentation/dto/academic-structure-write.dto';

type Names = { nameAr: string; nameEn: string };
type CatalogRecord = { id: string; code: string; name_ar: string; name_en: string };
const tables: Record<StructureKind, string> = {
  universities: 'universities',
  colleges: 'colleges',
  departments: 'departments',
  programs: 'academic_programs',
  courses: 'courses',
  credentials: 'credential_levels',
};

@Injectable()
export class AcademicStructureWriteService {
  constructor(private readonly dataSource: DataSource, private readonly config: ConfigService) {}

  private assertEnabled(): void {
    if (
      this.config.get<boolean>('academicStructure.writesEnabled') !== true ||
      this.config.get<boolean>('academicCatalog.readsEnabled') !== true
    ) throw new ServiceUnavailableException('Academic structure writes are disabled');
  }

  private table(kind: StructureKind): string {
    if (!Object.prototype.hasOwnProperty.call(tables, kind)) {
      throw new BadRequestException('Invalid catalog kind');
    }
    return tables[kind];
  }

  private names(kind: StructureKind, input: Names): Names {
    const nameAr = input.nameAr.trim(), nameEn = input.nameEn.trim();
    const max = kind === StructureKind.Credentials ? 120 : 255;
    if (!nameAr || !nameEn || nameAr.length > max || nameEn.length > max) {
      throw new BadRequestException('Invalid catalog names');
    }
    return { nameAr, nameEn };
  }

  private async requireParent(manager: EntityManager, kind: StructureKind, id: string): Promise<void> {
    let query: string;
    switch (kind) {
      case StructureKind.Colleges:
        query = "SELECT u.id FROM universities u WHERE u.id=$1 AND u.status='active' AND u.deleted_at IS NULL FOR SHARE OF u";
        break;
      case StructureKind.Departments:
        query = "SELECT c.id FROM colleges c WHERE c.id=$1 AND c.status='active' AND c.deleted_at IS NULL AND (c.university_id IS NULL OR EXISTS (SELECT 1 FROM universities u WHERE u.id=c.university_id AND u.status='active' AND u.deleted_at IS NULL)) FOR SHARE OF c";
        break;
      case StructureKind.Programs:
      case StructureKind.Courses:
        query = "SELECT d.id FROM departments d JOIN colleges c ON c.id=d.college_id WHERE d.id=$1 AND d.status='active' AND d.deleted_at IS NULL AND c.status='active' AND c.deleted_at IS NULL AND (c.university_id IS NULL OR EXISTS (SELECT 1 FROM universities u WHERE u.id=c.university_id AND u.status='active' AND u.deleted_at IS NULL)) FOR SHARE OF d,c";
        break;
      default: throw new BadRequestException('Unexpected parent');
    }
    if (!(await manager.query(query, [id])).length) {
      throw new BadRequestException('Parent hierarchy is missing or inactive');
    }
  }

  private async requireDeanCollege(
    manager: EntityManager,
    actorId: string,
  ): Promise<string> {
    const rows = await manager.query(`
      SELECT c.id
      FROM colleges c
      JOIN college_dean_appointments a
        ON a.college_id = c.id
      JOIN users u ON u.id = a.user_id
      JOIN user_role_assignments ura
        ON ura.user_id = u.id
        AND ura.scope_type = 'college'
        AND ura.scope_id = c.id
      JOIN roles r ON r.id = ura.role_id
      WHERE a.user_id = $1
        AND a.ended_at IS NULL
        AND ura.revoked_at IS NULL
        AND ura.assigned_at <= now()
        AND r.code = 'college_dean'
        AND u.account_status = 'active'
        AND c.status = 'active'
        AND c.deleted_at IS NULL
      FOR SHARE OF c, a, u, ura
    `, [actorId]);

    if (rows.length !== 1) {
      throw new ForbiddenException('College scope denied');
    }

    return rows[0].id;
  }

  async listDeanDepartments(actorId: string) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      const collegeId = await this.requireDeanCollege(
        manager, actorId
      );

      return manager.query(`
        SELECT id, code,
          name_ar AS "nameAr",
          name_en AS "nameEn",
          status
        FROM departments
        WHERE college_id = $1
          AND deleted_at IS NULL
        ORDER BY name_ar, id
      `, [collegeId]);
    });
  }

  async listDeanCatalog(
    actorId: string,
    kind: StructureKind,
  ) {
    this.assertEnabled();

    if (![StructureKind.Programs, StructureKind.Courses].includes(kind)) {
      throw new BadRequestException('Invalid catalog kind');
    }

    const table = this.table(kind);

    return this.dataSource.transaction(async manager => {
      const collegeId = await this.requireDeanCollege(manager, actorId);

      return manager.query(
        'SELECT x.id,x.code,x.name_ar AS "nameAr",' +
        'x.name_en AS "nameEn",x.status,' +
        'd.id AS "departmentId",d.name_ar AS "departmentNameAr",' +
        'd.name_en AS "departmentNameEn" ' +
        'FROM "' + table + '" x ' +
        'JOIN departments d ON d.id=x.department_id ' +
        'WHERE d.college_id=$1 AND d.deleted_at IS NULL ' +
        'AND x.deleted_at IS NULL ORDER BY x.name_ar,x.id',
        [collegeId],
      );
    });
  }

  async listDeanCredentialLevels(actorId: string) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      await this.requireDeanCollege(manager, actorId);

      return manager.query(`
        SELECT id,code,name_ar AS "nameAr",
          name_en AS "nameEn"
        FROM credential_levels
        WHERE status='active' AND deleted_at IS NULL
        ORDER BY sort_order,id
      `);
    });
  }

  async listDeanStudents(actorId: string) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      const collegeId = await this.requireDeanCollege(
        manager, actorId
      );

      return manager.query(`
        SELECT DISTINCT
          u.id,
          u.name_ar AS "nameAr",
          u.name_en AS "nameEn",
          p.id AS "programId",
          p.name_ar AS "programNameAr",
          p.name_en AS "programNameEn",
          d.name_ar AS "departmentNameAr",
          d.name_en AS "departmentNameEn"
        FROM student_academic_placements sp
        JOIN users u ON u.id=sp.user_id
        JOIN academic_programs p
          ON p.id=sp.academic_program_id
        JOIN departments d ON d.id=p.department_id
        WHERE d.college_id=$1
          AND sp.effective_to IS NULL
          AND sp.effective_from <= CURRENT_DATE
          AND u.account_status='active'
          AND p.deleted_at IS NULL
          AND d.deleted_at IS NULL
        ORDER BY "nameAr",u.id
      `, [collegeId]);
    });
  }

  async listDeanStudentCandidates(
    actorId: string,
    programId: string,
  ) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      const collegeId = await this.requireDeanCollege(
        manager, actorId
      );

      const programs = await manager.query(`
        SELECT p.id,p.department_id
        FROM academic_programs p
        JOIN departments d ON d.id=p.department_id
        WHERE p.id=$1 AND d.college_id=$2
          AND p.status='active'
          AND p.deleted_at IS NULL
          AND d.status='active'
          AND d.deleted_at IS NULL
        FOR SHARE OF p,d
      `, [programId, collegeId]);

      if (!programs.length) {
        throw new ForbiddenException('Program scope denied');
      }

      return manager.query(`
        SELECT DISTINCT
          u.id,
          u.name_ar AS "nameAr",
          u.name_en AS "nameEn"
        FROM users u
        JOIN user_role_assignments a ON a.user_id=u.id
        JOIN roles r ON r.id=a.role_id
        WHERE u.account_status='active'
          AND u.email_verified_at IS NOT NULL
          AND r.code='student'
          AND a.revoked_at IS NULL
          AND a.assigned_at <= now()
          AND (
            (a.scope_type='global' AND a.scope_id IS NULL)
            OR
            (a.scope_type='department' AND a.scope_id=$2)
            OR
            (a.scope_type='program' AND a.scope_id=$1)
          )
          AND NOT EXISTS (
            SELECT 1
            FROM student_academic_placements sp
            WHERE sp.user_id=u.id
              AND (
                sp.effective_to IS NULL
                OR sp.effective_to > CURRENT_DATE
              )
          )
        ORDER BY "nameAr",u.id
      `, [programId, programs[0].department_id]);
    });
  }

  async listDeanInstructors(actorId: string) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      const collegeId = await this.requireDeanCollege(
        manager, actorId
      );

      return manager.query(`
        SELECT DISTINCT
          u.id,
          u.name_ar AS "nameAr",
          u.name_en AS "nameEn",
          d.id AS "departmentId",
          d.name_ar AS "departmentNameAr",
          d.name_en AS "departmentNameEn"
        FROM users u
        JOIN user_role_assignments a ON a.user_id=u.id
        JOIN roles r ON r.id=a.role_id
        JOIN departments d ON d.id=a.scope_id
        WHERE r.code='instructor'
          AND a.scope_type='department'
          AND a.revoked_at IS NULL
          AND a.assigned_at <= now()
          AND u.account_status='active'
          AND u.email_verified_at IS NOT NULL
          AND d.college_id=$1
          AND d.status='active'
          AND d.deleted_at IS NULL
        ORDER BY "nameAr",u.id,d.id
      `, [collegeId]);
    });
  }

  private async audit(manager: EntityManager, actorId: string, action: string, entity: string, id: string, details: object): Promise<void> {
    await manager.query(
      'INSERT INTO "complete_academic_audit_events" ("actor_user_id","action","entity_type","entity_id","details") VALUES ($1,$2,$3,$4,$5)',
      [actorId, action, entity, id, JSON.stringify(details)],
    );
  }

  async getStudentPlacement(userId: string) {
    this.assertEnabled();
    const rows = await this.dataSource.query(
      `SELECT sp.id,sp.academic_program_id AS "programId",sp.effective_from::text AS "effectiveFrom",
        p.name_ar AS "nameAr", p.name_en AS "nameEn",p.code
       FROM student_academic_placements sp JOIN academic_programs p ON p.id=sp.academic_program_id
       WHERE sp.user_id=$1 AND sp.effective_to IS NULL`, [userId]);
    return { current: (rows[0] ?? null) as { id: string; programId: string; effectiveFrom: string; nameAr: string; nameEn: string; code: string } | null };
  }

  /**
   * Initial placement only. Lock the student, validate the active program and
   * existing scoped student role, preserve history and audit the mutation.
   * Transfers are a separate lifecycle and are deliberately not implicit.
   */
  async assignStudentPlacement(userId: string, programId: string, actorId: string, deanOnly = false): Promise<{ id: string }> {
    this.assertEnabled();
    return this.dataSource.transaction(async manager => {
      if (deanOnly) {
        const collegeId = await this.requireDeanCollege(
          manager, actorId
        );

        const allowed = await manager.query(`
          SELECT p.id
          FROM academic_programs p
          JOIN departments d ON d.id=p.department_id
          WHERE p.id=$1 AND d.college_id=$2
            AND p.status='active'
            AND p.deleted_at IS NULL
            AND d.status='active'
            AND d.deleted_at IS NULL
          FOR SHARE OF p,d
        `, [programId, collegeId]);

        if (!allowed.length) {
          throw new ForbiddenException('Program scope denied');
        }
      }

      const users = await manager.query(
        "SELECT id FROM users WHERE id=$1 AND account_status='active' AND email_verified_at IS NOT NULL FOR UPDATE",
        [userId]);
      if (!users.length) throw new BadRequestException('An active verified student account is required');
      const programs = await manager.query(
        `SELECT p.id,p.department_id FROM academic_programs p
        JOIN departments d ON d.id=p.department_id
        JOIN colleges c ON c.id=d.college_id
        LEFT JOIN universities u ON u.id=c.university_id
        JOIN credential_levels l ON l.id=p.credential_level_id
        WHERE p.id=$1 AND p.status='active' AND p.deleted_at IS NULL
          AND d.status='active' AND d.deleted_at IS NULL AND c.status='active' AND c.deleted_at IS NULL
          AND (c.university_id IS NULL OR (u.status='active' AND u.deleted_at IS NULL))
          AND l.status='active' AND l.deleted_at IS NULL FOR SHARE OF p,d,c,l`, [programId]);
      if (!programs.length) throw new BadRequestException('The academic program is unavailable');
      const studentRole = await manager.query(
        `SELECT a.id FROM user_role_assignments a JOIN roles r ON r.id=a.role_id
         WHERE a.user_id=$1 AND a.revoked_at IS NULL AND a.assigned_at<=now() AND r.code='student'
         AND ((a.scope_type='global' AND a.scope_id IS NULL)
           OR (a.scope_type='department' AND a.scope_id=$2)
           OR (a.scope_type='program' AND a.scope_id=$3)) FOR SHARE OF a`,
        [userId, programs[0].department_id, programId]);
      if (!studentRole.length) throw new ForbiddenException('An active matching student role is required');
      const current = await manager.query(
        'SELECT id,academic_program_id FROM student_academic_placements WHERE user_id=$1 AND effective_to IS NULL FOR UPDATE', [userId]);
      if (current.length) {
        if (current[0].academic_program_id === programId) return { id: current[0].id };
        throw new ConflictException('An existing student placement cannot be transferred implicitly');
      }
      const overlapping = await manager.query(
        'SELECT id FROM student_academic_placements WHERE user_id=$1 AND effective_to > CURRENT_DATE LIMIT 1', [userId]);
      if (overlapping.length) throw new ConflictException('A recorded placement overlaps the requested effective date');
      const [placed] = await manager.query(
        `INSERT INTO student_academic_placements (user_id,academic_program_id,effective_from,created_by_user_id)
         VALUES ($1,$2,CURRENT_DATE,$3) RETURNING id`, [userId, programId, actorId]);
      await this.audit(manager, actorId, 'ACADEMIC_STUDENT_PLACEMENT_CREATED', 'student_academic_placements', placed.id,
        { userId, programId });
      return { id: placed.id };
    });
  }

  async create(kind: StructureKind, input: CreateStructureDto, actorId: string, deanOnly = false): Promise<{ id: string }> {
    this.assertEnabled();
    const table = this.table(kind);
    const names = this.names(kind, input);
    const code = input.code.trim();
    const maxCode = kind === StructureKind.Credentials ? 32 : 64;
    if (!code || code.length > maxCode) throw new BadRequestException('Invalid catalog code');

    if (deanOnly && ![
      StructureKind.Departments,
      StructureKind.Programs,
      StructureKind.Courses,
    ].includes(kind)) {
      throw new ForbiddenException('Invalid dean operation');
    }

    const hasParent = [StructureKind.Colleges, StructureKind.Departments, StructureKind.Programs, StructureKind.Courses].includes(kind);
    if ((!deanOnly && Boolean(input.parentId) !== hasParent) ||
        Boolean(input.credentialLevelId) !== (kind === StructureKind.Programs) ||
        (input.sortOrder != null && kind !== StructureKind.Credentials)) {
      throw new BadRequestException('Invalid relationships for this catalog kind');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        if (deanOnly) {
          const collegeId = await this.requireDeanCollege(
            manager, actorId
          );

          if (kind === StructureKind.Departments) {
            input = { ...input, parentId: collegeId };
          } else {
            if (!input.parentId) {
              throw new BadRequestException('Department required');
            }

            const parents = await manager.query(`
              SELECT id FROM departments
              WHERE id=$1 AND college_id=$2
                AND status='active'
                AND deleted_at IS NULL
              FOR SHARE
            `, [input.parentId, collegeId]);

            if (!parents.length) {
              throw new ForbiddenException('Department scope denied');
            }
          }
        }

        const columns = ['code', 'name_ar', 'name_en', 'status'];
        const values: Array<string | number> = [code, names.nameAr, names.nameEn, 'active'];
        if (hasParent && input.parentId) {
          await this.requireParent(manager, kind, input.parentId);
          columns.push(kind === StructureKind.Colleges ? 'university_id' : kind === StructureKind.Departments ? 'college_id' : 'department_id');
          values.push(input.parentId);
        }
        if (kind === StructureKind.Programs && input.credentialLevelId) {
          const levels = await manager.query(
            "SELECT id FROM credential_levels WHERE id=$1 AND status='active' AND deleted_at IS NULL FOR SHARE",
            [input.credentialLevelId],
          );
          if (!levels.length) throw new BadRequestException('Credential level is missing or inactive');
          columns.push('credential_level_id');
          values.push(input.credentialLevelId);
        }
        if (kind === StructureKind.Credentials) {
          columns.push('sort_order');
          values.push(input.sortOrder ?? 0);
        }
        // SQL identifiers come exclusively from fixed allowlists; all values are bound.
        const rows = await manager.query(
          'INSERT INTO "' + table + '" (' + columns.map(c => '"' + c + '"').join(',') + ') VALUES (' +
          values.map((_, i) => '$' + (i + 1)).join(',') + ') RETURNING id',
          values,
        ) as Array<{ id: string }>;
        const id = rows[0].id;
        await this.audit(manager, actorId, 'ACADEMIC_STRUCTURE_CREATED', table, id, {
          code, ...names, parentId: input.parentId ?? null,
          credentialLevelId: input.credentialLevelId ?? null,
          ...(kind === StructureKind.Credentials ? { sortOrder: input.sortOrder ?? 0 } : {}),
        });
        return { id };
      });
    } catch (error) {
      const dbError = error as { code?: string; driverError?: { code?: string } };
      if (dbError?.code === '23505' || dbError?.driverError?.code === '23505') {
        throw new ConflictException('Catalog code already exists');
      }
      throw error;
    }
  }

  async rename(kind: StructureKind, id: string, input: RenameStructureDto, actorId: string, deanOnly = false): Promise<{ id: string }> {
    this.assertEnabled();
    const table = this.table(kind);
    const names = this.names(kind, input);
    return this.dataSource.transaction(async (manager) => {
      if (deanOnly) {
        if (![
          StructureKind.Departments,
          StructureKind.Programs,
          StructureKind.Courses,
        ].includes(kind)) {
          throw new ForbiddenException('Invalid dean operation');
        }

        const collegeId = await this.requireDeanCollege(
          manager, actorId
        );

        const rows = kind === StructureKind.Departments
          ? await manager.query(`
              SELECT id FROM departments
              WHERE id = $1 AND college_id = $2
                AND deleted_at IS NULL
              FOR UPDATE
            `, [id, collegeId])
          : await manager.query(
              'SELECT x.id FROM "' + table + '" x ' +
              'JOIN departments d ON d.id=x.department_id ' +
              'WHERE x.id=$1 AND d.college_id=$2 ' +
              'AND x.deleted_at IS NULL ' +
              'AND d.deleted_at IS NULL FOR UPDATE OF x,d',
              [id, collegeId],
            );

        if (!rows.length) {
          throw new ForbiddenException('Department scope denied');
        }
      }

      const before = (await manager.query(
        'SELECT id,code,name_ar,name_en FROM "' + table + '" WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',
        [id],
      ) as CatalogRecord[])[0];
      if (!before) throw new NotFoundException('Catalog record not found');
      if (before.name_ar === names.nameAr && before.name_en === names.nameEn) return { id };
      await manager.query(
        'UPDATE "' + table + '" SET name_ar=$1,name_en=$2,updated_at=NOW() WHERE id=$3',
        [names.nameAr, names.nameEn, id],
      );
      await this.audit(manager, actorId, 'ACADEMIC_STRUCTURE_RENAMED', table, id, {
        code: before.code,
        before: { nameAr: before.name_ar, nameEn: before.name_en },
        after: names,
      });
      return { id };
    });
  }
  private calendarCode(value: string): string {
    const code = value.trim();
    if (!code || code.length > 64) throw new BadRequestException('Invalid catalog code');
    return code;
  }

  private validCalendarDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  private async uniqueWrite<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const dbError = error as { code?: string; driverError?: { code?: string } };
      if (dbError?.code === '23505' || dbError?.driverError?.code === '23505') {
        throw new ConflictException('Catalog code already exists');
      }
      throw error;
    }
  }

  private async requireDeanCourse(
    manager: EntityManager,
    actorId: string,
    courseId: string,
  ): Promise<void> {
    const collegeId = await this.requireDeanCollege(
      manager, actorId
    );

    const rows = await manager.query(
      `SELECT co.id
       FROM courses co
       JOIN departments d ON d.id=co.department_id
       WHERE co.id=$1
         AND d.college_id=$2
         AND co.status='active'
         AND co.deleted_at IS NULL
         AND d.status='active'
         AND d.deleted_at IS NULL
       FOR SHARE OF co,d`,
      [courseId, collegeId],
    );

    if (rows.length !== 1) {
      throw new ForbiddenException('College course scope denied');
    }
  }

  async listDeanTerms(actorId: string) {
    this.assertEnabled();

    return this.dataSource.transaction(async manager => {
      await this.requireDeanCollege(manager, actorId);

      return manager.query(
        `SELECT id, code,
                name_ar AS "nameAr",
                name_en AS "nameEn",
                starts_on AS "startsOn",
                ends_on AS "endsOn",
                status
         FROM academic_terms
         WHERE deleted_at IS NULL
           AND status IN ('planned','active')
         ORDER BY starts_on DESC, id`
      );
    });
  }

  private async requireActiveCourse(manager: EntityManager, id: string): Promise<void> {
    const rows = await manager.query(
      "SELECT co.id FROM courses co JOIN departments d ON d.id=co.department_id JOIN colleges c ON c.id=d.college_id WHERE co.id=$1 AND co.status='active' AND co.deleted_at IS NULL AND d.status='active' AND d.deleted_at IS NULL AND c.status='active' AND c.deleted_at IS NULL AND (c.university_id IS NULL OR EXISTS (SELECT 1 FROM universities u WHERE u.id=c.university_id AND u.status='active' AND u.deleted_at IS NULL)) FOR SHARE OF co,d,c",
      [id],
    );
    if (!rows.length) throw new BadRequestException('Course hierarchy is missing or inactive');
  }

  private async requireTermForOffering(manager: EntityManager, id: string, opening: boolean): Promise<void> {
    const [row] = await manager.query(
      'SELECT status FROM academic_terms WHERE id=$1 AND deleted_at IS NULL FOR SHARE', [id],
    ) as Array<{ status: string }>;
    if (!row || !(opening ? row.status === 'active' : ['planned', 'active'].includes(row.status))) {
      throw new ConflictException(opening ? 'Activate the academic term before opening the offering' : 'Academic term must be planned or active');
    }
  }

  async createTerm(input: CreateAcademicTermDto, actorId: string): Promise<{ id: string }> {
    this.assertEnabled();
    const code = this.calendarCode(input.code);
    const names = this.names(StructureKind.Courses, input);
    if (!this.validCalendarDate(input.startsOn) || !this.validCalendarDate(input.endsOn) || input.endsOn < input.startsOn) {
      throw new BadRequestException('Valid academic term dates in chronological order are required');
    }
    return this.uniqueWrite(() => this.dataSource.transaction(async manager => {
      const [row] = await manager.query(
        "INSERT INTO academic_terms (code,name_ar,name_en,starts_on,ends_on,status) VALUES ($1,$2,$3,$4,$5,'planned') RETURNING id",
        [code, names.nameAr, names.nameEn, input.startsOn, input.endsOn],
      ) as Array<{ id: string }>;
      await this.audit(manager, actorId, 'ACADEMIC_TERM_CREATED', 'academic_terms', row.id, { code, ...names, startsOn: input.startsOn, endsOn: input.endsOn, status: 'planned' });
      return { id: row.id };
    }));
  }

  async activateTerm(id: string, actorId: string): Promise<{ id: string }> {
    this.assertEnabled();
    return this.dataSource.transaction(async manager => {
      const [row] = await manager.query('SELECT status FROM academic_terms WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [id]) as Array<{ status: string }>;
      if (!row) throw new NotFoundException('Academic term not found');
      if (row.status === 'active') return { id };
      if (row.status !== 'planned') throw new ConflictException('Only a planned term can be activated');
      await manager.query("UPDATE academic_terms SET status='active',updated_at=NOW() WHERE id=$1", [id]);
      await this.audit(manager, actorId, 'ACADEMIC_TERM_ACTIVATED', 'academic_terms', id, { before: 'planned', after: 'active' });
      return { id };
    });
  }

  async createOffering(courseId: string, input: CreateCourseOfferingDto, actorId: string, deanOnly = false): Promise<{ id: string }> {
    this.assertEnabled();
    const code = this.calendarCode(input.code);
    return this.uniqueWrite(() => this.dataSource.transaction(async manager => {
      if (deanOnly) {
        await this.requireDeanCourse(manager, actorId, courseId);
      }
      await this.requireActiveCourse(manager, courseId);
      await this.requireTermForOffering(manager, input.termId, false);
      const [row] = await manager.query(
        "INSERT INTO course_offerings (course_id,academic_term_id,code,status) VALUES ($1,$2,$3,'planned') RETURNING id",
        [courseId, input.termId, code],
      ) as Array<{ id: string }>;
      await this.audit(manager, actorId, 'ACADEMIC_OFFERING_CREATED', 'course_offerings', row.id, { courseId, termId: input.termId, code, status: 'planned' });
      return { id: row.id };
    }));
  }

  async openOffering(id: string, actorId: string, deanOnly = false): Promise<{ id: string }> {
    this.assertEnabled();
    return this.dataSource.transaction(async manager => {
      const [row] = await manager.query(
        'SELECT course_id,academic_term_id,status FROM course_offerings WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [id],
      ) as Array<{ course_id: string; academic_term_id: string; status: string }>;
      if (!row) throw new NotFoundException('Course offering not found');

      if (deanOnly) {
        await this.requireDeanCourse(
          manager, actorId, row.course_id
        );
      }

      if (row.status === 'open') return { id };
      if (row.status !== 'planned') throw new ConflictException('Only a planned offering can be opened');
      await this.requireActiveCourse(manager, row.course_id);
      await this.requireTermForOffering(manager, row.academic_term_id, true);
      await manager.query("UPDATE course_offerings SET status='open',updated_at=NOW() WHERE id=$1", [id]);
      await this.audit(manager, actorId, 'ACADEMIC_OFFERING_OPENED', 'course_offerings', id, { before: 'planned', after: 'open' });
      return { id };
    });
  }

}
