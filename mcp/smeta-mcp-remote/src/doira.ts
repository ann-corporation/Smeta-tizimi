/**
 * Tenant doirasi (masofaviy server): tool argumentlaridagi HAR id (obyekt, qator, akt, snapshot, shartnoma, loyiha, kompaniya)
 * bazada kompaniyaga aylantiriladi va foydalanuvchi vakolati bilan solishtiriladi. Topilmagan id — rad (mavjudlik oshkor
 * qilinmaydi). Umumiy toollar ham ichida obyekt bo'yicha cheklaydi — bu himoyaning ikkinchi qatlami.
 */
import type { Mijoz } from '../../smeta-mcp/src/db';

export type Tur =
  | 'obyekt' | 'qator' | 'akt' | 'snapshot' | 'shartnoma' | 'loyiha' | 'kompaniya' | 'bajarilmadi'
  | 'forma3' | 'm29' | 'aosr' | 'sklad' | 'ozgarish' | 'topshiriq'
  | 'azolik' | 'tolov' | 'buyurtma' | 'versiya' | 'kadr' | 'naryad' | 'manba' | 'shartnoma_hujjat' | 'zayavka';
export type Havolalar = Record<Tur, Set<number>>;

const KALIT: Record<string, Tur> = {
  obyekt_id: 'obyekt', obyekt_idlar: 'obyekt', obyekt_ids: 'obyekt', manba_obyekt_id: 'obyekt',
  qator_id: 'qator', qator_idlar: 'qator', qator_ids: 'qator', almashtirilayotgan_qator_id: 'qator', ota_id: 'qator', ota_qator_id: 'qator', bolim_id: 'qator',
  zamena_qator_id: 'qator', asl_qator_id: 'qator', resurs_qator_id: 'qator', eski_qator_id: 'qator',
  ish_idlar: 'qator', ish_qator_id: 'qator', keyin_qator_id: 'qator', nusxa_qator_id: 'qator', olib_tashla: 'qator', qosh_mumkindan: 'qator', rz_id: 'qator', qamrov_id: 'qator',
  akt_id: 'akt', akt_idlar: 'akt', akt_ids: 'akt', source_akt_id: 'akt', manba_akt_id: 'akt',
  snapshot_id: 'snapshot',
  shartnoma_id: 'shartnoma', shartnoma_ids: 'shartnoma',
  loyiha_id: 'loyiha', loyiha_ids: 'loyiha',
  kompaniya_id: 'kompaniya',
  bekor_idlar: 'bajarilmadi',
  forma3_id: 'forma3',
  m29_id: 'm29',
  aosr_id: 'aosr',
  sklad_id: 'sklad',
  ozgarish_id: 'ozgarish',
  topshiriq_id: 'topshiriq',
  azolik_id: 'azolik',
  tolov_id: 'tolov',
  buyurtma_id: 'buyurtma',
  versiya_id: 'versiya',
  kadr_id: 'kadr', kadr_ids: 'kadr',
  naryad_id: 'naryad',
  manba_id: 'manba',
  bog_id: 'shartnoma_hujjat',
  zayavka_id: 'zayavka',
};
/** Kalitlari qator id si bo'lgan yozuvlar ({ "123": narx }). */
const QATOR_KALITLI = new Set(['narx_override', 'narxlar']);
/** Ildizdagi `id` qaysi tur (tool bo'yicha). */
const ILDIZ_ID: Record<string, Tur> = { qator: 'qator' };

const bosh = (): Havolalar => ({
  obyekt: new Set(), qator: new Set(), akt: new Set(), snapshot: new Set(), shartnoma: new Set(), loyiha: new Set(), kompaniya: new Set(), bajarilmadi: new Set(),
  forma3: new Set(), m29: new Set(), aosr: new Set(), sklad: new Set(), ozgarish: new Set(), topshiriq: new Set(),
  azolik: new Set(), tolov: new Set(), buyurtma: new Set(), versiya: new Set(), kadr: new Set(), naryad: new Set(), manba: new Set(), shartnoma_hujjat: new Set(), zayavka: new Set(),
});
const idmi = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

export function havolalarYig(tool: string, args: unknown): Havolalar {
  const h = bosh();
  const qosh = (t: Tur, v: unknown) => { if (idmi(v)) h[t].add(v); else if (Array.isArray(v)) for (const x of v) if (idmi(x)) h[t].add(x); };
  const yur = (x: unknown, ildiz: boolean, chuqur: number) => {
    if (chuqur > 6 || x == null || typeof x !== 'object') return;
    if (Array.isArray(x)) { for (const y of x) yur(y, false, chuqur + 1); return; }
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      if (ildiz && k === 'id' && ILDIZ_ID[tool]) qosh(ILDIZ_ID[tool], v);
      const t = KALIT[k];
      if (t) qosh(t, v);
      if (QATOR_KALITLI.has(k) && v && typeof v === 'object' && !Array.isArray(v)) for (const kk of Object.keys(v)) if (/^\d+$/.test(kk)) qosh('qator', Number(kk));
      if (v && typeof v === 'object') yur(v, false, chuqur + 1);
    }
  };
  yur(args, true, 0);
  return h;
}

export const havolaSoni = (h: Havolalar) => Object.values(h).reduce((s, x) => s + x.size, 0);

/** Har havolani kompaniyaga aylantiradi. Natija: kompaniyalar to'plami yoki topilmagan havola. */
export async function kompaniyalargaAylantir(m: Mijoz, h: Havolalar, ruxsatIds?: readonly number[]): Promise<{ kompaniyalar: Set<number>; topilmadi: string[] }> {
  const arr = (t: Tur) => [...h[t]];
  const topshiriqSql = ruxsatIds?.length
    ? 'select t.id, case when t.kompaniya_id = any($2::bigint[]) then t.kompaniya_id when t.ijrochi_kompaniya_id = any($2::bigint[]) then t.ijrochi_kompaniya_id else t.kompaniya_id end as kompaniya_id from public.t2_topshiriq t where t.id = any($1::bigint[])'
    : 'select t.id, t.kompaniya_id from public.t2_topshiriq t where t.id = any($1::bigint[])';
  const sorovlar: Array<[Tur, string, unknown[]?]> = [
    ['obyekt', 'select o.id, o.kompaniya_id from public.t2_obyekt o where o.id = any($1::bigint[])'],
    ['qator', 'select q.id, o.kompaniya_id from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id where q.id = any($1::bigint[])'],
    ['akt', 'select a.id, coalesce(o.kompaniya_id, a.kompaniya_id) as kompaniya_id from public.t2_akt a left join public.t2_obyekt o on o.id = a.obyekt_id where a.id = any($1::bigint[])'],
    ['snapshot', 'select s.id, s.kompaniya_id from snapshot.obyekt_snapshot s where s.id = any($1::bigint[])'],
    ['shartnoma', 'select s.id, s.kompaniya_id from public.t2_shartnoma s where s.id = any($1::bigint[])'],
    ['loyiha', 'select l.id, l.kompaniya_id from public.t2_loyiha l where l.id = any($1::bigint[])'],
    ['kompaniya', 'select k.id, k.id as kompaniya_id from public.t2_kompaniya k where k.id = any($1::bigint[])'],
    ['bajarilmadi', 'select b.id, b.kompaniya_id from public.t2_qator_bajarilmadi b where b.id = any($1::bigint[])'],
    ['forma3', 'select f.id, f.kompaniya_id from public.t2_forma3 f where f.id = any($1::bigint[])'],
    ['m29', 'select d.id, d.kompaniya_id from public.t2_m29_hujjat d where d.id = any($1::bigint[])'],
    ['aosr', 'select a.id, a.kompaniya_id from public.t2_aosr a where a.id = any($1::bigint[])'],
    ['sklad', 'select s.id, s.kompaniya_id from public.t2_sklad_mustaqil s where s.id = any($1::bigint[])'],
    ['ozgarish', 'select z.id, z.kompaniya_id from public.t2_smeta_ozgarish z where z.id = any($1::bigint[])'],
    ['topshiriq', topshiriqSql, ruxsatIds?.length ? [ruxsatIds] : undefined],
    ['azolik', 'select a.id, a.kompaniya_id from public.t2_azolik a where a.id = any($1::bigint[])'],
    ['tolov', 'select t.id, t.kompaniya_id from public.t2_tolov t where t.id = any($1::bigint[])'],
    ['buyurtma', ruxsatIds?.length
      ? 'select b.id, case when b.kompaniya_id = any($2::bigint[]) then b.kompaniya_id when b.ijrochi_kompaniya_id = any($2::bigint[]) then b.ijrochi_kompaniya_id else b.kompaniya_id end as kompaniya_id from public.t2_buyurtma b where b.id = any($1::bigint[])'
      : 'select b.id, b.kompaniya_id from public.t2_buyurtma b where b.id = any($1::bigint[])', ruxsatIds?.length ? [ruxsatIds] : undefined],
    ['versiya', 'select v.id, v.kompaniya_id from public.t2_smeta_versiya v where v.id = any($1::bigint[])'],
    ['kadr', 'select k.id, k.kompaniya_id from public.t2_kadr_mustaqil k where k.id = any($1::bigint[])'],
    ['naryad', 'select n.id, n.kompaniya_id from public.t2_naryad n where n.id = any($1::bigint[])'],
    ['manba', 'select m.id, m.kompaniya_id from public.t2_narx_manba m where m.id = any($1::bigint[])'],
    ['shartnoma_hujjat', 'select h.id, h.kompaniya_id from public.t2_shartnoma_hujjat h where h.id = any($1::bigint[])'],
    ['zayavka', 'select z.id, z.kompaniya_id from public.t2_zayavka_royxat z where z.id = any($1::bigint[])'],
  ];
  const kompaniyalar = new Set<number>();
  const topilmadi: string[] = [];
  for (const [t, sql, extra] of sorovlar) {
    const ids = arr(t);
    if (!ids.length) continue;
    const r = await m.query<{ id: number | string; kompaniya_id: number | string | null }>(sql, extra ? [ids, ...extra] : [ids]);
    const bor = new Map(r.rows.map((x) => [Number(x.id), x.kompaniya_id == null ? null : Number(x.kompaniya_id)]));
    for (const id of ids) {
      const k = bor.get(id);
      if (k == null) topilmadi.push(`${t}#${id}`); else kompaniyalar.add(k);
    }
  }
  return { kompaniyalar, topilmadi };
}
