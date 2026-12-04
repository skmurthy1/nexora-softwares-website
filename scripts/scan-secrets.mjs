import { execSync } from 'node:child_process';
import fs from 'node:fs';

const tracked = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
const allow = new Set(['oracle/.env.example', 'package-lock.json']);

const patterns = [
  [/-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'private key block'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/re_[A-Za-z0-9]{20,}/, 'Resend API key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/, 'GitHub token'],
  [/\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./, 'JWT'],
  [/(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["'](?!(replace|example|your|<|\$\{|changeme|test))[^"'\s]{8,}["']/i, 'inline credential']
];

const hits = [];
for (const file of tracked) {
  if (allow.has(file)) continue;
  if (!fs.existsSync(file)) continue;
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
  if (text.includes('\u0000')) continue;
  const lines = text.split('\n');
  for (const [re, label] of patterns) {
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) hits.push(`${file}:${i + 1}: ${label}`);
    }
  }
}

if (hits.length) {
  console.error(`scan:secrets: ${hits.length} potential secret(s)`);
  for (const h of hits) console.error('  - ' + h);
  process.exit(1);
}
console.log(`scan:secrets: ok — ${tracked.length} tracked files, 0 hits`);
