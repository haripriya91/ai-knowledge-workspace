import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { MailService } from '../mail/mail.service';
import {
  accountPolicy,
  PRIVACY_NOTICE_VERSION,
} from '../../common/account-policy';
import { integerSetting, registrationEnabled } from '../../common/demo-config';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}
  private email(value: string) {
    return value.trim().toLowerCase();
  }
  registrationInfo() {
    return accountPolicy();
  }
  async signup(
    email: string,
    password: string,
    name?: string,
    privacyNoticeVersion = PRIVACY_NOTICE_VERSION,
  ) {
    if (privacyNoticeVersion !== PRIVACY_NOTICE_VERSION)
      throw new BadRequestException(
        'Please review the current Privacy Notice before creating your account.',
      );
    if (!registrationEnabled())
      throw new ServiceUnavailableException(
        'Registration is temporarily closed. Public previews remain available.',
      );
    email = this.email(email);
    if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72)
      throw new BadRequestException(
        'Use at least 12 characters and no more than 72 UTF-8 bytes for your password.',
      );
    const hash = await bcrypt.hash(password, 12);
    try {
      await this.prisma.$transaction(async (tx) => {
        // Transaction-scoped lock serialises the capacity check across instances.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(711202601::bigint)::text`;
        if (await tx.user.findUnique({ where: { email } }))
          throw new ConflictException(
            'Unable to register with these details. Try signing in.',
          );
        if ((await tx.user.count()) >= integerSetting('DEMO_MAX_USERS', 50))
          throw new ServiceUnavailableException(
            'Registration has reached its current capacity. You can still explore public workspaces.',
          );
        await tx.user.create({
          data: {
            email,
            password: hash,
            name: name?.trim() || null,
            isActive: true,
            emailVerified: false,
            privacyNoticeVersion,
            privacyAcknowledgedAt: new Date(),
          },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002')
        throw new ConflictException(
          'Unable to register with these details. Try signing in.',
        );
      throw error;
    }
    return {
      message: 'Your account is ready. Sign in to start learning.',
      emailVerified: false,
    };
  }
  // Deliberately unavailable, including for previously issued tokens.
  async activate(_token: string) {
    throw new ServiceUnavailableException(
      'Email confirmation is not required to start using your account.',
    );
  }
  async forgotPassword(_email: string) {
    throw new ServiceUnavailableException(
      'Password recovery is being developed. Keep your password safe.',
    );
  }
  async resetPassword(_token: string, _password: string) {
    throw new ServiceUnavailableException(
      'Password recovery is being developed. Keep your password safe.',
    );
  }
  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: this.email(email) },
    });
    // Perform password work even when the account does not exist.
    const matches = await bcrypt.compare(
      password,
      user?.password ||
        '$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW',
    );
    if (!user?.isActive || !matches)
      throw new UnauthorizedException('Invalid credentials');
    return { accessToken: this.jwtService.sign({ sub: user.id }) };
  }
  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, emailVerified: true },
    });
  }
}
