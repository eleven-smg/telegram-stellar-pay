import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { backendAuthMessage, registryMessage } from '@shared/crypto';
import type { FastifyReply } from 'fastify';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function badRequest(message: string, details?: unknown): HttpError {
  return new HttpError(400, message, 'bad_request', details);
}

export function notFound(message = 'Not found'): HttpError {
  return new HttpError(404, message, 'not_found');
}

export function conflict(message: string, details?: unknown): HttpError {
  return new HttpError(409, message, 'conflict', details);
}

export function sendError(reply: FastifyReply, err: unknown) {
  if (err instanceof HttpError) {
    return reply.status(err.status).send({ error: err.message, code: err.code, details: err.details });
  }
  const message = err instanceof Error ? err.message : 'Unexpected error';
  return reply.status(500).send({ error: message, code: 'internal_error' });
}

export function parseTgHash(input: string): string {
  const clean = String(input ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) throw badRequest('tgHash must be 32 bytes of hex');
  return clean;
}

export function publicKeyToHex(address: string): string {
  return Buffer.from(StrKey.decodeEd25519PublicKey(address)).toString('hex');
}

export function hexToPublicKey(hex: string): string {
  return StrKey.encodeEd25519PublicKey(Buffer.from(hex, 'hex'));
}

function verify(address: string, message: Uint8Array | string, signature: Buffer): boolean {
  try {
    const keypair = Keypair.fromPublicKey(address);
    const data = typeof message === 'string' ? Buffer.from(message, 'utf8') : Buffer.from(message);
    return keypair.verify(data, signature);
  } catch {
    return false;
  }
}

export interface ContractProof {
  address: string;
  username: string;
  tgHashHex: string;
  signatureHex: string;
  action?: 'register' | 'rename';
}

/** Verifies the exact bytes the registry contract checks. */
export function verifyContractProof(proof: ContractProof): { ok: boolean; reason?: string } {
  if (!/^[0-9a-f]{128}$/i.test(proof.signatureHex)) return { ok: false, reason: 'Signature must be 64 bytes of hex' };
  if (!/^[0-9a-f]{64}$/i.test(proof.tgHashHex)) return { ok: false, reason: 'tgHash must be 32 bytes of hex' };
  const message = registryMessage(proof.username, proof.tgHashHex, proof.action ?? 'register');
  const ok = verify(proof.address, message, Buffer.from(proof.signatureHex, 'hex'));
  return ok ? { ok } : { ok: false, reason: 'Signature does not match this wallet and username' };
}

export interface BackendProof {
  address: string;
  username: string;
  timestamp: number;
  signatureBase64: string;
}

/** Fallback auth when the contract is unavailable: signed, timestamped message. */
export function verifyBackendProof(proof: BackendProof, now = Date.now()): { ok: boolean; reason?: string } {
  if (!Number.isFinite(proof.timestamp)) return { ok: false, reason: 'timestamp is required' };
  if (Math.abs(now - proof.timestamp) > 10 * 60 * 1000) {
    return { ok: false, reason: 'Signature expired — try again' };
  }
  const message = backendAuthMessage('register', proof.username, proof.address, proof.timestamp);
  const ok = verify(proof.address, message, Buffer.from(proof.signatureBase64, 'base64'));
  return ok ? { ok } : { ok: false, reason: 'Signature does not match this wallet and username' };
}
