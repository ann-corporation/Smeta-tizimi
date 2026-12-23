/**
 * NARX KUZATUVI — hamma o'quvchi (nazorat sahifasi, narx harakati, F-2 signali) uchun haqiqiy narxning YAGONA manbasi (t2_narx_kuzatuv).
 * Sof funksiyalar. Narx QQS siz; QQS holati yozilmagan kuzatuv `nds: 'nomalum'` — QQS siz narx bilan ARALASHTIRILMAYDI.
 */
import { guruhla, materialKaliti, type Kirim } from './hisob';

export type Kuzatuv = {
  id: number; /** kirim — omborga kirgan (harakatId bor); faktura — hujjatdagi narx */ manba: 'kirim' | 'faktura'; harakatId: number | null;
  kalit: string | null; nomi: string; birligi: string; narx: number; nds: 'siz' | 'nomalum'; ishonch: 'tasdiqlangan' | 'kuzatilgan' | 'taxminiy';
  sana: string; taminotchi: string | null; hujjat: string | null;
  /** Narx olingan hujjatdagi (1C) yozilishi, kirimdagidan farq qilsa. Tasdiqlangan juft shu yerda eslab qolinadi. */ aslNom?: string | null;
};
export type XomKuzatuv = { id: number; manba_tur: string; manba_id: number | null; narx: unknown; nds_holati: string; ishonch: string; sana: string; nom_key: string | null; birlik_key: string | null; manba_snapshot: Record<string, unknown> | null };

const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** Server qatori -> kuzatuv. Narxi yaroqsiz yoki storno qilingan kirimniki — tashlanadi. */
export function kuzatuvlarga(xom: readonly XomKuzatuv[], storno: ReadonlySet<number> = new Set()): Kuzatuv[] {
  return xom.flatMap((x): Kuzatuv[] => {
    const narx = Number(x.narx), s = x.manba_snapshot ?? {}, kirim = x.manba_tur === 'prixod', hid = kirim && x.manba_id != null ? Number(x.manba_id) : null;
    if (!(narx > 0) || !x.sana || (hid != null && storno.has(hid)) || (!kirim && x.manba_tur !== 'faktura')) return [];
    const nomi = matn(s.nom) ?? x.nom_key ?? '', birligi = matn(s.birlik) ?? x.birlik_key ?? '';
    return [{ id: Number(x.id), manba: kirim ? 'kirim' : 'faktura', harakatId: hid, kalit: materialKaliti(nomi, birligi), nomi, birligi, narx,
      nds: x.nds_holati === 'nds_siz' || x.nds_holati === 'nds_bilan' ? 'siz' : 'nomalum', ishonch: x.ishonch === 'tasdiqlangan' || x.ishonch === 'kuzatilgan' ? x.ishonch : 'taxminiy',
      sana: x.sana.slice(0, 10), taminotchi: matn(s.postavshik), hujjat: matn(s.hujjat_raqam), aslNom: matn(s.asl_nom) }];
  });
}

/** Kirimlarga kuzatilgan narxni biriktiradi. Kuzatuvi yo'q kirim — narxi noma'lum. */
export function narxBiriktir(kirimlar: readonly Kirim[], kuz: readonly Kuzatuv[]): Kirim[] {
  const m = new Map(kuz.flatMap((x) => (x.harakatId == null ? [] : [[x.harakatId, x] as const])));
  return kirimlar.map((x) => { const y = m.get(x.id); return y ? { ...x, narx: y.narx, nds: y.nds, ishonch: y.ishonch, hujjat: x.hujjat ?? y.hujjat } : { ...x, narx: null }; });
}

/**
 * Bir materialda QQS holati ma'lum va noma'lum narxlar aralashsa, faqat bittasi solishtiriladi: soni ko'pi, teng bo'lsa — ma'lumi.
 * Qolganining narxi solishtirishdan chiqadi va `chetda` da sanaladi. `nomalum` — solishtirilganlardan QQS holati noma'lum bo'lganlari.
 */
export function bittaNds(kirimlar: readonly Kirim[]): { kirimlar: Kirim[]; chetda: number; nomalum: number } {
  const tanlov = new Map([...guruhla(kirimlar.filter((x) => x.narx != null), (x) => materialKaliti(x.nomi, x.birligi))]
    .map(([k, xs]) => { const n = xs.filter((x) => x.nds === 'nomalum').length; return [k, n > xs.length - n] as const; }));
  let chetda = 0, nomalum = 0;
  const out = kirimlar.map((x) => {
    if (x.narx == null) return x;
    const n = x.nds === 'nomalum', mos = (tanlov.get(materialKaliti(x.nomi, x.birligi) ?? '') ?? false) === n;
    if (!mos) { chetda += 1; return { ...x, narx: null }; }
    if (n) nomalum += 1;
    return x;
  });
  return { kirimlar: out, chetda, nomalum };
}
