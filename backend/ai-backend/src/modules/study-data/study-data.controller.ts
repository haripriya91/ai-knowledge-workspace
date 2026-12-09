import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { GetUser } from '../auth/get-user.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { NotesService, NoteWriteDto, NoteUpdateDto } from './notes.service';
import { ChatHistoryService } from './chat-history.service';
export class StudyQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  offset?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  before?: number;
}
@Controller('sources/:assetId')
@UseGuards(JwtAuthGuard)
export class StudyDataController {
  constructor(
    private readonly notes: NotesService,
    private readonly chat: ChatHistoryService,
  ) {}
  @Get('notes') list(
    @GetUser() u: JwtPayload,
    @Param('assetId', ParseUUIDPipe) id: string,
    @Query() q: StudyQuery,
  ) {
    return this.notes.list(
      u.userId,
      id,
      q.offset === undefined ? 0 : Number(q.offset),
    );
  }
  @Post('notes') create(
    @GetUser() u: JwtPayload,
    @Param('assetId', ParseUUIDPipe) id: string,
    @Body() dto: NoteWriteDto,
  ) {
    return this.notes.create(u.userId, id, dto);
  }
  @Patch('notes/:noteId') update(
    @GetUser() u: JwtPayload,
    @Param('assetId', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
    @Body() dto: NoteUpdateDto,
  ) {
    return this.notes.update(u.userId, id, noteId, dto);
  }
  @Delete('notes/:noteId') remove(
    @GetUser() u: JwtPayload,
    @Param('assetId', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ) {
    return this.notes.remove(u.userId, id, noteId);
  }
  @Get('chat') history(
    @GetUser() u: JwtPayload,
    @Param('assetId', ParseUUIDPipe) id: string,
    @Query() q: StudyQuery,
  ) {
    return this.chat.list(
      u.userId,
      id,
      q.version === undefined ? undefined : Number(q.version),
      q.before === undefined ? undefined : Number(q.before),
    );
  }
  @Delete('chat') clear(
    @GetUser() u: JwtPayload,
    @Param('assetId', ParseUUIDPipe) id: string,
    @Query() q: StudyQuery,
  ) {
    return this.chat.clear(
      u.userId,
      id,
      q.version === undefined ? undefined : Number(q.version),
    );
  }
}
