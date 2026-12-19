// Runs the Secret Santa draw without showing anyone the result.
//
//   node tools/draw.mjs [base-url]
//
// Writes js/draw.js (public: one encrypted result per person) and
// private/links.txt (never committed: each person's personal link).
// The result itself is never printed or stored in the clear.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes, randomInt, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const baseUrl = (process.argv[2] || 'https://francescoignaziore.github.io/secret-santa-san-giorgio/').replace(/#.*$/, '');
const ITERS = 150000;

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(root, 'js/roster.js'), 'utf8'), sandbox);
const people = sandbox.window.ROSTER.filter(p => p.signed !== false);
if (people.length < 3) throw new Error('Need at least 3 people who signed.');

// Uniform random shuffle; redo until nobody has themselves.
function derange(n) {
  for (;;) {
    const a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (a.every((v, i) => v !== i)) return a;
  }
}

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const newToken = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const keyFor = (token, salt) => pbkdf2Sync(token, salt, ITERS, 32, 'sha256');

const salt = randomBytes(16);
const gives = derange(people.length);
const tokens = people.map(newToken);

const blobs = people.map((p, i) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(tokens[i], salt), iv);
  // Padded so every blob has the same length and name lengths give nothing away.
  const plain = JSON.stringify({ g: p.id, r: people[gives[i]].id }).padEnd(96);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, body, cipher.getAuthTag()]).toString('base64');
});

// Blob order must not give away who is who.
for (let i = blobs.length - 1; i > 0; i--) {
  const j = randomInt(i + 1);
  [blobs[i], blobs[j]] = [blobs[j], blobs[i]];
}

// Self-check, the way the page does it: every token opens exactly one blob,
// nobody has themselves, everybody receives exactly once.
const receivers = new Set();
people.forEach((p, i) => {
  const key = keyFor(tokens[i], salt);
  const opened = blobs.flatMap(b => {
    const raw = Buffer.from(b, 'base64');
    try {
      const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
      d.setAuthTag(raw.subarray(raw.length - 16));
      return [JSON.parse(Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString('utf8'))];
    } catch { return []; }
  });
  if (opened.length !== 1 || opened[0].g !== p.id || opened[0].r === p.id) throw new Error('Self-check failed.');
  receivers.add(opened[0].r);
});
if (receivers.size !== people.length) throw new Error('Self-check failed.');

writeFileSync(join(root, 'js/draw.js'),
  '// Written by tools/draw.mjs. Each blob is one person\'s result, readable only with their personal link.\n' +
  `window.DRAW = ${JSON.stringify({ v: 1, salt: salt.toString('base64'), iters: ITERS, blobs }, null, 2)};\n`);

mkdirSync(join(root, 'private'), { recursive: true });
writeFileSync(join(root, 'private/links.txt'),
  'Personal links. Opening one shows that person\'s result, so do not open the others.\n\n' +
  people.map((p, i) => `${p.name}: ${baseUrl}#${tokens[i]}`).join('\n') + '\n');

console.log(`Draw done for ${people.length} people. Self-check passed. Links are in private/links.txt.`);
