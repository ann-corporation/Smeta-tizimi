/** Mavjud natijalardan rasm modellari (docs/VIZUAL.md). Raqam o'zgarmaydi: faqat tanlanadi va joylashtiriladi; sharshara o'rni hisob-yadro bilan. */
import { t } from '../../i18n/til';
import { yigindi2 } from '../hisob-yadro';
import type { UchObyekt } from '../bux-kuchli/uch-foyda';
import type { KechikishNatija, KimQator } from '../nazorat-2/kechikish';
import type { ArzonHolat, FarqBolim, MaterialNatija } from '../nazorat-2/material';
import type { OyBolak, OyNatija } from '../nazorat-2/oy';
import type { FarqQator, OyMaterial } from '../nazorat-2/turlar';
import type { JoyId, QotganNatija } from '../pul-va-zarar/qotgan';
import type { ObyektNatija, ZararNatija } from '../pul-va-zarar/zarar';
import type { JuftModel, KechikishModel, OylarModel, QoplamaModel, SharsharaModel, SharsharaQadam, Son, UlushModel, UstunModel, VRang } from './turlar';

/* ── Pul qayerda qotgan ── */
export const JOY_RANG: Record<JoyId, VRang> = { f2siz: 'a', f3siz: 'b', tolanmagan: 'c', material: 'd', avans: 'neytral' };
export const joyQisqa = (id: JoyId): string => ({ f2siz: t('F-2 qilinmagan'), f3siz: t('F-3 berilmagan'), tolanmagan: t('F-3 bo‘yicha to‘lanmagan'), material: t('Ombordagi material'), avans: t('Aktsiz avans') })[id];
/** Buyurtmachidagi pul — uch bosqich bitta tasmada. Ombor va avans boshqa narxda, bu tasmaga qo'shilmaydi. */
export function qotganModeli(n: Pick<QotganNatija, 'joylar'>): UlushModel {
  const xs = n.joylar.filter((j) => j.id === 'f2siz' || j.id === 'f3siz' || j.id === 'tolanmagan');
  return {
    tur: 'ulush', nom: t('Buyurtmachidan olinmagan'), nomalumBor: xs.some((j) => j.toliqEmas),
    qismlar: xs.map((j) => ({ id: j.id, nom: joyQisqa(j.id), qiymat: j.summa, rang: JOY_RANG[j.id] })),
  };
}

/* ── Qaysi obyekt zararda ── */
const natijaRangi = (v: Son): VRang => (v == null || v === 0 ? 'neytral' : v < 0 ? 'yomon' : 'yaxshi');
export const zararModeli = (n: Pick<ZararNatija, 'obyektlar'>): UstunModel =>
  ({ tur: 'ustunlar', nom: t('Obyektlar natijasi'), qatorlar: n.obyektlar.map((o) => ({ id: String(o.id), nom: o.nom, qiymat: o.foyda, rang: natijaRangi(o.foyda) })) });

type Hissa = { id: string; nom: string; summa: number; izoh?: string | null; yol?: string | null };
/** Qadamlarni ketma-ket joylaydi: har qadam oldingisi tugagan joydan boshlanadi. */
function joyla(bosh: number, xs: readonly Hissa[]): SharsharaQadam[] {
  let turgan = bosh;
  return xs.map((x) => {
    const dan = turgan; turgan = yigindi2([turgan, x.summa]);
    return { id: x.id, nom: x.nom, turi: 'qadam' as const, qiymat: x.summa, dan, gacha: turgan, izoh: x.izoh, yol: x.yol };
  });
}
const jamiQadam = (id: string, nom: string, v: Son, izoh?: string | null): SharsharaQadam => ({ id, nom, turi: 'jami', qiymat: v, dan: v == null ? null : 0, gacha: v, izoh });

/** Ustama -> har tur oshgani yoki tejalgani -> F-2 qilinmagan ish -> natija. Ko'prik yo'q yoki yopilmasa — null: rasm uydirilmaydi. */
export function obyektSharsharasi(o: ObyektNatija): SharsharaModel | null {
  if (o.foyda == null || o.kopriq == null) return null;
  const qadamlar = joyla(0, o.kopriq);
  if (qadamlar[qadamlar.length - 1]?.gacha !== o.foyda) return null;
  return { tur: 'sharshara', nom: t('Foyda qayerga ketdi'), qadamlar: [...qadamlar.filter((q) => q.qiymat !== 0), jamiQadam('natija', t('Natija'), o.foyda)] };
}
export const obyektOylari = (o: Pick<ObyektNatija, 'trend'>): OylarModel => ({ tur: 'oylar', nom: t('Oylar bo‘yicha: F-2 minus xarajat'), oylar: o.trend.oylar.map((m) => ({ oy: m.oy, qiymat: m.foyda })) });

/* ── Uch foyda ── */
/** Uch raqam va oralaridagi farq. Biri noma'lum bo'lsa oraliq qadamlar bo'lmaydi, jami esa shtrix bo'lib turadi. */
export function uchFoydaModeli(o: UchObyekt): SharsharaModel {
  const oraliq = (bosh: Son, xs: readonly Hissa[] | null) => (bosh == null || !xs ? [] : joyla(bosh, xs).map((x) => ({ ...x, id: `farq-${x.id}` })));
  const jami = (n: number, r: UchObyekt['rahbar']) => jamiQadam(`raqam-${n}`, `${n}. ${r.nom}`, r.foyda, r.sabab ? t('Noma’lum: {sabab}.', { sabab: r.sabab }) : r.izoh);
  return { tur: 'sharshara', nom: t('Uch foyda raqami va farqi'), qadamlar: [
    jami(1, o.rahbar), ...oraliq(o.rahbar.foyda, o.qatorlar12), jami(2, o.sahifa), ...oraliq(o.sahifa.foyda, o.qatorlar23), jami(3, o.daftar),
  ] };
}

/** «Foyda / zarar»: bajarilgan ish -> xarajat -> natija (uchala qiymat sahifadagi hisobdan tayyor keladi). */
export function foydaModeli(x: { daromadNomi: string; daromad: Son; xarajat: Son; foyda: Son }): SharsharaModel {
  const xarajat: SharsharaQadam = x.daromad == null || x.xarajat == null || x.foyda == null ? jamiQadam('xarajat', t('Xarajat'), x.xarajat)
    : { id: 'xarajat', nom: t('Xarajat'), turi: 'qadam', qiymat: x.xarajat === 0 ? 0 : -x.xarajat, dan: x.daromad, gacha: x.foyda };
  return { tur: 'sharshara', nom: t('Ishdan natijagacha'), qadamlar: [jamiQadam('daromad', x.daromadNomi, x.daromad), xarajat, jamiQadam('natija', t('Natija'), x.foyda)] };
}

/* ── Kim kechiktiryapti ── */
export function kechikishModeli(n: Pick<KechikishNatija, 'kimlar'>, chegara = n.kimlar.length): KechikishModel {
  const qator = (k: KimQator) => ({ id: k.kalit, nom: k.nom, engKun: k.engKun, kunlar: k.ishlar.flatMap((i) => (i.kech == null ? [] : [i.kech])), sanasiz: k.sanasiz });
  return { tur: 'kechikish', nom: t('Kimda necha kundan beri turibdi'), shkala: Math.max(1, ...n.kimlar.map((k) => k.engKun)), qatorlar: n.kimlar.slice(0, chegara).map(qator) };
}

/* ── Material ── */
export const farqQisqa = (id: FarqBolim['id']): string => ({ ortiq_olingan: t('Smetadan ortiq olingan'), ortiq_sarf: t('Normadan ortiq ketgan'), kam_sarf: t('Hisobdan chiqarilmagan'), faktsiz: t('Ishi yozilmagan') })[id];
export const arzonSummasi = (a: ArzonHolat): Son => (a.tur === 'tayyor' ? a.d.zarar : null);
/** Besh savol bitta shkalada. Ular qo'shilmaydi (bitta material ikkitasida turishi mumkin), shuning uchun bitta tasma emas. */
export function materialModeli(n: Pick<MaterialNatija, 'bolimlar'>, arzon: ArzonHolat): UstunModel {
  return { tur: 'ustunlar', nom: t('Materialdagi farq, so‘mda'), qatorlar: [
    { id: 'arzon', nom: t('F-2 da arzon yopilgan'), qiymat: arzonSummasi(arzon), rang: 'yomon' },
    ...n.bolimlar.map((b) => ({ id: b.id, nom: farqQisqa(b.id), qiymat: b.r.soni === 0 ? 0 : b.r.summa, rang: (b.id === 'ortiq_olingan' || b.id === 'ortiq_sarf' ? 'yomon' : 'b') as VRang })),
  ] };
}
export const miqdorJufti = (b: Pick<FarqBolim, 'asosNomi' | 'haqiqiyNomi'>, q: FarqQator): JuftModel =>
  ({ tur: 'juft', asosNomi: b.asosNomi, haqiqiyNomi: b.haqiqiyNomi, asos: q.asos, haqiqiy: q.haqiqiy, birlik: q.birligi });

/* ── Bu oy nima kerak ── */
export const BOLAK_RANG: Record<OyBolak['id'], VRang> = { material: 'd', ish_haqi: 'a', mashina: 'b', qarz: 'c' };
export const oyModeli = (n: OyNatija): QoplamaModel => ({
  tur: 'qoplama', kerakJami: n.kerak, nomalumBor: !n.toliq, borNomi: t('Buyurtmachi qarzi'), bor: n.kutilgan, yetmaydi: n.yetmaydi,
  kerak: n.bolaklar.map((b) => ({ id: b.id, nom: b.nom, qiymat: b.summa, rang: BOLAK_RANG[b.id] })),
});
export const materialQoplamasi = (m: OyMaterial): UlushModel => ({ tur: 'ulush', nom: m.nomi ?? t('Material'), nomalumBor: false, qismlar: [
  { id: 'qoldiq', nom: t('omborda'), qiymat: m.qoldiq, rang: 'neytral' }, { id: 'yolda', nom: t('yo‘lda'), qiymat: m.yolda, rang: 'a' }, { id: 'olish', nom: t('olish kerak'), qiymat: m.olish, rang: 'b' },
] });
