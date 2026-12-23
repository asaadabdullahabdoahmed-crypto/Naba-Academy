import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IDENTITY_ENTITIES, IdentityModule } from '../identity/identity.module';
import { AcademicCatalogService } from './application/academic-catalog.service';
import { AcademicStructureWriteService } from './application/academic-structure-write.service';
import { AcademicStructureWriteController } from './presentation/controllers/academic-structure-write.controller';
import { AcademicAuthorizationService } from './application/academic-authorization.service';
import { ACADEMIC_ENTITIES } from './infrastructure/persistence/academic-catalog.entity';
import { AcademicCatalogController } from './presentation/controllers/academic-catalog.controller';
import { StudentAcademicProfileController } from './student-academic-profile.controller';
import { TeachingCatalogService } from './application/teaching-catalog.service';
import { TeachingCatalogController } from './presentation/controllers/teaching-catalog.controller';
import { ACADEMIC_OPERATIONS_ENTITIES } from './infrastructure/persistence/academic-operations.entity';
import { AcademicOperationsService } from './application/academic-operations.service';
import { AcademicOperationsController } from './presentation/controllers/academic-operations.controller';
import { ASSESSMENT_ENTITIES } from './infrastructure/persistence/assessment.entity';
import { AssessmentService } from './application/assessment.service';
import { AssessmentController } from './presentation/controllers/assessment.controller';
import { ACADEMIC_WORKFLOW_ENTITIES } from './infrastructure/persistence/academic-workflow.entity';
import { AcademicWorkflowService } from './application/academic-workflow.service';
import { AcademicWorkflowController } from './presentation/controllers/academic-workflow.controller';
import { ProctoringGateway } from './presentation/proctoring.gateway';
import { COMPLETE_ACADEMIC_ENTITIES } from './infrastructure/persistence/complete-academic.entity';
import { CompleteAcademicService } from './application/complete-academic.service';
import { CompleteAcademicController } from './presentation/controllers/complete-academic.controller';
import { REMAINING_ACADEMIC_ENTITIES } from './infrastructure/persistence/remaining-academic.entity';
import { RemainingAcademicService } from './application/remaining-academic.service';
import { RemainingAcademicController } from './presentation/controllers/remaining-academic.controller';
import { PublicCompleteAcademicController } from './presentation/controllers/public-complete-academic.controller';

import { CollegeDeanController, DeanScopedController } from './presentation/controllers/college-dean.controller';

@Module({
  imports: [
    ConfigModule,
    IdentityModule,
    TypeOrmModule.forFeature([...ACADEMIC_ENTITIES, ...ACADEMIC_OPERATIONS_ENTITIES, ...ASSESSMENT_ENTITIES, ...ACADEMIC_WORKFLOW_ENTITIES, ...COMPLETE_ACADEMIC_ENTITIES, ...REMAINING_ACADEMIC_ENTITIES, ...IDENTITY_ENTITIES]),
  ],
  controllers: [CollegeDeanController, DeanScopedController, AcademicCatalogController, AcademicStructureWriteController, StudentAcademicProfileController, TeachingCatalogController, AcademicOperationsController, AssessmentController, AcademicWorkflowController, CompleteAcademicController, PublicCompleteAcademicController, RemainingAcademicController],
  providers: [AcademicCatalogService, AcademicStructureWriteService, AcademicAuthorizationService, TeachingCatalogService, AcademicOperationsService, AssessmentService, AcademicWorkflowService, ProctoringGateway, CompleteAcademicService, RemainingAcademicService],
})
export class AcademicModule {}
