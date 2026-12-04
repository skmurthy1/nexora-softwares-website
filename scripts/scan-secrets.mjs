import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function listTracked() {
  try {
    return execSync('git ls-files', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').filter(Boolean);
  } catch {
    const skip = new Set(['.git', 'node_modules', 'dist']);
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      if (skip.has(e.name)) return [];
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : [p.split(path.sep).join('/')];
    });
    return walk('.').filter((p) => fs.statSync(p).isFile());
  }
}

const tracked = listTracked();
const allow = new Set(['oracle/env.example', 'package-lock.json']);

if (!fs.existsSync('package-lock.json')) {
  console.error('scan:secrets: package-lock.json is missing — refusing to certify the repo (fail-closed)');
  process.exit(1);
}
if (tracked.length < 20) {
  console.error(`scan:secrets: only ${tracked.length} files to scan — refusing to certify an incomplete tree (fail-closed)`);
  process.exit(1);
}

const patterns = [
  [/-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'private key block'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/re_[A-Za-z0-9]{20,}/, 'Resend API key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/, 'GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{60,}\b/, 'GitHub fine-grained PAT'],
  [/\bnpm_[A-Za-z0-9]{36}\b/, 'npm token'],
  [/\bsk-[A-Za-z0-9_-]{20,}\b/, 'OpenAI-style key'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, 'Slack token'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'Google API key'],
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
console.log(`scan:secrets: ok — ${tracked.length} files, ${patterns.length} patterns, 0 hits`);
