/**
 * dxf.ts — matnli (ASCII) DXF chizmasidan yozuvlar va to'g'ri chiziqlar, kutubxonasiz. Chiqishi PDF o'quvchisiniki bilan bir xil (`MatnBo`, `Chiziq`; y pastga o'sadi),
 * shuning uchun shtamp, spetsifikatsiya va pardoz jadvallari bitta kod bilan o'qiladi. Har layout (yoki modeldagi har shtampli varaq) — alohida sahifa.
 * O'qilmagan narsa yashirilmaydi: o'chirilgan qatlam va yopiq (proxy) obyektlar soni `ogoh` da qaytadi.
 */
import { t } from '../../i18n/til';
import type { MatnBo } from './jadval';
import type { Chiziq } from './pdf-oqish';

export type DxfSahifa = { nom: string; chiziqlar: Chiziq[]; };
export type DxfMatn = { items: MatnBo[]; sahifalar: DxfSahifa[]; ogoh: Array<{ matn: string; /** Mazmuni o'qib bo'lmadi: ro'yxat to'liq bo'lmasligi mumkin. */ yopiq: boolean }> };
type Juft = [number, string];
type Ob = { tur: string; j: Juft[] };
type M = readonly [number, number, number, number, number, number];
type Yozuv = { s: string; x: number; y: number; w: number; h: number; tik: boolean; joy: string };
type Kesma = Chiziq & { joy: string };

const MAX_OBYEKT = 2_000_000, MAX_CHUQUR = 8;
const birlik: M = [1, 0, 0, 1, 0, 0];
const kop = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const nuqta = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const ol = (o: Ob, k: number): string | undefined => o.j.find(z => z[0] === k)?.[1];
const son = (o: Ob, k: number, d = 0): number => { const v = Number(ol(o, k)); return Number.isFinite(v) && ol(o, k) != null ? v : d; };

/** Fayl matni: yangi formatlar (AC1021+) UTF-8, eskilari $DWGCODEPAGE bo'yicha (bizda odatda ANSI_1251). */
export function dxfDekod(b: Uint8Array): string {
  const bosh = new TextDecoder('latin1').decode(b.subarray(0, 20000)), ver = Number(/\$ACADVER\s+1\s+AC(\d+)/.exec(bosh)?.[1] ?? 0), cp = /\$DWGCODEPAGE\s+3\s+(?:ANSI_)?(\d{3,4})/i.exec(bosh)?.[1] ?? '1251';
  if (ver >= 1021) return new TextDecoder('utf-8').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { /* bir baytli kodlash */ }
  try { return new TextDecoder(`windows-${cp}`).decode(b); } catch { return new TextDecoder('windows-1251').decode(b); }
}
export const dxfmi = (b: Uint8Array): boolean => /^(?:\uFEFF|ï»¿)?\s*(?:999\r?\n[^\n]*\n\s*)*0\s*\r?\n\s*SECTION/.test(new TextDecoder('latin1').decode(b.subarray(0, 4096)));
export const ikkilikDxf = (b: Uint8Array): boolean => new TextDecoder('latin1').decode(b.subarray(0, 18)) === 'AutoCAD Binary DXF';

/** Maxsus belgilar: «%%c», «\U+0424»; MTEXT format kodlari olinadi, «\P» — yangi satr, «м\S2^ ;» — daraja. */
export function dxfMatni(s: string, mtext: boolean): string {
  let x = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))).replace(/%%c/gi, 'Ø').replace(/%%d/gi, '°').replace(/%%p/gi, '±').replace(/%%[uok]/gi, '').replace(/%%%/g, '%');
  if (mtext) {
    x = x.replace(/\\\\/g, '\u0001').replace(/\\([{}])/g, (_, c: string) => (c === '{' ? '\u0002' : '\u0003')).replace(/\\P/g, '\n').replace(/\\~/g, ' ')
      .replace(/\\S([^;]*);/g, (_, f: string) => f.replace(/\^\s*$/, '').replace(/^\s*\^/, '').replace(/[#^]/g, '/').trim())
      .replace(/\\[ACcFfHhQTWp][^;\\]*;/g, '').replace(/\\[LlOoKkNX]/g, '').replace(/[{}]/g, '').replace(/\^[IJM]/g, ' ').replace(/\u0001/g, '\\').replace(/\u0002/g, '{').replace(/\u0003/g, '}');
  }
  return x;
}

function obyektlar(matn: string): { bloklar: Map<string, { x: number; y: number; ob: Ob[] }>; ob: Ob[]; qatlam: Set<string>; juda: boolean } {
  const bloklar = new Map<string, { x: number; y: number; ob: Ob[] }>(), ob: Ob[] = [], qatlam = new Set<string>();
  let i = 0, bolim = '', jadval = '', joriy: Ob | null = null, blok: { x: number; y: number; ob: Ob[] } | null = null, soni = 0, kutilgan = false, juda = false;
  const keyingi = (): string | null => { if (i > matn.length) return null; let e = matn.indexOf('\n', i); if (e < 0) e = matn.length; const s = matn.slice(i, e).replace(/\r$/, ''); i = e + 1; return s; };
  const yop = () => {
    if (!joriy) return;
    const o = joriy; joriy = null;
    if (bolim === 'TABLES') { if (o.tur === 'TABLE') jadval = ol(o, 2) ?? ''; else if (o.tur === 'LAYER' && jadval === 'LAYER' && ((son(o, 70) & 1) || son(o, 62, 7) < 0)) qatlam.add(ol(o, 2) ?? ''); return; }
    if (bolim === 'BLOCKS') { if (o.tur === 'BLOCK') { blok = { x: son(o, 10), y: son(o, 20), ob: [] }; bloklar.set((ol(o, 2) ?? '').toUpperCase(), blok); } else if (o.tur === 'ENDBLK') blok = null; else blok?.ob.push(o); return; }
    if (bolim === 'ENTITIES') ob.push(o);
  };
  for (;;) {
    const k = keyingi(), v = keyingi();
    if (k == null || v == null) break;
    const kod = Number(k);
    if (kod === 0) {
      yop();
      const x = v.trim();
      if (x === 'SECTION') { kutilgan = true; continue; }
      if (x === 'ENDSEC') { bolim = ''; continue; }
      if (x === 'EOF') break;
      if (++soni > MAX_OBYEKT) { juda = true; break; }
      if (bolim) joriy = { tur: x, j: [] };
    } else if (kutilgan && kod === 2) { bolim = v.trim(); kutilgan = false; } else if (joriy && (kod < 90 || kod === 230 || kod === 410)) (joriy as Ob).j.push([kod, kod >= 1 && kod <= 9 ? v : v.trim()]);
  }
  yop();
  return { bloklar, ob, qatlam, juda };
}

/** Qator uzunligi taxminiy: harf eni balandligining ~0,65 qismi. */
const eni = (s: string, h: number): number => s.length * h * 0.65;

export function dxfdanMatn(bytes: Uint8Array): DxfMatn {
  const { bloklar, ob, qatlam, juda } = obyektlar(dxfDekod(bytes));
  const yozuvlar: Yozuv[] = [], kesmalar: Kesma[] = [];
  let yopiq = 0, ochiq = 0, chuqur = 0, soni = 0;
  const qosh = (s: string, m: M, x: number, y: number, h: number, w: number, burchak: number, gor: number, ver: number, joy: string) => {
    // (x, y) — tayanch nuqta; gor 0/1/2 = chap/o'rta/o'ng, ver 0/1/2 = past/o'rta/yuqori.
    if (!s.trim()) return;
    const masshtab = Math.hypot(m[2], m[3]), H = h * masshtab, W = w * Math.hypot(m[0], m[1]), a = Math.atan2(m[1], m[0]) + burchak, [px, py] = nuqta(m, x, y), tik = Math.abs(Math.sin(a)) > 0.9;
    const yon = [Math.cos(a), Math.sin(a)], tepa = [-Math.sin(a), Math.cos(a)], sx = px - yon[0] * W * gor / 2 - tepa[0] * H * ver / 2, sy = py - yon[1] * W * gor / 2 - tepa[1] * H * ver / 2;
    yozuvlar.push({ s: s.trim(), x: sx, y: -sy - H, w: W, h: H, tik, joy });
  };
  const yur = (l: readonly Ob[], m: M, joy: string | null, ich: number) => {
    let poli: { m: M; p: Array<[number, number]>; yopiq: boolean; joy: string } | null = null;
    const poliYop = () => { if (poli) { const p = poli.yopiq ? [...poli.p, poli.p[0]] : poli.p; for (let i = 1; i < p.length; i++) if (p[i] && p[i - 1]) kesmalar.push({ x0: p[i - 1][0], y0: -p[i - 1][1], x1: p[i][0], y1: -p[i][1], joy: poli.joy }); } poli = null; };
    for (const o of l) {
      if (++soni > MAX_OBYEKT) return;
      const j = joy ?? (son(o, 67) ? ol(o, 410) ?? 'Layout' : 'Model');
      if (qatlam.has(ol(o, 8) ?? '')) { if (/TEXT|ATTRIB|INSERT|ACAD_TABLE/.test(o.tur)) ochiq++; continue; }
      if (son(o, 60) === 1) continue;
      if (o.tur !== 'VERTEX' && o.tur !== 'SEQEND') poliYop();
      switch (o.tur) {
        case 'TEXT': case 'ATTRIB': {
          if (o.tur === 'ATTRIB' && (son(o, 70) & 1)) break;
          const h = son(o, 40, 2.5), s = dxfMatni(ol(o, 1) ?? '', false), g = son(o, 72), v = son(o, 73), tayanch = (g || v) && ol(o, 11) != null && g !== 3 && g !== 5, w = eni(s, h) * son(o, 41, 1);
          qosh(s, m, tayanch ? son(o, 11) : son(o, 10), tayanch ? son(o, 21) : son(o, 20), h, w, son(o, 50) * Math.PI / 180, tayanch ? (g === 4 ? 1 : g) : 0, tayanch ? (g === 4 ? 1 : v > 1 ? v - 1 : 0) : 0, j);
          break;
        }
        case 'MTEXT': {
          const h = son(o, 40, 2.5), s = dxfMatni(o.j.filter(z => z[0] === 3 || z[0] === 1).sort((a, b) => b[0] - a[0]).map(z => z[1]).join(''), true).split('\n'), at = son(o, 71, 1) - 1, oraliq = h * 1.667 * son(o, 44, 1);
          const bur = ol(o, 11) != null ? Math.atan2(son(o, 21), son(o, 11)) : son(o, 50) * Math.PI / 180, jami = h + oraliq * (s.length - 1), y0 = [0, jami / 2, jami][Math.floor(at / 3)] ?? 0;
          s.forEach((q, n) => { const past = y0 - n * oraliq - h; qosh(q, m, son(o, 10) + Math.sin(bur) * -past, son(o, 20) + Math.cos(bur) * past, h, eni(q, h), bur, at % 3, 0, j); });
          break;
        }
        case 'LINE': { const a = nuqta(m, son(o, 10), son(o, 20)), b = nuqta(m, son(o, 11), son(o, 21)); kesmalar.push({ x0: a[0], y0: -a[1], x1: b[0], y1: -b[1], joy: j }); break; }
        case 'LWPOLYLINE': {
          const p: Array<[number, number]> = []; let x: number | null = null;
          for (const [k, v] of o.j) { if (k === 10) x = Number(v); else if (k === 20 && x != null) { p.push(nuqta(m, x, Number(v))); x = null; } }
          poli = { m, p, yopiq: (son(o, 70) & 1) === 1, joy: j }; poliYop(); break;
        }
        case 'POLYLINE': poli = { m, p: [], yopiq: (son(o, 70) & 1) === 1, joy: j }; break;
        case 'VERTEX': (poli as { p: Array<[number, number]> } | null)?.p.push(nuqta(m, son(o, 10), son(o, 20))); break;
        case 'SEQEND': poliYop(); break;
        case 'INSERT': case 'ACAD_TABLE': case 'DIMENSION': {
          if (o.tur === 'DIMENSION') break;
          const b = bloklar.get((ol(o, 2) ?? '').toUpperCase());
          if (!b) { if (o.tur === 'ACAD_TABLE') yopiq++; break; }
          if (ich >= MAX_CHUQUR) { chuqur++; break; }
          // AutoCAD jadvali o'z chizmasini «*T..» blokida saqlaydi: chiziq va matnlari shundan olinadi.
          const jad = o.tur === 'ACAD_TABLE', a = jad ? Math.atan2(son(o, 21), son(o, 11, 1)) : son(o, 50) * Math.PI / 180, sx = jad ? 1 : son(o, 41, 1), sy = jad ? 1 : son(o, 42, 1), oyna = son(o, 230, 1) < 0 ? -1 : 1;
          const nx = Math.min(jad ? 1 : son(o, 70, 1) || 1, 200), ny = Math.min(jad ? 1 : son(o, 71, 1) || 1, 200);
          for (let c = 0; c < nx; c++) for (let r = 0; r < ny; r++) {
            const q: M = [Math.cos(a) * sx * oyna, Math.sin(a) * sx, -Math.sin(a) * sy * oyna, Math.cos(a) * sy, (son(o, 10) + c * son(o, 44)) * oyna, son(o, 20) + r * son(o, 45)];
            yur(b.ob, kop(kop(m, q), [1, 0, 0, 1, -b.x, -b.y]), j, ich + 1);
          }
          break;
        }
        case 'ACAD_PROXY_ENTITY': yopiq++; break;
        default:
      }
    }
    poliYop();
  };
  // ATTRIB lar INSERT dan keyin alohida keladi va allaqachon joyida: ATTDEF esa namunaviy matn, o'qilmaydi.
  yur(ob, birlik, null, 0);
  for (const [nom, b] of bloklar) if (/^[*$]PAPER_SPACE/.test(nom) && b.ob.length && !ob.some(o => son(o, 67))) yur(b.ob, birlik, nom, 0);
  const ogoh = [ochiq ? t('O‘chirilgan qatlamlardagi {n} ta yozuv o‘qilmadi', { n: ochiq }) : '', yopiq ? t('{n} ta yopiq (proxy) obyekt o‘qilmadi: ularni AutoCAD’da «EXPLODE» qilib, DXF’ni qayta saqlang', { n: yopiq }) : '', chuqur ? t('Juda chuqur joylashgan {n} ta blok o‘qilmadi', { n: chuqur }) : '', juda || soni > MAX_OBYEKT ? t('Chizma juda katta: bir qismi o‘qilmadi. Jadvallar turgan varaqni alohida faylga saqlang') : ''].flatMap((matn, i) => (matn ? [{ matn, yopiq: i > 0 }] : []));
  return { ...sahifala(yozuvlar, kesmalar), ogoh };
}

const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };
type Quti = { x0: number; y0: number; x1: number; y1: number };
const ichida = (q: Quti, x: number, y: number): boolean => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1;

/** Modelda bir necha varaq yonma-yon chiziladi: har «Лист» shtampini o'rab turgan eng kichik ramka — alohida sahifa. Ramkadan tashqaridagilar bitta «Model» sahifasida qoladi. */
function sahifala(yozuvlar: readonly Yozuv[], kesmalar: readonly Kesma[]): Pick<DxfMatn, 'items' | 'sahifalar'> {
  const items: MatnBo[] = [], sahifalar: DxfSahifa[] = [];
  for (const joy of [...new Set(yozuvlar.map(y => y.joy))]) {
    const y = yozuvlar.filter(z => z.joy === joy), k = kesmalar.filter(z => z.joy === joy), ram = ramkalar(y, k);
    const bolak = [...ram.map((q, i) => ({ nom: ram.length > 1 ? `${joy} ${i + 1}` : joy, y: [] as Yozuv[], k: [] as Kesma[], q: q as Quti | null })), { nom: joy, y: [] as Yozuv[], k: [] as Kesma[], q: null as Quti | null }];
    const qaysi = (x: number, z: number) => bolak.find(b => b.q && ichida(b.q, x, z)) ?? bolak.at(-1)!;
    for (const z of y) qaysi(z.x + z.w / 2, z.y + z.h / 2).y.push(z);
    for (const z of k) qaysi((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2).k.push(z);
    for (const b of bolak) {
      if (!b.y.length) continue;
      // PDF o'quvchisining chegaralari nuqtada (harf ~8): chizma birligi shunga keltiriladi.
      const m = 8 / (median(b.y.map(z => z.h)) || 8), x0 = Math.min(...minmax(b.y.map(z => z.x))), y0 = Math.min(...minmax(b.y.map(z => z.y))), sahifa = sahifalar.length + 1;
      for (const z of b.y) items.push({ s: z.s, x: (z.x - x0) * m, y: (z.y - y0) * m, w: z.w * m, h: z.h * m, sahifa, ...(z.tik ? { tik: true as const } : {}) });
      sahifalar.push({ nom: b.nom, chiziqlar: b.k.map(z => ({ x0: (z.x0 - x0) * m, y0: (z.y0 - y0) * m, x1: (z.x1 - x0) * m, y1: (z.y1 - y0) * m })) });
    }
  }
  return { items, sahifalar };
}
/** Katta massivda ham ishlaydigan min/max (spread chegarasi yo'q). */
const minmax = (a: readonly number[]): [number, number] => a.reduce<[number, number]>((s, v) => [Math.min(s[0], v), Math.max(s[1], v)], [Infinity, -Infinity]);

function ramkalar(y: readonly Yozuv[], k: readonly Kesma[]): Quti[] {
  const listlar = y.filter(z => /^Лист$/iu.test(z.s)), h = median(y.map(z => z.h)) || 1;
  if (listlar.length < 2) return [];
  const uzun = k.filter(z => Math.hypot(z.x1 - z.x0, z.y1 - z.y0) > h * 40), gor = uzun.filter(z => Math.abs(z.y1 - z.y0) < h * 0.1).map(z => ({ y: z.y0, a: Math.min(z.x0, z.x1), b: Math.max(z.x0, z.x1) })), ver = uzun.filter(z => Math.abs(z.x1 - z.x0) < h * 0.1);
  if (gor.length > 4000) return [];
  const out: Quti[] = [], teng = (a: number, b: number) => Math.abs(a - b) < h;
  for (const l of listlar) {
    if (out.some(q => ichida(q, l.x, l.y))) continue;
    const nomzod = gor.filter(g => g.a <= l.x && g.b >= l.x && g.y < l.y).flatMap(g => gor.filter(p => p.y > l.y && teng(p.a, g.a) && teng(p.b, g.b)).map(p => ({ x0: g.a, x1: g.b, y0: g.y, y1: p.y })))
      // Ramka: ikki yon chizig'i ham bor va shtampdan ancha baland.
      .filter(q => q.y1 - q.y0 > h * 60 && [q.x0, q.x1].every(x => ver.some(v => teng(v.x0, x) && Math.min(v.y0, v.y1) <= q.y0 + h && Math.max(v.y0, v.y1) >= q.y1 - h)));
    const q = nomzod.sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0))[0];
    if (q) out.push(q);
  }
  return out;
}
