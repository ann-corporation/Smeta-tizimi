/**
 * Aqlli qidiruv yadrosi (MCP 2-bosqich, ish_top): toza funksiyalar, baza yo'q.
 * Egasi muammosi: «ish topa olmaydi» — nom/shifr/oddiy tavsif; lotin/kirill; qisqartma va xato yozuv.
 *   1) so'zlarga ajratish; har so'z uchun muqobillar: o'zi, lotin→ruscha kirill (beton → бетон), qurilish lug'ati (g'isht → КИРПИЧ),
 *      qisqartma (жб → железобетон), qidiruv kaliti (uz-lotin ↔ uz-kirill);
 *   2) shifr (kod): Lotin/Kirill o'xshash harflar (E ↔ Е), probel/tire/nuqta farqisiz;
 *   3) ball (1..100) va «nima uchun mos» izohi; xato yozuv — chegaralangan Levenshtein (≤1..2).
 * Tasodif yo'q: bir xil kirish → bir xil natija.
 */
import { lugatKengaytir, qidiruvKaliti, ruLotinKirill, UZ_RU_LUGAT } from './frontend';

/** Qurilish smetasida keng tarqalgan qisqartmalar (kichik harf) → to'liq ildizlar. */
export const QISQARTMA: Record<string, string[]> = {
  'жб': ['железобетон'], 'ж/б': ['железобетон'], 'ж.б': ['железобетон'], 'жбк': ['железобетон'],
  'гпс': ['гравийно-песчан', 'песчано-гравий'], 'пгс': ['песчано-гравий'], 'асф': ['асфальт'], 'бет': ['бетон'], 'арм': ['арматур'],
  'кир': ['кирпич'], 'штук': ['штукатур'], 'гидроиз': ['гидроизоляц'], 'утепл': ['утеплен', 'утеплит'], 'монт': ['монтаж'], 'устр': ['устройств'],
  'разр': ['разработк'], 'обр': ['обратн'], 'засып': ['засыпк'], 'окр': ['окраск', 'окрасочн'], 'трубопр': ['трубопровод'],
  'эл': ['электр'], 'свет': ['светильник'], 'каб': ['кабел'], 'гкл': ['гипсокартон'], 'цпс': ['цементно-песчан'], 'кл': ['кладк'],
};

const LOOKALIKE: Record<string, string> = { 'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X', 'У': 'Y', 'Ё': 'E' };

/** Shifr kaliti: katta harf, Kirill-o'xshash harflar lotinga, faqat harf-raqam («Е3-1.5» = «E3 1 5» = «Е315»). */
export function kodKalit(s: string | null | undefined): string {
  return String(s ?? '').toUpperCase().replace(/[А-ЯЁ]/g, (c) => LOOKALIKE[c] ?? c).replace(/[^A-Z0-9А-Я]/g, '');
}

/** N-08: faqat raqamlardan iborat so'z (o'nlik kasr emas). */
export const butunRaqam = (s: string | null | undefined): boolean => /^\d+$/.test(String(s ?? '').trim());
/** N-08: raqamli shifr (bo'shliqsiz) — «003456», «3456». */
export const raqamliKod = (s: string | null | undefined): boolean => butunRaqam(s);
/** N-08: raqamli shifr kaliti: bosh nollar tushiriladi («003456» → «3456», «000» → «0»); raqamli bo'lmasa o'zgarmaydi. Bazadagi `_t2_kod_kalit_v1` bilan bir xil qoida. */
export function raqamKodKalit(s: string | null | undefined): string {
  const t = String(s ?? '').trim();
  return butunRaqam(t) ? (t.replace(/^0+/, '') || '0') : t;
}
/** N-08: bazaga yuboriladigan qidiruv variantlari: berilgan, bosh nollarsiz va 6 xonali to'ldirilgan («3456» → 3456, 003456). Raqamli bo'lmasa — faqat o'zi. */
export function kodVariantlari(matn: string): string[] {
  const t = String(matn ?? '').trim();
  if (!butunRaqam(t) || t.length > 6) return [t];
  const kal = raqamKodKalit(t);
  return [...new Set([t, kal, kal.padStart(6, '0')])];
}

/** Matn kaliti (ruscha ko'rinish): kichik harf, ё→е, apostrof olib tashlanadi, ortiqcha belgilar bo'shliq. */
export function matnKalit(s: string | null | undefined): string {
  return String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[ʻʼ‘’'`´]/g, '').replace(/[^\p{L}\p{N}/.-]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

const SON_MI = /^\d+(?:[.,]\d+)?$/;
const lotinMi = (s: string) => /[a-z]/i.test(s) && !/[а-яё]/i.test(s);
/** Shifrga o'xshash so'z: raqam bor va (tire/nuqta/slesh YOKI harf+raqam aralash). */
export function kodgaOxshash(t: string): boolean {
  return /\d/.test(t) && (/[-./]/.test(t) || /\p{L}/u.test(t)) && kodKalit(t).length >= 3 && !SON_MI.test(t);
}

export type SozMuqobil = { asl: string; son: boolean; kod: boolean; ru: string[]; lat: string[]; yaqin: string[]; qisqa: boolean };
export type SorovTayyor = { sozlar: SozMuqobil[]; matn: string };

/** Bitta so'z uchun muqobillar: ru — ruscha matnga (kichik harf), lat — lotin kalitiga qarshi, yaqin — lug'at/qisqartma ildizlari. */
export function sozMuqobil(asl: string): SozMuqobil {
  const kichik = matnKalit(asl);
  const son = SON_MI.test(kichik);
  const kod = kodgaOxshash(asl);
  const ru = new Set<string>([kichik]);
  const lat = new Set<string>([qidiruvKaliti(kichik)]);
  const yaqin = new Set<string>();
  if (!son) {
    if (lotinMi(kichik)) {
      const kir = ruLotinKirill(kichik);
      if (kir) ru.add(kir.replace(/ё/g, 'е'));
    }
    const q = QISQARTMA[kichik] ?? QISQARTMA[kichik.replace(/[./]/g, '')];
    if (q) for (const x of q) yaqin.add(x);
    for (const r of lugatKengaytir(kichik)) yaqin.add(r.toLowerCase().replace(/ё/g, 'е'));
    if (lotinMi(kichik) && kichik.length >= 3) {
      for (const [uz, rus] of Object.entries(UZ_RU_LUGAT)) if (kichik.startsWith(uz) || uz.startsWith(kichik)) for (const r of rus) yaqin.add(r);
    }
  }
  // ko'chuvchi unli (лоток→лотк-и, песок→песк-а, узел→узл-ы): oxirgi bo'g'indagi о/е tushgan o'zak ham muqobil
  if (!son) for (const w of [...ru]) { const m = /^(.{2,}?)[ое]([бвгджзклмнпрстфхцчшщ])$/.exec(w); if (m && w.length >= 4) ru.add(m[1] + m[2]); }
  return { asl, son, kod, ru: [...ru].filter(Boolean), lat: [...lat].filter(Boolean), yaqin: [...yaqin], qisqa: kichik.length <= 3 && !son };
}

export function sorovTayyorla(matn: string): SorovTayyor {
  const sozlar = String(matn ?? '').split(/\s+/).map((x) => x.trim()).filter((x) => matnKalit(x).length > 0).slice(0, 10).map(sozMuqobil);
  return { sozlar, matn: String(matn ?? '').trim() };
}

/** Bazadan nomzod olish uchun LIKE andozalari (KATTA harf, Ё→Е — SQL tomonda ham upper(replace(...,'Ё','Е'))). */
export function likeAndozalar(q: SorovTayyor): string[] {
  const out = new Set<string>();
  const qosh = (x: string) => {
    const t = x.replace(/[%_\\]/g, '').toUpperCase().replace(/Ё/g, 'Е').trim();
    if (t.length >= 2) out.add(`%${t}%`);
  };
  for (const s of q.sozlar) {
    for (const x of s.ru) { qosh(x); if (!s.son && x.length >= 5) { qosh(x.slice(0, -1)); if (x.length >= 6) qosh(x.slice(0, -2)); } }
    for (const y of s.yaqin) qosh(y);
    if (butunRaqam(s.asl)) qosh(raqamKodKalit(s.asl)); // N-08: «003456» → «3456» (bosh nollarsiz saqlangan kodni ham topadi)
    if (s.kod) {
      qosh(s.asl);
      const h = s.ru[s.ru.length - 1] ?? '';
      qosh(h);
      const ayr = /^([^\d-]+)(\d.*)$/.exec(h); if (ayr) qosh(ayr[1] + '-' + ayr[2]);
    }
    // xato yozuvga chidamlilik: uzun so'zning boshi/o'rtasi (ruscha ko'rinish)
    const x = s.ru[s.ru.length - 1] ?? '';
    if (!s.son) {
      // xato harf istalgan joyda bo'lishi mumkin: boshi (3), oxiri (4) va ichki bo'laklar — kamida bittasi buzilmagan bo'ladi
      if (x.length >= 6) { qosh(x.slice(0, 3)); qosh(x.slice(0, 4)); qosh(x.slice(-4)); qosh(x.slice(1, 5)); qosh(x.slice(2, 6)); }
      else if (x.length === 5) { qosh(x.slice(0, 3)); qosh(x.slice(2, 5)); }
    }
  }
  return [...out].slice(0, 60);
}

/** Chegaralangan Levenshtein (max dan oshsa max+1). */
export function masofa(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let min = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v); if (v < min) min = v;
    }
    if (min > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

export type Mos = { ball: number; sabab: string[]; mos: string[]; yetishmaydi: string[]; kod_mos: 'aniq' | 'boshi' | 'ichida' | null };
type SozBall = { b: number; izoh: string };

function sozBahosi(s: SozMuqobil, matn: string, soz: string[], lat: string, latSoz: string[]): SozBall {
  if (s.son) {
    const re = new RegExp(`(^|[^\\d.,])${s.asl.replace(/[^\d.,]/g, '').replace(/[.,]/g, '[.,]')}($|[^\\d])`);
    return re.test(matn) ? { b: 1, izoh: `«${s.asl}» aynan bor` } : { b: 0, izoh: '' };
  }
  const barcha = [...s.ru, ...s.lat];
  const aniq = (v: string) => soz.includes(v) || latSoz.includes(v);
  const boshi = (v: string) => soz.some((w) => w.startsWith(v)) || latSoz.some((w) => w.startsWith(v));
  const ichida = (v: string) => matn.includes(v) || lat.includes(v);
  for (const v of barcha) if (aniq(v)) return { b: 1, izoh: `«${s.asl}» aynan` };
  for (const v of barcha) if (v.length >= (s.qisqa ? 2 : 3) && boshi(v)) return { b: 0.95, izoh: `«${s.asl}» so'z boshi` };
  for (const v of barcha) if (v.length >= 4 && ichida(v)) return { b: 0.85, izoh: `«${s.asl}» ichida` };
  // so'z o'zagi: oxirgi 1–2 harf (qo'shimcha/grammatik oxirgi) tashlangan holda so'z boshi (плитка → плит·ы, арматура → арматур·ная)
  for (const v of s.ru) for (const cut of [1, 2]) { const o = v.slice(0, v.length - cut); if (v.length >= 5 && o.length >= 4 && boshi(o)) return { b: 0.88, izoh: `«${s.asl}» so'z o'zagi (${o}…)` }; }
  for (const v of s.yaqin) if (v.length >= 3 && (ichida(v) || boshi(v))) return { b: 0.8, izoh: `«${s.asl}» ≈ ${v}` };
  const uzun = barcha.filter((v) => v.length >= 5);
  if (uzun.length) {
    let eng = 0; let engSoz = '';
    for (const v of uzun) {
      const max = v.length >= 8 ? 2 : 1;
      for (const w of [...soz, ...latSoz]) {
        if (w.length < 4) continue;
        const d = Math.min(masofa(v, w, max), masofa(v, w.slice(0, v.length), max));
        if (d <= max) { const sc = d === 0 ? 0.9 : 0.62 - 0.05 * (d - 1); if (sc > eng) { eng = sc; engSoz = w; } }
      }
    }
    if (eng > 0) return { b: eng, izoh: `«${s.asl}» ≈ «${engSoz}» (xato yozuv)` };
  }
  return { b: 0, izoh: '' };
}

/** Bitta qatorni baholash (kod+nom). null — mos emas. */
export function baholash(q: SorovTayyor, kod: string | null | undefined, nom: string | null | undefined): Mos | null {
  const n = q.sozlar.length;
  if (!n) return null;
  const matn = matnKalit(`${kod ?? ''} ${nom ?? ''}`);
  const soz = matn.split(' ').filter(Boolean);
  const lat = qidiruvKaliti(matn);
  const latSoz = lat.split(' ').filter(Boolean);
  const kodK = kodKalit(kod);
  const nomK = kodKalit(nom);
  let kodMos: Mos['kod_mos'] = null;
  const sabab: string[] = []; const mos: string[] = []; const yet: string[] = [];
  let jami = 0; let vazn = 0;
  for (const s of q.sozlar) {
    let b = sozBahosi(s, matn, soz, lat, latSoz);
    if (s.kod) {
      const sk0 = kodKalit(s.asl); const sk1 = kodKalit(ruLotinKirill(s.asl.toLowerCase()));
      const sk = [sk0, sk1].find((x) => x.length >= 3 && (kodK === x || kodK.startsWith(x) || kodK.includes(x) || nomK.includes(x))) ?? sk0;
      if (kodK && kodK === sk) { b = { b: 1.15, izoh: `shifr «${kod}» aniq mos` }; kodMos = 'aniq'; }
      else if (kodK && sk.length >= 3 && kodK.startsWith(sk)) { b = { b: Math.max(b.b, 1.05), izoh: `shifr «${kod}» shu bilan boshlanadi` }; kodMos ??= 'boshi'; }
      else if (sk.length >= 3 && (kodK.includes(sk) || nomK.includes(sk))) { b = { b: Math.max(b.b, 0.9), izoh: `shifr «${sk}» ichida` }; kodMos ??= 'ichida'; }
    }
    // N-08: sof raqamli shifr — bosh nollar farqsiz («3456» = «003456»)
    if (butunRaqam(s.asl) && kod && raqamliKod(kod) && raqamKodKalit(kod) === raqamKodKalit(s.asl)) { b = { b: 1.15, izoh: `shifr «${kod}» aniq mos (bosh nollar farqsiz)` }; kodMos = 'aniq'; }
    if (b.b > 0) { mos.push(s.asl); if (b.izoh) sabab.push(b.izoh); } else yet.push(s.asl);
    // uzun (aniqroq) so'z og'irroq: noma'lum o'zbekcha so'z («qoplama») qolgan so'zlar topilganini yo'qqa chiqarmasin
    const w = 0.5 + Math.min(matnKalit(s.asl).length, 8) / 8;
    jami += w * b.b; vazn += w;
  }
  const f = jami / vazn;
  const tolaMos = yet.length === 0;
  if (kodMos == null && (mos.length === 0 || f < (n === 1 ? 0.55 : 0.4))) return null;
  if (n >= 3 && mos.length < Math.ceil(n * 0.5) && kodMos == null) return null;
  if (n === 2 && mos.length < 1) return null;
  if (!tolaMos && kodMos == null) sabab.push(`topilmadi: ${yet.join(', ')} (qisman mos — ball past)`);
  let ball = Math.min(1, f);
  if (n >= 2 && tolaMos) {
    const joy = q.sozlar.map((s) => { let p = -1; for (const v of [...s.ru, ...s.yaqin]) { const i = matn.indexOf(v); if (i >= 0 && (p < 0 || i < p)) p = i; } return p; });
    if (joy.every((x) => x >= 0) && joy.every((x, i) => i === 0 || x >= joy[i - 1])) { ball += 0.05; sabab.push('so\'zlar tartibi mos'); }
  }
  if (tolaMos) ball += 0.1; else ball -= 0.05 * yet.length;
  // qisqa va aniq nom — uzun matn ichida adashib qolgan so'zdan ustun
  const qUzun = q.sozlar.reduce((a, s) => a + s.asl.length, 0);
  ball += 0.08 * Math.min(1, qUzun / Math.max(10, matn.length));
  let natija = Math.round((Math.min(ball, 1.23) / 1.23) * 100);
  if (kodMos === 'aniq') natija = Math.max(natija, 96);
  return { ball: Math.max(1, Math.min(100, natija)), sabab, mos, yetishmaydi: yet, kod_mos: kodMos };
}

/**
 * Material/ish bir xilmi (zamena tekshiruvi): nom so'zlari to'plami o'xshashligi ≥ 0.85 va raqamli belgilar
 * (marka, diametr, qalinlik) aynan bir xil. «Бетон М200» ≠ «Бетон М300».
 */
export function birXilNom(a: string | null | undefined, b: string | null | undefined): { bir_xil: boolean; oxshashlik: number; farq: string[] } {
  const tok = (s: string | null | undefined) => matnKalit(s).split(' ').filter((w) => w.length > 0 && !/^(и|в|на|с|по|для|от|до|из|же)$/.test(w));
  const A = tok(a); const B = tok(b);
  if (!A.length || !B.length) return { bir_xil: false, oxshashlik: 0, farq: [] };
  const sa = new Set(A.map((w) => qidiruvKaliti(w))); const sb = new Set(B.map((w) => qidiruvKaliti(w)));
  const hammasi = new Set([...sa, ...sb]);
  const kesish = [...sa].filter((w) => sb.has(w)).length;
  const oxshashlik = kesish / hammasi.size;
  const farq = [...hammasi].filter((w) => sa.has(w) !== sb.has(w));
  const raqamFarq = farq.filter((w) => /\d/.test(w));
  return { bir_xil: oxshashlik >= 0.85 && raqamFarq.length === 0, oxshashlik: Math.round(oxshashlik * 100) / 100, farq };
}
