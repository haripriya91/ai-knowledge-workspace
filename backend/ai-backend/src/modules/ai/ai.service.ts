import { ChatHistoryService } from '../study-data/chat-history.service';
import { ConflictException } from '@nestjs/common';
import {
  Injectable,
  BadRequestException,
  ServiceUnavailableException,
  BadGatewayException,
} from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { AiRequestDto } from './dto/ai-request.dto';
import { PROMPTS } from './prompts/prompts';
import { AiResult, AiMetadata } from './types/ai.type';
import { PrismaService } from '../prisma/prisma.service';
import { PdfExtractorService } from './pdf-extractor.service';
import { Prisma, Asset } from '@prisma/client';
import { parseGeneratedArray } from './structured-results';
import { randomUUID } from 'crypto';
import { studyCacheKey } from './cache-key';
import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
type Job = {
  controller: AbortController;
  listeners: Set<(text: string) => void>;
  text: string;
  promise: Promise<AiResult>;
};
@Injectable()
export class AiService {
  // Process-local single-flight only. Multi-instance deployment needs a distributed lock/job store.
  private jobs = new Map<string, Job>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdf: PdfExtractorService,
    private readonly access: WorkspaceAccessService,
    private readonly history: ChatHistoryService,
  ) {}
  private client() {
    if (!process.env.CLAUDE_API_KEY)
      throw new ServiceUnavailableException(
        'Set CLAUDE_API_KEY in the backend .env to use AI tools.',
      );
    return new Anthropic({
      apiKey: process.env.CLAUDE_API_KEY,
      timeout: 90000,
      maxRetries: 1,
    });
  }
  private model() {
    return process.env.CLAUDE_MODEL || 'claude-haiku-4-5';
  }
  assertWorkspaceAccess(userId: string, workspaceId: string) {
    return this.access.requirePrivate(userId, workspaceId, true);
  }
  async loadContent(userId: string, dto: AiRequestDto) {
    await this.assertWorkspaceAccess(userId, dto.workspaceId);
    const asset = await this.prisma.asset.findUnique({
      where: { id: dto.assetId },
    });
    if (!asset || asset.workspaceId !== dto.workspaceId)
      throw new BadRequestException(
        'Select a source from the current workspace.',
      );
    if (!['pdf', 'docx', 'text'].includes(asset.type))
      throw new BadRequestException('Use a PDF, DOCX or text source.');
    let content = asset.extractedText;
    if (!content && asset.filePath && asset.type === 'pdf') {
      content = await this.pdf.extract(asset.filePath);
      await this.prisma.asset.update({
        where: { id: asset.id },
        data: { extractedText: content },
      });
    }
    if (!content?.trim())
      throw new BadRequestException(
        'This source has no readable text. Replace it with a readable document.',
      );
    if (content.length > 120000)
      throw new BadRequestException(
        'This document is too long. Use a shorter source.',
      );
    return { asset, content };
  }
  private prompt(dto: AiRequestDto, content: string) {
    switch (dto.action) {
      case 'summary':
        return PROMPTS.SUMMARY(content);
      case 'flashcards':
        return PROMPTS.FLASHCARDS(content);
      case 'quiz':
        return PROMPTS.QUIZ(content);
      case 'qna':
        if (!dto.question?.trim())
          throw new BadRequestException('Enter a question.');
        return PROMPTS.QNA(content, dto.question);
      case 'chat': {
        if (!dto.question?.trim())
          throw new BadRequestException('Enter a message.');
        const history = (dto.history || []).slice(-12);
        if (history.reduce((sum, item) => sum + item.text.length, 0) > 24000)
          throw new BadRequestException(
            'Conversation is too long. Clear chat and try again.',
          );
        return PROMPTS.CHAT(content, dto.question, history);
      }
      default:
        throw new BadRequestException('Unknown AI action.');
    }
  }
  private cached(
    asset: Asset,
    action: string,
    key: string,
    model: string,
  ): AiResult | null {
    const meta: AiMetadata = {
      source: 'cache',
      model,
      inputTokens: 0,
      outputTokens: 0,
    };
    if (
      action === 'summary' &&
      asset.summaryCache &&
      asset.summaryCacheKey === key
    )
      return {
        type: action,
        data: asset.summaryCache,
        meta: { ...meta, savedAt: asset.summaryCachedAt?.toISOString() },
      };
    try {
      if (
        action === 'flashcards' &&
        asset.flashcardCache &&
        asset.flashcardCacheKey === key
      )
        return {
          type: action,
          data: parseGeneratedArray(
            JSON.stringify(asset.flashcardCache),
            'flashcards',
          ),
          meta: { ...meta, savedAt: asset.flashcardCachedAt?.toISOString() },
        };
      if (action === 'quiz' && asset.quizCache && asset.quizCacheKey === key)
        return {
          type: action,
          data: parseGeneratedArray(JSON.stringify(asset.quizCache), 'quiz'),
          meta: { ...meta, savedAt: asset.quizCachedAt?.toISOString() },
        };
    } catch {
      /* Invalid legacy result is regenerated, never cast to a valid study set. */
    }
    return null;
  }
  private async generate(
    dto: AiRequestDto,
    asset: Asset,
    content: string,
    key: string,
    model: string,
    job: Job,
  ): Promise<AiResult> {
    if (job.controller.signal.aborted) throw new Error('Generation cancelled');
    const stream = this.client().messages.stream(
      {
        model,
        max_tokens: dto.action === 'quiz' ? 6500 : 3000,
        messages: [{ role: 'user', content: this.prompt(dto, content) }],
      },
      { signal: job.controller.signal },
    );
    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        job.text += event.delta.text;
        for (const listener of job.listeners) listener(event.delta.text);
      }
    }
    const final = await stream.finalMessage();
    if (job.controller.signal.aborted) throw new Error('Generation cancelled');
    if (final.stop_reason === 'max_tokens')
      throw new BadGatewayException(
        'AI response reached its output limit. Try a shorter document or narrower question.',
      );
    if (!job.text.trim())
      throw new BadGatewayException('AI returned no text. Please retry.');
    const data =
      dto.action === 'flashcards' || dto.action === 'quiz'
        ? parseGeneratedArray(job.text, dto.action)
        : job.text;
    const now = new Date();
    let change: Prisma.AssetUpdateManyMutationInput | undefined;
    if (dto.action === 'summary')
      change = {
        summaryCache: job.text,
        summaryCacheKey: key,
        summaryCachedAt: now,
      };
    if (dto.action === 'flashcards')
      change = {
        flashcardCache: data as unknown as Prisma.InputJsonValue,
        flashcardCacheKey: key,
        flashcardCachedAt: now,
      };
    if (dto.action === 'quiz')
      change = {
        quizCache: data as unknown as Prisma.InputJsonValue,
        quizCacheKey: key,
        quizCachedAt: now,
      };
    if (change) {
      // Do not save an answer for a file that was replaced/deleted during generation.
      const saved = await this.prisma.asset.updateMany({
        where: {
          id: asset.id,
          workspaceId: asset.workspaceId,
          filePath: asset.filePath,
          extractedText: content,
        },
        data: change,
      });
      if (!saved.count)
        throw new BadRequestException(
          'The source changed while generating. Select the current PDF and try again.',
        );
    }
    return {
      type: dto.action,
      data,
      question: dto.question,
      meta: {
        source: 'generated',
        model,
        savedAt: change ? now.toISOString() : undefined,
        inputTokens: final.usage.input_tokens,
        outputTokens: final.usage.output_tokens,
      },
    };
  }
  private async runChat(
    userId: string,
    dto: AiRequestDto,
    asset: Asset,
    content: string,
    onChunk: (text: string) => void,
    signal: AbortSignal,
    onMeta?: (meta: AiMetadata) => void,
  ) {
    const turn = await this.history.begin(
      userId,
      asset.id,
      asset.contentVersion,
      dto.question!.trim(),
      dto.requestId || randomUUID(),
    );
    const job = {
      controller: new AbortController(),
      listeners: new Set([onChunk]),
      text: '',
    } as unknown as Job;
    const abort = () => job.controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    const model = this.model();
    onMeta?.({ source: 'generated', model });
    try {
      const result = await this.generate(
        { ...dto, history: turn.history as AiRequestDto['history'] },
        asset,
        content,
        '',
        model,
        job,
      );
      if (!(await this.history.finish(turn, job.text, 'complete')))
        throw new ConflictException(
          'This conversation or source changed while answering. Reload chat.',
        );
      onMeta?.(result.meta!);
      return result;
    } catch (error) {
      await this.history.finish(
        turn,
        job.text,
        signal.aborted ? 'cancelled' : 'failed',
      );
      throw error;
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }
  private async run(
    userId: string,
    dto: AiRequestDto,
    onChunk: (text: string) => void,
    signal: AbortSignal,
    onMeta?: (meta: AiMetadata) => void,
  ): Promise<AiResult> {
    const { asset, content } = await this.loadContent(userId, dto);
    if (signal.aborted) throw new Error('Request cancelled');
    if (dto.action === 'chat') {
      if (!dto.question?.trim())
        throw new BadRequestException('Enter a message.');
      return this.runChat(userId, dto, asset, content, onChunk, signal, onMeta);
    }
    const model = this.model();
    const key = studyCacheKey(dto.action, content, model);
    const cached = this.cached(asset, dto.action, key, model);
    if (cached) {
      onMeta?.(cached.meta!);
      if (typeof cached.data === 'string') onChunk(cached.data);
      return cached;
    }
    // Chat is never response-cached: each question/history is a different request.
    const cacheable = ['summary', 'flashcards', 'quiz'].includes(dto.action);
    const jobKey = cacheable
      ? `${asset.id}:${key}`
      : `${asset.id}:${randomUUID()}`;
    let job = this.jobs.get(jobKey);
    // A just-cancelled generation must not be joined by a new request.
    if (job?.controller.signal.aborted) job = undefined;
    const source: AiMetadata['source'] = job ? 'shared' : 'generated';
    if (!job) {
      const next = {
        controller: new AbortController(),
        listeners: new Set<(text: string) => void>(),
        text: '',
        promise: undefined!,
      } as unknown as Job;
      next.promise = Promise.resolve()
        .then(() => this.generate(dto, asset, content, key, model, next))
        .finally(() => {
          if (this.jobs.get(jobKey) === next) this.jobs.delete(jobKey);
        });
      this.jobs.set(jobKey, next);
      job = next;
    }
    const current = job;
    onMeta?.({ source, model });
    current.listeners.add(onChunk);
    if (current.text) onChunk(current.text);
    let abort: (() => void) | undefined;
    try {
      const result = await Promise.race([
        current.promise,
        new Promise<never>((_resolve, reject) => {
          abort = () => reject(new Error('Request cancelled'));
          signal.addEventListener('abort', abort, { once: true });
          if (signal.aborted) abort();
        }),
      ]);
      const complete = { ...result, meta: { ...result.meta!, source } };
      onMeta?.(complete.meta);
      return complete;
    } finally {
      if (abort) signal.removeEventListener('abort', abort);
      current.listeners.delete(onChunk);
      if (!current.listeners.size) current.controller.abort();
    }
  }
  processAiRequest(
    userId: string,
    dto: AiRequestDto,
    signal: AbortSignal = new AbortController().signal,
  ): Promise<AiResult> {
    return this.run(userId, dto, () => {}, signal);
  }
  async stream(
    userId: string,
    dto: AiRequestDto,
    onChunk: (text: string) => void,
    signal: AbortSignal,
    onMeta?: (meta: AiMetadata) => void,
  ) {
    if (!['summary', 'chat'].includes(dto.action))
      throw new BadRequestException('Only summary and chat support streaming.');
    await this.run(userId, dto, onChunk, signal, onMeta);
  }
}
