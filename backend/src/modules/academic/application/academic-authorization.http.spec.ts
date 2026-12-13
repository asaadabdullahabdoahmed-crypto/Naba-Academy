import {
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  INestApplication,
  Injectable,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Request } from 'express';
import request from 'supertest';
import { RolePermissionEntity } from '../../identity/infrastructure/persistence/entities/role-permission.entity';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { Permissions } from '../../identity/presentation/decorators/permissions.decorator';
import { Roles } from '../../identity/presentation/decorators/roles.decorator';
import { RolesGuard } from '../../identity/presentation/guards/roles.guard';
import { AcademicAuthorizationService } from './academic-authorization.service';

const user = {
  id: '10000000-0000-4000-8000-000000000001',
  accountStatus: 'active',
  emailVerifiedAt: new Date(),
} as UserEntity;
const departmentA = '20000000-0000-4000-8000-000000000001';
const departmentB = '20000000-0000-4000-8000-000000000002';
const roleId = '30000000-0000-4000-8000-000000000001';
const permissionCode = 'academic.students.read';

@Injectable()
class TestAuthenticatedIdentityGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: UserEntity }>();
    request.user = user;
    return true;
  }
}

@Controller('authorization-test/departments')
@UseGuards(TestAuthenticatedIdentityGuard, RolesGuard)
class ScopedAuthorizationTestController {
  constructor(private readonly authorization: AcademicAuthorizationService) {}

  @Get(':departmentId/students')
  @Roles('department_head')
  @Permissions(permissionCode)
  async listStudents(
    @Req() request: Request & { user: UserEntity },
  ): Promise<{ departmentId: string }> {
    const departmentId = request.params.departmentId;
    await this.authorization.assertScopedPermission(request.user, {
      permissionCode,
      roleCodes: ['department_head'],
      scopeType: 'department',
      scopeId: departmentId,
    });
    return { departmentId };
  }
}

describe('scoped authorization over HTTP', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const roleAssignments = {
      find: jest.fn().mockResolvedValue([
        {
          roleId,
          role: { code: 'department_head' },
          scopeType: 'department',
          scopeId: departmentA,
          revokedAt: null,
          assignedAt: new Date(Date.now() - 60_000),
        } as UserRoleAssignmentEntity,
      ]),
    };
    const rolePermissions = {
      find: jest.fn().mockResolvedValue([
        {
          roleId,
          permission: { code: permissionCode },
        } as RolePermissionEntity,
      ]),
    };
    const departments = {
      findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === departmentA
          ? {
              id: departmentA,
              status: 'active',
              deletedAt: null,
              college: {
                status: 'active',
                deletedAt: null,
                universityId: null,
                university: null,
              },
            }
          : null,
      ),
    };
    const authorization = new AcademicAuthorizationService(
      roleAssignments,
      rolePermissions,
      departments as never,
      { findOne: jest.fn() },
      { findOne: jest.fn() },
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [ScopedAuthorizationTestController],
      providers: [
        TestAuthenticatedIdentityGuard,
        RolesGuard,
        { provide: Reflector, useValue: new Reflector() },
        {
          provide: getRepositoryToken(UserRoleAssignmentEntity),
          useValue: roleAssignments,
        },
        {
          provide: getRepositoryToken(RolePermissionEntity),
          useValue: rolePermissions,
        },
        { provide: AcademicAuthorizationService, useValue: authorization },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows the assigned department and denies a different department', async () => {
    await request(app.getHttpServer())
      .get(`/authorization-test/departments/${departmentA}/students`)
      .expect(200)
      .expect({ departmentId: departmentA });

    await request(app.getHttpServer())
      .get(`/authorization-test/departments/${departmentB}/students`)
      .expect(403);
  });
});
