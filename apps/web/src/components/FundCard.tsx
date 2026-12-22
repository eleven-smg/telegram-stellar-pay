import { useState } from 'react';
import { fundWallet } from '../lib/flows';
import { errorMessage, type WebConfig } from '../lib/api';
import { useApp } from '../state/AppContext';
import { Button, Card, Icon, cx } from './ui';

/**
 * "Get test funds" card: funds the current wallet on Stellar testnet via the
 * faucet (friendbot XLM + trustline + demo asset). Shows live progress steps.
 */
export function FundCard({ config, compact = false }: { config: WebConfig; compact?: boolean }): React.JSX.Element | null {
  const { wallet, balance, refreshBalance, toast } = useApp();
  const [funding, setFunding] = useState(false);
  const [step, setStep] = useState<string | null>(null);

  if (!wallet) return null;
  const funded = Boolean(balance?.funded);

  const fund = async (): Promise<void> => {
    setFunding(true);
    try {
      const res = await fundWallet({
        config,
        secret: wallet.secret,
        address: wallet.address,
        onStep: setStep,
      });
      await refreshBalance();
      toast(
        res.txHash ? `Received ${res.sent} ${res.assetLabel}` : 'Wallet funded with test XLM',
        'success',
      );
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setFunding(false);
      setStep(null);
    }
  };

  return (
    <Card className={cx('p-4', compact ? '' : 'p-5')}>
      <div className="flex items-start gap-3">
        <span className="icon-tile">
          <Icon name="download" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold">{funded ? 'Top up test funds' : 'Get test funds'}</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
            {funded
              ? `Add more ${config.asset.label} and test XLM — free, no cash value.`
              : `Friendbot XLM plus ${config.asset.label}, enough to try every flow. Free — no cash value.`}
          </p>
          <Button className="mt-3" size="sm" loading={funding} onClick={() => void fund()}>
            {funding ? (step ?? 'Working…') : funded ? 'Top up' : 'Get test funds'}
          </Button>
        </div>
      </div>
    </Card>
  );
}