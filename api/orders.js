// Makon demo order service.
// With a Vercel Blob store connected, orders are kept in one private blob file.
// Without one, orders are kept in the server's memory (demo only: they can
// disappear when Vercel restarts the function after a quiet spell).
import { put, get } from '@vercel/blob';

const PIN = process.env.STAFF_PIN || '1234'; // demo staff PIN
const HAS_BLOB = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const mem = globalThis.__makonOrders || (globalThis.__makonOrders = []);
const FILE = 'store/orders.json';
const MAX = 150;

const J = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
});
const okNo = n => typeof n === 'string' && /^[A-Z]{1,3}-\d{3,7}$/.test(n);
const okKey = k => typeof k === 'string' && /^[a-z0-9]{12,64}$/i.test(k);
const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const pinOk = p => !!PIN && typeof p === 'string' && p === PIN;
const wait = ms => new Promise(r => setTimeout(r, ms));

async function load() {
  if (!HAS_BLOB) return mem.slice();
  try {
    const r = await get(FILE, { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200) return [];
    const j = JSON.parse(await new Response(r.stream).text());
    return Array.isArray(j) ? j : [];
  } catch (e) {
    if (String(e && e.message).includes('not found')) return [];
    throw e;
  }
}
async function save(list) {
  if (!HAS_BLOB) { mem.length = 0; mem.push(...list.slice(0, MAX)); return; }
  await put(FILE, JSON.stringify(list.slice(0, MAX)), {
    access: 'private', allowOverwrite: true, addRandomSuffix: false,
    contentType: 'application/json', cacheControlMaxAge: 60
  });
}

// Keep only the fields the apps use, with size limits.
function clean(o) {
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 60)
    .map(x => [Math.trunc(num(x && x[0])), Math.max(1, Math.min(99, Math.trunc(num(x && x[1], 1))))])
    .filter(x => x[0] > 0);
  const day = Array.isArray(o.day) ? o.day.slice(0, 3).map(v => Math.trunc(num(v))) : undefined;
  return {
    no: o.no, ts: num(o.ts, Date.now()), live: true,
    items, sub: num(o.sub), fee: num(o.fee), sv: num(o.sv), tot: num(o.tot),
    mode: o.mode === 'pickup' ? 'pickup' : 'hostel', h: Math.trunc(num(o.h, 1)), room: str(o.room, 12),
    name: str(o.name, 60), phone: str(o.phone, 24), note: str(o.note, 200),
    when: o.when === 'pre' ? 'pre' : 'now', day, slot: Math.trunc(num(o.slot, -1)),
    pay: ['cash', 'card'].includes(o.pay) ? o.pay : 'cash', via: 'app', pts: num(o.pts), ref: str(o.ref, 16)
  };
}

export async function GET(request) {
  const u = new URL(request.url);
  const mine = u.searchParams.get('mine');
  try {
    if (mine) {
      const nos = mine.split(',').slice(0, 20), keys = (u.searchParams.get('keys') || '').split(',');
      const list = await load();
      const out = [];
      nos.forEach((no, i) => {
        const r = list.find(x => x.no === no);
        if (r && okKey(keys[i]) && r.key === keys[i]) out.push({ no: r.no, st: r.st, cx: !!r.cx });
      });
      return J({ orders: out });
    }
    if (!pinOk(request.headers.get('x-staff-pin'))) { await wait(500); return J({ error: 'pin' }, 401); }
    const list = await load();
    return J({ orders: list.map(({ key, ...r }) => r) });
  } catch (e) {
    console.error('GET orders', e);
    return J({ error: 'server' }, 500);
  }
}

export async function POST(request) {
  let b;
  try {
    const txt = await request.text();
    if (txt.length > 20000) return J({ error: 'too big' }, 413);
    b = JSON.parse(txt);
  } catch { return J({ error: 'bad json' }, 400); }
  try {
    if (b.action === 'check') {
      if (!pinOk(b.pin)) { await wait(600); return J({ error: 'pin' }, 401); }
      return J({ ok: true });
    }
    if (b.action === 'create') {
      const o = b.order || {};
      if (!okNo(o.no) || !okKey(b.key)) return J({ error: 'bad order' }, 400);
      const list = await load();
      if (list.some(x => x.no === o.no)) return J({ ok: true, dup: true });
      list.unshift({ no: o.no, key: b.key, o: clean(o), st: null, cx: false, ts: Date.now() });
      await save(list);
      return J({ ok: true });
    }
    if (b.action === 'status') {
      if (!pinOk(b.pin)) { await wait(500); return J({ error: 'pin' }, 401); }
      if (!okNo(b.no)) return J({ error: 'bad no' }, 400);
      const st = Math.trunc(num(b.st, NaN));
      if (!(st >= -1 && st <= 4)) return J({ error: 'bad status' }, 400);
      const list = await load();
      const r = list.find(x => x.no === b.no);
      if (!r) return J({ error: 'not found' }, 404);
      r.st = st; if (st === -1) r.cx = true; r.upd = Date.now();
      await save(list);
      return J({ ok: true });
    }
    if (b.action === 'cancel') {
      if (!okNo(b.no) || !okKey(b.key)) return J({ error: 'bad' }, 400);
      const list = await load();
      const r = list.find(x => x.no === b.no);
      if (!r || r.key !== b.key) return J({ error: 'not found' }, 404);
      if (r.st != null && r.st > 1) return J({ error: 'too late' }, 409);
      r.cx = true; r.st = -1; r.upd = Date.now();
      await save(list);
      return J({ ok: true });
    }
    return J({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error('POST orders', e);
    return J({ error: 'server' }, 500);
  }
}
