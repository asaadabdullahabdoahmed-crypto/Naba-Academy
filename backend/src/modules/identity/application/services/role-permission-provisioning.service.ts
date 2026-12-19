import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  CANONICAL_ROLE_CODES,
  CanonicalRoleCode,
} from '../../domain/identity.types';
import { PermissionEntity } from '../../infrastructure/persistence/entities/permission.entity';
import { RoleEntity } from '../../infrastructure/persistence/entities/role.entity';

export interface RolePermissionGrant {
  roleCode: CanonicalRoleCode;
  permissionCode: string;
}

export interface ApprovedRolePermissionMatrix {
  status: 'approved';
  approvalReference: string;
  grants: RolePermissionGrant[];
}

export interface RolePermissionProvisioningResult {
  added: number;
  alreadyPresent: number;
}

@Injectable()
export class RolePermissionProvisioningService {
  constructor(private readonly dataSource: DataSource) {}

  async provision(matrix: unknown): Promise<RolePermissionProvisioningResult> {
    const approvedMatrix = this.validateMatrix(matrix);

    return this.dataSource.transaction(async (manager) => {
      let added = 0;
      let alreadyPresent = 0;

      for (const grant of approvedMatrix.grants) {
        const role = await manager.findOne(RoleEntity, {
          where: { code: grant.roleCode },
        });
        const permission = await manager.findOne(PermissionEntity, {
          where: { code: grant.permissionCode },
        });
        if (!role || !permission) {
          throw new BadRequestException(
            `Unknown canonical role or permission: ${grant.roleCode}/${grant.permissionCode}`,
          );
        }

        const inserted = (await manager.query(
          `INSERT INTO "role_permissions" ("role_id", "permission_id", "approval_reference")
           VALUES ($1, $2, $3)
           ON CONFLICT ("role_id", "permission_id") DO NOTHING
           RETURNING "role_id"`,
          [role.id, permission.id, approvedMatrix.approvalReference.trim()],
        )) as Array<{ role_id: string }>;

        if (inserted.length > 0) added += 1;
        else alreadyPresent += 1;
      }

      return { added, alreadyPresent };
    });
  }

  private validateMatrix(matrix: unknown): ApprovedRolePermissionMatrix {
    if (!matrix || typeof matrix !== 'object' || Array.isArray(matrix)) {
      throw new BadRequestException('An owner-approved permission matrix is required');
    }

    const candidate = matrix as Partial<ApprovedRolePermissionMatrix>;
    const matrixKeys = Object.keys(matrix);
    if (
      matrixKeys.length !== 3 ||
      matrixKeys.some((key) => !['status', 'approvalReference', 'grants'].includes(key)) ||
      candidate.status !== 'approved' ||
      typeof candidate.approvalReference !== 'string' ||
      !candidate.approvalReference.trim() ||
      candidate.approvalReference.trim().length > 120 ||
      !Array.isArray(candidate.grants) ||
      candidate.grants.length === 0
    ) {
      throw new BadRequestException(
        'The matrix must be approved, reference an owner decision, and contain grants',
      );
    }

    const seen = new Set<string>();
    for (const grant of candidate.grants) {
      if (
        !grant ||
        typeof grant !== 'object' ||
        Object.keys(grant).length !== 2 ||
        Object.keys(grant).some((key) => !['roleCode', 'permissionCode'].includes(key)) ||
        !CANONICAL_ROLE_CODES.includes(grant.roleCode) ||
        typeof grant.permissionCode !== 'string' ||
        !grant.permissionCode.trim() ||
        grant.permissionCode !== grant.permissionCode.trim()
      ) {
        throw new BadRequestException('Every grant must use a canonical role and permission code');
      }
      const key = `${grant.roleCode}\u0000${grant.permissionCode}`;
      if (seen.has(key)) {
        throw new BadRequestException('Duplicate role-permission grants are not allowed');
      }
      seen.add(key);
    }

    return candidate as ApprovedRolePermissionMatrix;
  }
}
