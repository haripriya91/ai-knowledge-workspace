import { Throttle } from '@nestjs/throttler';
import {
  Get,
  Body,
  Controller,
  Post,
  Res,
  UseGuards,
  HttpException,
} from '@nestjs/common';
import type { Response } from 'express';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { AiRequestDto } from './dto/ai-request.dto';
import { GetUser } from '../auth/get-user.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
@Throttle({ default: { limit: 12, ttl: 60000 } })
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}
  @Get('usage')
  @UseGuards(JwtAuthGuard)
  usage(@GetUser() user: JwtPayload) {
    return this.aiService.usage(user.userId);
  }

  @Post('process')
  @UseGuards(JwtAuthGuard)
  async processAi(
    @GetUser() user: JwtPayload,
    @Body() dto: AiRequestDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const controller = new AbortController();
    const closed = () => controller.abort();
    res.on('close', closed);
    try {
      return await this.aiService.processAiRequest(
        user.userId,
        dto,
        controller.signal,
      );
    } finally {
      res.off('close', closed);
    }
  }

  @Post('stream')
  @UseGuards(JwtAuthGuard)
  async stream(
    @GetUser() user: JwtPayload,
    @Body() dto: AiRequestDto,
    @Res() res: Response,
  ) {
    // Reject unauthorised callers with an HTTP error before opening SSE.
    await this.aiService.assertWorkspaceAccess(user.userId, dto.workspaceId);
    const controller = new AbortController();
    const closed = () => controller.abort();
    res.on('close', closed);
    res.status(200).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const send = (event: string, value: unknown) => {
      if (!controller.signal.aborted)
        res.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`);
    };
    const heartbeat = setInterval(() => {
      if (!controller.signal.aborted) res.write(': keep-alive\n\n');
    }, 15000);
    try {
      await this.aiService.stream(
        user.userId,
        dto,
        (text) => send('chunk', { text }),
        controller.signal,
        (meta) => send('meta', meta),
      );
      send('done', {});
    } catch (error) {
      const message =
        error instanceof HttpException
          ? error.message
          : 'The AI response could not be completed. Please try again later.';
      send('error', { message });
    } finally {
      clearInterval(heartbeat);
      res.off('close', closed);
      if (!res.writableEnded) res.end();
    }
  }
}
