import { useEffect, useState } from 'react';
import { formatStroops, parseAmount } from '@shared/money';
import { unitsToStroops } from '../lib/format';
import { errorMessage, getRequest, type PayInfo, type WebConfig } from '../lib/api';
import { payRequestFlow } from '../lib/flows';
import { assetBalance } from '../lib/balance';
import { navigate, useRoute } from '../lib/router';
import { useApp } from '../state/AppContext';
import { CreateRequestForm } from './CreateRequest';
import { FundCard } from '../components/FundCard';
import {
  Badge,
  Button,
  Card,
  Icon,
  PageHeader,
  RequireConfig,
  TxLink,
} from '../components/ui';
import type { PaymentRequest } from '@shared/types';

export function PayPage(): React.JSX.Element {
  const route = useRoute();
  const token = route.params.token ?? '';
  return (
    <RequireConfig>
      {(config) => (token ? <PayRequest key={route.path} config={config} token={token} /> : <CreateRequestForm key={route.path} config={config} />)}
    </RequireConfig>
  );
}

function PayRequest({ config, token }: { config: WebConfig; token: string }): React.JSX.Element {
  const { wallet, balance, refreshBalance, toast } = useApp();
  const [request, setRequest] = useState<PaymentRequest | null>(null);
  const [pay, setPay] = useState<PayInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paidTx, setPaidTx] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getRequest(token)
      .then((res) => {
        if (!cancelled) {
          setRequest(res.request);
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
  }, [token, nonce]);

  if (error) {
    return (
      <div>
        <PageHeader title="Payment request" onBack={() => navigate('home')} />
        <Card>
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="max-w-[300px] text-sm leading-relaxed text-[var(--tg-subtitle)]">{error}</p>
            <Button variant="secondary" size="sm" icon="refresh" onClick={() => setNonce((n) => n + 1)}>
              Try again
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!request || !pay) {
    return (
      <div>
        <PageHeader title="Payment request" onBack={() => navigate('home')} />
        <Card>
          <div className="flex flex-col items-center gap-3 py-16 text-[var(--tg-muted)]">
            <span className="spinner h-6 w-6" role="status" aria-label="Loading" />
            <p className="text-sm">Loading request…</p>
          </div>
        </Card>
      </div>
    );
  }

  const requestStroops = unitsToStroops(request.amount) ?? 0n;
  const amountLabel = formatStroops(requestStroops, { group: true });
  const isOwn = Boolean(wallet && request.creatorAddress === wallet.address);
  const maxStroops = assetBalance(balance, config.asset.code);
  const insufficient = maxStroops !== null && requestStroops > maxStroops;

  const doPay = async (): Promise<void> => {
    if (!wallet) return;
    setPaying(true);
    setPayError(null);
    try {
      const stroops = parseAmount(request.amount, { label: 'Amount' });
      const res = await payRequestFlow({
        config,
        secret: wallet.secret,
        fromAddress: wallet.address,
        token,
        pay,
        stroops,
      });
      if (res.recordError) toast(`Payment landed, but recording it failed: ${res.recordError}`, 'warning');
      else toast('Request paid', 'success');
      setPaidTx(res.txHash);
      if (res.request) setRequest(res.request);
      else setNonce((n) => n + 1);
      void refreshBalance();
    } catch (err) {
      setPayError(errorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const status = request.status;

  return (
    <div>
      <PageHeader
        title="Payment request"
        subtitle={`From @${request.creatorUsername}`}
        onBack={() => navigate('home')}
        right={
          <Badge
            tone={status === 'open' ? 'warning' : status === 'paid' ? 'success' : 'danger'}
          >
            {status === 'open' ? 'Open' : status === 'paid' ? 'Paid' : 'Cancelled'}
          </Badge>
        }
      />
      <div className="space-y-4">
        <Card className="p-6 text-center">
          <div
            className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full ${
              status === 'paid'
                ? 'bg-[color-mix(in_srgb,var(--tg-success)_15%,transparent)] text-[var(--tg-success)]'
                : status === 'cancelled'
                  ? 'bg-[color-mix(in_srgb,var(--tg-danger)_13%,transparent)] text-[var(--tg-danger)]'
                  : 'bg-[color-mix(in_srgb,var(--tg-button)_18%,transparent)] text-[var(--tg-accent)]'
            }`}
          >
            <Icon name={status === 'paid' ? 'check' : status === 'cancelled' ? 'close' : 'request'} className="h-7 w-7" />
          </div>
          <div className="text-4xl font-extrabold tracking-tight">
            {amountLabel}{' '}
            <span className="text-lg font-semibold text-[var(--tg-muted)]">{config.asset.label}</span>
          </div>
          {request.memo && <p className="mt-2 text-sm text-[var(--tg-subtitle)]">“{request.memo}”</p>}

          {status === 'paid' && (
            <div className="mt-3 space-y-1 text-sm">
              <p className="text-[var(--tg-success)]">
                Paid{request.paidByUsername ? ` by @${request.paidByUsername}` : ''}
              </p>
              {(paidTx ?? request.txHash) && (
                <TxLink hash={(paidTx ?? request.txHash) as string} network={config.network} />
              )}
            </div>
          )}

          {status === 'cancelled' && (
            <p className="mt-3 text-sm text-[var(--tg-muted)]">This request was cancelled.</p>
          )}

          {status === 'open' && !isOwn && (
            <div className="mt-5 space-y-3">
              {!wallet && (
                <Card className="p-4 text-left">
                  <h3 className="flex items-center gap-2 text-sm font-bold">
                    <Icon name="wallet" className="h-4 w-4 text-[var(--tg-accent)]" /> Create a wallet to pay
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--tg-muted)]">
                    Your key is generated on this device. Fund it with free test funds, then pay in one tap —
                    this request stays open.
                  </p>
                  <CreateWalletInline />
                </Card>
              )}

              {wallet && balance && !balance.funded && <FundCard config={config} />}

              {wallet && (
                <>
                  {payError && (
                    <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-left text-xs leading-relaxed text-[var(--tg-danger)]">
                      {payError}
                    </p>
                  )}
                  {insufficient && (
                    <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-warning)_12%,transparent)] p-3 text-left text-xs leading-relaxed text-[var(--tg-warning)]">
                      Not enough {config.asset.label} — top up with test funds above, then pay.
                    </p>
                  )}
                  <Button
                    block
                    loading={paying}
                    disabled={insufficient}
                    onClick={() => void doPay()}
                  >
                    {paying ? 'Paying…' : `Pay ${amountLabel} ${config.asset.label}`}
                  </Button>
                  <p className="text-xs text-[var(--tg-hint)]">
                    Settles on Stellar {config.network} · memo <span className="mono">{pay.memo ?? '—'}</span>
                  </p>
                </>
              )}
            </div>
          )}

          {status === 'open' && isOwn && (
            <p className="mt-3 text-sm text-[var(--tg-muted)]">This is your own request — sharing the link is the way to get paid.</p>
          )}
        </Card>

        {status === 'paid' && (
          <Button block variant="secondary" onClick={() => navigate('activity')}>
            View activity
          </Button>
        )}
      </div>
    </div>
  );
}

function CreateWalletInline(): React.JSX.Element {
  const { createWallet, toast } = useApp();
  return (
    <Button
      className="mt-3"
      size="sm"
      icon="plus"
      onClick={() => {
        createWallet();
        toast('Wallet created — get test funds, then pay', 'success');
      }}
    >
      Create wallet
    </Button>
  );
}