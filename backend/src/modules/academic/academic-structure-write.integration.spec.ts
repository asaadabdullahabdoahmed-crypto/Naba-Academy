import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { AcademicStructureWriteService } from './application/academic-structure-write.service';
import { CreateStructureDto, StructureKind } from './presentation/dto/academic-structure-write.dto';

const url = process.env.ACADEMIC_STRUCTURE_TEST_DATABASE_URL;
if (url) {
  const parsed = new URL(url);
  if (parsed.hostname !== '127.0.0.1' ||
      parsed.pathname !== '/naba_academic_structure_test' ||
      process.env.NODE_ENV !== 'test') {
    throw new Error('Refusing to test against a non-isolated database.');
  }
}
const integration = url ? describe : describe.skip;

integration('Academic structure writes (disposable PostgreSQL)', () => {
  jest.setTimeout(120_000);

  let db: DataSource;
  let service: AcademicStructureWriteService;
  const actorId = '00000000-0000-4000-8000-000000000001';
  const missingId = '00000000-0000-4000-8000-000000000099';

  beforeAll(async () => {
    db = new DataSource({
      type: 'postgres',
      url,
      ssl: false,
      synchronize: false,
      dropSchema: false,
      logging: false,
      migrations: [join(__dirname, '../../database/migrations/[0-9]*-*.ts')],
    });
    await db.initialize();
    const [existing] = await db.query(
      "SELECT to_regclass('public.users') AS users",
    );
    if (existing.users) throw new Error('Expected a fresh database.');
    const applied = await db.runMigrations();
    expect(applied.length).toBeGreaterThan(0);
    await db.query(
      `INSERT INTO "users"
        ("id","national_id","name_ar","name_en","email","normalized_email",
         "password_hash","account_status","email_verified_at")
       VALUES ($1,'STRUCTURE-TEST','مدير اختبار','Test administrator',
               'structure@example.test','structure@example.test',
               'synthetic-test-hash','active',now())`,
      [actorId],
    );
    service = new AcademicStructureWriteService(db, new ConfigService({
      academicStructure: { writesEnabled: true },
      academicCatalog: { readsEnabled: true },
    }));
  });

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
  });

  it('creates and renames the complete hierarchy, persists relationships and audits, and rejects invalid writes', async () => {
    const universityKind = 'universities' as StructureKind;
    const names = { nameAr: 'اسم الاختبار', nameEn: 'Test name' };
    const create = (kind: StructureKind, code: string, relations: Partial<CreateStructureDto> = {}) =>
      service.create(kind, { ...names, code, ...relations }, actorId);

    const u = await create(universityKind, 'IT-UNI');
    const c = await create(StructureKind.Colleges, 'IT-COL', { parentId: u.id });
    const d = await create(StructureKind.Departments, 'IT-DEP', { parentId: c.id });
    const l = await create(StructureKind.Credentials, 'IT-LEVEL', { sortOrder: 1 });
    const p = await create(StructureKind.Programs, 'IT-PROG', {
      parentId: d.id, credentialLevelId: l.id,
    });

    const course = await create(StructureKind.Courses, 'IT-COURSE', { parentId: d.id });

    const records = [
      { kind: universityKind, table: 'universities', id: u.id, code: 'IT-UNI' },
      { kind: StructureKind.Colleges, table: 'colleges', id: c.id, code: 'IT-COL' },
      { kind: StructureKind.Departments, table: 'departments', id: d.id, code: 'IT-DEP' },
      { kind: StructureKind.Credentials, table: 'credential_levels', id: l.id, code: 'IT-LEVEL' },
      { kind: StructureKind.Programs, table: 'academic_programs', id: p.id, code: 'IT-PROG' },
      { kind: StructureKind.Courses, table: 'courses', id: course.id, code: 'IT-COURSE' },
    ];
    const renamed = { nameAr: 'اسم معدل', nameEn: 'Renamed test' };
    for (const record of records) {
      await service.rename(record.kind, record.id, renamed, actorId);
      const [row] = await db.query(
        'SELECT code, name_ar, name_en FROM "' + record.table + '" WHERE id=$1',
        [record.id],
      );
      expect(row).toMatchObject({
        code: record.code, name_ar: renamed.nameAr, name_en: renamed.nameEn,
      });
    }

    const [links] = await db.query(
      `SELECT c.university_id, d.college_id, p.department_id, p.credential_level_id
       FROM academic_programs p
       JOIN departments d ON d.id=p.department_id
       JOIN colleges c ON c.id=d.college_id
       WHERE p.id=$1`, [p.id],
    );
    expect(links).toEqual({
      university_id: u.id, college_id: c.id,
      department_id: d.id, credential_level_id: l.id,
    });

    const [courseLink] = await db.query('SELECT department_id FROM courses WHERE id=$1', [course.id]);
    expect(courseLink).toEqual({ department_id: d.id });
    await expect(create(StructureKind.Courses, 'IT-COURSE', { parentId: d.id })).rejects.toBeInstanceOf(ConflictException);
    await expect(create(StructureKind.Courses, 'IT-BAD-COURSE', { parentId: missingId })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create(universityKind, 'IT-UNI')).rejects.toBeInstanceOf(ConflictException);
    await expect(create(StructureKind.Colleges, 'IT-BAD', { parentId: missingId }))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(create(StructureKind.Programs, 'IT-BAD-PROG', {
      parentId: d.id, credentialLevelId: missingId,
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.rename(universityKind, missingId, renamed, actorId))
      .rejects.toBeInstanceOf(NotFoundException);

    const disabled = new AcademicStructureWriteService(db, new ConfigService({
      academicStructure: { writesEnabled: false },
      academicCatalog: { readsEnabled: true },
    }));
    await expect(disabled.create(universityKind, { ...names, code: 'IT-DISABLED' }, actorId))
      .rejects.toBeInstanceOf(ServiceUnavailableException);

    await service.rename(universityKind, u.id, renamed, actorId);
    const events = await db.query(
      `SELECT action, entity_id FROM complete_academic_audit_events
       WHERE actor_user_id=$1 AND action IN
         ('ACADEMIC_STRUCTURE_CREATED','ACADEMIC_STRUCTURE_RENAMED')`,
      [actorId],
    );
    expect(events).toHaveLength(records.length * 2);
    for (const record of records) {
      expect(events).toEqual(expect.arrayContaining([
        expect.objectContaining({ entity_id: record.id, action: 'ACADEMIC_STRUCTURE_CREATED' }),
        expect.objectContaining({ entity_id: record.id, action: 'ACADEMIC_STRUCTURE_RENAMED' }),
      ]));
    }
  });
  it('assigns an eligible student to one program atomically and preserves existing placement', async () => {
    const names = { nameAr: 'اختبار الطالب', nameEn: 'Student placement test' };
    const u = await service.create(StructureKind.Universities, { ...names, code: 'PL-U' }, actorId);
    const c = await service.create(StructureKind.Colleges, { ...names, code: 'PL-C', parentId: u.id }, actorId);
    const d = await service.create(StructureKind.Departments, { ...names, code: 'PL-D', parentId: c.id }, actorId);
    const l = await service.create(StructureKind.Credentials, { ...names, code: 'PL-L' }, actorId);
    const program = await service.create(StructureKind.Programs, { ...names, code: 'PL-P', parentId: d.id, credentialLevelId: l.id }, actorId);
    const other = await service.create(StructureKind.Programs, { ...names, code: 'PL-P2', parentId: d.id, credentialLevelId: l.id }, actorId);
    const studentId = '00000000-0000-4000-8000-000000000067';
    await db.query(`INSERT INTO users (id,national_id,name_ar,name_en,email,normalized_email,password_hash,account_status,email_verified_at)
      VALUES ($1,'PLACEMENT-STUDENT','طالب اختبار','Test student','placement@example.test','placement@example.test','synthetic-test-hash','active',now())`, [studentId]);
    await expect(service.assignStudentPlacement(studentId,program.id,actorId)).rejects.toBeInstanceOf(ForbiddenException);
    await db.query(`INSERT INTO user_role_assignments (user_id,role_id,scope_type,scope_id)
      SELECT $1,id,'global',NULL FROM roles WHERE code='student'`, [studentId]);
    expect(await service.getStudentPlacement(studentId)).toEqual({ current: null });
    const [first, second] = await Promise.all([
      service.assignStudentPlacement(studentId,program.id,actorId),
      service.assignStudentPlacement(studentId,program.id,actorId),
    ]);
    expect(first.id).toBe(second.id);
    expect(await service.getStudentPlacement(studentId)).toMatchObject({current:{id:first.id,programId:program.id}});
    await expect(service.assignStudentPlacement(studentId,other.id,actorId)).rejects.toBeInstanceOf(ConflictException);
    const [audit] = await db.query("SELECT count(*)::int AS count FROM complete_academic_audit_events WHERE action='ACADEMIC_STUDENT_PLACEMENT_CREATED' AND entity_id=$1", [first.id]);
    expect(audit.count).toBe(1);
  });

  it('creates a term and offering, validates dates and transitions, and persists their audit events', async () => {
    const names = { nameAr: 'اختبار التقويم', nameEn: 'Calendar test' };
    const u = await service.create(StructureKind.Universities, { ...names, code: 'CAL-U' }, actorId);
    const c = await service.create(StructureKind.Colleges, { ...names, code: 'CAL-C', parentId: u.id }, actorId);
    const d = await service.create(StructureKind.Departments, { ...names, code: 'CAL-D', parentId: c.id }, actorId);
    const course = await service.create(StructureKind.Courses, { ...names, code: 'CAL-CS', parentId: d.id }, actorId);
    const termInput = { ...names, code: 'CAL-T', startsOn: '2027-01-01', endsOn: '2027-04-01' };
    await expect(service.createTerm({ ...termInput, endsOn: '2026-01-01' }, actorId)).rejects.toBeInstanceOf(BadRequestException);
    const term = await service.createTerm(termInput, actorId);
    await expect(service.createTerm(termInput, actorId)).rejects.toBeInstanceOf(ConflictException);
    const offeringInput = { termId: term.id, code: 'CAL-O' };
    const offering = await service.createOffering(course.id, offeringInput, actorId);
    await expect(service.createOffering(course.id, offeringInput, actorId)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.openOffering(offering.id, actorId)).rejects.toBeInstanceOf(ConflictException);
    await service.activateTerm(term.id, actorId);
    await service.openOffering(offering.id, actorId);
    // Repeating an already completed transition does not duplicate its audit record.
    await service.activateTerm(term.id, actorId);
    await service.openOffering(offering.id, actorId);
    const [linked] = await db.query(
      'SELECT o.course_id,o.academic_term_id,o.status,t.status AS term_status FROM course_offerings o JOIN academic_terms t ON t.id=o.academic_term_id WHERE o.id=$1',
      [offering.id],
    );
    expect(linked).toEqual({ course_id: course.id, academic_term_id: term.id, status: 'open', term_status: 'active' });
    const events = await db.query('SELECT action,entity_id FROM complete_academic_audit_events WHERE entity_id IN ($1,$2)', [term.id, offering.id]);
    expect(events).toHaveLength(4);
    expect(events.map((row: { action: string }) => row.action).sort()).toEqual(['ACADEMIC_OFFERING_CREATED','ACADEMIC_OFFERING_OPENED','ACADEMIC_TERM_ACTIVATED','ACADEMIC_TERM_CREATED'].sort());
  });

});
