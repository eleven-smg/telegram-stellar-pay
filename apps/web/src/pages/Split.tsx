import { useEffect, useState } from 'react';
import { parseAmount, sumStroops, tryParseAmount } from '@shared/money';
import { splitEqual } from '@shared/split';
import { miniAppLink, shareUrl } from '@shared/links';
import { formatStroops } from '@shared/money';
import { unitsToStroops } from '../lib/format';
import { normalizeUsername, usernameError } from '@shared/validate';
import { createSplit, errorMessage, getSplit, type PayInfo, type WebConfig } from '../lib/api';
import { paySplitShare } from '../lib/flows';
import { navigate, useRoute } from '../lib/router';
import { useApp } from '../state/AppContext';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  ErrorState,
  Field,
  Icon,
  LoadingState,
  NoWalletCard,
  PageHeader,
  RequireConfig,
  TxLink,
  cx,
} from '../components/ui';
import type { Split, SplitParticipant } from '@shared/types';

export function SplitPage(): React.JSX.Element {
  const route = useRoute();
  const id = route.params.id ?? route.params.token ?? '';
  const creating = route.params.__create === '1' || route.params.new === '1' || !id;
  return (
    <RequireConfig>
      {(config) => (creating ? <CreateSplit key={route.path} config={config} /> : <SplitDetail key={route.path} config={config} id={id} />)}
    </RequireConfig>
  );
}

/* ---------------------------------------------------------------- detail */

function SplitDetail({ config, id }: { config: WebConfig; id: string }): React.JSX.Element {
  const { wallet, username, refreshBalance, toast } = useApp();
  const [split, setSplit] = useState<Split | null>(null);
  const [pay, setPay] = useState<PayInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSplit(id)
      .then((res) => {
        if (!cancelled) {
          setSplit(res.split);
          setPay(res.pay);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id, nonce]);

  if (error) {
    return (
      <div>
        <PageHeader title="Split" onBack={() => navigate('home')} />
        <Card>
          <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />
        </Card>
      </div>
    );
  }

  if (!split || !pay) {
    return (
      <div>
        <PageHeader title="Split" onBack={() => navigate('home')} />
        <Card>
          <LoadingState label="Loading split…" />
        </Card>
      </div>
    );
  }

  const participants = split.participants;
  const paidCount = participants.filter((p) => p.status === 'paid').length;
  const totalStroops = unitsToStroops(split.total) ?? 0n;
  const paidStroops = sumStroops(
    participants.filter((p) => p.status === 'paid').map((p) => unitsToStroops(p.amount) ?? 0n),
  );
  const pct = totalStroops > 0n ? Math.min(100, Number((paidStroops * 10_000n) / totalStroops) / 100) : 0;
  const settled = split.status === 'settled';

  const myShare: SplitParticipant | null =
    participants.find((p) => p.username === username) ?? null;
  const canPayShare =
    Boolean(wallet) &&
    Boolean(username) &&
    Boolean(pay.to) &&
    !settled &&
    myShare !== null &&
    myShare.status === 'pending';

  const payMyShare = async (): Promise<void> => {
    if (!wallet || !username || !myShare) return;
    setPaying(true);
    try {
      const stroops = parseAmount(myShare.amount, { label: 'Your share' });
      const res = await paySplitShare({
        config,
        secret: wallet.secret,
        fromAddress: wallet.address,
        splitIdOrToken: split.id,
        username,
        pay,
        stroops,
      });
      if (res.split) {
        setSplit(res.split);
      } else {
        setNonce((n) => n + 1);
      }
      if (res.recordError) toast(`Share paid on-chain, but the split update failed: ${res.recordError}`, 'warning');
      else toast('Share paid — thanks!', 'success');
      void refreshBalance();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setPaying(false);
    }
  };

  const shareLink = miniAppLink({
    botUsername: config.botUsername,
    publicBaseUrl: config.publicBaseUrl,
    route: 'split',
    params: { id: split.id },
  });

  return (
    <div>
      <PageHeader
        title="Split"
        subtitle={`Created by @${split.creatorUsername}`}
        onBack={() => navigate('home')}
        right={<Badge tone={settled ? 'success' : 'warning'}>{settled ? 'Settled' : 'Open'}</Badge>}
      />
      <div className="space-y-4">
        <Card className="p-5">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="text-3xl font-extrabold tracking-tight">
                {formatStroops(totalStroops, { group: true })}{' '}
                <span className="text-base font-semibold text-[var(--tg-muted)]">{config.asset.label}</span>
              </div>
              {split.memo && <p className="mt-1 text-xs text-[var(--tg-muted)]">Memo: {split.memo}</p>}
            </div>
            <div className="text-right text-sm text-[var(--tg-muted)]">
              {paidCount}/{participants.length} paid
            </div>
          </div>
          <div className="progress mt-3">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          {settled && (
            <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-[color-mix(in_srgb,var(--tg-success)_12%,transparent)] p-3 text-xs font-semibold text-[var(--tg-success)]">
              <Icon name="check" className="h-4 w-4" /> Fully settled — every share has been paid.
            </p>
          )}
        </Card>

        <Card className="overflow-hidden p-1">
          {participants.map((p) => {
            const isMine = p.username === username;
            return (
              <div
                key={p.username}
                className={cx('flex items-center gap-3 px-3 py-3', isMine && 'bg-[color-mix(in_srgb,var(--tg-button)_8%,transparent)]')}
              >
                <span
                  className={cx(
                    'activity-icon',
                    p.status === 'paid' ? 'activity-in' : 'activity-none',
                  )}
                >
                  <Icon name={p.status === 'paid' ? 'check' : 'user'} className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">
                      @{p.username}
                      {isMine && <span className="ml-1 text-xs font-normal text-[var(--tg-accent)]">(you)</span>}
                    </span>
                    <span className="shrink-0 text-sm font-bold">
                      {formatStroops(unitsToStroops(p.amount) ?? 0n, { group: true })}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--tg-muted)]">
                      {p.status === 'paid'
                        ? `Paid${p.paidAt ? ` · ${new Date(p.paidAt).toLocaleDateString()}` : ''}`
                        : 'Pending'}
                    </span>
                    {p.txHash && <TxLink hash={p.txHash} network={config.network} className="shrink-0" />}
                  </div>
                </div>
              </div>
            );
          })}
        </Card>

        {canPayShare && myShare && (
          <Button block loading={paying} icon="tip" onClick={() => void payMyShare()}>
            {paying ? 'Paying…' : `Pay my share (${formatStroops(unitsToStroops(myShare.amount) ?? 0n)} ${config.asset.label})`}
          </Button>
        )}

        {!wallet && !settled && (
          <NoWalletCard title="Create a wallet to join in" body="You need a wallet (and a registered @username) to pay your share of a split." />
        )}

        <Card className="flex items-center gap-2 p-3">
          <Icon name="share" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
          <span className="mono min-w-0 flex-1 truncate text-xs text-[var(--tg-muted)]">{shareLink}</span>
          <a
            href={shareUrl(shareLink, `Split ${formatStroops(totalStroops)} ${config.asset.label} with me on OrbitPay`)}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary btn-sm"
          >
            Share
          </a>
          <CopyButton value={shareLink} label="Copy" />
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- create */

function CreateSplit({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, username, toast } = useApp();
  const [total, setTotal] = useState('');
  const [usernamesText, setUsernamesText] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Split | null>(null);

  if (!wallet) {
    return (
      <div>
        <PageHeader title="New split" onBack={() => navigate('home')} />
        <NoWalletCard body="Splits need a wallet to collect payments into." />
      </div>
    );
  }

  if (!username) {
    return (
      <div>
        <PageHeader title="New split" onBack={() => navigate('home')} />
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--tg-button)_18%,transparent)] text-[var(--tg-accent)]">
            <Icon name="at" className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold">Register a @username first</h2>
          <p className="mx-auto mt-1 max-w-[300px] text-xs leading-relaxed text-[var(--tg-muted)]">
            Splits are shared by @handle so everyone knows who owes what. Claiming one takes a few seconds.
          </p>
          <Button className="mt-4" icon="at" onClick={() => navigate('register')}>
            Claim @username
          </Button>
        </Card>
      </div>
    );
  }

  // Parse participants: split on commas/whitespace, normalize, dedupe, validate.
  const rawNames = usernamesText.split(/[\s,]+/).filter(Boolean);
  const names: string[] = [];
  const nameErrors: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawNames) {
    const name = normalizeUsername(raw);
    const err = usernameError(name);
    if (err) {
      nameErrors.push(err);
      continue;
    }
    if (name === username) continue; // the creator is always included automatically
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  const totalStroops = total.trim() ? tryParseAmount(total, { label: 'Total' }) : null;
  const totalError = total.trim() && totalStroops === null ? 'Enter a total like 30.' : null;

  // Preview: equal split across creator + listed participants (exact server math).
  let preview: Array<{ username: string; amount: bigint }> = [];
  if (totalStroops !== null && names.length + 1 >= 2) {
    try {
      const shares = splitEqual(totalStroops, names.length + 1);
      preview = [username, ...names].map((u, i) => ({ username: u, amount: shares[i] ?? 0n }));
    } catch {
      preview = [];
    }
  }

  const canCreate =
    totalStroops !== null && !totalError && names.length >= 1 && nameErrors.length === 0;

  const create = async (): Promise<void> => {
    if (!canCreate || totalStroops === null || !wallet) return;
    setBusy(true);
    setError(null);
    try {
      const preparedMemo = memo.trim() ? memo.trim() : undefined;
      const res = await createSplit({
        creatorUsername: username,
        creatorAddress: wallet.address,
        mode: 'equal',
        total: formatStroops(totalStroops, { group: false }),
        usernames: names,
        memo: preparedMemo,
        source: 'miniapp',
      });
      setCreated(res.split);
      toast('Split created — share the link', 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const shareLink = miniAppLink({
      botUsername: config.botUsername,
      publicBaseUrl: config.publicBaseUrl,
      route: 'split',
      params: { id: created.id },
    });
    return (
      <div>
        <PageHeader title="Split created" onBack={() => navigate('split', { id: created.id })} />
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--tg-success)_15%,transparent)] text-[var(--tg-success)]">
            <Icon name="split" className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold">
            {formatStroops(unitsToStroops(created.total) ?? 0n, { group: true })} {config.asset.label} across{' '}
            {created.participants.length} people
          </h2>
          <p className="mt-1 text-sm text-[var(--tg-muted)]">Share this link so everyone can pay their share.</p>
          <div className="mt-4 rounded-xl bg-[var(--tg-secondary-bg)] p-3">
            <p className="mono break-all text-left text-xs text-[var(--tg-subtitle)]">{shareLink}</p>
          </div>
          <div className="mt-4 flex gap-2">
            <a
              href={shareUrl(shareLink, `Split ${formatStroops(unitsToStroops(created.total) ?? 0n)} ${config.asset.label} with me on OrbitPay`)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm flex-1"
            >
              <Icon name="share" className="h-[1.15em] w-[1.15em]" />
              Share
            </a>
            <CopyButton value={shareLink} label="Copy link" className="flex-1" />
          </div>
          <Button className="mt-2" block variant="secondary" onClick={() => navigate('split', { id: created.id })}>
            View split
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="New split" subtitle="Split a total equally — you’re included automatically" onBack={() => navigate('home')} />
      <div className="space-y-4">
        <Card className="space-y-4 p-5">
          <Field label={`Total (${config.asset.label})`} error={totalError} hint="Divided equally between everyone.">
            <input
              className="input"
              value={total}
              onChange={(event) => setTotal(event.target.value)}
              placeholder="30"
              inputMode="decimal"
              autoCapitalize="none"
              autoComplete="off"
            />
          </Field>

          <Field
            label="Participants"
            error={nameErrors.length > 0 ? nameErrors[0] : null}
            hint={`Other @usernames, separated by spaces or commas. You (@${username}) are added automatically.`}
          >
            <input
              className="input"
              value={usernamesText}
              onChange={(event) => setUsernamesText(event.target.value)}
              placeholder="@bob @carol"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>

          {preview.length > 0 && (
            <div className="rounded-xl bg-[var(--tg-secondary-bg)] p-3">
              <p className="section-title mb-2">Preview</p>
              <ul className="space-y-1.5 text-sm">
                {preview.map((row) => (
                  <li key={row.username} className="flex items-center justify-between gap-3">
                    <span className={cx('truncate', row.username === username && 'font-semibold text-[var(--tg-accent)]')}>
                      @{row.username}
                      {row.username === username && ' (you)'}
                    </span>
                    <span className="font-semibold">{formatStroops(row.amount, { group: true })}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Field label="Memo (optional)" hint="Up to 28 characters.">
            <input
              className="input"
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="dinner 🍜"
              maxLength={28}
            />
          </Field>

          {error && (
            <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-danger)]">
              {error}
            </p>
          )}

          <Button block loading={busy} disabled={!canCreate} onClick={() => void create()}>
            Create split
          </Button>
          {names.length + 1 < 2 && rawNames.length > 0 && (
            <p className="text-center text-xs text-[var(--tg-muted)]">Add at least one other participant.</p>
          )}
        </Card>
      </div>
    </div>
  );
}