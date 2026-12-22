import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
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
        query = "SELECT c.id FROM colleges c JOIN universities u ON u.id=c.university_id WHERE c.id=$1 AND c.status='active' AND c.deleted_at IS NULL AND u.status='active' AND u.deleted_at IS NULL FOR SHARE OF c,u";
        break;
      case StructureKind.Programs:
      case StructureKind.Courses:
        query = "SELECT d.id FROM departments d JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id WHERE d.id=$1 AND d.status='active' AND d.deleted_at IS NULL AND c.status='active' AND c.deleted_at IS NULL AND u.status='active' AND u.deleted_at IS NULL FOR SHARE OF d,c,u";
        break;
      default: throw new BadRequestException('Unexpected parent');
    }
    if (!(await manager.query(query, [id])).length) {
      throw new BadRequestException('Parent hierarchy is missing or inactive');
    }
  }

  private async audit(manager: EntityManager, actorId: string, action: string, entity: string, id: string, details: object): Promise<void> {
    await manager.query(
      'INSERT INTO "complete_academic_audit_events" ("actor_user_id","action","entity_type","entity_id","details") VALUES ($1,$2,$3,$4,$5)',
      [actorId, action, entity, id, JSON.stringify(details)],
    );
  }

  async create(kind: StructureKind, input: CreateStructureDto, actorId: string): Promise<{ id: string }> {
    this.assertEnabled();
    const table = this.table(kind);
    const names = this.names(kind, input);
    const code = input.code.trim();
    const maxCode = kind === StructureKind.Credentials ? 32 : 64;
    if (!code || code.length > maxCode) throw new BadRequestException('Invalid catalog code');

    const hasParent = [StructureKind.Colleges, StructureKind.Departments, StructureKind.Programs, StructureKind.Courses].includes(kind);
    if (Boolean(input.parentId) !== hasParent ||
        Boolean(input.credentialLevelId) !== (kind === StructureKind.Programs) ||
        (input.sortOrder != null && kind !== StructureKind.Credentials)) {
      throw new BadRequestException('Invalid relationships for this catalog kind');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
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

  async rename(kind: StructureKind, id: string, input: RenameStructureDto, actorId: string): Promise<{ id: string }> {
    this.assertEnabled();
    const table = this.table(kind);
    const names = this.names(kind, input);
    return this.dataSource.transaction(async (manager) => {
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

  private async requireActiveCourse(manager: EntityManager, id: string): Promise<void> {
    const rows = await manager.query(
      "SELECT co.id FROM courses co JOIN departments d ON d.id=co.department_id JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id WHERE co.id=$1 AND co.status='active' AND co.deleted_at IS NULL AND d.status='active' AND d.deleted_at IS NULL AND c.status='active' AND c.deleted_at IS NULL AND u.status='active' AND u.deleted_at IS NULL FOR SHARE OF co,d,c,u",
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

  async createOffering(courseId: string, input: CreateCourseOfferingDto, actorId: string): Promise<{ id: string }> {
    this.assertEnabled();
    const code = this.calendarCode(input.code);
    return this.uniqueWrite(() => this.dataSource.transaction(async manager => {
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

  async openOffering(id: string, actorId: string): Promise<{ id: string }> {
    this.assertEnabled();
    return this.dataSource.transaction(async manager => {
      const [row] = await manager.query(
        'SELECT course_id,academic_term_id,status FROM course_offerings WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [id],
      ) as Array<{ course_id: string; academic_term_id: string; status: string }>;
      if (!row) throw new NotFoundException('Course offering not found');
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
