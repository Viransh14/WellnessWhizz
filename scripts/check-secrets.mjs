import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const paths = execFileSync('git', ['ls-files','-z']).toString().split('\0').filter(Boolean);
let found = false;
for (const path of paths) {
  if (/(^|\/)\.env(?:\.|$)/.test(path) && !path.endsWith('.env.example') ||
      /\.(?:pem|p12|pfx|key)$/i.test(path) || /(?:service[-_]?account|credentials)\.json$/i.test(path)) {
    console.error('Potential secret file: ' + path); found = true; continue;
  }
  const buffer = readFileSync(path);
  if (buffer.includes(0) || buffer.length > 2_000_000) continue;
  const text = buffer.toString('utf8');
  if (new RegExp('AI' + 'za[A-Za-z0-9_-]{35}').test(text) ||
      new RegExp('-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE' + ' KEY-----').test(text)) {
    console.error('Potential credential in ' + path); found = true;
  }
}
if (found) process.exitCode = 1;
else console.info('Tracked text credential checks passed.');
