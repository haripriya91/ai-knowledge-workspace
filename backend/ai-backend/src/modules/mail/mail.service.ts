import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  async sendEmail(to: string, subject: string, html: string) {
    if (
      process.env.MAIL_ENABLED !== 'true' ||
      !process.env.MAIL_API_KEY ||
      !process.env.MAIL_FROM
    ) {
      throw new ServiceUnavailableException(
        'Email delivery is not currently configured.',
      );
    }
    const result = await new Resend(process.env.MAIL_API_KEY).emails.send({
      from: process.env.MAIL_FROM,
      to,
      subject,
      html,
    });
    if (result.error)
      throw new ServiceUnavailableException(
        'Email delivery failed. Please try again later.',
      );
  }
  async sendActivationEmail(email: string, token: string) {
    return this.sendEmail(
      email,
      'Activate your account',
      `<a href="${process.env.FRONTEND_URL}/api/auth/activate?token=${token}">Activate account</a>`,
    );
  }
  async sendRegistrationSuccess(email: string) {
    return this.sendEmail(email, 'Welcome!', 'Your account is active.');
  }
  async sendForgotPassword(email: string, token: string) {
    return this.sendEmail(
      email,
      'Reset your password',
      `<a href="${process.env.FRONTEND_URL}/api/auth/reset-password?token=${token}">Reset password</a>`,
    );
  }
  async sendResetSuccess(email: string) {
    return this.sendEmail(
      email,
      'Password changed',
      'Your password has been updated.',
    );
  }
}
