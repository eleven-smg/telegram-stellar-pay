export type Network = 'testnet' | 'mainnet' | 'futurenet';

export type ActivityKind = 'tip' | 'split' | 'request' | 'x402' | 'send' | 'receive' | 'register';
export type ActivityDirection = 'in' | 'out' | 'none';

export interface User {
  id: string;
  /** sha256("orbitpay:tg:v1:" + telegram user id) — the raw Telegram id is never stored. */
  tgHash: string | null;
  username: string;
  address: string;
  createdAt: string;
  source: 'bot' | 'miniapp' | 'seed' | 'api';
}

export interface RegistryEntry {
  username: string;
  address: string;
  tgHash: string | null;
  source: 'contract' | 'demo';
  contractId: string | null;
  txHash: string | null;
  updatedAt: string;
}

export interface Tip {
  id: string;
  fromAddress: string;
  fromUsername: string | null;
  toUsername: string;
  toAddress: string;
  amount: string;
  asset: string;
  memo: string | null;
  txHash: string;
  createdAt: string;
  source: 'bot' | 'miniapp' | 'seed' | 'e2e';
}

export type ShareStatus = 'pending' | 'paid';

export interface SplitParticipant {
  username: string;
  address: string | null;
  amount: string;
  status: ShareStatus;
  txHash: string | null;
  paidAt: string | null;
}

export type SplitStatus = 'open' | 'settled';

export interface Split {
  id: string;
  token: string;
  creatorUsername: string;
  creatorAddress: string | null;
  mode: 'amounts' | 'equal';
  total: string;
  asset: string;
  memo: string | null;
  participants: SplitParticipant[];
  status: SplitStatus;
  createdAt: string;
  settledAt: string | null;
  source: 'bot' | 'miniapp' | 'seed' | 'e2e';
}

export type RequestStatus = 'open' | 'paid' | 'cancelled';

export interface PaymentRequest {
  id: string;
  token: string;
  creatorUsername: string;
  creatorAddress: string;
  amount: string;
  asset: string;
  memo: string | null;
  status: RequestStatus;
  paidByAddress: string | null;
  paidByUsername: string | null;
  txHash: string | null;
  createdAt: string;
  paidAt: string | null;
  source: 'bot' | 'miniapp' | 'seed' | 'e2e';
}

export interface Activity {
  id: string;
  address: string;
  kind: ActivityKind;
  direction: ActivityDirection;
  counterparty: string | null;
  amount: string;
  asset: string;
  memo: string | null;
  txHash: string | null;
  refId: string | null;
  createdAt: string;
}

export interface X402Receipt {
  id: string;
  resource: string;
  payer: string;
  payTo: string;
  amount: string;
  asset: string;
  txHash: string;
  nonce: string;
  createdAt: string;
}

export interface AssetConfig {
  code: string;
  issuer: string;
  /** Contract id of the Stellar Asset Contract wrapping the asset. */
  sac: string | null;
  decimals: number;
  label: string;
  official: boolean;
}

export interface AppConfig {
  network: Network;
  networkPassphrase: string;
  horizonUrl: string;
  rpcUrl: string;
  explorerUrl: string;
  asset: AssetConfig;
  xlmLabel: string;
  registryContractId: string | null;
  registryMode: 'contract' | 'backend';
  botUsername: string | null;
  botMode?: 'polling' | 'demo';
  telegramAuthRequired?: boolean;
  publicBaseUrl: string;
  demoMode: boolean;
  judgeMode: boolean;
  version: string;
  maxSplitParticipants: number;
}

export interface Balance {
  asset: string;
  balance: string;
  available: string;
  limit: string | null;
  isNative: boolean;
}

export interface WalletSnapshot {
  address: string;
  balances: Balance[];
  exists: boolean;
  sequence: string | null;
  funded: boolean;
}

export interface ApiError {
  error: string;
  code?: string;
  details?: unknown;
}

export interface RegisterChallenge {
  message: string;
  username: string;
  address: string;
  tgHash: string | null;
  nonce: string;
  expiresAt: string;
}

export interface BotMessage {
  id: string;
  chatId: string;
  fromUsername: string | null;
  fromName: string;
  text: string;
  /** Rendered as a Telegram-like bubble in the Demo Mode chat panel. */
  kind: 'in' | 'out';
  buttons?: Array<{ text: string; url?: string; callback?: string }>;
  createdAt: string;
}
