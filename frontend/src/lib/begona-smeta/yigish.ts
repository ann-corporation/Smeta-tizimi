/**
 * Begona smeta — natijani yig'ish, filtr va tartiblash (toza funksiyalar; UI va Excel bir xil natijani ko'radi).
 * Qamrov qoidasi: «solishtirildi X / Y» — solishtirilmagan qator hech qachon «mos» sanalmaydi; katalog yuklanmasa
 * tegishli o'lchov qamrovi 0 / Y va sabab «katalog yuklanmadi» bo'ladi.
 */
import { yaxlit2 } from '../hisob-yadro';
import { JOY_CHEGARA, type FaylFaktlari, type NarxNatija, type NormaNatija, type Qamrov, type Topilma, type TopilmaTuri } from './turlar';

export type QamrovKaliti = 'ish' | 'nom' | 'birlik' | 'sarf' | 'narx' | 'arifmetika';

export interface QamrovSatri extends Qamrov { kalit: QamrovKaliti }

export interface BegonaNatija {
  fayl: FaylFaktlari;
  norma: NormaNatija | null;
  narx: NarxNatija | null;
  /** Barcha topilmalar (ustamadan tashqari) — tartiblanmagan. */
  topilmalar: Topilma[];
  /** Fayldan o'qilgan ustama foizlari (baho berilmaydi). */
  ustama: Topilma[];
  sanoq: Record<Exclude<TopilmaTuri, 'ustama'>, number>;
  qamrovlar: QamrovSatri[];
  pul: { yuqori: number; past: number; yuqoriSoni: number; pastSoni: number; pulsiz: number };
}

/** Guruhlash kaliti: bir xil topilma (bir xil resurs, bir xil ikki qiymat) — bitta qator. null — guruhlanmaydi. */
function guruhKaliti(t: Topilma): string | null {
  const kod = t.kod ?? '';
  switch (t.kichik) {
    case 'narx_yuqori': case 'narx_past': return `${t.kichik}|${kod}|${t.nom}|${t.fayl}|${t.solishtirilgan}`;
    case 'narx_topilmadi': return `${t.kichik}|${kod}|${t.nom}`;
    case 'norma_sarf': return `${t.kichik}|${kod}|${t.fayl}|${t.solishtirilgan}|${t.koef}`;
    case 'norma_kod_yoq': return `${t.kichik}|${kod}`;
    case 'norma_nom': return `${t.kichik}|${kod}|${t.fayl}`;
    case 'norma_birlik': return `${t.kichik}|${kod}|${t.fayl}|${t.solishtirilgan}`;
    default: return null;
  }
}

/** Bir xil topilmalarni birlashtiradi: pul yig'indisi, qator soni, joylar. Birinchi topilmaning o'rni va qiymatlari saqlanadi. */
export function guruhla(list: readonly Topilma[]): Topilma[] {
  const out: Topilma[] = [];
  const idx = new Map<string, Topilma>();
  for (const t of list) {
    const k = guruhKaliti(t);
    const joy: [string, number] = [t.varaq, t.qator];
    const bor = k ? idx.get(k) : undefined;
    if (!bor) {
      const yangi: Topilma = { ...t, soni: t.soni ?? 1, joylar: t.joylar ?? [joy] };
      out.push(yangi);
      if (k) idx.set(k, yangi);
      continue;
    }
    bor.soni = (bor.soni ?? 1) + (t.soni ?? 1);
    if ((bor.joylar?.length ?? 0) < JOY_CHEGARA) (bor.joylar ??= []).push(joy);
    if (t.pul != null) bor.pul = yaxlit2((bor.pul ?? 0) + t.pul);
  }
  return out;
}

const katalogsiz = (jami: number): Qamrov => ({ jami, solishtirildi: 0, sabablar: jami ? { katalog_yuklanmadi: jami } : {} });

export function natijaYig(fayl: FaylFaktlari, norma: NormaNatija | null, narx: NarxNatija | null): BegonaNatija {
  const topilmalar = guruhla([...(norma?.topilmalar ?? []), ...(narx?.topilmalar ?? []), ...fayl.arifmetika, ...fayl.takror]);
  const sanoq = { norma: 0, narx: 0, arifmetika: 0, takror: 0 };
  for (const t of topilmalar) if (t.tur !== 'ustama') sanoq[t.tur]++;
  const resKodli = fayl.ishlar.reduce((n, i) => n + i.resurslar.filter((r) => r.kod != null && r.norma != null).length, 0);
  const a = fayl.arifmetikaSanoq;
  const tekshirilgan = a.qatorJami + a.ishJami + a.jamiJami + a.formulaJami;
  const qamrovlar: QamrovSatri[] = [
    { kalit: 'ish', ...(norma?.ish ?? katalogsiz(fayl.ishlar.length)) },
    { kalit: 'nom', ...(norma?.nom ?? katalogsiz(fayl.ishlar.length)) },
    { kalit: 'birlik', ...(norma?.birlik ?? katalogsiz(fayl.ishlar.length)) },
    { kalit: 'sarf', ...(norma?.sarf ?? katalogsiz(resKodli)) },
    { kalit: 'narx', ...(narx?.qamrov ?? katalogsiz(fayl.resurslar.length)) },
    { kalit: 'arifmetika', jami: tekshirilgan, solishtirildi: tekshirilgan - a.jamiIsbotlanmadi, sabablar: a.jamiIsbotlanmadi ? { jami_isbotlanmadi: a.jamiIsbotlanmadi } : {} },
  ];
  return {
    fayl, norma, narx, topilmalar, ustama: fayl.ustama, sanoq, qamrovlar,
    pul: { yuqori: narx?.yuqoriJami ?? 0, past: narx?.pastJami ?? 0, yuqoriSoni: narx?.yuqoriSoni ?? 0, pastSoni: narx?.pastSoni ?? 0, pulsiz: narx?.pulsiz ?? 0 },
  };
}

export type Tartib = 'pul' | 'qator';

/** Pul bo'yicha: katta → kichik, pul noma'lum (null) oxirida; teng bo'lsa fayldagi o'rni. */
export function tartibla(list: readonly Topilma[], t: Tartib): Topilma[] {
  const joy = (a: Topilma, b: Topilma) => a.varaq.localeCompare(b.varaq) || a.qator - b.qator;
  return [...list].sort(t === 'qator' ? joy : (a, b) => {
    if ((a.pul == null) !== (b.pul == null)) return a.pul == null ? 1 : -1;
    return (b.pul ?? 0) - (a.pul ?? 0) || joy(a, b);
  });
}

export function filtrla(list: readonly Topilma[], turlar: ReadonlySet<TopilmaTuri> | null): Topilma[] {
  return turlar && turlar.size ? list.filter((t) => turlar.has(t.tur)) : [...list];
}
