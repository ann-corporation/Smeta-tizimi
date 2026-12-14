/**
 * imzo-belgi.ts — shartnoma / bitim imzo holati yorliqlari (egasi talabi: imzo zanjiri, 20270212004910).
 * Holatlar: qoralama -> imzolashda -> imzolangan -> faol | yopilgan | bekor.
 * imzo_usul: 'hisob' = tekshirilgan hisob; 'havola' = havola orqali, TASDIQLANMAGAN (mehmon, yuridik imzo emas); 'migratsiya' = eski faol qator (imzolangan deb hisoblanadi).
 * Sof modul: DOM/fetch yo'q. Interfeys matni — t() kaliti (o'zbek lotin); rasmiy hujjat (eksport) matni — RUS.
 */
export type ImzoUsul = 'hisob' | 'havola' | 'migratsiya';
export type ImzoHolatlar = 'qoralama' | 'imzolashda' | 'imzolangan' | 'faol' | 'yopilgan' | 'bekor';

export const IMZO_HOLAT_NOMI: Readonly<Record<ImzoHolatlar, string>> = {
  qoralama: 'Qoralama', imzolashda: 'Imzolashda', imzolangan: 'Imzolangan', faol: 'Faol', yopilgan: 'Yopilgan', bekor: 'Bekor',
};

export type ImzoMaydon = { holat?: string | null; imzo_vaqti?: string | null; imzo_usul?: string | null };

/** Imzolangan (imzo izi bor) — pul va shartlar o'zgarmaydi. */
export const imzolanganMi = (x: ImzoMaydon): boolean => !!x.imzo_vaqti;

/** Havola orqali imzo: hisob tomonidan tasdiqlanmagan. */
export const tasdiqlanmaganMi = (x: ImzoMaydon): boolean => x.imzo_usul === 'havola';

/** Interfeys yorlig'i (t() kaliti) yoki null (imzo yo'q). */
export function imzoYorligi(x: ImzoMaydon): string | null {
  if (!imzolanganMi(x)) return null;
  if (tasdiqlanmaganMi(x)) return 'Havola orqali imzolangan, tasdiqlanmagan';
  return 'Imzolangan';
}

/** Chop etiladigan rasmiy matn (RUS) — eksport sarlavhasiga/titulga. Imzo yo'q bo'lsa null (hujjat o'zgarmaydi). */
export function imzoMatniRu(x: ImzoMaydon): string | null {
  if (!imzolanganMi(x)) return null;
  const sana = x.imzo_vaqti ? new Date(x.imzo_vaqti).toLocaleDateString('ru-RU') : '';
  if (tasdiqlanmaganMi(x)) return `Подписан по ссылке (не подтверждён)${sana ? ` ${sana}` : ''}`;
  return `Подписан${sana ? ` ${sana}` : ''}`;
}
