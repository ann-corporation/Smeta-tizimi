/**
 * Ombor kirimi importining sifat tahlili (WP-08). Sof funksiyalar; pul hisoblanmaydi (narx faqat bor/yo'qligi tekshiriladi).
 * Hech bir qator jim tashlanmaydi: har biri yoziladi / kutish navbatiga / takror / rad (sababi bilan) holatlaridan biriga tushadi.
 */
import { bugunToshkent } from '../aosr-sana';
import { lugatKalit, lugatMosla, type Nomzod } from '../ombor-moslash/lugat';
import { nomKaliti } from '../ombor-moslash/moslash';
import { asosiyMiqdor, birlikKoef, birlikNormal, materialBirliklari } from './birlik';
import type {
  BalansNatija, BalansNomoslik, BalansQator, BirlikLugati, BirlikNizo, EhtimoliyTakrorGuruh, EskirganHujjat, EskirishSignali, HarakatBalans,
  HisobotlanganQoldiq, Hujjat, ImportQator, ImportReja, KalitTuri, KontragentTakror, KontragentYozuv, NavbatSabab, QatorNatija, SifatHisobot, TahlilKontekst,
} from './turlar';

const toza = (v: unknown): string | null => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; return s || null; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const kunISO = (s: string | null | undefined): string | null => { const x = toza(s)?.slice(0, 10) ?? null; return x && ISO.test(x) ? x : null; };
const kunFarqi = (dan: string, gacha: string): number => Math.round((Date.parse(gacha + 'T00:00:00Z') - Date.parse(dan + 'T00:00:00Z')) / 86_400_000);

/** STIR: faqat raqamlar. 9 xonali (yuridik) yoki 14 xonali (JShShIR) to'g'ri; boshqasi xato. */
export function stirNormal(s: string | null | undefined): { stir: string | null; xato: boolean } {
  const r = String(s ?? '').replace(/\D+/g, '');
  if (!r) return { stir: null, xato: false };
  return { stir: r, xato: r.length !== 9 && r.length !== 14 };
}

/**
 * Import kaliti. Hujjat raqami + qator raqami bo'lsa — mustahkam (`hujjat`). Aks holda sana|nom|birlik|miqdor|yetkazuvchi (`zaif`):
 * zaif kalit bir kunda ikki haqiqiy yetkazishda to'qnashadi, shuning uchun to'qnashuvlar `importReja` da tartib raqami bilan ajratiladi.
 */
export function importKalit(q: ImportQator): { kalit: string; tur: KalitTuri } | null {
  const h = toza(q.hujjat_raqam);
  if (h && q.qator_no != null && Number.isFinite(q.qator_no)) return { kalit: `h:${h.toLowerCase()}#${q.qator_no}`, tur: 'hujjat' };
  const nomi = toza(q.nomi), sana = kunISO(q.sana);
  if (!nomi || !sana || q.miqdor == null) return null;
  return { kalit: `z:${sana}|${nomKaliti(nomi)}|${birlikNormal(q.birligi) ?? toza(q.birligi) ?? ''}|${q.miqdor}|${lugatKalit(toza(q.kontragent) ?? '', 'kontragent')}`, tur: 'zaif' };
}

type KHolat = { holat: 'topildi'; nomi: string; sabab: 'stir' | 'nom' } | { holat: 'yoq' | 'nomalum' | 'noaniq' | 'stir_nizo' | 'stir_xato' };

/** Yetkazuvchini mavjud ro'yxatga bog'laydi. Yangi yetkazuvchi YARATILMAYDI: topilmasa navbat. */
export function kontragentTopish(q: ImportQator, royxat: readonly KontragentYozuv[], sin: TahlilKontekst['sinonimlar']): KHolat {
  const nom = toza(q.kontragent);
  const { stir, xato } = stirNormal(q.stir);
  if (xato) return { holat: 'stir_xato' };
  if (stir) {
    const bir = royxat.filter((k) => stirNormal(k.stir).stir === stir);
    if (bir.length) {
      const kanon = new Set(bir.map((k) => lugatKalit(k.nomi, 'kontragent')));
      return kanon.size === 1 ? { holat: 'topildi', nomi: bir[0].nomi, sabab: 'stir' } : { holat: 'noaniq' };
    }
  }
  if (!nom) return stir ? { holat: 'nomalum' } : { holat: 'yoq' };
  const nomzod: Nomzod[] = royxat.map((k) => ({ nomi: k.nomi, birligi: null, manba: 'katalog', soni: 1, oxirgi_sana: null }));
  const r = lugatMosla({ nomi: nom }, nomzod, sin, 'kontragent');
  if (r.holat === 'avto' && r.tanlangan) {
    const rek = royxat.find((k) => k.nomi === r.tanlangan!.nomi);
    const rs = stirNormal(rek?.stir).stir;
    if (stir && rs && rs !== stir) return { holat: 'stir_nizo' };
    return { holat: 'topildi', nomi: r.tanlangan.nomi, sabab: 'nom' };
  }
  return r.holat === 'tanlash' ? { holat: 'noaniq' } : { holat: 'nomalum' };
}

const KHOLAT_SABAB: Record<string, NavbatSabab> = { yoq: 'KONTRAGENT_YOQ', nomalum: 'KONTRAGENT_NOMALUM', noaniq: 'KONTRAGENT_NOANIQ', stir_nizo: 'STIR_NIZO', stir_xato: 'STIR_XATO' };

/** Faylni tahlil qiladi: har qatorga holat va sabab. Hech narsa yozmaydi. */
export function importReja(qatorlar: readonly ImportQator[], ctx: TahlilKontekst): ImportReja {
  const lugat: BirlikLugati | undefined = ctx.birlik_lugati;
  const mb = materialBirliklari(qatorlar.map((q, indeks) => ({ indeks, nomi: toza(q.nomi), birligi: q.birligi })), lugat);
  const nizolar = [...mb.values()].map((m) => m.nizo).filter((x): x is BirlikNizo => !!x);
  const nizoQator = new Set(nizolar.flatMap((n) => n.qatorlar));
  const sanoq = new Map<string, number>();
  const guruh = new Map<string, number[]>();
  const natija: QatorNatija[] = qatorlar.map((q, indeks) => {
    const b: QatorNatija = { indeks, qator: q, kalit: null, kalit_turi: null, holat: 'yoziladi', sabablar: [], rad_sabab: null, asosiy_birlik: null, asosiy_miqdor: null, kontragent_nomi: null };
    const rad = (s: NonNullable<QatorNatija['rad_sabab']>) => ({ ...b, holat: 'rad' as const, rad_sabab: s });
    if (!toza(q.nomi)) return rad('NOM_YOQ');
    if (q.miqdor == null || !Number.isFinite(q.miqdor)) return rad('MIQDOR_YOQ');
    if (q.miqdor < 0) return rad('MIQDOR_MANFIY');
    if (!kunISO(q.sana)) return rad('SANA_YOQ');
    const k = importKalit(q)!;
    let kalit = k.kalit;
    if (k.tur === 'zaif') {
      const n = (sanoq.get(kalit) ?? 0) + 1; sanoq.set(kalit, n);
      (guruh.get(kalit) ?? guruh.set(kalit, []).get(kalit)!).push(indeks);
      kalit = `${kalit}#${n}`;
    }
    b.kalit = kalit; b.kalit_turi = k.tur;
    if (ctx.mavjud_kalitlar.has(kalit)) return { ...b, holat: 'takror' };
    const s: NavbatSabab[] = [];
    if (q.narx == null) s.push('NARX_YOQ');
    if (!toza(q.obyekt)) s.push('OBYEKT_YOQ');
<<<<<<< HEAD
    const kh = kontragentTopish(q, ctx.kontragentlar, ctx.sinonimlar);
    if (kh.holat === 'topildi') b.kontragent_nomi = kh.nomi; else s.push(KHOLAT_SABAB[kh.holat]);
=======
    if (ctx.kontragent_tekshir !== false) {
      const kh = kontragentTopish(q, ctx.kontragentlar, ctx.sinonimlar);
      if (kh.holat === 'topildi') b.kontragent_nomi = kh.nomi; else s.push(KHOLAT_SABAB[kh.holat]);
    }
>>>>>>> origin/main
    const m = mb.get(nomKaliti(toza(q.nomi)!));
    const kod = birlikNormal(q.birligi);
    if (!kod) s.push('BIRLIK_NOMALUM');
    else if (nizoQator.has(indeks)) s.push('BIRLIK_NIZO');
    else { b.asosiy_birlik = m?.asosiy ?? null; b.asosiy_miqdor = asosiyMiqdor(q.miqdor, q.birligi, m, lugat); }
    b.sabablar = s;
    // narx/obyekt yo'qligi yozishga to'sqinlik qilmaydi (null saqlanadi); qolganlari yechilguncha kutadi
    b.holat = s.some((x) => x !== 'NARX_YOQ' && x !== 'OBYEKT_YOQ') ? 'kutish' : 'yoziladi';
    return b;
  });
  const takrorlar: EhtimoliyTakrorGuruh[] = [];
  for (const [kalit, idx] of guruh) if (idx.length > 1) {
    takrorlar.push({ kalit, indekslar: idx });
    for (const i of idx.slice(1)) if (natija[i].holat !== 'takror') natija[i].sabablar.push('EHTIMOLIY_TAKROR');
  }
  const sana = (h: QatorNatija['holat']) => natija.filter((x) => x.holat === h).length;
  return { qatorlar: natija, jami: natija.length, yoziladi: sana('yoziladi'), kutish: sana('kutish'), takror: sana('takror'), rad: sana('rad'), birlik_nizolari: nizolar, ehtimoliy_takrorlar: takrorlar };
}

/** Narxsiz / obyektsiz ulush (maqsad < 5 %). Asos — takror va rad bo'lmagan qatorlar. Navbat sabablari sanalgan. */
export function sifatHisobot(r: ImportReja, chegara = 0.05): SifatHisobot {
  const asos = r.qatorlar.filter((x) => x.holat === 'yoziladi' || x.holat === 'kutish');
  const narx = asos.filter((x) => x.sabablar.includes('NARX_YOQ')).length;
  const oby = asos.filter((x) => x.sabablar.includes('OBYEKT_YOQ')).length;
  const ikki = asos.filter((x) => x.sabablar.includes('NARX_YOQ') && x.sabablar.includes('OBYEKT_YOQ')).length;
  const kamida = narx + oby - ikki;
  const u = (n: number) => (asos.length ? n / asos.length : 0);
  const soni: SifatHisobot['navbat_sabab_soni'] = {};
  for (const x of r.qatorlar) for (const s of x.sabablar) soni[s] = (soni[s] ?? 0) + 1;
  return {
    asos: asos.length, narxsiz: narx, obyektsiz: oby, ikkalasi_yoq: ikki, kamida_biri: kamida,
    narxsiz_ulush: u(narx), obyektsiz_ulush: u(oby), kamida_biri_ulush: u(kamida), chegara,
    maqsadda: asos.length > 0 && u(narx) < chegara && u(oby) < chegara, navbat_sabab_soni: soni,
  };
}

const teng = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Qoldiq = kirim − chiqim (material bo'yicha, bitta birlikda). `korsatilgan` — serverdagi/hisobotdagi qoldiq: mos kelmasa nomoslik.
 * Aylantirib bo'lmaydigan birlik `birlik_nizolari` ga tushadi, qoldiqqa 0 bilan qo'shilmaydi.
 */
export function balansTekshir(h: readonly HarakatBalans[], korsatilgan: readonly HisobotlanganQoldiq[] = [], lugat?: BirlikLugati): BalansNatija {
  const mb = materialBirliklari(h.map((x, indeks) => ({ indeks, nomi: toza(x.nomi), birligi: x.birligi })), lugat);
  const agg = new Map<string, BalansQator>();
  const nomi0 = new Map<string, string>();
  h.forEach((x) => {
    const n = toza(x.nomi); if (!n || x.miqdor == null) return;
    const kal = nomKaliti(n); const m = mb.get(kal);
    const miq = asosiyMiqdor(x.miqdor, x.birligi, m, lugat);
    if (miq == null || !m?.asosiy) return;
    if (!nomi0.has(kal)) nomi0.set(kal, n);
    const a = agg.get(kal) ?? agg.set(kal, { kalit: kal, nomi: n, birligi: m.asosiy, kirim: 0, chiqim: 0, qoldiq: 0 }).get(kal)!;
    if (x.operatsiya === 'prixod') a.kirim += miq; else a.chiqim += miq;
    a.qoldiq = a.kirim - a.chiqim;
  });
  const qatorlar = [...agg.values()].sort((a, b) => a.nomi.localeCompare(b.nomi));
  const nom: BalansNomoslik[] = [];
  const kor = new Map<string, number>();
  for (const k of korsatilgan) {
    const kal = nomKaliti(k.nomi); const m = mb.get(kal);
    const kod = birlikNormal(k.birligi);
    const koef = m?.asosiy && kod ? birlikKoef(kod, m.asosiy, kal, lugat) : null;
    if (koef != null) kor.set(kal, (kor.get(kal) ?? 0) + k.qoldiq * koef);
  }
  for (const q of qatorlar) {
    const k = kor.get(q.kalit);
    if (korsatilgan.length && k === undefined) nom.push({ kalit: q.kalit, nomi: q.nomi, birligi: q.birligi, hisoblangan: q.qoldiq, korsatilgan: null, farq: null, sabab: 'KORSATILMAGAN' });
    else if (k !== undefined && !teng(k, q.qoldiq)) nom.push({ kalit: q.kalit, nomi: q.nomi, birligi: q.birligi, hisoblangan: q.qoldiq, korsatilgan: k, farq: k - q.qoldiq, sabab: 'FARQ' });
    else if (q.qoldiq < 0 && !teng(q.qoldiq, 0)) nom.push({ kalit: q.kalit, nomi: q.nomi, birligi: q.birligi, hisoblangan: q.qoldiq, korsatilgan: k ?? null, farq: null, sabab: 'MANFIY' });
  }
  const nizolar = [...mb.values()].map((m) => m.nizo).filter((x): x is BirlikNizo => !!x);
  return { qatorlar, nomosliklar: nom, birlik_nizolari: nizolar, mos: nom.length === 0 && nizolar.length === 0 };
}

/** Yetkazuvchilar ro'yxatida STIR bo'yicha takrorlar (T-09): bir STIR — bir necha nom; bir nom — bir necha STIR; noto'g'ri uzunlik. */
export function kontragentTakrorlari(royxat: readonly KontragentYozuv[]): KontragentTakror[] {
  const out: KontragentTakror[] = [];
  const stirGuruh = new Map<string, KontragentYozuv[]>(), nomGuruh = new Map<string, KontragentYozuv[]>();
  for (const k of royxat) {
    const { stir, xato } = stirNormal(k.stir);
    if (xato) out.push({ tur: 'STIR_XATO', kalit: stir!, nomlar: [k.nomi], idlar: k.id != null ? [k.id] : [] });
    if (stir && !xato) (stirGuruh.get(stir) ?? stirGuruh.set(stir, []).get(stir)!).push(k);
    const nk = lugatKalit(k.nomi, 'kontragent');
    if (nk) (nomGuruh.get(nk) ?? nomGuruh.set(nk, []).get(nk)!).push(k);
  }
  const idlar = (g: KontragentYozuv[]) => g.flatMap((k) => (k.id != null ? [k.id] : []));
  for (const [stir, g] of stirGuruh) if (g.length > 1) out.push({ tur: 'STIR_BIR_NECHA_NOM', kalit: stir, nomlar: g.map((k) => k.nomi), idlar: idlar(g) });
  for (const [nk, g] of nomGuruh) {
    const st = new Set(g.map((k) => stirNormal(k.stir).stir).filter((s): s is string => !!s));
    if (st.size > 1) out.push({ tur: 'NOM_BIR_NECHA_STIR', kalit: nk, nomlar: g.map((k) => k.nomi), idlar: idlar(g) });
  }
  return out;
}

/** T-17: oxirgi yozuv va provodkasiz hujjatlar `kun_chegarasi` (7) kundan eski bo'lsa signal. Bugun — Toshkent sanasi. */
export function eskirishSignali(oxirgiYozuvSana: string | null, hujjatlar: readonly Hujjat[], bugun: string = bugunToshkent(), kunChegarasi = 7): EskirishSignali {
  const ox = kunISO(oxirgiYozuvSana);
  const oxKun = ox ? kunFarqi(ox, bugun) : null;
  const eski: EskirganHujjat[] = [];
  for (const h of hujjatlar) {
    const s = kunISO(h.sana);
    if (h.provodka === true || !s) continue;
    const kun = kunFarqi(s, bugun);
    if (kun > kunChegarasi) eski.push({ raqam: h.raqam, sana: s, kun });
  }
  eski.sort((a, b) => b.kun - a.kun || a.raqam.localeCompare(b.raqam));
  const yozuvEski = oxKun == null || oxKun > kunChegarasi;
  return { bugun, kun_chegarasi: kunChegarasi, oxirgi_yozuv_sana: ox, oxirgi_yozuv_kun: oxKun, oxirgi_yozuv_eskirgan: yozuvEski, provodkasiz_eski: eski, signal: yozuvEski || eski.length > 0 };
}
