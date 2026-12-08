import { Controller, Get, Param, Patch, Delete } from '@nestjs/common';
import { WorkspaceService } from './workspace.service';
import { UseGuards, Post, Body } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { GetUser } from '../auth/get-user.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { OptionalJwtAuthGuard } from '../auth/interfaces/optional-jwt.guard';

@Controller('workspaces')
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  createWorkspace(
    @GetUser() user: JwtPayload,
    @Body() dto: CreateWorkspaceDto,
  ) {
    return this.workspaceService.create(user.userId, dto);
  }

  @Post('publicWorkspaces')
  @UseGuards(JwtAuthGuard)
  createPublicWorkspace(@Body() dto: CreateWorkspaceDto) {
    return this.workspaceService.createPublic(dto);
  }

  @Get('publicWorkspaces')
  getPublicWorkspaces() {
    return this.workspaceService.getPublicWorkspaces();
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  getMyWorkspaces(@GetUser() user: JwtPayload) {
    return this.workspaceService.getUserWorkspaces(user.userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  rename(
    @GetUser() user: JwtPayload,
    @Param('id') id: string,
    @Body('name') name: string,
  ) {
    return this.workspaceService.rename(user.userId, id, name);
  }
  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@GetUser() user: JwtPayload, @Param('id') id: string) {
    return this.workspaceService.remove(user.userId, id);
  }

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  joinWorkspace(@GetUser() user: JwtPayload, @Param('id') workspaceId: string) {
    return this.workspaceService.joinWorkspace(user.userId, workspaceId);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  getWorkspace(
    @Param('id') id: string,
    @GetUser() user?: JwtPayload, // optional
  ) {
    return this.workspaceService.getWorkspaceDetails(id, user?.userId);
  }
}
