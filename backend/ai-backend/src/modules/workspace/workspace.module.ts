import { WorkspaceAccessModule } from '../../common/access/workspace-access.module';
import { StorageModule } from '../../common/storage/storage.module';
import { Module } from '@nestjs/common';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';

@Module({
  imports: [StorageModule, WorkspaceAccessModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService],
})
export class WorkspaceModule {}
