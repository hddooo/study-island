// Only a public verification key is deployed. No PIN, PIN verifier or private key.
const { createPublicKey, randomBytes, verify } = require('node:crypto');
const { readFileSync, openSync, closeSync, readSync } = require('node:fs');
const { join } = require('node:path');
const verifier = createPublicKey(`-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEwamOiA+pdFusDnRqWM6Ci8vJyCA6
yRMegmMpFkPSVz4xBXy5M3gSkGUb8yYzGXrvjO9PsM0IGmmCx7QrPTUr1g==
-----END PUBLIC KEY-----`);
const clients = new Map(), used = new Map();
const windowMs = 300000;

let bundle;
function papers() {
  if (bundle) return bundle;
  const data = JSON.parse(readFileSync(join(process.cwd(), 'data/career_exams.json'), 'utf8'));
  for (const s of data) for (const q of s.questions) {
    if (!q.figure) continue;
    const src = q.figure.src;
    if (!/^\.\/assets\/v2\/exams\/[\w-]+\.png$/.test(src)) throw Error('Invalid figure reference');
    q.figure.src = 'data:image/png;base64,' + readFileSync(join(process.cwd(), src)).toString('base64');
  }
  bundle = JSON.stringify(data);
  return bundle;
}

// Each numbered packet is opaque, authenticated ciphertext. Paths and offsets
// come exclusively from the fixed server-side directory, never from the caller.
const packetLimit = 3600000;
function sealedPackets(slots) {
  const buffers = [];
  let total = 0;
  for (const id of slots) {
    const part = Math.ceil(id / 100);
    const file = join(process.cwd(), 'sealed', part + '.pack');
    let packet;
    if (!id) {
      packet = readFileSync(file);
    } else {
      const fd = openSync(file, 'r');
      try {
        const index = Buffer.alloc(8);
        if (readSync(fd, index, 0, 8, (id - 1) % 100 * 4) !== 8) throw Error('index');
        const offset = index.readUInt32LE(), size = index.readUInt32LE(4) - offset;
        if (offset < 404 || size < 28 || size > 500000) throw Error('size');
        if (total + size + 4 > packetLimit) return null;
        packet = Buffer.alloc(size);
        if (readSync(fd, packet, 0, size, offset) !== size) throw Error('packet');
      } finally { closeSync(fd); }
    }
    total += packet.length + 4;
    if (total > packetLimit) return null;
    const length = Buffer.alloc(4);
    length.writeUInt32LE(packet.length);
    buffers.push(length,packet);
  }
  return Buffer.concat(buffers,total);
}

function throttle(ip, now) {
  // Bounded per-instance guard, supplementary to possession of the signing key.
  let bucket = clients.get(ip);
  if (!bucket || now >= bucket.expires) {
    if (clients.size >= 2048) clients.delete(clients.keys().next().value);
    bucket = { expires: now + windowMs, failures: 0, requests: 0, accepted: 0 };
    clients.set(ip, bucket);
  }
  return bucket;
}

module.exports = function exam(req, res) {
  const now = Date.now();
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, noarchive, nosnippet');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  const stop = n => { res.statusCode = n; res.end('{}'); };
  const host = req.headers.host;
  if (!host || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return stop(403);
  const local = process.env.VERCEL !== '1' && /^localhost(:\d+)?$/.test(host) &&
    ['127.0.0.1', '::1'].includes(req.socket.remoteAddress) && !req.socket.encrypted;
  // Loopback-only HTTP preview. All deployed requests require HTTPS cookies.
  const cookie = local ? 'si-local-challenge' : '__Host-si-challenge';
  const attrs = '; Path=/;' + (local ? '' : ' Secure;') + ' HttpOnly; SameSite=Strict; Max-Age=';
  const origin = req.headers.origin;
  if (origin && origin !== 'https://' + host &&
    !(local && origin === 'http://' + host)) return stop(403);
  // x-vercel-forwarded-for is set by the platform. Ignore user-supplied proxy headers locally.
  const ip = (process.env.VERCEL === '1' && req.headers['x-vercel-forwarded-for']) || req.socket.remoteAddress;
  const limit = throttle(ip, now);
  if (limit.failures >= 5 || ++limit.requests > 40 || limit.accepted >= 180) {
    res.setHeader('Retry-After', String(Math.ceil((limit.expires - now) / 1000)));
    return stop(429);
  }
  if (req.method === 'GET' && new URL(req.url, 'https://localhost').searchParams.get('challenge') === '1') {
    const challenge = now + '.' + randomBytes(32).toString('hex');
    res.setHeader('Set-Cookie', cookie + '=' + challenge + attrs + '90');
    return res.end(JSON.stringify({ challenge }));
  }
  if (req.method !== 'POST') return stop(401);
  const nonce = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length + 1) || '';
  res.setHeader('Set-Cookie', cookie + '=' + attrs + '0');
  const reject = () => { limit.failures++; stop(401); };
  const age = now - Number(nonce.split('.')[0]);
  if (!/^\d{13}\.[a-f0-9]{64}$/.test(nonce) || age < 0 || age > 90000 || used.has(nonce)) return reject();
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '') || Number(req.headers['content-length']) > 512) return reject();
  const signature = req.body?.signature;
  if (typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return reject();
  const slots = req.body.slots;
  // Additional annual papers use one signed, sealed slot per sitting.
  // Never allow batch reads combining annual papers and book packets.
  const annual = Array.isArray(slots) && slots.length === 1 &&
    Number.isInteger(slots[0]) && slots[0] >= 1501 && slots[0] <= 1512;
  if (!annual && slots !== undefined && (!Array.isArray(slots) || !slots.length || slots.length > 20 ||
    slots.some(id => !Number.isInteger(id) || id < 0 || id > 1500) ||
    (slots.includes(0) && slots.length !== 1) || new Set(slots).size !== slots.length)) return reject();
  const message = Buffer.from(slots
    ? 'SI-vault-v1|' + host + '|' + nonce + '|' + JSON.stringify(slots)
    : 'SI-exam-v1|' + host + '|' + nonce);
  if (!verify('sha256', message, { key: verifier, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature,'base64'))) return reject();
  for (const [k,v] of used) if (now >= v) used.delete(k);
  used.set(nonce, now + 90000);
  limit.failures = 0;
  // Count successful, signed reads separately from anonymous attempts.
  limit.requests = Math.max(0,limit.requests - 2);
  limit.accepted++;
  if (!slots) return res.end(papers());
  try {
    const bytes = annual
      ? readFileSync(join(process.cwd(), 'annual-sealed', slots[0] + '.pack'))
      : sealedPackets(slots);
    if (!bytes) return stop(413);
    res.setHeader('Content-Type','application/octet-stream');
    return res.end(bytes);
  } catch { return stop(503); }
};
