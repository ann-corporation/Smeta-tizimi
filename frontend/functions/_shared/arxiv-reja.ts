/**
 * arxiv-reja.ts - sovuq-arxiv: DRY-RUN reja (nima ko'chadi va necha MB) va TIKLASH O'QUVCHISI (R2 dan o'qish, bazaga yozmasdan).
 * Yozuvchi yadro (R2 ga yoz -> tekshir -> manifest -> o'chir) arxiv.ts da; bu modul FAQAT o'qiydi: hech qachon t2_arxiv_yoz_v1/ochir_v1/tikla_v1
 * yoki R2.put chaqirmaydi (test bilan qotirilgan). CLI: ops/scripts/r2-arxiv.mjs; endpoint: arxiv-tick.ts (o'zgarmagan).
 */
import { ndjsonOch, type ArxivDeps, type Qator } from './arxiv.ts';
import { sha256Hex } from './r2-saqlash.ts';

export type RejaQator = { jadval: string; saqlash_kun: number; qator: number; json_bayt: number };
export type RejaSnapshot = { blok: number; bayt: number; songgi_n: number; kun: number };
export type Reja = { yozildi: false; jadvallar: RejaQator[]; snapshot: RejaSnapshot | null; jami_qator: number; jami_json_mb: number; jami_snapshot_mb: number };
const MB = 1024 * 1024;
const yaxlit = (x: number) => Math.round(x * 10) / 10;

/** Faqat o'qish: t2_arxiv_reja_v1 (+ ixtiyoriy snapshot v2 nomzodlari). Bayt = siqilmagan JSON; DB diski (heap/TOAST/indeks) bundan farq qiladi (taxmin). */
export async function arxivReja(d: ArxivDeps, o: { snapshot?: { kun: number; songgiN: number; limit?: number } } = {}): Promise<Reja> {
  const j = await d.rpc('t2_arxiv_reja_v1', {});
  if (!Array.isArray(j)) throw new Error('REJA_JAVOB_NOTOGRI');
  const jadvallar: RejaQator[] = j.map((x: Record<string, unknown>) => ({ jadval: String(x.jadval), saqlash_kun: Number(x.saqlash_kun), qator: Number(x.qator), json_bayt: Number(x.json_bayt) }));
  let snapshot: RejaSnapshot | null = null;
  if (o.snapshot) {
    const n = await d.rpc('t2_arxiv_snap_nomzod_v2', { p_kun: o.snapshot.kun, p_songgi_n: o.snapshot.songgiN, p_limit: o.snapshot.limit ?? 5000 });
    if (!Array.isArray(n)) throw new Error('SNAP_NOMZOD_JAVOB_NOTOGRI');
    snapshot = { blok: n.length, bayt: n.reduce((s: number, x: { bayt?: number }) => s + Number(x.bayt ?? 0), 0), songgi_n: o.snapshot.songgiN, kun: o.snapshot.kun };
  }
  return {
    yozildi: false, jadvallar, snapshot,
    jami_qator: jadvallar.reduce((s, x) => s + x.qator, 0),
    jami_json_mb: yaxlit(jadvallar.reduce((s, x) => s + x.json_bayt, 0) / MB),
    jami_snapshot_mb: yaxlit((snapshot?.bayt ?? 0) / MB),
  };
}

export type OqishNatija = { qatorlar: Qator[]; partiya: number; korildi: number; tugadi: boolean };
export type Manifest = { id: number; r2_key: string; sha256: string; qator_soni: number; kalit_oraligi: string; ochirildi: string | null; tiklandi: string | null };

/**
 * Arxivdagi qatorlarni O'QISH (bazaga yozmaydi): manifest (yangidan eskiga) -> R2 -> sha256 va qator soni tekshiriladi -> filtr.
 * Tekshiruv o'tmasa to'xtaydi va xato tashlaydi (buzilgan partiya jimgina o'tkazib yuborilmaydi).
 * `filtr` - masalan (r) => r.qator_id === 123. `maxPartiya` - bitta chaqiruvdagi R2 o'qishlar chegarasi (davom: natija.tugadi=false).
 */
export async function arxivOqi(d: ArxivDeps, jadval: string, o: { filtr?: (r: Record<string, unknown>) => boolean; limit?: number; maxPartiya?: number } = {}): Promise<OqishNatija> {
  const limit = o.limit ?? 1000; const maxP = o.maxPartiya ?? 50;
  const out: Qator[] = []; let partiya = 0; let korildi = 0; let before: number | null = null;
  for (;;) {
    const man: Manifest[] = await d.rpc('t2_arxiv_manifest_v1', { p_jadval: jadval, p_limit: 100, p_before: before });
    if (!Array.isArray(man)) throw new Error('MANIFEST_JAVOB_NOTOGRI');
    if (man.length === 0) return { qatorlar: out, partiya, korildi, tugadi: true };
    for (const m of man) {
      if (partiya >= maxP || out.length >= limit) return { qatorlar: out, partiya, korildi, tugadi: false };
      const bayt = await d.r2.get(m.r2_key);
      if (!bayt) throw new Error('R2_OBYEKT_YOQ:' + m.r2_key);
      if ((await sha256Hex(bayt)) !== m.sha256) throw new Error('R2_SHA256_MOS_EMAS:' + m.r2_key);
      const q = ndjsonOch(bayt);
      if (q.length !== Number(m.qator_soni)) throw new Error('R2_QATOR_SONI_MOS_EMAS:' + m.r2_key);
      partiya++; korildi += q.length;
      for (const r of q) if (!o.filtr || o.filtr(r.r)) out.push(r);
      before = m.id;
    }
  }
}
