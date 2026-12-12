import { Throttle } from '@nestjs/throttler';
import { Body, Controller, Post, Get, Query, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt.guard';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { Request } from 'express';
import { GetUser } from './get-user.decorator';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // =========================
  // SIGNUP
  // =========================
  @Get('registration-info')
  registrationInfo() {
    return this.authService.registrationInfo();
  }

  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('signup')
  signup(@Body() dto: SignupDto) {
    return this.authService.signup(
      dto.email,
      dto.password,
      dto.name,
      dto.privacyNoticeVersion,
    );
  }

  // =========================
  // ACTIVATE ACCOUNT
  // =========================
  @Get('activate')
  activate(@Query('token') token: string) {
    return this.authService.activate(token);
  }

  // =========================
  // LOGIN
  // =========================
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  // =========================
  // FORGOT PASSWORD
  // =========================
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('forgot-password')
  forgotPassword(@Body('email') email: string) {
    return this.authService.forgotPassword(email);
  }

  // =========================
  // RESET PASSWORD
  // =========================
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('reset-password')
  resetPassword(
    @Body('token') token: string,
    @Body('newPassword') newPassword: string,
  ) {
    return this.authService.resetPassword(token, newPassword);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getProfile(@GetUser() user: JwtPayload) {
    return this.authService.getProfile(user.userId);
  }
}
