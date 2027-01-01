/**
 * Maydon navbati: tabel, to'xtalish va material so'rovi AVVAL telefonga yoziladi, keyin yuboriladi (usta navbati bilan bir mexanizm, alohida ombor -
 * usta ekrani bu turlarni bilmaydi). Umumiy telefon: har yozuvda egasi (aktorId) bor, boshqa odam nomidan ketmaydi.
 * Tabel qayta yozadi, shuning uchun kechikib ketayotgan tabel avval serverdagi holat bilan solishtiriladi: kimdir o'zgartirgan bo'lsa ustidan YOZILMAYDI,
 * sababi bilan rad ro'yxatiga o'tadi. Kunlik hisobot (tizim yozuvlari surati) va usta hajmini tasdiqlash bu yerga KIRMAYDI: ular yangi holatga bog'liq.
 */
import { davomatOl, davomatYoz, kodMatni, prostoyYoz, talabnomaYoz, type MaydonNatija } from '../../api/t2-maydon';
import { faktTogriYoz, navbatYozuviniYubor, vaqtinchalikXato } from '../../api/t2-usta';
import { navbatOmbori, navbatniYubor, type NavbatOmbor, type NavbatYozuv, type SyncHisobot, type YuborNatija } from '../usta/navbat';
import type { MDavomat } from './maydon';

export const MAYDON_DB = 'qurai-maydon-navbat';
const HODISA = 'qurai:maydon-navbat';
type Tabel = Omit<Parameters<typeof davomatYoz>[0], 'operationId'>;
type Prostoy = Omit<Parameters<typeof prostoyYoz>[0], 'operationId'>;
type Talab = Omit<Parameters<typeof talabnomaYoz>[0], 'operationId'>;
export type MaydonIsh =
  /** `asos` - shakl ochilgandagi server holati (kadr -> ruxsat etilgan qiymatlar): kechikkan yozuv boshqaning yozuvini bosib ketmasin. */
  | { maydon: 'tabel'; yozuv: Tabel; asos: Record<string, string[]>; nom?: string }
  | { maydon: 'prostoy'; yozuv: Prostoy; nom?: string }
  | { maydon: 'talab'; yozuv: Talab; nom?: string };
type Yuk = MaydonIsh & { aktorId: number | null };

/* Bitta nusxa: IndexedDB yopiq bo'lsa (maxfiy rejim) RAM zaxirasi hamma ekranga umumiy bo'lsin. */
let maydonOmbori: NavbatOmbor | null = null; let faktOmbori: NavbatOmbor | null = null;
const ombor = (): NavbatOmbor => (maydonOmbori ??= navbatOmbori(MAYDON_DB));
/** Fakt navbati (usta ekrani bilan umumiy ombor). */
export const prorabOmbori = (): NavbatOmbor => (faktOmbori ??= navbatOmbori());
const yuk = (y: NavbatYozuv): Yuk => y.payload as unknown as Yuk;
export const ozimniki = (y: NavbatYozuv, aktorId: number | null): boolean => (y.payload.aktorId ?? null) === aktorId;
const vaqtincha = (code?: string): boolean => code === 'TARMOQ' || vaqtinchalikXato(code);

/** Ekranlar navbat o'zgarganini shu hodisadan biladi (yozuvchi shakl va holat qatori har xil joyda). */
export const navbatOzgardi = (): void => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(HODISA)); };
export const navbatKuzat = (f: () => void): (() => void) => { window.addEventListener(HODISA, f); return () => window.removeEventListener(HODISA, f); };

/** Kunni o'qib bo'lmasa keyin yana uriniladi; faqat ruxsat va doira xatosi yakuniy. */
const RAD_KODLARI: ReadonlySet<string> = new Set(['PERMISSION_DENIED', 'DOIRA_YOQ', 'OBYEKT_DOIRA', 'OBYEKT_BEGONA', 'SANA_NOTOGRI']);
const YOQ = 'yoq';
const holat = (d: { soat: number; sabab: string | null } | undefined): string => (d ? `${Number(d.soat)}|${d.sabab ?? ''}` : YOQ);
const istak = (q: Tabel['qatorlar'][number]): string => ('ochir' in q ? YOQ : holat(q));
/** Tabel yozuvining asosi: shu kun uchun hozir ma'lum bo'lgan server qiymatlari. */
export function tabelAsosi(qatorlar: Tabel['qatorlar'], davomat: readonly MDavomat[], sana: string): Record<string, string[]> {
  const bor = new Map(davomat.filter((d) => d.sana === sana).map((d) => [d.kadr_id, d] as const));
  return Object.fromEntries(qatorlar.map((q) => [String(q.kadr_id), [holat(bor.get(q.kadr_id))]]));
}

async function jonat(y: NavbatYozuv): Promise<MaydonNatija<{ [k: string]: unknown }>> {
  const p = yuk(y);
  if (p.maydon === 'tabel') return davomatYoz({ ...p.yozuv, operationId: y.id });
  if (p.maydon === 'prostoy') return prostoyYoz({ ...p.yozuv, operationId: y.id });
  return talabnomaYoz({ ...p.yozuv, operationId: y.id });
}
/** Navbatdagi yozuvni yuborish. Tabel: avval o'sha kun qayta o'qiladi. */
export async function maydonYubor(y: NavbatYozuv): Promise<YuborNatija> {
  const p = yuk(y);
  if (p.maydon === 'tabel') {
    const h = await davomatOl(p.yozuv.kompaniyaId, p.yozuv.obyektId, p.yozuv.sana, p.yozuv.sana);
    if (!h.ok) return { ok: false, qayta: !RAD_KODLARI.has(h.code), xato: kodMatni(h.code) };
    const bor = new Map(h.qatorlar.filter((d) => d.sana === p.yozuv.sana).map((d) => [d.kadr_id, d] as const));
    const zid = p.yozuv.qatorlar.some((q) => { const x = holat(bor.get(q.kadr_id)); return x !== istak(q) && !(p.asos[String(q.kadr_id)] ?? [YOQ]).includes(x); });
    if (zid) return { ok: false, qayta: false, xato: 'Bu kun tabelini orada boshqa odam o‘zgartirgan. Tabelni ochib tekshiring va qayta yozing.' };
  }
  const r = await jonat(y);
  return r.ok ? { ok: true } : { ok: false, qayta: vaqtincha(r.code), xato: kodMatni(r.code) };
}

export type YozishNatijasi = { t: 'yozildi'; natija: { [k: string]: unknown } } | { t: 'navbatda' } | { t: 'rad'; code: string };
/** Avval telefonga, keyin serverga. Aloqa bo'lmasa navbatda qoladi; server rad etsa navbatdan olinadi va sababi qaytadi (shaklda ko'rinadi). */
export async function maydonYoz(id: string, aktorId: number | null, ish: MaydonIsh): Promise<YozishNatijasi> {
  const o = ombor(); const hammasi = await o.hammasi(); const eskilar: string[] = [];
  let y = hammasi.find((e) => e.id === id && !e.xato);
  if (!y) {
    let p: MaydonIsh = ish;
    /* Shu kunning hali ketmagan tabeli bo'lsa - bittaga birlashadi: eski qoralama yangisining ustidan yozilmasin. */
    for (const e of hammasi) {
      const x = yuk(e);
      if (p.maydon !== 'tabel' || x.maydon !== 'tabel' || !ozimniki(e, aktorId) || x.yozuv.kompaniyaId !== p.yozuv.kompaniyaId || x.yozuv.obyektId !== p.yozuv.obyektId || x.yozuv.sana !== p.yozuv.sana) continue;
      const yangi = new Set(p.yozuv.qatorlar.map((k) => k.kadr_id));
      const qolgan = e.xato ? [] : x.yozuv.qatorlar.filter((k) => !yangi.has(k.kadr_id));
      const asos = { ...p.asos };
      for (const k of x.yozuv.qatorlar) { const n = String(k.kadr_id); asos[n] = [...new Set([...(asos[n] ?? []), ...(e.xato ? [] : x.asos[n] ?? []), istak(k)])]; }
      p = { ...p, asos, yozuv: { ...p.yozuv, qatorlar: [...qolgan, ...p.yozuv.qatorlar] } };
      if (e.id !== id) eskilar.push(e.id);
    }
    y = { id, tur: 'maydon', kompaniyaId: ish.yozuv.kompaniyaId, obyektId: ish.yozuv.obyektId, payload: { ...p, aktorId }, yaratildi: Date.now(), urinish: 0, xato: null };
    await o.qosh(y);
    for (const e of eskilar) await o.ochir(e);
  }
  const r = await jonat(y);
  if (!r.ok && vaqtincha(r.code)) { navbatOzgardi(); return { t: 'navbatda' }; }
  await o.ochir(id); navbatOzgardi();
  return r.ok ? { t: 'yozildi', natija: r as { [k: string]: unknown } } : { t: 'rad', code: r.code ?? 'XATO' };
}

export const maydonNavbati = async (aktorId: number | null, kompaniyaId: number): Promise<NavbatYozuv[]> => (await ombor().hammasi()).filter((y) => ozimniki(y, aktorId) && y.kompaniyaId === kompaniyaId);
export function maydonHammasiniYubor(aktorId: number | null): Promise<SyncHisobot> {
  const o = ombor();
  return navbatniYubor({ ...o, hammasi: async () => (await o.hammasi()).filter((y) => ozimniki(y, aktorId)) }, maydonYubor, undefined, `maydon:${aktorId}`);
}
export const maydonOchir = (id: string) => ombor().ochir(id);
export const maydonQayta = (y: NavbatYozuv) => ombor().yangila({ ...y, xato: null, urinish: 0, birinchiXato: undefined });

/**
 * Fakt navbati ustaning ekrani bilan BITTA ombor. Prorab ekrani faqat O'Z yozuvini yuboradi: aks holda umumiy telefondagi usta kiritmasi
 * tasdiqsiz faktga o'tib ketardi. Egasi yozilmagan eski prorab yozuvi bo'sh izohidan taniladi (usta ekrani bo'sh izohni null yozadi).
 */
export const prorabFakti = (y: NavbatYozuv, uid: number | null): boolean => y.tur === 'fakt' && ('aktorId' in y.payload ? (y.payload.aktorId ?? null) === uid : y.payload.izoh === '');
export function prorabFaktiniYubor(uid: number | null, faktYoza: boolean): Promise<SyncHisobot> {
  const o = prorabOmbori();
  return navbatniYubor({ ...o, hammasi: async () => (await o.hammasi()).filter((y) => prorabFakti(y, uid)) }, faktYoza ? faktTogriYoz : navbatYozuviniYubor, undefined, `prorab:${uid}`);
}
