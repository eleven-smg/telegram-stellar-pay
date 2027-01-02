import { useEffect, useState } from 'react';
import { navigate } from '../lib/router';
import { getActivity, errorMessage, type WebConfig } from '../lib/api';
import { assetBalance, xlmBalance } from '../lib/balance';
import { formatStroops } from '@shared/money';
import { useApp } from '../state/AppContext';
import { ActivityRow } from '../components/ActivityRow';
import { FundCard } from '../components/FundCard';
import {
  AddressChip,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  NoWalletCard,
  RequireConfig,
  SectionTitle,
  cx,
  type IconName,
} from '../components/ui';
import type { Activity } from '@shared/types';

const QUICK_ACTIONS: Array<{ label: string; icon: IconName; route: string; params?: Record<string, string> }> = [
  { label: 'Send', icon: 'send', route: 'send' },
  { label: 'Receive', icon: 'receive', route: 'receive' },
  { label: 'Tip', icon: 'tip', route: 'tip' },
  { label: 'Split', icon: 'split', route: 'split', params: { new: '1' } },
  { label: 'Request', icon: 'request', route: 'request' },
];

export function HomePage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <HomeInner config={config} />}</RequireConfig>
  );
}

function HomeInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { hasWallet } = useApp();
  if (!hasWallet) return <Welcome config={config} />;
  return <WalletHome config={config} />;
}

/* ---------------------------------------------------------------- welcome */

function Welcome({ config }: { config: WebConfig }): React.JSX.Element {
  const { createWallet, toast } = useApp();
  const [creating, setCreating] = useState(false);

  const create = (): void => {
    setCreating(true);
    try {
      createWallet();
      toast('Wallet created — now grab free test funds', 'success');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--tg-button)_20%,transparent)] text-[var(--tg-accent)]">
          <Icon name="wallet" className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Payments at the speed of Telegram</h1>
        <p className="mx-auto mt-2 max-w-[320px] text-sm leading-relaxed text-[var(--tg-muted)]">
          A non-custodial Stellar wallet inside Telegram. Send, tip, split and request{' '}
          {config.asset.label} on Stellar {config.network} — real transactions, zero cash value.
        </p>
        <Button className="mt-5" block icon="plus" loading={creating} onClick={create}>
          Create wallet
        </Button>
        <p className="mt-3 text-xs text-[var(--tg-hint)]">
          Your key is generated on this device. OrbitPay never sees or stores it.
        </p>
      </Card>

      <button type="button" className="card link-row" onClick={() => navigate('register')}>
        <span className="icon-tile">
          <Icon name="at" className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Claim your @username</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tg-muted)]">
            A handle friends can tip, split and pay you with — free on the registry.
          </span>
        </span>
        <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
      </button>

      <Card className="flex items-start gap-3 p-4">
        <span className="icon-tile">
          <Icon name="shield" className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-sm font-bold">Non-custodial by design</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
            Keys live in this browser only. Export them from Settings anytime — no email, no recovery, no custody.
          </p>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------ wallet home */

function WalletHome({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, balance, balanceLoading, balanceError, refreshBalance, username } = useApp();
  const [recent, setRecent] = useState<Activity[] | null>(null);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [recentNonce, setRecentNonce] = useState(0);

  const address = wallet?.address;
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    setRecentError(null);
    getActivity(address, 5)
      .then((res) => {
        if (!cancelled) {
          setRecent(res.activity);
          setRecentError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setRecentError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [address, recentNonce]);

  if (!wallet) return <NoWalletCard />;

  const asset = assetBalance(balance, config.asset.code);
  const funded = Boolean(balance?.funded);

  return (
    <div className="space-y-4">
      {/* Balance card */}
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <span className="section-title">Balance</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void refreshBalance()}
            aria-label="Refresh balance"
          >
            <Icon name="refresh" className={cx('h-4 w-4', balanceLoading && 'animate-spin')} />
          </button>
        </div>

        {balanceError ? (
          <p className="mt-2 text-sm leading-relaxed text-[var(--tg-danger)]">{balanceError}</p>
        ) : balanceLoading && !balance ? (
          <div className="mt-3 space-y-2">
            <div className="skeleton h-9 w-44" />
            <div className="skeleton h-4 w-28" />
          </div>
        ) : (
          <>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-4xl font-extrabold tracking-tight">
                {formatStroops(asset ?? 0n, { group: true })}
              </span>
              <span className="text-lg font-semibold text-[var(--tg-muted)]">{config.asset.label}</span>
            </div>
            <div className="mt-1 text-sm text-[var(--tg-muted)]">
              {formatStroops(xlmBalance(balance), { group: true })} {config.xlmLabel} · network fees
            </div>
            {asset === null && balance?.exists && (
              <p className="mt-2 text-xs text-[var(--tg-warning)]">
                No {config.asset.label} trustline yet — “Get test funds” sets one up automatically.
              </p>
            )}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--tg-border)] pt-3">
              <AddressChip address={wallet.address} network={config.network} />
              {username ? (
                <Badge tone="accent">@{username}</Badge>
              ) : (
                <button type="button" className="link text-xs" onClick={() => navigate('register')}>
                  Claim @username
                </button>
              )}
            </div>
          </>
        )}
      </Card>

      {!funded && balance && <FundCard config={config} />}

      {/* Quick actions */}
      <div className="grid grid-cols-5 gap-2">
        {QUICK_ACTIONS.map((action) => (
          <button
            key={action.label}
            type="button"
            className="quick-tile"
            onClick={() => navigate(action.route, action.params)}
          >
            <span className="quick-icon">
              <Icon name={action.icon} className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-semibold text-[var(--tg-subtitle)]">{action.label}</span>
          </button>
        ))}
      </div>

      {/* Recent activity */}
      <SectionTitle
        right={
          <button type="button" className="link text-xs" onClick={() => navigate('activity')}>
            View all
          </button>
        }
      >
        Recent activity
      </SectionTitle>
      <Card className="overflow-hidden p-1">
        {recentError ? (
          <ErrorState message={recentError} onRetry={() => setRecentNonce((n) => n + 1)} />
        ) : recent === null ? (
          <LoadingState label="Loading activity…" />
        ) : recent.length === 0 ? (
          <EmptyState
            icon="activity"
            title="No activity yet"
            body="Send your first tip and it will show up here."
          />
        ) : (
          recent.map((item) => <ActivityRow key={item.id} item={item} config={config} />)
        )}
      </Card>

      {/* Claim username */}
      {!username && (
        <button type="button" className="card link-row" onClick={() => navigate('register')}>
          <span className="icon-tile">
            <Icon name="at" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">Claim your @username</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tg-muted)]">
              A handle friends can tip, split and pay you with.
            </span>
          </span>
          <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
        </button>
      )}

      {/* Judge Mode */}
      {config.judgeMode && (
        <button type="button" className="card link-row" onClick={() => navigate('judge')}>
          <span className="icon-tile">
            <Icon name="judge" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">Judge Mode</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tg-muted)]">
              Seed a full demo with real, verifiable testnet transactions.
            </span>
          </span>
          <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
        </button>
      )}

      {/* Demo chat */}
      <button type="button" className="card link-row" onClick={() => navigate('chat')}>
        <span className="icon-tile">
          <Icon name="chat" className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Demo chat</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tg-muted)]">
            {config.botMode === 'polling' && config.botUsername
              ? `Open @${config.botUsername} in Telegram — the live bot is running.`
              : config.botUsername
                ? `Talk to @${config.botUsername} — or try the commands right here.`
                : 'Try the bot commands and the x402 insight shop.'}
          </span>
        </span>
        <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
      </button>
    </div>
  );
}