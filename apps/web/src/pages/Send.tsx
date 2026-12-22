import { useEffect, useState } from 'react';
import { parseAmount, tryParseAmount } from '@shared/money';
import { isValidAddress, isValidUsername, normalizeUsername } from '@shared/validate';
import { shortAddress } from '@shared/format';
import { formatStroops } from '@shared/money';
import { canonicalAmount, prepareMemo } from '../lib/format';
import {
  ApiError,
  errorMessage,
  request as apiRequest,
  resolveTipTarget,
  type PublicUser,
  type WebConfig,
} from '../lib/api';
import { sendTip } from '../lib/flows';
import { sendPayment } from '../lib/stellar';
import { assetBalance } from '../lib/balance';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import {
  Button,
  Card,
  Field,
  Icon,
  NoWalletCard,
  PageHeader,
  RequireConfig,
  TxLink,
} from '../components/ui';

interface ResolvedRecipient {
  username: string | null;
  address: string;
}

interface SendResult {
  txHash: string;
  amount: string;
  toLabel: string;
  recorded: boolean;
}

export function SendPage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <SendInner config={config} />}</RequireConfig>
  );
}

function SendInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { hasWallet, wallet, balance, refreshBalance, toast } = useApp();
  const [recipient, setRecipient] = useState('');
  const [resolved, setResolved] = useState<ResolvedRecipient | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);

  // Resolve the recipient: @username via the registry, raw G address used directly
  // (with a best-effort lookup of a registered username so the tip can be recorded).
  useEffect(() => {
    const raw = recipient.trim().replace(/^@/, '');
    if (!raw) {
      setResolved(null);
      setResolveError(null);
      setResolving(false);
      return;
    }
    if (isValidAddress(raw)) {
      setResolved({ username: null, address: raw });
      setResolveError(null);
      let cancelled = false;
      setResolving(true);
      apiRequest<{ user: PublicUser }>(`/api/users/${encodeURIComponent(raw)}`)
        .then((res) => {
          if (!cancelled) setResolved({ username: res.user.username, address: raw });
        })
        .catch(() => {
          // Not registered — a raw payment still works, it just won't be recorded.
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });
      return () => {
        cancelled = true;
      };
    }
    const name = normalizeUsername(raw);
    if (!isValidUsername(name)) {
      setResolved(null);
      setResolveError('Enter a @username or a G… Stellar address.');
      return;
    }
    setResolved(null);
    setResolveError(null);
    setResolving(true);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      resolveTipTarget(name)
        .then((res) => {
          if (!cancelled) setResolved({ username: res.username, address: res.address });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setResolved(null);
          setResolveError(
            err instanceof ApiError && err.status === 404
              ? `@${name} has not registered a wallet yet.`
              : errorMessage(err),
          );
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [recipient]);

  if (!hasWallet || !wallet) {
    return (
      <div>
        <PageHeader title="Send" subtitle="Pay any Stellar address, or a registered @username" onBack={() => navigate('home')} />
        <NoWalletCard />
      </div>
    );
  }

  const maxStroops = assetBalance(balance, config.asset.code);
  const maxAmount = maxStroops !== null ? formatStroops(maxStroops, { group: false }) : null;
  const amountStroops = amount.trim() ? tryParseAmount(amount, { label: 'Amount' }) : null;
  const amountError =
    amount.trim() && amountStroops === null ? 'Enter an amount like 1.5 (up to 7 decimals).' : null;
  const insufficient = amountStroops !== null && maxStroops !== null && amountStroops > maxStroops;
  const preparedMemo = prepareMemo(memo);
  const canReview = Boolean(resolved) && amountStroops !== null && !amountError && !insufficient;

  const doSend = async (): Promise<void> => {
    if (!resolved || amountStroops === null) return;
    setSending(true);
    setSendError(null);
    try {
      let txHash: string;
      let recorded = true;
      if (resolved.username) {
        const res = await sendTip({
          config,
          secret: wallet.secret,
          fromAddress: wallet.address,
          toUsername: resolved.username,
          toAddress: resolved.address,
          stroops: amountStroops,
          memo: preparedMemo,
        });
        txHash = res.txHash;
        if (res.recordError) {
          recorded = false;
          toast(`Payment landed on-chain, but recording it failed: ${res.recordError}`, 'warning');
        }
      } else {
        txHash = await sendPayment({
          horizonUrl: config.horizonUrl,
          networkPassphrase: config.networkPassphrase,
          secret: wallet.secret,
          destination: resolved.address,
          amount: canonicalAmount(amountStroops),
          assetCode: config.asset.code,
          assetIssuer: config.asset.issuer,
          memo: preparedMemo,
        });
        recorded = false;
      }
      setResult({
        txHash,
        amount: canonicalAmount(amountStroops),
        toLabel: resolved.username ? `@${resolved.username}` : shortAddress(resolved.address),
        recorded,
      });
      setStep('done');
      void refreshBalance();
    } catch (err) {
      setSendError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const reset = (): void => {
    setRecipient('');
    setResolved(null);
    setResolveError(null);
    setAmount('');
    setMemo('');
    setResult(null);
    setSendError(null);
    setStep('form');
  };

  if (step === 'done' && result) {
    return (
      <div>
        <PageHeader title="Payment sent" onBack={reset} />
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--tg-success)_15%,transparent)] text-[var(--tg-success)]">
            <Icon name="check" className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold">
            {result.amount} {config.asset.label} sent
          </h2>
          <p className="mt-1 text-sm text-[var(--tg-muted)]">to {result.toLabel}</p>
          <div className="mt-3">
            <TxLink hash={result.txHash} network={config.network} />
          </div>
          {!result.recorded && (
            <p className="mt-2 text-xs leading-relaxed text-[var(--tg-muted)]">
              This payment isn’t tied to a registered OrbitPay username, so it won’t appear in the activity feed.
            </p>
          )}
          <div className="mt-5 flex gap-2">
            <Button variant="secondary" block onClick={reset}>
              Send another
            </Button>
            <Button block onClick={() => navigate('activity')}>
              View activity
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (step === 'review' && resolved) {
    return (
      <div>
        <PageHeader title="Review payment" onBack={() => setStep('form')} />
        <Card className="p-5">
          <dl className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-[var(--tg-muted)]">To</dt>
              <dd className="text-right font-semibold">
                {resolved.username ? `@${resolved.username}` : shortAddress(resolved.address)}
                <span className="mono mt-0.5 block text-xs font-normal text-[var(--tg-muted)]">
                  {shortAddress(resolved.address, 8, 8)}
                </span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--tg-border)] pt-3">
              <dt className="text-[var(--tg-muted)]">Amount</dt>
              <dd className="font-bold">
                {amountStroops !== null ? formatStroops(amountStroops, { group: true }) : '—'} {config.asset.label}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--tg-border)] pt-3">
              <dt className="text-[var(--tg-muted)]">Memo</dt>
              <dd className="font-semibold">{preparedMemo ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--tg-border)] pt-3">
              <dt className="text-[var(--tg-muted)]">Network</dt>
              <dd className="font-semibold">Stellar {config.network}</dd>
            </div>
          </dl>
          {insufficient && (
            <p className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--tg-warning)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-warning)]">
              This is more than your balance of{' '}
              {maxStroops !== null ? `${formatStroops(maxStroops)} ${config.asset.label}` : 'your available balance'}.
            </p>
          )}
          {sendError && (
            <p className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-danger)]">
              {sendError}
            </p>
          )}
          <div className="mt-5 flex gap-2">
            <Button variant="secondary" block onClick={() => setStep('form')}>
              Back
            </Button>
            <Button block loading={sending} disabled={insufficient} onClick={() => void doSend()}>
              Confirm &amp; pay
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Send" subtitle="Pay any Stellar address, or a registered @username" onBack={() => navigate('home')} />
      <div className="space-y-4">
        <Card className="space-y-4 p-5">
          <div>
            <Field
              label="Recipient"
              hint={
                resolving
                  ? 'Looking up…'
                  : resolved
                    ? resolved.username
                      ? `@${resolved.username} · ${shortAddress(resolved.address)}`
                      : `Unregistered address · ${shortAddress(resolved.address)}`
                    : 'A registered @username, or a raw G… address'
              }
              error={resolveError}
            >
              <input
                className="input"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder="@alice or G…."
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
            {resolved && !resolved.username && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--tg-muted)]">
                This address isn’t registered on OrbitPay — the payment will settle on-chain but won’t appear in
                activity feeds.
              </p>
            )}
          </div>

          <div>
            <Field
              label={`Amount (${config.asset.label})`}
              hint={maxAmount !== null ? `Balance: ${maxAmount}` : 'No balance yet — get test funds first'}
              error={amountError}
            >
              <div className="flex gap-2">
                <input
                  className="input"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="1.5"
                  inputMode="decimal"
                  autoCapitalize="none"
                  autoComplete="off"
                />
                {maxAmount !== null && (
                  <Button variant="secondary" size="sm" onClick={() => setAmount(maxAmount)}>
                    Max
                  </Button>
                )}
              </div>
            </Field>
            {insufficient && (
              <p className="mt-1.5 text-xs text-[var(--tg-warning)]">
                More than your balance — reduce the amount or get test funds.
              </p>
            )}
          </div>

          <Field label="Memo (optional)" hint="Up to 28 characters — shown on-chain with the payment.">
            <input
              className="input"
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="coffee ☕"
              maxLength={28}
            />
          </Field>

          <Button
            block
            disabled={!canReview}
            onClick={() => {
              if (!amount.trim()) return;
              try {
                parseAmount(amount, { label: 'Amount' });
              } catch {
                return;
              }
              setStep('review');
            }}
          >
            Review
          </Button>
        </Card>

        <p className="px-1 text-center text-xs leading-relaxed text-[var(--tg-hint)]">
          Payments settle on Stellar {config.network}. Fees are paid in {config.xlmLabel}.
        </p>
      </div>
    </div>
  );
}