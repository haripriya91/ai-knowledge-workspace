import {
  IsIn,
  IsString,
  IsOptional,
  MaxLength,
  IsArray,
  ArrayMaxSize,
  ValidateNested,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
export type AiAction = 'summary' | 'qna' | 'chat' | 'flashcards' | 'quiz';
export class HistoryMessage {
  @IsIn(['user', 'assistant']) role!: 'user' | 'assistant';
  @IsString() @MaxLength(12000) text!: string;
}
export class AiRequestDto {
  @IsIn(['summary', 'qna', 'chat', 'flashcards', 'quiz']) action!: AiAction;
  @IsUUID() workspaceId!: string;
  @IsUUID() assetId!: string;
  @IsOptional() @IsString() @MaxLength(4000) question?: string;
  @IsOptional() @IsUUID() requestId?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => HistoryMessage)
  history?: HistoryMessage[];
}
