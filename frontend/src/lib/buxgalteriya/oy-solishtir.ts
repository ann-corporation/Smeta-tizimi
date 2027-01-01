/**
 * Oy yopilishi: obyekt tannarxi (hujjatlar bo'yicha) bilan buxgalteriya jurnalini bitta oy uchun solishtirish (20270304110300).
 * Summa va sabablar serverdan keladi; bu yerda faqat nom, izoh va yig'indi tekshiruvi. Farq = jurnal - tannarx.
 */
import { t } from '../../i18n/til';
import { yigindi2 } from '../hisob-yadro';
import type { DavrBand, DavrTekshirXom } from '../bux-kuchli/davr-tekshir';

export type SolishtirSabab = { kod: string; summa: number; soni: number | null; misol: string[] };
export type SolishtirObyekt = { obyekt_id: number | null; nom: string | null; tannarx: number; jurnal: number; farq: number; narxsiz_soni: number; sabablar: SolishtirSabab[] };
export type OySolishtirXom = { ok: true; oy: string; jurnal_bor: boolean; obyektlar: SolishtirObyekt[]; bandlar: DavrBand[] };

const son = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const matnlar = (x: unknown): x is string[] => Array.isArray(x) && x.every((m) => typeof m === 'string');
/** Shakl boshqa bo'lsa null: qisman javob «hammasi teng» bo'lib ko'rinmasin. */
export function solishtirTekshir(x: unknown): OySolishtirXom | null {
  if (!obyektmi(x) || x.ok !== true || typeof x.jurnal_bor !== 'boolean' || !Array.isArray(x.obyektlar) || !Array.isArray(x.bandlar)) return null;
  const bandOk = x.bandlar.every((b) => obyektmi(b) && typeof b.kod === 'string' && (b.soni === null || son(b.soni)));
  const obOk = x.obyektlar.every((o) => obyektmi(o) && son(o.tannarx) && son(o.jurnal) && son(o.farq) && son(o.narxsiz_soni) && Array.isArray(o.sabablar)
    && o.sabablar.every((s) => obyektmi(s) && typeof s.kod === 'string' && son(s.summa) && matnlar(s.misol)));
  return bandOk && obOk ? x as unknown as OySolishtirXom : null;
}

const SABAB: Record<string, { nom: () => string; izoh: () => string }> = {
  OYLIK: { nom: () => t('Xodimlar oyligi'), izoh: () => t('Jurnalda bor. «Narx va tannarx» sahifasi oylikni hali qo‘shmaydi.') },
  MATERIAL: { nom: () => t('Material: kelgani va ishlatilgani orasidagi farq'), izoh: () => t('Tannarx shu oyda kelgan materialni, jurnal esa M-29 bilan ishlatilganini oladi.') },
  NARYAD_OYLIKDA: { nom: () => t('Shtatdagi usta naryadi'), izoh: () => t('Oyligi tasdiqlangan ustaning naryadi jurnalga alohida yozilmaydi. Oylikka qo‘shilmagan bo‘lsa, bu pul jurnalda yo‘q.') },
  QOIDASIZ: { nom: () => t('Jurnalga tushmaydigan xarajat'), izoh: () => t('Subpudrat aktining shartnomasi yo‘q yoki xarajat turining qoidasi kiritilmagan.') },
  YOZILMAGAN: { nom: () => t('Hujjati bor, provodkasi hali yozilmagan'), izoh: () => t('«Hujjatlardan yangilash» tugmasi bosilgach yo‘qoladi.') },
  SUBPUDRAT: { nom: () => t('Subpudrat akti: ikki tomondagi summa farqi'), izoh: () => t('Aktning QQSsiz summasi va qarz yozuvidan ajratilgan summa.') },
  QARZ_ISH: { nom: () => t('Qarz daftaridan yozilgan ish va xizmat'), izoh: () => t('Jurnalda bor, obyekt xarajati qilib yozilmagan.') },
  USTAMA: { nom: () => t('Taqsimlangan ustama xarajat'), izoh: () => t('Faqat jurnalda bo‘ladi: tannarx ustamasiz hisoblanadi.') },
  BOSHQA: { nom: () => t('Boshqa yozuvlar'), izoh: () => t('Masalan, qo‘lda yozilgan provodka.') },
};
/** Server hujjat nomini beradi; texnik havola (sub_akt:12) odam tilida aytiladi. */
export const hujjatNomi = (m: string): string => { const n = /^sub_akt:(\d+)$/.exec(m); return n ? t('subpudrat akti № {n}', { n: n[1] }) : m; };

export type SababKorinish = { kod: string; nom: string; izoh: string; summa: number; misol: string[] };
export type ObyektKorinish = { kalit: string; nom: string; tannarx: number; jurnal: number; farq: number; narxsiz: number; teng: boolean; sabablar: SababKorinish[] };
export type SolishtirNatija = { obyektlar: ObyektKorinish[]; tannarx: number; jurnal: number; farq: number; tengSoni: number };

export function solishtirKorinish(x: OySolishtirXom): SolishtirNatija {
  const obyektlar = x.obyektlar.filter((o) => o.tannarx !== 0 || o.jurnal !== 0 || o.narxsiz_soni > 0).map((o): ObyektKorinish => ({
    kalit: String(o.obyekt_id ?? 'yoq'), nom: o.obyekt_id == null ? t('Obyekti ko‘rsatilmagan') : o.nom ?? `#${o.obyekt_id}`, tannarx: o.tannarx, jurnal: o.jurnal, farq: o.farq, narxsiz: o.narxsiz_soni, teng: o.farq === 0,
    sabablar: o.sabablar.map((s) => ({ kod: s.kod, nom: SABAB[s.kod]?.nom() ?? s.kod, izoh: SABAB[s.kod]?.izoh() ?? '', summa: s.summa, misol: s.misol.map(hujjatNomi) })),
  }));
  return { obyektlar, tannarx: yigindi2(obyektlar.map((o) => o.tannarx)), jurnal: yigindi2(obyektlar.map((o) => o.jurnal)), farq: yigindi2(obyektlar.map((o) => o.farq)), tengSoni: obyektlar.filter((o) => o.teng).length };
}

/** Oy tekshiruvi ro'yxatiga solishtiruv bandlarini qo'shadi. O'qilmasa bitta «tekshirib bo'lmadi» bandi: jim o'tib ketmasin. */
export function bandlarQosh(d: DavrTekshirXom, s: OySolishtirXom | null): DavrTekshirXom {
  return { ...d, bandlar: [...d.bandlar, ...(s ? s.bandlar.map((b) => ({ ...b, misol: b.misol?.map(hujjatNomi) })) : [{ kod: 'SOLISHTIRUV', soni: null }])] };
}
