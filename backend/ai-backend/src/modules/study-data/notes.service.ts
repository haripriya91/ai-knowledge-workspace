import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
export class NoteWriteDto {
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsString() @MaxLength(20000) body!: string;
  @IsOptional()
  @IsIn(['cream', 'lavender', 'mint', 'peach', 'blue'])
  color?: string;
  @IsOptional() @IsBoolean() pinned?: boolean;
}
export class NoteUpdateDto extends NoteWriteDto {
  @IsInt() @Min(1) @Max(2147483647) revision!: number;
}
@Injectable()
export class NotesService {
  constructor(
    private readonly db: PrismaService,
    private readonly access: WorkspaceAccessService,
  ) {}
  private content(dto: NoteWriteDto) {
    if (!dto.body.trim())
      throw new BadRequestException('Write something before saving your note.');
    return {
      title: dto.title?.trim() || '',
      body: dto.body.trim(),
      color: dto.color || 'cream',
      pinned: dto.pinned ?? false,
    };
  }
  async list(userId: string, assetId: string, offset = 0) {
    const asset = await this.access.requireSource(userId, assetId);
    const where = { userId, assetId };
    const [notes, count] = await this.db.$transaction([
      this.db.note.findMany({
        where,
        orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }, { id: 'asc' }],
        skip: offset,
        take: 50,
      }),
      this.db.note.count({ where }),
    ]);
    return { notes, count, sourceVersion: asset.contentVersion };
  }
  async create(userId: string, assetId: string, dto: NoteWriteDto) {
    const asset = await this.access.requireSource(userId, assetId);
    return this.db.note.create({
      data: {
        ...this.content(dto),
        userId,
        assetId,
        sourceVersion: asset.contentVersion,
      },
    });
  }
  async update(
    userId: string,
    assetId: string,
    id: string,
    dto: NoteUpdateDto,
  ) {
    await this.access.requireSource(userId, assetId);
    const note = await this.db.note.findFirst({
      where: { id, userId, assetId },
    });
    if (!note) throw new NotFoundException('Note not found');
    const updated = await this.db.note.updateMany({
      where: { id, userId, assetId, revision: dto.revision },
      data: { ...this.content(dto), revision: { increment: 1 } },
    });
    if (!updated.count)
      throw new ConflictException(
        'This note changed in another tab. Keep your draft and reload notes before saving again.',
      );
    return this.db.note.findUniqueOrThrow({ where: { id } });
  }
  async remove(userId: string, assetId: string, id: string) {
    await this.access.requireSource(userId, assetId);
    const result = await this.db.note.deleteMany({
      where: { id, userId, assetId },
    });
    if (!result.count) throw new NotFoundException('Note not found');
    return { deleted: true };
  }
}
