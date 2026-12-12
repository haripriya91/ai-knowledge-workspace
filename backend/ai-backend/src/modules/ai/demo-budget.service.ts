import {
  Injectable,
  HttpException,
  ServiceUnavailableException,
  BadRequestException,
} from '@nestjs/common';
import { accountPolicy } from '../../common/account-policy';
import { PrismaService } from '../prisma/prisma.service';
import { integerSetting, flagSetting } from '../../common/demo-config';

@Injectable()
export class DemoBudgetService {
  constructor(private readonly prisma: PrismaService) {}
  async usage(userId: string) {
    const policy = accountPolicy();
    const used = await this.prisma.demoAiUsage.count({
      where: { actorId: userId, day: new Date().toISOString().slice(0, 10) },
    });
    return {
      dailyLimit: policy.dailyLimit,
      remaining: Math.max(0, policy.dailyLimit - used),
      resetAt: policy.resetAt,
      inputTokenLimit: policy.inputTokenLimit,
    };
  }
  model() {
    const model = process.env.CLAUDE_MODEL || 'claude-haiku-4-5';
    if (!['claude-haiku-4-5', 'claude-haiku-4-5-20251001'].includes(model))
      throw new ServiceUnavailableException(
        'AI generation currently supports the configured Haiku 4.5 model.',
      );
    return model;
  }
  enabled() {
    if (!flagSetting('AI_GENERATION_ENABLED'))
      this.limit(
        'New AI responses are temporarily paused. You can still open existing summaries, flashcards and quizzes.',
      );
  }
  inputLimit() {
    return integerSetting('AI_MAX_INPUT_TOKENS', 8000, 1, 100000);
  }
  outputLimit(action: string) {
    return Math.min(
      integerSetting('AI_MAX_OUTPUT_TOKENS', 4000, 1, 6500),
      action === 'quiz' ? 4000 : 2000,
    );
  }
  private limit(
    message = 'AI is temporarily unavailable because the usage limit has been reached. You can still read your sources and use your existing study material.',
  ): never {
    throw new HttpException({ code: 'ai_limit_reached', message }, 429);
  }
  async reserve(actorId: string, inputTokens: number, maxOutput: number) {
    this.enabled();
    if (
      !Number.isSafeInteger(inputTokens) ||
      inputTokens < 1 ||
      inputTokens > this.inputLimit()
    )
      throw new BadRequestException(
        'This request exceeds the AI input limit. Use a shorter source or question.',
      );
    const now = new Date(),
      month = now.toISOString().slice(0, 7),
      day = now.toISOString().slice(0, 10);
    // Haiku 4.5 standard rate ceiling: $1/M input and $5/M output, expressed in micro-USD.
    // No prompt caching/batch/long-context premium features are enabled by this application.
    // Reserve the full permitted input window plus a token-count safety margin,
    // rather than relying on the provider estimate matching final usage exactly.
    const reservedMicroUsd = this.inputLimit() + 1024 + maxOutput * 5;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(711202602::bigint)::text`;
      const monthly = await tx.demoAiUsage.aggregate({
        where: { month },
        _sum: { reservedMicroUsd: true },
      });
      if (
        (monthly._sum.reservedMicroUsd || 0) + reservedMicroUsd >
        integerSetting('AI_MONTHLY_BUDGET_MICRO_USD', 1000000)
      )
        this.limit();
      const daily = await tx.demoAiUsage.count({ where: { actorId, day } });
      if (
        daily >=
        integerSetting(
          actorId === '__operator__'
            ? 'AI_OPERATOR_DAILY_LIMIT'
            : 'AI_USER_DAILY_LIMIT',
          actorId === '__operator__' ? 30 : 3,
        )
      )
        this.limit(
          'You have reached your daily AI limit. Check your workspaces for the reset time. You can still read your sources and use your existing study material.',
        );
      // Stale reservations do not hold concurrency forever, but still consume their full budget.
      const active = {
        status: 'reserved',
        createdAt: { gt: new Date(now.getTime() - 180000) },
      };
      if (
        (await tx.demoAiUsage.count({ where: { ...active, actorId } })) >= 1 ||
        (await tx.demoAiUsage.count({ where: active })) >= 3
      )
        this.limit(
          'AI is busy. Wait for the current response to finish and try again.',
        );
      return tx.demoAiUsage.create({
        data: { actorId, month, day, reservedMicroUsd },
      });
    });
  }
  async finish(
    id: string,
    status: 'complete' | 'failed',
    usage?: { input_tokens: number; output_tokens: number },
  ) {
    // Never refund a reservation: cancelled/failed requests may already be billable.
    await this.prisma.demoAiUsage.update({
      where: { id },
      data: {
        status,
        finishedAt: new Date(),
        inputTokens: usage?.input_tokens,
        outputTokens: usage?.output_tokens,
      },
    });
  }
}
