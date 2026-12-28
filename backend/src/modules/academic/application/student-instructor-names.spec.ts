import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { AcademicOperationsService } from './academic-operations.service';
import { AcademicAuthorizationService } from './academic-authorization.service';
import { AcademicCatalogQueryDto } from '../presentation/dto/academic-catalog-query.dto';
import { AcademicStudentEnrollmentEntity } from '../infrastructure/persistence/academic-operations.entity';

describe('Student enrollment instructor names', () => {
  const section = { id: 'section-one', courseOfferingId: 'offering', enrollmentOpensAt: null, enrollmentClosesAt: null,
    courseOffering: { course: { id: 'course' }, term: { id: 'term' } } };
  const enrollment = { id: 'enrollment', sectionId: section.id, section, status: 'active', enrolledAt: new Date() };
  const find = jest.fn();
  const authorization = { assertStudentOwns: jest.fn() };
  const builder: Record<string, jest.Mock> = {};
  for (const name of ['innerJoinAndSelect', 'where', 'orderBy', 'addOrderBy', 'skip', 'take']) builder[name] = jest.fn(() => builder);
  builder.getManyAndCount = jest.fn();
  const getRepository = jest.fn(entity => entity === AcademicStudentEnrollmentEntity ? { createQueryBuilder: () => builder } : { find });
  const service = new AcademicOperationsService({ get: () => true } as unknown as ConfigService,
    { getRepository } as unknown as DataSource, authorization as unknown as AcademicAuthorizationService);
  beforeEach(() => {
    jest.clearAllMocks();
    authorization.assertStudentOwns.mockResolvedValue(undefined);
    builder.getManyAndCount.mockResolvedValue([[enrollment], 1]);
    find.mockResolvedValue([{ sectionId: section.id, teacher: { accountStatus: 'active', nameAr: 'مدرس', nameEn: 'Teacher', email: 'private@example.test', passwordHash: 'private' } }]);
  });
  it('returns public names only for the authenticated student enrollment', async () => {
    const result = await service.listMyEnrollments(new AcademicCatalogQueryDto(), { id: 'student' } as never);
    expect(authorization.assertStudentOwns).toHaveBeenCalledWith({ id: 'student' }, 'student');
    expect(builder.where).toHaveBeenCalledWith('enrollment.studentUserId = :userId', { userId: 'student' });
    expect(result.data[0].section.instructors).toEqual([{ nameAr: 'مدرس', nameEn: 'Teacher' }]);
    expect(JSON.stringify(result)).not.toContain('private');
    expect(find.mock.calls[0][0].where.status).toBe('active');
  });
  it('does not fetch instructor details for cancelled enrollments', async () => {
    builder.getManyAndCount.mockResolvedValue([[{ ...enrollment, status: 'cancelled' }], 1]);
    const result = await service.listMyEnrollments(new AcademicCatalogQueryDto(), { id: 'student' } as never);
    expect(find).not.toHaveBeenCalled();
    expect(result.data[0].section.instructors).toEqual([]);
  });
  it('performs no queries when student ownership is rejected', async () => {
    authorization.assertStudentOwns.mockRejectedValue(new Error('Denied'));
    await expect(service.listMyEnrollments(new AcademicCatalogQueryDto(), { id: 'other' } as never)).rejects.toThrow('Denied');
    expect(getRepository).not.toHaveBeenCalled();
  });
});
