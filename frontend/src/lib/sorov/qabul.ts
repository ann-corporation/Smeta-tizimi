/**
 * sorov/qabul.ts - ommaviy joylash (H-08): bir vaqtda ko'p fayl -> band TAKLIFI (fayl nomi bo'yicha), takror fayl xesh bilan,
 * foydalanuvchi tasdiqlaydi. Taklif jim qo'llanmaydi: `tasdiqla` faqat foydalanuvchi bergan tanlovni bajaradi.
 */
import { faylQosh } from './yadro';
import type { SorovBand } from './tur';

export type KelganFayl = { nom: string; xesh: string; hajm: number | null; hujjatId?: number | null };
export type Taklif = {
  indeks: number;
  fayl: KelganFayl;
  /** Taklif qilingan band (null = taklif yo'q yoki bir nechta teng band). */
  bandId: string | null;
  sabab: 'raqam' | 'nom' | 'noaniq' | 'yoq' | 'takror';
  /** Takror bo'lsa: qaysi bandda (yoki shu partiyada) allaqachon bor. */
  takrorJoyi: string | null;
};

const LAT: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ы: 'i', э: 'e', ю: 'u', я: 'y', ъ: '', ь: '', ў: 'o', қ: 'k', ғ: 'g', ҳ: 'h' };
const TOSHLAR = new Set(['pdf', 'scan', 'skan', 'nusxa', 'copy', 'final', 'yakuniy', 'doc', 'docx', 'xlsx', 'jpg', 'png', 'hujjat', 'fayl']);
const latin = (s: string) => [...s.toLowerCase()].map((c) => LAT[c] ?? c).join('').replace(/[ʻʼ`’‘']/g, '');
/** Asos (5 belgigacha): «shartnoma» / «shartnomasi» / «shartnomaga» bir xil. */
const asos = (w: string) => w.slice(0, 5);

export function tokenlar(matn: string): string[] {
  return [...new Set(latin(matn.replace(/\.[A-Za-z0-9]{1,5}$/, '')).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !TOSHLAR.has(w)).map(asos))];
}

/** Fayl nomining boshidagi band raqami: «3_shartnoma.pdf», «03 - akt.pdf», «band 3 ...». */
export function boshRaqam(nom: string): number | null {
  const m = /^\s*(?:band\s*|№\s*|#\s*)?(\d{1,2})(?=[\s_.\-)]|$)/i.exec(nom);
  return m ? Number(m[1]) : null;
}

export function taklifQil(fayllar: readonly KelganFayl[], bandlar: readonly SorovBand[]): Taklif[] {
  const bandToken = bandlar.map((b) => ({ b, t: new Set(tokenlar(`${b.nom} ${b.tur}`)) }));
  const korilgan = new Map<string, string>();
  for (const b of bandlar) for (const f of b.fayllar) if (!korilgan.has(f.xesh)) korilgan.set(f.xesh, b.id);
  return fayllar.map((fayl, indeks) => {
    const oldin = korilgan.get(fayl.xesh);
    if (oldin) return { indeks, fayl, bandId: null, sabab: 'takror', takrorJoyi: oldin } satisfies Taklif;
    korilgan.set(fayl.xesh, '#partiya');
    const raqam = boshRaqam(fayl.nom);
    const raqamBand = raqam != null ? bandlar.filter((b) => b.tartib === raqam) : [];
    if (raqamBand.length === 1) return { indeks, fayl, bandId: raqamBand[0].id, sabab: 'raqam', takrorJoyi: null } satisfies Taklif;
    const ft = new Set(tokenlar(fayl.nom));
    const ball = bandToken.map(({ b, t }) => ({ b, n: [...t].filter((x) => ft.has(x)).length })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n);
    if (!ball.length) return { indeks, fayl, bandId: null, sabab: 'yoq', takrorJoyi: null } satisfies Taklif;
    if (ball.length > 1 && ball[1].n === ball[0].n) return { indeks, fayl, bandId: null, sabab: 'noaniq', takrorJoyi: null } satisfies Taklif;
    return { indeks, fayl, bandId: ball[0].b.id, sabab: 'nom', takrorJoyi: null } satisfies Taklif;
  });
}

export type JoylashNatija = { bandlar: SorovBand[]; joylandi: number; yangiVersiya: number; takror: number; otkazildi: number };

/** Foydalanuvchi tasdiqlagan tanlov (indeks -> bandId | null) bo'yicha joylaydi. null/yo'q tanlov = o'tkazildi (hech narsa yozilmaydi). */
export function joylashniTasdiqla(bandlar: readonly SorovBand[], fayllar: readonly KelganFayl[], tanlov: ReadonlyMap<number, string | null>, sana: string, idYasa: (i: number) => string): JoylashNatija {
  let joriy = [...bandlar];
  const n: JoylashNatija = { bandlar: joriy, joylandi: 0, yangiVersiya: 0, takror: 0, otkazildi: 0 };
  fayllar.forEach((f, i) => {
    const bandId = tanlov.get(i) ?? null;
    const k = bandId ? joriy.findIndex((b) => b.id === bandId) : -1;
    if (k < 0) { n.otkazildi += 1; return; }
    const r = faylQosh(joriy[k], { id: idYasa(i), nom: f.nom, xesh: f.xesh, hajm: f.hajm, sana, hujjatId: f.hujjatId ?? null });
    if (r.holat === 'takror') { n.takror += 1; return; }
    joriy = joriy.map((b, j) => (j === k ? r.band : b));
    n.joylandi += 1;
    if (r.holat === 'yangi-versiya') n.yangiVersiya += 1;
  });
  n.bandlar = joriy;
  return n;
}
