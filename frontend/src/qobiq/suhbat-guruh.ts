/**
 * Suhbatlar ro'yxatini guruhlash — sof mantiq (faqat tartib; xabar oynasi va yozuvlarga tegmaydi).
 * Suhbat yozuvida obyekt/shartnoma bog'lanishi HOZIRCHA YO'Q (docs/IYERARXIYA.md, «Yetishmayotgan bog'lanishlar»), shuning uchun nomga qarab
 * taxmin qilinmaydi: kompaniya guruhlari va shaxsiy yozishmalar ajratiladi. Bog'lanish paydo bo'lsa, obyekt guruhi shu yerga qo'shiladi.
 */
export type SuhbatGuruhKodi = 'kompaniya' | 'shaxsiy';
export type SuhbatGuruhi<E> = { kod: SuhbatGuruhKodi; nom: string; elementlar: E[] };

const NOMLAR: Record<SuhbatGuruhKodi, string> = { kompaniya: 'Kompaniya guruhlari', shaxsiy: 'Shaxsiy yozishmalar' };

/** Hech bir suhbat tushib qolmaydi; guruh ichida kelgan tartib (oxirgi faollik) saqlanadi; bo'sh guruh chiqmaydi. */
export function suhbatGuruhla<E extends { turi: string; kompaniya_id: number | null }>(royxat: readonly E[]): SuhbatGuruhi<E>[] {
  const kod = (e: E): SuhbatGuruhKodi => (e.turi === 'guruh' && e.kompaniya_id != null ? 'kompaniya' : 'shaxsiy');
  return (Object.keys(NOMLAR) as SuhbatGuruhKodi[])
    .map((k) => ({ kod: k, nom: NOMLAR[k], elementlar: royxat.filter((e) => kod(e) === k) }))
    .filter((g) => g.elementlar.length > 0);
}
