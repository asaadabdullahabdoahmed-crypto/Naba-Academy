import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { CreateStructureDto, RenameStructureDto, StructureKind } from '../presentation/dto/academic-structure-write.dto';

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
}
