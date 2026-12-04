/**
 * Nightly job of the experience index (POST /api/tajriba-tick, GitHub Actions .github/workflows/tajriba-tungi.yml).
 *
 * Incremental: a cursor (last object change ingested + last Studio confirmation id) lives in R2 next to the index, so every run only
 * reads what changed in the DB and current consent (READ-ONLY RPCs, migration 20270125000300):
 *   - changed approved objects  -> their lines (an object is re-ingested as a whole: edits replace the old contribution)
 *   - Studio confirmations      -> existing table t2_smeta_tanlov_tajriba (no new table): compacted into the company's studio stream
 * Per company the private STATE (contribution keys) is kept at <prefix>c/<id>/holat.json.gz; the served layers are derived from it:
 *   company layer (everything the company produced) and global layer (at least five consenting companies per exemplar and code).
 * Shards are written first, the manifest LAST (readers verify every shard against it); unchanged shards are not rewritten.
 * The R2 output holds wordings, codes, counts and hashed section words only - no price, name, object or company identity.
 */
import {
  holatBosh, holatStat, holatlarniBirlashtir, kompaktla, normaKodi, obyektQosh, studioQosh, GLOBAL_NASHR_KANON,
  type Holat, type TajribaQator,
} from '../../src/lib/smeta-ai/tajriba-indeks';
import { uzRuOrgan } from '../../src/lib/smeta-ai/tajriba-uzru';
import { GLOBAL_NASHR_FAYL, gzJson, jsonGz, manifestOqi, paketla, sha256, TAJRIBA_PREFIX, type GlobalNashr, type Kursor, type Paket } from '../../src/lib/smeta-ai/tajriba-paket';

export type TajribaDeps = {
  rpc(nom: string, args: Record<string, unknown>): Promise<any>;
  r2: { get(k: string): Promise<Uint8Array | null>; put(k: string, bayt: Uint8Array): Promise<void> };
};
type State = { v: 1; kursor: Kursor; kompaniyalar: number[]; globalHissa?: number[]; /** ingested, served layers not rebuilt yet */ iflos?: boolean };
type CompanyState = Holat & { studioCursor?: number };
const BOSH_KURSOR: Kursor = { obyektVaqt: null, tanlovId: 0 };
const OBYEKT_PARTIYA = 5;
const TANLOV_PARTIYA = 500;
// UTC [17, 24) + [0, 6) — the same low-load window as arxiv-tick (Toshkent 22:00-11:00). It was [21, 24): GitHub starts the
// 21:50 cron 4-19 h late, so every run from 2026-11-27 to 12-02 landed outside the window and indexed nothing.
export const OYNA_BOSH_SOAT = 17;
export const OYNA_OXIR_SOAT = 6;
export const oynadaMi = (d: Date) => d.getUTCHours() >= OYNA_BOSH_SOAT || d.getUTCHours() < OYNA_OXIR_SOAT;

type RpcQator = { kod?: unknown; nom?: unknown; birlik?: unknown; bolim?: unknown };
/** RPC rows (ordered by position) -> index lines; the neighbours of a line are the codes of the lines around it. */
export function qatorlarga(rows: unknown): TajribaQator[] {
  const list = (Array.isArray(rows) ? rows : []) as RpcQator[];
  const ok = list.filter(r => typeof r.kod === 'string' && typeof r.nom === 'string');
  return ok.map((r, i): TajribaQator => ({
    kod: String(r.kod), nom: String(r.nom), birlik: typeof r.birlik === 'string' ? r.birlik : null,
    bolim: Array.isArray(r.bolim) ? r.bolim.filter((x): x is string => typeof x === 'string') : [],
    qoshni: [ok[i - 2]?.kod, ok[i - 1]?.kod, ok[i + 1]?.kod, ok[i + 2]?.kod].filter((x): x is string => typeof x === 'string' && !!normaKodi(x)),
  }));
}

async function oqiJson<T>(d: TajribaDeps, k: string): Promise<T | null> {
  const b = await d.r2.get(k);
  if (!b) return null;
  const decoded = gzJson<T>(b);
  if (decoded == null) throw new Error('TAJRIBA_STATE_INVALID');
  return decoded;
}

async function qatlamYoz(d: TajribaDeps, prefix: string, p: Paket): Promise<number> {
  const eski = manifestOqi((await d.r2.get(prefix + 'manifest.json.gz')) ?? new Uint8Array());
  const eskiSha = new Map<string, string>([...(eski?.shardlar ?? []).map(s => [s.k, s.sha256] as const), ...(eski?.uzru ? [[eski.uzru.k, eski.uzru.sha256] as const] : [])]);
  const yangiSha = new Map<string, string>([...p.manifest.shardlar.map(s => [s.k, s.sha256] as const), ...(p.manifest.uzru ? [[p.manifest.uzru.k, p.manifest.uzru.sha256] as const] : [])]);
  let yozildi = 0;
  for (const [k, bytes] of p.fayllar) {
    if (k === 'manifest.json.gz') continue;
    if (eskiSha.get(k) === yangiSha.get(k)) continue;
    await d.r2.put(prefix + k, bytes); yozildi++;
  }
  await d.r2.put(prefix + 'manifest.json.gz', p.fayllar.get('manifest.json.gz')!);   // LAST: readers activate on it
  return yozildi + 1;
}

export async function tajribaTickIsh(d: TajribaDeps, hozir: Date, o: { majbur?: boolean; prefix?: string; obyektPartiya?: number } = {}) {
  if (!o.majbur && !oynadaMi(hozir)) return { ok: true, oyna: false, qoldi: false };
  const prefix = o.prefix ?? TAJRIBA_PREFIX;
  const partiya = o.obyektPartiya ?? OBYEKT_PARTIYA;
  const state: State = (await oqiJson<State>(d, prefix + 'state.json.gz')) ?? { v: 1, kursor: { ...BOSH_KURSOR }, kompaniyalar: [] };
  if (state.v !== 1 || !state.kursor || !Number.isSafeInteger(state.kursor.tanlovId) || state.kursor.tanlovId < 0 ||
    (state.kursor.obyektId != null && (!Number.isSafeInteger(state.kursor.obyektId) || state.kursor.obyektId < 0)) ||
    (state.kursor.obyektVaqt != null && (typeof state.kursor.obyektVaqt !== 'string' || !Number.isFinite(Date.parse(state.kursor.obyektVaqt)))) ||
    !Array.isArray(state.kompaniyalar) || state.kompaniyalar.some(k => !Number.isSafeInteger(k) || k <= 0)) throw new Error('TAJRIBA_STATE_INVALID');
  const holatlar = new Map<number, CompanyState>();
  const ozgargan = new Set<number>();
  const holatOl = async (k: number): Promise<CompanyState> => {
    let h = holatlar.get(k);
    if (!h) {
      const j = await oqiJson<CompanyState>(d, `${prefix}c/${k}/holat.json.gz`);
      if (j ? j.v !== 1 || !j.m || typeof j.m !== 'object' || Array.isArray(j.m) || !j.o || typeof j.o !== 'object' || Array.isArray(j.o) ||
        (j.studioCursor != null && (!Number.isSafeInteger(j.studioCursor) || j.studioCursor < 0))
        : state.kompaniyalar.includes(k)) throw new Error('TAJRIBA_KOMPANIYA_STATE_INVALID');
      h = j ?? holatBosh();
      holatlar.set(k, h);
    }
    return h;
  };
  let obyektSoni = 0, tanlovSoni = 0, xato: string | null = null;

  const ob = await d.rpc('t2_tajriba_ozgargan_obyektlar_v1', {
    p_vaqt: state.kursor.obyektVaqt ?? '1970-01-01T00:00:00Z',
    p_oxirgi_obyekt_id: state.kursor.obyektId ?? 0,
    p_limit: partiya,
  });
  if (!Array.isArray(ob)) throw new Error('OBYEKT_PARTIYA_INVALID');
  const obList = ob as Array<{ kompaniya_id: number; obyekt_id: number; yangilandi: string }>;
  if (obList.some(r => !r || !Number.isSafeInteger(r.kompaniya_id) || r.kompaniya_id <= 0 ||
    !Number.isSafeInteger(r.obyekt_id) || r.obyekt_id <= 0 || typeof r.yangilandi !== 'string' || !Number.isFinite(Date.parse(r.yangilandi)))) {
    throw new Error('OBYEKT_PARTIYA_INVALID');
  }
  const hissa = await d.rpc('t2_tajriba_global_hissa_v1', {});
  if (!Array.isArray(hissa) || hissa.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('GLOBAL_HISSA_INVALID');
  const rozilik = new Set<number>(hissa);
  for (const r of obList) {
    try {
      const rows = await d.rpc('t2_tajriba_obyekt_qatorlar_v1', { p_obyekt_id: r.obyekt_id });
      if (!Array.isArray(rows)) throw new Error('OBYEKT_QATOR_INVALID');
      const h = await holatOl(r.kompaniya_id);
      obyektQosh(h, String(r.kompaniya_id), String(r.obyekt_id), qatorlarga(rows));
      ozgargan.add(r.kompaniya_id);
      state.kursor.obyektVaqt = r.yangilandi;
      state.kursor.obyektId = r.obyekt_id;
      obyektSoni++;
      if (!state.kompaniyalar.includes(r.kompaniya_id)) state.kompaniyalar.push(r.kompaniya_id);
    } catch (e) { xato = 'OBYEKT_' + (e instanceof Error ? e.message.slice(0, 60) : 'XATO'); break; }   // cursor stays before the failed object
  }

  let tanlovQoldi = false;
  if (!xato) {
    try {
      const tl = await d.rpc('t2_tajriba_tanlovlar_v1', { p_id: state.kursor.tanlovId, p_limit: TANLOV_PARTIYA });
      if (!Array.isArray(tl)) throw new Error('TANLOV_PARTIYA_INVALID');
      const list = tl as Array<{ id: number; kompaniya_id: number; norma_kod: string; tavsif: string | null; birlik: string | null }>;
      const by = new Map<number, typeof list>();
      let cursor = state.kursor.tanlovId;
      for (const t of list) {
        if (!t || !Number.isSafeInteger(t.id) || t.id <= cursor || !Number.isSafeInteger(t.kompaniya_id) || t.kompaniya_id <= 0 ||
          typeof t.norma_kod !== 'string' || (t.tavsif != null && typeof t.tavsif !== 'string') || (t.birlik != null && typeof t.birlik !== 'string')) {
          throw new Error('TANLOV_PARTIYA_INVALID');
        }
        cursor = t.id;
        const l = by.get(t.kompaniya_id) ?? [];
        l.push(t);
        by.set(t.kompaniya_id, l);
      }
      for (const [k, l] of by) {
        const h = await holatOl(k);
        const after = h.studioCursor ?? state.kursor.tanlovId;
        const pending = l.filter(t => t.id > after);
        if (pending.length) {
          tanlovSoni += studioQosh(h, String(k), pending.map(t => ({ nom: t.tavsif, birlik: t.birlik, kod: t.norma_kod })));
          h.studioCursor = pending[pending.length - 1].id;
        }
        // Keep a recovered tenant in the next publication even if its rows were already committed.
        ozgargan.add(k);
        if (!state.kompaniyalar.includes(k)) state.kompaniyalar.push(k);
      }
      state.kursor.tanlovId = cursor;
      tanlovQoldi = list.length >= TANLOV_PARTIYA;
    } catch (e) { xato = 'TANLOV_' + (e instanceof Error ? e.message.slice(0, 60) : 'XATO'); }
  }

  const qoldi = !xato && (obList.length >= partiya || tanlovQoldi);
  for (const k of ozgargan) await d.r2.put(`${prefix}c/${k}/holat.json.gz`, jsonGz(holatlar.get(k)));
  state.kompaniyalar.sort((a, b) => a - b);
  const globalHissa = state.kompaniyalar.filter(id => rozilik.has(id));
  const hissaOzgardi = JSON.stringify(state.globalHissa ?? null) !== JSON.stringify(globalHissa);
  if (ozgargan.size > 0) state.iflos = true;   // ingested but the served layers are not rebuilt yet (backlog still draining)
  await d.r2.put(prefix + 'state.json.gz', jsonGz(state));

  // Served layers are rebuilt when the backlog is drained (or on demand): per company, then the k-anonymous global layer.
  let yozildi = 0, misol = 0, stat: ReturnType<typeof holatStat> | null = null;
  if (!qoldi && !xato && (state.iflos || o.majbur || hissaOzgardi || !(await d.r2.get(prefix + GLOBAL_NASHR_FAYL)))) {
    const qurildi = hozir.toISOString();
    for (const k of state.kompaniyalar) {
      const h = await holatOl(k);
      const kk = kompaktla(h, null);
      yozildi += await qatlamYoz(d, `${prefix}c/${k}/`, await paketla(kk, uzRuOrgan(kk), { qatlam: 'kompaniya', kompaniya: k, qurildi }));
    }
    const hammasi = holatlarniBirlashtir(await Promise.all(globalHissa.map(holatOl)));
    const gk = kompaktla(hammasi, GLOBAL_NASHR_KANON);
    misol = gk.length; stat = holatStat(hammasi);
    const global = await paketla(gk, uzRuOrgan(gk), { qatlam: 'global', qurildi });
    yozildi += await qatlamYoz(d, prefix, global);
    const files: Record<string, string> = Object.fromEntries(global.manifest.shardlar.map(s => [s.k, s.sha256]));
    if (global.manifest.uzru) files[global.manifest.uzru.k] = global.manifest.uzru.sha256;
    files['manifest.json.gz'] = await sha256(global.fayllar.get('manifest.json.gz')!);
    // A request can serve only bytes pinned by the completed publication.
    const publication: GlobalNashr = { v: 1, kompaniyalar: globalHissa, fayllar: files };
    await d.r2.put(prefix + GLOBAL_NASHR_FAYL, jsonGz(publication));
    yozildi++;
    state.iflos = false;
    state.globalHissa = globalHissa;
    await d.r2.put(prefix + 'state.json.gz', jsonGz(state));
  }
  return { ok: !xato, oyna: true, qoldi, obyekt: obyektSoni, tanlov: tanlovSoni, yozildi, global_misol: misol, kompaniya: state.kompaniyalar.length, ...(stat ? { indeks: stat } : {}), ...(xato ? { xato } : {}) };
}
