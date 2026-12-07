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
    const member = await this.prisma.workspaceUser.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
    });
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

  async createPublic(dto: CreateWorkspaceDto) {
    return this.prisma.workspace.create({
      data: {
        name: dto.name || 'Untitled',
        description: dto.description,
        category: dto.category,
        thumbnail: dto.thumbnail,
        isPublic: true,
      },
    });
  }

  async getUserWorkspaces(userId: string) {
    return this.prisma.workspace.findMany({
      where: {
        workspaceUsers: {
          some: { userId },
        },
      },
      include: {
        assets: true,
      },
    });
  }

  async getPublicWorkspaces() {
    return this.prisma.workspace.findMany({
      where: {
        isPublic: true,
      },
      include: {
        assets: true,
      },
    });
  }

  async joinWorkspace(userId: string, workspaceId: string) {
    return this.prisma.workspaceUser.create({
      data: {
        userId,
        workspaceId,
        role: 'MEMBER',
      },
    });
  }

  async getWorkspaceDetails(id: string, userId?: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id },
      include: {
        assets: true,
        workspaceUsers: userId
          ? {
              where: { userId },
              select: { userId: true, role: true },
            }
          : false,
      },
    });
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }

    if (workspace.isPublic) {
      return workspace;
    }

    const hasAccess = workspace.workspaceUsers?.length > 0;

    if (!userId)
      throw new UnauthorizedException('Sign in to access this workspace.');
    if (!hasAccess)
      throw new ForbiddenException('You do not have access to this workspace.');

    return workspace;
  }
}
