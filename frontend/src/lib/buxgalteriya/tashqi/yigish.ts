/**
 * Tashqi eksport: ma'lumot yig'ish va sverka. Hamma server javobi API chegarasida tekshiriladi (qoida 16): kutilgan ro'yxat massiv
 * bo'lmasa — oddiy xato; `{ ok: true }` xolos kelsa sahifa yiqilmaydi. Server qatorlar sonini cheklaydi (jurnal/to'lov: 2000, sahifalash yo'q):
 * davr avtomatik yarmlanadi, to'liq bo'lguncha — kesilgan eksport hech qachon berilmaydi.
 */
import { buxJurnalOl, buxNdsOl, buxOsvOl, buxTolovOl, type BuxJurnal, type BuxNds, type BuxOsv, type BuxProvodka, type BuxTolov, type BuxTolovRoyxat } from '../../../api/t2-bux-hisob';
import { kompaniyaProfilOl, type KompaniyaProfil } from '../../../api/kompaniya-profil-yuklovchi';
import { sbKontragentlarOl, type Kontragent } from '../../../api/t2-kontragent';
import { t } from '../../../i18n/til';
import { model1c, type Model1c } from './bux-1c';
import { ppTayyorla, type PPNatija } from './bank-1c';
import { soliqModel, type SoliqModel } from './soliq';
import { tiyinOl, tiyinYigindi } from './tiyin';

export const SERVER_LIMIT = 2000;
type Oqish<T> = Promise<{ ok: true; natija: T } | { ok: false; error: string }>;

const kunQosh = (s: string, n: number) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const kunFarq = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** Davrni to'liq o'qiydi: javob kesilgan bo'lsa (jami > qatorlar, yoki jami yo'q va qatorlar = limit) — yarmlab qayta o'qiydi. */
export async function toliqOqish<R>(dan: string, gacha: string, ol: (d: string, g: string) => Oqish<{ qatorlar: R[]; jami?: number }>): Promise<{ ok: true; qatorlar: R[] } | { ok: false; error: string }> {
  let chaqiruv = 0;
  const yur = async (d: string, g: string): Promise<{ ok: true; qatorlar: R[] } | { ok: false; error: string }> => {
    if (++chaqiruv > 400) return { ok: false, error: t('Davr juda katta: kichikroq davr tanlang.') };
    const r = await ol(d, g);
    if (!r.ok) return r;
    const n = r.natija as { qatorlar?: unknown; jami?: unknown } | null;
    if (!n || !Array.isArray(n.qatorlar)) return { ok: false, error: t('Server javobi noto‘g‘ri: ro‘yxat kelmadi.') };
    const qat = n.qatorlar as R[];
    const toliq = typeof n.jami === 'number' ? qat.length >= n.jami : qat.length < SERVER_LIMIT;
    if (toliq) return { ok: true, qatorlar: qat };
    const kun = kunFarq(d, g);
    if (kun <= 0) return { ok: false, error: t('Bir kunda {n} tadan ko‘p yozuv: eksport kesilib qolardi.', { n: SERVER_LIMIT }) };
    const o = kunQosh(d, Math.floor(kun / 2));
    const a = await yur(d, o); if (!a.ok) return a;
    const b = await yur(kunQosh(o, 1), g); if (!b.ok) return b;
    return { ok: true, qatorlar: [...a.qatorlar, ...b.qatorlar] };
  };
  return yur(dan, gacha);
}

export type Deps = {
  jurnalOl: (k: number, f: { dan: string; gacha: string; limit: number }) => Oqish<BuxJurnal>;
  tolovOl: (k: number, f: { dan: string; gacha: string; limit: number }) => Oqish<BuxTolovRoyxat>;
  ndsOl: (k: number, f: { dan: string; gacha: string }) => Oqish<BuxNds>;
  osvOl: (k: number, f: { dan: string; gacha: string }) => Oqish<BuxOsv>;
  profilOl: (k: number) => Promise<KompaniyaProfil>;
  kontragentOl: (k: number) => Promise<{ ok: boolean; qatorlar?: Kontragent[] }>;
};
export const SUKUT_DEPS: Deps = { jurnalOl: buxJurnalOl, tolovOl: buxTolovOl, ndsOl: buxNdsOl, osvOl: buxOsvOl, profilOl: kompaniyaProfilOl, kontragentOl: sbKontragentlarOl };

export type EksportMalumot = {
  dan: string; gacha: string; kompaniya: KompaniyaProfil | null; profilXato: string | null;
  jurnal: BuxProvodka[]; tolovlar: BuxTolov[]; nds: BuxNds; osv: BuxOsv; kontragentlar: Kontragent[];
};

/** Hamma kerakli ma'lumotni bir marta yig'adi. Birorta o'qish xato bersa — xato (qisman eksport yo'q). */
export async function malumotYigish(kid: number, dan: string, gacha: string, d: Deps = SUKUT_DEPS): Promise<{ ok: true; m: EksportMalumot } | { ok: false; error: string }> {
  const [j, tl] = await Promise.all([
    toliqOqish<BuxProvodka>(dan, gacha, (a, b) => d.jurnalOl(kid, { dan: a, gacha: b, limit: SERVER_LIMIT })),
    toliqOqish<BuxTolov>(dan, gacha, async (a, b) => {
      const r = await d.tolovOl(kid, { dan: a, gacha: b, limit: SERVER_LIMIT });
      return r.ok ? { ok: true, natija: { qatorlar: (r.natija as { tolovlar?: BuxTolov[] } | undefined)?.tolovlar as BuxTolov[] } } : r;
    }),
  ]);
  if (!j.ok) return j;
  if (!tl.ok) return tl;
  const [nds, osv] = await Promise.all([d.ndsOl(kid, { dan, gacha }), d.osvOl(kid, { dan, gacha })]);
  if (!nds.ok) return nds;
  if (!osv.ok) return osv;
  if (!Array.isArray(nds.natija?.sotuv) || !Array.isArray(nds.natija?.xarid)) return { ok: false, error: t('Server javobi noto‘g‘ri: QQS reestri kelmadi.') };
  if (!Array.isArray(osv.natija?.qatorlar)) return { ok: false, error: t('Server javobi noto‘g‘ri: oborot-saldo kelmadi.') };
  let kompaniya: KompaniyaProfil | null = null; let profilXato: string | null = null;
  try { kompaniya = await d.profilOl(kid); } catch (e) { profilXato = e instanceof Error ? e.message : t('Kompaniya profili o‘qilmadi'); }
  let kontragentlar: Kontragent[] = [];
  try {
    const k = await d.kontragentOl(kid);
    if (k.ok && Array.isArray(k.qatorlar)) kontragentlar = k.qatorlar;
    else return { ok: false, error: t('Kontragentlar ro‘yxati o‘qilmadi.') };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : t('Kontragentlar ro‘yxati o‘qilmadi.') }; }
  return { ok: true, m: { dan, gacha, kompaniya, profilXato, jurnal: j.qatorlar, tolovlar: tl.qatorlar, nds: nds.natija, osv: osv.natija, kontragentlar } };
}

export type SverkaQator = { nom: string; eksport: bigint; daftar: bigint; farq: bigint };
export type Xulosa = {
  bank: { natija: PPNatija; sverka: SverkaQator; yozilmagan: number };
  buxgalteriya: { model: Model1c; sverka: SverkaQator };
  soliq: { model: SoliqModel; sverka: SverkaQator };
  bosh: boolean;
};

/** Ko'rik: sonlar, jamilar va sverka (eksport jami = daftar jami, farq ko'rsatiladi). Faqat o'qiydi. */
export function xulosaQur(m: EksportMalumot, yaratildi: string): Xulosa {
  const bank = ppTayyorla({ tolovlar: m.tolovlar, kompaniya: m.kompaniya, kontragentlar: m.kontragentlar });
  const model = model1c({ kompaniya: m.kompaniya ? { nom: m.kompaniya.toliq_nom || m.kompaniya.nom, inn: m.kompaniya.inn } : null, dan: m.dan, gacha: m.gacha, yaratildi, provodkalar: m.jurnal, kontragentlar: m.kontragentlar });
  const soliq = soliqModel({ nds: m.nds, jurnal: m.jurnal, dan: m.dan, gacha: m.gacha });
  // Daftar jami: oborot-saldodagi Debet oborotlari yig'indisi (har provodka bir marta Debet bo'ladi) — jurnaldan mustaqil so'rov.
  const osvDt = tiyinYigindi(m.osv.qatorlar.map((q) => tiyinOl(q.dt) ?? 0n));
  const soliqFarq = soliq.sverka.reduce((a, q) => a + (q.farq < 0n ? -q.farq : q.farq), 0n);
  return {
    bank: { natija: bank, sverka: { nom: t('To‘lovlar reestri jami'), eksport: bank.tayyorTiyin, daftar: bank.jamiTiyin, farq: bank.jamiTiyin - bank.tayyorTiyin }, yozilmagan: m.tolovlar.filter((x) => x.yonalish === 'chiqim' && !x.provodkada).length },
    buxgalteriya: { model, sverka: { nom: t('Oborot-saldo Debet jami'), eksport: model.jamiTiyin, daftar: osvDt, farq: model.jamiTiyin - osvDt } },
    soliq: { model: soliq, sverka: { nom: t('Reestr va jurnal farqi (mutlaq yig‘indi)'), eksport: soliq.sverka.reduce((a, q) => a + q.reestr, 0n), daftar: soliq.sverka.reduce((a, q) => a + q.jurnal, 0n), farq: soliqFarq } },
    bosh: m.jurnal.length === 0 && m.tolovlar.length === 0 && m.nds.sotuv.length === 0 && m.nds.xarid.length === 0,
  };
}
