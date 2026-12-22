import { tgIdToHash } from '@shared/crypto';
import { miniAppLink, shareUrl } from '@shared/links';
import { formatAmount, formatStroops, parseAmount } from '@shared/money';
import { parseSplitArgs } from '@shared/split';
import { normalizeUsername, usernameError } from '@shared/validate';
import { shortAddress } from '@shared/format';
import { shortRef } from '@shared/ids';
import type { Split } from '@shared/types';
import type { AppContext } from '../context';
import { findUserByTgHash, findUserByName, type UserRecord } from '../db';
import { createRequest, createSplit } from '../payments';

export interface BotButton {
  text: string;
  url?: string;
  callback?: string;
}

export interface BotReply {
  text: string;
  buttons?: BotButton[];
}

export interface BotInput {
  text: string;
  chatId: string;
  /** Telegram user id (hashed before it touches storage). */
  tgId: string;
  username: string | null;
  displayName?: string | null;
}

export interface BotResult {
  replies: BotReply[];
  ok: boolean;
  command: string | null;
  error?: string;
}

function esc(input: string): string {
  return String(input ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const ASSET_LABEL = (ctx: AppContext) => ctx.config.asset.label;

/** Pure command logic shared by the grammY adapter, tests and Demo Mode. */
export class BotEngine {
  constructor(private readonly ctx: AppContext) {}

  private app(route: string, params: Record<string, string> = {}): string {
    return miniAppLink({
      botUsername: this.ctx.config.botUsername,
      publicBaseUrl: this.ctx.config.publicBaseUrl,
      route,
      params,
    });
  }

  private async linkedUser(input: BotInput): Promise<{ tgHash: string; user: UserRecord | undefined }> {
    const tgHash = await tgIdToHash(input.tgId);
    const db = await this.ctx.store.read();
    return { tgHash, user: findUserByTgHash(db, tgHash) };
  }

  async handle(input: BotInput): Promise<BotResult> {
    const text = String(input.text ?? '').trim();
    try {
      if (!text.startsWith('/')) return this.nonCommand(input, text);
      const [rawCmd, ...args] = text.split(/\s+/);
      const cmd = (rawCmd ?? '').slice(1).split('@')[0]?.toLowerCase() ?? '';
      switch (cmd) {
        case 'start':
          return { ok: true, command: cmd, replies: [this.startReply(input)] };
        case 'help':
          return { ok: true, command: cmd, replies: [this.helpReply()] };
        case 'wallet':
          return { ok: true, command: cmd, replies: [await this.walletReply(input)] };
        case 'balance':
          return { ok: true, command: cmd, replies: [await this.balanceReply(input)] };
        case 'register':
          return { ok: true, command: cmd, replies: [await this.registerReply(input, args)] };
        case 'tip':
          return { ok: true, command: cmd, replies: [await this.tipReply(input, args)] };
        case 'split':
          return { ok: true, command: cmd, replies: [await this.splitReply(input, args)] };
        case 'pay':
          return { ok: true, command: cmd, replies: [await this.payReply(input, args)] };
        default:
          return {
            ok: false,
            command: cmd,
            error: 'unknown_command',
            replies: [
              {
                text: `🤔 I don't know /${esc(cmd)} yet.\n\nTry /tip, /split, /pay, /balance or /help.`,
                buttons: [{ text: 'Open OrbitPay', url: this.app('home') }],
              },
            ],
          };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      return {
        ok: false,
        command: null,
        error: message,
        replies: [
          {
            text: `⚠️ ${esc(message)}`,
            buttons: [
              { text: 'Open OrbitPay', url: this.app('home') },
              { text: 'Help', url: this.app('help') },
            ],
          },
        ],
      };
    }
  }

  // ------------------------------------------------------------------ replies

  private startReply(input: BotInput): BotReply {
    const label = ASSET_LABEL(this.ctx);
    return {
      text: [
        `👋 <b>Welcome to OrbitPay</b>${input.displayName ? `, ${esc(input.displayName)}` : ''}`,
        '',
        `Send, split, tip and get paid in stablecoins without leaving Telegram.`,
        '',
        `• /tip @bob 1.5 — tip by username`,
        `• /split 30 40 30 @bob @carol @dave — track who paid`,
        `• /split 30 @bob @carol — split evenly between the three of you`,
        `• /pay 12.5 pizza — get a payment link to share`,
        `• /balance · /wallet · /register name`,
        '',
        `🔐 Your key lives in the Mini App on your device. OrbitPay never holds your funds.`,
        `🧪 Testnet only — balances are ${esc(label)}.`,
      ].join('\n'),
      buttons: [
        { text: '🚀 Open OrbitPay', url: this.app('home') },
        { text: '🏷️ Claim your @username', url: this.app('register') },
      ],
    };
  }

  private helpReply(): BotReply {
    return {
      text: [
        `🧭 <b>OrbitPay commands</b>`,
        '',
        `/start — open the Mini App and your wallet`,
        `/wallet — show your wallet address and balance`,
        `/balance — XLM + ${esc(ASSET_LABEL(this.ctx))} balance`,
        `/register name — claim @name for your wallet`,
        `/tip @user 1.5 [memo] — send a tip`,
        `/split 30 40 30 @a @b @c — per-person split`,
        `/split 30 @a @b — equal split including you`,
        `/pay 12.5 [memo] — create a payment request link`,
        '',
        `Every payment is signed in the Mini App — the bot only prepares it.`,
      ].join('\n'),
      buttons: [{ text: 'Open OrbitPay', url: this.app('home') }],
    };
  }

  private async walletReply(input: BotInput): Promise<BotReply> {
    const { user } = await this.linkedUser(input);
    if (!user) {
      return {
        text: [
          `👛 <b>You don't have a wallet yet</b>`,
          '',
          `Create one in the Mini App — it takes one tap. The secret key is generated on your device and never sent to our server.`,
        ].join('\n'),
        buttons: [{ text: '✨ Create my wallet', url: this.app('register') }],
      };
    }
    const wallet = await this.ctx.chain.getWallet(user.address).catch(() => null);
    const usdc = wallet?.balances.find((b) => b.asset === this.ctx.config.asset.code);
    return {
      text: [
        `👛 <b>@${esc(user.username)}</b>`,
        `<code>${esc(user.address)}</code>`,
        '',
        `${esc(this.ctx.config.asset.label)}: <b>${usdc ? formatAmount(parseAmount(usdc.balance)) : '0.00'}</b>`,
        `XLM: <b>${wallet ? formatAmount(parseAmount(wallet.balances.find((b) => b.isNative)?.balance ?? '0')) : '0.00'}</b>`,
      ].join('\n'),
      buttons: [
        { text: 'Open wallet', url: this.app('home') },
        { text: 'Receive', url: this.app('receive') },
      ],
    };
  }

  private async balanceReply(input: BotInput): Promise<BotReply> {
    const { user } = await this.linkedUser(input);
    if (!user) {
      return {
        text: `You need a wallet first — it takes one tap in the Mini App.`,
        buttons: [{ text: '✨ Create my wallet', url: this.app('register') }],
      };
    }
    const wallet = await this.ctx.chain.getWallet(user.address).catch(() => null);
    if (!wallet?.exists) {
      return {
        text: `Your wallet <code>${esc(shortAddress(user.address))}</code> isn't funded yet. Open the Mini App and tap “Get test funds”.`,
        buttons: [{ text: 'Open wallet', url: this.app('home') }],
      };
    }
    const lines = wallet.balances
      .filter((b) => b.isNative || b.asset === this.ctx.config.asset.code)
      .map((b) => `• ${esc(b.isNative ? 'XLM' : this.ctx.config.asset.label)}: <b>${formatAmount(parseAmount(b.balance))}</b>`);
    return {
      text: [`💰 <b>@${esc(user.username)}</b>`, ...lines].join('\n'),
      buttons: [{ text: 'Open wallet', url: this.app('home') }],
    };
  }

  private async registerReply(input: BotInput, args: string[]): Promise<BotReply> {
    const { user } = await this.linkedUser(input);
    const wanted = args[0] ? normalizeUsername(args[0]) : '';
    if (wanted) {
      const err = usernameError(wanted);
      if (err) {
        return {
          text: `⚠️ ${esc(err)}.\nUsernames are 3–20 characters: letters, numbers, underscore; must start with a letter.`,
        };
      }
    }
    if (user && (!wanted || user.username === wanted)) {
      return {
        text: `✅ You're all set — your wallet is registered as <b>@${esc(user.username)}</b>.\nFriends can now /tip @${esc(user.username)} or tag you in a split.`,
        buttons: [{ text: 'Open wallet', url: this.app('home') }],
      };
    }
    const db = await this.ctx.store.read();
    if (wanted) {
      const owner = findUserByName(db, wanted);
      if (owner && owner.tgHash !== user?.tgHash) {
        return {
          text: `❌ <b>@${esc(wanted)}</b> is already taken. Try another one: /register ${esc(wanted)}2`,
        };
      }
    }
    return {
      text: [
        `🏷️ <b>Claim @${esc(wanted || 'yourname')}</b>`,
        '',
        `Open the Mini App to sign the registration with your wallet. We pay the network fee — you only approve with your key.`,
      ].join('\n'),
      buttons: [{ text: `Register @${wanted || 'yourname'}`, url: this.app('register', wanted ? { u: wanted } : {}) }],
    };
  }

  private async tipReply(input: BotInput, args: string[]): Promise<BotReply> {
    const [recipientRaw, amountRaw, ...memoParts] = args;
    if (!recipientRaw || !amountRaw) {
      return {
        text: `💸 <b>Usage:</b> <code>/tip @bob 1.5 coffee</code>`,
      };
    }
    const recipient = normalizeUsername(recipientRaw);
    const nameErr = usernameError(recipient);
    if (nameErr) throw new Error(nameErr);
    const amount = parseAmount(amountRaw, { label: 'Tip amount' });
    const memo = memoParts.join(' ').slice(0, 28) || null;

    const { user } = await this.linkedUser(input);
    const db = await this.ctx.store.read();
    const to = findUserByName(db, recipient);
    if (!to) {
      return {
        text: `🔍 <b>@${esc(recipient)}</b> hasn't registered a wallet yet.\nAsk them to run /register ${esc(recipient)} first.`,
      };
    }
    if (user && user.username === recipient) throw new Error('You cannot tip yourself');
    if (user && user.address === to.address) throw new Error('You cannot tip yourself');

    const params: Record<string, string> = { to: recipient, amount: formatStroops(amount) };
    if (memo) params.memo = memo;
    const link = this.app('tip', params);
    return {
      text: [
        `💸 <b>Tip ready</b>`,
        `Send <b>${esc(formatStroops(amount))} ${esc(ASSET_LABEL(this.ctx))}</b> to <b>@${esc(recipient)}</b>${memo ? ` for “${esc(memo)}”` : ''}.`,
        '',
        `Tap below to review and sign in your wallet. The receipt is posted to your activity feed.`,
      ].join('\n'),
      buttons: [
        { text: `Pay @${recipient} ${formatStroops(amount)}`, url: link },
        { text: 'Open wallet', url: this.app('home') },
      ],
    };
  }

  private async splitReply(input: BotInput, args: string[]): Promise<BotReply> {
    if (args.length === 0) {
      return {
        text: [
          `🧾 <b>How to split</b>`,
          ``,
          `Per-person amounts: <code>/split 30 40 30 @bob @carol @dave</code>`,
          `Equal split (you included): <code>/split 30 @bob @carol</code>`,
        ].join('\n'),
      };
    }
    const { user } = await this.linkedUser(input);
    if (!user) {
      return {
        text: `You need a wallet and a @username before you can start a split.`,
        buttons: [{ text: 'Create wallet & username', url: this.app('register') }],
      };
    }
    const parsed = parseSplitArgs(args);
    const names = [...parsed.usernames];
    const db = await this.ctx.store.read();
    const missing = names.filter((n) => !findUserByName(db, n) && n !== user.username);
    if (missing.length) {
      return {
        text: [
          `🔍 These people don't have an OrbitPay wallet yet:`,
          missing.map((m) => `• @${esc(m)}`).join('\n'),
          '',
          `Ask them to open the Mini App (or run /register ${esc(missing[0] as string)}) and then send this again.`,
        ].join('\n'),
      };
    }
    const split = await createSplit(this.ctx, {
      creatorUsername: user.username,
      creatorAddress: user.address,
      mode: parsed.mode,
      total: formatStroops(parsed.total),
      amounts: parsed.amounts.map((a) => formatStroops(a)),
      usernames: parsed.usernames,
      source: 'bot',
    });
    return this.splitCreatedReply(split);
  }

  private splitCreatedReply(split: Split): BotReply {
    const link = this.app('split', { id: split.token });
    const lines = split.participants.map((p) => {
      const tag = p.username === split.creatorUsername ? ' (you)' : '';
      const status = p.status === 'paid' ? '✅' : '⏳';
      return `${status} @${esc(p.username)}${tag} — ${esc(formatStroops(parseAmount(p.amount)))}`;
    });
    return {
      text: [
        `🧾 <b>Split ${shortRef(split.id)}</b> · ${esc(formatStroops(parseAmount(split.total)))} ${esc(ASSET_LABEL(this.ctx))}${split.memo ? ` · ${esc(split.memo)}` : ''}`,
        ...lines,
        '',
        `Share the link below. Everyone pays you directly — one tap, signed in their own wallet — and this message's status updates as money lands.`,
        '',
        `<a href="${link}">${esc(link)}</a>`,
      ].join('\n'),
      buttons: [
        { text: '📖 Open split', url: link },
        { text: '📤 Share to chat', url: shareUrl(link, `Split ${shortRef(split.id)}: ${formatStroops(parseAmount(split.total))} ${ASSET_LABEL(this.ctx)} — pay your share`) },
      ],
    };
  }

  private async payReply(input: BotInput, args: string[]): Promise<BotReply> {
    const [amountRaw, ...memoParts] = args;
    if (!amountRaw) {
      return { text: `📝 <b>Usage:</b> <code>/pay 12.5 pizza</code>\nCreates a payment link anyone can pay in one tap.` };
    }
    const amount = parseAmount(amountRaw, { label: 'Amount' });
    const memo = memoParts.join(' ').slice(0, 60) || null;
    const { user } = await this.linkedUser(input);
    if (!user) {
      return {
        text: `You need a wallet and a @username before you can request money.`,
        buttons: [{ text: 'Create wallet & username', url: this.app('register') }],
      };
    }
    const request = await createRequest(this.ctx, {
      creatorUsername: user.username,
      creatorAddress: user.address,
      amount: formatStroops(amount),
      memo,
      source: 'bot',
    });
    const link = this.app('pay', { token: request.token });
    const label = ASSET_LABEL(this.ctx);
    return {
      text: [
        `📝 <b>Payment request ${shortRef(request.id)}</b>`,
        `<b>${esc(formatStroops(amount))} ${esc(label)}</b>${memo ? ` for “${esc(memo)}”` : ''}`,
        `to @${esc(user.username)}`,
        '',
        `Share this link — whoever opens it can pay you in one tap:`,
        `<a href="${link}">${esc(link)}</a>`,
      ].join('\n'),
      buttons: [
        { text: '📖 Open request', url: link },
        { text: '📤 Share request', url: shareUrl(link, `Pay @${user.username} ${formatStroops(amount)} ${label}${memo ? ` for ${memo}` : ''}`) },
      ],
    };
  }

  private async nonCommand(input: BotInput, text: string): Promise<BotResult> {
    if (!text) {
      return { ok: false, command: null, replies: [this.helpReply()] };
    }
    // Friendly nudge: treat "tip @bob 1" as /tip, otherwise explain commands.
    const guess = text.split(/\s+/)[0]?.toLowerCase() ?? '';
    if (['tip', 'split', 'pay', 'balance', 'wallet', 'register', 'help', 'start'].includes(guess)) {
      return this.handle({ ...input, text: `/${text}` });
    }
    return {
      ok: false,
      command: null,
      error: 'not_a_command',
      replies: [
        {
          text: `💬 I work with commands — try <code>/tip @bob 1.5</code> or /help.`,
          buttons: [{ text: 'Open OrbitPay', url: this.app('home') }],
        },
      ],
    };
  }
}
