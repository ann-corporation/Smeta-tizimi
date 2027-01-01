/**
 * quruvchi/geodezist-hajm.ts — syomkadan hajm (20270304120000). Sof: server javobini o'qish, ekrandagi oldindan ko'rish hisobi va jadvaldan o'qish.
 * YAKUNIY hisob serverda (`_t2_aosr_ijro_hajm_hisob_v1`); bu yerdagi formulalar o'sha qoidaning ekrandagi nusxasi (testda ikkalasi solishtiriladi).
 * h = hozirgi − oldingi otmetka: manfiy — qazish (выемка), musbat — to'kish (насыпь). Noma'lum otmetka 0 emas: hisob to'xtaydi va joyi aytiladi. Pul yo'q.
 */
export type HajmUsul = 'setka' | 'kesim' | 'qatlam' | 'dastur';
export type Sirt = 'haqiqiy' | 'loyiha';
export type Olchov = 'kesish' | 'tokish' | 'maydon';
export type Tugun = { z1: string; z2: string; tashqi?: boolean };
export type KesimNuqta = { o: string; z1: string; z2: string };
export type Kesim = { pk: string; f_kesish: string; f_tokish: string; nuqtalar: KesimNuqta[] };
export type QatlamNuqta = { nom: string; z1: string; z2: string; h_mm: string };
export type Kiritma =
  | { usul: 'setka'; a: string; b: string; ustun: number; qator: number; tugunlar: Tugun[] }
  | { usul: 'kesim'; kesimlar: Kesim[] }
  | { usul: 'qatlam'; uzunlik: string; eni: string; maydon: string; loyiha_mm: string; nuqtalar: QatlamNuqta[] }
  | { usul: 'dastur'; dastur: string; kesish: string; tokish: string; maydon: string };
export type HajmNatija = { kesish: number | null; tokish: number | null; maydon: number | null; ortachaMm?: number; minMm?: number; maxMm?: number; chegaraKatak?: number };
export type HajmHisob = { ok: true; n: HajmNatija } | { ok: false; xato: string; joy?: string };

export const USUL_NOMI: Record<HajmUsul, string> = { setka: 'Kvadratlar (setka)', kesim: 'Ko‘ndalang kesimlar', qatlam: 'Qatlam qalinligi', dastur: 'Boshqa dastur natijasi' };
export const USUL_IZOHI: Record<HajmUsul, string> = {
  setka: 'Kotlovan, maydon tekislash: har tugunda ikki otmetka.', kesim: 'Yo‘l, transheya, kanal: har piketda kesim.', qatlam: 'Yo‘l asosi, qum yoki shag‘al to‘shama: maydon va qalinlik.',
  dastur: 'Hajm Credo, Civil 3D kabi dasturda chiqqan: faylini biriktiring.' };
export const OLCHOV_NOMI: Record<Olchov, string> = { kesish: 'Qazish', tokish: 'To‘kish', maydon: 'Maydon' };
export const SETKA_MAX = 2000;

/** «12,5» yoki «12.5». Bo'sh — null; son emas — NaN (0 ga aylanmaydi). Chegarasi serverniki bilan bir xil shaklda. */
export function sonOqi(v: string | number | null | undefined): number | null {
  const s = String(v ?? '').trim().replace(',', '.');
  if (s === '') return null;
  return /^[+-]?\d{1,12}(\.\d{1,9})?$/.test(s) ? Number(s) : NaN;
}
const r3 = (x: number) => { const y = Math.round((x + Math.sign(x) * 1e-9) * 1000) / 1000; return y === 0 ? 0 : y; };
const xatoN = (xato: string, joy?: string): HajmHisob => ({ ok: false, xato, joy });
const OTMETKA = 'Otmetka yozilmagan', SON = 'Raqam noto‘g‘ri';

/** Uchburchak prizma: ishora almashsa nol chizig'i bo'yicha aniq bo'linadi. */
function uchburchak(F: number, h: number[]): [number, number] {
  const mus = h.filter((x) => x > 0), man = h.filter((x) => x < 0); const net = (F * (h[0] + h[1] + h[2])) / 3;
  if (!man.length) return [0, net];
  if (!mus.length) return [-net, 0];
  if (mus.length === 1 && man.length === 1) { const s = mus[0] - man[0]; return [(F * man[0] ** 2) / s / 3, (F * mus[0] ** 2) / s / 3]; }
  const yolgiz = mus.length === 1 ? mus[0] : man[0]; const [b, c] = mus.length === 1 ? man : mus; const y = Math.abs(yolgiz);
  const v = (F * y ** 3) / ((y + Math.abs(b)) * (y + Math.abs(c))) / 3;
  return yolgiz > 0 ? [v - net, v] : [v, v + net];
}
/** Kesim yuzasi: [qazish, to'kish], m². Nuqtalar chapdan o'ngga. */
export function kesimYuzasi(n: readonly KesimNuqta[]): [number, number] | string {
  let kes = 0, tok = 0, o0 = 0, h0 = 0;
  if (n.length < 2) return 'Kesimda kamida ikki nuqta kerak';
  for (const [i, x] of n.entries()) {
    const o = sonOqi(x.o), z1 = sonOqi(x.z1), z2 = sonOqi(x.z2);
    if (z1 == null || z2 == null || o == null) return OTMETKA;
    if (Number.isNaN(o + z1 + z2)) return SON;
    const h = z2 - z1;
    if (i > 0) {
      const d = o - o0;
      if (d <= 0) return 'Masofalar chapdan o‘ngga oshib borsin';
      if (h0 * h >= 0) { const s = ((h0 + h) / 2) * d; if (s >= 0) tok += s; else kes -= s; }
      else { const k = (d * Math.abs(h0)) / (Math.abs(h0) + Math.abs(h)); const a = (Math.abs(h0) * k) / 2, b = (Math.abs(h) * (d - k)) / 2; if (h0 > 0) { tok += a; kes += b; } else { kes += a; tok += b; } }
    }
    o0 = o; h0 = h;
  }
  return [kes, tok];
}

export type KatakHajmi = { kesish: number; tokish: number } | null;
/** Setka kataklari (kartogramma uchun): null — uchastkadan tashqarida. */
export function setkaKataklari(k: Extract<Kiritma, { usul: 'setka' }>): KatakHajmi[] {
  const a = sonOqi(k.a) ?? NaN, b = sonOqi(k.b) ?? NaN; const h = k.tugunlar.map((t) => (t.tashqi ? null : (sonOqi(t.z2) ?? NaN) - (sonOqi(t.z1) ?? NaN))); const r: KatakHajmi[] = [];
  for (let j = 0; j < k.qator - 1; j++) for (let i = 0; i < k.ustun - 1; i++) {
    const c = [h[j * k.ustun + i], h[j * k.ustun + i + 1], h[(j + 1) * k.ustun + i], h[(j + 1) * k.ustun + i + 1]].filter((x): x is number => x != null);
    if (c.length < 3) { r.push(null); continue; }
    if (c.length === 3) { const [kes, tok] = uchburchak((a * b) / 2, c); r.push({ kesish: kes, tokish: tok }); continue; }
    const sp = c.reduce((s, x) => s + Math.max(x, 0), 0), sm = c.reduce((s, x) => s + Math.max(-x, 0), 0); const s = sp + sm;
    r.push(s === 0 ? { kesish: 0, tokish: 0 } : { kesish: (a * b * sm * sm) / s / 4, tokish: (a * b * sp * sp) / s / 4 });
  }
  return r;
}

export function hajmHisobla(k: Kiritma): HajmHisob {
  if (k.usul === 'setka') {
    const a = sonOqi(k.a), b = sonOqi(k.b);
    if (!a || !b || Number.isNaN(a + b) || a < 0 || b < 0) return xatoN('Setka qadamini yozing (m)');
    if (k.ustun < 2 || k.qator < 2 || k.ustun * k.qator > SETKA_MAX || k.tugunlar.length !== k.ustun * k.qator) return xatoN('Setka kamida 2 × 2 tugun bo‘lsin');
    for (const [i, x] of k.tugunlar.entries()) {
      if (x.tashqi) continue;
      const z1 = sonOqi(x.z1), z2 = sonOqi(x.z2); const joy = tugunNomi(i, k.ustun);
      if (z1 == null || z2 == null) return xatoN(OTMETKA, joy);
      if (Number.isNaN(z1 + z2)) return xatoN(SON, joy);
    }
    const kat = setkaKataklari(k); const bor = kat.filter((x): x is NonNullable<KatakHajmi> => !!x);
    if (!bor.length) return xatoN('Birorta to‘liq katak yo‘q');
    let maydon = 0, chegara = 0;
    for (let j = 0; j < k.qator - 1; j++) for (let i = 0; i < k.ustun - 1; i++) {
      const n = [0, 1, k.ustun, k.ustun + 1].filter((d) => !k.tugunlar[j * k.ustun + i + d].tashqi).length;
      if (n === 4) maydon += a * b; else if (n === 3) { maydon += (a * b) / 2; chegara++; }
    }
    return { ok: true, n: { kesish: r3(bor.reduce((s, x) => s + x.kesish, 0)), tokish: r3(bor.reduce((s, x) => s + x.tokish, 0)), maydon: r3(maydon), chegaraKatak: chegara } };
  }
  if (k.usul === 'kesim') {
    if (k.kesimlar.length < 2) return xatoN('Kamida ikki kesim kerak');
    let kes = 0, tok = 0, old: { pk: number; f: [number, number] } | null = null;
    for (const x of k.kesimlar) {
      const pk = sonOqi(x.pk);
      if (pk == null || Number.isNaN(pk)) return xatoN('Piket masofasini yozing (m)');
      if (old && pk <= old.pk) return xatoN('Piketlar oshib borsin', piketMatni(pk));
      let f: [number, number];
      if (x.nuqtalar.length) { const y = kesimYuzasi(x.nuqtalar); if (typeof y === 'string') return xatoN(y, piketMatni(pk)); f = y; }
      else {
        const a = sonOqi(x.f_kesish), b = sonOqi(x.f_tokish);
        if (a == null || b == null) return xatoN('Kesim yuzasi yozilmagan (yo‘q bo‘lsa 0 yozing)', piketMatni(pk));
        if (Number.isNaN(a + b) || a < 0 || b < 0) return xatoN(SON, piketMatni(pk));
        f = [a, b];
      }
      if (old) { kes += ((old.f[0] + f[0]) / 2) * (pk - old.pk); tok += ((old.f[1] + f[1]) / 2) * (pk - old.pk); }
      old = { pk, f };
    }
    return { ok: true, n: { kesish: r3(kes), tokish: r3(tok), maydon: null } };
  }
  if (k.usul === 'qatlam') {
    const u = sonOqi(k.uzunlik), e = sonOqi(k.eni), m = sonOqi(k.maydon) ?? (u != null && e != null ? u * e : null);
    if (m == null || Number.isNaN(m) || m <= 0) return xatoN('Maydonni yoki uzunlik va enini yozing');
    if (!k.nuqtalar.length) return xatoN('Kamida bitta o‘lchov kerak');
    const h: number[] = [];
    for (const [i, x] of k.nuqtalar.entries()) {
      const joy = x.nom || `${i + 1}`; const mm = sonOqi(x.h_mm), z1 = sonOqi(x.z1), z2 = sonOqi(x.z2);
      if (mm == null && (z1 == null || z2 == null)) return xatoN(OTMETKA, joy);
      const v = mm != null ? mm / 1000 : z2! - z1!;
      if (Number.isNaN(v)) return xatoN(SON, joy);
      if (v < 0) return xatoN('Qatlam usti tagidan past chiqdi', joy);
      h.push(v);
    }
    const s = h.reduce((a, b) => a + b, 0) / h.length;
    if (s === 0) return xatoN('Qatlam qalinligi 0');
    const mm1 = (x: number) => Math.round(x * 1e4 + 1e-7) / 10;
    return { ok: true, n: { kesish: null, tokish: r3(m * s), maydon: r3(m), ortachaMm: mm1(s), minMm: mm1(Math.min(...h)), maxMm: mm1(Math.max(...h)) } };
  }
  const kes = sonOqi(k.kesish), tok = sonOqi(k.tokish), may = sonOqi(k.maydon);
  if (k.dastur.trim().length < 2) return xatoN('Dastur nomini yozing');
  if (kes == null && tok == null) return xatoN('Hajmni yozing');
  if ([kes, tok, may].some((x) => x != null && (Number.isNaN(x) || x < 0)) || may === 0) return xatoN(SON);
  return { ok: true, n: { kesish: kes, tokish: tok, maydon: may } };
}

/** 0-tugun — «1-1» (qator-ustun). */
export const tugunNomi = (i: number, ustun: number) => `${Math.floor(i / ustun) + 1}-${(i % ustun) + 1}`;
/** 150 → «ПК 1+50». */
export const piketMatni = (m: number) => { const sm = Math.round(m * 100); const pk = Math.floor(sm / 10000); const q = sm - pk * 10000; const butun = Math.floor(q / 100), qoldiq = q % 100; return `ПК ${pk}+${String(butun).padStart(2, '0')}${qoldiq ? ',' + String(qoldiq).padStart(2, '0').replace(/0$/, '') : ''}`; };

export function boshKiritma(usul: HajmUsul): Kiritma {
  if (usul === 'setka') return { usul, a: '', b: '', ustun: 3, qator: 3, tugunlar: Array.from({ length: 9 }, () => ({ z1: '', z2: '' })) };
  if (usul === 'kesim') return { usul, kesimlar: [0, 1].map(() => ({ pk: '', f_kesish: '', f_tokish: '', nuqtalar: [] })) };
  if (usul === 'qatlam') return { usul, uzunlik: '', eni: '', maydon: '', loyiha_mm: '', nuqtalar: [{ nom: '1', z1: '', z2: '', h_mm: '' }] };
  return { usul, dastur: '', kesish: '', tokish: '', maydon: '' };
}
/** Setka o'lchami o'zgarganda yozilgan otmetkalar o'z joyida qoladi. */
export function setkaOlchami(k: Extract<Kiritma, { usul: 'setka' }>, ustun: number, qator: number): Extract<Kiritma, { usul: 'setka' }> {
  const tugunlar: Tugun[] = [];
  for (let j = 0; j < qator; j++) for (let i = 0; i < ustun; i++) tugunlar.push(i < k.ustun && j < k.qator ? k.tugunlar[j * k.ustun + i] : { z1: '', z2: '' });
  return { ...k, ustun, qator, tugunlar };
}
/** «Davom ettirish»: oldingi syomkaning hozirgi sirti yangi hisobning oldingi sirti bo'ladi, yangi otmetka bo'sh. */
export function davomKiritma(k: Kiritma): Kiritma {
  if (k.usul === 'setka') return { ...k, tugunlar: k.tugunlar.map((x) => (x.tashqi ? x : { z1: x.z2, z2: '' })) };
  if (k.usul === 'kesim') return { ...k, kesimlar: k.kesimlar.map((x) => ({ pk: x.pk, f_kesish: '', f_tokish: '', nuqtalar: x.nuqtalar.map((n) => ({ o: n.o, z1: n.z2, z2: '' })) })) };
  if (k.usul === 'qatlam') return { ...k, loyiha_mm: '', nuqtalar: k.nuqtalar.map((n) => ({ nom: n.nom, z1: n.z2, z2: '', h_mm: '' })) };
  return boshKiritma('dastur');
}

/* ───── Jadvaldan o'qish (Excel dan ko'chirish, CSV, TXT) ───── */
/** Ajratgich: tab, nuqtali vergul; ular bo'lmasa — probel; faqat vergul bilan ajratilgan CSV da nuqta o'nlik belgi. */
export function jadvalQatorlari(matn: string): string[][] {
  const q = matn.replace(/\uFEFF/g, '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean); const hammasi = q.join('\n');
  const ajrat = hammasi.includes('\t') ? /\t/ : hammasi.includes(';') ? /;/ : q.every((x) => /,/.test(x) && !/\s/.test(x.replace(/,\s+/g, ',')) && (/\./.test(x) || x.split(',').length > 3)) ? /,\s*/ : /\s+/;
  return q.map((x) => x.split(ajrat).map((y) => y.trim()));
}
const SONMI = (v: string | undefined) => v != null && v !== '' && !Number.isNaN(sonOqi(v) as number);
/** «ПК 1+50», «PK1+50.5» yoki «150». */
export function piketOqi(v: string): number | null {
  const m = /^(?:пк|pk)?\s*(\d+)\s*\+\s*(\d+(?:[.,]\d+)?)$/i.exec(v.trim());
  if (m) return Number(m[1]) * 100 + Number(m[2].replace(',', '.'));
  const n = sonOqi(v.replace(/^(?:пк|pk)\s*/i, '')); return n == null || Number.isNaN(n) ? null : n;
}
export type Import = { ok: true; kiritma: Kiritma; ogoh: string[]; n: number } | { ok: false; xato: string };

/** Sarlavha (raqamsiz birinchi qatorlar) tashlanadi; keyingi buzuq qator jimgina tashlanmaydi — raqami aytiladi. */
function tozaQatorlar(matn: string, yaroqli: (q: string[]) => boolean): { q: string[][] } | { xato: string } {
  const r = jadvalQatorlari(matn); const bosh = r.findIndex(yaroqli);
  if (bosh < 0) return { xato: 'Jadvalda o‘qiladigan qator topilmadi' };
  const buzuq = r.slice(bosh).findIndex((x) => !yaroqli(x));
  return buzuq < 0 ? { q: r.slice(bosh) } : { xato: `Qator ${bosh + buzuq + 1}` };
}

/** setka: [nom] X Y H1 H2; kesim: piket masofa H1 H2; qatlam: nom H1 H2 yoki nom qalinlik(mm). */
export function kiritmaImport(usul: 'setka' | 'kesim' | 'qatlam', matn: string, qadam?: { a: string; b: string }): Import {
  if (usul === 'setka') {
    const t = tozaQatorlar(matn, (q) => q.length >= 4 && q.slice(-4).every(SONMI)); if ('xato' in t) return { ok: false, xato: t.xato };
    const p = t.q.map((q) => q.slice(-4)); const x = p.map((q) => sonOqi(q[0])!), y = p.map((q) => sonOqi(q[1])!);
    const farq = (v: number[]) => { const s = [...new Set(v)].sort((a, b) => a - b); return s.length < 2 ? null : Math.min(...s.slice(1).map((z, i) => z - s[i])); };
    const a = sonOqi(qadam?.a) || farq(x), b = sonOqi(qadam?.b) || farq(y);
    if (!a || !b || Number.isNaN(a + b)) return { ok: false, xato: 'Setka qadamini yozing (m)' };
    const x0 = Math.min(...x), y0 = Math.min(...y); const ustun = Math.round((Math.max(...x) - x0) / a) + 1, qator = Math.round((Math.max(...y) - y0) / b) + 1;
    if (ustun < 2 || qator < 2 || ustun * qator > SETKA_MAX) return { ok: false, xato: 'Nuqtalar bu qadamli setkaga tushmadi: qadamni yozib qayta o‘qing' };
    const tugunlar: Tugun[] = Array.from({ length: ustun * qator }, () => ({ z1: '', z2: '' })); const band = new Set<number>(); let siljish = 0, takror = 0;
    p.forEach((q, i) => {
      const u = Math.round((x[i] - x0) / a), k = Math.round((y[i] - y0) / b); const j = k * ustun + u;
      siljish = Math.max(siljish, Math.hypot(x[i] - x0 - u * a, y[i] - y0 - k * b)); if (band.has(j)) takror++;
      band.add(j); tugunlar[j] = { z1: q[2], z2: q[3] };
    });
    if (takror) return { ok: false, xato: 'Ikki nuqta bitta tugunga tushdi: setka qadamini tekshiring' };
    const ogoh: string[] = [];
    if (siljish > 0.0005) ogoh.push(`siljish:${(Math.round(siljish * 1000) / 1000).toString()}`);
    if (band.size < tugunlar.length) ogoh.push(`bosh:${tugunlar.length - band.size}`);
    return { ok: true, n: p.length, ogoh, kiritma: { usul, a: String(Math.round(a * 1000) / 1000), b: String(Math.round(b * 1000) / 1000), ustun, qator, tugunlar } };
  }
  if (usul === 'kesim') {
    const t = tozaQatorlar(matn, (q) => q.length >= 4 && piketOqi(q[0]) != null && q.slice(1, 4).every(SONMI)); if ('xato' in t) return { ok: false, xato: t.xato };
    const g = new Map<number, KesimNuqta[]>();
    for (const q of t.q) { const pk = piketOqi(q[0])!; g.set(pk, [...(g.get(pk) ?? []), { o: q[1], z1: q[2], z2: q[3] }]); }
    return { ok: true, n: t.q.length, ogoh: [], kiritma: { usul, kesimlar: [...g].sort((x, y) => x[0] - y[0]).map(([pk, n]) => ({ pk: String(pk), f_kesish: '', f_tokish: '', nuqtalar: n.sort((x, y) => sonOqi(x.o)! - sonOqi(y.o)!) })) } };
  }
  const t = tozaQatorlar(matn, (q) => (q.length >= 3 && q.slice(1, 3).every(SONMI)) || (q.length === 2 && SONMI(q[1]))); if ('xato' in t) return { ok: false, xato: t.xato };
  return { ok: true, n: t.q.length, ogoh: [], kiritma: { usul, uzunlik: '', eni: '', maydon: '', loyiha_mm: '', nuqtalar: t.q.map((q) => (q.length >= 3 ? { nom: q[0], z1: q[1], z2: q[2], h_mm: '' } : { nom: q[0], z1: '', z2: '', h_mm: q[1] })) } };
}

/** Serverga ketadigan kiritma: bo'sh maydonsiz. */
export function kiritmaYuki(k: Kiritma): Record<string, unknown> {
  if (k.usul === 'setka') return { a: k.a, b: k.b, ustun: k.ustun, qator: k.qator, tugunlar: k.tugunlar.map((x) => (x.tashqi ? { tashqi: true } : { z1: x.z1, z2: x.z2 })) };
  if (k.usul === 'kesim') return { kesimlar: k.kesimlar.map((x) => (x.nuqtalar.length ? { pk: x.pk, nuqtalar: x.nuqtalar } : { pk: x.pk, f_kesish: x.f_kesish, f_tokish: x.f_tokish })) };
  if (k.usul === 'qatlam') return { uzunlik: k.uzunlik, eni: k.eni, maydon: k.maydon, loyiha_mm: k.loyiha_mm, nuqtalar: k.nuqtalar };
  return { dastur: k.dastur, kesish: k.kesish, tokish: k.tokish, maydon: k.maydon };
}

/* ───── Server javobi ───── */
export type HajmBog = { id: number; qatorId: number; kod: string | null; nom: string; birlik: string; olchov: Olchov; qism: number; olchovHajm: number; faktHajm: number; taklifHajm: number | null;
  /** null — taklif yuborilmagan (faqat bog'langan yoki faktda ko'proq). */ holat: 'qoralama' | 'tasdiqlangan' | 'rad' | null; qarorIzoh: string | null };
export type HajmYozuv = { id: number; raqam: string; sana: string; oldingiSana: string | null; joy: string; usul: HajmUsul; sirt1: Sirt; sirt2: Sirt; kesish: number | null; tokish: number | null; maydon: number | null;
  hisob: Record<string, unknown>; asbobNom: string; asbobRaqam: string | null; asbobTekshiruv: string; asbobAmal: string; bajardi: string; izoh: string | null; bekor: string | null; meniki: boolean; fayl: string | null; documentId: number | null; boglar: HajmBog[] };
export type HajmIsh = { qatorId: number; kod: string | null; nom: string; birlik: string; asos: 'm3' | 'm2' | 't'; koef: number; bolim: string | null; smetaHajm: number | null; faktHajm: number | null };
type Xom = Record<string, unknown>;
export const obyektmi = (x: unknown): x is Xom => !!x && typeof x === 'object' && !Array.isArray(x);
export const matn = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null);
/** numeric JSON da son yoki matn bo'lib kelishi mumkin; boshqasi — null. */
export const sonmi = (x: unknown): number | null => { const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN; return Number.isFinite(n) ? n : null; };
export const sanami = (x: unknown): string | null => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null);
const USULLAR: readonly string[] = ['setka', 'kesim', 'qatlam', 'dastur'];

function bogOqi(x: unknown): HajmBog | null {
  if (!obyektmi(x)) return null; const id = sonmi(x.id), q = sonmi(x.qator_id), o = sonmi(x.olchov_hajm), f = sonmi(x.fakt_hajm), qism = sonmi(x.qism);
  if (id == null || q == null || o == null || f == null || qism == null || !['kesish', 'tokish', 'maydon'].includes(String(x.olchov))) return null;
  return { id, qatorId: q, kod: matn(x.kod), nom: matn(x.nom) ?? `#${q}`, birlik: matn(x.birlik) ?? '', olchov: x.olchov as Olchov, qism, olchovHajm: o, faktHajm: f, taklifHajm: sonmi(x.taklif_hajm),
    holat: ['qoralama', 'tasdiqlangan', 'rad'].includes(String(x.holat)) ? (x.holat as HajmBog['holat']) : null, qarorIzoh: matn(x.qaror_izoh) };
}
/** Kutilmagan shakl — null: ekran «o'qilmadi» deydi, bo'sh ro'yxat ko'rsatmaydi. */
export type HajmRoyxat = { yozuvlar: HajmYozuv[]; ishlar: HajmIsh[]; /** server aytadi: shu odam yoza oladimi */ yozadi: boolean };
export function hajmRoyxatOqi(j: unknown): HajmRoyxat | null {
  if (!obyektmi(j) || j.ok !== true || !Array.isArray(j.yozuvlar) || !Array.isArray(j.ishlar)) return null;
  const yozuvlar: HajmYozuv[] = [];
  for (const x of j.yozuvlar) {
    if (!obyektmi(x)) return null; const id = sonmi(x.id), sana = sanami(x.sana), ts = sanami(x.asbob_tekshiruv_sana), ag = sanami(x.asbob_amal_gacha);
    if (id == null || !sana || !ts || !ag || !USULLAR.includes(String(x.usul)) || !Array.isArray(x.boglar)) return null;
    const boglar = x.boglar.map(bogOqi); if (boglar.some((b) => !b)) return null;
    yozuvlar.push({ id, raqam: matn(x.raqam) ?? '—', sana, oldingiSana: sanami(x.oldingi_sana), joy: matn(x.joy) ?? '—', usul: x.usul as HajmUsul, sirt1: x.sirt_1 === 'loyiha' ? 'loyiha' : 'haqiqiy', sirt2: x.sirt_2 === 'loyiha' ? 'loyiha' : 'haqiqiy',
      kesish: sonmi(x.kesish), tokish: sonmi(x.tokish), maydon: sonmi(x.maydon), hisob: obyektmi(x.hisob) ? x.hisob : {}, asbobNom: matn(x.asbob_nom) ?? '—', asbobRaqam: matn(x.asbob_raqam), asbobTekshiruv: ts, asbobAmal: ag,
      bajardi: matn(x.bajardi_fio) ?? '—', izoh: matn(x.izoh), bekor: x.holat === 'bekor' ? matn(x.bekor_sabab) ?? '—' : null, meniki: x.meniki === true, fayl: matn(x.fayl), documentId: sonmi(x.document_id), boglar: boglar as HajmBog[] });
  }
  const ishlar: HajmIsh[] = [];
  for (const x of j.ishlar) {
    if (!obyektmi(x)) return null; const q = sonmi(x.qator_id), k = sonmi(x.koef);
    if (q == null || !k || !['m3', 'm2', 't'].includes(String(x.asos))) return null;
    ishlar.push({ qatorId: q, kod: matn(x.kod), nom: matn(x.nom) ?? `#${q}`, birlik: matn(x.birlik) ?? '', asos: x.asos as HajmIsh['asos'], koef: k, bolim: matn(x.bolim), smetaHajm: sonmi(x.smeta_hajm), faktHajm: sonmi(x.fakt_hajm) });
  }
  return { yozuvlar, ishlar, yozadi: j.yozadi !== false };
}
/** Saqlangan hisobning kiritmasi (hujjat va «Davom ettirish»). */
export function kiritmaOqi(usul: HajmUsul, x: unknown): Kiritma | null {
  if (!obyektmi(x)) return null; const s = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : ''); const r = (v: unknown) => (Array.isArray(v) ? v.filter(obyektmi) : []);
  if (usul === 'setka') {
    const ustun = sonmi(x.ustun) ?? 0, qator = sonmi(x.qator) ?? 0; const t = r(x.tugunlar); if (t.length !== ustun * qator || t.length < 4) return null;
    return { usul, a: s(x.a), b: s(x.b), ustun, qator, tugunlar: t.map((n) => (n.tashqi === true ? { z1: '', z2: '', tashqi: true } : { z1: s(n.z1), z2: s(n.z2) })) };
  }
  if (usul === 'kesim') return { usul, kesimlar: r(x.kesimlar).map((k) => ({ pk: s(k.pk), f_kesish: s(k.f_kesish), f_tokish: s(k.f_tokish), nuqtalar: r(k.nuqtalar).map((n) => ({ o: s(n.o), z1: s(n.z1), z2: s(n.z2) })) })) };
  if (usul === 'qatlam') return { usul, uzunlik: s(x.uzunlik), eni: s(x.eni), maydon: s(x.maydon), loyiha_mm: s(x.loyiha_mm), nuqtalar: r(x.nuqtalar).map((n) => ({ nom: s(n.nom), z1: s(n.z1), z2: s(n.z2), h_mm: s(n.h_mm) })) };
  return { usul, dastur: s(x.dastur), kesish: s(x.kesish), tokish: s(x.tokish), maydon: s(x.maydon) };
}
/** Ish shu o'lchovga mosmi (server ham shuni tekshiradi). */
export const ishMosmi = (i: Pick<HajmIsh, 'asos'>, o: Olchov) => (o === 'maydon') === (i.asos === 'm2');
/** O'lchangan qism smeta birligida (server bilan bir qoida: 5 xonagacha). */
export function ishHajmi(i: Pick<HajmIsh, 'asos' | 'koef'>, qism: number, zichlik: number | null): number | null {
  if (i.asos === 't' && !zichlik) return null;
  return Math.round(((qism * (i.asos === 't' ? zichlik! : 1)) / i.koef) * 1e5 + 1e-7) / 1e5;
}
