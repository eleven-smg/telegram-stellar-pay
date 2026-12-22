import type { FastifyInstance } from 'fastify';
import { findSplit, findUserByName } from '../db';
import { sendError } from '../lib';
import {
  createRequest,
  createSplit,
  hydrateSplit,
  payRequest,
  paySplitShare,
  recordTipTx,
  requestMemo,
  splitMemo,
} from '../payments';
import { parseBody, requestBody, requestPayBody, splitBody, splitPayBody, tipBody } from '../schemas';
import type { AppContext } from '../context';

export function registerPaymentRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { store, config } = ctx;

  // ---------------------------------------------------------------- tips
  app.post('/api/tips', async (req, reply) => {
    try {
      const body = parseBody(tipBody, req.body);
      const tip = await recordTipTx(ctx, {
        fromAddress: body.fromAddress,
        toUsername: body.toUsername,
        amount: body.amount,
        txHash: body.txHash,
        memo: body.memo,
        source: body.source ?? 'miniapp',
      });
      return reply.status(201).send({ tip });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Querystring: { address?: string; limit?: string } }>('/api/tips', async (req, reply) => {
    try {
      const db = await store.read();
      const address = req.query.address;
      const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
      const tips = db.tips
        .filter((t) => !address || t.fromAddress === address || t.toAddress === address)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, limit);
      return reply.send({ tips });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // -------------------------------------------------------------- splits
  app.post('/api/splits', async (req, reply) => {
    try {
      const body = parseBody(splitBody, req.body);
      const split = await createSplit(ctx, {
        creatorUsername: body.creatorUsername,
        creatorAddress: body.creatorAddress ?? null,
        mode: body.mode,
        total: body.total ?? null,
        amounts: body.amounts ?? null,
        usernames: body.usernames,
        memo: body.memo,
        source: body.source ?? 'miniapp',
      });
      return reply.status(201).send({ split, pay: payInfo(ctx, split) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { id: string } }>('/api/splits/:id', async (req, reply) => {
    try {
      const db = await store.read();
      const split = findSplit(db, req.params.id);
      if (!split) return reply.status(404).send({ error: 'Split not found', code: 'not_found' });
      hydrateSplit(db, split);
      return reply.send({ split, pay: payInfo(ctx, split) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.post<{ Params: { id: string } }>('/api/splits/:id/pay', async (req, reply) => {
    try {
      const body = parseBody(splitPayBody, req.body);
      const split = await paySplitShare(ctx, req.params.id, body);
      return reply.send({ split, pay: payInfo(ctx, split) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Querystring: { address?: string; limit?: string } }>('/api/splits', async (req, reply) => {
    try {
      const db = await store.read();
      const address = req.query.address;
      const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
      const splits = db.splits
        .filter((s) => !address || s.creatorAddress === address || s.participants.some((p) => p.address === address))
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, limit);
      return reply.send({ splits });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // ------------------------------------------------------------ requests
  app.post('/api/requests', async (req, reply) => {
    try {
      const body = parseBody(requestBody, req.body);
      const request = await createRequest(ctx, {
        creatorUsername: body.creatorUsername,
        creatorAddress: body.creatorAddress,
        amount: body.amount,
        memo: body.memo,
        source: body.source ?? 'miniapp',
      });
      return reply.status(201).send({ request, pay: requestPayInfo(ctx, request) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Params: { token: string } }>('/api/requests/:token', async (req, reply) => {
    try {
      const db = await store.read();
      const request = db.requests.find((r) => r.token === req.params.token || r.id === req.params.token);
      if (!request) return reply.status(404).send({ error: 'Payment request not found', code: 'not_found' });
      const creator = findUserByName(db, request.creatorUsername);
      return reply.send({
        request: { ...request, creatorAddress: request.creatorAddress ?? creator?.address ?? null },
        pay: payInfo(ctx, { creatorAddress: request.creatorAddress, token: request.token }),
      });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.post<{ Params: { token: string } }>('/api/requests/:token/pay', async (req, reply) => {
    try {
      const body = parseBody(requestPayBody, req.body);
      const request = await payRequest(ctx, req.params.token, body);
      return reply.send({ request, pay: payInfo(ctx, request) });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get<{ Querystring: { address?: string; limit?: string } }>('/api/requests', async (req, reply) => {
    try {
      const db = await store.read();
      const address = req.query.address;
      const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
      const requests = db.requests
        .filter((r) => !address || r.creatorAddress === address || r.paidByAddress === address)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, limit);
      return reply.send({ requests });
    } catch (err) {
      return sendError(reply, err);
    }
  });

  // Directory of registered usernames is exposed via /api/registry/entries; this helper lets the
  // web app pre-fill a tip screen for a handle.
  app.get<{ Params: { username: string } }>('/api/tips/target/:username', async (req, reply) => {
    try {
      const db = await store.read();
      const user = findUserByName(db, req.params.username);
      if (!user) return reply.status(404).send({ error: `@${req.params.username} has not registered a wallet yet`, code: 'not_found' });
      return reply.send({ username: user.username, address: user.address });
    } catch (err) {
      return sendError(reply, err);
    }
  });

}

export function payInfo(ctx: AppContext, split: { creatorAddress: string | null; token: string }) {
  return {
    to: split.creatorAddress,
    asset: { code: ctx.config.asset.code, issuer: ctx.config.asset.issuer, sac: ctx.config.asset.sac, label: ctx.config.asset.label },
    memo: splitMemo(split),
    networkPassphrase: ctx.config.networkPassphrase,
    horizonUrl: ctx.config.horizonUrl,
  };
}

export function requestPayInfo(ctx: AppContext, request: { token: string; creatorAddress: string }) {
  return {
    to: request.creatorAddress,
    asset: { code: ctx.config.asset.code, issuer: ctx.config.asset.issuer, sac: ctx.config.asset.sac, label: ctx.config.asset.label },
    memo: requestMemo(request),
    networkPassphrase: ctx.config.networkPassphrase,
    horizonUrl: ctx.config.horizonUrl,
  };
}
