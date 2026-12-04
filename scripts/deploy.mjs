import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOST = process.env.DEPLOY_HOST || 'ubuntu@129.225.90.149';
const KEY = process.env.DEPLOY_KEY || path.join(os.homedir(), '.ssh', 'nexora_oracle_ed25519');
const KNOWN_HOSTS = process.env.DEPLOY_KNOWN_HOSTS || path.join(os.homedir(), '.ssh', 'known_hosts_oracle');
const REMOTE = process.env.DEPLOY_DIR || '/srv/fixsolar';

if (!fs.existsSync(path.join('dist', 'index.html'))) {
  console.error('dist/index.html missing — run `npm run build` first');
  process.exit(1);
}

const sshOpts = ['-i', KEY, '-o', `UserKnownHostsFile=${KNOWN_HOSTS}`, '-o', 'BatchMode=yes'];
const withNginx = process.argv.includes('--nginx');
const dryRun = process.argv.includes('--dry-run');
const tarFile = path.join(os.tmpdir(), `nexora-dist-${Date.now()}.tgz`);

if (dryRun) {
  console.log(`deploy: dry-run — would pack dist, upload to ${HOST}:${REMOTE}, swap dist and restart web${withNginx ? ', then update nginx.conf' : ''}`);
  process.exit(0);
}

console.log(`deploy: packing dist -> ${tarFile}`);
execFileSync('tar', ['-czf', tarFile, '--transform', 's#^dist#dist.new#', 'dist'], { stdio: 'inherit' });

try {
  console.log(`deploy: uploading to ${HOST}:${REMOTE}`);
  execFileSync('scp', [...sshOpts, tarFile, `${HOST}:/tmp/nexora-dist.tgz`], { stdio: 'inherit' });

  const swap = [
    `cd ${REMOTE}`,
    'rm -rf dist.new',
    'tar -xzf /tmp/nexora-dist.tgz',
    'rm -rf dist.old',
    'mv dist dist.old',
    'mv dist.new dist',
    'sudo docker compose restart web',
    'sleep 2',
    'rm -rf dist.old /tmp/nexora-dist.tgz'
  ].join(' && ');
  execFileSync('ssh', [...sshOpts, HOST, swap], { stdio: 'inherit' });

  if (withNginx) {
    console.log('deploy: updating nginx.conf');
    execFileSync('scp', [...sshOpts, path.join('oracle', 'nginx.conf'), `${HOST}:/tmp/nginx.conf`], { stdio: 'inherit' });
    execFileSync('ssh', [...sshOpts, HOST,
      `sudo cp /tmp/nginx.conf ${REMOTE}/nginx.conf && cd ${REMOTE} && sudo docker compose restart web && rm /tmp/nginx.conf`
    ], { stdio: 'inherit' });
  }

  console.log('deploy: done');
} finally {
  fs.rmSync(tarFile, { force: true });
}
