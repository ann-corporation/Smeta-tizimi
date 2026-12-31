/** Yangi yetkazuvchining birinchi qadamlari (sof). Belgi faqat haqiqiy ma'lumotdan: o'qilmagan bo'lsa null («tekshirib bo'lmadi»), bajarilmagan deb ko'rsatilmaydi. */
import type { BuyurtmaHolat } from './buyurtma-holat';

export type QadamKaliti = 'rekvizit' | 'prays' | 'taklif' | 'jonatish' | 'qarz';
export type BirinchiQadam = { kalit: QadamKaliti; matn: string; tugma: string; yol: string; bajarildi: boolean | null };
export type QadamManbasi = {
  profil: { inn: string | null; bank: string | null; hisob_raqam: string | null } | null;
  praysSoni: number | null; taklifSoni: number | null; holatlar: readonly BuyurtmaHolat[] | null;
};

const JONATILGAN: readonly BuyurtmaHolat[] = ['topshirildi', 'qabul_qilindi_yakuniy', 'qisman', 'nizo'];
const QABUL: readonly BuyurtmaHolat[] = ['qabul_qilindi_yakuniy', 'qisman'];

export function birinchiQadamlar(m: QadamManbasi): BirinchiQadam[] {
  const bor = (h: readonly BuyurtmaHolat[]) => (m.holatlar ? m.holatlar.some((x) => h.includes(x)) : null);
  return [
    { kalit: 'rekvizit', matn: 'Kompaniya rekvizitini to‘ldiring: STIR, bank, hisob raqami — hisob va nakladnayaga shundan tushadi.', tugma: 'Profilni ochish', yol: '/admin/kompaniya', bajarildi: m.profil ? !!(m.profil.inn?.trim() && m.profil.bank?.trim() && m.profil.hisob_raqam?.trim()) : null },
    { kalit: 'prays', matn: 'Prays-list kiriting: Excel’dagi jadvalni ko‘chirib qo‘ying — so‘rov kelganda narx shundan taklif qilinadi.', tugma: 'Prays-listni ochish', yol: '/admin/yetkazuvchi?qadam=prays', bajarildi: m.praysSoni == null ? null : m.praysSoni > 0 },
    { kalit: 'taklif', matn: 'Kelgan so‘rovga narx bering. So‘rov kelmasa, mahsulotni Bozorga chiqaring yoki pudratchidan sizni hamkor qilib qo‘shishini so‘rang.', tugma: 'So‘rovlarni ko‘rish', yol: '/admin/yetkazuvchi?qadam=sorov', bajarildi: m.taklifSoni == null ? null : m.taklifSoni > 0 },
    { kalit: 'jonatish', matn: 'Buyurtmani qabul qiling, tayyorlang va yuk xati bilan jo‘nating.', tugma: 'Buyurtmalarni ko‘rish', yol: '/admin/yetkazuvchi?qadam=buyurtma', bajarildi: bor(JONATILGAN) },
    { kalit: 'qarz', matn: 'Xaridor qabul qilgach to‘lov hisobini bering va qarzni kuzating.', tugma: 'Qarzni ko‘rish', yol: '/admin/yetkazuvchi?qadam=qarz', bajarildi: bor(QABUL) },
  ];
}
