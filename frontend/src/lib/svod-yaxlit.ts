/**
 * Svod yaxlit bo'limlari (egasi 2026-10-27, migratsiya 20261113500000_t2_svod_yaxlit_v1): svoddagi «письмо
 * заказчика» / ekspertiza yaxlit summalariga ustama HISOBLANMAYDI. Server (`t2_obyekt_nakrutka_v1`) belgili bo'lim
 * avlodlarini kategoriyalardan chiqaradi; svod summasi (QQS bilan) НДС dan keyin aynan qo'shiladi, ИТОГО-4 ga uning
 * QQS siz qismi (egasi 2026-10-30; SQL `t2_nakrutka_yaxlit_qosh_v2`, 20261116000000).
 *
 * Bu fayl — o'sha qadamning JS oynasi (SQL bilan tiyingacha bir xil), yangi formula emas.
 * Ekran/eksportlar shu yerdagi yordamchilardan foydalanadi:
 *  - `yaxlitQatorIdlari` — belgili bo'lim va uning barcha avlodlari (qator darajasida ustama qo'llanmaydi);
 *  - `svodYaxlitQqs` / `bolimQqsBilan` — yaxlit summa QQS BILAN (svodda НДС dan keyin, yakuniy — egasi 2026-10-30).
 * Hisob qadami yadroda (`lib/hisob-yadro/yaxlit-svod.ts`).
 */
import { f2YaxlitdanChiqadi, katJami, kesimNomalumBilan, kesimYigish, yaxlit2 as r2, yaxlitKOplate, yaxlitKorinish, yaxlitQoldiqF2, type Kesim, type YaxlitIdlar } from './hisob-yadro';

export type SvodYaxlitBolim = {
  id: number; qator_id: number; nom: string | null;
  svod_summa: number | null; qqs_stavka: number | null;
  /** Ustamaga kirmaydigan summa, QQS siz. */
  qqssiz: number;
  /** Bo'lim barglarining smetadagi to'g'ri xarajati (ustamasiz). */
  barglar: number;
  asos: 'svod' | 'barglar';
  dalil: Record<string, unknown>;
  /** Bo'lim turi (server `t2_svod_yaxlit.turi`); berilmagan eski javob — 'svod'. */
  turi?: 'svod' | 'subpudrat' | 'ustamasiz' | null;
};
export type SvodYaxlit = { qqssiz: number; barglar: number; summasiz: number; bolimlar: SvodYaxlitBolim[] };

/** Eksport hujjatlaridagi yashirin kategoriya ustuniga yaxlit qatorlar uchun yoziladigan belgi — SUMIF ga kirmaydi. */
export const YAXLIT_KAT = 'СВОД';
/** Eksport podvalidagi alohida qator nomi. */
export const YAXLIT_PODVAL_NOM = 'Разделы по своду целой суммой (с НДС; без накладных расходов, НДС не начисляется повторно)';
/** Eksport izohi (qator darajasi). */
export const YAXLIT_IZOH = 'Разделы, принятые по своду (письмо заказчика / экспертиза) целой суммой: накладные и прочие расходы на их строки НЕ начисляются; сумма свода указана С НДС и является итоговой — в расчете стоимости к оплате она учтена одной строкой «Разделы по своду целой суммой (с НДС)» после НДС, без повторного начисления НДС; по строкам раздела сумма распределена так, что итог раздела равен сумме свода.';

/**
 * Bo'lim yaxlit summasi QQS BILAN (egasi 2026-10-30: svodda yaxlit qator НДС dan keyin — summa yakuniy): svod summasi
 * kiritilgan bo'lsa — aynan o'zi; aks holda (sof tarkib) QQS siz × (1 + QQS). Stavka noma'lum — null.
 */
export function bolimQqsBilan(b: Pick<SvodYaxlitBolim, 'svod_summa' | 'qqssiz'>, ndsFoiz: number | null | undefined): number | null {
  return b.svod_summa != null ? r2(Number(b.svod_summa)) : yaxlitKOplate(Number(b.qqssiz), ndsFoiz);
}

/** Obyekt yaxlit svodi: QQS bilan (aynan, bo'limlar yig'indisi) va QQS siz (ko'rsatish). */
export function svodYaxlitQqs(svod: SvodYaxlit | null | undefined, ndsFoiz: number | null | undefined): { qqsBilan: number; qqssiz: number } | null {
  if (!svod?.bolimlar?.length) return null;
  let qqsBilan = 0;
  for (const b of svod.bolimlar) { const x = bolimQqsBilan(b, ndsFoiz); if (x == null) return null; qqsBilan += x; }
  return { qqsBilan: r2(qqsBilan), qqssiz: r2(svod.qqssiz) };
}

/** Server svod xulosasi → kesim yaxlit qismi (svod summasi bor bo'limlar QQS bilan aynan ajratiladi). */
export function svodKesimYaxlit(svod: SvodYaxlit): { qqssiz: number; barglar: number; svodQqsBilan: number; svodQqssiz: number } {
  let svodQqsBilan = 0, svodQqssiz = 0;
  for (const b of svod.bolimlar ?? []) if (b.svod_summa != null) { svodQqsBilan += Number(b.svod_summa); svodQqssiz += Number(b.qqssiz); }
  return { qqssiz: svod.qqssiz, barglar: svod.barglar, svodQqsBilan: r2(svodQqsBilan), svodQqssiz: r2(svodQqssiz) };
}
/** Server javobidan ustama kaskadi uchun kategoriya summalari: belgi bo'lsa `cats_kaskad`, aks holda `cats`. */
export function kaskadCats<C>(r: { cats?: C; cats_kaskad?: C; svod_yaxlit?: SvodYaxlit | null }): C | undefined {
  return r.svod_yaxlit && r.cats_kaskad ? r.cats_kaskad : r.cats;
}

/**
 * Belgili bo'limlar (svod_yaxlit.bolimlar[].qator_id) va ularning BARCHA avlodlari (ota_id bo'yicha) — server
 * `t2_svod_yaxlit_obyekt_v1` dagi rekursiya bilan bir xil to'plam. Belgi yo'q — bo'sh to'plam.
 * `toliq` - turi «svod» bo'lmagan belgidagilar: F-2 da mehnat (ЧЕЛ/МАШ) istisnosi ularga tegmaydi (server `b.turi = 'svod'`; ichma-ich belgida kichik id hal qiladi).
 */
export function yaxlitQatorIdlari(qatorlar: Iterable<{ id: number; ota_id?: number | null }>, svod: SvodYaxlit | null | undefined): Set<number> & YaxlitIdlar {
  const toliq = new Set<number>(), out = Object.assign(new Set<number>(), { toliq });
  if (!svod?.bolimlar?.length) return out;
  const bolalar = new Map<number, number[]>();
  for (const q of qatorlar) {
    if (q.ota_id == null) continue;
    const b = bolalar.get(q.ota_id);
    if (b) b.push(q.id); else bolalar.set(q.ota_id, [q.id]);
  }
  for (const belgi of [...svod.bolimlar].sort((x, y) => x.id - y.id)) {
    const navbat = [belgi.qator_id];
    while (navbat.length) {
      const id = navbat.pop()!;
      if (out.has(id)) continue;
      out.add(id);
      if ((belgi.turi ?? 'svod') !== 'svod') toliq.add(id);
      for (const c of bolalar.get(id) ?? []) navbat.push(c);
    }
  }
  return out;
}

/**
 * F-2 akti (yoki storno bloki) uchun ustamasiz qatorlar (SQL `_t2_summa_agg_v1`, 20270303150300). `hujjatQoidasi`: foizi imzolangan faylning o'z
 * podvalidan olingan blokda «svod» bo'limi qatorlari oddiy kategoriya, faqat «ustamasiz» va subpudrat bo'limlari ustamasiz qoladi. Aks holda avvalgi to'plam.
 * Ichma-ich belgida server kabi eng birinchi (kichik id) belgi hal qiladi.
 */
export function yaxlitQatorIdlariAkt(qatorlar: ReadonlyArray<{ id: number; ota_id?: number | null }>, svod: SvodYaxlit | null | undefined, hujjatQoidasi: boolean): Set<number> & YaxlitIdlar {
  if (!hujjatQoidasi || !svod) return yaxlitQatorIdlari(qatorlar, svod);
  const toliq = new Set<number>(), out = Object.assign(new Set<number>(), { toliq }), olingan = new Set<number>();
  for (const b of [...svod.bolimlar].sort((x, y) => x.id - y.id)) {
    for (const id of yaxlitQatorIdlari(qatorlar, { ...svod, bolimlar: [b] })) {
      if (olingan.has(id)) continue;
      olingan.add(id);
      if ((b.turi ?? 'svod') !== 'svod') { out.add(id); toliq.add(id); }
    }
  }
  return out;
}

/**
 * Hujjat modelidagi bo'lim (svod) barglari: model qatorlarida `id` — t2_qator.id, `bolalar` — model indekslari.
 * `qatorId` li ИТОГО yoki ish (bl) qatoridan pastga barcha barglar (tur 'barg'). Topilmasa — null.
 */
export function bolimBarglari<T extends { id: number; tur: string; bolalar: readonly number[] }>(qatorlar: readonly T[], qatorId: number): number[] | null {
  const i = qatorlar.findIndex((q) => q.id === qatorId && (q.tur === 'itogo' || q.tur === 'bl'));
  if (i < 0) return null;
  const out: number[] = [];
  const w = (k: number) => { const q = qatorlar[k]; if (q.tur === 'barg') out.push(k); else q.bolalar.forEach(w); };
  qatorlar[i].bolalar.forEach(w);
  return out;
}

/** Daraxtda bo'lim (svod) avlodlari bo'yicha barg summalari jami (smeta va fakt to'liq bo'lim bo'yicha — filtrsiz). */
export function bolimJamilari(
  qatorlar: ReadonlyArray<{ id: number; ota_id?: number | null; tur?: string | null; hajm?: number | null; narx?: number | null }>,
  faktHajm: (id: number) => number | null, svod: SvodYaxlit | null | undefined,
  /** Qator fakt summasi (QQS siz) — berilsa hajm × narx o'rniga shu (masalan F2 narxidagi fakt, `faktSummaF2Narxda`). null — noma'lum. */
  faktSumma?: (id: number, narx: number) => number | null,
): Map<number, { qqssiz: number; svodSumma: number | null; smeta: number; fakt: number; faktNomalum: number; smetaNomalum: number }> {
  const out = new Map<number, { qqssiz: number; svodSumma: number | null; smeta: number; fakt: number; faktNomalum: number; smetaNomalum: number }>();
  for (const b of svod?.bolimlar ?? []) {
    const ids = yaxlitQatorIdlari(qatorlar, { ...svod!, bolimlar: [b] });
    let smeta = 0, fakt = 0, faktNomalum = 0, smetaNomalum = 0;
    const bolasi = new Set(qatorlar.filter((q) => q.ota_id != null).map((q) => q.ota_id as number));
    for (const q of qatorlar) {
      if (!ids.has(q.id) || bolasi.has(q.id) || q.narx == null) continue;
      // Hajm noma'lum (null) — smeta summasi noma'lum: 0 deb yig'ilmaydi, soni smetaNomalum da (narx ma'lum, hajm yo'q).
      if (q.hajm == null) smetaNomalum++; else smeta += q.hajm * q.narx;
      // Fakt noma'lum — 0 emas: faqat ma'lum qatorlar yig'iladi, noma'lumlar soni qaytariladi (diqqat uchun).
      const fh = faktHajm(q.id);
      const fs = fh == null ? null : faktSumma ? faktSumma(q.id, q.narx) : fh * q.narx;
      if (fs == null) faktNomalum++; else fakt += fs;
    }
    out.set(Number(b.qator_id), { qqssiz: Number(b.qqssiz), svodSumma: b.svod_summa == null ? null : Number(b.svod_summa), smeta: r2(smeta), fakt: r2(fakt), faktNomalum, smetaNomalum });
  }
  return out;
}
/**
 * SVOD BO'LIMIDA FAKT — YAGONA QOIDA (egasi: «F-2 bor qatorda fakt F-2 narxida»; server _t2_summa_agg_v1('fakt') bilan aynan):
 * fakt F-2 bilan BIR XIL usulda — ЧЕЛ/МАШ oddiy kategoriya (ustama kaskadi), qolgan svod qatorlari to'g'ri narx × (1+QQS);
 * fakt svod summasiga TAQSIMLANMAYDI (eski «svod × fakt / smeta» bekor). Barcha sahifa/eksport/AI/MCP shu opsiyalardan foydalanadi.
 */
export const SVOD_FAKT_REJIMI = { masshtab: false, f2: true } as const;
export function svodFaktKesimi<T>(
  daraxt: ReadonlyArray<{ id: number; ota_id?: number | null }>, barglar: readonly T[],
  f: Parameters<typeof svodKorinishKesimi<T>>[2], svod: SvodYaxlit | null | undefined,
  o: Omit<NonNullable<Parameters<typeof svodKorinishKesimi<T>>[4]>, 'masshtab' | 'f2' | 'qoldiqF2'> = {},
): Kesim {
  return svodKorinishKesimi(daraxt, barglar, f, svod, { ...o, ...SVOD_FAKT_REJIMI });
}
/**
 * SVOD BO'LIMI QOLDIG'I (QQS siz) = smeta (yaxlit) − fakt: fakt bo'lim barglari bo'yicha to'g'ri narxda (taqsimsiz, svodFaktKesimi
 * bilan bir qoida); noma'lum fakt yig'ilmaydi (alohida son). Yaxlit noma'lum — null.
 */
export function svodQoldigi(yaxlitQqssiz: number | null | undefined, faktJami: number | null | undefined): number | null {
  return yaxlitQqssiz == null || !Number.isFinite(yaxlitQqssiz) || faktJami == null || !Number.isFinite(faktJami) ? null : r2(yaxlitQqssiz - faktJami);
}
/**
 * EKRAN kesimi (eksport bilan bir model, egasi qoidasi): oddiy barglar — kategoriya kesimi; svod bo'limi barglari —
 * bo'lim bo'yicha `yaxlit × (ko'rinish / smeta)` (smeta ko'rinishida yaxlitning o'zi), QQS bilan svod summasi bo'lsa —
 * u ham shu ulushda (aynan). `masshtab: false` — F2 kabi aynan olinadigan ko'rinish (QQS bilan = ×(1+QQS)).
 * Noma'lum qatorlar (null) yig'ilmaydi. `jami` berilsa — farq kat noma'lum qismga (taxminiy).
 */
export function svodKorinishKesimi<T>(
  daraxt: ReadonlyArray<{ id: number; ota_id?: number | null }>, barglar: readonly T[],
  f: { id: (x: T) => number | null | undefined; kat: (x: T) => string | null | undefined; summa: (x: T) => number | null | undefined; smeta: (x: T) => number | null | undefined },
  svod: SvodYaxlit | null | undefined, o: { jami?: number | null; masshtab?: boolean; bolimSmeta?: ReadonlyMap<number, number> | null; qoldiqF2?: (x: T) => number | null | undefined; f2?: boolean } = {},
): Kesim {
  // `bolimSmeta` (bo'lim qator_id → BUTUN bo'lim smetasi): barglar bo'limning bir qismi bo'lsa (ichki bo'lim kesimi),
  // ulush butun bo'lim smetasiga nisbatan olinadi — aks holda qism butun yaxlitni ko'rsatardi.
  const bolimOf = new Map<number, SvodYaxlitBolim>();
  for (const b of svod?.bolimlar ?? []) for (const id of yaxlitQatorIdlari(daraxt, { ...svod!, bolimlar: [b] })) bolimOf.set(id, b);
  // `f2` (tasdiqlangan F2 ko'rinishi): bo'lim ichidagi ЧЕЛ / МАШ qatorlari yaxlit emas — oddiy kategoriya (server agg bilan aynan).
  const yaxlitda = (x: T) => { const id = f.id(x); const b = id == null ? undefined : bolimOf.get(id); return !!b && !(o.f2 && (b.turi ?? 'svod') === 'svod' && f2YaxlitdanChiqadi(f.kat(x))); };
  const oddiy = barglar.filter((x) => !yaxlitda(x));
  const k = kesimYigish(oddiy, f.kat, f.summa);
  // `qoldiqF2` (F2 qoldig'i ko'rinishi): svod bo'limida qoldiq = yaxlit (shu qism ulushi) − F2 AYNAN (F2 masshtablanmaydi).
  const agg = new Map<SvodYaxlitBolim, { sm: number; kr: number; f2: number }>();
  for (const x of barglar) {
    const id = f.id(x); const b = id == null || !yaxlitda(x) ? undefined : bolimOf.get(id);
    if (!b) continue;
    const a = agg.get(b) ?? { sm: 0, kr: 0, f2: 0 }; agg.set(b, a);
    const f2 = o.qoldiqF2?.(x); if (f2 != null && Number.isFinite(f2)) a.f2 += f2;
    const s = f.smeta(x), v = f.summa(x);
    if (s != null && Number.isFinite(s)) a.sm += s;
    if (v == null || !Number.isFinite(v)) k.summasizSoni++; else a.kr += v;
  }
  if (agg.size) {
    let qqssiz = 0, barg = 0, svQ = 0, svS = 0;
    for (const [b, a] of agg) {
      const toliq = o.bolimSmeta?.get(Number(b.qator_id));
      const qism = a.sm;
      if (toliq != null && Number.isFinite(toliq)) a.sm = toliq;
      barg += a.kr;
      if (o.qoldiqF2) {
        const lump = yaxlitKorinish(Number(b.qqssiz), a.sm, qism) ?? Number(b.qqssiz);
        const s = yaxlitQoldiqF2(lump, a.f2) as number;
        qqssiz += s;
        // QQS bilan: svod (shu qism) − F2 × (1 + QQS) — F2 aynan.
        const sv = b.svod_summa == null ? null : yaxlitKorinish(Number(b.svod_summa), a.sm, qism);
        const f2q = yaxlitKOplate(a.f2, b.qqs_stavka);
        if (sv != null && f2q != null) { svQ += r2(sv - f2q); svS += s; }
        continue;
      }
      const s = o.masshtab === false ? r2(a.kr) : yaxlitKorinish(Number(b.qqssiz), a.sm, a.kr) ?? r2(a.kr);
      qqssiz += s;
      if (o.masshtab !== false && b.svod_summa != null) { const q = yaxlitKorinish(Number(b.svod_summa), a.sm, a.kr); if (q != null) { svQ += q; svS += s; } }
    }
    k.yaxlit = { qqssiz: r2(qqssiz), barglar: r2(barg), svodQqsBilan: r2(svQ), svodQqssiz: r2(svS) };
  }
  if (o.jami == null) return k;
  const bor = katJami(k.summalar) + k.nomalum + (k.yaxlit?.barglar ?? 0);
  return kesimNomalumBilan(k, o.jami - bor);
}