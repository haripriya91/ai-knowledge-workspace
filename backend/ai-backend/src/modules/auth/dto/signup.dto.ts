import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  IsOptional,
  ValidateBy,
} from 'class-validator';
export class SignupDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
  @IsString()
  @MinLength(12)
  @MaxLength(72)
  @ValidateBy({
    name: 'passwordBytes',
    validator: {
      validate: (value) =>
        typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72,
      defaultMessage: () => 'Password must be at most 72 UTF-8 bytes.',
    },
  })
  password!: string;
  @IsOptional() @IsString() @MaxLength(80) name?: string;
}
