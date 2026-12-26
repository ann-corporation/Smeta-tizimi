/**
 * BITIM suhbati (Variant A, 08 §Bitim): ikki tomon orasidagi universal birlik. Bu fayl — sof ma'lumot va funksiyalar:
 * (1) 13 ta `keyinBitim` sahifasining Bitim ichidagi uyi (tab): qaysi bitim turi va qaysi rol uchun ko'rinadi;
 * (2) /q/bitim yo'llari. Hech qanday so'rov va pul hisobi YO'Q. Guard: sahifaJoyi.test.ts (tab -> sahifa -> marshrut).
 */
import type { BitimQator, BitimTuri, TomonRol } from '../../lib/bitim/bitim';

export type BitimTab = {
  kod: string;
  nom: string;
  /** sahifa-joyi.json / SAHIFALAR kaliti (eski /admin sahifasi shu tabda o'z holicha ochiladi). */
  sahifa: string;
  tavsif: string;
  /** Tab qaysi bitim turlarining suhbatida chiqadi. */
  turlar: readonly BitimTuri[];
  /** Qaysi tomon (mening_rolim) uchun: «kabinet» ro'yxati va tab shu rolga mos bitimlarni ko'rsatadi. */
  rollar: readonly TomonRol[];
};

const HAMMA_ROL: readonly TomonRol[] = ['buyurtmachi', 'ijrochi', 'nazoratchi', 'vakil'];
const NAZORAT_ROL: readonly TomonRol[] = ['vakil', 'nazoratchi', 'buyurtmachi'];

/** Tartib — suhbat ichidagi tablar tartibi. `kod` — sahifa kaliti, «/» o'rniga «-». */
export const BITIM_TABLAR: readonly BitimTab[] = [
  { kod: 'zakazchik', nom: 'Buyurtmachi', sahifa: 'zakazchik', tavsif: 'Pudratchidan kelgan obyektlar va hujjatlar', turlar: ['pudrat'], rollar: ['buyurtmachi', 'vakil'] },
  { kod: 'nazorat', nom: 'Nazorat', sahifa: 'nazorat', tavsif: 'Texnik nazorat: tekshiruvlar va AOSR stoli', turlar: ['pudrat'], rollar: NAZORAT_ROL },
  { kod: 'nazorat-tekshiruv', nom: 'Yangi tekshiruv', sahifa: 'nazorat/tekshiruv', tavsif: 'Sayt tekshiruvi formasi', turlar: ['pudrat'], rollar: NAZORAT_ROL },
  { kod: 'nazorat-jurnal', nom: 'Tekshiruvlar jurnali', sahifa: 'nazorat/jurnal', tavsif: 'Barcha tekshiruvlar tarixi', turlar: ['pudrat'], rollar: NAZORAT_ROL },
  { kod: 'loyihachi', nom: 'Loyihachi', sahifa: 'loyihachi', tavsif: 'Mualliflik nazorati va chizmalar', turlar: ['pudrat'], rollar: ['nazoratchi'] },
  { kod: 'taqdimlar', nom: 'Taqdim etilgan hujjatlar', sahifa: 'taqdimlar', tavsif: 'Tomon taqdim etgan hujjatlar', turlar: ['pudrat', 'subpudrat'], rollar: NAZORAT_ROL },
  { kod: 'murojaatlar', nom: 'Murojaatlar', sahifa: 'murojaatlar', tavsif: 'Remark va so‘rovlar', turlar: ['pudrat', 'subpudrat', 'yetkazib_berish', 'laboratoriya', 'uk_topshirish'], rollar: HAMMA_ROL },
  { kod: 'subpudrat', nom: 'Subpudrat boshqaruvi', sahifa: 'subpudrat', tavsif: 'Subpudratchi aktlari va topshiriqlari', turlar: ['subpudrat'], rollar: ['buyurtmachi'] },
  { kod: 'subpudratchi', nom: 'Menga taklif qilingan ishlar', sahifa: 'subpudratchi', tavsif: 'Subpudratchi ish stoli', turlar: ['subpudrat'], rollar: ['ijrochi'] },
  { kod: 'yetkazuvchi', nom: 'Yetkazuvchi: bugun', sahifa: 'yetkazuvchi', tavsif: 'Kelgan so‘rovlar, takliflar, buyurtmalar', turlar: ['yetkazib_berish'], rollar: ['ijrochi'] },
  { kod: 'tender', nom: 'Tender / xarid', sahifa: 'tender', tavsif: 'Ichki tender va xarid', turlar: ['yetkazib_berish'], rollar: ['buyurtmachi'] },
  { kod: 'tender-ochiq', nom: 'Ochiq tender', sahifa: 'tender-ochiq', tavsif: 'Lot, taqqos, bayonnoma', turlar: ['yetkazib_berish'], rollar: ['buyurtmachi'] },
  { kod: 'laboratoriya', nom: 'Laboratoriya', sahifa: 'laboratoriya', tavsif: 'Sinov so‘rovi va protokol', turlar: ['laboratoriya'], rollar: HAMMA_ROL },
];

export const bitimTabi = (kod: string | null | undefined): BitimTab | null => BITIM_TABLAR.find((x) => x.kod === kod) ?? null;

/** Tab shu bitim uchunmi: tur mos va rol mos (superadmin hamma rolni ko'radi — sahifaning o'z ruxsat qo'riqchisi baribir ishlaydi). */
export function tabMosmi(tab: BitimTab, b: Pick<BitimQator, 'turi' | 'mening_rolim'>, superadmin = false): boolean {
  return tab.turlar.includes(b.turi) && (superadmin || tab.rollar.includes(b.mening_rolim));
}

/** Ochilgan bitim suhbatidagi tablar (Suhbat tabi har doim birinchi, u bu ro'yxatda emas). */
export const bitimTablari = (b: Pick<BitimQator, 'turi' | 'mening_rolim'>, superadmin = false): BitimTab[] => BITIM_TABLAR.filter((x) => tabMosmi(x, b, superadmin));

/** «Kabinet» ro'yxati: tab sahifasi (masalan Yetkazuvchi) aynan shu tomonga tegishli bitimlar. */
export const kabinetBitimlari = <T extends Pick<BitimQator, 'turi' | 'mening_rolim'>>(tab: BitimTab | null, royxat: readonly T[], superadmin = false): T[] =>
  tab ? royxat.filter((b) => tabMosmi(tab, b, superadmin)) : [...royxat];

export const BITIM_YOL = '/q/bitim';
export type BitimYolParam = { tab?: string | null; kabinet?: string | null };

/** /q/bitim[/id][?tab=..&s=..] — `s` = kabinet (sahifa uyi, qidiruvdan), `tab` = ochiq suhbat tabi. */
export function bitimYoli(id?: number | null, p: BitimYolParam = {}): string {
  const q = new URLSearchParams();
  if (p.tab) q.set('tab', p.tab);
  if (p.kabinet) q.set('s', p.kabinet);
  const s = q.toString();
  return `${BITIM_YOL}${id ? `/${id}` : ''}${s ? `?${s}` : ''}`;
}

/** Tab «/admin» manzili (sahifa kalitidan): `nazorat/jurnal` -> `/admin/nazorat/jurnal`. */
export const tabAdminYoli = (tab: BitimTab): string => `/admin/${tab.sahifa}`;

/** Bitim turi bo'yicha filtr chiplari (ro'yxat tepasi). */
export const TUR_CHIPLAR: readonly { kod: BitimTuri | 'hammasi'; nom: string }[] = [
  { kod: 'hammasi', nom: 'Hammasi' }, { kod: 'pudrat', nom: 'Pudrat' }, { kod: 'subpudrat', nom: 'Subpudrat' },
  { kod: 'yetkazib_berish', nom: 'Yetkazib berish' }, { kod: 'laboratoriya', nom: 'Laboratoriya' }, { kod: 'uk_topshirish', nom: 'UK' },
];
