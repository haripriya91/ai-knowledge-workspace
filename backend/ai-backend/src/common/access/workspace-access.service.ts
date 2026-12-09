import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../modules/prisma/prisma.service';

@Injectable()
export class WorkspaceAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async requirePrivate(userId: string, workspaceId: string, write = false) {
    if (!userId)
      throw new UnauthorizedException('Sign in to access this workspace.');
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, isPublic: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.isPublic)
      throw new ForbiddenException(
        'Public workspaces are read-only. Study tools require a private workspace.',
      );
    const membership = await this.prisma.workspaceUser.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
    });
    if (
      !membership ||
      (write && !['OWNER', 'ADMIN', 'MEMBER'].includes(membership.role))
    )
      throw new ForbiddenException(
        'You do not have permission for this workspace.',
      );
    return membership;
  }
  async requireSource(userId: string, assetId: string, write = false) {
    const asset = await this.prisma.asset.findUnique({
      where: { id: assetId },
      select: { id: true, workspaceId: true, contentVersion: true },
    });
    if (!asset) throw new NotFoundException('Source not found');
    await this.requirePrivate(userId, asset.workspaceId, write);
    return asset;
  }
}
