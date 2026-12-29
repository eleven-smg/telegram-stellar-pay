import type {
  Activity,
  AppConfig,
  AssetConfig,
  BotMessage,
  PaymentRequest,
  Split,
  Tip,
  WalletSnapshot,
  X402Receipt,
} from '@shared/types';
import { encodeBase64 } from './bytes';
import { getTelegramInitData } from './telegram';

/**
 * Typed client for the OrbitPay HTTP API. The base URL is '' (same origin):
 * Vite dev proxies /api to the server, and the server serves the built bundle in prod.
 */

export const NETWORK_ERROR_MESSAGE = "Can't reach the OrbitPay server. Make sure it is running, then try again.";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Config as served by GET /api/config (AppConfig + web-only extras). */
export interface X402OfferConfig {
  resource: string;
  price: string;
  priceStroops: string;
  payTo: string;
  asset: string | null;
  description: string;
}

export interface WebConfig extends AppConfig {
  assetMode: 'official' | 'demo';
  x402: X402OfferConfig;
  botCommands: string[];
}

/** Public user shape returned by the registry routes (no internal id). */
export interface PublicUser {
  username: string;
  address: string;
  tgHash: string | null;
  source: string;
  contractId: string | null;
  txHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterResponseBody {
  username: string;
  address: string;
  signature: string;
  timestamp?: number;
  tgId?: string | number;
  tgHash?: string;
  source?: 'miniapp' | 'bot' | 'seed' | 'api';
}

export interface RegisterResponse {
  user: PublicUser;
  txHash: string | null;
  contractId: string | null;
  mode: 'contract' | 'backend';
  renamed?: boolean;
  unchanged?: boolean;
}

export interface ResolveResponse {
  found: boolean;
  user?: PublicUser | null;
  source?: string;
}

export interface WalletResponse {
  wallet: WalletSnapshot;
  username: string | null;
  asset: AssetConfig;
}

export interface FaucetResponse {
  address: string;
  friendbot: boolean;
  friendbotTx: string | null;
  hasTrustline: boolean;
  sent: string;
  txHash: string | null;
  asset: string;
}

export interface ActivityResponse {
  address: string;
  activity: Activity[];
}

export interface TipTargetResponse {
  username: string;
  address: string;
}

/** The `pay` info object returned with splits and requests. */
export interface PayInfo {
  to: string | null;
  asset: { code: string; issuer: string; sac: string | null; label: string };
  memo: string | null;
  networkPassphrase: string;
  horizonUrl: string;
}

export interface SplitResponse {
  split: Split;
  pay: PayInfo;
}

export interface RequestResponse {
  request: PaymentRequest;
  pay: PayInfo;
}

export interface TipResponse {
  tip: Tip;
}

export interface HealthResponse {
  ok: boolean;
  version: string;
  network: string;
  registryMode: string;
  demoMode: boolean;
  botMode: string;
  time: string;
}

// ------------------------------------------------------------------ x402

export interface X402ChallengeAccept {
  scheme: string;
  network: string;
  maxAmountRequired: string;
  resource: string;
  description: string;
  mimeType: string;
  payTo: string;
  maxTimeoutSeconds: number;
  asset: string;
  extra: {
    name: string;
    assetCode: string;
    assetIssuer: string;
    assetSac: string | null;
    assetLabel: string;
    nonce: string;
    memo: string;
    expiresAt: string;
    networkPassphrase: string;
    areFeesSponsored: boolean;
    facilitator: string;
  };
}

export interface X402Challenge {
  x402Version: number;
  error?: string;
  accepts: X402ChallengeAccept[];
}

export interface X402ReceiptInfo {
  id: string;
  payer: string;
  payTo: string;
  amount: string;
  asset: string;
  assetIssuer: string;
  txHash: string;
  nonce: string;
  settledAt: string;
  network: string;
}

export interface X402InsightBody {
  title: string;
  subtitle: string;
  sections: Array<{ heading: string; body: string }>;
  action: string;
  receipt: X402ReceiptInfo;
}

export interface X402ResponseHeaderInfo {
  success: boolean;
  transaction: string;
  network: string;
  payer: string;
  amount: string;
  nonce: string;
}

// ------------------------------------------------------------------ demo + bot

export interface DemoStatus {
  demoMode: boolean;
  judgeMode: boolean;
  configured: boolean;
  seeded: boolean;
  seededAt: string | null;
  accounts: Array<{ username: string; address: string }>;
  counts: { users: number; tips: number; splits: number; requests: number; x402: number; activity: number };
}

export interface SeedSummary {
  seededAt: string;
  alreadySeeded: boolean;
  /** The server includes demo secrets here; the web app must never display them. */
  accounts: Array<{ username: string; address: string; secret?: string }>;
  txs: Record<string, string>;
  splitId: string | null;
  splitToken: string | null;
  tipId: string | null;
  x402ReceiptId: string | null;
  requestToken: string | null;
  feedCount: number;
}

export interface BotFeedResponse {
  mode: string;
  botUsername: string | null;
  feed: BotMessage[];
}

export interface BotSimulateResponse {
  messages: BotMessage[];
  ok: boolean;
  error?: string;
  feed: BotMessage[];
}

// ------------------------------------------------------------------ core fetch

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function toApiError(status: number, data: unknown): ApiError {
  const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  const message =
    typeof obj?.error === 'string' && obj.error
      ? obj.error
      : typeof obj?.message === 'string' && obj.message
        ? obj.message
        : `Request failed (${status})`;
  const code = typeof obj?.code === 'string' ? obj.code : undefined;
  return new ApiError(status, message, code, obj?.details);
}

/** Raw fetch with JSON handling; throws ApiError on network failure. */
export async function apiFetchRaw(path: string, opts: RequestOptions = {}): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers ?? {}) };
  const initData = getTelegramInitData();
  if (initData) headers['X-Telegram-Init-Data'] = initData;
  const init: RequestInit = { method: opts.method ?? 'GET', headers, signal: opts.signal, cache: 'no-store' };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  try {
    return await fetch(path, init);
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new ApiError(0, NETWORK_ERROR_MESSAGE, 'network_error');
  }
}

/** fetch + JSON parse + error mapping. */
export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await apiFetchRaw(path, opts);
  const data = await readJson(res);
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

/**
 * Drop null/undefined keys from a POST body. The server's zod schemas treat
 * optional memo fields as `string | undefined`, so an explicit `null` (which
 * flows.ts produces for "no memo") must be omitted, not sent.
 */
function omitNullish(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined && value !== null) out[key] = value;
  }
  return out;
}

/** Human-readable message for any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong';
}

// ------------------------------------------------------------------ endpoints

export function getConfig(signal?: AbortSignal): Promise<WebConfig> {
  return request<WebConfig>('/api/config', { signal });
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health', { signal });
}

export function registerUsername(body: RegisterResponseBody): Promise<RegisterResponse> {
  return request<RegisterResponse>('/api/registry/register', { method: 'POST', body });
}

export function resolveUsername(username: string, signal?: AbortSignal): Promise<ResolveResponse> {
  return request<ResolveResponse>(`/api/registry/resolve/${encodeURIComponent(username)}`, { signal });
}

export function getWallet(address: string, signal?: AbortSignal): Promise<WalletResponse> {
  return request<WalletResponse>(`/api/wallet/${encodeURIComponent(address)}`, { signal });
}

export function faucet(address: string): Promise<FaucetResponse> {
  return request<FaucetResponse>('/api/faucet', { method: 'POST', body: { address } });
}

export function getActivity(address: string, limit = 50, signal?: AbortSignal): Promise<ActivityResponse> {
  return request<ActivityResponse>(`/api/activity/${encodeURIComponent(address)}?limit=${limit}`, { signal });
}

export function recordTip(body: {
  fromAddress: string;
  toUsername: string;
  amount: string;
  txHash: string;
  memo?: string | null;
  source?: 'bot' | 'miniapp' | 'seed' | 'e2e';
}): Promise<TipResponse> {
  return request<TipResponse>('/api/tips', { method: 'POST', body: omitNullish({ ...body }) });
}

export function resolveTipTarget(username: string, signal?: AbortSignal): Promise<TipTargetResponse> {
  return request<TipTargetResponse>(`/api/tips/target/${encodeURIComponent(username)}`, { signal });
}

export function createSplit(body: {
  creatorUsername: string;
  creatorAddress?: string;
  mode: 'amounts' | 'equal';
  total?: string;
  amounts?: string[];
  usernames: string[];
  memo?: string | null;
  source?: 'bot' | 'miniapp' | 'seed' | 'e2e';
}): Promise<SplitResponse> {
  return request<SplitResponse>('/api/splits', { method: 'POST', body: omitNullish({ ...body }) });
}

export function getSplit(idOrToken: string, signal?: AbortSignal): Promise<SplitResponse> {
  return request<SplitResponse>(`/api/splits/${encodeURIComponent(idOrToken)}`, { signal });
}

export function paySplit(
  idOrToken: string,
  body: { username: string; fromAddress: string; txHash: string },
): Promise<SplitResponse> {
  return request<SplitResponse>(`/api/splits/${encodeURIComponent(idOrToken)}/pay`, { method: 'POST', body });
}

export function createRequest(body: {
  creatorUsername: string;
  creatorAddress: string;
  amount: string;
  memo?: string | null;
  source?: 'bot' | 'miniapp' | 'seed' | 'e2e';
}): Promise<RequestResponse> {
  return request<RequestResponse>('/api/requests', { method: 'POST', body: omitNullish({ ...body }) });
}

export function getRequest(token: string, signal?: AbortSignal): Promise<RequestResponse> {
  return request<RequestResponse>(`/api/requests/${encodeURIComponent(token)}`, { signal });
}

export function payRequest(
  token: string,
  body: { fromAddress: string; txHash: string },
): Promise<RequestResponse> {
  return request<RequestResponse>(`/api/requests/${encodeURIComponent(token)}/pay`, { method: 'POST', body });
}

// ------------------------------------------------------------------ x402

/** GET the paid resource; a 402 response is the expected challenge (not an error). */
export async function fetchX402Challenge(signal?: AbortSignal): Promise<X402Challenge> {
  const res = await apiFetchRaw('/api/x402/insight', { signal });
  const data = await readJson(res);
  if (res.status === 402 && data) return data as X402Challenge;
  throw toApiError(res.status, data);
}

/** Retry the resource with the signed X-PAYMENT envelope. */
export async function submitX402Payment(
  signedXdr: string,
  signal?: AbortSignal,
): Promise<{ insight: X402InsightBody; receipt: X402ResponseHeaderInfo | null }> {
  const envelope = encodeBase64(
    JSON.stringify({
      x402Version: 1,
      scheme: 'exact',
      network: 'stellar-testnet',
      payload: { transaction: signedXdr },
    }),
  );
  const res = await apiFetchRaw('/api/x402/insight', { method: 'POST', headers: { 'X-PAYMENT': envelope }, signal });
  const data = await readJson(res);
  if (!res.ok) throw toApiError(res.status, data);
  let receipt: X402ResponseHeaderInfo | null = null;
  const header = res.headers.get('X-PAYMENT-RESPONSE') ?? res.headers.get('x-payment-response');
  if (header) {
    try {
      receipt = JSON.parse(new TextDecoder().decode(base64ToBytes(header))) as X402ResponseHeaderInfo;
    } catch {
      receipt = null;
    }
  }
  return { insight: data as X402InsightBody, receipt };
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function getX402Offer(signal?: AbortSignal): Promise<unknown> {
  return request<unknown>('/api/x402/offer', { signal });
}

export function getX402Receipts(address?: string): Promise<{ receipts: X402Receipt[]; offer: unknown }> {
  const query = address ? `?address=${encodeURIComponent(address)}` : '';
  return request(`/api/x402/receipts${query}`);
}

// ------------------------------------------------------------------ demo + bot

export function getDemoStatus(signal?: AbortSignal): Promise<DemoStatus> {
  return request<DemoStatus>('/api/demo/status', { signal });
}

export function seedDemo(body: { reset?: boolean; force?: boolean } = {}): Promise<SeedSummary> {
  return request<SeedSummary>('/api/demo/seed', { method: 'POST', body });
}

export function resetDemo(): Promise<{ ok: boolean; resetAt: string }> {
  return request<{ ok: boolean; resetAt: string }>('/api/demo/reset', { method: 'POST', body: {} });
}

export function getBotFeed(signal?: AbortSignal): Promise<BotFeedResponse> {
  return request<BotFeedResponse>('/api/bot/feed', { signal });
}

export function simulateBot(body: {
  text: string;
  fromUsername: string;
  fromName?: string;
  tgId?: string;
}): Promise<BotSimulateResponse> {
  return request<BotSimulateResponse>('/api/bot/simulate', { method: 'POST', body });
}