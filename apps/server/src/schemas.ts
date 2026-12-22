import { z } from 'zod';
import { formatStroops, parseAmount } from '@shared/money';
import { ADDRESS_RE, MEMO_MAX_BYTES, normalizeUsername, usernameError } from '@shared/validate';
import { badRequest } from './lib';

export const usernameSchema = z
  .string()
  .min(1, 'Username is required')
  .transform(normalizeUsername)
  .superRefine((value, ctx) => {
    const err = usernameError(value);
    if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
  });

export const addressSchema = z
  .string()
  .trim()
  .regex(ADDRESS_RE, 'Invalid Stellar address');

export const txHashSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{64}$/i, 'Invalid transaction hash')
  .transform((v) => v.toLowerCase());

/** Accepts "1.5" / 1.5 and returns canonical decimal string with up to 7 dp. */
export const amountSchema = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    try {
      return formatStroops(parseAmount(value));
    } catch (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: (err as Error).message });
      return z.NEVER;
    }
  });

export const memoSchema = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => {
    const s = (v ?? '').trim();
    if (!s) return null;
    if (Buffer.byteLength(s, 'utf8') <= MEMO_MAX_BYTES) return s;
    return s.slice(0, MEMO_MAX_BYTES);
  });

export const tgIdSchema = z.union([z.string(), z.number()]).optional();

export const registerBody = z
  .object({
    username: usernameSchema,
    address: addressSchema,
    signature: z.string().min(1, 'Signature is required'),
    timestamp: z.number().optional(),
    tgId: tgIdSchema,
    tgHash: z.string().regex(/^[0-9a-f]{64}$/i).optional(),
    source: z.enum(['miniapp', 'bot', 'seed', 'api']).optional(),
  })
  .strict();

export const tipBody = z
  .object({
    fromAddress: addressSchema,
    toUsername: usernameSchema,
    amount: amountSchema,
    txHash: txHashSchema,
    memo: memoSchema,
    source: z.enum(['bot', 'miniapp', 'seed', 'e2e']).optional(),
  })
  .strict();

export const splitBody = z
  .object({
    creatorUsername: usernameSchema,
    creatorAddress: addressSchema.optional(),
    mode: z.enum(['amounts', 'equal']),
    total: amountSchema.optional(),
    amounts: z.array(amountSchema).min(1).max(20).optional(),
    usernames: z.array(usernameSchema).min(1).max(20),
    memo: memoSchema,
    source: z.enum(['bot', 'miniapp', 'seed', 'e2e']).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.mode === 'equal' && !value.total) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['total'], message: 'Equal splits need a total' });
    }
    if (value.mode === 'amounts' && (!value.amounts || value.amounts.length === 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amounts'], message: 'Amounts are required' });
    }
    if (new Set(value.usernames).size !== value.usernames.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['usernames'], message: 'Duplicate participant' });
    }
  });

export const splitPayBody = z
  .object({
    username: usernameSchema,
    fromAddress: addressSchema,
    txHash: txHashSchema,
  })
  .strict();

export const requestBody = z
  .object({
    creatorUsername: usernameSchema,
    creatorAddress: addressSchema,
    amount: amountSchema,
    memo: memoSchema,
    source: z.enum(['bot', 'miniapp', 'seed', 'e2e']).optional(),
  })
  .strict();

export const requestPayBody = z
  .object({
    fromAddress: addressSchema,
    txHash: txHashSchema,
  })
  .strict();

export const faucetBody = z.object({ address: addressSchema }).strict();

export const simulateBody = z
  .object({
    text: z.string().min(1).max(500),
    fromUsername: z.string().trim().min(1).max(32).default('judge'),
    fromName: z.string().trim().max(64).optional(),
    tgId: z.union([z.string(), z.number()]).optional(),
  })
  .strict();

export const seedBody = z
  .object({ reset: z.boolean().optional(), force: z.boolean().optional() })
  .strict()
  .optional();

export function parseBody<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw badRequest(first?.message ?? 'Invalid request', result.error.issues);
  }
  return result.data;
}
