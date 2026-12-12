import { DemoBudgetService } from './demo-budget.service';
import { StudyDataModule } from '../study-data/study-data.module';
import { WorkspaceAccessModule } from '../../common/access/workspace-access.module';
import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { StorageModule } from '../../common/storage/storage.module';
import { PdfExtractorService } from './pdf-extractor.service';
@Module({
  imports: [StorageModule, WorkspaceAccessModule, StudyDataModule],
  controllers: [AiController],
  providers: [AiService, PdfExtractorService, DemoBudgetService],
  exports: [AiService, PdfExtractorService],
})
export class AiModule {}
