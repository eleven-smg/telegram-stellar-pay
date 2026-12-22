import { useEffect, useState } from 'react';
import { parseAmount, tryParseAmount } from '@shared/money';
import { isValidUsername, normalizeUsername } from '@shared/validate';
import { shortAddress } from '@shared/format';
import { formatStroops } from '@shared/money';
import { prepareMemo } from '../lib/format';
import { ApiError, errorMessage, resolveTipTarget, type WebConfig } from '../lib/api';
import { sendTip } from '../lib/flows';
import { assetBalance } from '../lib/balance';
import { navigate, useRoute } from '../lib/router';
import { useApp } from '../state/AppContext';
import { FundCard } from '../components/FundCard';
import {
  Button,
  Card,
  Field,
  Icon,
  PageHeader,
  RequireConfig,
  TxLink,
} from '../components/ui';

export function TipPage(): React.JSX.Element {
  const route = useRoute();
  return (
    <RequireConfig>{(config) => <TipInner key={route.path} config={config} />}</RequireConfig>
  );
}

interface TipResult {
  txHash: string;
  amount: string;
}

function TipInner({ config }: { config: WebConfig }): React.JSX.Element {
  const route = useRoute();
  const { hasWallet, wallet, balance, refreshBalance, toast } = useApp();

  // Prefill from the deep link (?to=&amount=&memo=); the key on TipInner remounts
  // this component per route, so state stays in sync with the link.
  const [to, setTo] = useState(route.params.to ?? '');
  const [amount, setAmount] = useState(route.params.amount ?? '');
  const [memo, setMemo] = useState(route.params.memo ?? '');
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [step, setStep] = useState<'form' | 'done'>('form');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [result, setResult] = useState<TipResult | null>(null);

  const recipient = normalizeUsername(to);

  useEffect(() => {
    if (!recipient) {
      setResolvedAddress(null);
      setResolveError(null);
      setResolving(false);
      return;
    }
    if (!isValidUsername(recipient)) {
      setResolvedAddress(null);
      setResolveError('Enter a valid @username.');
      return;
    }
    setResolvedAddress(null);
    setResolveError(null);
    setResolving(true);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      resolveTipTarget(recipient)
        .then((res) => {
          if (!cancelled) setResolvedAddress(res.address);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setResolveError(
            err instanceof ApiError && err.status === 404
              ? `@${recipient} has not registered a wallet yet.`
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

  if (step === 'done' && result) {
    return (
      <div>
        <PageHeader title="Tip sent" onBack={() => navigate('home')} />
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--tg-success)_15%,transparent)] text-[var(--tg-success)]">
            <Icon name="tip" className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold">
            {result.amount} {config.asset.label} tipped
          </h2>
          <p className="mt-1 text-sm text-[var(--tg-muted)]">to @{recipient}</p>
          <div className="mt-3">
            <TxLink hash={result.txHash} network={config.network} />
          </div>
          <div className="mt-5 flex gap-2">
            <Button variant="secondary" block onClick={() => navigate('tip', {}, { replace: true })}>
              Tip someone else
            </Button>
            <Button block onClick={() => navigate('activity')}>
              View activity
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const maxStroops = assetBalance(balance, config.asset.code);
  const maxAmount = maxStroops !== null ? formatStroops(maxStroops, { group: false }) : null;
  const amountStroops = amount.trim() ? tryParseAmount(amount, { label: 'Tip amount' }) : null;
  const amountError = amount.trim() && amountStroops === null ? 'Enter an amount like 1.5.' : null;
  const insufficient = amountStroops !== null && maxStroops !== null && amountStroops > maxStroops;
  const preparedMemo = prepareMemo(memo);
  const canPay =
    hasWallet &&
    Boolean(resolvedAddress) &&
    amountStroops !== null &&
    !amountError &&
    !insufficient &&
    !resolving;

  const pay = async (): Promise<void> => {
    if (!wallet || !resolvedAddress || amountStroops === null) return;
    setPaying(true);
    setPayError(null);
    try {
      const res = await sendTip({
        config,
        secret: wallet.secret,
        fromAddress: wallet.address,
        toUsername: recipient,
        toAddress: resolvedAddress,
        stroops: amountStroops,
        memo: preparedMemo,
      });
      if (res.recordError) toast(`Tip landed, but recording it failed: ${res.recordError}`, 'warning');
      setResult({ txHash: res.txHash, amount: formatStroops(amountStroops, { group: true }) });
      setStep('done');
      void refreshBalance();
    } catch (err) {
      setPayError(errorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={`Tip @${recipient || '…'}`}
        subtitle="One-tap Stellar payments for registered friends"
        onBack={() => navigate('home')}
      />
      <div className="space-y-4">
        {!hasWallet && (
          <Card className="p-5 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--tg-button)_18%,transparent)] text-[var(--tg-accent)]">
              <Icon name="wallet" className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold">Create a wallet to tip{recipient ? ` @${recipient}` : ''}</h2>
            <p className="mx-auto mt-1 max-w-[300px] text-xs leading-relaxed text-[var(--tg-muted)]">
              Your key is generated on this device — OrbitPay never sees it. Your tip details are kept, so you can
              pay right after funding.
            </p>
            <CreateAndTipButton recipient={recipient} />
          </Card>
        )}

        {hasWallet && wallet && balance && !balance.funded && <FundCard config={config} />}

        <Card className="space-y-4 p-5">
          <Field
            label="To"
            hint={
              resolving
                ? 'Looking up…'
                : resolvedAddress
                  ? shortAddress(resolvedAddress)
                  : 'A registered OrbitPay username'
            }
            error={resolveError}
          >
            <div className="flex items-center gap-2">
              <span className="text-[var(--tg-muted)]">@</span>
              <input
                className="input"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                placeholder="alice"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          </Field>

          <Field
            label={`Amount (${config.asset.label})`}
            hint={maxAmount !== null ? `Balance: ${maxAmount}` : 'Fund the wallet first'}
            error={amountError}
          >
            <div className="flex gap-2">
              <input
                className="input"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="5"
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
            <p className="-mt-2 text-xs text-[var(--tg-warning)]">More than your balance.</p>
          )}

          <Field label="Memo (optional)" hint="Shown on-chain with the tip. Up to 28 characters.">
            <input
              className="input"
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="thanks!"
              maxLength={28}
            />
          </Field>

          {payError && (
            <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-danger)]">
              {payError}
            </p>
          )}

          <Button
            block
            loading={paying}
            disabled={!canPay}
            onClick={() => {
              if (!amount.trim()) return;
              try {
                parseAmount(amount, { label: 'Tip amount' });
              } catch {
                return;
              }
              void pay();
            }}
          >
            {paying ? 'Paying…' : `Tip ${amount.trim() || '…'} ${config.asset.label}`}
          </Button>

          {hasWallet && !balance?.funded && (
            <p className="text-center text-xs text-[var(--tg-muted)]">Get test funds above, then pay in one tap.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Create-wallet button that keeps the tip intent: after creation the same screen shows the fund + pay steps. */
function CreateAndTipButton({ recipient }: { recipient: string }): React.JSX.Element {
  const { createWallet, toast } = useApp();
  return (
    <Button
      className="mt-4"
      icon="plus"
      onClick={() => {
        createWallet();
        toast(
          recipient
            ? `Wallet created — fund it, then tip @${recipient}`
            : 'Wallet created — fund it to tip',
          'success',
        );
      }}
    >
      Create wallet
    </Button>
  );
}