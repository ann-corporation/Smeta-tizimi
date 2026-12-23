/**
 * Obyekt tanlashda qavatlar: LOYIHA › SHARTNOMA › OBYEKT › RAZDEL (egasi 2026-10-20: «hamma joyda obyektlarni tanlaydigan
 * dropdownlarda shartnomalar, ichidan obyektlar — loyiha ham qavatlarda bo'lsin»; 2026-12-23: «hamma joyda ajratib ko'rsatsin»).
 * Bog'lanish: obyekt.loyiha_id, shartnoma.loyiha_id va t2_shartnoma_bog (faol). Ma'lumot o'qilmasa — oddiy ro'yxat.
 * Hujjat: docs/IYERARXIYA.md.
 */
import { sbOqi } from '../api/supabase';
import { obyektlarKlientiQayd } from '../api/obyektlar-kesh-belgi';
import { iyerarxiyaXomOl, type IyerarxiyaRazdel, type IyerarxiyaXom } from '../api/t2-iyerarxiya';
import { qidiruvKaliti } from '../i18n/lotin-kirill';
import { raqamTozala } from './raqam-belgi';

export type Razdel = IyerarxiyaRazdel;
export type IerarxiyaManba = {
  loyihalar: ReadonlyArray<{ id: number; nom: string | null }>;
  shartnomalar: ReadonlyArray<{ id: number; nom: string | null; raqam: string | null; loyiha_id: number | null }>;
  boglar: ReadonlyArray<{ obyekt_id: number; shartnoma_id: number }>;
  /** Obyekt -> loyiha: ekran obyektni `loyiha_id` siz bergan joyda (masalan akt svodi) loyiha shundan topiladi. */
  obyektLoyiha?: ReadonlyMap<number, number | null>;
  /** Obyekt -> razdellar (faol smeta). Yo'q bo'lsa — server hali bermaydi, razdel qavati ko'rsatilmaydi. */
  razdellar?: ReadonlyMap<number, readonly Razdel[]>;
  /** false — qavat ruxsat bo'yicha berilmagan: «Shartnomasiz» deb YOZILMAYDI, qavat umuman chizilmaydi. */
  korinadi?: { loyiha: boolean; shartnoma: boolean };
};
export type ObyektLike = { id: number; nom: string | null; loyiha_id?: number | null };
export type ObyektGuruh<O> = { kalit: string; loyiha: string; shartnoma: string | null; obyektlar: O[] };

const LOYIHASIZ = 'Loyihasiz';
/** Ekran obyektni `loyiha_id` siz berdi va bog'lanish ham topilmadi: «Loyihasiz» deb da'vo qilinmaydi. */
export const LOYIHA_NOMALUM = 'Loyihasi aniqlanmagan';
const SHARTNOMASIZ = 'Shartnomasiz';

type ShartnomaYozuv = IerarxiyaManba['shartnomalar'][number];
export const shartnomaYorligi = (s: { id: number; nom: string | null; raqam: string | null }) => `${s.raqam ? `№${raqamTozala(s.raqam)}` : `#${s.id}`}${s.nom ? ` ${s.nom}` : ''}`;

/** Obyekt qayerda turadi: loyiha va asosiy shartnoma (guruhlash, daraxt va yo'l — bitta qoida). */
function joyTopuvchi(m: IerarxiyaManba | null) {
  const loyiha = new Map((m?.loyihalar ?? []).map((l) => [l.id, l.nom ?? `Loyiha #${l.id}`]));
  const shartnoma = new Map((m?.shartnomalar ?? []).map((s) => [s.id, s]));
  const boglar = new Map<number, number[]>();
  for (const b of m?.boglar ?? []) { const a = boglar.get(b.obyekt_id); if (a) a.push(b.shartnoma_id); else boglar.set(b.obyekt_id, [b.shartnoma_id]); }
  return (x: ObyektLike): { lId: number | null; lNom: string | null; s: ShartnomaYozuv | null } => {
    const o = { id: x.id, loyiha_id: x.loyiha_id === undefined ? m?.obyektLoyiha?.get(x.id) : x.loyiha_id };
    const sIdlar = (boglar.get(o.id) ?? []).filter((id) => shartnoma.has(id)).sort((a, b) => a - b);
    const sId = sIdlar.find((id) => shartnoma.get(id)!.loyiha_id === o.loyiha_id) ?? sIdlar[0];
    const s = sId != null ? shartnoma.get(sId)! : null;
    const lId = o.loyiha_id ?? s?.loyiha_id ?? null;
    return { lId, lNom: lId != null ? (loyiha.get(lId) ?? `Loyiha #${lId}`) : m && o.loyiha_id === undefined ? LOYIHA_NOMALUM : null, s };
  };
}

/** Obyektlarni «Loyiha › Shartnoma» guruhlariga ajratadi. Bir obyekt bir nechta shartnomada bo'lsa — loyihasi mos birinchisida. */
export function obyektGuruhla<O extends ObyektLike>(obyektlar: readonly O[], m: IerarxiyaManba | null): ObyektGuruh<O>[] {
  const joy = joyTopuvchi(m);
  const guruhlar = new Map<string, ObyektGuruh<O>>();
  for (const o of obyektlar) {
    const { lId, lNom, s } = joy(o);
    const kalit = `${lId ?? lNom ?? '-'}|${s?.id ?? '-'}`;
    const sNom = s ? `Shartnoma ${shartnomaYorligi(s)}` : (m && m.korinadi?.shartnoma !== false ? SHARTNOMASIZ : null);
    const g = guruhlar.get(kalit) ?? { kalit, loyiha: lNom ?? LOYIHASIZ, shartnoma: sNom, obyektlar: [] };
    g.obyektlar.push(o); guruhlar.set(kalit, g);
  }
  const tartib = (g: ObyektGuruh<O>) => `${g.loyiha === LOYIHASIZ || g.loyiha === LOYIHA_NOMALUM ? '￿' : g.loyiha}|${g.shartnoma === SHARTNOMASIZ ? '￿' : g.shartnoma ?? ''}`;
  return [...guruhlar.values()]
    .map((g) => ({ ...g, obyektlar: [...g.obyektlar].sort((a, b) => (a.nom ?? '').localeCompare(b.nom ?? '')) }))
    .sort((a, b) => tartib(a).localeCompare(tartib(b)));
}

export const guruhYorligi = (g: { loyiha: string; shartnoma: string | null }) => (g.shartnoma ? `${g.loyiha} › ${g.shartnoma}` : g.loyiha);

/* ---------- Daraxt (ro'yxat, jadval sarlavhasi va tanlagich uchun yagona model) ---------- */

export type DaraxtObyekt<O> = { obyekt: O; razdellar: readonly Razdel[] };
/** `nom` null: bog'lanish yo'q (ekran «Shartnomasiz» deydi). `yashirin`: qavat noma'lum yoki ruxsat yo'q — sarlavha chizilmaydi. */
export type DaraxtShartnoma<O> = { kalit: string; id: number | null; nom: string | null; yashirin: boolean; obyektlar: DaraxtObyekt<O>[] };
export type DaraxtLoyiha<O> = { kalit: string; id: number | null; nom: string | null; yashirin: boolean; soni: number; shartnomalar: DaraxtShartnoma<O>[] };

type Nomli = { id: number | null; nom: string | null };
const nomTartibi = (a: Nomli, b: Nomli) =>
  (a.id == null ? 1 : 0) - (b.id == null ? 1 : 0) || (a.nom ?? '').localeCompare(b.nom ?? '', undefined, { numeric: true }) || (a.id ?? 0) - (b.id ?? 0);

/** Berilgan obyektlarning HAMMASI daraxtda bo'ladi: bog'lanmaganlari oxirgi «Loyihasiz»/«Shartnomasiz» guruhda. Obyektlar tartibi saqlanadi. */
export function daraxtQur<O extends ObyektLike>(obyektlar: readonly O[], m: IerarxiyaManba | null): DaraxtLoyiha<O>[] {
  const joy = joyTopuvchi(m);
  const lYashirin = !m || m.korinadi?.loyiha === false;
  const sYashirin = !m || m.korinadi?.shartnoma === false;
  const loyihalar = new Map<string, DaraxtLoyiha<O>>();
  for (const o of obyektlar) {
    const j = joy(o);
    const lId = lYashirin ? null : j.lId;
    const s = sYashirin ? null : j.s;
    const lNom = lYashirin ? null : j.lNom; const lk = `l:${lId ?? (lNom ? '?' : '-')}`; const sk = `${lk}|s:${s?.id ?? '-'}`;
    let l = loyihalar.get(lk);
    if (!l) { l = { kalit: lk, id: lId, nom: lNom, yashirin: lYashirin, soni: 0, shartnomalar: [] }; loyihalar.set(lk, l); }
    let sh = l.shartnomalar.find((x) => x.kalit === sk);
    if (!sh) { sh = { kalit: sk, id: s?.id ?? null, nom: s ? shartnomaYorligi(s) : null, yashirin: sYashirin, obyektlar: [] }; l.shartnomalar.push(sh); }
    sh.obyektlar.push({ obyekt: o, razdellar: m?.razdellar?.get(o.id) ?? [] });
    l.soni++;
  }
  return [...loyihalar.values()].map((l) => ({ ...l, shartnomalar: [...l.shartnomalar].sort(nomTartibi) })).sort(nomTartibi);
}

/** Barcha qavatlar bo'yicha qidiruv (lotin/kirill farqsiz): yuqori qavat mos kelsa ichidagilari to'liq qoladi, razdel mos kelsa — faqat mos razdellar. */
export function daraxtFiltr<O extends ObyektLike>(daraxt: readonly DaraxtLoyiha<O>[], qidiruv: string): DaraxtLoyiha<O>[] {
  const q = qidiruvKaliti(qidiruv);
  if (!q) return [...daraxt];
  const bor = (x: string | null) => !!x && qidiruvKaliti(x).includes(q);
  const chiqish: DaraxtLoyiha<O>[] = [];
  for (const l of daraxt) {
    if (bor(l.nom)) { chiqish.push(l); continue; }
    const shartnomalar = l.shartnomalar.map((s) => (bor(s.nom) ? s : {
      ...s, obyektlar: s.obyektlar.flatMap((o) => {
        if (bor(o.obyekt.nom)) return [o];
        const razdellar = o.razdellar.filter((r) => bor(r.nom));
        return razdellar.length ? [{ ...o, razdellar }] : [];
      }),
    })).filter((s) => s.obyektlar.length > 0);
    if (shartnomalar.length) chiqish.push({ ...l, shartnomalar, soni: shartnomalar.reduce((n, s) => n + s.obyektlar.length, 0) });
  }
  return chiqish;
}

export const daraxtObyektlari = <O,>(daraxt: readonly DaraxtLoyiha<O>[]): O[] => daraxt.flatMap((l) => l.shartnomalar.flatMap((s) => s.obyektlar.map((o) => o.obyekt)));

export type ObyektYoli = { loyiha: string | null; shartnoma: string | null; loyihaYashirin: boolean; shartnomaYashirin: boolean };
/** Yo'l qismlari (nom null = bog'lanmagan); matnga aylantirish — ekranda, tarjima bilan. */
export function obyektYoli(o: ObyektLike, m: IerarxiyaManba | null): ObyektYoli {
  const { lNom, s } = joyTopuvchi(m)(o);
  return { loyiha: lNom, shartnoma: s ? shartnomaYorligi(s) : null, loyihaYashirin: !m || m.korinadi?.loyiha === false, shartnomaYashirin: !m || m.korinadi?.shartnoma === false };
}

/** Razdellar tekis ro'yxatda, chuqurligi bilan (otasi ro'yxatda bo'lmasa — ildiz). Aylanma ota zanjiri qatorni yo'qotmaydi. */
export function razdelTekis(razdellar: readonly Razdel[]): { r: Razdel; daraja: number }[] {
  const idlar = new Set(razdellar.map((r) => r.id));
  const bola = new Map<number | null, Razdel[]>();
  for (const r of razdellar) {
    const k = r.ota_id != null && idlar.has(r.ota_id) ? r.ota_id : null;
    const a = bola.get(k); if (a) a.push(r); else bola.set(k, [r]);
  }
  const chiqish: { r: Razdel; daraja: number }[] = [];
  const korilgan = new Set<number>();
  const yur = (r: Razdel, daraja: number) => {
    if (korilgan.has(r.id)) return;
    korilgan.add(r.id); chiqish.push({ r, daraja });
    for (const b of bola.get(r.id) ?? []) yur(b, daraja + 1);
  };
  for (const r of bola.get(null) ?? []) yur(r, 0);
  for (const r of razdellar) yur(r, 0);
  return chiqish;
}

/* ---------- O'qish ---------- */

export function xomdanManba(x: IyerarxiyaXom): IerarxiyaManba {
  return {
    loyihalar: x.loyihalar, shartnomalar: x.shartnomalar,
    boglar: x.obyektlar.flatMap((o) => (o.shartnoma_id != null ? [{ obyekt_id: o.id, shartnoma_id: o.shartnoma_id }] : [])),
    obyektLoyiha: new Map(x.obyektlar.map((o) => [o.id, o.loyiha_id])),
    razdellar: x.korinadi.razdel ? new Map(Object.entries(x.razdellar).map(([id, r]) => [Number(id), r])) : undefined,
    korinadi: { loyiha: x.korinadi.loyiha, shartnoma: x.korinadi.shartnoma },
  };
}

/** Eski yo'l: uchta alohida o'qish (razdel qavatisiz) — bitta o'qish bazada bo'lmaganda ishlaydi. */
async function eskiManba(kompaniyaId: number): Promise<IerarxiyaManba | null> {
  try {
    const [l, s] = await Promise.all([
      sbOqi<{ id: number; nom: string | null }>({ jadval: 't2_loyiha_royxat', filtr: `kompaniya_id=eq.${kompaniyaId}`, ustunlar: 'id,nom', limit: 2000 }),
      sbOqi<{ id: number; nom: string | null; raqam: string | null; loyiha_id: number | null }>({ jadval: 't2_shartnoma', filtr: `kompaniya_id=eq.${kompaniyaId}&holat=eq.faol`, ustunlar: 'id,nom,raqam,loyiha_id', limit: 5000 }),
    ]);
    if (!l?.ok || !s?.ok) return null;
    const sIdlar = new Set((s.qatorlar ?? []).map((x) => x.id));
    // Gateway t2_shartnoma_bog ni faqat obyekt_id=eq.N bilan o'qiydi (ANCHOR_MAJBURIY) — kompaniya ustunli ko'rinishdan
    // bitta o'qish (f2-reestr bilan bir xil yo'l), keyin shu kompaniyaning faol shartnomalariga cheklanadi.
    const b = sIdlar.size
      ? await sbOqi<{ obyekt_id: number; shartnoma_id: number }>({ jadval: 't2_shartnoma_bog_kompaniya', filtr: `kompaniya_id=eq.${kompaniyaId}&holat=eq.faol`, ustunlar: 'obyekt_id,shartnoma_id', limit: 20000 })
      : { ok: true, qatorlar: [] };
    if (!b?.ok) return null;
    const boglar = (b.qatorlar ?? []).filter((x) => sIdlar.has(x.shartnoma_id));
    return { loyihalar: l.qatorlar ?? [], shartnomalar: s.qatorlar ?? [], boglar };
  } catch { return null; }
}

// Kompaniya bo'yicha bitta o'qish (60 s kesh) — har sahifa va har ro'yxat qayta so'ramaydi.
type Kesh = Map<number, { vaqt: number; p: Promise<IerarxiyaManba | null> }>;
const toliqKesh: Kesh = new Map();
const yengilKesh: Kesh = new Map();
const yangi = (k: Kesh, kid: number) => { const x = k.get(kid); return x && Date.now() - x.vaqt < 60_000 ? x.p : null; };
const keshla = (k: Kesh, kid: number, p: Promise<IerarxiyaManba | null>) => { k.set(kid, { vaqt: Date.now(), p }); return p; };

/** Bitta o'qish bazada hali yo'q: shu brauzer oynasida 30 daqiqa qayta so'ralmaydi (har sahifada bekor xato chaqiruv bo'lmasin). */
const YOQ_KALIT = 'qurai-iyerarxiya-yoq';
let yoqVaqti = 0;
const birOqishYoqmi = () => {
  if (!yoqVaqti) { try { yoqVaqti = Number(sessionStorage.getItem(YOQ_KALIT)) || 0; } catch { /* xotira yopiq */ } }
  return Date.now() - yoqVaqti < 30 * 60_000;
};
const birOqishYoqDeb = () => { yoqVaqti = Date.now(); try { sessionStorage.setItem(YOQ_KALIT, String(yoqVaqti)); } catch { /* xotira yopiq */ } };

/** Faqat loyiha va shartnoma bog'lanishlari (razdelsiz): daraxtni ko'rsatmaydigan ekranlar — tanlov, jadval guruhi, yopiq tanlagich. To'liq daraxt keshda bo'lsa o'sha olinadi. */
export function ierarxiyaBoglariOl(kompaniyaId: number): Promise<IerarxiyaManba | null> {
  return yangi(toliqKesh, kompaniyaId) ?? yangi(yengilKesh, kompaniyaId) ?? keshla(yengilKesh, kompaniyaId, eskiManba(kompaniyaId));
}
/** To'liq daraxt (razdellar bilan) — faqat daraxtni KO'RSATADIGAN ekranda chaqiriladi. */
export function ierarxiyaOl(kompaniyaId: number): Promise<IerarxiyaManba | null> {
  const bor = yangi(toliqKesh, kompaniyaId);
  if (bor) return bor;
  return keshla(toliqKesh, kompaniyaId, (async () => {
    if (!birOqishYoqmi()) {
      try { return xomdanManba(await iyerarxiyaXomOl(kompaniyaId)); }
      catch (e) { if (['FUNKSIYA_YOQ', 'RPC_OCHIQ_EMAS'].includes((e as { code?: string } | null)?.code ?? '')) birOqishYoqDeb(); }
    }
    return yangi(yengilKesh, kompaniyaId) ?? keshla(yengilKesh, kompaniyaId, eskiManba(kompaniyaId));
  })());
}
/** Ma'lumot o'zgardi: o'qilgan daraxt eskiradi (funksiya bazada yo'qligi haqidagi belgi qoladi). */
export function ierarxiyaEskirdi() { toliqKesh.clear(); yengilKesh.clear(); }
export function ierarxiyaKeshTozala() { ierarxiyaEskirdi(); yoqVaqti = 0; try { sessionStorage.removeItem(YOQ_KALIT); } catch { /* xotira yopiq */ } }
// Obyekt yaratildi/nomlandi/loyihaga biriktirildi: `obyektlarEskirdi()` bilan bir vaqtda daraxt keshi ham eskiradi.
obyektlarKlientiQayd({ invalidateQueries: ierarxiyaEskirdi });
