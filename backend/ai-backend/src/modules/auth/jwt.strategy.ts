import { Injectable, UnauthorizedException } from '@nestjs/common';
import { jwtSecret } from './jwt-secret';
import { PrismaService } from '../prisma/prisma.service';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: jwtSecret(),
    });
  }

  async validate(payload: { sub?: string }) {
    if (typeof payload.sub !== 'string' || !payload.sub)
      throw new UnauthorizedException('Invalid session');
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, isActive: true },
    });
    if (!user?.isActive) throw new UnauthorizedException('Invalid session');
    return { userId: user.id };
  }
}
