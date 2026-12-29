#!/usr/bin/env node
/**
 * Secret sweep: fail if any tracked file contains a value from the local .env secrets or a
 * Stellar secret seed (56-char base32 starting with S). Run via `pnpm secret-sweep`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const envFile = path.join(root, '.env');
const secrets = new Map();

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    const key = m[1];
    const value = m[2].replace(/^['"]|['"]$/g, '');
    if (/(SECRET|TOKEN)$/.test(key) && value.length >= 16) secrets.set(key, value);
  }
}

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)
  .filter((f) => !f.startsWith('.env'));

const seedRe = /\bS[A-Z2-7]{55}\b/g;
const keyRe = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;
const findings = [];

for (const file of files) {
  const full = path.join(root, file);
  let text;
  try {
    const buf = fs.readFileSync(full);
    if (buf.includes(0)) continue; // binary
    text = buf.toString('utf8');
  } catch {
    continue;
  }
  for (const [key, value] of secrets) {
    if (text.includes(value)) findings.push(`${file}: contains ${key} value from .env`);
  }
  for (const m of text.matchAll(seedRe)) {
    findings.push(`${file}: Stellar secret seed pattern ${m[0].slice(0, 6)}…`);
  }
  if (keyRe.test(text)) findings.push(`${file}: private key block`);
}

if (findings.length) {
  console.error('SECRET SWEEP FAILED:');
  for (const f of findings) console.error(' - ' + f);
  process.exit(1);
}
console.log(`SECRET SWEEP CLEAN: scanned ${files.length} tracked files, ${secrets.size} .env secret values, 0 leaks`);
