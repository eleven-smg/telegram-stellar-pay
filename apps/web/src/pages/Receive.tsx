import { useEffect, useState } from 'react';
import { toDataURL } from 'qrcode';
import { miniAppLink, shareUrl } from '@shared/links';
import { navigate } from '../lib/router';
import type { WebConfig } from '../lib/api';
import { useApp } from '../state/AppContext';
import {
  Badge,
  Card,
  CopyButton,
  Icon,
  NoWalletCard,
  PageHeader,
  RequireConfig,
  Spinner,
} from '../components/ui';

export function ReceivePage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <ReceiveInner config={config} />}</RequireConfig>
  );
}

function ReceiveInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, username } = useApp();
  const [qr, setQr] = useState<string | null>(null);
  const [qrFailed, setQrFailed] = useState(false);

  const address = wallet?.address;
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    setQr(null);
    setQrFailed(false);
    toDataURL(address, {
      width: 480,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#10142b', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQrFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [address]);

  if (!wallet) {
    return (
      <div>
        <PageHeader title="Receive" onBack={() => navigate('home')} />
        <NoWalletCard body="Create a wallet to get a Stellar address, a QR code and a share link." />
      </div>
    );
  }

  const shareLink = miniAppLink({
    botUsername: config.botUsername,
    publicBaseUrl: config.publicBaseUrl,
    route: 'home',
  });

  return (
    <div>
      <PageHeader title="Receive" subtitle="Share your address or let people scan the code" onBack={() => navigate('home')} />
      <div className="space-y-4">
        <Card className="p-5">
          <div className="mx-auto w-fit rounded-2xl bg-white p-3">
            {qr ? (
              <img src={qr} alt={`QR code for ${wallet.address}`} width={220} height={220} className="h-[220px] w-[220px]" />
            ) : qrFailed ? (
              <div className="flex h-[220px] w-[220px] items-center justify-center text-xs text-[var(--tg-muted)]">
                QR unavailable — copy the address instead.
              </div>
            ) : (
              <div className="flex h-[220px] w-[220px] items-center justify-center">
                <Spinner className="h-6 w-6 text-[var(--tg-muted)]" />
              </div>
            )}
          </div>

          <p className="mono mt-4 break-all text-center text-[13px] leading-relaxed text-[var(--tg-subtitle)]">
            {wallet.address}
          </p>

          <div className="mt-4 flex gap-2">
            <CopyButton value={wallet.address} label="Copy address" className="flex-1" />
            <a
              href={shareUrl(shareLink, `Send me ${config.asset.label} on OrbitPay (Stellar ${config.network})`)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm flex-1"
            >
              <Icon name="share" className="h-[1.15em] w-[1.15em]" />
              Share
            </a>
          </div>
        </Card>

        <Card className="flex items-start gap-3 p-4">
          <span className="icon-tile">
            <Icon name="info" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold">
              {config.asset.label} on Stellar {config.network}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
              {config.asset.official
                ? `Send ${config.asset.code} to this address. Demo assets have no cash value.`
                : `${config.asset.label} is a demo asset with no cash value — perfect for trying every flow.`}
              {username && (
                <>
                  {' '}
                  Registered friends can also find you instantly as <Badge tone="accent">@{username}</Badge>.
                </>
              )}
            </p>
          </div>
        </Card>

        <p className="px-1 text-center text-xs leading-relaxed text-[var(--tg-hint)]">
          Never share your secret key — only this public address. Anyone with the address can pay you; nobody can
          move your funds with it.
        </p>
      </div>
    </div>
  );
}