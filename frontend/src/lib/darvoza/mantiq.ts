/**
 * Darvoza ekrani mantig'i — sof funksiyalar: telefondagi yuborilmagan yozuvlarni server holatiga qo'shish, «Sizdan kutilmoqda» ro'yxati,
 * kun tasmasi va xulosa jumlasi. Vaqt har doim Asia/Tashkent (UTC+5, yozgi vaqt yo'q).
 */
import type { NavbatYozuv } from '../usta/navbat';
import type { AylanmaSozlama, DarvozaHolat, DarvozaObyekt, DvYozuv, IshchiMen, YangiYozuv, YozuvTuri } from './tur';

type T = (k: string, p?: Record<string, string | number>) => string;
const UTC5 = 5 * 3600_000;
/** 'HH:MM' (Toshkent). */
export const soat = (iso: string): string => { const d = new Date(new Date(iso).getTime() + UTC5); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
export const toshkentSoati = (ms: number): number => new Date(ms + UTC5).getUTCHours();
export const toshkentKuni = (ms: number): string => new Date(ms + UTC5).toISOString().slice(0, 10);
export const kunSiljit = (k: string, n: number): string => new Date(Date.parse(k) + n * 86_400_000).toISOString().slice(0, 10);

/** Aylanish tartibi obyektda sozlanmagan bo'lsa (yoki server sozlamani bilmasa): 20:00-06:00, har 2 soatda. Bazadagi _t2_dv_aylanma_v1 bilan bir xil. */
export const SUKUT_AYLANMA: AylanmaSozlama = { faol: true, boshi: 20 * 60, oxiri: 6 * 60, oraliq: 120 };
/** Hozir aylanib chiqish so'raladigan vaqtmi (Toshkent; yarim tundan o'tadigan oyna ham, sutka bo'yi ham). */
export function aylanmaVaqtimi(ms: number, s: AylanmaSozlama): boolean {
  if (!s.faol) return false;
  const d = Math.floor((ms + UTC5) / 60_000) % 1440;
  return s.boshi === s.oxiri || (s.boshi < s.oxiri ? d >= s.boshi && d < s.oxiri : d >= s.boshi || d < s.oxiri);
}
/** Oynaning uzunligi, daqiqa (teng — sutka bo'yi). */
export const aylanmaDavomi = (s: Pick<AylanmaSozlama, 'boshi' | 'oxiri'>): number => (s.oxiri > s.boshi ? s.oxiri - s.boshi : s.oxiri - s.boshi + 1440);
export const daqiqaMatni = (d: number): string => `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
const oraliqMatni = (d: number, t: T): string => (d % 60 === 0 ? t('har {n} soatda', { n: d / 60 }) : t('har {n} daqiqada', { n: d }));
/** Sozlama bir jumlada: «20:00 dan 06:00 gacha, har 2 soatda». */
export const aylanmaJumlasi = (s: AylanmaSozlama, t: T): string => (!s.faol ? t('Aylanib chiqish so‘ralmaydi')
  : s.boshi === s.oxiri ? t('Sutka bo‘yi, {oraliq}', { oraliq: oraliqMatni(s.oraliq, t) }) : t('{a} dan {b} gacha, {oraliq}', { a: daqiqaMatni(s.boshi), b: daqiqaMatni(s.oxiri), oraliq: oraliqMatni(s.oraliq, t) }));

/** Kirill klaviaturasida terilgan o'xshash harflar lotinga: 01 А 123 ВС = 01A123BC (bazadagi _t2_dv_raqam_v1 bilan bir xil). */
const KIRILL = 'АВЕКМНОРСТУХ'; const LOTIN = 'ABEKMHOPCTYX';
export const raqamTozala = (r: string | null | undefined): string => (r ?? '').toUpperCase().replace(/[^0-9A-ZА-ЯЁЎҚҒҲ]/g, '').replace(/[АВЕКМНОРСТУХ]/g, (c) => LOTIN[KIRILL.indexOf(c)]);
/** Baza qabul qiladigan uzunlik: 3-15 belgi (bo'sh — hali yozilmagan). */
export const raqamNotogri = (toza: string): boolean => toza !== '' && (toza.length < 3 || toza.length > 15);

/** Aloqa yo'q paytda yarim tundan o'tilgan bo'lsa saqlangan kun — kechagi: bugungi sanoq va lenta yangidan boshlanadi (ichkaridagilar va aylanishlar qoladi). */
export function kunniYangila(h: DarvozaHolat, hozir: number): DarvozaHolat {
  const bugun = toshkentKuni(hozir);
  if (h.kun !== h.bugun || h.bugun >= bugun) return h;
  return { ...h, kun: bugun, bugun, sanoq: { tabel: null, soni: null, vaqt: null }, yozuvlar: h.yozuvlar.filter((y) => toshkentKuni(Date.parse(y.vaqt)) === bugun) };
}

const yuk = (y: NavbatYozuv) => y.payload as YangiYozuv & { vaqt?: string };
/** Navbatdagi (yuborilmagan, rad etilmagan) yozuvlarni server holatiga qo'shadi: aloqa yo'qligida ham ekran haqiqatni ko'rsatadi. */
export function birlashtir(h: DarvozaHolat, navbat: readonly NavbatYozuv[]): DarvozaHolat {
  const bor = new Set(h.yozuvlar.map((y) => y.operationId));
  const yangi = navbat.filter((y) => y.obyektId === h.obyekt.id && !y.xato && !bor.has(y.id)).map((y): DvYozuv => {
    const p = yuk(y);
    return { id: null, operationId: y.id, tur: p.tur, vaqt: p.vaqt ?? new Date(y.yaratildi).toISOString(), yaratildi: null, raqam: p.raqam ?? null, ism: p.ism ?? null, soni: p.soni ?? null, matn: p.matn ?? null,
      manbaTur: p.manba_tur ?? null, foto: !!y.foto || !!(y.payload.foto_r2), kim: null, meniki: true, bogOperationId: p.bog_operation_id ?? null, tuzatildi: null, telefonda: true };
  });
  if (!yangi.length) return h;
  const tuzatish = new Map(yangi.filter((y) => y.tur === 'tuzatish' && y.bogOperationId).map((y) => [y.bogOperationId!, y.matn ?? '']));
  const chiqqan = new Set(yangi.filter((y) => (y.tur === 'mashina_chiqdi' || y.tur === 'mehmon_chiqdi') && y.bogOperationId).map((y) => y.bogOperationId!));
  const kelgan = navbat.filter((y) => !y.xato && yangi.some((x) => x.operationId === y.id)).map(yuk);
  const ich = [...yangi.filter((y) => y.tur === 'mashina_kirdi' || y.tur === 'mehmon_kirdi').map((y) => ({ operationId: y.operationId, tur: y.tur as 'mashina_kirdi' | 'mehmon_kirdi', raqam: y.raqam, ism: y.ism, matn: y.matn, vaqt: y.vaqt })), ...h.ichkarida]
    .filter((i) => !chiqqan.has(i.operationId) && !tuzatish.has(i.operationId)).sort((a, b) => (a.vaqt < b.vaqt ? 1 : -1));
  /* Kecha yozilib hali ketmagan sanoq bugungi sanoq emas. */
  const sanoq = yangi.filter((y) => y.tur === 'ishchi_sanoq' && !tuzatish.has(y.operationId) && toshkentKuni(Date.parse(y.vaqt)) === h.kun).sort((a, b) => (a.vaqt < b.vaqt ? 1 : -1))[0];
  return {
    ...h, ichkarida: ich,
    kutilayotgan: h.kutilayotgan.filter((k) => k.manbaTur !== 'ruxsat' || !kelgan.some((p) => p.manba_tur === k.manbaTur && p.manba_id === k.manbaId))
      .map((k) => ({ ...k, keldiSoni: k.keldiSoni + kelgan.filter((p) => p.manba_tur === k.manbaTur && p.manba_id === k.manbaId && p.tur === 'mashina_kirdi').length })),
    chiqish: h.chiqish.filter((c) => !kelgan.some((p) => p.tur === 'material_chiqdi' && p.manba_tur === c.manbaTur && p.manba_id === c.manbaId)),
    sanoq: sanoq ? { ...h.sanoq, soni: sanoq.soni, vaqt: sanoq.vaqt } : h.sanoq,
    aylanmalar: [...h.aylanmalar, ...yangi.filter((y) => y.tur === 'aylanma').map((y) => y.vaqt)].sort(),
    yozuvlar: [...yangi, ...h.yozuvlar].map((y) => (tuzatish.has(y.operationId) ? { ...y, tuzatildi: tuzatish.get(y.operationId)! } : y)).sort((a, b) => (a.vaqt < b.vaqt ? 1 : -1)),
  };
}

export type Vazifa = { kod: 'aylanma' | 'yuk' | 'mehmon' | 'material' | 'sanoq'; ogir: boolean; matn: string; izoh: string | null; kalit?: string };
/** Oxirgi aylanishdan beri o'tgan soat; hech qachon bo'lmagan bo'lsa null. */
export function aylanmadanBeri(aylanmalar: readonly string[], hozir: number): number | null {
  const o = aylanmalar.map((v) => new Date(v).getTime()).filter((v) => v <= hozir + 60_000).sort((a, b) => b - a)[0];
  return o == null ? null : (hozir - o) / 3600_000;
}
/** «Sizdan kutilmoqda»: avval shoshilinchi. Yuk soni ko'p bo'lsa ham ekranda yuk alohida ro'yxatda, bu yerda bittalab. */
export function vazifalar(h: DarvozaHolat, hozir: number, t: T): Vazifa[] {
  const v: Vazifa[] = [];
  const ay = h.aylanma ?? SUKUT_AYLANMA;
  if (aylanmaVaqtimi(hozir, ay)) {
    const beri = aylanmadanBeri(h.aylanmalar, hozir);
    if (beri == null || beri * 60 >= ay.oraliq) v.push({ kod: 'aylanma', ogir: true, matn: t('Hududni aylanib chiqing'), izoh: beri == null ? (ay.oxiri <= ay.boshi ? t('Bu kecha hali aylanilmagan') : t('Hali aylanilmagan'))
      : beri < 1 ? t('Oxirgi aylanish {n} daqiqa oldin', { n: Math.floor(beri * 60) }) : t('Oxirgi aylanish {n} soat oldin', { n: Math.floor(beri) }) });
  }
  for (const k of h.kutilayotgan) {
    if (k.keldiSoni > 0) continue; /* kirgani yozilgan (hali telefonda bo'lsa ham) — qayta so'ralmaydi */
    v.push(k.tur === 'mehmon'
      ? { kod: 'mehmon', ogir: false, matn: k.qayerdan ?? k.nom ?? t('Mehmon'), izoh: k.qayerdan ? k.nom : null, kalit: `${k.manbaTur}:${k.manbaId}` }
      : { kod: 'yuk', ogir: k.yolda, matn: k.nom ?? t('Yuk'), izoh: [k.yolda ? t('yo‘lda') : null, k.raqam, k.qayerdan].filter(Boolean).join(' · ') || null, kalit: `${k.manbaTur}:${k.manbaId}` });
  }
  for (const c of h.chiqish) v.push({ kod: 'material', ogir: false, matn: t('Chiqadi: {nom}', { nom: c.nom ?? t('material') }), izoh: [c.kim, c.raqam].filter(Boolean).join(' · ') || null, kalit: `${c.manbaTur}:${c.manbaId}` });
  if (h.sanoq.soni == null && toshkentSoati(hozir) >= 8 && toshkentSoati(hozir) < 20) v.push({ kod: 'sanoq', ogir: false, matn: t('Bugun nechta odam ishga keldi?'), izoh: h.sanoq.tabel != null ? t('Tabelda {n} kishi', { n: h.sanoq.tabel }) : null });
  return v.sort((a, b) => Number(b.ogir) - Number(a.ogir));
}

/** Rahbar uchun bir jumla: darvozada bugun nima bo'ldi. */
export function kunXulosasi(h: DarvozaHolat, t: T): { ogir: boolean; matn: string } {
  const tirik = h.yozuvlar.filter((y) => y.tuzatildi == null);
  const xavf = tirik.filter((y) => y.tur === 'hodisa' || y.tur === 'material_toxtatildi');
  if (xavf.length) { const x = xavf[0]; return { ogir: true, matn: x.tur === 'hodisa' ? t('Xavf haqida xabar bor: {matn}', { matn: x.matn ?? '' }) : t('Propusksiz material to‘xtatildi: {matn}', { matn: x.matn ?? '' }) }; }
  const { tabel, soni } = h.sanoq;
  if (tabel != null && soni != null && soni < tabel) return { ogir: true, matn: t('Darvozada {a} kishi sanaldi, tabelda {b} kishi', { a: soni, b: tabel }) };
  if (!tirik.length) return { ogir: false, matn: t('Bu kuni darvozada yozuv yo‘q') };
  const mashina = h.ichkarida.filter((i) => i.tur === 'mashina_kirdi').length;
  return { ogir: false, matn: mashina ? t('Tinch. Ichkarida {n} ta mashina', { n: mashina }) : t('Tinch. Ichkarida begona mashina yo‘q') };
}

/** Obyektlar ro'yxatidagi bir jumla. */
export function obyektXulosasi(o: DarvozaObyekt, t: T): { ogir: boolean; matn: string } {
  if ((o.xavf ?? 0) > 0) return { ogir: true, matn: t('Bir kunda {n} ta xavfli xabar', { n: o.xavf! }) };
  if (o.qorovulSoni === 0) return { ogir: false, matn: t('Qorovul biriktirilmagan') };
  if (!o.oxirgi) return { ogir: false, matn: t('Hali yozuv yo‘q') };
  return { ogir: false, matn: (o.ichkarida ?? 0) > 0 ? t('Tinch, ichkarida {n} ta', { n: o.ichkarida! }) : t('Tinch') };
}

export const YOZUV_NOMI: Readonly<Record<YozuvTuri, string>> = {
  mashina_kirdi: 'Mashina kirdi', mashina_chiqdi: 'Mashina chiqdi', mehmon_kirdi: 'Mehmon kirdi', mehmon_chiqdi: 'Mehmon chiqdi', ishchi_sanoq: 'Odam sanog‘i',
  material_chiqdi: 'Material chiqdi', material_toxtatildi: 'Material to‘xtatildi', aylanma: 'Aylanib chiqildi', hodisa: 'Xavf', tuzatish: 'Tuzatish',
};
/** Yozuvning qisqa mazmuni (raqam/ism/son/matn). */
export const yozuvMazmuni = (y: DvYozuv, t: T): string => [y.raqam, y.ism, y.soni != null ? t('{n} kishi', { n: y.soni }) : null, y.matn].filter(Boolean).join(' · ');
export const xavfliTur = (tur: YozuvTuri): boolean => tur === 'hodisa' || tur === 'material_toxtatildi';

/** Kun tasmasidagi nuqta o'rni (0-100 %). */
export const tasmaOrni = (iso: string): number => { const d = new Date(new Date(iso).getTime() + UTC5); return Math.round(((d.getUTCHours() * 60 + d.getUTCMinutes()) / 1440) * 1000) / 10; };

/* ───────── Oddiy ishchi ───────── */
export type KunHolati = 'keldi' | 'kelmadi' | 'uzrli' | 'nomalum' | 'kelajak';
/** Oy kataklari: dala hisobotidagi soat tabeldan ustun emas — tabel bo'lsa tabel, bo'lmasa dala hisoboti; ikkalasi yo'q — noma'lum. */
export function oyKunlari(m: IshchiMen): Array<{ kun: number; holat: KunHolati; soat: number | null }> {
  const [y, o, b] = m.bugun.split('-').map(Number);
  const jami = new Date(Date.UTC(y, o, 0)).getUTCDate();
  return Array.from({ length: jami }, (_, i) => {
    const kun = i + 1; const d = m.davomat?.find((x) => x.kun === kun); const k = m.tabel?.[String(kun)] ?? m.tabel?.[String(kun).padStart(2, '0')];
    const holat: KunHolati = kun > b ? 'kelajak' : k === 'K' ? 'keldi' : k === 'N' ? 'kelmadi' : k ? 'uzrli' : d ? ((d.soat ?? 0) > 0 ? 'keldi' : 'kelmadi') : 'nomalum';
    return { kun, holat, soat: d?.soat ?? null };
  });
}
export type IshchiEslatma = { ogir: boolean; matn: string };
/** Ishchidan nima kutilmoqda: muddati o'tgan yoki 30 kunda tugaydigan narsalar; hammasi joyida bo'lsa bo'sh ro'yxat. */
export function ishchiEslatmalari(m: IshchiMen, guvNomi: (tur: string) => string, t: T): IshchiEslatma[] {
  const kun = (s: string) => Math.round((Date.parse(s) - Date.parse(m.bugun)) / 86_400_000);
  const r: IshchiEslatma[] = [];
  const qosh = (sana: string | null, otdi: string, yaqin: (n: number) => string) => { if (!sana) return; const n = kun(sana); if (n < 0) r.push({ ogir: true, matn: otdi }); else if (n <= 30) r.push({ ogir: false, matn: yaqin(n) }); };
  if (!m.instruktaj) r.push({ ogir: true, matn: t('Xavfsizlik instruktajidan o‘ting: yozuv yo‘q') });
  else qosh(m.instruktaj.keyingi, t('Instruktaj muddati o‘tgan: qayta o‘ting'), (n) => t('Instruktajga {n} kun qoldi', { n }));
  for (const s of m.siz) qosh(s.keyingi, t('{nom}: almashtirish vaqti o‘tgan, omborga ayting', { nom: s.nom ?? t('Himoya vositasi') }), (n) => t('{nom}: almashtirishga {n} kun', { nom: s.nom ?? t('Himoya vositasi'), n }));
  for (const g of m.guvohnomalar) qosh(g.amalGacha, t('{nom}: muddati tugagan', { nom: guvNomi(g.tur) }), (n) => t('{nom}: {n} kundan keyin tugaydi', { nom: guvNomi(g.tur), n }));
  return r.sort((a, b) => Number(b.ogir) - Number(a.ogir));
}
