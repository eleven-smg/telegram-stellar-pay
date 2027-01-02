import { useEffect, useRef, useState } from 'react';
import {
  errorMessage,
  getBotFeed,
  simulateBot,
  type WebConfig,
  type X402InsightBody,
} from '../lib/api';
import { buyInsight } from '../lib/flows';
import { timeAgo } from '@shared/format';
import { getTelegramUser } from '../lib/telegram';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import {
  Badge,
  Button,
  Card,
  Icon,
  PageHeader,
  RequireConfig,
  Spinner,
  TxLink,
  cx,
} from '../components/ui';
import type { BotMessage } from '@shared/types';

const QUICK_CHIPS = ['/start', '/tip @alice 5', '/split 30 @bob @carol', '/pay 12.5 pizza', '/balance', '/help'];

/** Telegram bot text may contain HTML markup — strip it and render as plain text (React escapes). */
function stripMarkup(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function ChatPage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <ChatInner config={config} />}</RequireConfig>
  );
}

function ChatInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, username, hasWallet, createWallet, toast } = useApp();
  const [feed, setFeed] = useState<BotMessage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [botMode, setBotMode] = useState<'polling' | 'demo' | null>(null);
  const [buying, setBuying] = useState(false);
  const [insight, setInsight] = useState<X402InsightBody | null>(null);
  const [insightTx, setInsightTx] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    getBotFeed()
      .then((res) => {
        if (!cancelled) {
          setFeed(res.feed);
          setBotMode(res.mode === 'polling' ? 'polling' : 'demo');
          setLoadError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [feed]);

  const send = async (text: string): Promise<void> => {
    const trimmed = text.trim();
    if (!trimmed || sending || botMode === 'polling') return;
    setSending(true);
    setDraft('');
    const tgUser = getTelegramUser();
    try {
      const res = await simulateBot({
        text: trimmed,
        fromUsername: username ?? 'judge',
        fromName: tgUser?.first_name ?? username ?? 'Judge',
        tgId: tgUser?.id !== undefined ? String(tgUser.id) : undefined,
      });
      if (res.feed?.length) setFeed(res.feed);
      else setFeed((current) => [...(current ?? []), ...res.messages]);
      if (!res.ok && res.error) toast(res.error, 'warning');
    } catch (err) {
      setDraft(trimmed);
      toast(errorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const buy = async (): Promise<void> => {
    const secret = wallet?.secret;
    if (!secret) return;
    setBuying(true);
    try {
      const res = await buyInsight({ config, secret });
      setInsight(res.insight);
      setInsightTx(res.receipt?.transaction ?? null);
      toast('x402 payment settled', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBuying(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Demo chat"
        subtitle={
          botMode === 'polling'
            ? `@${config.botUsername ?? 'StellarPayOrbitBot'} · live on Telegram`
            : config.botUsername
              ? `@${config.botUsername} · simulated right here`
              : 'Simulated bot commands'
        }
        onBack={() => navigate('home')}
        right={
          <button
            type="button"
            className="icon-btn"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Refresh chat"
          >
            <Icon name="refresh" className="h-4 w-4" />
          </button>
        }
      />

      <div className="space-y-4">
        {botMode === 'polling' && (
          <Card className="p-4">
            <div className="flex items-start gap-3">
              <span className="icon-tile">
                <Icon name="chat" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold">Live Telegram bot is running</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
                  Send commands to @{config.botUsername ?? 'StellarPayOrbitBot'} in Telegram. The chat below is
                  read-only while the live bot is connected.
                </p>
                <a
                  className="btn btn-primary btn-sm mt-3"
                  href={`https://t.me/${config.botUsername ?? 'StellarPayOrbitBot'}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open @{config.botUsername ?? 'StellarPayOrbitBot'}
                </a>
              </div>
            </div>
          </Card>
        )}

        {/* x402 shop */}
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <span className="icon-tile">
              <Icon name="sparkles" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">Premium insight</h3>
                <Badge tone="accent">x402</Badge>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
                {config.x402.description} — paid with an <span className="font-semibold">HTTP 402</span> payment
                challenge: {config.x402.price} {config.asset.label}, settled on Stellar {config.network}.
              </p>
              {!hasWallet && (
                <Button
                  className="mt-3"
                  size="sm"
                  variant="secondary"
                  icon="plus"
                  onClick={() => {
                    createWallet();
                    toast('Wallet created — get test funds to buy the insight', 'success');
                  }}
                >
                  Create wallet first
                </Button>
              )}
              {hasWallet && (
                <Button className="mt-3" size="sm" loading={buying} onClick={() => void buy()}>
                  {buying ? 'Signing payment…' : `Buy insight · ${config.x402.price} ${config.asset.label}`}
                </Button>
              )}
            </div>
          </div>

          {insight && (
            <div className="mt-4 rounded-xl bg-[var(--tg-secondary-bg)] p-4">
              <h4 className="text-sm font-bold">{insight.title}</h4>
              <p className="mt-0.5 text-xs text-[var(--tg-muted)]">{insight.subtitle}</p>
              <div className="mt-3 space-y-3">
                {insight.sections.map((section) => (
                  <div key={section.heading}>
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--tg-accent)]">{section.heading}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--tg-subtitle)]">
                      {section.body}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs italic text-[var(--tg-muted)]">{insight.action}</p>
              {insightTx && (
                <div className="mt-3 flex items-center gap-2 border-t border-[var(--tg-border)] pt-3">
                  <span className="text-xs text-[var(--tg-muted)]">Receipt:</span>
                  <TxLink hash={insightTx} network={config.network} />
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Feed */}
        <Card className="overflow-hidden">
          <div
            ref={scrollRef}
            className="scroll-region h-[52vh] min-h-[300px] space-y-3 overflow-y-auto p-4"
            aria-live="polite"
          >
            {loadError ? (
              <p className="py-8 text-center text-sm text-[var(--tg-danger)]">{loadError}</p>
            ) : feed === null ? (
              <div className="flex items-center justify-center gap-2 py-16 text-[var(--tg-muted)]">
                <Spinner className="h-5 w-5" /> Loading chat…
              </div>
            ) : feed.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--tg-muted)]">
                No messages yet — try a command below.
              </p>
            ) : (
              feed.map((message) => (
                <Bubble
                  key={message.id}
                  message={message}
                  onCommand={(text) => {
                    if (botMode !== 'polling') void send(text);
                  }}
                />
              ))
            )}
            {sending && (
              <div className="flex items-center gap-2 pl-1 text-xs text-[var(--tg-muted)]">
                <Spinner className="h-3.5 w-3.5" /> bot is typing…
              </div>
            )}
          </div>

          <div className="border-t border-[var(--tg-border)] p-3">
            <div className="scroll-region -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="chip mono text-xs"
                  disabled={sending || botMode === 'polling'}
                  onClick={() => void send(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void send(draft);
              }}
            >
              <input
                className="input mono text-[13px]"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={
                  botMode === 'polling' ? 'Live bot is on Telegram' : '/tip @alice 5'
                }
                maxLength={500}
                disabled={sending || botMode === 'polling'}
                aria-label="Chat message"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || sending || botMode === 'polling'}
                loading={sending}
              >
                Send
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Bubble({ message, onCommand }: { message: BotMessage; onCommand: (text: string) => void }): React.JSX.Element {
  const mine = message.kind === 'in';
  return (
    <div className={cx('flex flex-col gap-1', mine ? 'items-start' : 'items-end')}>
      <div className={cx('bubble', mine ? 'bubble-in' : 'bubble-out')}>
        {stripMarkup(message.text)}
        {message.buttons && message.buttons.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.buttons.map((button, index) =>
              button.url ? (
                <a
                  key={`${button.text}-${index}`}
                  href={button.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  {button.text}
                </a>
              ) : (
                <button
                  key={`${button.text}-${index}`}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onCommand(button.callback ?? button.text)}
                >
                  {button.text}
                </button>
              ),
            )}
          </div>
        )}
      </div>
      <span className="px-1 text-[10px] text-[var(--tg-hint)]">
        {mine ? message.fromName || message.fromUsername || 'you' : message.fromName || message.fromUsername || 'OrbitPay'} · {timeAgo(message.createdAt)}
      </span>
    </div>
  );
}