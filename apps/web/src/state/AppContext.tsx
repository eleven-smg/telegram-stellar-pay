import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { WalletSnapshot } from '@shared/types';
import {
  ApiError,
  errorMessage,
  getWallet,
  getConfig,
  NETWORK_ERROR_MESSAGE,
  type WebConfig,
} from '../lib/api';
import {
  clearWallet,
  createWallet as createWalletStore,
  importWallet as importWalletStore,
  loadWallet,
  type WalletState,
} from '../lib/wallet';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface AppContextValue {
  // config
  config: WebConfig | null;
  configError: string | null;
  configLoading: boolean;
  reloadConfig: () => void;
  // wallet
  wallet: WalletState | null;
  hasWallet: boolean;
  createWallet: () => WalletState;
  importWallet: (secret: string) => boolean;
  disconnectWallet: () => void;
  // profile (registered @username for the current wallet)
  username: string | null;
  setUsername: (username: string | null) => void;
  // balance
  balance: WalletSnapshot | null;
  balanceLoading: boolean;
  balanceError: string | null;
  refreshBalance: () => Promise<WalletSnapshot | null>;
  // toasts
  toasts: Toast[];
  toast: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

let toastSeq = 0;

export function AppProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [config, setConfig] = useState<WebConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configNonce, setConfigNonce] = useState(0);

  const [wallet, setWallet] = useState<WalletState | null>(() => loadWallet());
  const [username, setUsername] = useState<string | null>(null);
  const [balance, setBalance] = useState<WalletSnapshot | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const balanceSeq = useRef(0);

  // ---- config load
  useEffect(() => {
    let cancelled = false;
    setConfigLoading(true);
    setConfigError(null);
    getConfig()
      .then((cfg) => {
        if (cancelled) return;
        setConfig(cfg);
        setConfigError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setConfig(null);
        setConfigError(err instanceof ApiError ? err.message : NETWORK_ERROR_MESSAGE);
      })
      .finally(() => {
        if (!cancelled) setConfigLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [configNonce]);

  const reloadConfig = useCallback(() => setConfigNonce((n) => n + 1), []);

  // ---- toasts
  const dismissToast = useCallback((id: string) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = `t${++toastSeq}`;
      setToasts((list) => [...list.slice(-2), { id, message, type }]);
      window.setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast],
  );

  // ---- balance + username load (whenever the wallet address changes)
  const refreshBalance = useCallback(async (): Promise<WalletSnapshot | null> => {
    const address = wallet?.address;
    if (!address) {
      setBalance(null);
      setBalanceError(null);
      setBalanceLoading(false);
      return null;
    }
    const seq = ++balanceSeq.current;
    setBalanceLoading(true);
    setBalanceError(null);
    try {
      const res = await getWallet(address);
      if (seq !== balanceSeq.current) return null;
      setBalance(res.wallet);
      // The server knows the registered username for this address.
      setUsername((current) => (res.username && res.username !== current ? res.username : current));
      return res.wallet;
    } catch (err) {
      if (seq !== balanceSeq.current) return null;
      setBalanceError(errorMessage(err));
      return null;
    } finally {
      if (seq === balanceSeq.current) setBalanceLoading(false);
    }
  }, [wallet?.address]);

  useEffect(() => {
    if (!wallet?.address) {
      setBalance(null);
      setUsername(null);
      setBalanceError(null);
      return;
    }
    void refreshBalance();
  }, [wallet?.address, refreshBalance]);

  // ---- wallet actions
  const createWallet = useCallback((): WalletState => {
    const next = createWalletStore();
    setWallet(next);
    setUsername(null);
    setBalance(null);
    return next;
  }, []);

  const importWallet = useCallback((secret: string): boolean => {
    const next = importWalletStore(secret);
    if (!next) return false;
    setWallet(next);
    setUsername(null);
    setBalance(null);
    return true;
  }, []);

  const disconnectWallet = useCallback(() => {
    clearWallet();
    setWallet(null);
    setUsername(null);
    setBalance(null);
    setBalanceError(null);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      config,
      configError,
      configLoading,
      reloadConfig,
      wallet,
      hasWallet: Boolean(wallet),
      createWallet,
      importWallet,
      disconnectWallet,
      username,
      setUsername,
      balance,
      balanceLoading,
      balanceError,
      refreshBalance,
      toasts,
      toast,
      dismissToast,
    }),
    [
      config,
      configError,
      configLoading,
      reloadConfig,
      wallet,
      createWallet,
      importWallet,
      disconnectWallet,
      username,
      balance,
      balanceLoading,
      balanceError,
      refreshBalance,
      toasts,
      toast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}