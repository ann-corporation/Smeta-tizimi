/**
 * bitim.ts — Bitim reestri (3-bosqich, E9_BITIM_REESTR.md) toza mantiq: turlar, holat chizig'i qadamlari, asbob -> MAVJUD sahifa.
 * Pul hisobi YO'Q: ro'yxatda summa kelmaydi; bitta bitimdagi summa (faqat egasi yoki grant bilan) bu yerda formatlanmaydi —
 * pul «Pul» asbobida (mavjud moliya sahifasi) ko'rinadi.
 */
export type BitimTuri = 'pudrat' | 'subpudrat' | 'yetkazib_berish' | 'laboratoriya';
/** vakil — buyurtmachi tayinlagan texnadzor (t2_tomon_vakolat); alohida tomon emas, buyurtmachi tomonining a'zosi. */
export type TomonRol = 'buyurtmachi' | 'ijrochi' | 'nazoratchi' | 'vakil';
export type QadamKalit = 'kelishuv' | 'ijro' | 'topshirish' | 'tolov';
export type HolatChizigi = { joriy: QadamKalit | null; qadamlar: { kalit: QadamKalit; bajarildi: boolean }[] };
export type ObyektQisqa = { id: number; nom: string };

export type BitimQator = {
  id: number; turi: BitimTuri; turi_nom: string; nom: string; mening_rolim: TomonRol; holat: string; ota_bitim_id: number | null;
  qarshi_tomon: string | null; obyektlar: ObyektQisqa[]; holat_chizigi: HolatChizigi;
};
export type BitimTomon = { rol: TomonRol; nom: string | null; holat: 'faol' | 'kutilmoqda' | 'chiqgan'; kirish_usuli: string | null; ozimiz: boolean; vakil_qilgan?: string | null };
export type BitimTafsilot = Omit<BitimQator, 'qarshi_tomon'> & {
  egasimi: boolean; manba_jadval: string; manba_id: number; tomonlar: BitimTomon[];
  bosqichlar: Record<QadamKalit, string>; asboblar: string[];
};

export const QADAMLAR: readonly QadamKalit[] = ['kelishuv', 'ijro', 'topshirish', 'tolov'];
export const QADAM_NOMI: Record<QadamKalit, string> = { kelishuv: 'Kelishuv', ijro: 'Ijro', topshirish: 'Topshirish-qabul', tolov: 'To‘lov' };
export const TUR_NOMI: Record<BitimTuri, string> = { pudrat: 'Pudrat', subpudrat: 'Subpudrat', yetkazib_berish: 'Yetkazib berish', laboratoriya: 'Laboratoriya sinovi' };
export const ROL_NOMI: Record<TomonRol, string> = { buyurtmachi: 'Buyurtmachi', ijrochi: 'Ijrochi', nazoratchi: 'Nazoratchi', vakil: 'Buyurtmachi vakili' };

/** Asbob kaliti (t2_bitim_turi.asboblar) -> mavjud sahifa. Sahifa o'z ruxsatini o'zi tekshiradi; bu yerda yangi oqim yo'q. */
export const ASBOB: Record<string, { nom: string; yol: string }> = {
  smeta: { nom: 'Smeta', yol: '/admin/smeta-studio' },
  fakt: { nom: 'Fakt', yol: '/admin/fakt' },
  aosr: { nom: 'AOSR', yol: '/admin/aosr' },
  f2: { nom: 'F-2', yol: '/admin/f2' },
  nakopitelniy: { nom: 'Nakopitelniy', yol: '/admin/nakopitelniy' },
  pul: { nom: 'Pul', yol: '/admin/moliya' },
  zakazchik: { nom: 'Buyurtmachi kabineti', yol: '/admin/zakazchik' },
  subpudrat: { nom: 'Subpudrat', yol: '/admin/subpudrat' },
  subpudratchi: { nom: 'Subpudratchi kabineti', yol: '/admin/subpudratchi' },
  zayavka: { nom: 'Zayavka', yol: '/admin/zayavka' },
  yetkazuvchi: { nom: 'Yetkazuvchi kabineti', yol: '/admin/yetkazuvchi' },
  laboratoriya: { nom: 'Laboratoriya', yol: '/admin/laboratoriya' },
  nazorat: { nom: 'Nazorat', yol: '/admin/nazorat' },
  loyihachi: { nom: 'Loyihachi kabineti', yol: '/admin/loyihachi' },
};

/** Faqat ma'lum asboblar (noma'lum kalit jim tashlanadi — havola uydirilmaydi). */
export function asbobHavolalari(kalitlar: readonly string[]): { kalit: string; nom: string; yol: string }[] {
  return kalitlar.filter((k) => k in ASBOB).map((k) => ({ kalit: k, ...ASBOB[k] }));
}

/** Holat chizig'i: 4 qadam har doim shu tartibda; bajarilgan / joriy / kutilmoqda. */
export function qadamHolati(h: HolatChizigi | null | undefined): { kalit: QadamKalit; holat: 'bajarildi' | 'joriy' | 'kutilmoqda' }[] {
  const b = new Map((h?.qadamlar ?? []).map((q) => [q.kalit, q.bajarildi]));
  return QADAMLAR.map((k) => ({ kalit: k, holat: b.get(k) ? 'bajarildi' : h?.joriy === k ? 'joriy' : 'kutilmoqda' }));
}
