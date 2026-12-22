import { useEffect, useState } from 'react';
import { explorerAccount, timeAgo } from '@shared/format';
import {
  errorMessage,
  getDemoStatus,
  resetDemo,
  seedDemo,
  type DemoStatus,
  type SeedSummary,
  type WebConfig,
} from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Icon,
  LoadingState,
  PageHeader,
  RequireConfig,
  TxLink,
  cx,
} from '../components/ui';

export function JudgePage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <JudgeInner config={config} />}</RequireConfig>
  );
}

function txLabel(key: string): string {
  const parts = key.split('_');
  const head = parts[0] ?? key;
  const words: Record<string, string> = {
    fund: 'Funding',
    register: 'Registration',
    tip: 'Tip',
    split: 'Split share',
    request: 'Request paid',
    x402: 'x402 purchase',
  };
  const base = words[head] ?? head;
  const who = parts.slice(1).join(' ');
  return who ? `${base} · @${who}` : base;
}

function JudgeInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { toast } = useApp();
  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState<'seed' | 'reset' | null>(null);
  const [seedSummary, setSeedSummary] = useState<SeedSummary | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatusError(null);
    getDemoStatus()
      .then((res) => {
        if (!cancelled) {
          setStatus(res);
          setStatusError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setStatusError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const refresh = (): void => {
    setNonce((n) => n + 1);
  };

  const seed = async (): Promise<void> => {
    setBusy('seed');
    setActionError(null);
    try {
      const summary = await seedDemo({});
      setSeedSummary(summary);
      toast(
        summary.alreadySeeded ? 'Demo already seeded — showing its transactions' : 'Seeded real testnet transactions',
        'success',
      );
      refresh();
    } catch (err) {
      setActionError(errorMessage(err));
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const reset = async (): Promise<void> => {
    setBusy('reset');
    setActionError(null);
    try {
      await resetDemo();
      setSeedSummary(null);
      toast('Demo data cleared', 'success');
      refresh();
    } catch (err) {
      setActionError(errorMessage(err));
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Judge Mode"
        subtitle="Real Stellar testnet transactions, verifiable by anyone"
        onBack={() => navigate('home')}
        right={
          <button type="button" className="icon-btn" onClick={refresh} aria-label="Refresh demo status">
            <Icon name="refresh" className="h-4 w-4" />
          </button>
        }
      />

      <div className="space-y-4">
        <Card className="flex items-start gap-3 p-4">
          <span className="icon-tile">
            <Icon name="judge" className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold">What Judge Mode does</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
              One click creates the whole OrbitPay story with <strong>real transactions on Stellar testnet</strong>:
              funding, username registration, a tip, a 3-way split, a payment request and an x402 purchase. Every
              transaction hash below opens on stellar.expert — nothing is simulated.
            </p>
          </div>
        </Card>

        {statusError ? (
          <Card>
            <ErrorState message={statusError} onRetry={refresh} />
          </Card>
        ) : status === null ? (
          <Card>
            <LoadingState label="Loading demo status…" />
          </Card>
        ) : (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={status.judgeMode ? 'accent' : 'default'}>
                  Judge {status.judgeMode ? 'on' : 'off'}
                </Badge>
                <Badge tone={status.demoMode ? 'info' : 'default'}>
                  Demo {status.demoMode ? 'on' : 'off'}
                </Badge>
                <Badge tone={status.configured ? 'success' : 'warning'}>
                  {status.configured ? 'Demo accounts configured' : 'Demo accounts missing'}
                </Badge>
                {status.seeded && status.seededAt && (
                  <Badge tone="success">Seeded {timeAgo(status.seededAt)}</Badge>
                )}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {(
                  [
                    ['Users', status.counts.users],
                    ['Tips', status.counts.tips],
                    ['Splits', status.counts.splits],
                    ['Requests', status.counts.requests],
                    ['x402', status.counts.x402],
                    ['Activity', status.counts.activity],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-[var(--tg-secondary-bg)] p-3 text-center">
                    <div className="text-lg font-extrabold">{value}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--tg-muted)]">
                      {label}
                    </div>
                  </div>
                ))}
              </div>

              {status.accounts.length > 0 && (
                <div className="mt-4">
                  <p className="section-title mb-2">Demo accounts (public keys only)</p>
                  <ul className="space-y-1.5">
                    {status.accounts.map((account) => (
                      <li key={account.username} className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-semibold">@{account.username}</span>
                        <a
                          href={explorerAccount(account.address, config.network)}
                          target="_blank"
                          rel="noreferrer"
                          className="mono link text-xs"
                        >
                          {`${account.address.slice(0, 6)}…${account.address.slice(-6)}`}
                          <Icon name="external" className="ml-1 inline h-3 w-3" />
                        </a>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] text-[var(--tg-hint)]">
                    Secret keys exist only server-side for seeding and are never exposed by this API.
                  </p>
                </div>
              )}
            </Card>

            <Card className="space-y-3 p-5">
              {actionError && (
                <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-danger)]">
                  {actionError}
                </p>
              )}
              {!config.judgeMode && (
                <p className="text-xs leading-relaxed text-[var(--tg-muted)]">
                  Judge Mode is disabled on this server, so seeding is unavailable. Demo status above is still live.
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  block
                  icon="sparkles"
                  loading={busy === 'seed'}
                  disabled={!config.judgeMode || busy !== null}
                  onClick={() => void seed()}
                >
                  {busy === 'seed' ? 'Seeding…' : 'Seed demo transactions'}
                </Button>
                <Button
                  variant="danger"
                  loading={busy === 'reset'}
                  disabled={!config.demoMode || busy !== null}
                  onClick={() => void reset()}
                >
                  Reset
                </Button>
              </div>
              {!config.demoMode && (
                <p className="text-xs text-[var(--tg-muted)]">Demo Mode is disabled, so reset is unavailable.</p>
              )}
            </Card>
          </>
        )}

        {seedSummary && (
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold">
                {seedSummary.alreadySeeded ? 'Existing demo transactions' : 'Seeded transactions'}
              </h3>
              <span className="text-xs text-[var(--tg-muted)]">{timeAgo(seedSummary.seededAt)}</span>
            </div>
            <p className="mt-1 text-xs text-[var(--tg-muted)]">
              {Object.keys(seedSummary.txs).length} verifiable transaction
              {Object.keys(seedSummary.txs).length === 1 ? '' : 's'} · {seedSummary.feedCount} chat messages
            </p>
            <ul className="mt-3 space-y-2">
              {Object.entries(seedSummary.txs).map(([key, hash]) => (
                <li
                  key={key}
                  className={cx(
                    'flex items-center justify-between gap-3 rounded-xl bg-[var(--tg-secondary-bg)] px-3 py-2 text-sm',
                  )}
                >
                  <span className="truncate font-medium">{txLabel(key)}</span>
                  <TxLink hash={hash} network={config.network} className="shrink-0" />
                </li>
              ))}
            </ul>
            <Button className="mt-4" block variant="secondary" onClick={refresh}>
              Refresh status
            </Button>
          </Card>
        )}

        <p className="px-1 text-center text-xs leading-relaxed text-[var(--tg-hint)]">
          Testnet assets have no cash value. Reset clears the demo database; the on-chain testnet history remains
          (testnet is public and immutable).
        </p>
      </div>
    </div>
  );
}