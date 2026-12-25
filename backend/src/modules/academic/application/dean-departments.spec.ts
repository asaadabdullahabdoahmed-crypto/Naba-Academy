import { ForbiddenException } from '@nestjs/common';
import { AcademicStructureWriteService } from './academic-structure-write.service';
import { StructureKind } from '../presentation/dto/academic-structure-write.dto';

describe('Dean department isolation', () => {
  const actorId = 'dean-user';
  const collegeId = 'assigned-college';

  let service: any;
  let manager: any;

  beforeEach(() => {
    manager = {
      query: jest.fn(),
    };

    service = Object.create(
      AcademicStructureWriteService.prototype,
    );

    service.dataSource = {
      transaction: jest.fn(
        async (callback: any) => callback(manager),
      ),
    };

    jest.spyOn(service, 'assertEnabled')
      .mockImplementation(() => undefined);
  });

  it('rejects a dean without an active college appointment', async () => {
    manager.query.mockResolvedValueOnce([]);

    await expect(
      service.listDeanDepartments(actorId),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(manager.query).toHaveBeenCalledTimes(1);
  });

  it('lists departments only from the assigned college', async () => {
    const departments = [
      {
        id: 'department-one',
        code: 'AI',
        nameAr: 'الذكاء الاصطناعي',
        nameEn: 'Artificial Intelligence',
        status: 'active',
      },
    ];

    manager.query
      .mockResolvedValueOnce([{ id: collegeId }])
      .mockResolvedValueOnce(departments);

    await expect(
      service.listDeanDepartments(actorId),
    ).resolves.toEqual(departments);

    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('college_id = $1'),
      [collegeId],
    );
  });

  it('rejects ambiguous college assignments', async () => {
    manager.query.mockResolvedValueOnce([
      { id: 'college-one' },
      { id: 'college-two' },
    ]);

    await expect(
      service.listDeanDepartments(actorId),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents renaming a department outside the assigned college', async () => {
    manager.query
      .mockResolvedValueOnce([{ id: collegeId }])
      .mockResolvedValueOnce([]);

    await expect(
      service.rename(
        StructureKind.Departments,
        'foreign-department',
        {
          nameAr: 'اسم جديد',
          nameEn: 'New name',
        },
        actorId,
        true,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(manager.query).toHaveBeenCalledTimes(2);

    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/college_id\s*=\s*\$2\b/),
      ['foreign-department', collegeId],
    );
  });

  it.each([
    StructureKind.Programs,
    StructureKind.Courses,
  ])('rejects foreign programs and courses: %s', async (kind) => {
    manager.query
      .mockResolvedValueOnce([{ id: collegeId }])
      .mockResolvedValueOnce([]);

    await expect(
      service.rename(
        kind,
        'foreign-record',
        {
          nameAr: 'اسم جديد',
          nameEn: 'New name',
        },
        actorId,
        true,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(manager.query).toHaveBeenCalledTimes(2);
    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/college_id\s*=\s*\$2\b/),
      ['foreign-record', collegeId],
    );
  });
});
