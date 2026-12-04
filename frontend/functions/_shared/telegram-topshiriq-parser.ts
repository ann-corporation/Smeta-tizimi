/**
 * telegram-topshiriq-parser.ts — Telegram matnidan topshiriq loyihasini LLM SIZ ajratadi (sof funksiyalar, tarmoq/DB yo'q).
 * Misol: «Ertaga 3-blok fundament armaturasini tekshirish — Alisherga» → sarlavha, muddat (ertaga), ijrochi (a'zo), obyekt (nom bo'yicha).
 *
 * Kirish: o'zbek lotin, o'zbek kirill, rus; apostrof variantlari (o', oʻ, o‘); kirill klaviaturada lotin yozilgan so'zlar
 * («укефпф» = «ertaga»; faqat kalit so'zlar uchun) va bitta harflik xatolar (Levenshtein ≤ 1, uzun so'zlarda).
 * Hech narsa yozmaydi: natija — loyiha + noaniqliklar; yozishni bot tasdiq tugmasidan keyin MAVJUD yo'l orqali bajaradi.
 */

/* ───────── normallashtirish ───────── */
const KIRILL: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};
/** ЙЦУКЕН → QWERTY (lotin yozmoqchi bo'lib kirill klaviaturada yozilgan matn). */
const YOL_XARITA: Record<string, string> = {
  й: 'q', ц: 'w', у: 'e', к: 'r', е: 't', н: 'y', г: 'u', ш: 'i', щ: 'o', з: 'p', ф: 'a', ы: 's', в: 'd', а: 'f', п: 'g', р: 'h', о: 'j', л: 'k', д: 'l',
  я: 'z', ч: 'x', с: 'c', м: 'v', и: 'b', т: 'n', ь: 'm', х: '[', ъ: ']', ж: ';', э: "'", б: ',', ю: '.',
};
const APOSTROF = /[ʻʼ’‘`´']/g;

/** Taqqoslash kaliti: kichik harf, kirill→lotin, apostrofsiz, x→h (Хасан = Hasan), faqat [a-z0-9]. */
export function kalit(s: string): string {
  let r = '';
  for (const ch of s.toLowerCase().replace(APOSTROF, '')) r += KIRILL[ch] ?? ch;
  return r.replace(/x/g, 'h').replace(/w/g, 'v').replace(/[^a-z0-9]/g, '');
}
const yolKalit = (s: string) => kalit([...s.toLowerCase()].map((c) => YOL_XARITA[c] ?? c).join(''));

export function masofa(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** Kalit so'zga mos (aniq yoki ≤1 xato, 5+ harfli so'zlarda; kirill klaviatura xaritasi bilan). */
function sozMos(token: string, soz: string): boolean {
  for (const k of [kalit(token), yolKalit(token)]) {
    if (k === soz) return true;
    if (soz.length >= 5 && k.length >= 4 && masofa(k, soz) <= 1) return true;
  }
  return false;
}

/* ───────── sana ───────── */
const HAFTA_KUNI: [string, number][] = [
  ['dushanba', 1], ['seshanba', 2], ['chorshanba', 3], ['payshanba', 4], ['juma', 5], ['shanba', 6], ['yakshanba', 0],
  ['ponedelnik', 1], ['vtornik', 2], ['sreda', 3], ['chetverg', 4], ['pyatnitsa', 5], ['subbota', 6], ['voskresene', 0],
];
const OY_NOMI: [string, number][] = [
  ['yanvar', 1], ['fevral', 2], ['mart', 3], ['aprel', 4], ['may', 5], ['iyun', 6], ['iyul', 7], ['avgust', 8], ['sentabr', 9], ['oktabr', 10], ['noyabr', 11], ['dekabr', 12],
  ['yanvarya', 1], ['fevralya', 2], ['marta', 3], ['aprelya', 4], ['maya', 5], ['iyunya', 6], ['iyulya', 7], ['avgusta', 8], ['sentyabr', 9], ['oktyabr', 10], ['noyabrya', 11], ['dekabrya', 12],
];
const KUN_SOZ: [string, number][] = [['bugun', 0], ['segodnya', 0], ['ertaga', 1], ['zavtra', 1], ['indin', 2], ['indinga', 2], ['poslezavtra', 2], ['ertadan', -1]];
const SANA_YORDAMCHI = new Set(['gacha', 'muddat', 'muddati', 'muddatga', 'sanagacha', 'kuni', 'kunigacha', 'do', 'srok', 'sanasi', 'sana', 'keyin', 'dagi', 'ga']);

const pad = (n: number) => String(n).padStart(2, '0');
/** Toshkent (UTC+5) bo'yicha bugungi sana `YYYY-MM-DD`. */
export const bugunSana = (now = Date.now()) => new Date(now + 5 * 3600_000).toISOString().slice(0, 10);
function sanaQosh(iso: string, kun: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + kun)).toISOString().slice(0, 10);
}
const sanaYaroqli = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const haftaKuni = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay();
/** `dd.mm` yoki `dd.mm.yyyy` bugundan oldin bo'lsa — keyingi yil (yil yozilmagan bo'lsa). */
function kunOy(y0: number, d: number, m: number, bugun: string, yilBor: boolean): string | null {
  let y = y0;
  if (!sanaYaroqli(y, m, d)) return null;
  let iso = `${y}-${pad(m)}-${pad(d)}`;
  if (!yilBor && iso < bugun) { y += 1; if (!sanaYaroqli(y, m, d)) return null; iso = `${y}-${pad(m)}-${pad(d)}`; }
  return iso;
}
export type Sana = { iso: string; yorliq: string | null; tokenlar: number[] };

function sanaTop(tok: string[], bugun: string): Sana | null {
  const yil = Number(bugun.slice(0, 4));
  for (let i = 0; i < tok.length; i++) {
    const t = tok[i];
    let m = /^(\d{4})-(\d{2})-(\d{2})(?![\d])/.exec(t);
    if (m && sanaYaroqli(+m[1], +m[2], +m[3])) return { iso: `${m[1]}-${m[2]}-${m[3]}`, yorliq: null, tokenlar: [i] };
    m = /^(\d{1,2})[./](\d{1,2})(?:[./](\d{2}|\d{4}))?(?![\d])(?![\p{L}]{0,}\d)/u.exec(t);
    if (m && !/^\d{1,2}[./]\d{1,2}[./]?\d*[\p{L}]*(?:m|kg|t)\b/iu.test(t)) {
      const yy = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : yil;
      const iso = kunOy(yy, +m[1], +m[2], bugun, !!m[3]);
      if (iso) return { iso, yorliq: null, tokenlar: [i] };
    }
  }
  for (let i = 0; i < tok.length; i++) {   // «15 dekabr», «15-dekabr», «15dekabrgacha»
    const m = /^(\d{1,2})(?:-?([\p{L}'ʻ‘’`]+))?$/u.exec(tok[i]);
    if (!m) continue;
    const oyT = m[2] ?? (i + 1 < tok.length ? tok[i + 1] : '');
    const k = kalit(oyT);
    const oy = OY_NOMI.find(([n]) => k === n || (k.startsWith(n) && k.length - n.length <= 6 && n.length >= 4));
    if (!oy) continue;
    const iso = kunOy(yil, +m[1], oy[1], bugun, false);
    if (iso) return { iso, yorliq: null, tokenlar: m[2] ? [i] : [i, i + 1] };
  }
  for (let i = 0; i < tok.length; i++) {
    if (!/^\p{L}/u.test(tok[i])) continue;
    if (kalit(tok[i]) === 'ertadan' && kalit(tok[i + 1] ?? '') === 'keyin') return { iso: sanaQosh(bugun, 2), yorliq: 'indin', tokenlar: [i, i + 1] };
    if (kalit(tok[i]) === 'posle' && kalit(tok[i + 1] ?? '') === 'zavtra') return { iso: sanaQosh(bugun, 2), yorliq: 'indin', tokenlar: [i, i + 1] };
    for (const [soz, kun] of KUN_SOZ) if (kun >= 0 && sozMos(tok[i], soz)) return { iso: sanaQosh(bugun, kun), yorliq: kun === 0 ? 'bugun' : kun === 1 ? 'ertaga' : 'indin', tokenlar: [i] };
    for (const [soz, kun] of HAFTA_KUNI) {
      const k = kalit(tok[i]);
      if (k === soz || (k.startsWith(soz) && k.length - soz.length <= 6) || sozMos(tok[i], soz)) {
        let qosh = (kun - haftaKuni(bugun) + 7) % 7;
        if (qosh === 0) qosh = 7;   // «dushanba» dushanba kuni aytilsa — keyingi dushanba (ko'rsatma matnida sana yozilgan)
        return { iso: sanaQosh(bugun, qosh), yorliq: soz, tokenlar: [i] };
      }
    }
  }
  return null;
}

/* ───────── ijrochi / obyekt tanlash ───────── */
export type Azo = { id: number; kompaniya_id: number; ism: string; login?: string | null };
export type ObyektN = { id: number; nom: string; kompaniya_id: number };
const HURMAT = new Set(['aka', 'opa', 'usta', 'ustoz', 'hoja', 'hojim', 'domla', 'ukam', 'akam', 'brat', 'bratan', 'inj', 'injener', 'muhandis', 'prorab', 'direktor']);
const QAYSAR = ['ning', 'dan', 'ga', 'ka', 'qa', 'ni', 'da', 'ya', 'ham', 'bilan'];
const SINOV_SOZ = new Set(['obyekt', 'qurilish', 'mchj', 'ooo', 'oo', 'ao', 'loyiha', 'bino', 'uylar', 'majmua', 'majmuasi', 'qurilishi', 'sinov', 'test']);

/** Qo'shimchasiz variantlar (Alisherga → alisher). */
function ildizlar(k: string): string[] {
  const r = [k];
  for (const q of QAYSAR) if (k.endsWith(q) && k.length - q.length >= 3) r.push(k.slice(0, -q.length));
  return r;
}
const azoSozlari = (a: Azo): string[] => [...new Set([...a.ism.split(/[\s.]+/), ...(a.login ? [a.login] : [])].map(kalit).filter((x) => x.length >= 3))];
/** Bitta so'z (qo'shimchali bo'lishi mumkin) ↔ a'zo so'zi: 0 mos emas, 2 aniq, 1 xatoli. */
function soz2azo(tokenKalit: string, azoSoz: string): 0 | 1 | 2 {
  for (const il of ildizlar(tokenKalit)) {
    if (il === azoSoz) return 2;
    if (il.length >= 5 && azoSoz.length >= 5 && masofa(il, azoSoz) <= 1) return 1;
  }
  return 0;
}
const QAYSARLI = (k: string) => QAYSAR.some((q) => ['ga', 'ka', 'qa'].includes(q) && k.endsWith(q) && k.length - q.length >= 3);

export type Tanlov<T> = { tanlangan: T | null; nomzodlar: T[] };
function azoTanla(sozlar: string[], azolar: readonly Azo[]): Tanlov<Azo> {
  const ball = azolar.map((a) => {
    const aS = azoSozlari(a);
    let b = 0;
    for (const s of sozlar) { const k = kalit(s); if (!k) continue; const m = Math.max(0, ...aS.map((x) => soz2azo(k, x))); b += m; }
    return { a, b };
  }).filter((x) => x.b > 0);
  if (!ball.length) return { tanlangan: null, nomzodlar: [] };
  const eng = Math.max(...ball.map((x) => x.b));
  const top = ball.filter((x) => x.b === eng).map((x) => x.a);
  return { tanlangan: top.length === 1 ? top[0] : null, nomzodlar: top.slice(0, 5) };
}

function obyektSozlari(nom: string): string[] {
  return [...new Set(nom.split(/[^\p{L}\p{N}'ʻ‘’`]+/u).map(kalit).filter((x) => x.length >= 3 && !SINOV_SOZ.has(x) && !/^\d+$/.test(x)))];
}
export function obyektTanla(tok: string[], obyektlar: readonly ObyektN[]): Tanlov<ObyektN> {
  const id = tok.map((t) => /^#(\d{1,12})$/.exec(t)?.[1]).find(Boolean);
  if (id) { const o = obyektlar.find((x) => x.id === Number(id)); return { tanlangan: o ?? null, nomzodlar: o ? [o] : [] }; }
  const tk = tok.map(kalit).filter(Boolean);
  const ball = obyektlar.map((o) => {
    const oS = obyektSozlari(o.nom);
    let b = 0;
    for (const s of oS) if (tk.some((t) => t === s || (s.length >= 4 && t.startsWith(s) && t.length - s.length <= 4) || (s.length >= 6 && masofa(t, s) <= 1))) b += s.length >= 4 ? 2 : 1;
    // nomning to'liq ketma-ketligi (masalan «navoiy bog») matnda bo'lsa — kuchliroq
    const toliq = kalit(o.nom);
    if (toliq.length >= 5 && tk.join('').includes(toliq)) b += 3;
    return { o, b };
  }).filter((x) => x.b > 0);
  if (!ball.length) return { tanlangan: null, nomzodlar: [] };
  const eng = Math.max(...ball.map((x) => x.b));
  const top = ball.filter((x) => x.b === eng).map((x) => x.o);
  return { tanlangan: top.length === 1 ? top[0] : null, nomzodlar: top.slice(0, 5) };
}

/* ───────── niyat ───────── */
const BOSHLANISH = /^\s*\/?(?:topshiriq|topshiriqlar?\s+ber|vazifa|zadacha|задача|топшириқ|вазифа|task)\b[\s:.,—–-]*/iu;
const ENG_OXIRI = /(?:ga|ka|qa|uchun|ға|га|ка|қа)\s*[.!]?\s*$/iu;
/** Oddiy matn topshiriq niyatidami: aniq «topshiriq:» prefiksi, YOKI sana so'zi + oxirida «— Xga/uchun» ijrochi shakli. Savol emas. */
export function topshiriqNiyatimi(matn: string, now = Date.now()): boolean {
  const m = matn.trim();
  if (!m || m.length > 600 || /\?\s*$/.test(m)) return false;
  if (BOSHLANISH.test(m)) return true;
  const dash = /\s*[—–]\s*|\s-\s/.exec(m);
  if (!dash) return false;
  const oxiri = m.slice(m.search(/\s*(?:[—–]|\s-\s)(?!.*(?:[—–]|\s-\s))/) ).replace(/^\s*(?:[—–]|-)\s*/, '');
  const soz = oxiri.trim().split(/\s+/);
  if (!oxiri.trim() || soz.length > 4 || !ENG_OXIRI.test(oxiri)) return false;
  return !!sanaTop(m.slice(0, m.length - oxiri.length).split(/\s+/).filter(Boolean), bugunSana(now));
}

/* ───────── asosiy ───────── */
export type TopshiriqKontekst = { bugun?: string; obyektlar: readonly ObyektN[]; azolar: readonly Azo[] | null };
export type TopshiriqLoyiha = {
  sarlavha: string;
  muddat: string | null;
  muddatYorliq: string | null;
  obyekt: ObyektN | null;
  obyektNomzodlar: ObyektN[];
  ijrochi: Azo | null;
  ijrochiNomzodlar: Azo[];
  /** Matnda ijrochi ko'rsatilgan (— Xga / ijrochi: X) lekin a'zolardan topilmadi yoki aniq emas / ro'yxat o'qilmadi. */
  ijrochiMatni: string | null;
  xatolar: ('sarlavha_yoq' | 'ijrochi_topilmadi' | 'ijrochi_aniq_emas' | 'ijrochi_royxat_yoq' | 'obyekt_aniq_emas' | 'obyekt_topilmadi')[];
};

export function topshiriqAjrat(matn: string, k: TopshiriqKontekst): TopshiriqLoyiha {
  const bugun = k.bugun ?? bugunSana();
  let s = matn.replace(BOSHLANISH, '').replace(/\s*[—–]\s*|\s+-\s+/g, ' — ').replace(/\s+/g, ' ').trim();
  let tok = s.split(' ').filter(Boolean);
  const olib = new Set<number>();

  /* 1) sana (ijrochi qismidagi sana ham olinadi) */
    const sana = sanaTop(tok.map((t) => t.replace(/[.,;:!]+$/, (m) => (/^\d/.test(t) ? m.replace(/[;:!,]/g, '') : m))), bugun);
  if (sana) {
    for (const i of sana.tokenlar) olib.add(i);
    for (const i of sana.tokenlar) for (const j of [i - 1, i + 1]) if (j >= 0 && j < tok.length && !olib.has(j) && SANA_YORDAMCHI.has(kalit(tok[j]))) olib.add(j);
    for (const i of sana.tokenlar) for (const j of [i + 1, i + 2]) if (j < tok.length && SANA_YORDAMCHI.has(kalit(tok[j]))) olib.add(j);
  }

  /* 2) ijrochi: oxirgi «—» dan keyingi 1–4 so'z, «ijrochi: X», yoki «Xga» (a'zo + qo'shimcha) */
  let ijMatn: string | null = null; let ijrochi: Tanlov<Azo> = { tanlangan: null, nomzodlar: [] };
  const bor = tok.map((_, i) => i).filter((i) => !olib.has(i));
  const dashIdx = tok.reduce((m, t, i) => (t === '—' && !olib.has(i) ? i : m), -1);
  const ijKalit = tok.findIndex((t, i) => /^(ijrochi|ispolnitel|исполнитель|ижрочи)$/iu.test(t.replace(/[:.,]+$/, '')) && i < tok.length - 1);
  let segBosh = -1;
  if (dashIdx >= 0 && bor.filter((i) => i > dashIdx).length >= 1 && bor.filter((i) => i > dashIdx).length <= 4) segBosh = dashIdx;
  else if (ijKalit >= 0) segBosh = ijKalit;
  const toz = (t: string) => t.replace(/^@/, '').replace(/[.,;:!]+$/, '');
  if (segBosh >= 0) {
    const idx = bor.filter((i) => i > segBosh);
    const seg = idx.map((i) => toz(tok[i])).filter((t) => t && kalit(t) !== 'uchun' && !HURMAT.has(kalit(t)));
    const segMatni = seg.join(' ');
    if (k.azolar === null) { ijMatn = segMatni; }
    else if (seg.length && (seg.length <= 3)) {
      const t = azoTanla(seg, k.azolar);
      const dativ = QAYSARLI(kalit(seg[seg.length - 1])) || idx.some((i) => kalit(tok[i]) === 'uchun') || segBosh === ijKalit || tok[segBosh] === '—';
      if (t.tanlangan || t.nomzodlar.length || dativ) { ijrochi = t; ijMatn = segMatni; }
    }
    if (ijMatn !== null) { for (const i of [segBosh, ...idx]) olib.add(i); }
  }
  if (ijMatn === null && k.azolar) {   // «Alisherga ertaga …» — qo'shimchali ism, matn ichida
    for (let i = 0; i < tok.length; i++) {
      const w = toz(tok[i]), kk = kalit(w);
      if (kk.length < 4 || !QAYSARLI(kk)) continue;
      const t = azoTanla([w], k.azolar);
      if (t.tanlangan || t.nomzodlar.length) { ijrochi = t; ijMatn = w; olib.add(i); break; }
    }
  }

  /* 3) obyekt (sarlavhada qoladi) */
  const ob = obyektTanla(tok.filter((_, i) => !olib.has(i)).map((t) => t.replace(/[.,;:!]+$/, '')), k.obyektlar);

  const sarlavha = tok.filter((t, i) => !olib.has(i) && t !== '—').join(' ').replace(/^[\s—–\-:,.]+|[\s—–\-:,]+$/g, '').trim();
  const xatolar: TopshiriqLoyiha['xatolar'] = [];
  if (sarlavha.length < 3) xatolar.push('sarlavha_yoq');
  if (ijMatn !== null) {
    if (k.azolar === null) xatolar.push('ijrochi_royxat_yoq');
    else if (!ijrochi.tanlangan) xatolar.push(ijrochi.nomzodlar.length > 1 ? 'ijrochi_aniq_emas' : 'ijrochi_topilmadi');
  }
  if (!ob.tanlangan && ob.nomzodlar.length > 1) xatolar.push('obyekt_aniq_emas');
  else if (!ob.tanlangan && tok.some((t) => /^#\d+$/.test(t))) xatolar.push('obyekt_topilmadi');
  return {
    sarlavha: sarlavha.slice(0, 200).replace(/^./u, (c) => c.toLocaleUpperCase('uz')), muddat: sana?.iso ?? null, muddatYorliq: sana?.yorliq ?? null,
    obyekt: ob.tanlangan, obyektNomzodlar: ob.nomzodlar, ijrochi: ijrochi.tanlangan, ijrochiNomzodlar: ijrochi.nomzodlar, ijrochiMatni: ijMatn, xatolar,
  };
}
