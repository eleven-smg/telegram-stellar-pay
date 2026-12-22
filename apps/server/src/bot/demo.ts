import type { BotMessage } from '@shared/types';
import { newId } from '@shared/ids';
import type { AppContext } from '../context';
import type { BotEngine, BotReply } from './engine';

export interface SimulateInput {
  text: string;
  fromUsername: string;
  fromName?: string;
  tgId?: string;
}

/**
 * Demo Mode chat: runs the *same* BotEngine as the real Telegram adapter and records both the
 * user's message and the bot's replies so the Mini App can render a convincing chat panel.
 */
export class DemoChat {
  constructor(
    private readonly ctx: AppContext,
    private readonly engine: BotEngine,
  ) {}

  static tgIdFor(fromUsername: string): string {
    return `demo:${fromUsername.replace(/^@/, '').toLowerCase()}`;
  }

  private async push(message: Omit<BotMessage, 'id' | 'createdAt'> & { createdAt?: string }): Promise<BotMessage> {
    const record: BotMessage = {
      ...message,
      id: newId('msg'),
      createdAt: message.createdAt ?? new Date(this.ctx.clock()).toISOString(),
    };
    await this.ctx.store.mutate((db) => {
      db.botFeed.push(record);
      if (db.botFeed.length > 80) db.botFeed.splice(0, db.botFeed.length - 80);
    });
    return record;
  }

  async recordBotReplies(chatId: string, replies: BotReply[]): Promise<BotMessage[]> {
    const out: BotMessage[] = [];
    for (const reply of replies) {
      out.push(
        await this.push({
          chatId,
          fromUsername: this.ctx.config.botUsername ?? 'orbitpay_bot',
          fromName: 'OrbitPay',
          text: reply.text,
          kind: 'out',
          buttons: reply.buttons,
        }),
      );
    }
    return out;
  }

  async simulate(input: SimulateInput): Promise<{ messages: BotMessage[]; ok: boolean; error?: string }> {
    const username = input.fromUsername.replace(/^@/, '').trim().toLowerCase() || 'judge';
    const tgId = input.tgId ?? DemoChat.tgIdFor(username);
    const chatId = 'demo-group';

    const userMessage = await this.push({
      chatId,
      fromUsername: username,
      fromName: input.fromName ?? username,
      text: input.text,
      kind: 'in',
    });

    const result = await this.engine.handle({
      text: input.text,
      chatId,
      tgId,
      username,
      displayName: input.fromName ?? username,
    });
    const replies = await this.recordBotReplies(chatId, result.replies);
    return { messages: [userMessage, ...replies], ok: result.ok, error: result.error };
  }
}
