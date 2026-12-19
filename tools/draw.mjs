// Runs the Secret Santa draw without showing anyone the result.
//
//   node tools/draw.mjs [base-url]          new draw: new result, new personal codes
//   node tools/draw.mjs --keep              same draw and same codes; only refreshes the gift hints
//   node tools/draw.mjs --keep --new-codes  same draw, new codes (the old ones stop working)
//
// Reads js/roster.js and, if present, private/hints.json ({ "<id>": "gift hint for that person" }).
// Writes js/draw.js (public: one encrypted result per person, hint included) and, when codes
// change, private/links.txt (never committed: each person's code and personal link).
// Results and hints are never printed or stored in the clear outside private/.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { randomBytes, randomInt, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const keep = args.includes('--keep');
const newCodes = !keep || args.includes('--new-codes');
const baseUrl = (args.find(a => !a.startsWith('--')) || 'https://francescoignaziore.github.io/secret-santa-san-giorgio/').replace(/#.*$/, '');
const ITERS = 150000;
const PAD = 400; // every result is padded to this many bytes, so sizes give nothing away

const load = file => {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(join(root, file), 'utf8'), sandbox);
  return sandbox.window;
};

const people = load('js/roster.js').ROSTER.filter(p => p.signed !== false);
if (people.length < 3) throw new Error('Need at least 3 people who signed.');
const ids = new Set(people.map(p => p.id));

const hintsFile = join(root, 'private/hints.json');
const hints = existsSync(hintsFile) ? JSON.parse(readFileSync(hintsFile, 'utf8')) : {};
for (const id of Object.keys(hints)) if (!ids.has(id)) throw new Error(`Hint for someone not in the roster: ${id}`);

const keyFor = (token, salt, iters = ITERS) => pbkdf2Sync(token, salt, iters, 32, 'sha256');

function seal(result, key) {
  const json = Buffer.from(JSON.stringify(result), 'utf8');
  if (json.length > PAD) throw new Error('A hint is too long.');
  const plain = Buffer.alloc(PAD, ' ');
  json.copy(plain);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]).toString('base64');
}

function open(blob, key) {
  const raw = Buffer.from(blob, 'base64');
  try {
    const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(raw.length - 16));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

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

// A code is 8 characters people can type: capitals and digits, none that look alike (no I, L, O, 0, 1).
// The page ignores case, spaces and dashes, so it is shown as XXXX-XXXX.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newToken = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const pretty = code => code.slice(0, 4) + '-' + code.slice(4);

let salt, tokens, receivers;

if (keep) {
  // Same people, same result: read each result back with its own current code.
  const old = load('js/draw.js').DRAW;
  if (!old) throw new Error('No draw to keep yet.');
  const byName = new Map(readFileSync(join(root, 'private/links.txt'), 'utf8').split('\n')
    .map(line => line.match(/^(.+?): .*#([A-Za-z0-9]+)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));
  const oldSalt = Buffer.from(old.salt, 'base64');
  const oldTokens = people.map(p => {
    if (!byName.has(p.name)) throw new Error('private/links.txt does not match the roster. Run a new draw instead.');
    return byName.get(p.name);
  });
  receivers = people.map((p, i) => {
    const key = keyFor(oldTokens[i], oldSalt, old.iters);
    const mine = old.blobs.map(b => open(b, key)).filter(r => r && r.g === p.id);
    if (mine.length !== 1) throw new Error('private/links.txt does not match js/draw.js. Run a new draw instead.');
    return mine[0].r;
  });
  salt = newCodes ? randomBytes(16) : oldSalt;
  tokens = newCodes ? people.map(newToken) : oldTokens;
} else {
  salt = randomBytes(16);
  tokens = people.map(newToken);
  receivers = derange(people.length).map(i => people[i].id);
}

const blobs = people.map((p, i) => {
  const result = { g: p.id, r: receivers[i] };
  if (hints[receivers[i]]) result.h = hints[receivers[i]];
  return seal(result, keyFor(tokens[i], salt));
});

// Blob order must not give away who is who.
for (let i = blobs.length - 1; i > 0; i--) {
  const j = randomInt(i + 1);
  [blobs[i], blobs[j]] = [blobs[j], blobs[i]];
}

// Self-check, the way the page does it: every link opens exactly one result,
// nobody has themselves, everybody receives exactly once, hints match.
const seen = new Set();
let withHint = 0;
people.forEach((p, i) => {
  const key = keyFor(tokens[i], salt);
  const opened = blobs.map(b => open(b, key)).filter(Boolean);
  const r = opened[0];
  if (opened.length !== 1 || r.g !== p.id || r.r === p.id || !ids.has(r.r) || (r.h || '') !== (hints[r.r] || '')) throw new Error('Self-check failed.');
  seen.add(r.r);
  if (r.h) withHint++;
});
if (seen.size !== people.length) throw new Error('Self-check failed.');

writeFileSync(join(root, 'js/draw.js'),
  '// Written by tools/draw.mjs. Each blob is one person\'s result, readable only with their personal link.\n' +
  `window.DRAW = ${JSON.stringify({ v: 2, salt: salt.toString('base64'), iters: ITERS, blobs }, null, 2)};\n`);

if (newCodes) {
  mkdirSync(join(root, 'private'), { recursive: true });
  writeFileSync(join(root, 'private/links.txt'),
    'Personal codes and links. Typing a code or opening a link shows that person\'s result, so only use your own.\n\n' +
    people.map((p, i) => `${p.name}: ${pretty(tokens[i])}   ${baseUrl}#${tokens[i]}`).join('\n') + '\n');
}

const what = !keep ? 'New draw done, codes are in private/links.txt' : newCodes ? 'Draw kept, new codes are in private/links.txt' : 'Draw kept, codes unchanged';
console.log(`${what}: ${people.length} people, ${withHint} results carry a hint. Self-check passed.`);
