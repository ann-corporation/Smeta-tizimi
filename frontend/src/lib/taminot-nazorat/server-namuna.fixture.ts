/**
 * FAQAT TEST: sahifa testidagi xom qatorlardan server javobi shaklini etalon hisob bilan yasaydi.
 * Haqiqiy SQL shu etalon bilan bir xil natija berishini supabase/tests/taminot-nazorat-pglite.mjs isbotlaydi.
 */
import { nazoratHisobla, narxsizSabablari, realNarxTopuvchi, tortNarx, tortXulosa, yopishTahlili } from './etalon';
import { materialKaliti, type Kirim, type Material, type SmetaNarx } from './hisob';
import { bittaNds, narxBiriktir, type Kuzatuv } from './kuzatuv';
import type { YopishQator } from './solishtirma';
import { davrBoshi, type Davr } from './statistika';

type Javob = { ok: boolean; d?: unknown; xato?: string };
type Soxta = { getMockImplementation: () => ((...a: never[]) => unknown) | undefined };
type Paket = { obyektId: number; paket: { resurslar: Resurs[]; nomalum_resurslar: Resurs[] } };
type Resurs = { nom: string; birlik: string | null; baza_narx: number };
/** Mock qiymatini chaqiruv sonini oshirmasdan oladi: testlar «xom o'qish necha marta» ni alohida sanaydi. */
const ol = async (f: Soxta) => (await f.getMockImplementation()?.()) as Javob;
const yengil = (m: Material) => { const { kirimlar: _k, oylik: _o, tarqoqlik: _t, taminotchilar, oxirgi: x, ...q } = m; return { ...q, taminotchiSoni: taminotchilar.length, oxirgi: x && { sana: x.sana, narx: x.narx, taminotchi: x.taminotchi } }; };

export async function serverNamuna(rpc: string, q: Record<string, unknown>, api: Record<'iz' | 'kirim' | 'kuz' | 'paket' | 'f2', Soxta>): Promise<unknown> {
  const iz = await ol(api.iz); if (!iz.ok) throw new Error(iz.xato);
  const kuz = (await ol(api.kuz)).d as { ruxsat: boolean; qatorlar: Kuzatuv[] };
  if (rpc === 't2_kesh_pul_yopilgan_narx_v1') return { ok: true, narxBor: kuz.qatorlar.length > 0, ...yopishTahlili((await ol(api.f2)).d as YopishQator[], realNarxTopuvchi(kuz.qatorlar), () => null) };
  const obyekt = (q.obyekt_id as number | undefined) ?? null, dan = davrBoshi('2026-12-23', q.davr as Davr);
  const hammasi = narxBiriktir((await ol(api.kirim)).d as Kirim[], kuz.qatorlar), mos = (x: Kirim) => (!dan || x.sana >= dan) && (obyekt == null || x.obyektId === obyekt);
  const davrda = bittaNds(hammasi.filter(mos)), smeta: Record<string, SmetaNarx[]> = {};
  if (kuz.qatorlar.length) for (const { obyektId, paket } of (await api.paket.getMockImplementation()?.()) as Paket[]) for (const r of [...paket.resurslar, ...paket.nomalum_resurslar]) { const k = materialKaliti(r.nom, r.birlik); if (k && r.baza_narx > 0) (smeta[k] ??= []).push({ obyektId, narx: r.baza_narx }); }
  const n = nazoratHisobla(davrda.kirimlar, smeta, obyekt);
  if (rpc === 't2_kesh_pul_taminot_material_v1') {
    const m = n.materiallar.find((x) => x.kalit === q.kalit); if (!m) return { ok: false, code: 'TOPILMADI' };
    const tort = tortNarx(m.kalit, { smeta: m.smeta, kirimlar: m.kirimlar, kuzatuvlar: kuz.qatorlar, katalog: [] });
    return { ok: true, narxRuxsat: true, material: { ...yengil(m), oylik: m.oylik, tarqoqlik: m.tarqoqlik, taminotchilar: m.taminotchilar, kirimlar: [...m.kirimlar].reverse().slice(0, 200), tort, tortXulosa: tortXulosa(tort) } };
  }
  return { ok: true, narxRuxsat: kuz.ruxsat, ...n, materiallar: n.materiallar.map(yengil), materialSoni: n.materiallar.length, taminotchiSoni: n.taminotchilar.length,
    darajalar: Object.fromEntries((['shubhali', 'kuzatuv', 'normal', 'kam'] as const).map((d) => [d, n.materiallar.filter((m) => m.xulosa.daraja === d).length])), chetda: davrda.chetda, nomalum: davrda.nomalum,
    taxminiy: davrda.kirimlar.filter((x) => x.narx != null && x.ishonch === 'taxminiy').length, sabab: narxsizSabablari(hammasi.filter((x) => x.narx == null && mos(x)), kuz.qatorlar, new Map()) };
}
