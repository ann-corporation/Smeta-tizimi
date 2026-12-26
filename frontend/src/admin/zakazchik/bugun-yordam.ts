/**
 * Buyurtmachi «Bugun» portfeli uchun toza yordamchilar (DOM yo'q). Pul qoidasi: null = noma'lum (0 emas); jamlar faqat
 * ma'lum qiymatlardan, nechta noma'lum qolgani alohida aytiladi. Qarz serverda hisoblanadi (qabul qilingan F2 − to'langan) — bu yerda qayta hisoblanmaydi.
 */
import { ayirma2, yaxlit2 } from '../../lib/hisob-yadro';
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import type { Bugun, BugunKutayotgan, BugunObyekt, TolovOgohlantirish, TolovYigmaOgoh } from '../../api/t2-tomon';

/**
 * «Shundan avans (hali yopilmagan)» = to'langan − qabul qilingan F2 (eski serverda — pudratchi tasdiqlagan F2; ikkalasi QQS bilan). FAQAT KO'RSATISH, saqlanmaydi.
 * null: noma'lum, musbat emas yoki shartnoma bir nechta obyektga umumiy (to'lovlar obyektga ajratilmaydi — ayirma yolg'on bo'lardi).
 */
export function yopilmaganAvans(o: BugunObyekt, barchasi: readonly BugunObyekt[]): number | null {
  if (o.shartnoma_id != null && barchasi.some((x) => x !== o && x.shartnoma_id === o.shartnoma_id)) return null;
  const farq = ayirma2(o.tolangan?.summa, o.f2?.qabul_qqs !== undefined ? o.f2.qabul_qqs : o.f2?.qqs_bilan);
  return farq != null && farq > 0 ? farq : null;
}

export type NullJami = { summa: number | null; nomalum: number };

/** Ma'lum qiymatlar yig'indisi: hammasi noma'lum bo'lsa summa null (0 emas). */
export function nullJami(qiymatlar: ReadonlyArray<number | null | undefined>): NullJami {
  let s = 0; let bor = false; let nomalum = 0;
  for (const q of qiymatlar) {
    if (q == null || !Number.isFinite(q)) { nomalum++; continue; }
    s += q; bor = true;
  }
  return { summa: bor ? yaxlit2(s) : null, nomalum };
}

export type PaketUstun = 'smeta' | 'fakt' | 'f2';
export type PortfelUstun = 'shartnoma' | `${PaketUstun}_${'qqs' | 'ustamali' | 'ustamasiz'}` | 'f3' | 'tolangan' | 'qarz';

const PAKET_MAYDON = { qqs: 'qqs_bilan', ustamali: 'ustamali', ustamasiz: 'ustamasiz' } as const;

/** Bitta obyektning bir ustundagi qiymati (ruxsat yo'q yoki noma'lum — null). Smeta/fakt/F2 — hisob yadrosi paketidan. */
export function ustunQiymati(o: BugunObyekt, u: PortfelUstun): number | null {
  if (u === 'shartnoma') return o.shartnoma_summa;
  if (u === 'f3') return o.f3?.summa ?? null;
  if (u === 'tolangan') return o.tolangan?.summa ?? null;
  if (u === 'qarz') return o.qarz;
  const [paket, tur] = u.split('_') as [PaketUstun, keyof typeof PAKET_MAYDON];
  const p = o[paket];
  return p ? (p[PAKET_MAYDON[tur]] ?? null) : null;
}

/** Excel uchun to'liq tartib: har paket QQS bilan -> ustamali (QQS siz) -> ustamasiz (QQS siz). */
export const PORTFEL_USTUNLAR: readonly PortfelUstun[] = [
  'shartnoma', 'smeta_qqs', 'smeta_ustamali', 'smeta_ustamasiz', 'fakt_qqs', 'fakt_ustamali', 'fakt_ustamasiz', 'f2_qqs', 'f2_ustamali', 'f2_ustamasiz', 'f3', 'tolangan', 'qarz',
];
/** Ekrandagi asosiy ustunlar (ustamali/ustamasiz kichik qator bo'lib katak ostida chiqadi). */
export const EKRAN_USTUNLAR: readonly PortfelUstun[] = ['shartnoma', 'smeta_qqs', 'fakt_qqs', 'f2_qqs', 'f3', 'tolangan', 'qarz'];
/** Shartnoma bo'yicha yig'iladigan ustunlar: bir shartnomaning bir nechta obyektida BIR XIL son turadi. */
export const SHARTNOMA_USTUNLARI: readonly PortfelUstun[] = ['f3', 'tolangan', 'qarz'];
export const umumiyShartnoma = (o: BugunObyekt, barchasi: readonly BugunObyekt[]): boolean =>
  o.shartnoma_id != null && barchasi.some((x) => x !== o && x.shartnoma_id === o.shartnoma_id);

/** Butun portfel jami: har ustun alohida (ustunlar turli ruxsatda bo'lishi mumkin). Shartnoma darajasidagi bir xil son BIR marta qo'shiladi. */
export function portfelJami(obyektlar: readonly BugunObyekt[]): Record<PortfelUstun, NullJami> {
  const r = {} as Record<PortfelUstun, NullJami>;
  // Shartnoma bo'yicha yig'iladigan ustun: shu shartnomada AYNI SHU son allaqachon qo'shilgan bo'lsa qayta qo'shilmaydi.
  const takror = (o: BugunObyekt, i: number, u: PortfelUstun): boolean => {
    const q = ustunQiymati(o, u);
    return q != null && o.shartnoma_id != null && obyektlar.findIndex((x) => x.shartnoma_id === o.shartnoma_id && ustunQiymati(x, u) === q) !== i;
  };
  for (const u of PORTFEL_USTUNLAR) r[u] = nullJami(obyektlar.filter((o, i) => !(SHARTNOMA_USTUNLARI.includes(u) && takror(o, i, u))).map((o) => ustunQiymati(o, u)));
  return r;
}

/** «Hozir sizdan nima kutilmoqda» — jami son va bo'laklari (bitta ko'rinadigan raqam). */
export function kutishJami(k: BugunKutayotgan): { hujjat: number; murojaatJavob: number; murojaatTekshiruv: number; kechikkan: number; jami: number } {
  const hujjat = Object.values(k.taqdim).reduce((s, n) => s + Number(n || 0), 0);
  return { hujjat, murojaatJavob: k.murojaat_menga_ochiq, murojaatTekshiruv: k.murojaat_tekshiruv, kechikkan: k.murojaat_kechikkan, jami: hujjat + k.murojaat_menga_ochiq + k.murojaat_tekshiruv };
}

/** Taqdim resursi → odam tilida (F2, Forma-3/hujjat, АОСР). */
export const TAQDIM_RESURS_NOMI: Record<string, string> = { f2: 'Forma-2 aktlar', hujjat: 'Hujjatlar (Forma-3 va boshqa)', aosr: 'АОСР (yashirin ishlar)', lab_protokol: 'Laboratoriya protokollari' };

/** Portfel qatorlarini pudratchi bo'yicha guruhlash (tartib saqlanadi). */
export function pudratchiBoyicha(b: Bugun): Array<{ id: number; nom: string; obyektlar: BugunObyekt[] }> {
  const m = new Map<number, { id: number; nom: string; obyektlar: BugunObyekt[] }>();
  for (const o of b.obyektlar) {
    const g = m.get(o.qarshi_kompaniya_id) ?? { id: o.qarshi_kompaniya_id, nom: o.qarshi_nom, obyektlar: [] };
    g.obyektlar.push(o); m.set(o.qarshi_kompaniya_id, g);
  }
  return [...m.values()];
}

/** Obyektda e'tibor talab qiladigan holat: qarz bor, qaror kutayotgan hujjat yoki ochiq murojaat. */
export function etiborBelgisi(o: BugunObyekt): 'qarz' | 'qaror' | 'murojaat' | null {
  if (o.kutayotgan_taqdim > 0) return 'qaror';
  if (o.qarz != null && o.qarz > 0) return 'qarz';
  if (o.ochiq_murojaat > 0) return 'murojaat';
  return null;
}

/** To'lov chegarasi ogohlantirishi (formada, saqlashdan OLDIN): qarz allaqachon yuklangan (BugunObyekt.qarz, QQS bilan) - qayta so'rov yo'q.
 *  Faqat ogohlantiradi, saqlashni to'smaydi (avans va ortiqcha to'lov qonuniy). qarz null = noma'lum -> taqqoslanmaydi (0 emas). */
export type TolovOgoh = { tur: 'oshiq'; qarz: number; summa: number } | { tur: 'nomalum' } | null;
export function tolovOgoh(qarz: number | null | undefined, summa: number): TolovOgoh {
  if (!Number.isFinite(summa) || summa <= 0) return null;
  if (qarz == null || !Number.isFinite(qarz)) return { tur: 'nomalum' };
  return summa > qarz ? { tur: 'oshiq', qarz, summa } : null;
}
/** Saqlangandan keyingi javobdagi `ogohlantirish` -> bitta qisqa qator (null = jim). Saqlash allaqachon bo'lgan; bu faqat eslatma. */
export function ogohQatori(o: TolovOgohlantirish | null | undefined): string | null {
  if (!o) return null;
  if (o.oshiq) return t('Qoldiq {q}, siz {s} kiritdingiz ({o} ortiqcha)', { q: pulMatni(o.oshiq.qoldiq_oldin), s: pulMatni(o.oshiq.yangi), o: pulMatni(o.oshiq.ortiqcha) });
  if (o.dublikat) return t('xuddi shunday to‘lov (bir xil summa va sana) allaqachon yozilgan');
  return null;
}

/** Partiyaviy yozuv (1C sverka importi): server bitta yig'ma qaytaradi {soni, qatorlar: dastlabki qatorlar}. Bitta qisqa qator; null = jim.
 *  `solishtirib_bolmadi` (jami noma'lum) ko'rsatilmaydi - ogohQatori bilan bir xil. Noto'g'ri shakl (server eski/yangi) = jim, saqlash allaqachon bo'lgan. */
export function yigmaOgohQatori(o: TolovYigmaOgoh | null | undefined): string | null {
  if (!o || typeof o !== 'object' || !Number.isFinite(o.soni) || o.soni <= 0) return null;
  const birinchi = Array.isArray(o.qatorlar) ? o.qatorlar[0] : undefined;
  const x = birinchi ? ogohQatori(birinchi.ogohlantirish) : null;
  return x ? t('{n} ta qatorda ogohlantirish. Birinchisi — {i}-qator: {x}', { n: String(o.soni), i: String(birinchi!.i), x }) : t('{n} ta qatorda ogohlantirish', { n: String(o.soni) });
}