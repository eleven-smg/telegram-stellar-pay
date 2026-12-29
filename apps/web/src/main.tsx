// Must be the first import: stellar-base's crypto shim needs the Buffer global.
import './polyfills';
import { useEffect, useState, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import { decodeStartParam } from '@shared/links';
import { AppProvider, useApp, type Toast } from './state/AppContext';
import { navigate, startParamToHash, useRoute, type Route } from './lib/router';
import { getStartParam, getTelegramUser, initTelegram } from './lib/telegram';
import { Badge, Button, Icon, cx, type IconName } from './components/ui';
import { HomePage } from './pages/Home';
import { SendPage } from './pages/Send';
import { ReceivePage } from './pages/Receive';
import { ActivityPage } from './pages/Activity';
import { RegisterPage } from './pages/Register';
import { TipPage } from './pages/Tip';
import { SplitPage } from './pages/Split';
import { PayPage } from './pages/Pay';
import { RequestPage } from './pages/Request';
import { ChatPage } from './pages/Chat';
import { JudgePage } from './pages/Judge';
import { SettingsPage } from './pages/Settings';

const root = ReactDOM.createRoot(document.getElementById('root')!);

/* ---------------------------------------------------------------- start params */

/**
 * Apply a Telegram `startapp` deep link once at startup: decode the start_param
 * and, when the app has no route of its own yet, land on the decoded hash.
 */
function applyStartParam(): void {
  const param = getStartParam();
  if (!param) return;
  const decoded = decodeStartParam(param);
  if (!decoded) return;
  const hash = startParamToHash(decoded.route, decoded.params);
  if (!hash) return;
  const current = window.location.hash;
  if (!current || current === '#' || current === '#/' || current === '#/home') {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new Event('hashchange'));
  }
}

/* ---------------------------------------------------------------- chrome bits */

const TABS: Array<{ name: 'home' | 'send' | 'receive' | 'activity'; label: string; icon: IconName }> = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'send', label: 'Send', icon: 'send' },
  { name: 'receive', label: 'Receive', icon: 'receive' },
  { name: 'activity', label: 'Activity', icon: 'activity' },
];

function OrbitLogo(): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 text-[var(--tg-accent)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" opacity="0.9" />
      <ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-24 12 12)" />
      <circle cx="20.4" cy="8.4" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ToastStack({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }): React.JSX.Element | null {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          className={cx('toast', `toast-${t.type}`)}
          onClick={() => onDismiss(t.id)}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}

function MenuSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.JSX.Element | null {
  const { config, username } = useApp();
  if (!open) return null;

  const items: Array<{ icon: IconName; title: string; body: string; route: string }> = [
    {
      icon: 'at',
      title: username ? 'Rename username' : 'Claim username',
      body: username ? `Currently @${username}` : 'Reserve your @handle on the registry',
      route: 'register',
    },
    {
      icon: 'chat',
      title: 'Demo chat',
      body: 'Bot commands and the x402 insight shop',
      route: 'chat',
    },
  ];
  if (config?.judgeMode) {
    items.push({
      icon: 'judge',
      title: 'Judge Mode',
      body: 'Seed real testnet transactions',
      route: 'judge',
    });
  }
  items.push({
    icon: 'settings',
    title: 'Settings',
    body: 'Wallet, export, import, disconnect',
    route: 'settings',
  });

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="absolute left-1/2 top-16 w-[calc(100%-2rem)] max-w-[428px] -translate-x-1/2">
        <div className="card overflow-hidden p-1.5">
          {items.map((item) => (
            <button
              key={item.route}
              type="button"
              className="link-row rounded-2xl"
              onClick={() => {
                onClose();
                navigate(item.route);
              }}
            >
              <span className="icon-tile">
                <Icon name={item.icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{item.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tg-muted)]">{item.body}</span>
              </span>
              <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-[var(--tg-muted)]" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- app shell */

function renderPage(route: Route): ReactNode {
  switch (route.name) {
    case 'send':
      return <SendPage />;
    case 'receive':
      return <ReceivePage />;
    case 'activity':
      return <ActivityPage />;
    case 'register':
      return <RegisterPage />;
    case 'tip':
      return <TipPage />;
    case 'split':
      return <SplitPage />;
    case 'pay':
      return <PayPage />;
    case 'request':
      return <RequestPage />;
    case 'chat':
      return <ChatPage />;
    case 'judge':
      return <JudgePage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <HomePage />;
  }
}

function App(): React.JSX.Element {
  const route = useRoute();
  const { config, configError, username, toasts, dismissToast, reloadConfig } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    initTelegram();
    applyStartParam();
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [route.path]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col">
      <header className="app-header">
        <div className="flex items-center justify-between gap-3 px-4 pb-1.5 pt-3">
          <button
            type="button"
            className="flex items-center gap-2"
            onClick={() => navigate('home')}
            aria-label="OrbitPay home"
          >
            <OrbitLogo />
            <span className="text-lg font-extrabold tracking-tight">
              Orbit<span className="text-[var(--tg-accent)]">Pay</span>
            </span>
          </button>
          <div className="flex items-center gap-2">
            {username && <Badge tone="accent">@{username}</Badge>}
            <button type="button" className="icon-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              <Icon name="menu" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 px-4 pb-2">
          <Badge tone="info">{config ? `Stellar ${config.network}` : 'Stellar testnet'}</Badge>
          {config && <Badge>{config.asset.label}</Badge>}
        </div>
      </header>

      <div className="px-4">
        {configError && !config && (
          <div className="banner mt-3" role="alert">
            <Icon name="alert" className="h-4 w-4 shrink-0 text-[var(--tg-danger)]" />
            <span className="min-w-0 flex-1">{configError}</span>
            <Button size="sm" variant="secondary" onClick={reloadConfig}>
              Retry
            </Button>
          </div>
        )}
      </div>

      <main className="flex-1 px-4 pb-8 pt-4">{renderPage(route)}</main>

      <nav className="tab-bar" aria-label="Primary">
        {TABS.map((tab) => (
          <button
            key={tab.name}
            type="button"
            className={cx('tab', route.name === tab.name && 'tab-active')}
            onClick={() => navigate(tab.name)}
            aria-current={route.name === tab.name ? 'page' : undefined}
          >
            <Icon name={tab.icon} className="h-[22px] w-[22px]" />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

root.render(
  <AppProvider>
    <App />
  </AppProvider>,
);