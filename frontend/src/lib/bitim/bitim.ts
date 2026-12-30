/**
 * bitim.ts — Bitim reestri (3-bosqich, E9_BITIM_REESTR.md) toza mantiq: turlar, holat chizig'i qadamlari, asbob -> MAVJUD sahifa.
 * Pul hisobi YO'Q: ro'yxatda summa kelmaydi; bitta bitimdagi summa (faqat egasi yoki grant bilan) bu yerda formatlanmaydi —
 * pul «Pul» asbobida (mavjud moliya sahifasi) ko'rinadi.
 */
export type BitimTuri = 'pudrat' | 'subpudrat' | 'yetkazib_berish' | 'laboratoriya' | 'uk_topshirish';
/** vakil — buyurtmachi tayinlagan texnadzor (t2_tomon_vakolat); alohida tomon emas, buyurtmachi tomonining a'zosi. */
export type TomonRol = 'buyurtmachi' | 'ijrochi' | 'nazoratchi' | 'vakil';
export type QadamKalit = 'kelishuv' | 'ijro' | 'topshirish' | 'tolov';
export type HolatChizigi = { joriy: QadamKalit | null; qadamlar: { kalit: QadamKalit; bajarildi: boolean }[] };
export type ObyektQisqa = { id: number; nom: string };

export type BitimQator = {
  id: number; turi: BitimTuri; turi_nom: string; nom: string; mening_rolim: TomonRol; holat: string; ota_bitim_id: number | null;
  qarshi_tomon: string | null; obyektlar: ObyektQisqa[]; holat_chizigi: HolatChizigi;
  /** Imzo izi (20270212004910): imzo_usul 'havola' = havola orqali, tasdiqlanmagan. Server maydonni yuborsa ko'rsatiladi. */
  imzo_vaqti?: string | null; imzo_usul?: 'hisob' | 'havola' | 'migratsiya' | null;
};
export type BitimTomon = { rol: TomonRol; nom: string | null; holat: 'faol' | 'kutilmoqda' | 'chiqgan'; kirish_usuli: string | null; ozimiz: boolean; vakil_qilgan?: string | null };
export type BitimTafsilot = Omit<BitimQator, 'qarshi_tomon'> & {
  egasimi: boolean; manba_jadval: string; manba_id: number; tomonlar: BitimTomon[];
  bosqichlar: Record<QadamKalit, string>; asboblar: string[];
  /** Shartnoma summasi (QQS siz): server faqat egasi yoki ruxsat berilgan tomonga yuboradi; bu yerda hisoblanmaydi. */
  summa_qqs_siz?: number | null;
  /** Summa bor, lekin shu xodimning huquqida emas (20270303210700): null + belgi, 0 emas. */
  summa_yashirin?: boolean;
};

/* ───── F7: bitim suhbati kartalari + ikkinchi tomon eshigi (E10_BITIM_ESHIK.md). Matn-only: summa yo'q. ───── */
export type KartaTuri = 'xabar' | 'hujjat' | 'imzo' | 'yuklama' | 'javob';
export type KutilganRol = 'buyurtmachi' | 'ijrochi' | 'nazoratchi';
export type Karta = {
  id: number; qadam: QadamKalit; turi: KartaTuri; sarlavha: string; matn: string | null; malumot: Record<string, unknown> | null;
  muallif_rol: TomonRol; muallif_nom: string; kutilgan_rol: KutilganRol | null; ota_karta_id: number | null;
  holat: 'ochiq' | 'bajarildi' | 'bekor'; bajardi_rol: string | null; bajardi_nom: string | null; bajarildi: string | null; bajardi_usul: 'hisob' | 'havola' | null; yaratildi: string;
};
export type Taklif = { id: number; tomon_rol: TomonRol; usul: string; holat: 'faol' | 'almashtirildi' | 'bekor' | 'ishlatildi'; muddat: string; faol: boolean };
export type Mehmon = { id: number; ism: string; tomon_rol: TomonRol; holat: 'faol' | 'chiqgan'; yaratildi: string; telegram: boolean };
export type Suhbat = { mening_rolim: TomonRol; kartalar: Karta[]; takliflar: Taklif[]; mehmonlar: Mehmon[] };
export type EshikKorinish = {
  mehmon: { id: number; ism: string; rol: TomonRol; kompaniya_bor: boolean; tomon_holat: string };
  bitim: Omit<BitimTafsilot, 'egasimi' | 'manba_jadval' | 'manba_id' | 'asboblar' | 'ota_bitim_id'>;
  kartalar: Karta[];
};
export const KARTA_NOMI: Record<KartaTuri, string> = { xabar: 'Xabar', hujjat: 'Hujjat', imzo: 'Imzo so‘rovi', yuklama: 'Ma‘lumot', javob: 'Javob' };

/** Karta shu rol uchunmi (vakil buyurtmachi tomonida ishlaydi) va hali ochiqmi — tugma ko'rsatish qoidasi (baza ham tekshiradi). */
export function menBajaraman(k: Pick<Karta, 'holat' | 'kutilgan_rol'>, rol: TomonRol): boolean {
  if (k.holat !== 'ochiq' || !k.kutilgan_rol) return false;
  return k.kutilgan_rol === (rol === 'vakil' ? 'buyurtmachi' : rol);
}
/** Kartalarni zanjirga: ota-karta ostida javoblar (tartib: id). */
export function kartaDaraxti(kartalar: readonly Karta[]): { karta: Karta; javoblar: Karta[] }[] {
  const javob = new Map<number, Karta[]>();
  for (const k of kartalar) if (k.ota_karta_id != null) javob.set(k.ota_karta_id, [...(javob.get(k.ota_karta_id) ?? []), k]);
  const idlar = new Set(kartalar.map((k) => k.id));
  return kartalar.filter((k) => k.ota_karta_id == null || !idlar.has(k.ota_karta_id)).map((karta) => ({ karta, javoblar: javob.get(karta.id) ?? [] }));
}
/** #s=<sir> fragmentidan mehmon sessiya siri (bot havolasi); yaroqsiz bo'lsa null. */
export function fragmentSessiya(hash: string): string | null {
  const m = /(?:^#|&)s=([A-Za-z0-9_-]{24,64})(?:&|$)/.exec(hash);
  return m ? m[1] : null;
}
/** Yangi bitim turi: egasi qaysi tomonda va qarshi tomon kim (UI yorlig'i). */
export const QARSHI_YORLIQ: Record<BitimTuri, string> = { pudrat: 'Buyurtmachi (tashqi)', subpudrat: 'Subpudratchi', yetkazib_berish: 'Yetkazuvchi', laboratoriya: 'Laboratoriya', uk_topshirish: 'Boshqaruv kompaniyasi (UK)' };

export const QADAMLAR: readonly QadamKalit[] = ['kelishuv', 'ijro', 'topshirish', 'tolov'];
export const QADAM_NOMI: Record<QadamKalit, string> = { kelishuv: 'Kelishuv', ijro: 'Ijro', topshirish: 'Topshirish-qabul', tolov: 'To‘lov' };
export const TUR_NOMI: Record<BitimTuri, string> = { pudrat: 'Pudrat', subpudrat: 'Subpudrat', yetkazib_berish: 'Yetkazib berish', laboratoriya: 'Laboratoriya sinovi', uk_topshirish: 'UK ga topshirish' };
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

