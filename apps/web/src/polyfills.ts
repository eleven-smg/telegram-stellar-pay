// Browser globals required by @stellar/stellar-base (keypair/signing code).
// This module must be imported before any module that touches stellar-base at runtime.
import { Buffer } from 'buffer';

const g = globalThis as typeof globalThis & { Buffer?: typeof Buffer };
if (!g.Buffer) g.Buffer = Buffer;
