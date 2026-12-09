import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  MaxLength,
} from 'class-validator';
export class CreateAssetDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsString() @IsNotEmpty() workspaceId!: string;
  @IsIn(['pdf', 'docx', 'text']) type!: 'pdf' | 'docx' | 'text';
  @IsOptional() @IsString() @MaxLength(120000) text?: string;
}

export class TextSourceDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsString() @MaxLength(120000) text!: string;
}
