// PGlite ustida PostgREST ning kichik taqlidi: Pages Functions (haqiqiy shlyuz) `fetch(SUPABASE_URL/rest/v1/...)` qilganda javob beradi.
// Maqsad — shlyuz va SQL ni BIRGA sinash. Qo'llanadigan qism: rpc (POST/GET), jadval GET/POST/PATCH/DELETE, eq|neq|gt|gte|lt|lte|in|is|like|ilike|cs|ov,
// not., or=(), and=(), select (oddiy ustunlar), order, limit/offset, Prefer: count=exact|return=*|resolution=*. Noma'lum narsa 400 beradi (jim o'tmaydi).
const qid = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const J = (body, status = 200, headers = {}) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** PostgREST xato holati (docs: Errors). PTxyz — o'zi bergan HTTP kod. */
const HOLAT = (c) => (/^PT(\d{3})$/.exec(c ?? '')?.[1] ? Number(c.slice(2)) : c === '42501' ? 403 : c === '23505' || c === '23503' ? 409 : c === '42883' || c === '42P01' ? 404 : c === '40001' ? 500 : c === '57014' ? 500 : 400);
const xato = (e) => J({ code: e.code ?? 'XX000', message: String(e.message), details: e.detail ?? null, hint: e.hint ?? null }, HOLAT(e.code));

export function postgrest(db) {
  const kat = new Map(); // funksiya nomi -> imzolar
  async function imzolar(nom) {
    if (kat.has(nom)) return kat.get(nom);
    const r = (await db.query(`select p.oid, p.pronargdefaults nd, p.proretset rs, p.prorettype::regtype::text ret, p.pronargs n,
        coalesce(p.proargnames, '{}') nomlar, array(select format_type(t, null) from unnest(p.proargtypes) with ordinality u(t, o) order by o) tiplar
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [nom])).rows;
    kat.set(nom, r); return r;
  }
  const qiymat = (v, tip, matn = false) => {
    if (v === null || v === undefined) return null;
    if (tip === 'json' || tip === 'jsonb') return matn ? v : JSON.stringify(v); // GET da parametr tayyor JSON matni
    if (tip.endsWith('[]')) return Array.isArray(v) ? '{' + v.map((x) => (x === null ? 'NULL' : '"' + String(typeof x === 'object' ? JSON.stringify(x) : x).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"')).join(',') + '}' : String(v);
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  };
  async function rpc(nom, args, matn = false) {
    const keys = Object.keys(args);
    const nomzod = (await imzolar(nom)).filter((f) => {
      const kir = f.nomlar.slice(0, f.n);
      return keys.every((k) => kir.includes(k)) && kir.every((a, i) => keys.includes(a) || i >= f.n - f.nd);
    });
    if (!nomzod.length) return J({ code: 'PGRST202', message: `Could not find the function public.${nom}(${keys.join(', ')}) in the schema cache`, details: null, hint: null }, 404);
    if (nomzod.length > 1) nomzod.sort((a, b) => a.n - b.n);
    if (nomzod.length > 1 && nomzod[0].n === nomzod[1].n) return J({ code: 'PGRST203', message: `Could not choose the best candidate function: ${nom}`, details: null, hint: null }, 300);
    const f = nomzod[0];
    const p = keys.map((k) => qiymat(args[k], f.tiplar[f.nomlar.indexOf(k)], matn));
    const call = `public.${qid(nom)}(${keys.map((k, i) => `${qid(k)} => $${i + 1}::text::${f.tiplar[f.nomlar.indexOf(k)]}`).join(', ')})`;
    try {
      const skalyar = !f.rs && !/^record$/.test(f.ret) && !(await tarkibli(f.ret));
      if (skalyar) return J((await db.query(`select to_jsonb(${call}) v`, p)).rows[0]?.v ?? null);
      const r = (await db.query(`select to_jsonb(x) v from ${call} x`, p)).rows.map((x) => x.v);
      return J(f.rs ? r : r[0] ?? null);
    } catch (e) { return xato(e); }
  }
  const tark = new Map();
  async function tarkibli(t) { if (!tark.has(t)) tark.set(t, (await db.query(`select exists(select 1 from pg_type where oid = $1::regtype and typtype = 'c') b`, [t])).rows[0].b); return tark.get(t); }

  // ---------- filtrlar ----------
  function shart(ustun, ifoda, P) {
    let s = ifoda; let inkor = false;
    if (s.startsWith('not.')) { inkor = true; s = s.slice(4); }
    const i = s.indexOf('.'); const op = s.slice(0, i); const v = s.slice(i + 1);
    const c = ustun.includes('->') ? ustun.replace(/^([^-]+)/, (m) => qid(m)).replace(/(->>?)([a-z_0-9]+)/gi, "$1'$2'") : qid(ustun);
    const q = (x) => { P.push(x); return `$${P.length}`; };
    const oddiy = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
    let r;
    if (oddiy[op]) r = `${c} ${oddiy[op]} ${q(v)}`;
    else if (op === 'is') r = `${c} is ${/^(null|true|false|unknown)$/i.test(v) ? v : (() => { throw Object.assign(new Error('is: ' + v), { code: '22P02' }); })()}`;
    else if (op === 'in') { const q2 = royxat(v.replace(/^\(|\)$/g, '')); r = q2.length ? `${c} in (${q2.map(q).join(',')})` : 'false'; }
    else if (op === 'like' || op === 'ilike') r = `${c}::text ${op} ${q(v.replace(/\*/g, '%'))}`;
    else if (op === 'cs') r = `${c} @> ${q(v)}`;
    else if (op === 'ov') r = `${c} && ${q(v)}`;
    else throw Object.assign(new Error('PostgREST taqlidi: operator yo\'q: ' + ifoda), { code: 'PGRST100' });
    return inkor ? `not (${r})` : r;
  }
  const royxat = (s) => { const out = []; let cur = '', q = false; for (const ch of s) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { out.push(cur); cur = ''; continue; } cur += ch; } if (cur !== '' || out.length) out.push(cur); return out; };
  function mantiq(op, v, P) { // or=(a.eq.1,and(b.gt.2,c.is.null))
    const ich = v.replace(/^\(|\)$/g, ''); const qism = []; let d = 0, cur = '', q = false;
    for (const ch of ich) { if (ch === '"') q = !q; if (!q && ch === '(') d++; if (!q && ch === ')') d--; if (ch === ',' && d === 0 && !q) { qism.push(cur); cur = ''; } else cur += ch; }
    if (cur) qism.push(cur);
    return '(' + qism.map((x) => { const m = /^(or|and)(\(.*\))$/.exec(x); if (m) return mantiq(m[1], m[2], P); const i = x.indexOf('.'); return shart(x.slice(0, i), x.slice(i + 1), P); }).join(op === 'or' ? ' or ' : ' and ') + ')';
  }
  const MAXSUS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'apikey']);
  function qayer(sp, P) {
    const s = [];
    for (const [k, v] of sp) { if (MAXSUS.has(k)) continue; s.push(k === 'or' || k === 'and' ? mantiq(k, v, P) : shart(k, v, P)); }
    return s.length ? ' where ' + s.join(' and ') : '';
  }
  function tanla(sel) {
    if (!sel || sel === '*') return '*';
    if (/[()]/.test(sel)) throw Object.assign(new Error('PostgREST taqlidi: ichki select qo\'llanmaydi: ' + sel), { code: 'PGRST100' });
    return sel.split(',').map((x) => { const m = /^(?:([^:]+):)?([^:]+)(?:::(\w+))?$/.exec(x.trim()); return (m[2] === '*' ? '*' : qid(m[2])) + (m[3] ? '::' + m[3] : '') + (m[1] ? ' as ' + qid(m[1]) : ''); }).join(', ');
  }
  async function jadval(req, nom, sp) {
    const P = []; const prefer = req.headers.get('Prefer') ?? '';
    const t = `public.${qid(nom)}`;
    try {
      if (req.method === 'GET' || req.method === 'HEAD') {
        const w = qayer(sp, P);
        const tartib = sp.get('order') ? ' order by ' + sp.get('order').split(',').map((o) => { const [u, ...m] = o.split('.'); return qid(u) + (m.includes('desc') ? ' desc' : ' asc') + (m.includes('nullslast') ? ' nulls last' : m.includes('nullsfirst') ? ' nulls first' : ''); }).join(', ') : '';
        let lim = sp.get('limit') ? ` limit ${Number(sp.get('limit'))}` : ''; let off = sp.get('offset') ? ` offset ${Number(sp.get('offset'))}` : '';
        const rg = /^(\d+)-(\d+)?$/.exec(req.headers.get('Range') ?? ''); if (rg) { off = ` offset ${rg[1]}`; if (rg[2]) lim = ` limit ${Number(rg[2]) - Number(rg[1]) + 1}`; }
        const r = (await db.query(`select to_jsonb(x) v from (select ${tanla(sp.get('select'))} from ${t}${w}${tartib}${lim}${off}) x`, P)).rows.map((x) => x.v);
        const boshi = Number((off.match(/\d+/) ?? ['0'])[0]);
        const jami = /count=/.test(prefer) ? (await db.query(`select count(*)::int n from ${t}${w}`, P)).rows[0].n : '*';
        return J(req.method === 'HEAD' ? undefined : r, 200, { 'Content-Range': `${r.length ? `${boshi}-${boshi + r.length - 1}` : '*'}/${jami}` });
      }
      const body = req.method === 'DELETE' ? null : await req.json();
      const qaytar = /return=representation/.test(prefer);
      const ustTip = new Map((await db.query(`select attname, format_type(atttypid, atttypmod) t from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped`, [t])).rows.map((r) => [r.attname, r.t]));
      const bog = (k, v) => { P.push(qiymat(v, ustTip.get(k) ?? 'text')); return `$${P.length}::text::${ustTip.get(k) ?? 'text'}`; };
      let q;
      if (req.method === 'POST') {
        const rows = Array.isArray(body) ? body : [body]; if (!rows.length) return J(qaytar ? [] : undefined, 201);
        const keys = [...new Set(rows.flatMap(Object.keys))];
        q = `insert into ${t} (${keys.map(qid).join(',')}) values ${rows.map((r) => '(' + keys.map((k) => (k in r ? bog(k, r[k]) : 'default')).join(',') + ')').join(',')}`;
        const oc = sp.get('on_conflict');
        if (/resolution=/.test(prefer)) {
          const maqsad = oc ? `(${oc.split(',').map(qid).join(',')})` : '';
          q += /merge-duplicates/.test(prefer) && oc ? ` on conflict ${maqsad} do update set ${keys.map((k) => `${qid(k)} = excluded.${qid(k)}`).join(',')}` : ` on conflict ${maqsad} do nothing`;
        }
      } else if (req.method === 'PATCH') { const set = Object.keys(body).map((k) => `${qid(k)} = ${bog(k, body[k])}`).join(','); q = `update ${t} set ${set}${qayer(sp, P)}`; }
      else if (req.method === 'DELETE') q = `delete from ${t}${qayer(sp, P)}`;
      else return J({ code: 'PGRST117', message: 'method' }, 405);
      const r = await db.query(`with y as (${q} returning *) select to_jsonb(y) v from y`, P);
      return qaytar ? J(r.rows.map((x) => x.v), req.method === 'POST' ? 201 : 200) : J(undefined, req.method === 'POST' ? 201 : 204);
    } catch (e) { return xato(e); }
  }
  return async function javob(req) {
    const url = new URL(req.url); const yol = decodeURIComponent(url.pathname.replace(/^\/rest\/v1\//, ''));
    if (yol.startsWith('rpc/')) {
      const nom = yol.slice(4); let args = {};
      if (req.method === 'POST') { const t = await req.text(); args = t ? JSON.parse(t) : {}; } else for (const [k, v] of url.searchParams) args[k] = v;
      return rpc(nom, args, req.method !== 'POST');
    }
    return jadval(req, yol, url.searchParams);
  };
}
