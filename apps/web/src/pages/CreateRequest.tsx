import { useState } from 'react';
import { tryParseAmount } from '@shared/money';
import { miniAppLink, shareUrl } from '@shared/links';
import { formatStroops } from '@shared/money';
import { unitsToStroops } from '../lib/format';
import { createRequest, errorMessage, type WebConfig } from '../lib/api';
import type { PaymentRequest } from '@shared/types';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import {
  Button,
  Card,
  CopyButton,
  Field,
  Icon,
  NoWalletCard,
  PageHeader,
} from '../components/ui';

/**
 * "Request a payment" form: amount + memo → POST /api/requests → a shareable
 * pay link. Used by both the #/pay (no token) and #/request routes.
 */
export function CreateRequestForm({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, username, toast } = useApp();
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PaymentRequest | null>(null);

  if (!wallet) {
    return (
      <div>
        <PageHeader title="Request payment" onBack={() => navigate('home')} />
        <NoWalletCard body="Requests are tied to your wallet — create one first." />
      </div>
    );
  }

  if (!username) {
    return (
      <div>
        <PageHeader title="Request payment" onBack={() => navigate('home')} />
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--tg-button)_18%,transparent)] text-[var(--tg-accent)]">
            <Icon name="at" className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold">Register a @username first</h2>
          <p className="mx-auto mt-1 max-w-[300px] text-xs leading-relaxed text-[var(--tg-muted)]">
            Pay links identify who is asking, so a registered handle is required.
          </p>
          <Button className="mt-4" icon="at" onClick={() => navigate('register')}>
            Claim @username
          </Button>
        </Card>
      </div>
    );
  }

  const amountStroops = amount.trim() ? tryParseAmount(amount, { label: 'Amount' }) : null;
  const amountError = amount.trim() && amountStroops === null ? 'Enter an amount like 12.5.' : null;

  const create = async (): Promise<void> => {
    if (!wallet || amountStroops === null) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createRequest({
        creatorUsername: username,
        creatorAddress: wallet.address,
        amount: formatStroops(amountStroops, { group: false }),
        memo: memo.trim() ? memo.trim() : undefined,
        source: 'miniapp',
      });
      setCreated(res.request);
      toast('Request created — share the link', 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const payLink = miniAppLink({
      botUsername: config.botUsername,
      publicBaseUrl: config.publicBaseUrl,
      route: 'pay',
      params: { token: created.token },
    });
    const amountLabel = formatStroops(unitsToStroops(created.amount) ?? 0n, { group: true });
    return (
      <div>
        <PageHeader title="Request ready" onBack={() => navigate('request', {}, { replace: true })} />
        <Card className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--tg-success)_15%,transparent)] text-[var(--tg-success)]">
            <Icon name="request" className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold">
            {amountLabel} {config.asset.label}
            {created.memo ? ` · “${created.memo}”` : ''}
          </h2>
          <p className="mt-1 text-sm text-[var(--tg-muted)]">
            Anyone with this link can pay you in one tap.
          </p>
          <div className="mt-4 rounded-xl bg-[var(--tg-secondary-bg)] p-3">
            <p className="mono break-all text-left text-xs text-[var(--tg-subtitle)]">{payLink}</p>
          </div>
          <div className="mt-4 flex gap-2">
            <a
              href={shareUrl(payLink, `Pay me ${amountLabel} ${config.asset.label} on OrbitPay`)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm flex-1"
            >
              <Icon name="share" className="h-[1.15em] w-[1.15em]" />
              Share
            </a>
            <CopyButton value={payLink} label="Copy link" className="flex-1" />
          </div>
          <Button className="mt-2" block variant="secondary" onClick={() => navigate('pay', { token: created.token })}>
            View request
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Request payment" subtitle="Ask someone to pay you — share one link" onBack={() => navigate('home')} />
      <Card className="space-y-4 p-5">
        <Field label={`Amount (${config.asset.label})`} error={amountError}>
          <input
            className="input"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="12.5"
            inputMode="decimal"
            autoCapitalize="none"
            autoComplete="off"
          />
        </Field>
        <Field label="What’s it for? (optional)" hint="Up to 28 characters — shown on the pay screen.">
          <input
            className="input"
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            placeholder="pizza 🍕"
            maxLength={28}
          />
        </Field>
        {error && (
          <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-danger)]">
            {error}
          </p>
        )}
        <Button block loading={busy} disabled={amountStroops === null} onClick={() => void create()}>
          Create request
        </Button>
      </Card>
    </div>
  );
}

