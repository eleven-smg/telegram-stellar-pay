import { useEffect, useState } from 'react';
import { explorerContract } from '@shared/format';
import { normalizeUsername, usernameError } from '@shared/validate';
import { buildRegisterBody } from '../lib/register';
import {
  errorMessage,
  registerUsername,
  resolveUsername,
  type RegisterResponse,
  type WebConfig,
} from '../lib/api';
import { navigate } from '../lib/router';
import { isTelegram } from '../lib/telegram';
import { useApp } from '../state/AppContext';
import {
  Badge,
  Button,
  Card,
  Field,
  Icon,
  NoWalletCard,
  PageHeader,
  RequireConfig,
  TxLink,
} from '../components/ui';

type Availability =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'free' }
  | { status: 'taken'; message: string }
  | { status: 'mine' }
  | { status: 'error'; message: string };

export function RegisterPage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <RegisterInner config={config} />}</RequireConfig>
  );
}

function RegisterInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet, username, setUsername, toast } = useApp();
  const [name, setName] = useState('');
  const [avail, setAvail] = useState<Availability>({ status: 'idle' });
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState<RegisterResponse | null>(null);

  const normalized = normalizeUsername(name);
  const inputError = name.trim() ? usernameError(name) : null;

  const address = wallet?.address;
  useEffect(() => {
    if (!address || !normalized || inputError) {
      setAvail({ status: 'idle' });
      return;
    }
    if (normalized === username) {
      setAvail({ status: 'mine' });
      return;
    }
    setAvail({ status: 'checking' });
    let cancelled = false;
    const timer = window.setTimeout(() => {
      resolveUsername(normalized)
        .then((res) => {
          if (cancelled) return;
          if (res.found && res.user) {
            if (res.user.address === address) setAvail({ status: 'mine' });
            else setAvail({ status: 'taken', message: `@${normalized} is already taken` });
          } else {
            setAvail({ status: 'free' });
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) setAvail({ status: 'error', message: errorMessage(err) });
        });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalized, inputError, username, address]);

  if (!wallet) {
    return (
      <div>
        <PageHeader title="Username" onBack={() => navigate('home')} />
        <NoWalletCard body="Your wallet signs the registration — create one first, then claim a @handle." />
      </div>
    );
  }

  if (config.telegramAuthRequired && !isTelegram()) {
    const bot = config.botUsername ?? 'StellarPayOrbitBot';
    return (
      <div>
        <PageHeader title="Username" onBack={() => navigate('home')} />
        <Card className="p-5">
          <span className="icon-tile">
            <Icon name="shield" className="h-5 w-5" />
          </span>
          <h3 className="mt-3 text-base font-bold">Registration requires Telegram</h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--tg-muted)]">
            This hosted server verifies your Telegram identity before it registers a username. Open the
            Mini App inside Telegram to claim or rename a handle.
          </p>
          <a
            className="btn btn-primary mt-4"
            href={`https://t.me/${bot}`}
            target="_blank"
            rel="noreferrer"
          >
            Open @{bot} in Telegram
          </a>
        </Card>
      </div>
    );
  }

  if (done) {
    return <RegisterDone config={config} result={done} />;
  }

  const isRename = Boolean(username) && Boolean(normalized) && normalized !== username;
  const canSubmit =
    !inputError &&
    Boolean(normalized) &&
    normalized !== username &&
    (avail.status === 'free' || avail.status === 'mine');

  const submit = async (): Promise<void> => {
    if (!canSubmit || !wallet) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const body = await buildRegisterBody({
        config,
        secret: wallet.secret,
        address: wallet.address,
        username: normalized,
        action: isRename ? 'rename' : 'register',
      });
      const res = await registerUsername(body);
      setUsername(res.user.username);
      setDone(res);
      toast(res.renamed ? `Renamed to @${res.user.username}` : `@${res.user.username} is yours!`, 'success');
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={isRename ? 'Rename' : 'Claim your @username'}
        subtitle="A handle friends can tip, split and pay you with"
        onBack={() => navigate('home')}
      />
      <div className="space-y-4">
        {username && (
          <Card className="flex items-center gap-3 p-4">
            <span className="icon-tile">
              <Icon name="at" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold">
                Current: <span className="text-[var(--tg-accent)]">@{username}</span>
              </h3>
              <p className="mt-0.5 text-xs text-[var(--tg-muted)]">Registering a new name renames this wallet.</p>
            </div>
            <Badge tone="success">Registered</Badge>
          </Card>
        )}

        <Card className="space-y-4 p-5">
          <Field
            label="New username"
            hint="3-20 characters: letters, numbers and underscores, starting with a letter."
            error={inputError}
          >
            <div className="flex items-center gap-2">
              <span className="text-[var(--tg-muted)]">@</span>
              <input
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="nova"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          </Field>

          {avail.status === 'checking' && (
            <p className="flex items-center gap-2 text-xs text-[var(--tg-muted)]">
              <span className="spinner h-3.5 w-3.5" /> Checking availability…
            </p>
          )}
          {avail.status === 'free' && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tg-success)]">
              <Icon name="check" className="h-3.5 w-3.5" /> @{normalized} is available
            </p>
          )}
          {avail.status === 'mine' && normalized && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--tg-subtitle)]">
              <Icon name="info" className="h-3.5 w-3.5" /> You already own @{normalized}
            </p>
          )}
          {avail.status === 'taken' && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tg-danger)]">
              <Icon name="close" className="h-3.5 w-3.5" /> {avail.message}
            </p>
          )}
          {avail.status === 'error' && (
            <p className="text-xs text-[var(--tg-warning)]">{avail.message}</p>
          )}

          {submitError && (
            <p className="rounded-xl bg-[color-mix(in_srgb,var(--tg-danger)_12%,transparent)] p-3 text-xs leading-relaxed text-[var(--tg-danger)]">
              {submitError}
            </p>
          )}

          <Button block loading={busy} disabled={!canSubmit} onClick={() => void submit()}>
            {isRename ? `Rename to @${normalized || '…'}` : `Claim @${normalized || '…'}`}
          </Button>
        </Card>

        <Card className="flex items-start gap-3 p-4">
          <span className="icon-tile">
            <Icon name={config.registryMode === 'contract' ? 'shield' : 'info'} className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold">
              {config.registryMode === 'contract' ? 'On-chain Soroban registry' : 'OrbitPay registry'}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--tg-muted)]">
              {config.registryMode === 'contract'
                ? 'Usernames are recorded in a Soroban smart contract on Stellar testnet. Your wallet signs the registration and OrbitPay sponsors the on-chain fee — it’s free for you.'
                : 'Usernames are recorded in the OrbitPay registry. Your wallet signs a message proving ownership; registration is free with no on-chain fee.'}{' '}
              Your Telegram identity is never revealed — only a one-way hash links the handle to you.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}

function RegisterDone({ config, result }: { config: WebConfig; result: RegisterResponse }): React.JSX.Element {
  return (
    <div>
      <PageHeader title="Username" onBack={() => navigate('home')} />
      <Card className="p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--tg-success)_15%,transparent)] text-[var(--tg-success)]">
          <Icon name="check" className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-bold">
          {result.renamed ? 'Renamed!' : 'You’re on the registry!'}
        </h2>
        <p className="mt-1 text-sm text-[var(--tg-muted)]">
          Friends can now find you as <span className="font-bold text-[var(--tg-accent)]">@{result.user.username}</span>
          {result.unchanged && ' (already registered — nothing changed)'}
        </p>

        <dl className="mt-4 space-y-2 text-left text-sm">
          {result.txHash && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--tg-secondary-bg)] px-3 py-2">
              <dt className="text-[var(--tg-muted)]">Transaction</dt>
              <dd>
                <TxLink hash={result.txHash} network={config.network} />
              </dd>
            </div>
          )}
          {result.contractId && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--tg-secondary-bg)] px-3 py-2">
              <dt className="text-[var(--tg-muted)]">Contract</dt>
              <dd>
                <a
                  href={explorerContract(result.contractId, config.network)}
                  target="_blank"
                  rel="noreferrer"
                  className="mono link inline-flex items-center gap-1 text-xs"
                >
                  {`${result.contractId.slice(0, 8)}…${result.contractId.slice(-6)}`}
                  <Icon name="external" className="h-3 w-3" />
                </a>
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--tg-secondary-bg)] px-3 py-2">
            <dt className="text-[var(--tg-muted)]">Mode</dt>
            <dd className="font-semibold capitalize">{result.mode}</dd>
          </div>
        </dl>

        <Button className="mt-5" block onClick={() => navigate('home')}>
          Back to home
        </Button>
      </Card>
    </div>
  );
}