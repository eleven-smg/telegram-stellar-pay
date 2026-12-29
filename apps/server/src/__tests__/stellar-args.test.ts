import { describe, expect, it } from 'vitest';
import { scValToNative, xdr } from '@stellar/stellar-sdk';
import { registryRegisterArgs, registryRenameArgs } from '../stellar';

const PUBKEY = 'aa'.repeat(32);
const TG_HASH = 'bb'.repeat(32);
const SIGNATURE = 'cc'.repeat(64);

function bytesHex(scval: xdr.ScVal): string {
  return Buffer.from(scValToNative(scval) as Uint8Array).toString('hex');
}

describe('Soroban registry client argument encoding (P2-T2)', () => {
  it('encodes register(pubkey, tg_hash, username, signature) in contract order and types', () => {
    const args = registryRegisterArgs({ pubkeyHex: PUBKEY, tgHashHex: TG_HASH, username: 'alice', signatureHex: SIGNATURE });
    expect(args).toHaveLength(4);
    expect(args.map((a) => a.switch().name)).toEqual(['scvBytes', 'scvBytes', 'scvString', 'scvBytes']);
    expect(bytesHex(args[0]!)).toBe(PUBKEY);
    expect(bytesHex(args[1]!)).toBe(TG_HASH);
    expect(scValToNative(args[2]!)).toBe('alice');
    expect(bytesHex(args[3]!)).toBe(SIGNATURE);
  });

  it('encodes rename(pubkey, new_username, signature) in contract order and types', () => {
    const args = registryRenameArgs({ pubkeyHex: PUBKEY, newUsername: 'alice2', signatureHex: SIGNATURE });
    expect(args).toHaveLength(3);
    expect(args.map((a) => a.switch().name)).toEqual(['scvBytes', 'scvString', 'scvBytes']);
    expect(bytesHex(args[0]!)).toBe(PUBKEY);
    expect(scValToNative(args[1]!)).toBe('alice2');
    expect(bytesHex(args[2]!)).toBe(SIGNATURE);
  });
});
