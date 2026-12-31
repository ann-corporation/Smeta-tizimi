/**
 * hujjat-yozuvchi/imzo.ts — imzo bloki (H3).
 *
 * Har bir PTO hujjati ЗАКАЗЧИК / ПОДРЯДЧИК imzosi bilan tugaydi; hujjat
 * turiga qarab СОСТАВИЛ / ПРОВЕРИЛ / ТЕХНАДЗОР qo'shiladi. Tomon nomi
 * saytdan (kompaniya/shartnoma) keladi; bo'sh bo'lsa — to'ldirish chizig'i.
 * Nom hech qachon o'ylab topilmaydi.
 */

export type ImzoRol = 'ЗАКАЗЧИК' | 'ПОДРЯДЧИК' | 'СУБПОДРЯДЧИК' | 'ТЕХНАДЗОР' | 'ПРОЕКТИРОВЩИК' | 'ЭКСПЛУАТИРУЮЩАЯ ОРГАНИЗАЦИЯ' | 'ЛАБОРАТОРИЯ' | 'СОСТАВИЛ' | 'ПРОВЕРИЛ'
  /** Yuk tashish hujjatlari (заявка, договор перевозки, ТТН, путевой лист, акт) — lib/yuk-tashish/hujjat-eksport.ts. */
  | 'ГРУЗООТПРАВИТЕЛЬ' | 'ПЕРЕВОЗЧИК' | 'ВОДИТЕЛЬ' | 'ГРУЗОПОЛУЧАТЕЛЬ'
  /** Qo'ldan qo'lga topshirish (asbob qabul-topshirish akti) — lib/ombor-asbob/hujjat.ts. */
  | 'СДАЛ' | 'ПРИНЯЛ';

export type ImzoTomon = { rol: ImzoRol; nom?: string | null; /** Hujjat turiga xos lavozim yorlig'i (masalan Ф-2: «Производитель работ») — izoh qatori (lavozim, Ф.И.О.). Berilmasa — umumiy izoh. */ lavozim?: string };

/** Oferta va tomonlar nomi uchun qisqa kirish: tashkilot yoki F.I.O. */
export type ImzoNomlar = { zakazchik?: string; pudratchi?: string; subpudratchi?: string; texnadzor?: string; loyihachi?: string; ekspluatatsiya?: string; laboratoriya?: string; tuzuvchi?: string; tekshiruvchi?: string;
  jonatuvchi?: string; tashuvchi?: string; haydovchi?: string; oluvchi?: string; topshirdi?: string; qabulQildi?: string };

export const IMZO_CHIZIQ = '________________________________________';
export const IMZO_IMZO_CHIZIQ = '____________________';
export const IMZO_IZOH = '(наименование организации, должность, Ф.И.О.)';
export const IMZO_IZOH_SHAXS = '(должность, Ф.И.О.)';
export const IMZO_PODPIS = '(подпись)';
export const IMZO_MP = 'М.П.';
/** Imzo sanasi (egasi 2026-11-22: har imzochi sanasini qo'yadi). */
export const IMZO_SANA = '«____» ____________ 20__ г.';
export const IMZO_SANA_IZOH = '(дата)';

/** "ЗАКАЗЧИК:  <nom yoki chiziq>" — Oferta V3 bilan aynan bir xil matn. */
export function imzoMatni(rol: ImzoRol, nom?: string | null): string {
  return `${rol}:  ${nom?.trim() || IMZO_CHIZIQ}`;
}

/** Hujjat turiga mos tomonlar ro'yxati (tartib — hujjatdagi tartib). */
export function imzoTomonlari(rollar: readonly ImzoRol[], nomlar?: ImzoNomlar, lavozimlar?: Partial<Record<ImzoRol, string>>): ImzoTomon[] {
  const nomi: Record<ImzoRol, string | undefined> = {
    ЗАКАЗЧИК: nomlar?.zakazchik,
    ПОДРЯДЧИК: nomlar?.pudratchi,
    СУБПОДРЯДЧИК: nomlar?.subpudratchi,
    ТЕХНАДЗОР: nomlar?.texnadzor,
    ПРОЕКТИРОВЩИК: nomlar?.loyihachi,
    'ЭКСПЛУАТИРУЮЩАЯ ОРГАНИЗАЦИЯ': nomlar?.ekspluatatsiya,
    ЛАБОРАТОРИЯ: nomlar?.laboratoriya,
    СОСТАВИЛ: nomlar?.tuzuvchi,
    ПРОВЕРИЛ: nomlar?.tekshiruvchi,
    ГРУЗООТПРАВИТЕЛЬ: nomlar?.jonatuvchi,
    ПЕРЕВОЗЧИК: nomlar?.tashuvchi,
    ВОДИТЕЛЬ: nomlar?.haydovchi,
    ГРУЗОПОЛУЧАТЕЛЬ: nomlar?.oluvchi,
    СДАЛ: nomlar?.topshirdi,
    ПРИНЯЛ: nomlar?.qabulQildi,
  };
  return rollar.map((rol) => ({ rol, nom: nomi[rol] ?? null, ...(lavozimlar?.[rol] ? { lavozim: lavozimlar[rol] } : {}) }));
}

/** Tashkilot tomonlari (muhr qo'yiladi) va shaxslar (СОСТАВИЛ/ПРОВЕРИЛ). */
export const imzoMuhrli = (rol: ImzoRol): boolean => rol === 'ЗАКАЗЧИК' || rol === 'ПОДРЯДЧИК' || rol === 'СУБПОДРЯДЧИК' || rol === 'ТЕХНАДЗОР' || rol === 'ПРОЕКТИРОВЩИК' || rol === 'ЭКСПЛУАТИРУЮЩАЯ ОРГАНИЗАЦИЯ' || rol === 'ЛАБОРАТОРИЯ'
  || rol === 'ГРУЗООТПРАВИТЕЛЬ' || rol === 'ПЕРЕВОЗЧИК' || rol === 'ГРУЗОПОЛУЧАТЕЛЬ';
