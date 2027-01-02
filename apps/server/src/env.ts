import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { AssetConfig, Network } from '@shared/types';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

dotenv.config({ path: path.join(ROOT_DIR, '.env'), quiet: true });
dotenv.config({ path: path.join(ROOT_DIR, 'apps/server/.env'), quiet: true });

export interface DeploymentFile {
  network: Network;
  createdAt?: string;
  asset: {
    code: string;
    issuer: string;
    sac: string | null;
    official: boolean;
    label: string;
  };
  distributor?: string;
  registry?: {
    contractId: string | null;
    wasmHash: string | null;
    deployTx: string | null;
    mode: 'contract' | 'backend';
  };
  accounts?: Record<string, { public: string }>;
  txs?: Record<string, string>;
}

export interface X402Config {
  payTo: string;
  price: string;
  priceStroops: string;
  resourcePath: string;
  ttlSeconds: number;
  description: string;
}

export interface ServerConfig {
  version: string;
  network: Network;
  networkPassphrase: string;
  horizonUrl: string;
  rpcUrl: string;
  explorerUrl: string;
  port: number;
  host: string;
  dataDir: string;
  publicBaseUrl: string;
  asset: AssetConfig;
  registryContractId: string | null;
  registryMode: 'contract' | 'backend';
  serverSecret: string | null;
  distributorSecret: string | null;
  botToken: string | null;
  botUsername: string | null;
  demoMode: boolean;
  judgeMode: boolean;
  strictTxVerify: boolean;
  x402: X402Config;
  rateLimitMax: number;
  demoAccounts: Record<'alice' | 'bob' | 'carol', string | null>;
}

const NETWORKS: Record<Network, { passphrase: string; horizon: string; rpc: string; explorer: string }> = {
  testnet: {
    passphrase: 'Test SDF Network ; September 2015',
    horizon: 'https://horizon-testnet.stellar.org',
    rpc: 'https://soroban-testnet.stellar.org',
    explorer: 'https://stellar.expert/explorer/testnet',
  },
  mainnet: {
    passphrase: 'Public Global Stellar Network ; September 2015',
    horizon: 'https://horizon.stellar.org',
    rpc: 'https://soroban.stellar.org',
    explorer: 'https://stellar.expert/explorer/public',
  },
  futurenet: {
    passphrase: 'Test SDF Future Network ; October 2022',
    horizon: 'https://horizon-futurenet.stellar.org',
    rpc: 'https://rpc-futurenet.stellar.org',
    explorer: 'https://stellar.expert/explorer/futurenet',
  },
};

export function readDeployment(root = ROOT_DIR): DeploymentFile | null {
  const file = path.join(root, 'deployment.json');
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as DeploymentFile;
    if (!parsed.network) return null;
    return parsed;
  } catch {
    return null;
  }
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const deployment = readDeployment();
  const network = (process.env.NETWORK as Network) || deployment?.network || 'testnet';
  const net = NETWORKS[network] ?? NETWORKS.testnet;

  const official = process.env.ASSET_MODE === 'official';
  const asset: AssetConfig = {
    code: process.env.ASSET_CODE || deployment?.asset.code || 'TUSD',
    issuer: process.env.ASSET_ISSUER || deployment?.asset.issuer || '',
    sac: process.env.ASSET_SAC || deployment?.asset.sac || null,
    decimals: 7,
    label: official ? 'USDC (testnet)' : 'Test USDC (TUSD)',
    official,
  };

  const registryMode = (process.env.REGISTRY_MODE as 'contract' | 'backend') || deployment?.registry?.mode || 'backend';

  const config: ServerConfig = {
    version: process.env.APP_VERSION || '1.0.0',
    network,
    networkPassphrase: process.env.NETWORK_PASSPHRASE || net.passphrase,
    horizonUrl: process.env.HORIZON_URL || net.horizon,
    rpcUrl: process.env.RPC_URL || net.rpc,
    explorerUrl: process.env.EXPLORER_URL || net.explorer,
    port: Number(process.env.PORT || 8787),
    host: process.env.HOST || '127.0.0.1',
    dataDir: process.env.DATA_DIR || path.join(ROOT_DIR, 'apps/server/data'),
    publicBaseUrl: (process.env.PUBLIC_BASE_URL || 'http://localhost:5173').replace(/\/$/, ''),
    asset,
    registryContractId: process.env.REGISTRY_CONTRACT_ID || deployment?.registry?.contractId || null,
    registryMode,
    serverSecret: process.env.SERVER_SECRET || null,
    distributorSecret: process.env.DISTRIBUTOR_SECRET || null,
    botToken: process.env.TELEGRAM_BOT_TOKEN || null,
    botUsername: process.env.TELEGRAM_BOT_USERNAME || null,
    demoMode: bool(process.env.DEMO_MODE, true),
    judgeMode: bool(process.env.JUDGE_MODE, true),
    strictTxVerify: bool(process.env.STRICT_TX_VERIFY, true),
    rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 240),
    x402: {
      payTo: process.env.X402_PAY_TO || deployment?.accounts?.alice?.public || '',
      price: process.env.X402_PRICE || '0.05',
      priceStroops: process.env.X402_PRICE_STROOPS || '500000',
      resourcePath: '/api/x402/insight',
      ttlSeconds: Number(process.env.X402_TTL_SECONDS || 180),
      description: 'OrbitPay Premium Insight — Telegram stablecoin payments briefing',
    },
    demoAccounts: {
      alice: process.env.ALICE_SECRET || null,
      bob: process.env.BOB_SECRET || null,
      carol: process.env.CAROL_SECRET || null,
    },
    ...overrides,
  };

  if (config.registryMode === 'contract' && !config.registryContractId) {
    config.registryMode = 'backend';
  }
  return config;
}

export function publicConfig(config: ServerConfig) {
  return {
    network: config.network,
    networkPassphrase: config.networkPassphrase,
    horizonUrl: config.horizonUrl,
    rpcUrl: config.rpcUrl,
    explorerUrl: config.explorerUrl,
    asset: config.asset,
    xlmLabel: 'XLM',
    registryContractId: config.registryContractId,
    registryMode: config.registryMode,
    botUsername: config.botUsername,
    botMode: config.botToken ? 'polling' : 'demo',
    telegramAuthRequired: Boolean(config.botToken),
    publicBaseUrl: config.publicBaseUrl,
    demoMode: config.demoMode,
    judgeMode: config.judgeMode,
    version: config.version,
    maxSplitParticipants: 20,
  };
}
