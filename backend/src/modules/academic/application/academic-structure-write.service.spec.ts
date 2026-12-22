import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { AcademicStructureWriteService } from './academic-structure-write.service';
import { StructureKind } from '../presentation/dto/academic-structure-write.dto';
import { AcademicStructureWriteController } from '../presentation/controllers/academic-structure-write.controller';
import { GLOBAL_ADMIN_KEY } from '../../identity/presentation/decorators/global-admin.decorator';
import { ROLES_KEY } from '../../identity/presentation/decorators/roles.decorator';
import { PERMISSIONS_KEY } from '../../identity/presentation/decorators/permissions.decorator';

describe('Academic structure writes', () => {
  it.each(['create', 'rename'] as const)('requires global administrator and persisted structure permission on %s', method => {
    const handler = AcademicStructureWriteController.prototype[method];
    expect(Reflect.getMetadata(GLOBAL_ADMIN_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['system_admin']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['academic.structure.manage']);
  });
  const actor = '00000000-0000-4000-8000-000000000001';
  const id = '00000000-0000-4000-8000-000000000002';
  const input = { code: 'NABA', nameAr: 'نبأ', nameEn: 'Naba' };
  function fixture(enabled = true) {
    const manager = { query: jest.fn() };
    const transaction = jest.fn(async callback => callback(manager));
    const service = new AcademicStructureWriteService(
      { transaction } as never, { get: () => enabled } as never,
    );
    return { manager, transaction, service };
  }
  it('fails closed while writes are disabled', async () => {
    const { service, transaction } = fixture(false);
    await expect(service.create(StructureKind.Universities, input, actor)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(transaction).not.toHaveBeenCalled();
  });
  it('creates and audits within one transaction', async () => {
    const { manager, service, transaction } = fixture();
    manager.query.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([]);
    await expect(service.create(StructureKind.Universities, input, actor)).resolves.toEqual({ id });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(manager.query).toHaveBeenNthCalledWith(1, expect.stringContaining('INSERT INTO "universities"'), ['NABA', 'نبأ', 'Naba', 'active']);
    expect(manager.query).toHaveBeenNthCalledWith(2, expect.stringContaining('complete_academic_audit_events'), [actor, 'ACADEMIC_STRUCTURE_CREATED', 'universities', id, expect.any(String)]);
  });
  it('creates a course under an active department and audits it atomically', async () => {
    const { manager, service } = fixture();
    manager.query.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([]);
    await expect(service.create(StructureKind.Courses, { ...input, parentId: id }, actor)).resolves.toEqual({ id });
    expect(manager.query).toHaveBeenNthCalledWith(1, expect.stringContaining('FROM departments d JOIN colleges'), [id]);
    expect(manager.query).toHaveBeenNthCalledWith(2, expect.stringContaining('INSERT INTO "courses"'), ['NABA', 'نبأ', 'Naba', 'active', id]);
    expect(manager.query).toHaveBeenNthCalledWith(3, expect.stringContaining('complete_academic_audit_events'), [actor, 'ACADEMIC_STRUCTURE_CREATED', 'courses', id, expect.any(String)]);
  });
  it('rejects a course without a department or with a credential', async () => {
    const { service, transaction } = fixture();
    await expect(service.create(StructureKind.Courses, input, actor)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create(StructureKind.Courses, { ...input, parentId: id, credentialLevelId: id }, actor)).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });
  it('rejects a course under an unavailable department', async () => {
    const { manager, service } = fixture();
    manager.query.mockResolvedValueOnce([]);
    await expect(service.create(StructureKind.Courses, { ...input, parentId: id }, actor)).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.query).toHaveBeenCalledTimes(1);
  });
  it('rejects a missing parent before mutation', async () => {
    const { manager, service } = fixture();
    manager.query.mockResolvedValueOnce([]);
    await expect(service.create(StructureKind.Colleges, { ...input, parentId: id }, actor)).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.query).toHaveBeenCalledTimes(1);
  });
  it('rejects an unexpected relationship', async () => {
    const { service, transaction } = fixture();
    await expect(service.create(StructureKind.Universities, { ...input, parentId: id }, actor)).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });
  it('rejects duplicate codes', async () => {
    const { manager, service } = fixture();
    manager.query.mockRejectedValueOnce({ code: '23505' });
    await expect(service.create(StructureKind.Universities, input, actor)).rejects.toBeInstanceOf(ConflictException);
  });
  it('renames only the names and records before and after', async () => {
    const { manager, service } = fixture();
    manager.query.mockResolvedValueOnce([{ id, code: 'NABA', name_ar: 'قديم', name_en: 'Old' }]).mockResolvedValue([]);
    await expect(service.rename(StructureKind.Universities, id, input, actor)).resolves.toEqual({ id });
    expect(manager.query).toHaveBeenNthCalledWith(2, expect.stringContaining('SET name_ar=$1,name_en=$2,updated_at=NOW()'), ['نبأ', 'Naba', id]);
    expect(manager.query).toHaveBeenNthCalledWith(3, expect.stringContaining('complete_academic_audit_events'), [actor, 'ACADEMIC_STRUCTURE_RENAMED', 'universities', id, expect.stringContaining('"before"')]);
  });
});
