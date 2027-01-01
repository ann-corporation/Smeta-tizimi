/**
 * Xarid kirimini qaytarish va smeta bog'i: server rad kodi -> oddiy gap + keyingi qadam. Qoidalar serverda (20270303131000), bu yerda faqat matn.
 */
import { t, raqamFormatla } from '../i18n/til';
import type { Rad, StornoTayyor } from '../api/t2-xarid-storno';

/** Server ham shu chegarani tekshiradi (SABAB_QISQA). */
export const SABAB_KAMIDA = 5;
const n = (v: unknown): string => (v == null || !Number.isFinite(Number(v)) ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 3 }));

export function stornoRadMatni(r: Rad): string {
  const j = r.javob;
  switch (r.code) {
    case 'QOLDIQ_YETMAYDI': {
      const b = String(j.birligi ?? '');
      if (j.qoldiq == null) return t('Obyekt omborida bu materialning qoldig‘i topilmadi. Avval «Qoldiq» da material tarixini tekshiring.');
      return Number(j.karantin) > 0
        ? t('Obyekt omborida {q} {b} bor, shundan {r} {b} boshqa kirimning rad etilgan moli; bu kirim esa {k} {b}. Mol ishlatilgan: avval o‘sha chiqimni (M-29 yoki ko‘chirish) qaytaring.', { q: n(j.qoldiq), r: n(j.karantin), k: n(j.kirim), b })
        : t('Obyekt omborida {q} {b} qolgan, bu kirim esa {k} {b}: mol ishlatilgan yoki ko‘chirilgan. Avval o‘sha chiqimni (M-29 yoki ko‘chirish) qaytaring.', { q: n(j.qoldiq), k: n(j.kirim), b });
    }
    case 'DAVR_YOPIQ': return t('Kirim oyi ({oy}) buxgalteriyada yopilgan. Buxgalterdan shu davrni qayta ochishni so‘rang, keyin qaytaring.', { oy: String(j.oy ?? '—') });
    case 'QARZ_ASOSI_BOR': return t('Bu kirim bo‘yicha yetkazuvchiga qarz yozilgan. Avval buxgalter «Qarzdorlik» da shu yozuvni bekor qilsin.');
    case 'PROVODKA_BOR': return t('Bu kirim buxgalteriya provodkasiga tushgan. Avval buxgalter «Hujjatlardan yangilash» ni bosib, provodkani qaytarsin.');
    case 'AOSR_BOGLANGAN': return t('Bu kirim ish jurnaliga (АОСР) bog‘langan. Avval jurnal yozuvini bekor qiling yoki boshqa kirimga bog‘lang.');
    case 'LAB_BOGLANGAN': return t('Bu partiya bo‘yicha laboratoriya protokoli bor. Avval laboratoriya protokolini bekor qiling.');
    case 'MJSH_TASDIQLAGAN': return t('Moddiy javobgar shaxs bu kirimni tasdiqlagan, shuning uchun qaytarib bo‘lmaydi. Farqni u va buxgalter bilan dalolatnomada rasmiylashtiring.');
    case 'ZAYAVKA_YOPILGAN': return t('So‘rov yopilgan: uning kirimi qaytarilmaydi. Kerak bo‘lsa yangi so‘rov yuboring.');
    case 'KIRIM_ALLAQACHON_BEKOR': return t('Bu kirim allaqachon bekor qilingan. Ro‘yxatni yangilang.');
    case 'TOLANGAN': return t('Xarid «to‘landi» deb belgilangan. Avval buxgalter «Xarid» → «To‘langan xaridlar» da to‘lov belgisini qaytarsin, keyin kirimni bekor qiling.');
    case 'QAYTARISH_BOR': return t('Bu xariddan {n} {b} yetkazuvchiga dalolatnoma bilan qaytarilgan, shuning uchun kirimni bekor qilib bo‘lmaydi.', { n: n(j.miqdor), b: String(j.birligi ?? '') });
    case 'KIRIM_KORZINKADA': return t('Bu kirim korzinkada turibdi. Avval uni korzinkadan tiklang, keyin shu yerda bekor qiling.');
    case 'SOROV_TOLGAN': return t('So‘ralgan {n} {b} boshqa xaridlar bilan to‘liq olingan: bu kirim qaytarilsa ortiqcha xarid paydo bo‘ladi. Avval ortiqcha xaridni bekor qiling.', { n: n(j.soralgan), b: String(j.birligi ?? '') });
    case 'KIRIM_YOQ': return t('Bu xarid hali kelmagan, qaytariladigan kirim yo‘q. Kerak bo‘lsa «Xaridni bekor qilish» ni bosing.');
    case 'HOLAT_NOTOGRI': return t('Bu xarid bekor qilingan, kirimi yo‘q. Ro‘yxatni yangilang.');
    case 'KIRIM_TOPILMADI': return t('Ombordagi kirim yozuvi topilmadi. Sahifani yangilang; takrorlansa administratorga ayting.');
    case 'SABAB_QISQA': return t('Sababni yozing (kamida {n} belgi).', { n: SABAB_KAMIDA });
    case 'FUNKSIYA_YOQ': return t('Kirimni bekor qilish serverda hali yoqilmagan (server yangilanmagan). Qolgan amallar ishlayveradi.');
    default: return umumiyRad(r);
  }
}

export function boglashRadMatni(r: Rad): string {
  switch (r.code) {
    case 'QATOR_TOPILMADI': return t('Smeta qatori topilmadi. Ro‘yxatni yangilab, qaytadan tanlang.');
    case 'QATOR_BOSHQA_OBYEKT': return t('Bu qator boshqa obyekt smetasidan. So‘rov obyektining qatorini tanlang.');
    case 'QATOR_ESKI_VERSIYA': return t('Bu qator eski smeta versiyasidan. Joriy smetadagi qatorni tanlang.');
    case 'QATOR_RESURS_EMAS': return t('Bu ish yoki bo‘lim qatori. Material (resurs) qatorini tanlang.');
    case 'FUNKSIYA_YOQ': return t('Smeta qatoriga bog‘lash serverda hali yoqilmagan (server yangilanmagan). Qolgan amallar ishlayveradi.');
    default: return umumiyRad(r);
  }
}

export function oqishRadMatni(r: Rad): string {
  if (r.code === 'FUNKSIYA_YOQ') return t('Bu ma’lumot serverda hali yoqilmagan (server yangilanmagan). Qolgan amallar ishlayveradi.');
  return umumiyRad(r);
}

/** «To'landi» belgisini qaytarish. */
export function tolovBekorRadMatni(r: Rad): string {
  switch (r.code) {
    case 'TOLANMAGAN': return t('Bu xaridda to‘lov belgisi yo‘q. Ro‘yxatni yangilang.');
    case 'SABAB_QISQA': return t('Sababni yozing (kamida {n} belgi).', { n: SABAB_KAMIDA });
    case 'FUNKSIYA_YOQ': return t('Bu amal serverda hali yoqilmagan (server yangilanmagan). Qolgan amallar ishlayveradi.');
    default: return umumiyRad(r);
  }
}

export function umumiyRad(r: Rad): string {
  switch (r.code) {
    case 'PERMISSION_DENIED': case 'FORBIDDEN': return t('Bu amal uchun ruxsatingiz yo‘q. Rahbardan so‘rang.');
    case 'XARID_TOPILMADI': case 'ZAYAVKA_TOPILMADI': return t('Yozuv topilmadi. Sahifani yangilang.');
    case 'IZOH_UZUN': return t('Sabab juda uzun: 500 belgigacha yozing.');
    case 'OPERATION_ID_CONFLICT': return t('Bu so‘rov boshqa ma’lumot bilan yuborilgan. Oynani yopib, qaytadan oching.');
    default: return r.error ? t(r.error) : t('Amal bajarilmadi. Sahifani yangilab, qayta urinib ko‘ring.');
  }
}

/** Muvaffaqiyatdan keyingi gaplar (ro'yxat va qabul natijasida bir xil). */
export function stornoTayyorGaplari(r: StornoTayyor, nomi: string): string[] {
  return [
    t('«{nom}» kirimi bekor qilindi: obyekt omborida {q} {b} qoldi.', { nom: nomi, q: n(r.qoldiqKeyin), b: r.birligi }),
    r.zayavkaHolat === 'cancelled' ? t('So‘rovning o‘zi bekor qilinganligicha qoldi.') : t('Xarid yana kutilayotganlar ro‘yxatida.'),
    ...(r.nazoratBekor ? [t('Kirish nazorati yozuvi ham bekor qilindi.')] : []),
    ...(r.xaridOldin != null && r.xaridMiqdor != null && r.xaridMiqdor < r.xaridOldin
      ? [t('Xarid miqdori {a} {b} emas, endi {c} {b}: qolgani boshqa xarid bilan olingan.', { a: n(r.xaridOldin), c: n(r.xaridMiqdor), b: r.birligi })] : []),
  ];
}
