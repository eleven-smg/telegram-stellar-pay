import type { FastifyInstance } from 'fastify';
import { sha256Hex, tgIdToHash } from '@shared/crypto';
import { activityFor, findUserByAddress, findUserByName, upsertUser, addActivity } from '../db';
import { publicConfig } from '../env';
import { HttpError, badRequest, conflict, notFound, parseTgHash, publicKeyToHex, sendError, verifyBackendProof, verifyContractProof } from '../lib';
import { faucetBody, parseBody, registerBody } from '../schemas';
import { verifyTelegramInitData } from '../telegram-auth';
import type { AppContext } from '../context';

export function registerCoreRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { config, store, chain } = ctx;

  app.get('/api/health', async () => {
    const chainHealth = await chain.health();
    return {
      ok: chainHealth.horizon,
      version: config.version,
      network: config.network,
      registryMode: config.registryMode,
      demoMode: config.demoMode,
      botMode: config.botToken ? 'polling' : 'demo',
      chain: chainHealth,
      time: new Date(ctx.clock()).toISOString(),
    };
  });

  app.get('/api/config', async () => ({
    ...publicConfig(config),
    assetMode: config.asset.official ? 'official' : 'demo',
    x402: {
      resource: config.x402.resourcePath,
      price: config.x402.price,
      priceStroops: config.x402.priceStroops,
      payTo: config.x402.payTo,
      asset: config.asset.sac,
      description: config.x402.description,
    },
    botCommands: ['start', 'wallet', 'balance', 'register', 'tip', 'split', 'pay', 'help'],
  }));

  /**
   * Register (or rename) a @handle. The wallet signs; the server verifies and, in contract mode,
   * sponsors the Soroban transaction so the user needs no XLM.
   */
  app.post('/api/registry/register', async (req, reply) => {
    try {
      const body = parseBody(registerBody, req.body);
      const now = Date.now();
      const snapshot = await store.read();

      // When a live Telegram bot token is configured, registration requires a
      // server-verified Mini App initData payload and derives tgHash from its user id.
      let verifiedTgId: string | number | undefined;
      if (config.botToken) {
        const rawInitData = req.headers['x-telegram-init-data'];
        const initData = Array.isArray(rawInitData) ? rawInitData[0] ?? '' : rawInitData ?? '';
        const verified = verifyTelegramInitData(initData, config.botToken, {
          now: Math.floor(ctx.clock() / 1000),
        });
        if (!verified.ok) {
          throw new HttpError(401, verified.reason ?? 'Telegram authentication failed', 'telegram_auth_failed');
        }
        if (!verified.user) {
          throw new HttpError(401, 'Telegram user is missing from initData', 'telegram_auth_failed');
        }
        verifiedTgId = verified.user.id;
      }

      const byName = findUserByName(snapshot, body.username);
      if (byName && byName.address !== body.address) {
        throw conflict(`@${body.username} is already taken`, { username: body.username });
      }
      const byAddress = findUserByAddress(snapshot, body.address);
      if (byAddress && byAddress.username === body.username) {
        return reply.send({ user: publicUser(byAddress), txHash: byAddress.txHash, contractId: byAddress.contractId, mode: config.registryMode, unchanged: true });
      }
      const isRename = Boolean(byAddress);

      // The Telegram handle for this wallet: verified initData user > supplied hash > hashed tg id > deterministic web hash.
      let tgHash = byAddress?.tgHash ?? body.tgHash ?? null;
      if (tgHash) tgHash = parseTgHash(tgHash);
      if (!tgHash && body.tgId !== undefined && body.tgId !== '') tgHash = await tgIdToHash(body.tgId);
      if (config.botToken && verifiedTgId !== undefined) tgHash = await tgIdToHash(verifiedTgId);
      if (!tgHash) tgHash = await sha256Hex(`orbitpay:web:v1:${body.address}`);
      tgHash = parseTgHash(tgHash);

      const tgOwner = snapshot.users.find((u) => u.tgHash === tgHash && u.address !== body.address);
      if (tgOwner) {
        throw conflict('This Telegram account is already linked to another wallet. Import that wallet to manage it.', {
          code: 'tg_already_registered',
        });
      }

      let txHash: string | null = null;
      let contractId: string | null = null;

      if (config.registryMode === 'contract') {
        const proof = verifyContractProof({
          address: body.address,
          username: body.username,
          tgHashHex: tgHash,
          signatureHex: body.signature,
          action: isRename ? 'rename' : 'register',
        });
        if (!proof.ok) throw new HttpError(401, proof.reason ?? 'Invalid signature', 'bad_signature');

        try {
          const pubkeyHex = publicKeyToHex(body.address);
          const res = isRename
            ? await chain.registryRename({ pubkeyHex, newUsername: body.username, signatureHex: body.signature })
            : await chain.registryRegister({ pubkeyHex, tgHashHex: tgHash, username: body.username, signatureHex: body.signature });
          txHash = res.txHash;
          contractId = res.contractId;
        } catch (err) {
          const message = (err as Error).message;
          if (/UsernameTaken/.test(message)) throw conflict(`@${body.username} is already taken on-chain`);
          if (/TgAlreadyRegistered/.test(message)) throw conflict('This Telegram account is linked to another wallet on-chain');
          if (/InvalidUsername/.test(message)) throw badRequest('The contract rejected that username');
          throw new HttpError(502, `Registry contract call failed: ${message}`, 'registry_failed');
        }
      } else {
        const proof = verifyBackendProof({
          address: body.address,
          username: body.username,
          timestamp: body.timestamp ?? Number.NaN,
          signatureBase64: body.signature,
        });
        if (!proof.ok) throw new HttpError(401, proof.reason ?? 'Invalid signature', 'bad_signature');
      }

      const user = await store.mutate((db) => {
        const nameClash = findUserByName(db, body.username);
        if (nameClash && nameClash.address !== body.address) throw conflict(`@${body.username} is already taken`);
        const tgClash = db.users.find((u) => u.tgHash === tgHash && u.address !== body.address);
        if (tgClash) throw conflict('This Telegram account is already linked to another wallet');
        const record = upsertUser(db, {
          username: body.username,
          address: body.address,
          tgHash,
          source: config.registryMode === 'contract' ? 'contract' : 'demo',
          contractId,
          txHash,
        });
        addActivity(db, {
          address: body.address,
          kind: 'register',
          direction: 'none',
          amount: '0',
          asset: config.asset.code,
          counterparty: body.username,
          txHash,
          refId: isRename ? 'rename' : 'register',
        });
        return record;
      });

      const responseUser = publicUser(user);
      return reply.status(201).send({ user: responseUser, txHash, contractId, mode: config.registryMode, renamed: isRename });
    } catch (err) {
      if (err instanceof HttpError) return sendError(reply, err);
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { username: string } }>('/api/registry/resolve/:username', async (req, reply) => {
    try {
      const name = String(req.params.username ?? '').replace(/^@/, '').toLowerCase();
      const db = await store.read();
      const user = findUserByName(db, name);
      if (user) {
        // Backfill on-chain lookups for names the mirror doesn't know yet (e.g. registered via CLI).
        return reply.send({ found: true, user: publicUser(user), source: user.source });
      }
      if (config.registryMode === 'contract') {
        const address = await chain.registryResolve(name);
        if (address) {
          const fresh = await store.mutate(async (d) => {
            const tgHash = await sha256Hex(`orbitpay:chain:v1:${name}:${address}`);
            return upsertUser(d, {
              username: name,
              address,
              tgHash,
              source: 'contract',
              contractId: config.registryContractId,
              txHash: null,
            });
          });
          return reply.send({ found: true, user: publicUser(fresh), source: 'contract' });
        }
      }
      return reply.send({ found: false, user: null });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get('/api/registry/entries', async (_req, reply) => {
    try {
      const db = await store.read();
      const entries = [...db.users]
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
        .slice(0, 50)
        .map((u) => ({ username: u.username, address: u.address, updatedAt: u.updatedAt, source: u.source }));
      return reply.send({ entries, count: db.users.length });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { address: string } }>('/api/users/:address', async (req, reply) => {
    try {
      const db = await store.read();
      const user = findUserByAddress(db, req.params.address);
      if (!user) return reply.status(404).send({ error: 'No profile for this wallet yet', code: 'not_found' });
      return reply.send({ user: publicUser(user) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { address: string } }>('/api/wallet/:address', async (req, reply) => {
    try {
      const address = String(req.params.address ?? '');
      if (!/^G[A-Z2-7]{55}$/.test(address)) throw badRequest('Invalid Stellar address');
      const [snapshot, db] = await Promise.all([chain.getWallet(address), store.read()]);
      const user = findUserByAddress(db, address);
      return reply.send({
        wallet: snapshot,
        username: user?.username ?? null,
        asset: config.asset,
      });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  /** Demo faucet: funds a new account via friendbot and sends 100 demo USDC (needs a trustline). */
  app.post('/api/faucet', async (req, reply) => {
    try {
      const { address } = parseBody(faucetBody, req.body);
      const funded = await chain.fundAccount(address);
      const hasTrust = await chain.hasTrustline(address);
      let txHash: string | null = null;
      let sent = '0';
      if (hasTrust) {
        txHash = await chain.sendAsset(address, '100', 'OrbitPay faucet');
        sent = '100';
      }
      return reply.send({
        address,
        friendbot: funded.funded,
        friendbotTx: funded.hash ?? null,
        hasTrustline: hasTrust,
        sent,
        txHash,
        asset: config.asset.label,
      });
    } catch (err) {
      if (err instanceof HttpError) return sendError(reply, err);
      return reply.status(502).send({ error: `Faucet failed: ${(err as Error).message}`, code: 'faucet_failed' });
    }
  });

  app.get<{ Params: { address: string }; Querystring: { limit?: string } }>('/api/activity/:address', async (req, reply) => {
    try {
      const db = await store.read();
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50) || 50));
      const activity = activityFor(db, req.params.address, limit);
      return reply.send({ address: req.params.address, activity });
    } catch (err) {
      return sendError(reply, err);
    }
  });
}

export function publicUser(u: {
  username: string;
  address: string;
  tgHash: string | null;
  source: string;
  contractId: string | null;
  txHash: string | null;
  createdAt: string;
  updatedAt: string;
}) {
  return {
    username: u.username,
    address: u.address,
    tgHash: u.tgHash,
    source: u.source,
    contractId: u.contractId,
    txHash: u.txHash,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

export function assertFound<T>(value: T | undefined | null, message = 'Not found'): T {
  if (value === undefined || value === null) throw notFound(message);
  return value;
}
