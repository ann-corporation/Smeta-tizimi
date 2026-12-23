/**
 * NARX MANBASINI (1C hisoboti: fayl yoki saqlangan t2_narx_manba) KIRIMLARGA MOSLASH. QURAI kirimi nakladnoy bo'yicha, 1C fakturadan yoziladi.
 * Kirim — miqdor, sana, ta'minotchi; 1C — narx. Ikkalasi yonma-yon turadi, kirim o'zgarmaydi.
 *  1) `kirimJuftla`: har narxsiz kirim nomi -> 1C pozitsiyasi (bir pozitsiyaga ko'p nom tushishi mumkin). Aniq va avval tasdiqlangani o'zi bog'lanadi,
 *     qolganiga TAKLIF: odam tasdiqlamaguncha yozilmaydi. Birlik yoki o'lcham raqami boshqa bo'lsa taklif ham qilinmaydi.
 *  2) `narxTaqsimla`: bog'langan nomning har kirimiga narx. Noaniq bo'lsa yozilmaydi (sababi sanaladi).
 * Sof funksiyalar. Birlik koeffitsienti bilan aylantirish yo'q.
 */
import { lugatKalit } from '../ombor-moslash/lugat';
import { nomTokenlari, raqamImzosi, tokenO_xshashlik, trigramO_xshashlik } from '../ombor-moslash/moslash';
import { guruhla, materialKaliti, type Kirim } from './hisob';
import type { Kuzatuv } from './kuzatuv';
import { normalKalit, standartlar, standartsiz, standartZid } from './nom-normal';
import { narxQiymati, type ExcelNarx, type HujjatYozuv, type Moslik, type NdsTanlov } from './narx-kiritish';

/** Faktura sanasi kirimdan ko'pi bilan shuncha kun farq qiladi (egasi qoidasi 23.12.2026: 3 oylik moslik yetarli). */
export const KUN_CHEGARA = 92;
/** Shu kun ichidagi faktura — shu kirimning o'z hujjati deb olinadi ('aniq'); undan uzog'i yoki sanasizi — 'oyna' (taxminiy). */
export const KUN_ANIQ = 7;
export const TAKLIF_BALL = 0.5;
export type Sinonim = { ibora_kalit: string; kanonik: string; birlik: string | null };
/** Nega taklif qilindi: yozuvi yoki so'z tartibi farq qiladi, standart raqami yozilishi, qisqartma, o'xshash so'zlar. */
export type Sabab = 'yozuv' | 'standart' | 'qisqartma' | 'oxshash';
export type Nomzod = { kalit: string; nomi: string; birligi: string; ball: number; sabab: Sabab };
/** `kalit` — kirimdagi material, `tanlangan` va nomzodlar — 1C pozitsiyasi. `kirimlar` — shu nomdagi narxsiz kirimlar. */
export type Juft = { kalit: string; nomi: string; birligi: string; kirimlar: Kirim[]; holat: 'aniq' | 'eslab' | 'taklif' | 'yoq'; tanlangan: string | null; nomzodlar: Nomzod[] };

const birligi = (kalit: string) => kalit.slice(kalit.lastIndexOf('|') + 1);
const yetkazuvchi = (x: string | null) => (x ? lugatKalit(x, 'kontragent') || null : null);
const kun = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

/** Tasdiqlangan juftlar: 1C yozilishi + birlik -> kirimdagi material kaliti. */
export function sinonimXaritasi(xs: readonly Sinonim[]): (nomi: string, birlik: string | null) => string | null {
  const m = new Map(xs.map((x) => [`${x.ibora_kalit}|${x.birlik ? birligi(materialKaliti('x', x.birlik) ?? '|') : ''}`, x.kanonik]));
  return (nomi, birlik) => {
    const k = lugatKalit(nomi).slice(0, 200), b = birligi(materialKaliti('x', birlik) ?? '|');
    const kan = m.get(`${k}|${b}`) ?? m.get(`${k}|`);
    return kan ? materialKaliti(kan, birlik) : null;
  };
}

/** Avval tasdiqlangan juftlar kuzatuvlarning o'zidan olinadi: kirimdagi material -> 1C yozilishi (oxirgisi). */
export function eslangan(kuz: readonly Kuzatuv[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const x of [...kuz].sort((a, b) => a.id - b.id)) { const c = x.kalit && x.harakatId != null && x.aslNom ? materialKaliti(x.aslNom, x.birligi) : null; if (c) m.set(x.kalit!, c); }
  return m;
}

/** Kompaniya bo'yicha saqlangan tasdiqlar: kirimdagi material kaliti -> 1C dagi material kaliti. */
export function juftXaritasi(xs: readonly { kirim_nom: string; kirim_birlik: string; manba_nom: string; manba_birlik: string }[]): Map<string, string> {
  return new Map(xs.flatMap((x) => { const k = materialKaliti(x.kirim_nom, x.kirim_birlik), m = materialKaliti(x.manba_nom, x.manba_birlik); return k && m ? [[k, m] as const] : []; }));
}

/** Qatorlarining yarmidan ko'pi sanasiz manba — davr o'rtachasi deb taklif qilinadi (odam o'zgartira oladi). */
export const davrOrtachasi = (satrlar: readonly ExcelNarx[]): boolean => satrlar.filter((x) => !x.sana).length > satrlar.length / 2;

/** Manbaning materiallar bo'yicha guruhlangan ko'rinishi (bir marta quriladi). */
export const manbaGuruh = (satrlar: readonly ExcelNarx[]): Map<string, ExcelNarx[]> => guruhla(satrlar, (x) => materialKaliti(x.nomi, x.birligi));

/** Qisqartma («medn.» = «mednyy»): ikkala nomning HAR so'zi juft topadi — aynan bir xil yoki biri ikkinchisining boshi (kamida 3 harf). Ortiqcha so'z bo'lsa — emas. */
function qisqartmami(a: readonly string[], b: readonly string[]): boolean {
  if (!a.length || a.length !== b.length) return false;
  const qoldi = [...b].sort((x, y) => y.length - x.length);
  return [...a].sort((x, y) => y.length - x.length).every((x) => {
    let i = qoldi.indexOf(x);
    if (i < 0) i = qoldi.findIndex((y) => Math.min(x.length, y.length) >= 3 && !/\d/.test(x + y) && (x.startsWith(y) || y.startsWith(x)));
    if (i < 0) return false;
    qoldi.splice(i, 1); return true;
  });
}

export function kirimJuftla(kirimlar: readonly Kirim[], manba: ReadonlyMap<string, ExcelNarx[]>, eski: ReadonlyMap<string, string> = new Map()): Juft[] {
  type M = { kalit: string; tok: string[]; matn: string; x: ExcelNarx[] };
  const tokenlar = (nom: string) => nomTokenlari(standartsiz(nom)), normal = new Map<string, M[]>();
  const normalBelgi = (kalit: string, nom: string) => `${birligi(kalit)}#${normalKalit(nom)}`;
  // Indeks: birlik + o'lcham raqamlari + so'z boshi. Hammani hammaga solishtirmaslik uchun.
  const indeks = new Map<string, M[]>();
  const bosh = (tok: string[]) => [...new Set(tok.filter((x) => /[a-z]{3}/.test(x)).map((x) => x.slice(0, 4)))];
  const belgi = (kalit: string, tok: string[]) => `${birligi(kalit)}#${raqamImzosi(tok)}`;
  for (const [kalit, x] of manba) {
    const tok = tokenlar(x[0].nomi), m: M = { kalit, tok, matn: tok.join(' '), x };
    const nk = normalBelgi(kalit, x[0].nomi), bir = normal.get(nk); if (bir) bir.push(m); else normal.set(nk, [m]);
    for (const b of bosh(tok)) { const i = `${belgi(kalit, tok)}#${b}`; const a = indeks.get(i); if (a) a.push(m); else indeks.set(i, [m]); }
  }
  return [...guruhla(kirimlar.filter((x) => x.narx == null), (x) => materialKaliti(x.nomi, x.birligi))].map(([kalit, ks]): Juft => {
    const asos = { kalit, nomi: ks[0].nomi, birligi: ks[0].birligi, kirimlar: ks, nomzodlar: [] as Nomzod[] };
    if (manba.has(kalit)) return { ...asos, holat: 'aniq', tanlangan: kalit };
    const e = eski.get(kalit);
    if (e && manba.has(e)) return { ...asos, holat: 'eslab', tanlangan: e };
    const tok = tokenlar(ks[0].nomi), matn = tok.join(' '), teng = new Set(normal.get(normalBelgi(kalit, ks[0].nomi)) ?? []);
    const yt = new Set(ks.map((x) => yetkazuvchi(x.taminotchi)).filter(Boolean)), kunlar = ks.map((x) => kun(x.sana));
    const nomzodlar = [...new Set([...teng, ...bosh(tok).flatMap((b) => indeks.get(`${belgi(kalit, tok)}#${b}`) ?? [])])].flatMap((m): Nomzod[] => {
      if (standartZid(ks[0].nomi, m.x[0].nomi)) return [];
      const bir = teng.has(m), qisqa = !bir && qisqartmami(tok, m.tok);
      const nom = bir ? 0.95 : qisqa ? 0.9 : 0.55 * tokenO_xshashlik(tok, m.tok) + 0.45 * trigramO_xshashlik(matn, m.matn);
      const sabab: Sabab = bir ? (standartlar(ks[0].nomi) || standartlar(m.x[0].nomi) ? 'standart' : 'yozuv') : qisqa ? 'qisqartma' : 'oxshash';
      if (nom < TAKLIF_BALL) return [];
      const y = m.x.some((x) => yt.has(yetkazuvchi(x.taminotchi))) ? 0.1 : 0;
      const s = m.x.some((x) => x.sana && kunlar.some((d) => Math.abs(d - kun(x.sana!)) <= KUN_CHEGARA)) ? 0.05 : 0;
      return [{ kalit: m.kalit, nomi: m.x[0].nomi, birligi: m.x[0].birligi, ball: Math.min(0.99, nom + y + s), sabab }];
    }).sort((a, b) => b.ball - a.ball || a.nomi.localeCompare(b.nomi)).slice(0, 3);
    return { ...asos, nomzodlar, holat: nomzodlar.length ? 'taklif' : 'yoq', tanlangan: null };
  }).sort((a, b) => b.kirimlar.length - a.kirimlar.length);
}

const raqamKalit = (s: string | null) => (s ?? '').toLowerCase().replace(/[^\p{L}\d]/gu, '').replace(/^0+/, '');
/** Hujjat (nakladnoy/faktura) raqami bir xil; juda qisqa yoki bo'sh raqam dalil emas. */
const hujjatMos = (a: string | null, b: string | null) => { const x = raqamKalit(a); return x.length >= 2 && x === raqamKalit(b); };

export type Taqsim = {
  yozuvlar: { harakat_id: number; narx: number; moslik: Moslik; qator: number; asl_nom: string | null }[];
  /** Narx yozilmagan kirimlar soni, sababi bilan. */
  ziddiyat: number; sanaUzoq: number; taminotchiBoshqa: number;
};
/**
 * Har narxsiz kirimga: (a) ta'minotchi mos (1C da yozilmagan bo'lsa — cheklamaydi); (b) sanasi eng yaqin (<= 92 kun) faktura narxi.
 * Har kirim bo'yicha hisobotda (hujjat raqami, miqdor bor) 92 kun ichida avval: hujjat raqami teng, keyin 7 kun ichida miqdori teng,
 * keyin 7 kun ichida, keyin miqdori teng;
 * (c) yaqin sanali faktura yo'q, lekin sanasiz qatorlarning hammasida narx bitta bo'lsa — o'sha narx. Ikki xil narx chiqsa yozilmaydi.
 * `sanasiz` — eski davr hisoboti (davr o'rtacha narxi): sana chegarasi yo'q, ta'minotchi to'smaydi (o'zinikisi bo'lsa o'sha afzal); har doim 'oyna' (taxminiy).
 */
export function narxTaqsimla(juftlar: readonly Juft[], manba: ReadonlyMap<string, ExcelNarx[]>, sanasiz = false): Taqsim {
  const out: Taqsim = { yozuvlar: [], ziddiyat: 0, sanaUzoq: 0, taminotchiBoshqa: 0 };
  for (const j of juftlar) {
    const hamma = j.tanlangan ? manba.get(j.tanlangan) : undefined; if (!hamma) continue;
    // Nomini odam tasdiqlagan juft: hujjati va QQS holati bor bo'lsa server 'tasdiqlangan' qiladi.
    const odam = j.holat === 'taklif' || j.holat === 'yoq' || j.holat === 'eslab';
    for (const k of j.kirimlar) {
      const t = yetkazuvchi(k.taminotchi);
      const oziniki = t ? hamma.filter((x) => yetkazuvchi(x.taminotchi) === t) : [];
      const xs = oziniki.length ? oziniki : t && !sanasiz ? hamma.filter((x) => !yetkazuvchi(x.taminotchi)) : hamma;
      if (!xs.length) { out.taminotchiBoshqa += 1; continue; }
      const yaqin = xs.flatMap((x) => { const f = x.sana ? Math.abs(kun(x.sana) - kun(k.sana)) : Infinity; return f <= (sanasiz ? 1e9 : KUN_CHEGARA) ? [{ x, f }] : []; });
      const daraja = ({ x, f }: { x: ExcelNarx; f: number }) => {
        if (hujjatMos(x.hujjat, k.hujjat)) return 0;
        const teng = x.miqdor != null && k.miqdor != null && Math.abs(x.miqdor - k.miqdor) < 1e-6;
        return f <= KUN_ANIQ ? (teng ? 1 : 2) : teng ? 3 : 4;
      };
      const d = Math.min(...yaqin.map(daraja)), ustun = yaqin.filter((y) => daraja(y) === d);
      const eng = Math.min(...ustun.map((y) => y.f));
      const tanlov = yaqin.length ? ustun.filter((y) => y.f === eng).map((y) => y.x) : xs.filter((x) => !x.sana);
      const narx = [...new Set(tanlov.map((x) => x.narx))];
      if (!narx.length) out.sanaUzoq += 1;
      else if (narx.length > 1) out.ziddiyat += 1;
      else out.yozuvlar.push({ harakat_id: k.id, narx: narx[0], moslik: !sanasiz && yaqin.length && (eng <= KUN_ANIQ || d === 0) ? (odam ? 'tasdiqlangan' : 'aniq') : 'oyna', qator: tanlov[0].qator, asl_nom: j.tanlangan === j.kalit ? null : tanlov[0].nomi });
    }
  }
  return out;
}

/**
 * Kirimga tushmagan, lekin sanasi bor faktura qatorlari — alohida narx kuzatuvi (hujjat narxi). Bitta kirim nomiga bog'langani o'sha nom bilan yoziladi, asl yozuvi saqlanadi.
 * Bir kirimga narx bergan qator bu yerda QAYTA yozilmaydi (bitta xarid ikki marta sanalmasin). Sanasiz qator kuzatuv bo'la olmaydi — `sanasiz` da sanaladi.
 * Davr o'rtachasi bo'lgan hisobot uchun chaqirilmaydi: u aniq kundagi faktura narxi emas.
 */
export function hujjatQatorlari(juftlar: readonly Juft[], manba: ReadonlyMap<string, ExcelNarx[]>, t: Taqsim, nds: NdsTanlov): { qatorlar: HujjatYozuv[]; sanasiz: number } {
  const ishlatilgan = new Set(t.yozuvlar.map((x) => x.qator)), nomlar = guruhla(juftlar, (j) => j.tanlangan);
  let sanasiz = 0; const bor = new Set<string>(), qatorlar: HujjatYozuv[] = [];
  for (const [kalit, satrlar] of manba) for (const x of satrlar) {
    if (ishlatilgan.has(x.qator)) continue;
    if (!x.sana) { sanasiz += 1; continue; }
    const js = nomlar.get(kalit) ?? [], m = js.length === 1 ? js[0] : undefined, q = narxQiymati(x.narx, nds), iz = `${kalit}|${x.sana}|${x.narx}|${x.taminotchi ?? ''}`;
    if (!q || bor.has(iz)) continue;
    bor.add(iz); qatorlar.push({ ...q, nom: m?.nomi ?? x.nomi, birlik: m?.birligi ?? x.birligi, sana: x.sana, postavshik: x.taminotchi, asl_nom: m && m.nomi !== x.nomi ? x.nomi : null, moslik: 'aniq' });
  }
  return { qatorlar, sanasiz };
}
