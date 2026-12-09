import { Prisma } from '@prisma/client';
import {
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceAccessService } from '../../common/access/workspace-access.service';
export type ChatTurn = {
  id: string;
  userId: string;
  assetId: string;
  sourceVersion: number;
  generation: number;
  requestId: string;
  turn: number;
  history: { role: string; text: string }[];
};
@Injectable()
export class ChatHistoryService {
  constructor(
    private readonly db: PrismaService,
    private readonly access: WorkspaceAccessService,
  ) {}
  async list(
    userId: string,
    assetId: string,
    version?: number,
    before?: number,
  ) {
    const asset = await this.access.requireSource(userId, assetId);
    const sourceVersion = version ?? asset.contentVersion;
    const conversation = await this.db.conversation.findUnique({
      where: {
        userId_assetId_sourceVersion: { userId, assetId, sourceVersion },
      },
    });
    const versions = await this.db.conversation.findMany({
      where: { userId, assetId },
      select: { sourceVersion: true },
      orderBy: { sourceVersion: 'desc' },
    });
    if (!conversation)
      return {
        messages: [],
        sourceVersion,
        currentVersion: asset.contentVersion,
        versions: versions.map((v) => v.sourceVersion),
        hasMore: false,
      };
    const rows = await this.db.chatMessage.findMany({
      where: {
        conversationId: conversation.id,
        ...(before ? { turn: { lt: before } } : {}),
      },
      orderBy: [{ turn: 'desc' }, { role: 'asc' }],
      take: 51,
      select: {
        id: true,
        role: true,
        text: true,
        status: true,
        turn: true,
        createdAt: true,
      },
    });
    const hasMore = rows.length > 50;
    // Page by complete turns so a user/assistant pair is never split.
    const cutoff = hasMore ? rows[49].turn : 0;
    const messages = (
      hasMore ? rows.filter((m) => m.turn >= cutoff) : rows
    ).sort((a, b) => a.turn - b.turn || b.role.localeCompare(a.role));
    return {
      messages: messages.map((m) =>
        m.status === 'pending' && m.createdAt.getTime() < Date.now() - 120000
          ? { ...m, status: 'failed' }
          : m,
      ),
      sourceVersion,
      currentVersion: asset.contentVersion,
      versions: versions.map((v) => v.sourceVersion),
      hasMore,
      beforeTurn: messages[0]?.turn,
    };
  }
  async clear(userId: string, assetId: string, version?: number) {
    const asset = await this.access.requireSource(userId, assetId);
    return this.db.$transaction(async (tx) => {
      const conversation = await tx.conversation.findUnique({
        where: {
          userId_assetId_sourceVersion: {
            userId,
            assetId,
            sourceVersion: version ?? asset.contentVersion,
          },
        },
      });
      if (conversation) {
        await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conversation.id} FOR UPDATE`;
        await tx.chatMessage.deleteMany({
          where: { conversationId: conversation.id },
        });
        await tx.conversation.update({
          where: { id: conversation.id },
          data: { generation: { increment: 1 } },
        });
      }
      return { deleted: true };
    });
  }
  async begin(
    userId: string,
    assetId: string,
    sourceVersion: number,
    question: string,
    requestId: string,
  ): Promise<ChatTurn> {
    await this.access.requireSource(userId, assetId, true);
    return this.db.$transaction(async (tx) => {
      const asset = await tx.asset.findUnique({
        where: { id: assetId },
        select: { contentVersion: true },
      });
      if (asset?.contentVersion !== sourceVersion)
        throw new ConflictException(
          'The source changed. Reload it before sending another message.',
        );
      const c = await tx.conversation.upsert({
        where: {
          userId_assetId_sourceVersion: { userId, assetId, sourceVersion },
        },
        create: { userId, assetId, sourceVersion },
        update: {},
      });
      await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${c.id} FOR UPDATE`;
      const current = await tx.conversation.findUniqueOrThrow({
        where: { id: c.id },
      });
      await tx.chatMessage.updateMany({
        where: {
          conversationId: c.id,
          status: 'pending',
          createdAt: { lt: new Date(Date.now() - 120000) },
        },
        data: { status: 'failed' },
      });
      const pending = await tx.chatMessage.findFirst({
        where: {
          conversationId: c.id,
          OR: [{ status: 'pending' }, { requestId }],
        },
      });
      if (pending)
        throw new ConflictException(
          'A response is already running or this message was already sent. Reload chat before retrying.',
        );
      const previous = await tx.chatMessage.findMany({
        where: { conversationId: c.id, role: 'assistant', status: 'complete' },
        orderBy: { turn: 'desc' },
        take: 6,
      });
      const pairs = await tx.chatMessage.findMany({
        where: {
          conversationId: c.id,
          requestId: { in: previous.map((m) => m.requestId) },
        },
        orderBy: [{ turn: 'asc' }, { role: 'desc' }],
      });
      const history: { role: string; text: string }[] = [];
      let chars = 0;
      for (let i = pairs.length - 2; i >= 0; i -= 2) {
        const pair = pairs.slice(i, i + 2);
        const length = pair.reduce((n, m) => n + m.text.length, 0);
        if (chars + length > 24000) break;
        history.unshift(...pair.map((m) => ({ role: m.role, text: m.text })));
        chars += length;
      }
      const latest = await tx.chatMessage.aggregate({
        where: { conversationId: c.id },
        _max: { turn: true },
      });
      const turn = (latest._max.turn ?? 0) + 1;
      await tx.chatMessage.createMany({
        data: [
          {
            conversationId: c.id,
            requestId,
            generation: current.generation,
            turn,
            role: 'user',
            text: question,
            status: 'complete',
          },
          {
            conversationId: c.id,
            requestId,
            generation: current.generation,
            turn,
            role: 'assistant',
            text: '',
            status: 'pending',
          },
        ],
      });
      return {
        id: c.id,
        userId,
        assetId,
        sourceVersion,
        generation: current.generation,
        requestId,
        turn,
        history,
      };
    }).catch(error => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('This conversation was started in another request. Reload chat before retrying.');
      throw error;
    });
  }
  async finish(
    turn: ChatTurn,
    text: string,
    status: 'complete' | 'failed' | 'cancelled',
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${turn.id} FOR UPDATE`;
      const c = await tx.conversation.findUnique({ where: { id: turn.id } });
      if (!c || c.generation !== turn.generation) return false;
      const asset = await tx.asset.findUnique({
        where: { id: turn.assetId },
        select: { contentVersion: true },
      });
      const valid = asset?.contentVersion === turn.sourceVersion;
      const result = await tx.chatMessage.updateMany({
        where: {
          conversationId: turn.id,
          requestId: turn.requestId,
          role: 'assistant',
          status: 'pending',
          generation: turn.generation,
        },
        data: { text, status: valid ? status : 'cancelled' },
      });
      return valid && result.count > 0;
    });
  }
}
