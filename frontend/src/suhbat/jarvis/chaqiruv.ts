/** Suhbatdagi «@Jarvis …» xabarining sof mantig'i (React yo'q): chaqiruvni tanish, savol matni, obyektni aniqlash, savol namunalari, javobni xulosa va batafsilga ajratish. */
import { t } from '../../i18n/til';
import type { KartaHavola, Xabar } from '../holat';
import { NAZORAT_SAVOLLARI, nazoratSavollari } from '../../lib/jarvis/nazorat/savollar';
import type { KartaId } from '../../components/vizual/RahbarKartalari';

export const JARVIS_NOMI = 'jarvis';
const CHAQIRUV = /(^|[^\p{L}\p{N}_@/.])@(?:jarvis|жарвис)(?![\p{L}\p{N}_])[\s,:—-]*/iu;

/** Yozayotgan odam Jarvisni chaqirdimi (`@jarvis` to'liq yozilgan). */
export const jarvisChaqirildi = (matn: string): boolean => CHAQIRUV.test(matn);
/** Chaqiruvdan tozalangan savol; chaqiruv bo'lmasa null. Savol yozilmagan bo'lsa — holatni so'raydigan oddiy savol. */
export function jarvisSavoli(matn: string | null | undefined, hujjatBor = false): string | null {
  if (!matn || !jarvisChaqirildi(matn)) return null;
  const s = matn.replace(CHAQIRUV, '$1').replace(/\s+/g, ' ').trim();
  return (s || (hujjatBor ? t('Shu hujjatda nima yetishmaydi?') : t('Hozir nima yetishmaydi?'))).slice(0, 2000);
}

/** Bosib so'raladigan savollar: javob berilgan hujjat, obyekt va lavozim huquqiga qarab. */
export function jarvisNamunalari(o: { hujjat: boolean; obyekt: boolean; ruxsatlar: readonly string[] | null }): string[] {
  const x = [
    ...(o.hujjat ? [t('Shu hujjatda nima yetishmaydi?'), t('Buni kim imzolashi kerak?')] : []),
    ...(o.obyekt ? [t('Shu oyda nima qoldi?'), t('F-2 holati qanday?')] : []),
    ...nazoratSavollari(o.ruxsatlar).slice(0, o.hujjat || o.obyekt ? 3 : 5).map((s) => t(s)),
  ];
  return [...new Set(x)].slice(0, 5);
}

/* ---------- Obyekt: foydalanuvchidan so'ralmaydi, suhbatdan topiladi ---------- */
export type ObyektNomi = { id: number; nom: string | null };
const kalit = (s: string | null | undefined) => (s ?? '').toLocaleLowerCase().replace(/[‘’'`ʻʼ]/g, '').replace(/\s+/g, ' ').trim();
export type QamrovManba = 'bogliq' | 'hujjat' | 'nom' | 'tanlangan';
/**
 * Tartib: qo'lda tanlangan → suhbat obyektga bog'langan → oxirgi ochiq hujjat obyekti → guruh nomi bitta obyekt nomi bilan aynan bir xil.
 * `tanlangan: 0` — odam «butun kompaniya»ni o'zi tanlagan. Ro'yxatda (foydalanuvchining o'z huquqi bilan olingan) yo'q obyekt hech qachon qaytmaydi. Topilmasa null — kompaniya bo'yicha.
 */
export function qamrovTop(o: { obyektlar: readonly ObyektNomi[]; bogliq: number | null; hujjat: number | null; tanlangan: number | null; guruhNomi: string | null }): { obyekt: ObyektNomi; manba: QamrovManba } | null {
  if (o.tanlangan === 0) return null;
  const top = (id: number | null) => (id == null ? undefined : o.obyektlar.find((x) => x.id === id));
  const tartib: [number | null, QamrovManba][] = [[o.tanlangan, 'tanlangan'], [o.bogliq, 'bogliq'], [o.hujjat, 'hujjat']];
  for (const [id, manba] of tartib) { const obyekt = top(id); if (obyekt) return { obyekt, manba }; }
  const nom = kalit(o.guruhNomi);
  const bir = nom ? o.obyektlar.filter((x) => kalit(x.nom) === nom) : [];
  return bir.length === 1 ? { obyekt: bir[0], manba: 'nom' } : null;
}

/** Savol tegishli hujjat: javob berilgan xabar kartasi. */
export const javobKartasi = (asl: Xabar | null | undefined): KartaHavola | null => (asl && !asl.ochirildi && asl.karta ? { jadval: asl.karta.jadval, id: asl.karta.id } : null);
/** Suhbatdagi hujjatlar, yangisi birinchi (obyektni topish uchun). */
export const suhbatKartalari = (xs: readonly Xabar[] | undefined): KartaHavola[] => {
  const r = new Map<string, KartaHavola>();
  for (const x of [...(xs ?? [])].reverse()) { const k = javobKartasi(x); if (k) r.set(`${k.jadval}:${k.id}`, k); if (r.size >= 10) break; }
  return [...r.values()];
};
/** Hujjat kartasi -> o'sha hujjat ochiladigan sahifa: server hujjat va obyektni shu orqali o'z tekshiruvidan o'tkazadi. */
export function hujjatSahifasi(k: KartaHavola | null, obyektId: number | null): { pathname: string; search: string; aktId: number | null } {
  const o = obyektId ? `&obyekt=${obyektId}` : '';
  if (k?.jadval === 't2_akt') return { pathname: '/admin/f2-tarix', search: `?akt=${k.id}${o}`, aktId: k.id };
  if (k?.jadval === 't2_aosr') return { pathname: '/admin/aosr', search: `?id=${k.id}${o}`, aktId: null };
  if (k?.jadval === 't2_erp_taminot') return { pathname: '/admin/logistika', search: `?zayavka_id=${k.id}${o}`, aktId: null };
  return { pathname: '/admin/suhbatlar', search: obyektId ? `?obyekt=${obyektId}` : '', aktId: null };
}

/* ---------- Javob ---------- */
const RASM: Record<string, KartaId> = { pul_qotgan: 'qotgan', obyekt_zarar: 'zarar', kim_kechiktiryapti: 'kechikish', material_farq: 'material', oy_kerak: 'oy' };
const TOLIQ: Record<KartaId, string> = { qotgan: '/admin/moliya?tab=qotgan', zarar: '/admin/moliya?tab=zarar', kechikish: '/admin/moliya?tab=kechikish', oy: '/admin/moliya?tab=oy', material: '/admin/moliya?tab=material' };
/** Javob dalili (server) -> suhbatdagi rasm va hujjat kartalari. Notanish shakl — hech narsa. */
export function dalilKorinishi(dalil: unknown): { rasm: KartaId | null; toliq: string | null; kartalar: KartaHavola[]; /** Rahbar savoli: javob obyekt emas, butun kompaniya bo'yicha. */ kompaniya: boolean } {
  const d = dalil && typeof dalil === 'object' && !Array.isArray(dalil) ? (dalil as Record<string, unknown>) : {};
  const rasm = typeof d.tur === 'string' && Object.hasOwn(RASM, d.tur) ? RASM[d.tur] : null;
  const idlar = d.tur === 'f2-reestr' && Array.isArray(d.akt_ids) ? d.akt_ids.filter((x): x is number => Number.isSafeInteger(x) && (x as number) > 0) : [];
  return { rasm, toliq: rasm ? TOLIQ[rasm] : null, kartalar: idlar.slice(0, 3).map((id) => ({ jadval: 't2_akt', id })),
    kompaniya: NAZORAT_SAVOLLARI.some(([, n]) => n === d.tur) };
}
/** Uzun javob: birinchi bo'lak ko'rinadi, qolgani «Batafsil» ichida. Jadval bo'laklari kesilmaydi. */
export function javobBolagi(matn: string): { bosh: string; qolgan: string | null } {
  const x = matn.trim();
  if (x.length <= 320) return { bosh: x, qolgan: null };
  const b = x.split(/\n\s*\n/);
  const n = /^#{1,6}\s/.test(b[0]) && b.length > 2 ? 2 : 1;
  const bosh = b.slice(0, n).join('\n\n'), qolgan = b.slice(n).join('\n\n');
  return qolgan ? { bosh, qolgan } : { bosh: x, qolgan: null };
}
