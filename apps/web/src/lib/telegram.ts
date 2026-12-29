/**
 * Telegram Mini App adapter. Everything here is optional: when the app runs in a
 * normal browser (or the Telegram script fails to load) every function degrades to a
 * safe no-op or a sensible default, so the Mini App stays fully usable.
 */

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  text_color?: string;
  subtitle_text_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  destructive_text_color?: string;
}

export interface TelegramWebApp {
  initDataUnsafe?: {
    user?: TelegramUser;
    start_param?: string;
    chat_instance?: string;
    auth_date?: string;
  };
  initData?: string;
  themeParams?: TelegramThemeParams;
  colorScheme?: 'light' | 'dark';
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  version?: string;
  platform?: string;
  ready: () => void;
  expand: () => void;
  close?: () => void;
  setBackgroundColor?: (color: string) => void;
  setHeaderColor?: (color: string) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
  MainButton?: {
    setText: (text: string) => void;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

/** The Telegram WebApp object, or null when running outside Telegram. */
export function getTelegram(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

/** True when we are genuinely inside a Telegram client (not just the script loaded). */
export function isTelegram(): boolean {
  const tg = getTelegram();
  if (!tg) return false;
  return Boolean(tg.initDataUnsafe?.user?.id) || Boolean(tg.initData);
}

/** The Telegram user, or null outside Telegram. */
export function getTelegramUser(): TelegramUser | null {
  return getTelegram()?.initDataUnsafe?.user ?? null;
}

/** Raw signed Mini App initData string, or null outside Telegram. */
export function getTelegramInitData(): string | null {
  const initData = getTelegram()?.initData;
  return initData && initData.trim() ? initData : null;
}

/** The Telegram start_param deep-link payload, or null. */
export function getStartParam(): string | null {
  const param = getTelegram()?.initDataUnsafe?.start_param;
  return param && param.trim() ? param.trim() : null;
}

const CSS_VAR_MAP: Array<[keyof TelegramThemeParams, string]> = [
  ['bg_color', '--tg-bg'],
  ['secondary_bg_color', '--tg-secondary-bg'],
  ['hint_color', '--tg-hint'],
  ['link_color', '--tg-link'],
  ['button_color', '--tg-button'],
  ['button_text_color', '--tg-button-text'],
  ['text_color', '--tg-text'],
  ['subtitle_text_color', '--tg-subtitle'],
  ['section_bg_color', '--tg-section-bg'],
  ['destructive_text_color', '--tg-destructive'],
];

function applyThemeParams(params: TelegramThemeParams | undefined): void {
  if (!params || typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [key, cssVar] of CSS_VAR_MAP) {
    const value = params[key];
    if (value) root.style.setProperty(cssVar, value);
  }
}

let themeListenerBound = false;
let themeListener: (() => void) | null = null;

/**
 * Initialise the Telegram integration: mark the app ready, expand to full height,
 * map theme colours onto CSS variables and keep them in sync on theme changes.
 * Safe to call when not running inside Telegram.
 */
export function initTelegram(): void {
  const tg = getTelegram();
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
  } catch {
    // Older clients may not implement these; ignore.
  }
  applyThemeParams(tg.themeParams);
  if (tg.colorScheme) {
    document.documentElement.dataset.colorScheme = tg.colorScheme;
  }
  if (!themeListenerBound && tg.onEvent) {
    themeListener = () => {
      applyThemeParams(getTelegram()?.themeParams);
      const scheme = getTelegram()?.colorScheme;
      if (scheme) document.documentElement.dataset.colorScheme = scheme;
    };
    tg.onEvent('themeChanged', themeListener);
    themeListenerBound = true;
  }
}

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
export type HapticType = 'error' | 'success' | 'warning';

/** Fire a haptic feedback pulse. No-op outside Telegram. */
export function haptic(options: { style?: HapticStyle; type?: HapticType; select?: boolean } = {}): void {
  const hapticApi = getTelegram()?.HapticFeedback;
  if (!hapticApi) return;
  try {
    if (options.type && hapticApi.notificationOccurred) hapticApi.notificationOccurred(options.type);
    else if (options.style && hapticApi.impactOccurred) hapticApi.impactOccurred(options.style);
    else if (options.select && hapticApi.selectionChanged) hapticApi.selectionChanged();
  } catch {
    // Haptics are best-effort.
  }
}