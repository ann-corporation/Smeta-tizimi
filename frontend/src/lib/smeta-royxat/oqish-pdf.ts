/**
 * PDF matn elementlari (koordinatalari bilan) → jadval qatorlari. Toza: pdf.js kerak emas.
 * Asosiy qiyinchilik — nom ustuni bir necha satrga bo'linadi, №/birlik/miqdor esa katak o'rtasida turadi: nom satrlari
 * tayanch qatorga (№ yoki o'lchovi bor satr) oraliq masofalari bo'yicha biriktiriladi.
 */
import { qatorlarYig, type JQator, type Katak as PKatak, type MatnBo } from '../loyiha-smeta/jadval';
import { birlikKatagimi, hajmOqi, harfSoni, raqamOqi, toza } from './oqish-katak';
import { davomi, kattaHarfli, kichikBosh, maxsusMatn, nomUla, ochiqNom, type IchkiVaraq } from './oqish-jadval';
import { sarlavhaDavomimi, ustunlarniAjrat, ustunRaqamlarimi, ustunTaxmin, type Ustunlar } from './oqish-ustun';

const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };
const asos = (b: MatnBo): number => b.y + b.h;

/** Daraja raqami («м» + ko'tarilgan «2») oldingi elementga ulanadi — aks holda alohida satr bo'lib qoladi. */
function darajaUla(items: readonly MatnBo[]): MatnBo[] {
  const out: MatnBo[] = [];
  for (const it of items) {
    const a = out.at(-1);
    if (a && /^[23]$/.test(it.s.trim()) && /[мm]$/iu.test(a.s) && a.sahifa === it.sahifa && it.h < a.h && Math.abs(it.x - (a.x + a.w)) < a.h * 0.3 && Math.abs(asos(it) - asos(a)) < a.h * 0.8) {
      out[out.length - 1] = { ...a, s: a.s + it.s.trim(), w: it.x + it.w - a.x };
    } else out.push({ ...it });
  }
  return out;
}

/** Bir satrdagi elementlar matni: bo'shliq — haqiqiy oraliq bo'lsa. */
function boMatni(bo: readonly MatnBo[]): string {
  let s = ''; let x1 = 0;
  for (const b of [...bo].sort((p, q) => p.x - q.x)) { s += (s && b.x - x1 > b.h * 0.12 ? ' ' : '') + b.s; x1 = b.x + b.w; }
  return toza(s);
}

type Ust = { x0: number; x1: number; matn: string };
/** Sarlavha satrlari kataklarini x bo'yicha ustunlarga yig'adi; ikki va undan ko'p ostki katakni qoplagan katak — guruh nomi. */
function sarlavhaUstunlari(satrlar: readonly JQator[]): Ust[] {
  const hamma = satrlar.flatMap((q, r) => q.kataklar.map(k => ({ k, r })));
  const kesishadi = (a: { x0: number; x1: number }, b: { x0: number; x1: number }) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0;
  const guruh = hamma.filter(({ k, r }) => {
    const ost = hamma.filter(o => o.r > r && kesishadi(o.k, k)).sort((a, b) => a.k.x0 - b.k.x0);
    return ost.some((o, i) => i > 0 && o.r === ost[i - 1].r && o.k.x0 > ost[i - 1].k.x1);
  });
  const ust: Ust[] = [];
  for (const { k } of hamma.filter(h => !guruh.includes(h))) {
    const u = ust.find(x => kesishadi(x, k));
    if (u) { u.x0 = Math.min(u.x0, k.x0); u.x1 = Math.max(u.x1, k.x1); u.matn = nomUla(u.matn, k.matn); } else ust.push({ x0: k.x0, x1: k.x1, matn: k.matn });
  }
  for (const { k } of guruh) for (const u of ust) if (kesishadi(u, k)) u.matn = `${k.matn} ${u.matn}`;
  return ust.map(u => ({ ...u, matn: toza(u.matn).replace(/-\s+(?=во(?:\s|$))/u, '-') })).sort((a, b) => a.x0 - b.x0);
}

const sofSon = (k: PKatak): boolean => /^\d+(?:[.,]\d+)?$/.test(toza(k.matn));
type Topilgan = { bosh: number; oxir: number; ust: Ust[]; u: Ustunlar; raqamlar: number | null };

/** `i` dan boshlanadigan sarlavha (1–5 satr): eng ko'p tanilgan ustun, so'ng eng qisqa blok. */
function sarlavhaTop(q: readonly JQator[], i: number): Topilgan | null {
  let eng: (Topilgan & { ball: number }) | null = null;
  for (let b = i; b < Math.min(i + 4, q.length); b++) for (let n = 1; n <= 5 && b + n <= q.length; n++) {
    const blok = q.slice(b, b + n);
    const oxirgi = blok[n - 1];
    if (oxirgi.sahifa !== q[b].sahifa || oxirgi.kataklar.some(k => sofSon(k) || birlikKatagimi(k.matn))) break;
    if (n > 1 && oxirgi.y - blok[n - 2].y > 40) break;
    const ust = sarlavhaUstunlari(blok);
    const u = ust.length > 1 ? ustunlarniAjrat(ust.map(x => x.matn)) : null;
    if (!u || u.nom < 0) continue;
    const ball = [u.tartib, u.nom, u.birlik, u.hajm, u.kod, u.izoh].filter(x => x >= 0).length + u.hajmBoshqa.length + u.tashlanadigan.length;
    if (!eng || ball > eng.ball || (ball === eng.ball && n < eng.oxir - eng.bosh + 1)) eng = { bosh: b, oxir: b + n - 1, ust, u, raqamlar: null, ball };
  }
  if (!eng || eng.bosh !== i) return null;
  // Pastda qolgan bo'lak («изм.», «п/п»).
  while (q[eng.oxir + 1]?.sahifa === q[i].sahifa && q[eng.oxir + 1].y - q[eng.oxir].y < 25 && sarlavhaDavomimi(q[eng.oxir + 1].kataklar.map(k => k.matn))) {
    const ust = sarlavhaUstunlari(q.slice(i, eng.oxir + 2)); const u = ustunlarniAjrat(ust.map(x => x.matn));
    if (!u || ust.length < eng.ust.length) break;
    eng = { ...eng, oxir: eng.oxir + 1, ust, u };
  }
  const keyingi = q[eng.oxir + 1];
  if (keyingi && ustunRaqamlarimi(keyingi.kataklar.map(k => k.matn), -1)) eng.raqamlar = eng.oxir + 1;
  return eng;
}

/** Ustun chegaralari: qo'shni sarlavhalar markazlari orasida eng kam matn kesib o'tadigan eng keng yo'lak. */
function chegaralar(ust: readonly Ust[], satrlar: readonly JQator[]): number[] {
  const bo = satrlar.flatMap(q => q.kataklar.flatMap(k => k.bo));
  return ust.slice(1).map((o, i) => {
    const a = ust[i]; const x0 = Math.min(a.x0 + 1, (a.x0 + a.x1) / 2); const x1 = Math.max(o.x1 - 1, (o.x0 + o.x1) / 2);
    let engKam = Infinity; let eng: [number, number] = [a.x1, o.x0]; let boshi = -1; let son = -1;
    const yop = (x: number) => { if (boshi >= 0 && (son < engKam || (son === engKam && x - boshi > eng[1] - eng[0]))) { engKam = son; eng = [boshi, x]; } };
    for (let x = x0; x <= x1; x += 1) {
      // Sarlavhaning o'zi ham to'siq: chegara sarlavha so'zini kesmasin.
      const n = bo.filter(b => b.x < x && b.x + b.w > x).length + (x > a.x0 && x < a.x1 ? 1000 : 0) + (x > o.x0 && x < o.x1 ? 1000 : 0);
      if (n !== son) { yop(x); boshi = x; son = n; }
    }
    yop(x1);
    return (eng[0] + eng[1]) / 2;
  });
}

/** `y` — satrning asosiy chizig'i, `yn` — undagi nom matniniki (bir oz farq qilishi mumkin). */
type Satr = { y: number; yn: number; h: number; qator: number; kat: string[] };
function satrlargaBol(q: readonly JQator[], cheg: readonly number[], raqam: (j: JQator) => number, nom = -1): Satr[] {
  return q.map(j => {
    const ust: MatnBo[][] = Array.from({ length: cheg.length + 1 }, () => []);
    // Butun satr bitta uzun matn bo'lsa (birlashtirilgan katak) — bo'linmaydi, boshlangan ustunida qoladi.
    for (const b of j.kataklar.flatMap(k => k.bo)) {
      const m = b.x + Math.min(b.w / 2, b.h * 2); let c = cheg.findIndex(x => m < x); if (c < 0) c = cheg.length;
      ust[c].push(b);
    }
    const bo = j.kataklar.flatMap(k => k.bo);
    return { y: median(bo.map(asos)), yn: median((ust[nom]?.length ? ust[nom] : bo).map(asos)), h: median(bo.map(b => b.h)), qator: raqam(j), kat: ust.map(boMatni) };
  });
}

type Tekis = 'orta' | 'yuqori' | 'past';
type Tuzilgan = { kat: string[]; qator: number; kop: boolean; mustaqil: boolean };

/**
 * Satrlarni jadval qatorlariga bo'ladi (dinamik dasturlash): har bo'lak — bitta katak qatori (ko'pi bilan bitta № va bitta
 * o'lchov satri) yoki yakka satr (bo'lim, izoh). Narx uch dalildan: o'lchov satrining nomga nisbatan o'rni (`tekis` — butun
 * hujjat uchun bir xil), satrlar oralig'i va matn (kichik harf bilan boshlanish, tugallanmagan nom).
 */
function qatorlarniTuz(s: readonly Satr[], u: Ustunlar, tekis: Tekis): { narx: number; qatorlar: Tuzilgan[] } {
  const nom = (x: Satr) => x.kat[u.nom];
  const olchov = (x: Satr) => (u.birlik >= 0 && birlikKatagimi(x.kat[u.birlik])) || (u.hajm >= 0 && hajmOqi(x.kat[u.hajm]).hajm != null);
  const raqamli = (x: Satr) => u.tartib >= 0 && /^\d/.test(x.kat[u.tartib]) && raqamOqi(x.kat[u.tartib]) != null;
  const begona = (x: Satr) => !olchov(x) && !raqamli(x) && (nom(x) === '' || x.kat.some((v, i) => v !== '' && ![u.nom, u.izoh, u.kod].includes(i)));
  const nomlilar = s.filter(x => nom(x) !== '' && !begona(x));
  const h = median(s.map(x => x.h)) || 1; const p = h * 1.2;
  const oraliq = nomlilar.slice(1).map((x, i) => x.yn - nomlilar[i].yn).filter(g => g > 0);
  const kichik = Math.min(h * 1.5, ...oraliq);
  const farqli = oraliq.filter(g => g > kichik * 1.2).length >= Math.max(2, oraliq.length * 0.2);
  // Nomlari kichik harfda yozilgan ro'yxat: bosh harf belgisi ishlamaydi.
  const kichikHarfli = nomlilar.filter(x => !kichikBosh(nom(x))).length < s.filter(olchov).length * 0.4;

  const kattaKam = nomlilar.filter(x => kattaHarfli(nom(x))).length < nomlilar.length * 0.4;
  const raqamliJadval = s.filter(raqamli).length > s.filter(olchov).length * 0.6;
  const bolakNarxi = (a: number, b: number): number => {
    const bl = s.slice(a, b + 1);
    if (bl.some(begona)) return a === b ? 0 : Infinity;
    const m = bl.filter(olchov); const r = bl.filter(raqamli); const n = bl.filter(x => nom(x) !== '');
    if (r.length > 1) return Infinity;
    // Birlik va miqdor ikki satrga tushishi mumkin, lekin har biri bir marta.
    if (m.length > 1 && (m.length > 2 || [u.birlik, u.hajm].some(c => c < 0 || m.filter(x => x.kat[c] !== '').length > 1))) return Infinity;
    if (!n.length) return 4;
    let c = 0;
    const y0 = n[0].yn; const y1 = n.at(-1)!.yn;
    if (m.length) {
      const y = (m[0].y + m.at(-1)!.y) / 2;
      const joy = tekis === 'orta' ? (y0 + y1) / 2 : tekis === 'yuqori' ? y0 : y1;
      c += 2 * Math.max(0, Math.abs(y - joy) / p - 0.15);
      if (!r.length && raqamliJadval) c += 0.5;
    } else c += 0.6;
    if (r.length && !(m.length && m[0] === r[0])) c += Math.min(Math.abs(r[0].y - y0), Math.abs(r[0].y - (y0 + y1) / 2)) / p;
    if (!kichikHarfli && davomi('', nom(n[0]))) c += 1.2;
    for (let i = 1; i < n.length; i++) {
      const o = nom(n[i - 1]); const k = nom(n[i]); const g = n[i].yn - n[i - 1].yn;
      c += 3 * Math.max(0, (g - kichik * 1.15) / p);
      if (kichikHarfli ? !ochiqNom(o) : !davomi(o, k)) c += 1;
      if (maxsusMatn(k) || maxsusMatn(o) || (kattaKam && (kattaHarfli(k) || kattaHarfli(o)))) c += 1.5;
    }
    return c;
  };
  /** Ikki bo'lak chegarasi: oldingi nom tugallanmagan yoki oraliq «ichki» darajada zich bo'lsa — shubhali. */
  const chegaraNarxi = (i: number): number => {
    const a = s.slice(0, i).findLast(x => nom(x) !== ''); const b = s.slice(i).find(x => nom(x) !== '');
    if (!a || !b || begona(a) || begona(b)) return 0;
    return (farqli && b.yn - a.yn <= kichik * 1.1 ? 0.7 : 0) + (ochiqNom(nom(a)) ? 0.6 : 0);
  };

  const eng: number[] = [0]; const dan: number[] = [0];
  for (let j = 1; j <= s.length; j++) {
    eng[j] = Infinity;
    for (let i = j - 1; i >= Math.max(0, j - 14); i--) {
      const c = eng[i] + bolakNarxi(i, j - 1) + (i ? chegaraNarxi(i) : 0);
      if (c < eng[j] - 1e-9) { eng[j] = c; dan[j] = i; }
    }
  }
  const qatorlar: Tuzilgan[] = [];
  for (let j = s.length; j > 0; j = dan[j]) {
    const bl = s.slice(dan[j], j);
    qatorlar.unshift({
      kat: bl.reduce<string[]>((acc, x) => x.kat.map((v, c) => nomUla(acc[c] ?? '', v)), []),
      qator: (bl.find(olchov) ?? bl.find(raqamli) ?? bl[0]).qator, kop: bl.filter(x => nom(x) !== '').length > 1, mustaqil: dan[j] > 0 && !begona(bl[0]),
    });
  }
  return { narx: eng[s.length], qatorlar };
}

/** Sarlavhasiz PDF: ≥3 katakli satrlar x-oraliqlaridan ustunlar. */
function ustunsizTop(q: readonly JQator[]): Ust[] {
  const ust: Ust[] = [];
  for (const j of q.filter(x => x.kataklar.length >= 3)) for (const k of j.kataklar) {
    const kes = ust.filter(u => Math.min(u.x1, k.x1) - Math.max(u.x0, k.x0) > 0);
    if (!kes.length) { ust.push({ x0: k.x0, x1: k.x1, matn: '' }); continue; }
    kes[0].x0 = Math.min(k.x0, ...kes.map(u => u.x0)); kes[0].x1 = Math.max(k.x1, ...kes.map(u => u.x1));
    for (const u of kes.slice(1)) ust.splice(ust.indexOf(u), 1);
  }
  ust.sort((a, b) => a.x0 - b.x0);
  // № nomning birinchi satrida, o'lchov boshqa satrda: «1 | nom» ikki katakli satrlardan № ustuni.
  const r = q.flatMap(x => (x.kataklar.length === 2 && ust.length && x.kataklar[0].x1 < ust[0].x0 && raqamOqi(x.kataklar[0].matn) ? [x.kataklar[0]] : []));
  if (r.length > 1) ust.unshift({ x0: Math.min(...r.map(k => k.x0)), x1: Math.max(...r.map(k => k.x1)), matn: '' });
  return ust;
}

/** PDF elementlari → yadro uchun varaqlar (har sahifa alohida, bitta uzluksiz hujjat). */
export function pdfVaraqlari(items: readonly MatnBo[]): IchkiVaraq[] {
  const toza2 = darajaUla(items.filter(i => i.s.trim()));
  if (!toza2.length) return [];
  const h = median(toza2.map(i => i.h));
  const q = qatorlarYig(toza2, { yTol: Math.max(2, h * 0.33), bosh: Math.max(3, h * 0.55) });
  const sahifalar = [...new Set(q.map(j => j.sahifa))];
  const raqam = new Map<JQator, number>();
  for (const sh of sahifalar) q.filter(j => j.sahifa === sh).forEach((j, i) => raqam.set(j, i + 1));
  const rq = (j: JQator) => raqam.get(j)!;

  const sar: Topilgan[] = [];
  for (let i = 0; i < q.length; i++) { const s = sarlavhaTop(q, i); if (s) { sar.push(s); i = s.raqamlar ?? s.oxir; } }

  let taxmin: { cheg: number[]; u: Ustunlar } | null = null;
  if (!sar.length) {
    const ust = ustunsizTop(q);
    if (ust.length >= 3) {
      const cheg = ust.slice(1).map((o, i) => (ust[i].x1 + o.x0) / 2);
      const u = ustunTaxmin(satrlargaBol(q.filter(j => j.kataklar.length >= 2), cheg, rq).map(s => s.kat));
      if (u && u.birlik >= 0 && u.hajm >= 0) taxmin = { cheg, u };
    }
    if (!taxmin) return sahifalar.map((sh, i) => { const p = q.filter(j => j.sahifa === sh); return { sahifa: sh, davom: i > 0, satrlar: true, rows: p.map(j => [j.kataklar.map(k => boMatni(k.bo)).join('  ')]), raqamlar: p.map(rq) }; });
  }

  // Bo'laklar: sarlavha qatorlari tayyor, tana satrlari esa tekislash hujjat bo'yicha tanlangandan keyin tuziladi.
  type Bolak = { sahifa: number; tayyor: Array<{ kat: string[]; qator: number }> } | { sahifa: number; satrlar: Satr[]; u: Ustunlar };
  const bolaklar: Bolak[] = [];
  let joriy: { cheg: number[]; u: Ustunlar } | null = taxmin;
  for (const sh of sahifalar) {
    const i0 = q.findIndex(j => j.sahifa === sh); const i1 = q.findLastIndex(j => j.sahifa === sh) + 1;
    const bl = sar.filter(s => s.bosh >= i0 && s.bosh < i1);
    const jadval = (a: number, b: number) => {
      if (a >= b) return;
      const p = q.slice(a, b);
      if (joriy) bolaklar.push({ sahifa: sh, satrlar: satrlargaBol(p, joriy.cheg, rq, joriy.u.nom), u: joriy.u });
      else bolaklar.push({ sahifa: sh, tayyor: p.map(j => ({ kat: [j.kataklar.map(k => boMatni(k.bo)).join(' ')], qator: rq(j) })) });
    };
    jadval(i0, bl[0]?.bosh ?? i1);
    bl.forEach((s, k) => {
      const oxir = bl[k + 1]?.bosh ?? i1; const tana = q.slice((s.raqamlar ?? s.oxir) + 1, oxir);
      // Sahifa oxirida qolgan sarlavha: ustun yo'laklari keyingi sahifa satrlaridan olinadi.
      const cheg = chegaralar(s.ust, tana.length ? tana : q.slice(i1));
      let u = s.u;
      if (u.birlik < 0 || u.hajm < 0) u = ustunTaxmin(satrlargaBol(tana, cheg, rq).map(x => x.kat), u) ?? u;
      joriy = { cheg, u };
      bolaklar.push({ sahifa: sh, tayyor: [{ kat: s.ust.map(x => x.matn), qator: rq(q[s.bosh]) }, ...(s.raqamlar != null ? [{ kat: q[s.raqamlar].kataklar.map(x => x.matn), qator: rq(q[s.raqamlar]) }] : [])] });
      jadval((s.raqamlar ?? s.oxir) + 1, oxir);
    });
  }
  const variant = (['orta', 'yuqori', 'past'] as const).map(t => {
    const r = bolaklar.map(b => ('satrlar' in b ? qatorlarniTuz(b.satrlar, b.u, t) : null));
    return { r, narx: r.reduce((a, x) => a + (x?.narx ?? 0), 0) };
  }).reduce((a, b) => (b.narx < a.narx - 1e-9 ? b : a));

  return sahifalar.map((sh, i) => {
    const v: IchkiVaraq & { raqamlar: number[]; kop: Set<number>; mustaqil: Set<number> } = { sahifa: sh, davom: i > 0, rows: [], raqamlar: [], kop: new Set(), mustaqil: new Set() };
    bolaklar.forEach((b, k) => {
      if (b.sahifa !== sh) return;
      for (const r of 'satrlar' in b ? variant.r[k]!.qatorlar : b.tayyor.map(x => ({ ...x, kop: false, mustaqil: false }))) {
        if (r.kop) v.kop.add(v.rows.length);
        if (r.mustaqil) v.mustaqil.add(v.rows.length);
        v.rows.push(r.kat); v.raqamlar.push(r.qator);
      }
    });
    return v;
  });
}

/** Matni yo'q (yoki faqat skaner belgisi bor) sahifalar. */
export function skanlar(items: readonly MatnBo[], sahifalar: number): number[] {
  return Array.from({ length: sahifalar }, (_, i) => i + 1).filter(p => harfSoni(items.filter(i => i.sahifa === p).map(i => i.s).join(' ').replace(/(?:scanned (?:by|with)|отсканировано[^\n]*|cam\s?scanner)/giu, '')) < 3);
}
