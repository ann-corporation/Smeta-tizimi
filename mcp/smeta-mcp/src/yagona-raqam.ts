/**
 * «Bitta savolga bitta raqam» (WP-01: R-01, R-02, R-03, R-06, I-11) — solishtirish qatorlari.
 * Bu fayl YANGI PUL HISOBI QILMAYDI: summalar mavjud yadrodan (_t2_summa_paket_v1 / t2_kesh_akt_summa_v1) va
 * mavjud daraxt hisobidan (bolimSummalari) keladi; bu yerda faqat ikki tayyor raqam tiyingacha taqqoslanadi,
 * farq (a − b) va uning sababi nomlanadi. Ikki raqam qonuniy farq qilsa — ikkalasi ham NOMI va DARAJASI bilan qaytadi.
 */

/** Summa darajasi (AGENTS §2b): har jami yonida yoziladi. */
export const DARAJA = {
  ustamasiz: 'ustamasiz (to\'g\'ridan-to\'g\'ri xarajat), QQS siz',
  ustamali: 'ustamali (ИТОГО-4), QQS siz',
  qqs_bilan: 'QQS bilan (ustamali + QQS)',
} as const;
export type Daraja = keyof typeof DARAJA;

export type SolishtirishHolat = 'mos' | 'farq' | 'solishtirib_bolmadi';

/** Tiyinga: faqat taqqoslash uchun (summa qayta hisoblanmaydi). */
export function tiyinga(x: number | null | undefined): number | null {
  if (x == null || !Number.isFinite(x)) return null;
  return Math.round(x * 100);
}

/** a − b tiyinda (ikkalasi ham ma'lum bo'lsa), so'mga qaytariladi. NULL ≠ 0: biri noma'lum bo'lsa farq ham noma'lum. */
export function farqSom(a: number | null | undefined, b: number | null | undefined): number | null {
  const ta = tiyinga(a), tb = tiyinga(b);
  return ta == null || tb == null ? null : (ta - tb) / 100;
}

/** Tiyinda yig'indi; bitta noma'lum bo'lsa ham jami noma'lum (null). */
export function tiyinYigindi(xs: ReadonlyArray<number | null | undefined>): number | null {
  let s = 0;
  for (const x of xs) { const t = tiyinga(x); if (t == null) return null; s += t; }
  return s / 100;
}

export type SolishtirishQator = {
  daraja: Daraja; daraja_matn: string;
  a: { nom: string; qiymat: number | null };
  b: { nom: string; qiymat: number | null };
  farq: number | null; holat: SolishtirishHolat; sabab: string | null;
};

/** Bitta darajadagi ikki raqam: mos (tiyingacha teng) | farq | solishtirib_bolmadi (biri noma'lum). */
export function solishtir(daraja: Daraja, a: { nom: string; qiymat: number | null | undefined }, b: { nom: string; qiymat: number | null | undefined }, sabab?: (farq: number) => string | null): SolishtirishQator {
  const av = a.qiymat ?? null, bv = b.qiymat ?? null;
  const farq = farqSom(av, bv);
  const holat: SolishtirishHolat = farq == null ? 'solishtirib_bolmadi' : farq === 0 ? 'mos' : 'farq';
  return {
    daraja, daraja_matn: DARAJA[daraja], a: { nom: a.nom, qiymat: av }, b: { nom: b.nom, qiymat: bv }, farq, holat,
    sabab: holat === 'mos' ? null : holat === 'solishtirib_bolmadi'
      ? `${av == null ? a.nom : b.nom} noma'lum — taqqoslanmadi (0 deb olinmaydi).`
      : (farq != null ? (sabab?.(farq) ?? null) : null),
  };
}

// ───────────── obyekt_holat: daraxt jami ↔ yadro jami (R-02, R-03) ─────────────

export type DaraxtJuft = { ustamasiz: number | null; ustamali: number | null } | null | undefined;
export type YadroPaket = { ustamasiz: number | null; ustamali: number | null; qqs_bilan: number | null; ustamasiz_qism: number | null; nk_manba: string | null } | null | undefined;

export const RASMIY_OBYEKT = 'yadro_jami';
const DARAXT_NOM = 'daraxt_jami (daraxt: bolimSummalari, t2_qator_holat, faol smeta)';
const YADRO_NOM = 'yadro_jami (_t2_summa_paket_v1 — rasmiy)';

/** Farq sababi — faqat ma'lum ma'lumotdan (taxmin emas): qaysi qatlam farq qildi va yadro nimani qo'shadi. */
function obyektSabab(o: { daraja: 'ustamasiz' | 'ustamali'; ustamasizMos: boolean; yadro: NonNullable<YadroPaket>; ustamaHolat: string }): string {
  if (o.daraja === 'ustamasiz') {
    return 'Qatorlar to\'plami/summalari farq qiladi: daraxt t2_qator_holat ning faol barg qatorlaridan yig\'iladi, yadro esa o\'z o\'lchovi bo\'yicha '
      + '(F-2: tasdiqlangan aktlar qatorlari; fakt: fakt manbai). Rasmiy — yadro; daraxt faqat bo\'limlarga bo\'lish uchun.';
  }
  const qism = o.yadro.ustamasiz_qism != null && o.yadro.ustamasiz_qism !== 0
    ? ` Yadroda ustamasiz qo'shiladigan qism bor (svod/subpudrat/ustamasiz belgilangan): ${o.yadro.ustamasiz_qism}.` : '';
  const foiz = o.ustamasizMos
    ? 'Ustamasiz teng, demak farq ustama bosqichida: '
    : 'Ustamasiz ham farq qiladi (yuqoridagi qator); ustama bosqichida qo\'shimcha farq: ';
  return `${foiz}daraxt ustamasi obyekt koeffitsienti/podvali (${o.ustamaHolat}), yadro foizi manbasi «${o.yadro.nk_manba ?? 'noma\'lum'}» (shartnoma darajasi).${qism}`;
}

export type ObyektSolishtirish = {
  rasmiy: string; izoh: string;
  olchovlar: Record<'smeta' | 'f2' | 'fakt', { holat: SolishtirishHolat; qatorlar: SolishtirishQator[] }>;
};

/**
 * obyekt_holat ning ikki jamisi (daraxt va yadro) — bitta javobda ikki raqam bo'lsa, ular NOMLANADI va SOLISHTIRILADI.
 * Rasmiy javob — yadro (kesh va ekran jami shu); daraxt — bo'limlarga bo'lish ko'rinishi.
 */
export function obyektSolishtir(daraxt: Partial<Record<'smeta' | 'f2' | 'fakt', DaraxtJuft>>, yadro: Partial<Record<'smeta' | 'f2' | 'fakt', YadroPaket>>, ustamaHolat: string): ObyektSolishtirish {
  const olchovlar = {} as ObyektSolishtirish['olchovlar'];
  for (const k of ['smeta', 'f2', 'fakt'] as const) {
    const d = daraxt[k] ?? null, y = yadro[k] ?? null;
    const us = solishtir('ustamasiz', { nom: DARAXT_NOM, qiymat: d?.ustamasiz }, { nom: YADRO_NOM, qiymat: y?.ustamasiz },
      () => (y ? obyektSabab({ daraja: 'ustamasiz', ustamasizMos: false, yadro: y, ustamaHolat }) : null));
    const ul = solishtir('ustamali', { nom: DARAXT_NOM, qiymat: d?.ustamali }, { nom: YADRO_NOM, qiymat: y?.ustamali },
      () => (y ? obyektSabab({ daraja: 'ustamali', ustamasizMos: us.holat === 'mos', yadro: y, ustamaHolat }) : null));
    const qatorlar = [us, ul];
    const holat: SolishtirishHolat = qatorlar.some((q) => q.holat === 'farq') ? 'farq' : qatorlar.every((q) => q.holat === 'mos') ? 'mos' : 'solishtirib_bolmadi';
    olchovlar[k] = { holat, qatorlar };
  }
  return {
    rasmiy: RASMIY_OBYEKT,
    izoh: 'Rasmiy jami — yadro_jami (_t2_summa_paket_v1; kesh, ekran va hujjatlar shu raqamni beradi). «jami» shu raqamning o\'zi. «daraxt_jami» va «bolimlar» — o\'sha qatorlarning bo\'lim daraxti bo\'yicha bo\'linishi. '
      + 'Farq bo\'lsa: farq = daraxt − yadro (tiyingacha), sababi yozilgan; farq yo\'q bo\'lmaguncha daraxt jamisini rasmiy deb keltirmang.',
    olchovlar,
  };
}

/** I-11: bo'sh ro'yxat va «so'ralmagan» farqlanadi. */
export function bolimlarHolati(daraja: number, tanlanganSoni: number, jamiBolimSoni: number): { holat: 'soralmagan' | 'yoq' | 'bor'; izoh: string } {
  if (daraja === 0) {
    return { holat: 'soralmagan', izoh: `Chuqurlik so'ralmagan (daraja=0): bo'limlar ko'rsatilmadi${jamiBolimSoni ? `, obyektda ${jamiBolimSoni} ta bo'lim bor` : ''}. Ko'rish uchun daraja ≥ 1.` };
  }
  if (tanlanganSoni === 0) return { holat: 'yoq', izoh: 'Bu darajada bo\'lim yo\'q (so\'ralgan, topilmadi).' };
  return { holat: 'bor', izoh: `${tanlanganSoni} ta bo'lim (daraja ≤ ${daraja}).` };
}

// ───────────── shartnoma_svod: svod F-2 ↔ aktma-akt yig'indi (R-01) ─────────────

export type SvodAkt = { akt_id: number; obyekt_id: number | null; raqam: string | null; oy: string | null; hujjat_jami: number | null };
export type AktYadro = { ustamasiz: number | null; ustamali: number | null; qqs_bilan: number | null } | null;
export type NazoratTopilma = { akt_id: number | null; kod: string; holat: string; miqdor: number | null; sabab?: string | null };

export type AktFarq = {
  akt_id: number; raqam: string | null; oy: string | null; obyekt_id: number | null;
  svod_hujjat_jami: number | null; yadro: AktYadro; farq_ustamasiz: number | null;
  almashtirilgan: boolean; nazorat: NazoratTopilma[]; sabab: string[];
};

export type ShartnomaSolishtirish = {
  rasmiy: 'qaror_kutilmoqda';
  qaror: string;
  svod_f2: { qiymat: number | null; daraja: Daraja; daraja_matn: string; manba: string };
  akt_yigindi: { ustamasiz: number | null; ustamali: number | null; qqs_bilan: number | null; aktlar: number; manba: string };
  qatorlar: SolishtirishQator[];
  farqli_aktlar: AktFarq[];
  holat: SolishtirishHolat;
};

const SVOD_NOM = 'svod F-2 (Σ t2_akt.hujjat_jami — tizim yozgan qatorlar yig\'indisi, qog\'oz emas)';
const AKT_NOM = 'aktma-akt yig\'indi (Σ t2_kesh_akt_summa_v1 — yadro)';

/**
 * Bitta shartnoma: svoddagi F-2 (hujjat_jami, ustamasiz) va aktma-akt yadro yig'indisi.
 * Svod faqat ustamasiz darajada solishtiriladi (svodda boshqa daraja yo'q); ustamali va QQS bilan — faqat aktma-akt (yagona manba).
 * Farqli har akt: qancha, almashtirilganmi (tuzatish aktiga), raqam nazorati (reestr/qog'oz) nima topdi.
 */
export function shartnomaSolishtir(aktlar: readonly SvodAkt[], yadro: ReadonlyMap<number, AktYadro>, almashtirilgan: ReadonlySet<number>, nazorat: ReadonlyMap<number, NazoratTopilma[]>): ShartnomaSolishtirish {
  const svodF2 = tiyinYigindi(aktlar.map((a) => a.hujjat_jami));
  const yig = (k: 'ustamasiz' | 'ustamali' | 'qqs_bilan') => tiyinYigindi(aktlar.map((a) => yadro.get(a.akt_id)?.[k] ?? null));
  const aktYig = { ustamasiz: yig('ustamasiz'), ustamali: yig('ustamali'), qqs_bilan: yig('qqs_bilan'), aktlar: aktlar.length, manba: AKT_NOM };
  const farqli: AktFarq[] = [];
  for (const a of aktlar) {
    const y = yadro.get(a.akt_id) ?? null;
    const f = farqSom(a.hujjat_jami, y?.ustamasiz);
    const nz = (nazorat.get(a.akt_id) ?? []).filter((t) => t.holat === 'farq');
    const alm = almashtirilgan.has(a.akt_id);
    if (f === 0 && !nz.length && !alm) continue;
    const sabab: string[] = [];
    if (a.hujjat_jami == null) sabab.push('svodda hujjat_jami yo\'q (noma\'lum, 0 emas)');
    if (y == null || y.ustamasiz == null) sabab.push('yadro akt summasini qaytarmadi');
    if (f != null && f !== 0) sabab.push(`hujjat_jami yadro ustamasizidan ${f} so'm farq qiladi (hujjat_jami eskirgan yoki qatorlar keyin o'zgargan)`);
    if (alm) sabab.push('akt tuzatish akti bilan almashtirilgan: svod uni hamon tasdiqlangan deb qo\'shadi, raqam nazorati faol hisoblamaydi');
    for (const t of nz) sabab.push(`raqam nazorati: ${t.kod}${t.miqdor != null ? ` (${t.miqdor})` : ''}${t.sabab ? ` — ${t.sabab}` : ''}`);
    farqli.push({ akt_id: a.akt_id, raqam: a.raqam, oy: a.oy, obyekt_id: a.obyekt_id, svod_hujjat_jami: a.hujjat_jami, yadro: y, farq_ustamasiz: f, almashtirilgan: alm, nazorat: nz, sabab });
  }
  const q = solishtir('ustamasiz', { nom: SVOD_NOM, qiymat: svodF2 }, { nom: AKT_NOM, qiymat: aktYig.ustamasiz },
    (f) => `farq ${f} so'm — ${farqli.filter((x) => x.farq_ustamasiz != null && x.farq_ustamasiz !== 0).length} ta aktda (farqli_aktlar).`);
  const holat: SolishtirishHolat = q.holat === 'farq' || farqli.some((x) => x.nazorat.length || x.almashtirilgan) ? 'farq' : q.holat;
  return {
    rasmiy: 'qaror_kutilmoqda',
    qaror: 'Svod va aktlar farq qilganda qaysi jami rasmiy — egasi qarori (R-01; taklif: imzolangan qog\'oz/reestr). Hozircha ikkalasi nomi va darajasi bilan, farq aktma-akt.',
    svod_f2: { qiymat: svodF2, daraja: 'ustamasiz', daraja_matn: DARAJA.ustamasiz, manba: SVOD_NOM },
    akt_yigindi: aktYig, qatorlar: [q], farqli_aktlar: farqli, holat,
  };
}

/** shartnoma_svod javobidagi har pul maydonining darajasi (R-06). */
export const SVOD_DARAJALAR = {
  jami_nds_bilan: DARAJA.qqs_bilan,
  'ds[].jami_nds_bilan': DARAJA.qqs_bilan,
  'f2[].hujjat_jami': `${DARAJA.ustamasiz} — t2_akt.hujjat_jami (tizim yozgan qatorlar yig'indisi; imzolangan qog'oz emas)`,
  'f3[].sotuv_summa': DARAJA.qqs_bilan,
  'f3[].bajarilgan_f2_summa': `${DARAJA.ustamasiz} — F-3 ga bog'langan F-2 lar (t2_forma3.bajarilgan_f2_summa = yadro ustamasiz)`,
  'tolovlar[].summa': `${DARAJA.qqs_bilan} — to'lov (lib/nakopitelniy-svod: F-3/to'lov/shartnoma QQS bilan)`,
} as const;
