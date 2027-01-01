/**
 * F-2 TASDIQLASH DARVOZASI — tasdiqlashdan OLDIN ko'rinadigan sabablar va server rad etganda bir xil matn (WP-04).
 *
 * Manba: migratsiya 20270212010100 (`_t2_akt_tasdiqlash_yadro_v1`). Bu fayl qoidani O'ZGARTIRMAYDI — faqat server hisoblagan
 * qoidani oldindan ko'rsatadi va server javobini (`sabab:'invariant'`, `buzilish`, `ogohlantirish`) oddiy tilda chiqaradi.
 * Qator matni serverniki bilan AYNAN bir xil shaklda: «nom» (№id): tasdiqlangan X + shu hujjat Y = Z, fakt W.
 *
 * Muhim (dalil): `t2_akt_lifecycle_transition_v1` (F2TarixNative tugmasi) yadroni CHAQIRMAYDI — limit faqat `akt_tasdiqlash`
 * yo'lida (`t2_akt_tasdiqlash_v1`: assistent, TestF2) rad etiladi. Shuning uchun `limitBlok` sukut bo'yicha false: limit
 * ko'rsatiladi, lekin tugmani YOPMAYDI (aks holda qaysi akt tasdiqlanishi o'zgarardi — egasi qarori kerak, F-14/F-15).
 * Hajm taqqoslanadi; puldan faqat «summa = hajm × narx» tekshiriladi (`f2-summa-farq`, ogohlantirish, tugma yopilmaydi).
 */
import { t } from '../i18n/til';
import { summaFarqlari, summaFarqMatni, type SummaQator } from './f2-summa-farq';

export type TasdiqKod = 'summa_farq' | 'limit' | 'fakt_kiritilmagan' | 'smetadan_oshadi' | 'asl_akt' | 'hosila_fakt' | 'narxsiz' | 'avto_narxsiz' | 'tuzatish_hisoblanmadi' | 'oqilmadi';
export type TasdiqSabab = {
  kod: TasdiqKod;
  /** `blok` — tasdiqlash tugmasi yopiladi; `ogoh` — ko'rinadi, to'smaydi. */
  daraja: 'blok' | 'ogoh';
  matn: string;
  /** Keyingi qadam (bitta jumla). */
  qadam: string;
  qatorIdlar: readonly number[];
};

/** `t2_qator_holat` dan kerakli ustunlar (faqat shu aktning qatorlari). */
export type TasdiqHolat = {
  qator_id: number; nom?: string | null;
  f2_hajm?: number | string | null; fakt_hajm?: number | string | null; smeta_hajm?: number | string | null;
  fakt_manbasi?: string | null;
};
export type TasdiqAktQator = {
  qator_id: number | null; hajm?: number | string | null; certified_quantity?: number | string | null;
  summa?: number | string | null; certified_amount?: number | string | null;
} & Pick<SummaQator, 'narx' | 'certified_unit_price' | 'raw_snapshot'>;
export type TasdiqKirish = {
  aktQatorlar: readonly TasdiqAktQator[];
  holat: readonly TasdiqHolat[] | null;
  /** Avtomatik narxsiz qoralama qatorlari (raw_snapshot.narxsizSabab) — qator idlari. */
  avtoNarxsizIdlar: readonly number[];
  /** Akt tuzatish (correction) — asl akt hajmi serverda ayiriladi, oldindan hisoblanmaydi. */
  tuzatish: boolean;
  limitBlok?: boolean;
  /** Qator nomi (smeta tarixidan); berilmasa `holat` dagi nom. */
  nom?: (qatorId: number) => string | null | undefined;
};

const EPS = 0.000001;
const son = (v: unknown): number | null => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const yaxlit4 = (n: number): string => String(Number(n.toFixed(4)));
const oshadi = (x: number, ch: number) => Math.abs(x) > Math.abs(ch) + EPS || x * ch < 0;
const nomi = (h: TasdiqHolat) => `«${(h.nom ?? '?').slice(0, 60)}» (№${h.qator_id})`;
const ro = (a: readonly string[]) => a.slice(0, 5).join('; ') + (a.length > 5 ? `; ${t('yana {n} ta', { n: a.length - 5 })}` : '');

/** Server qatori: `nom` (№id): tasdiqlangan X + shu hujjat Y = Z, fakt W — yagona shakl (preview va rad javobi). */
export function limitQatorMatni(q: { qator_id: number; nom?: string | null; tasdiqlangan: number; shu_hujjat: number; jami: number; chegara: number }): string {
  return `«${(q.nom ?? '?').slice(0, 60)}» (№${q.qator_id}): ${t('tasdiqlangan')} ${yaxlit4(q.tasdiqlangan)} + ${t('shu hujjat')} ${yaxlit4(q.shu_hujjat)} = ${yaxlit4(q.jami)}, ${t('fakt')} ${yaxlit4(q.chegara)}`;
}

export function tasdiqSabablari(k: TasdiqKirish): TasdiqSabab[] {
  const out: TasdiqSabab[] = [];
  if (k.avtoNarxsizIdlar.length) out.push({
    kod: 'avto_narxsiz', daraja: 'blok', qatorIdlar: k.avtoNarxsizIdlar,
    matn: t('{n} ta qatorda narx yo‘q (avtomatik qoralama) — tasdiqlanmaydi.', { n: k.avtoNarxsizIdlar.length }),
    qadam: t('«Tizimda tahrirlash» orqali narx kiriting yoki qatorni «narxsiz» deb belgilang.'),
  });
  const avto = new Set(k.avtoNarxsizIdlar);
  const narxsiz = k.aktQatorlar.filter((q) => q.qator_id != null && !avto.has(q.qator_id) && son(q.certified_amount ?? q.summa) == null).map((q) => q.qator_id as number);
  if (narxsiz.length) out.push({
    kod: 'narxsiz', daraja: 'ogoh', qatorIdlar: narxsiz,
    matn: t('{n} ta qatorda narx yo‘q — jami to‘liq emas, lekin hujjat tasdiqlanadi.', { n: narxsiz.length }),
    qadam: t('Narx kiriting yoki tasdiqlashdan oldin narxsiz ekanini tekshiring.'),
  });
  const farq = summaFarqlari(k.aktQatorlar);
  if (farq.length) out.push({
    kod: 'summa_farq', daraja: 'ogoh', qatorIdlar: farq.flatMap((f) => (f.qatorId != null ? [f.qatorId] : [])),
    matn: summaFarqMatni(farq, k.nom ?? ((id) => k.holat?.find((h) => h.qator_id === id)?.nom)),
    qadam: t('Tasdiqlash to‘xtatilmaydi: summa hujjatdagidek qoladi. Xato bo‘lsa, avval qatorni tuzating.'),
  });
  if (k.holat == null) {
    out.push({ kod: 'oqilmadi', daraja: 'ogoh', qatorIdlar: [], matn: t('Hajm qoldig‘i o‘qilmadi — limit oldindan ko‘rsatilmadi (server tasdiqda tekshiradi).'), qadam: t('Sahifani yangilang.') });
    return out;
  }
  if (k.tuzatish) out.push({ kod: 'tuzatish_hisoblanmadi', daraja: 'ogoh', qatorIdlar: [], matn: t('Bu tuzatish akti: asl akt hajmi serverda ayiriladi, limit oldindan hisoblanmadi.'), qadam: t('Asl aktni bekor qilganingizni tekshiring — aks holda hajm ikki marta sanaladi.') });

  const own = new Map<number, number>();
  for (const q of k.aktQatorlar) { if (q.qator_id == null) continue; own.set(q.qator_id, (own.get(q.qator_id) ?? 0) + (son(q.certified_quantity ?? q.hajm) ?? 0)); }
  const rad: string[] = []; const radId: number[] = [];
  const fy: string[] = []; const fyId: number[] = [];
  const sm: string[] = []; const smId: number[] = [];
  const hs: string[] = []; const hsId: number[] = [];
  for (const h of [...k.holat].sort((a, b) => a.qator_id - b.qator_id)) {
    const o = own.get(h.qator_id); if (o == null) continue;
    const f2raw = son(h.f2_hajm) ?? 0; const ch = son(h.fakt_hajm); const smeta = son(h.smeta_hajm);
    if (ch == null || k.tuzatish) continue;
    const keyin = f2raw + o;
    const derived = h.fakt_manbasi != null && h.fakt_manbasi !== 'DIRECT';
    if (derived) {
      if (oshadi(f2raw, ch)) { rad.push(limitQatorMatni({ qator_id: h.qator_id, nom: h.nom, tasdiqlangan: f2raw, shu_hujjat: o, jami: keyin, chegara: ch })); radId.push(h.qator_id); }
      else if (o !== 0 && (Math.abs(keyin) > Math.abs(ch) * 1.00005 + EPS || keyin * ch < 0)) { hs.push(`${nomi(h)}: F-2 ${yaxlit4(keyin)}, ${t('hosila fakt')} ${yaxlit4(ch)}, ${t('farq')} ${yaxlit4(keyin - ch)}`); hsId.push(h.qator_id); }
      continue;
    }
    if (ch === 0 && f2raw === 0) { if (o !== 0) { fy.push(nomi(h)); fyId.push(h.qator_id); if (smeta != null && oshadi(keyin, smeta)) { sm.push(`${nomi(h)}: ${t('jami')} ${yaxlit4(keyin)}, ${t('smeta')} ${yaxlit4(smeta)}`); smId.push(h.qator_id); } } continue; }
    const yaqin = oshadi(f2raw, ch) && Math.abs(keyin) <= Math.abs(f2raw) + EPS;
    if (oshadi(keyin, ch) && !yaqin) { rad.push(limitQatorMatni({ qator_id: h.qator_id, nom: h.nom, tasdiqlangan: f2raw, shu_hujjat: o, jami: keyin, chegara: ch })); radId.push(h.qator_id); }
  }
  const lb = k.limitBlok === true;
  if (rad.length) out.push({
    kod: 'limit', daraja: lb ? 'blok' : 'ogoh', qatorIdlar: radId,
    matn: (lb ? t('F-2 ni tasdiqlab bo‘lmaydi: {n} qatorda F-2 hajmi faktdan oshadi (shu hujjat bilan birga): ', { n: rad.length })
              : t('{n} qatorda F-2 hajmi faktdan oshadi (shu hujjat bilan birga) — server «akt tasdiqlash» yo‘lida rad etadi: ', { n: rad.length })) + ro(rad) + '.',
    qadam: t('Hujjatdagi hajmni kamaytiring, avval faktni kiriting yoki ortiqcha F-2 ni bekor qiling.'),
  });
  if (fy.length) out.push({ kod: 'fakt_kiritilmagan', daraja: 'ogoh', qatorIdlar: fyId, matn: t('Fakt kiritilmagan yoki 0, solishtirib bo‘lmadi ({n} qator: ', { n: fy.length }) + ro(fy) + ').', qadam: t('Faktni kiriting, so‘ng tasdiqlang.') });
  if (sm.length) out.push({ kod: 'smetadan_oshadi', daraja: 'ogoh', qatorIdlar: smId, matn: t('Fakt yo‘q qatorda jami F-2 smeta hajmidan oshadi ({n} qator: ', { n: sm.length }) + ro(sm) + ').', qadam: t('Hajmni smeta doirasiga keltiring.') });
  if (hs.length) out.push({ kod: 'hosila_fakt', daraja: 'ogoh', qatorIdlar: hsId, matn: t('Hosila fakt (ish normasidan) dan oshadi ({n} qator: ', { n: hs.length }) + ro(hs) + ').', qadam: t('Ish faktini yangilab, qatorlarni qayta hisoblang.') });
  return out;
}

export const tasdiqBloklari = (s: readonly TasdiqSabab[]): TasdiqSabab[] => s.filter((x) => x.daraja === 'blok');

type Javob = {
  ok?: boolean; sabab?: string; xabar?: string; error?: string; maslahat?: string;
  buzilish?: ReadonlyArray<{ qator_id: number; nom?: string | null; jami?: number; chegara?: number; tasdiqlangan?: number; shu_hujjat?: number; bor?: number; qoshilmoqda?: number }> | null;
  ogohlantirish?: unknown; ogohlantirishlar?: unknown; code?: string;
};

/** Server rad etganda: sabab + har qator (id bilan) + keyingi qadam. `{ok:true}` yoki bo'sh javob — null. */
export function tasdiqRadMatni(r: Javob | null | undefined, zaxira = ''): string | null {
  if (!r || r.ok === true) return null;
  const qatorlar = Array.isArray(r.buzilish) ? r.buzilish : [];
  const qm = qatorlar.map((b) => b.tasdiqlangan != null && b.shu_hujjat != null && b.jami != null && b.chegara != null
    ? limitQatorMatni({ qator_id: b.qator_id, nom: b.nom, tasdiqlangan: b.tasdiqlangan, shu_hujjat: b.shu_hujjat, jami: b.jami, chegara: b.chegara })
    : `«${(b.nom ?? '?').slice(0, 60)}» (№${b.qator_id})${b.jami != null && b.chegara != null ? `: ${yaxlit4(b.jami)} > ${yaxlit4(b.chegara)}` : ''}`);
  const bosh = r.xabar || r.error || zaxira;
  if (!bosh && !qm.length) return null;
  return [bosh, qm.length ? qm.join('\n') : '', r.maslahat ?? ''].filter(Boolean).join('\n');
}

/** Server ogohlantirishlari (`ogohlantirish.xabar`, `ogohlantirishlar[].xabar`) — matn ro'yxati. */
export function tasdiqOgohMatnlari(r: Javob | null | undefined): string[] {
  if (!r) return [];
  const out: string[] = [];
  const bir = (x: unknown) => { if (x && typeof x === 'object' && typeof (x as { xabar?: unknown }).xabar === 'string') out.push((x as { xabar: string }).xabar); };
  bir(r.ogohlantirish);
  if (Array.isArray(r.ogohlantirishlar)) r.ogohlantirishlar.forEach(bir);
  return out;
}
