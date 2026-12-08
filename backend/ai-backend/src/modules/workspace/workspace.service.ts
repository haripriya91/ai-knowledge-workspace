import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import {
  WORKSPACE_CARD_SELECT,
  PUBLIC_WORKSPACE_SELECT,
} from '../../common/access/public-select';
import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../../common/storage/s3.service';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3Service,
    private readonly access: WorkspaceAccessService,
  ) {}
  async create(userId: string, dto: CreateWorkspaceDto) {
    const workspace = await this.prisma.workspace.create({
      data: {
        name: dto.name || 'Untitled Workspace',
        description: dto.description,
        category: dto.category,
        thumbnail: dto.thumbnail,
        isPublic: false,

        workspaceUsers: { create: { userId, role: 'OWNER' } },
      },
    });

    return workspace;
  }

  private async requireOwner(userId: string, workspaceId: string) {
    const member = await this.access.requirePrivate(userId, workspaceId);
    if (member?.role !== 'OWNER')
      throw new ForbiddenException('Only the workspace owner can change it.');
  }
  async rename(userId: string, id: string, name: string) {
    await this.requireOwner(userId, id);
    if (!name?.trim() || name.trim().length > 120)
      throw new BadRequestException(
        'Use a workspace name between 1 and 120 characters.',
      );
    return this.prisma.workspace.update({
      where: { id },
      data: { name: name.trim() },
    });
  }
  async remove(userId: string, id: string) {
    await this.requireOwner(userId, id);
    const assets = await this.prisma.asset.findMany({
      where: { workspaceId: id },
    });
    // Delete storage first so a storage failure can be retried while DB references still exist.
    for (const asset of assets)
      if (asset.filePath) await this.storage.deleteFile(asset.filePath);
    await this.prisma.$transaction([
      this.prisma.asset.deleteMany({ where: { workspaceId: id } }),
      this.prisma.collection.deleteMany({ where: { workspaceId: id } }),
      this.prisma.workspaceUser.deleteMany({ where: { workspaceId: id } }),
      this.prisma.workspace.delete({ where: { id } }),
    ]);
    return { deleted: true };
  }

  async createPublic(_dto: CreateWorkspaceDto) {
    throw new ForbiddenException(
      'Public workspace publishing is managed separately.',
    );
  }

  async getUserWorkspaces(userId: string) {
    return this.prisma.workspace.findMany({
      where: { isPublic: false, workspaceUsers: { some: { userId } } },
      select: WORKSPACE_CARD_SELECT,
    });
  }

  async getPublicWorkspaces() {
    return this.prisma.workspace.findMany({
      where: { isPublic: true },
      select: PUBLIC_WORKSPACE_SELECT,
    });
  }

  async joinWorkspace(_userId: string, _workspaceId: string) {
    throw new ForbiddenException('Joining workspaces by ID is not supported.');
  }

  async getWorkspaceDetails(id: string, userId?: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id },
      select: { id: true, isPublic: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.isPublic) {
      return this.prisma.workspace.findUnique({
        where: { id },
        select: PUBLIC_WORKSPACE_SELECT,
      });
    }
    await this.access.requirePrivate(userId!, id);
    return this.prisma.workspace.findUnique({
      where: { id },
      select: {
        ...WORKSPACE_CARD_SELECT,
        workspaceUsers: {
          where: { userId },
          select: { userId: true, role: true },
        },
      },
    });
  }
}
