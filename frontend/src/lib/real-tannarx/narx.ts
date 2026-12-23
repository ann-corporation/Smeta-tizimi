/**
 * Narx tarixi, yopilgan qatorlar, yetkazib beruvchi va PROGNOZ. Qoidalar o'zimizniki emas: yopishTahlili, nazoratHisobla, bittaNds va prognozQur
 * (Ta'minot nazorati va narx dinamikasi bilan bitta funksiya), bu yerda faqat ma'lumot shularga beriladi.
 */
import { ayir, kop2, qosh } from '../hisob-yadro';
import type { NarxDinamikaPaket } from '../narx-dinamika/tiplar';
import { prognozQur } from '../narx-dinamika/prognoz';
import { lugatKalit } from '../ombor-moslash/lugat';
import { sinonimXaritasi } from '../taminot-nazorat/bir-c';
import { materialKaliti, nazoratHisobla, taminotchiKaliti, type Kirim, type Nazorat, type Taminotchi } from '../taminot-nazorat/hisob';
import { bittaNds, kuzatuvlarga, narxBiriktir, type Kuzatuv, type XomKuzatuv } from '../taminot-nazorat/kuzatuv';
import { materialmi } from '../taminot-nazorat/materialmi';
import { realNarxTopuvchi, yopishTahlili, type YopishQator, type YopishTahlil } from '../taminot-nazorat/solishtirma';
import { davrBoshi, foizFarq, mediana, oyi } from '../taminot-nazorat/statistika';
import { yig } from './davr';
import type { NarxTarixiXom, Son, TannarxObyektXom } from './turlar';

export type KalitOl = (nomi: string, birlik: string | null) => string | null;
export type NarxAsos = { xom: NarxTarixiXom; kuz: Kuzatuv[]; kalitOl: KalitOl };
/** Bir marta tayyorlanadi, besh savol ham shundan o'qiydi. */
export function narxAsosi(xom: NarxTarixiXom): NarxAsos {
  return { xom, kuz: kuzatuvlarga(xom.kuzatuvlar), kalitOl: sinonimXaritasi(xom.lugat.map((x) => ({ ibora_kalit: lugatKalit(x.ibora).slice(0, 200), kanonik: x.kanonik, birlik: x.birlik }))) };
}
const kalit = (a: NarxAsos, nomi: string, birlik: string | null) => a.kalitOl(nomi, birlik) ?? materialKaliti(nomi, birlik);

/* ───── Yopilgan qatorlar ───── */
export type Yopilgan = { f2: YopishTahlil; m29: YopishTahlil; /** qator_id -> razdel nomi */ razdel: ReadonlyMap<number, string> };
export function yopilganTahlil(o: Pick<TannarxObyektXom, 'obyekt_id' | 'yopilgan' | 'chiqim'>, a: NarxAsos): Yopilgan {
  const real = realNarxTopuvchi(a.kuz), f2 = o.yopilgan.filter((x) => materialmi(x) && !!x.nomi);
  return {
    f2: yopishTahlili(f2.map((x): YopishQator => ({ ref: x.qator_id, nomi: x.nomi!, birligi: x.birligi, hajm: x.hajm, narx: x.narx, gacha: `${x.oy}-31`, obyektId: o.obyekt_id, akt: x.akt })), real, a.kalitOl),
    m29: yopishTahlili(o.chiqim.map((x, i): YopishQator => ({ ref: i, nomi: x.nomi, birligi: x.birligi, hajm: x.hajm, narx: x.smeta_narx, gacha: `${x.oy}-31`, obyektId: o.obyekt_id, akt: x.oy })), real, a.kalitOl),
    razdel: new Map(f2.flatMap((x) => (x.razdel ? [[x.qator_id, x.razdel] as const] : []))),
  };
}

/* ───── Narx tarixi ───── */
export type TarixNuqta = { id: number; sana: string; narx: number; manba: string; taminotchi: string | null; hujjat: string | null; ndsNomalum: boolean; /** QQS holati boshqa: oy hisobiga kirmaydi. */ chetda: boolean };
export type TarixOy = { oy: string; min: number; mediana: number; oxirgi: number; soni: number };
export type Resurs = { kalit: string; nomi: string; birligi: string; soni: number; oxirgi: { narx: number; sana: string }; smeta: Son; /** smeta narxi obyektlarda har xil bo'lsa mediana olingan */ smetaHarXil: boolean; farqFoiz: Son; nuqtalar: TarixNuqta[]; oylar: TarixOy[]; chetda: number };

const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** Hamma manba (kirim, faktura, taklif, katalog, kelishuv, qo'lda). Birlik boshqa bo'lsa — alohida resurs. */
export function narxTarixi(a: NarxAsos): Resurs[] {
  const g = new Map<string, { x: XomKuzatuv; nomi: string; birligi: string }[]>();
  for (const x of a.xom.kuzatuvlar) {
    const nomi = matn(x.manba_snapshot?.nom) ?? x.nom_key ?? '', birligi = matn(x.manba_snapshot?.birlik) ?? x.birlik_key ?? '', k = Number(x.narx) > 0 && x.sana ? kalit(a, nomi, birligi) : null;
    if (!k) continue;
    const q = g.get(k); if (q) q.push({ x, nomi, birligi }); else g.set(k, [{ x, nomi, birligi }]);
  }
  const sm = new Map<string, number[]>();
  for (const s of a.xom.smeta) { const k = kalit(a, s.nomi, s.birligi); if (k) sm.set(k, [...(sm.get(k) ?? []), Number(s.narx)]); }
  return [...g.entries()].map(([k, q]): Resurs => {
    const { nomi, birligi } = q[q.length - 1];
    // Yozilishi har xil bo'lsa ham bitta resurs: QQS tanlovi butun resurs bo'yicha bitta bo'lishi uchun nom birlashtiriladi.
    const n = bittaNds(q.map(({ x }): Kirim => ({ id: Number(x.id), sana: x.sana.slice(0, 10), nomi, birligi, miqdor: null, narx: Number(x.narx), taminotchi: null, obyektId: null, hujjat: null, nds: x.nds_holati === 'nomalum' ? 'nomalum' : 'siz' })));
    const mos = new Set(n.kirimlar.filter((x) => x.narx != null).map((x) => x.id));
    const nuqtalar = q.map(({ x }): TarixNuqta => ({ id: Number(x.id), sana: x.sana.slice(0, 10), narx: Number(x.narx), manba: x.manba_tur, taminotchi: matn(x.manba_snapshot?.postavshik), hujjat: matn(x.manba_snapshot?.hujjat_raqam), ndsNomalum: x.nds_holati === 'nomalum', chetda: !mos.has(Number(x.id)) }))
      .sort((x, y) => x.sana.localeCompare(y.sana) || x.id - y.id);
    const oyM = new Map<string, number[]>(); for (const x of nuqtalar) if (!x.chetda) { const o = oyi(x.sana); oyM.set(o, [...(oyM.get(o) ?? []), x.narx]); }
    const oylar = [...oyM.entries()].map(([oy, xs]) => ({ oy, min: Math.min(...xs), mediana: mediana(xs)!, oxirgi: xs[xs.length - 1], soni: xs.length }));
    const solish = nuqtalar.filter((x) => !x.chetda), ox = solish[solish.length - 1], s = sm.get(k) ?? [], smeta = mediana(s);
    return { kalit: k, nomi, birligi, soni: nuqtalar.length, oxirgi: { narx: ox.narx, sana: ox.sana }, smeta, smetaHarXil: new Set(s).size > 1, farqFoiz: foizFarq(ox.narx, smeta), nuqtalar, oylar, chetda: n.chetda };
  }).sort((x, y) => y.soni - x.soni || x.nomi.localeCompare(y.nomi));
}

/* ───── Yetkazib beruvchi, 12 oy ───── */
export type Dalil = { id: number; sana: string; nomi: string; birligi: string; narx: number; boshqalar: number; foiz: number; ortiqcha: Son; hujjat: string | null };
export type YetkazuvchiNatija = { nazorat: Nazorat; dan: string; dalil: (kalit: string) => Dalil[]; chetda: number };
export function yetkazuvchilar(a: NarxAsos, bugun: string): YetkazuvchiNatija {
  const dan = davrBoshi(bugun, '12')!;
  const kir = a.xom.kirimlar.filter((x) => x.sana >= dan).map((x): Kirim => ({ id: Number(x.id), sana: x.sana.slice(0, 10), nomi: (x.nomi ?? '').trim(), birligi: (x.birligi ?? '').trim(), miqdor: x.obyomi == null ? null : Number(x.obyomi), narx: null, taminotchi: matn(x.postavshik), obyektId: x.obyekt_id, hujjat: matn(x.hujjat) }));
  const b = bittaNds(narxBiriktir(kir, a.kuz)), nazorat = nazoratHisobla(b.kirimlar, {}, null);
  const dalil = (k: string): Dalil[] => nazorat.materiallar.flatMap((m) => m.kirimlar.flatMap((x): Dalil[] => (x.narx == null || x.asos == null || taminotchiKaliti(x.taminotchi) !== k ? []
    : [{ id: x.id, sana: x.sana, nomi: x.nomi, birligi: x.birligi, narx: x.narx, boshqalar: x.asos, foiz: foizFarq(x.narx, x.asos)!, ortiqcha: x.ortiqcha, hujjat: x.hujjat }])))
    .sort((x, y) => y.foiz - x.foiz || y.sana.localeCompare(x.sana));
  return { nazorat, dan, dalil, chetda: b.chetda };
}
/** Avval shubhali, keyin kuzatuv, keyin arzon/odatdagi; solishtirib bo'lmaydigani oxirida. */
export function yetkazuvchiTartibi(xs: readonly Taminotchi[]): Taminotchi[] {
  const D = { shubhali: 0, kuzatuv: 1, normal: 2, kam: 3 } as const;
  return [...xs].sort((a, b) => D[a.xulosa.daraja] - D[b.xulosa.daraja] || (b.ortiqcha ?? -1) - (a.ortiqcha ?? -1) || (b.summa ?? -1) - (a.summa ?? -1));
}

/* ───── PROGNOZ (fakt emas) ───── */
export const PROGNOZ_OY = 6;
export type PrognozNatijasi = { /** hozir va tugash oyi o'rtasi */ oy: string; /** bugungi narxdagi farq ustiga */ qoshimcha: number; /** smetaga nisbatan jami farq */ farq: Son; joriy: Son; trendli: number; trendsiz: number };
const oyRaqam = (oy: string) => Number(oy.slice(0, 4)) * 12 + Number(oy.slice(5, 7)) - 1;
const oyMatni = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
/** Qolgan ish hozirdan tugash oyigacha teng olinadi: o'rtadagi oy narxi. Yo'nalishi yo'q resurs bugungi narxida. Hech birida yo'nalish bo'lmasa null. */
export function prognozHisobla(p: NarxDinamikaPaket, resurslar: readonly Resurs[], bugun: string, tugashOy: string): PrognozNatijasi | null {
  const hozir = oyRaqam(bugun), t = oyRaqam(tugashOy);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(tugashOy) || t <= hozir) return null;
  const oy = oyMatni(hozir + Math.ceil((t - hozir) / 2)), dan = oyMatni(hozir - PROGNOZ_OY + 1), m = new Map(resurslar.map((r) => [r.kalit, r]));
  let qoshimcha = 0, trendli = 0, trendsiz = 0;
  for (const r of p.resurslar) {
    if (!(r.qoldiq_hajm > 0)) continue;
    const tarix = m.get(materialKaliti(r.nom, r.birlik) ?? ''), n = tarix ? prognozQur(tarix.oylar.filter((x) => x.oy >= dan).map((x) => ({ oy: x.oy, ortacha_narx: x.mediana, n: x.soni })), oy) : null;
    if (!n?.ok) { trendsiz += 1; continue; }
    trendli += 1; qoshimcha = qosh(qoshimcha, kop2(r.qoldiq_hajm, ayir(n.narx, r.joriy_narx)));
  }
  return trendli ? { oy, qoshimcha, farq: yig([p.qoldiq.malum.farq, qoshimcha]), joriy: yig([p.qoldiq.malum.joriy, qoshimcha]), trendli, trendsiz } : null;
}

/** Qolgan ishni qimmatlashtirayotgan resurslar (bugungi narx - smeta narxi) x qolgan hajm. */
export const qoldiqSabablari = (p: NarxDinamikaPaket, n = 8) => [...p.resurslar].filter((r) => r.qoldiq_farq !== 0).sort((a, b) => Math.abs(b.qoldiq_farq) - Math.abs(a.qoldiq_farq)).slice(0, n);
