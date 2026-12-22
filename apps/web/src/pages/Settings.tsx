import { useState } from 'react';
import { explorerAccount } from '@shared/format';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Field,
  Icon,
  Modal,
  PageHeader,
  RequireConfig,
  cx,
  type IconName,
} from '../components/ui';
import type { WebConfig } from '../lib/api';

export function SettingsPage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <SettingsInner config={config} />}</RequireConfig>
  );
}

function SettingsInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, username, createWallet, importWallet, disconnectWallet, toast } = useApp();
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRevealed, setExportRevealed] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importSecret, setImportSecret] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [newWalletOpen, setNewWalletOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  const closeModals = (): void => {
    setExportOpen(false);
    setExportRevealed(false);
    setImportOpen(false);
    setImportSecret('');
    setImportError(null);
    setNewWalletOpen(false);
    setDisconnectOpen(false);
  };

  const doImport = (): void => {
    const ok = importWallet(importSecret.trim());
    if (ok) {
      toast('Wallet imported', 'success');
      closeModals();
      navigate('home');
    } else {
      setImportError('That doesn’t look like a valid Stellar secret key (starts with S, 56 characters).');
    }
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Wallet, security and connection" onBack={() => navigate('home')} />
      <div className="space-y-4">
        {/* Identity */}
        <Card className="p-5">
          <p className="section-title mb-3">This device</p>
          {wallet ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-[var(--tg-muted)]">Address</span>
                {username ? (
                  <Badge tone="accent">@{username}</Badge>
                ) : (
                  <button type="button" className="link text-xs" onClick={() => navigate('register')}>
                    Claim @username
                  </button>
                )}
              </div>
              <p className="mono mt-2 break-all text-[13px] leading-relaxed text-[var(--tg-subtitle)]">
                {wallet.address}
              </p>
              <div className="mt-3 flex gap-2">
                <CopyButton value={wallet.address} label="Copy address" className="flex-1" />
                <a
                  href={explorerAccount(wallet.address, config.network)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm flex-1"
                >
                  <Icon name="external" className="h-[1.15em] w-[1.15em]" />
                  Explorer
                </a>
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--tg-muted)]">
              No wallet on this device yet.{' '}
              <button type="button" className="link" onClick={() => navigate('home')}>
                Create one from Home
              </button>
              .
            </p>
          )}
        </Card>

        {/* Non-custodial */}
        <Card className="flex items-start gap-3 p-4">
          <span className="icon-tile">
            <Icon name="shield" className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold">Non-custodial</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
              Your secret key is generated in this browser and stored only here (localStorage). OrbitPay’s servers
              never see it, and no one can recover it for you. Export it to keep a backup.
            </p>
          </div>
        </Card>

        {/* Actions */}
        <Card className="overflow-hidden p-1">
          <SettingsRow
            icon="eye"
            title="Export secret key"
            body="Back up the key that controls this wallet"
            disabled={!wallet}
            onClick={() => setExportOpen(true)}
          />
          <SettingsRow
            icon="download"
            title="Import secret key"
            body="Restore a wallet from its S… key"
            onClick={() => setImportOpen(true)}
          />
          <SettingsRow
            icon="plus"
            title="New wallet"
            body="Generate a fresh key pair on this device"
            onClick={() => setNewWalletOpen(true)}
          />
          <SettingsRow
            icon="close"
            title="Disconnect"
            body="Remove the wallet from this device"
            danger
            disabled={!wallet}
            onClick={() => setDisconnectOpen(true)}
          />
        </Card>

        {/* About */}
        <Card className="p-5">
          <p className="section-title mb-3">Connection</p>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--tg-muted)]">Network</dt>
              <dd className="font-semibold capitalize">Stellar {config.network}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--tg-muted)]">Asset</dt>
              <dd className="font-semibold">
                {config.asset.label} ({config.asset.code})
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--tg-muted)]">Registry</dt>
              <dd className="font-semibold capitalize">{config.registryMode}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--tg-muted)]">Version</dt>
              <dd className="mono font-semibold">{config.version}</dd>
            </div>
          </dl>
        </Card>

        <p className="px-1 text-center text-xs leading-relaxed text-[var(--tg-hint)]">
          OrbitPay is a demo for the Stellar ecosystem. Testnet assets have no cash value.
        </p>
      </div>

      {/* Export modal */}
      <Modal
        open={exportOpen}
        title="Export secret key"
        onClose={closeModals}
        footer={
          wallet && (
            <>
              <Button variant="secondary" block onClick={closeModals}>
                Cancel
              </Button>
              {exportRevealed ? (
                <CopyButton value={wallet.secret} label="Copy secret" className="flex-1" />
              ) : (
                <Button block icon="eye" onClick={() => setExportRevealed(true)}>
                  I understand — show it
                </Button>
              )}
            </>
          )
        }
      >
        <div className="flex items-start gap-2 rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-[var(--tg-danger)]">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="text-xs leading-relaxed">
            Anyone with this secret key can move your funds. Never share it, never paste it into a chat, and don’t
            store it anywhere unsafe. OrbitPay support will never ask for it.
          </p>
        </div>
        {exportRevealed && wallet && (
          <p className="mono mt-3 break-all rounded-xl bg-[var(--tg-secondary-bg)] p-3 text-xs leading-relaxed text-[var(--tg-subtitle)]">
            {wallet.secret}
          </p>
        )}
      </Modal>

      {/* Import modal */}
      <Modal
        open={importOpen}
        title="Import secret key"
        onClose={closeModals}
        footer={
          <>
            <Button variant="secondary" block onClick={closeModals}>
              Cancel
            </Button>
            <Button block disabled={!importSecret.trim()} onClick={doImport}>
              Import
            </Button>
          </>
        }
      >
        {wallet && (
          <p className="mb-3 rounded-xl bg-[color-mix(in_srgb,var(--tg-warning)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-warning)]">
            You already have a wallet on this device. Importing replaces it — export the current key first if you
            want to keep it.
          </p>
        )}
        <Field label="Secret key (S…)" error={importError}>
          <textarea
            className="input mono text-xs"
            value={importSecret}
            onChange={(event) => {
              setImportSecret(event.target.value);
              setImportError(null);
            }}
            placeholder="S…"
            rows={3}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>
      </Modal>

      {/* New wallet modal */}
      <Modal
        open={newWalletOpen}
        title="Create a new wallet?"
        onClose={closeModals}
        footer={
          <>
            <Button variant="secondary" block onClick={closeModals}>
              Cancel
            </Button>
            <Button
              block
              onClick={() => {
                createWallet();
                toast('New wallet created', 'success');
                closeModals();
                navigate('home');
              }}
            >
              Create new wallet
            </Button>
          </>
        }
      >
        {wallet ? (
          <p>
            This replaces the wallet on this device. The current key will be gone from storage — if you haven’t
            exported it, you won’t be able to get it back.
          </p>
        ) : (
          <p>A fresh Stellar key pair will be generated on this device. Free, instant, non-custodial.</p>
        )}
      </Modal>

      {/* Disconnect modal */}
      <Modal
        open={disconnectOpen}
        title="Disconnect wallet?"
        onClose={closeModals}
        footer={
          <>
            <Button variant="secondary" block onClick={closeModals}>
              Cancel
            </Button>
            <Button
              variant="danger"
              block
              onClick={() => {
                disconnectWallet();
                toast('Wallet removed from this device', 'info');
                closeModals();
                navigate('home');
              }}
            >
              Disconnect
            </Button>
          </>
        }
      >
        <p>
          The wallet is removed from this device. Your registered @username and on-chain history stay as they are —
          you can re-import the secret key anytime.
        </p>
      </Modal>
    </div>
  );
}

function SettingsRow({
  icon,
  title,
  body,
  onClick,
  disabled,
  danger,
}: {
  icon: IconName;
  title: string;
  body: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx('link-row rounded-2xl', disabled && 'cursor-not-allowed opacity-40')}
      onClick={onClick}
      disabled={disabled}
    >
      <span className={cx('icon-tile', danger && 'bg-[color-mix(in_srgb,var(--tg-danger)_14%,transparent)] text-[var(--tg-danger)]')}>
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block text-sm font-bold', danger && 'text-[var(--tg-danger)]')}>{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tg-muted)]">{body}</span>
      </span>
      <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
    </button>
  );
}