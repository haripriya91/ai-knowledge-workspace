import { Module } from '@nestjs/common';
import { WorkspaceAccessModule } from '../../common/access/workspace-access.module';
import { StudyDataController } from './study-data.controller';
import { NotesService } from './notes.service';
import { ChatHistoryService } from './chat-history.service';
@Module({
  imports: [WorkspaceAccessModule],
  controllers: [StudyDataController],
  providers: [NotesService, ChatHistoryService],
  exports: [ChatHistoryService],
})
export class StudyDataModule {}
