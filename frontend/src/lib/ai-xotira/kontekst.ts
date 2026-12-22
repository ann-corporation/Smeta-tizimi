/**
 * Suhbatning ishchi konteksti: qadalgan faktlar + aylanma xulosa + so'nggi navbatlar, QAT'IY token byudjeti bilan.
 * Qoidalar (sof va deterministik — bir xil kirish, bir xil chiqish):
 *  - asbob chaqiruvi (tool_call) natijasidan (tool_result) hech qachon ajratilmaydi: ikkalasi bitta bo'linmas birlik;
 *    natijasi yo'q chaqiruv va chaqiruvi yo'q natija tashlanadi (provayder bunday juftni rad etadi);
 *  - birinchi foydalanuvchi maqsadi saqlanadi, keyin eng yangi birliklar orqadan oldinga;
 *  - sig'magan birliklar jim yo'qolmaydi — aylanma xulosaga bir qatordan tushadi;
 *  - uzun asbob natijasi bir marta saqlanadi (`ombor`, mazmun xeshi bo'yicha) va keyingi navbatlarda havola bilan beriladi;
 *    oxirgi birlikdagi natija to'liq qoladi (model uni hozir o'qiyapti);
 *  - natija hech qachon byudjetdan oshmaydi (test: tasodifiy suhbatlar bilan).
 * Token — taxmin (UTF-8 bayt / 3, yuqoriga): lotin va kirill uchun haqiqiydan ko'p chiqadi, ya'ni byudjet xavfsiz tomonda.
 */

export type Navbat =
  | { tur: 'user' | 'assistant'; matn: string }
  | { tur: 'tool_call'; id: string; nom: string; args: string }
  | { tur: 'tool_result'; id: string; matn: string };

export type Birlik = { boshi: number; navbatlar: Navbat[] };
export type NatijaOmbori = Map<string, string>;

const enc = new TextEncoder();
/** Konservativ token bahosi (haqiqiy tokenizator yo'q; ortiqcha baholaydi). */
export function tokenBaho(s: string): number {
  return s ? Math.ceil(enc.encode(s).length / 3) : 0;
}

/** Mazmun xeshi (FNV-1a 32, base36): bir xil natija — bir xil havola. */
export function natijaXesh(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/** Navbatlarni bo'linmas birliklarga yig'adi: oddiy xabar — bitta birlik; tool_call + uning natija(lar)i — bitta birlik. */
export function birliklar(navbatlar: readonly Navbat[]): Birlik[] {
  const chiq: Birlik[] = [];
  const natijalar = new Map<string, number[]>();
  navbatlar.forEach((n, i) => { if (n.tur === 'tool_result') natijalar.set(n.id, [...(natijalar.get(n.id) ?? []), i]); });
  const ishlatildi = new Set<number>();
  navbatlar.forEach((n, i) => {
    if (ishlatildi.has(i) || n.tur === 'tool_result') return;
    if (n.tur === 'tool_call') {
      const r = (natijalar.get(n.id) ?? []).filter((j) => j > i && !ishlatildi.has(j));
      if (!r.length) return; // natijasiz chaqiruv — tashlanadi
      r.forEach((j) => ishlatildi.add(j));
      chiq.push({ boshi: i, navbatlar: [n, ...r.map((j) => navbatlar[j])] });
      return;
    }
    if (typeof n.matn === 'string' && n.matn.trim()) chiq.push({ boshi: i, navbatlar: [n] });
  });
  return chiq;
}

const navbatMatni = (n: Navbat) => n.tur === 'tool_call' ? `${n.nom}(${n.args})` : n.matn;
export const birlikToken = (b: Birlik) => b.navbatlar.reduce((s, n) => s + tokenBaho(navbatMatni(n)) + 4, 0);

export type IshchiKontekstKirish = {
  navbatlar: readonly Navbat[];
  /** Oldingi navbatdagi aylanma xulosa (bo'lsa). */
  xulosa?: string | null;
  /** Qadalgan faktlar: joriy obyekt/akt, foydalanuvchi aytgan qat'iy shartlar. */
  qadalgan?: readonly string[];
  byudjet: number;
  /** Shundan uzun natija havolaga aylanadi (token). */
  uzunNatija?: number;
  ombor?: NatijaOmbori;
};
export type IshchiKontekst = {
  qadalgan: string[];
  xulosa: string;
  navbatlar: Navbat[];
  tokenlar: number;
  tashlangan: number;
  havolalar: string[];
  ombor: NatijaOmbori;
};

function qisqa(s: string, n: number) { const x = s.replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; }

/** Tashlangan birlikning xulosadagi bir qatori. */
export function xulosaQatori(b: Birlik): string {
  const n = b.navbatlar[0];
  if (n.tur === 'tool_call') return `- vosita ${n.nom}(${qisqa(n.args, 60)}) chaqirilgan`;
  if (n.tur === 'user') return `- foydalanuvchi: ${qisqa(n.matn, 140)}`;
  if (n.tur === 'assistant') return `- javob: ${qisqa(n.matn, 100)}`;
  return '';
}

/** Matnni token byudjetiga sig'diradi (oxiridan kesadi, belgi qo'yadi). */
export function byudjetgaKes(s: string, byudjet: number): string {
  if (tokenBaho(s) <= byudjet) return s;
  if (byudjet <= 2) return '';
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (tokenBaho(s.slice(0, m) + '…') <= byudjet) lo = m; else hi = m - 1; }
  return lo ? s.slice(0, lo) + '…' : '';
}

/** Xulosa: oldingi xulosa + yangi tashlanganlar; byudjetdan oshsa ENG ESKI qatorlar ketadi (maqsad birinchi qatorda saqlanadi). */
export function xulosaYangila(oldingi: string | null | undefined, yangi: readonly string[], byudjet: number): string {
  let qatorlar = [...String(oldingi ?? '').split('\n').filter(Boolean), ...yangi.filter(Boolean)];
  const matn = () => qatorlar.join('\n');
  while (qatorlar.length > 1 && tokenBaho(matn()) > byudjet) qatorlar = [qatorlar[0], ...qatorlar.slice(2)];
  return byudjetgaKes(matn(), byudjet);
}

function natijaniHavola(n: Navbat, ombor: NatijaOmbori, uzun: number, havolalar: string[]): Navbat {
  if (n.tur !== 'tool_result' || tokenBaho(n.matn) <= uzun) return n;
  const h = natijaXesh(n.matn);
  if (!ombor.has(h)) ombor.set(h, n.matn);
  havolalar.push(h);
  return { ...n, matn: `[natija:${h} — oldingi navbatda to‘liq berilgan, o‘zgarmagan; kerak bo‘lsa vositani qayta chaqiring] ${qisqa(n.matn, 160)}` };
}

/**
 * Ishchi kontekst. Byudjet taqsimoti: qadalgan ≤ 20%, xulosa ≤ 15%, qolgani navbatlar.
 * `tokenlar` = qadalgan + xulosa + navbatlar (har xabar uchun +4 rol/ajratgich) ≤ byudjet — har doim.
 */
export function ishchiKontekst(k: IshchiKontekstKirish): IshchiKontekst {
  const byudjet = Math.max(0, Math.floor(k.byudjet));
  const uzun = k.uzunNatija ?? 400;
  const ombor: NatijaOmbori = k.ombor ?? new Map();
  const havolalar: string[] = [];
  const qadalgan: string[] = []; let qT = 0;
  for (const q of [...new Set((k.qadalgan ?? []).map((x) => x.trim()).filter(Boolean))]) {
    const t = tokenBaho(q) + 1;
    if (qT + t > Math.floor(byudjet * 0.2)) continue;
    qadalgan.push(q); qT += t;
  }
  const xulosaByudjet = Math.floor(byudjet * 0.15);
  const bl = birliklar(k.navbatlar);
  const oxirgi = bl.length - 1;
  // Oxirgi birlikdan tashqari uzun natijalar havolaga aylanadi.
  const ixcham = bl.map((b, i) => i === oxirgi ? b : { ...b, navbatlar: b.navbatlar.map((n) => natijaniHavola(n, ombor, uzun, havolalar)) });
  const maqsad = ixcham.findIndex((b) => b.navbatlar[0].tur === 'user');
  const hammasi = ixcham.reduce((s, b) => s + birlikToken(b), 0);
  // Hammasi sig'sa xulosa joyi kerak emas; aks holda xulosa uchun joy oldindan ajratiladi.
  let qolgan = byudjet - qT - (k.xulosa || hammasi > byudjet - qT ? xulosaByudjet : 0);
  const tanlangan = new Set<number>();
  const olish = (i: number) => { const t = birlikToken(ixcham[i]); if (t <= qolgan) { tanlangan.add(i); qolgan -= t; return true; } return false; };
  if (maqsad >= 0) olish(maqsad);
  for (let i = ixcham.length - 1; i >= 0; i--) { if (i === maqsad) continue; if (!olish(i)) break; }
  const tashlanganlar = ixcham.filter((_, i) => !tanlangan.has(i));
  let xulosa = tashlanganlar.length || k.xulosa ? xulosaYangila(k.xulosa, tashlanganlar.map(xulosaQatori), xulosaByudjet) : '';
  const navbatlar = ixcham.filter((_, i) => tanlangan.has(i)).flatMap((b) => b.navbatlar);
  let tokenlar = qT + tokenBaho(xulosa) + navbatlar.reduce((s, n) => s + tokenBaho(navbatMatni(n)) + 4, 0);
  if (tokenlar > byudjet) { // xulosa qisqartirilgan bo'lishi mumkin — oxirgi kafolat
    xulosa = byudjetgaKes(xulosa, Math.max(0, tokenBaho(xulosa) - (tokenlar - byudjet)));
    tokenlar = qT + tokenBaho(xulosa) + navbatlar.reduce((s, n) => s + tokenBaho(navbatMatni(n)) + 4, 0);
  }
  return { qadalgan, xulosa, navbatlar, tokenlar, tashlangan: tashlanganlar.length, havolalar, ombor };
}

/** Joriy server formatidagi tarix (rol/matn) uchun: sig'magan eski xabarlarning deterministik xulosasi. */
export function tashlanganXulosa(xabarlar: ReadonlyArray<{ rol: string; matn: string }>, tanlanganlar: ReadonlyArray<{ rol: string; matn: string }>, byudjet = 400): string {
  const qoldi = new Map<string, number>();
  for (const x of tanlanganlar) qoldi.set(x.rol + '\u0000' + x.matn, (qoldi.get(x.rol + '\u0000' + x.matn) ?? 0) + 1);
  const qatorlar: string[] = [];
  for (const x of xabarlar) {
    if (!x || (x.rol !== 'user' && x.rol !== 'assistant') || typeof x.matn !== 'string' || !x.matn.trim()) continue;
    const kalit = x.rol + '\u0000' + x.matn; const n = qoldi.get(kalit) ?? 0;
    if (n > 0) { qoldi.set(kalit, n - 1); continue; }
    qatorlar.push(x.rol === 'user' ? `- foydalanuvchi: ${qisqa(x.matn, 140)}` : `- javob: ${qisqa(x.matn, 100)}`);
  }
  return qatorlar.length ? xulosaYangila(null, qatorlar, byudjet) : '';
}
