/**
 * DOCX -> ko'rish modeli. Alohida kutubxona yo'q: mavjud `fflate` + kichik XML o'quvchi (ishchida DOMParser yo'q).
 * Xavfsizlik: natija — faqat ma'lumot (matn va o'lchamlar), HTML emas; React uni matn sifatida chizadi. Tashqi (External) bog'lanishlar,
 * havolalar, makroslar, maydon buyruqlari va o'rnatilgan obyektlar o'qilmaydi; rasm faqat arxiv ichidagi rastr fayldan olinadi.
 */
import { strFromU8, unzipSync } from 'fflate';

export type XmlTugun = { nom: string; a: Record<string, string>; b: XmlTugun[]; matn: string };

const entitet = (s: string) => (s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (_, x: string) => {
  if (x[0] === '#') { const c = x[1] === 'x' || x[1] === 'X' ? parseInt(x.slice(2), 16) : Number(x.slice(1)); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; }
  return ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[x.toLowerCase()];
}) : s);

/** DTD/entity kengaytirmaydi (billion laughs yo'q); chuqurlik 200 bilan cheklangan. */
export function xmlOqi(s: string): XmlTugun {
  const ildiz: XmlTugun = { nom: '', a: {}, b: [], matn: '' };
  const stek = [ildiz];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const ota = stek[stek.length - 1];
    if (m[1] !== undefined) ota.matn += m[1];
    else if (m[2] !== undefined) { if (stek.length > 1) stek.pop(); }
    else if (m[3] !== undefined) {
      const t: XmlTugun = { nom: m[3], a: {}, b: [], matn: '' };
      for (const x of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) t.a[x[1]] = entitet(x[2] ?? x[3] ?? '');
      ota.b.push(t);
      if (!m[5] && stek.length < 200) stek.push(t);
    } else if (m[6] !== undefined) ota.matn += entitet(m[6]);
  }
  return ildiz;
}

const bola = (t: XmlTugun | undefined, nom: string) => t?.b.find((x) => x.nom === nom);
const val = (t: XmlTugun | undefined, nom: string) => bola(t, nom)?.a['w:val'];
/** <w:b/> — yoqilgan; <w:b w:val="0"/> — o'chirilgan; yo'q — noma'lum (uslubdan olinadi). */
const bayroq = (t: XmlTugun | undefined, nom: string): boolean | undefined => {
  const x = bola(t, nom);
  return x ? !['0', 'false', 'none', 'off'].includes(x.a['w:val'] ?? '') : undefined;
};
function top(t: XmlTugun, nom: string): XmlTugun | undefined {
  for (const x of t.b) { if (x.nom === nom) return x; const y = top(x, nom); if (y) return y; }
  return undefined;
}

export type WordBelgi = { q?: boolean; k?: boolean; c?: boolean; ch?: boolean; olcham?: number; rang?: string; fon?: boolean; ust?: 'super' | 'sub' };
export type WordBolak = ({ tur: 'matn'; m: string } & WordBelgi) | { tur: 'uzilish' } | { tur: 'rasm'; i: number; w: number; h: number };
export type WordAbzas = {
  tur: 'abzas'; sarlavha?: number; tekis?: 'center' | 'right' | 'justify'; chap?: number; birinchi?: number; oldin?: number; keyin?: number;
  belgi?: string; bolaklar: WordBolak[];
};
export type WordKatak = { bloklar: WordBlok[]; cs: number; rs: number; fon?: string };
export type WordJadval = { tur: 'jadval'; kengliklar: number[]; qatorlar: WordKatak[][] };
export type WordBlok = WordAbzas | WordJadval | { tur: 'sahifa' };
export type WordHujjat = { sahifa: { w: number; chap: number; ong: number; ust: number }; bloklar: WordBlok[]; rasmlar: Array<{ bayt: Uint8Array | null; mime: string }>; kesilgan: boolean };

const px = (twip: string | number | undefined) => Math.round((Number(twip) || 0) / 15);
const RASTR: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
const MAX_BLOK = 20_000;
const MAX_YOZUV = 40 * 1024 * 1024;

type Uslub = { ota?: string; sarlavha?: number; belgi: WordBelgi; p?: XmlTugun };

function belgilar(rPr: XmlTugun | undefined): WordBelgi {
  if (!rPr) return {};
  const o: WordBelgi = {};
  const q = bayroq(rPr, 'w:b'); if (q !== undefined) o.q = q;
  const k = bayroq(rPr, 'w:i'); if (k !== undefined) o.k = k;
  const c = bayroq(rPr, 'w:u'); if (c !== undefined) o.c = c;
  const ch = bayroq(rPr, 'w:strike'); if (ch !== undefined) o.ch = ch;
  const sz = Number(val(rPr, 'w:sz')); if (sz > 0) o.olcham = sz / 2;
  const r = val(rPr, 'w:color'); if (r && /^[0-9a-f]{6}$/i.test(r)) o.rang = '#' + r;
  const h = val(rPr, 'w:highlight'); if (h && h !== 'none') o.fon = true;
  const v = val(rPr, 'w:vertAlign'); if (v === 'superscript') o.ust = 'super'; else if (v === 'subscript') o.ust = 'sub';
  return o;
}

const rimcha = (n: number) => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
  .reduce((s, [v, h]) => { while (n >= (v as number)) { s += h; n -= v as number; } return s; }, '');
function raqamMatni(n: number, fmt: string): string {
  const harf = String.fromCharCode(97 + ((n - 1) % 26));
  if (fmt === 'lowerLetter') return harf;
  if (fmt === 'upperLetter') return harf.toUpperCase();
  if (fmt === 'lowerRoman') return rimcha(n);
  if (fmt === 'upperRoman') return rimcha(n).toUpperCase();
  if (fmt === 'russianLower') return 'абвгдежзиклмнопрстуфхцчшщэюя'[(n - 1) % 28];
  return String(n);
}

export function wordModel(bayt: Uint8Array): WordHujjat {
  const zip = unzipSync(bayt, { filter: (f) => f.originalSize <= MAX_YOZUV && /^word\/(document\.xml|styles\.xml|numbering\.xml|_rels\/document\.xml\.rels|media\/[^/]+)$/.test(f.name) });
  if (!zip['word/document.xml']) throw new Error('DOCX_EMAS');
  const oqi = (n: string) => (zip[n] ? xmlOqi(strFromU8(zip[n])) : undefined);

  // Uslublar
  const uslublar = new Map<string, Uslub>();
  const st = oqi('word/styles.xml')?.b.find((x) => x.nom === 'w:styles');
  const asosiyR = belgilar(bola(bola(bola(st, 'w:docDefaults'), 'w:rPrDefault'), 'w:rPr'));
  const asosiyP = bola(bola(bola(st, 'w:docDefaults'), 'w:pPrDefault'), 'w:pPr');
  let odatiy = '';
  for (const s of st?.b ?? []) {
    if (s.nom !== 'w:style' || !s.a['w:styleId']) continue;
    const nom = (val(s, 'w:name') ?? '').toLowerCase();
    const daraja = /^(?:heading|заголовок) (\d)$/.exec(nom)?.[1] ?? (nom === 'title' || nom === 'название' ? '1' : undefined);
    const ol = val(bola(s, 'w:pPr'), 'w:outlineLvl');
    uslublar.set(s.a['w:styleId'], { ota: val(s, 'w:basedOn'), sarlavha: daraja ? Number(daraja) : ol != null && Number(ol) < 6 ? Number(ol) + 1 : undefined, belgi: belgilar(bola(s, 'w:rPr')), p: bola(s, 'w:pPr') });
    if (s.a['w:type'] === 'paragraph' && s.a['w:default'] === '1') odatiy = s.a['w:styleId'];
  }
  const zanjir = (id: string | undefined) => {
    const out: Uslub[] = [];
    for (let i = 0; id && i < 12; i++) { const u = uslublar.get(id); if (!u) break; out.unshift(u); id = u.ota; }
    return out;
  };

  // Ro'yxatlar
  const nm = oqi('word/numbering.xml')?.b.find((x) => x.nom === 'w:numbering');
  const mavhum = new Map((nm?.b ?? []).filter((x) => x.nom === 'w:abstractNum').map((x) => [x.a['w:abstractNumId'], x.b.filter((l) => l.nom === 'w:lvl')]));
  const raqamlar = new Map((nm?.b ?? []).filter((x) => x.nom === 'w:num').map((x) => [x.a['w:numId'], val(x, 'w:abstractNumId') ?? '']));
  const sanoq = new Map<string, number[]>();
  const belgiOl = (numId: string, daraja: number): { belgi: string; p?: XmlTugun } | null => {
    const aid = raqamlar.get(numId); if (aid === undefined) return null;
    const darajalar = mavhum.get(aid); if (!darajalar) return null;
    const lvl = (i: number) => darajalar.find((l) => Number(l.a['w:ilvl']) === i);
    const l = lvl(daraja); if (!l) return null;
    const s = sanoq.get(aid) ?? []; sanoq.set(aid, s);
    s[daraja] = s[daraja] == null ? Number(val(l, 'w:start') ?? 1) : s[daraja] + 1;
    s.length = daraja + 1;
    const fmt = val(l, 'w:numFmt') ?? 'decimal';
    const belgi = fmt === 'bullet' ? '•' : fmt === 'none' ? '' : (val(l, 'w:lvlText') ?? '%1.').replace(/%(\d)/g, (_, d: string) => {
      const i = Number(d) - 1;
      return raqamMatni(s[i] ?? Number(val(lvl(i), 'w:start') ?? 1), val(lvl(i), 'w:numFmt') ?? 'decimal');
    });
    return { belgi, p: bola(l, 'w:pPr') };
  };

  // Rasmlar: faqat arxiv ichidagi rastr. Tashqi manzil hech qachon olinmaydi.
  const bog = new Map<string, string>();
  for (const r of oqi('word/_rels/document.xml.rels')?.b.find((x) => x.nom === 'Relationships')?.b ?? []) {
    if (r.a.TargetMode === 'External' || !/\/image$/.test(r.a.Type ?? '')) continue;
    bog.set(r.a.Id, r.a.Target.startsWith('/') ? r.a.Target.slice(1) : 'word/' + r.a.Target);
  }
  const rasmlar: WordHujjat['rasmlar'] = []; const rasmIdx = new Map<string, number>();
  const rasm = (rid: string | undefined): number | null => {
    const yol = rid ? bog.get(rid) : undefined;
    if (!yol) return null;
    let i = rasmIdx.get(yol);
    if (i === undefined) {
      const mime = RASTR[yol.split('.').pop()!.toLowerCase()];
      i = rasmlar.push({ bayt: mime && zip[yol] ? zip[yol] : null, mime: mime ?? '' }) - 1;
      rasmIdx.set(yol, i);
    }
    return i;
  };

  let bloklarSoni = 0; let kesilgan = false;

  const abzas = (p: XmlTugun, tashqi: WordBlok[]) => {
    const pPr = bola(p, 'w:pPr');
    const uslubId = val(pPr, 'w:pStyle') ?? odatiy;
    const z = zanjir(uslubId);
    const uslubBelgi = Object.assign({}, asosiyR, ...z.map((u) => u.belgi)) as WordBelgi;
    const num = bola(pPr, 'w:numPr') ?? [...z].reverse().map((u) => bola(u.p, 'w:numPr')).find(Boolean);
    const royxat = num ? belgiOl(val(num, 'w:numId') ?? '', Number(val(num, 'w:ilvl') ?? 0)) : null;
    const pz = [asosiyP, ...z.map((u) => u.p), royxat?.p, pPr];
    const attr = (nom: string, a: string) => { let v: string | undefined; for (const x of pz) v = bola(x, nom)?.a[a] ?? v; return v; };
    const jc = attr('w:jc', 'w:val');
    const a: WordAbzas = { tur: 'abzas', bolaklar: [] };
    const sarlavha = [...z].reverse().find((u) => u.sarlavha)?.sarlavha; if (sarlavha) a.sarlavha = Math.min(sarlavha, 6);
    if (jc === 'center') a.tekis = 'center'; else if (jc === 'right' || jc === 'end') a.tekis = 'right'; else if (jc === 'both' || jc === 'distribute') a.tekis = 'justify';
    const chap = px(attr('w:ind', 'w:left') ?? attr('w:ind', 'w:start')); if (chap) a.chap = chap;
    const ilk = px(attr('w:ind', 'w:firstLine')) - px(attr('w:ind', 'w:hanging')); if (ilk) a.birinchi = ilk;
    const oldin = attr('w:spacing', 'w:before'), keyin = attr('w:spacing', 'w:after');
    if (oldin != null) a.oldin = px(oldin);
    if (keyin != null) a.keyin = px(keyin);
    if (royxat) a.belgi = royxat.belgi;
    if (bayroq(pPr, 'w:pageBreakBefore')) tashqi.push({ tur: 'sahifa' });

    const yur = (t: XmlTugun) => {
      for (const x of t.b) {
        if (x.nom === 'w:r') yugur(x);
        // Havola, o'zgartirish (qo'shilgan), maydon natijasi, kontent boshqaruvi — ichidagi matn olinadi. O'chirilgan matn (w:del) emas.
        else if (['w:hyperlink', 'w:ins', 'w:smartTag', 'w:sdt', 'w:sdtContent', 'w:fldSimple', 'w:moveTo'].includes(x.nom)) yur(x);
      }
    };
    const yugur = (r: XmlTugun) => {
      const rPr = bola(r, 'w:rPr');
      const b = { ...uslubBelgi, ...Object.assign({}, ...zanjir(val(rPr, 'w:rStyle')).map((u) => u.belgi)) as WordBelgi, ...belgilar(rPr) };
      if (bayroq(rPr, 'w:vanish')) return;
      for (const x of r.b) {
        if (x.nom === 'w:t') a.bolaklar.push({ tur: 'matn', m: x.matn, ...b });
        else if (x.nom === 'w:tab') a.bolaklar.push({ tur: 'matn', m: '\t', ...b });
        else if (x.nom === 'w:noBreakHyphen') a.bolaklar.push({ tur: 'matn', m: '‑', ...b });
        else if (x.nom === 'w:br') { if (x.a['w:type'] === 'page') { tashqi.push({ ...a, bolaklar: a.bolaklar.splice(0) }, { tur: 'sahifa' }); delete a.belgi; } else a.bolaklar.push({ tur: 'uzilish' }); }
        else if (x.nom === 'w:drawing' || x.nom === 'w:pict' || x.nom === 'w:object' || x.nom === 'mc:AlternateContent') {
          const blip = top(x, 'a:blip'), eski = top(x, 'v:imagedata');
          const i = rasm(blip?.a['r:embed'] ?? eski?.a['r:id']);
          const ext = top(x, 'wp:extent');
          if (i != null) a.bolaklar.push({ tur: 'rasm', i, w: Math.round((Number(ext?.a.cx) || 0) / 9525), h: Math.round((Number(ext?.a.cy) || 0) / 9525) });
        }
      }
    };
    yur(p);
    tashqi.push(a);
  };

  const jadval = (t: XmlTugun): WordJadval => {
    const kengliklar = (bola(t, 'w:tblGrid')?.b ?? []).filter((x) => x.nom === 'w:gridCol').map((x) => px(x.a['w:w']));
    const qatorlar: WordKatak[][] = [];
    const ochiq = new Map<number, WordKatak>(); // ustun -> vertikal birlashma boshi
    const qatorTugunlari = t.b.flatMap((x) => (x.nom === 'w:tr' ? [x] : x.nom === 'w:sdt' ? (bola(x, 'w:sdtContent')?.b ?? []).filter((y) => y.nom === 'w:tr') : []));
    for (const tr of qatorTugunlari) {
      const qator: WordKatak[] = [];
      let c = Number(val(bola(tr, 'w:trPr'), 'w:gridBefore') ?? 0);
      for (const tc of tr.b.filter((x) => x.nom === 'w:tc')) {
        const tcPr = bola(tc, 'w:tcPr');
        const cs = Math.max(1, Number(val(tcPr, 'w:gridSpan') ?? 1));
        const vm = bola(tcPr, 'w:vMerge');
        const boshi = ochiq.get(c);
        if (vm && vm.a['w:val'] !== 'restart' && boshi) { boshi.rs++; c += cs; continue; }
        const fon = bola(tcPr, 'w:shd')?.a['w:fill'];
        const katak: WordKatak = { bloklar: bloklar(tc), cs, rs: 1, ...(fon && /^[0-9a-f]{6}$/i.test(fon) ? { fon: '#' + fon } : {}) };
        if (vm) ochiq.set(c, katak); else ochiq.delete(c);
        qator.push(katak); c += cs;
      }
      qatorlar.push(qator);
    }
    return { tur: 'jadval', kengliklar, qatorlar };
  };

  function bloklar(t: XmlTugun): WordBlok[] {
    const out: WordBlok[] = [];
    for (const x of t.b) {
      if (bloklarSoni > MAX_BLOK) { kesilgan = true; break; }
      if (x.nom === 'w:p') { bloklarSoni++; abzas(x, out); }
      else if (x.nom === 'w:tbl') { bloklarSoni++; out.push(jadval(x)); }
      else if (x.nom === 'w:sdt') { const c = bola(x, 'w:sdtContent'); if (c) out.push(...bloklar(c)); }
    }
    return out;
  }

  const body = bola(bola(oqi('word/document.xml'), 'w:document'), 'w:body');
  if (!body) throw new Error('DOCX_EMAS');
  const sect = bola(body, 'w:sectPr');
  const olcham = bola(sect, 'w:pgSz'), hoshiya = bola(sect, 'w:pgMar');
  const sahifa = {
    w: px(olcham?.a['w:w']) || 794,
    chap: px(hoshiya?.a['w:left'] ?? 1440), ong: px(hoshiya?.a['w:right'] ?? 1440), ust: px(hoshiya?.a['w:top'] ?? 1440),
  };
  return { sahifa, bloklar: bloklar(body), rasmlar, kesilgan };
}
