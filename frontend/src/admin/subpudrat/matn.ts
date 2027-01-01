/** Server kodlari va holatlar → odam tilidagi matn (SUBPUDRAT-API.md). Ichki kod ekranga chiqmaydi. */
import { t } from '../../i18n/til';
import type { Holat, Qamrov, Rad, Usul } from './api';
import type { HolatTusi } from '../../umumiy/ui/tizim';

export function xatoMatni(r: Pick<Rad, 'code' | 'error'>): string {
  switch (r.code) {
    case 'FUNKSIYA_YOQ': return t('Bu imkoniyat serverda hali yoqilmagan.');
    case 'OBYEKT_YOQ': return t('Obyekt topilmadi yoki faol emas.');
    case 'ALOQA_YOQ': return t('Bu kompaniya bilan faol subpudratchi aloqasi yo‘q. Avval uni aloqaga taklif qiling.');
    case 'SHARTNOMA_YOQ': return t('Shartnoma topilmadi.');
    case 'USUL_NOTOGRI': return t('Narx usulini tanlang.');
    case 'QQS_NOTOGRI': return t('QQS foizi 0 dan 100 gacha bo‘lishi kerak.');
    case 'PARAM_NOTOGRI': return t('Koeffitsient yoki foiz qiymati noto‘g‘ri: koeffitsient 0 dan katta va 10 gacha, foiz 0 dan 100 gacha.');
    case 'SOZLAMA_QOLLANMAYDI': case 'NARX_KORINMASLIK': return t('Bu sozlama bilan faqat birlik narx usuli mumkin.');
    case 'BOSH': return t('Ajratiladigan ish tanlanmagan.');
    case 'NARX_YOQ': return t('Smetada narxi yo‘q resurs bor — bu usulda hisoblab bo‘lmaydi. Narxni to‘ldiring yoki birlik narx usulini tanlang.');
    case 'NARX_KERAK': return t('Har bir ish qatoriga narx kiriting.');
    case 'QATOR_NOTOGRI': return t('Ba’zi qatorlarni ajratib bo‘lmaydi — qator yonidagi sababni o‘qing.');
    case 'TOPILMADI': return t('Kelishuv topilmadi.');
    case 'HOLAT': return t('Kelishuv holati o‘zgargan — sahifani yangilang.');
    case 'IMZOLANGAN': return t('Kelishuv imzolangan: o‘zgartirish faqat qo‘shimcha kelishuv bilan.');
    case 'NAVBAT_EMAS': return t('Hozir qarshi tomonning navbati.');
    case 'ESKIRGAN': return t('Taklif o‘zgargan — eng oxirgi variantni ko‘rib, qayta javob bering.');
    case 'SMETA_OZGARGAN': return t('Smeta versiyasi o‘zgargan — taklifni qayta tuzing.');
    case 'HAJM_ORTIQ': return t('Ajratilgan hajm smeta hajmidan oshib ketdi — boshqa subpudratchiga berilgan qismni ayiring.');
    case 'QATOR_BAND': return t('Qator bu subpudratchiga allaqachon ajratilgan.');
    case 'ROL_OBYEKT': return t('Qabul qilishni obyekt ocha oladigan xodim (admin, boss, direktor, rahbar, PTO) bajarishi kerak.');
    case 'JAVOB_NOTOGRI': return t('Javob turi noto‘g‘ri.');
    case 'OZGARISH_YOQ': return t('Qarshi taklifda hech narsa o‘zgarmagan — qabul qiling yoki narxni o‘zgartiring.');
    case 'F2_TOPILMADI': return t('F-2 topilmadi.');
    case 'F2_TASDIQLANMAGAN': return t('Avval F-2 ni tasdiqlang.');
    case 'F2_OY_YOQ': return t('F-2 oyi ko‘rsatilmagan.');
    case 'F2_PODVAL_FARQ': return t('F-2 podval foizlari kelishilganidan farq qiladi.');
    case 'F2_KELISHUVGA_MOS_EMAS': return t('F-2 kelishilgan qatorlar va narxlarga mos emas.');
    case 'F2_BEKOR': return t('Subpudratchi F-2 ni bekor qilgan — qayta yuborishini so‘rang.');
    case 'ORTIQCHA': return t('Sizning faktingiz bilan birga hajm smetadan oshib ketadi.');
    case 'SUB_AKT_FAQAT_F2': return t('Bu ish bo‘yicha akt faqat F-2 dan yuboriladi.');
    case 'SUB_AKT_F2_QULF': return t('F-2 dan yuborilgan akt F-2 orqali o‘zgartiriladi.');
    case 'SUB_QAMROV_QULF': return t('Kelishuvga kirgan qator faqat qo‘shimcha kelishuv bilan o‘zgaradi.');
    case 'ROL_YETARLI_EMAS': return t('Rolingiz bu amal uchun yetarli emas. Birinchi taklifni direktor yoki rahbar yuboradi.');
    case 'AZO_EMAS': return t('Siz bu kompaniyaning faol a’zosi emassiz.');
    case 'FOIZ_SMETA_NARXI': return t('Foiz usuli subpudratchiga smeta narxini ochib qo‘yadi — tayyor birlik narxlarda yuboring.');
    case 'QK_OCHIQ': return t('Javob kutayotgan qo‘shimcha kelishuv bor — avval unga javob berilsin.');
    case 'QK_QABULDAN_KAM': return t('Hajm yuborilgan yoki qabul qilingan aktlardagi hajmdan kam bo‘lmaydi.');
    case 'QK_NARX_AKTLI': return t('Akti yuborilgan ishning narxi o‘zgarmaydi.');
    case 'QK_SP_QOSHOLMAYDI': return t('Yangi ishni kelishuvga bosh pudratchi qo‘shadi.');
    case 'QK_PASTGA_BERILGAN': return t('Hajm o‘zingiz bajargan va pastga bergan hajmdan kam bo‘lmaydi. Ish pastga berilgan bo‘lsa, avval o‘sha kelishuvni kamaytiring.');
    case 'QK_TAKLIF_ESKIRGAN': return t('Subpudratchining taklifi eskirgan — qayta yuborishini so‘rang.');
    case 'ZANJIR_HALQA': return t('Bu ishni sizga shu kompaniya bergan — uni o‘ziga qaytarib topshirib bo‘lmaydi.');
    case 'ZANJIR_BERILMAYDI': return t('Bu ishni shu kompaniyaga topshirib bo‘lmaydi. Boshqa subpudratchini tanlang.');
    case 'ZANJIR_CHUQUR': return t('Subpudrat zanjiri juda chuqurlashib ketdi — bu ishni yana pastga berib bo‘lmaydi.');
    case 'PUL_YOZISH_YOQ': case 'WRITE_ROLE_REQUIRED': return t('Foizlarni buxgalter yoki direktor yozadi.');
    case 'STALE_VERSION': return t('Shartnoma shu orada o‘zgargan. Yangilandi, foizlarni qayta tekshiring.');
    case 'RUXSAT_YOQ': return t('Akt foizini rahbar, direktor yoki buxgalter tuzatadi.');
    case 'TUZATISH_OCHIQ': return t('Bu aktga javob kutayotgan tuzatish bor. Avval unga javob berilsin.');
    case 'TUZATISH_ESKIRGAN': return t('Tuzatish yuborilgandan keyin hisob o‘zgargan. U yopildi, yangi raqamlar bilan qayta yuboring.');
    case 'TUZATISH_HOLAT': return t('Bu tuzatishga javob berib bo‘lingan. Sahifani yangilang.');
    case 'FOIZ_YOZILMAGAN': return t('Bu foiz shartnomada hali yozilmagan. Uni shartnoma foizlarida yozing, aktga ham kuchga kiradi.');
    case 'TASIR_YOQ': return t('Bu tuzatish hech qaysi summani o‘zgartirmaydi.');
    case 'HISOB_NOMALUM': return t('Akt hisobining bir qismi noma‘lum. Avval foizlar, avans va qaytarilgan pul yozuvlarini to‘ldiring.');
    case 'SHARTNOMA_UMUMIY': return t('Shartnoma bir nechta kelishuvga bog‘langan: tuzatishni bu yerda hisoblab bo‘lmaydi.');
    case 'TOLOV_YOPIQ': return t('To‘lov holati sizga ochilmagan. Tuzatishni bosh pudratchi yuboradi.');
    case 'AKT_QABUL_EMAS': return t('Faqat qabul qilingan akt tuzatiladi.');
    case 'SABAB_KERAK': case 'IZOH_KERAK': return t('Sababini yozing.');
    case 'OZ_TUZATISH_QABUL': return r.error || t('O‘zingiz yuborgan tuzatishni o‘zingiz tasdiqlay olmaysiz.');
    case 'PUL_YOPIQ': return t('Narx va summalarni ko‘rish sizga ochilmagan. Kompaniyangiz rahbaridan so‘rang.');
    case 'TARMOQ': return t('Internet aloqasi yo‘q. Qayta urinib ko‘ring.');
    case 'SHAKL': return t('Server javobi noto‘g‘ri. Qayta urinib ko‘ring.');
    default: return r.error ? t(r.error) : t('Server xatosi. Qayta urinib ko‘ring.');
  }
}

export function sababMatni(sabab: string, qolgan?: number | null): string {
  switch (sabab) {
    case 'QATOR_BEGONA': case 'BEGONA_QATOR': return t('bu qator kelishuvga kirmagan');
    case 'TUR': return t('bu turdagi qator ajratilmaydi');
    case 'QATOR_ICHKI': return t('ish ichidagi resurs alohida ajratilmaydi');
    case 'HAJM': return t('hajm noto‘g‘ri');
    case 'ULUSH': return t('ulush 0 dan 100 gacha');
    case 'NARX_MANFIY': return t('narx manfiy bo‘lmaydi');
    case 'QATOR_BAND': return t('bu subpudratchiga allaqachon berilgan');
    case 'HAJM_ORTIQ': return qolgan == null ? t('qolgan hajmdan oshib ketdi') : t('qolgan hajm: {n}', { n: qolgan });
    case 'NARX_FARQ': return t('narx kelishilganidan farq qiladi');
    case 'SUMMA_FARQ': return t('summa hajm × narxga teng emas');
    case 'ISH_QATORI_YOQ': return t('resursning ish qatori F-2 da yo‘q');
    case 'RESURS_HAJM_ORTIQ': return t('resurs hajmi normadan oshgan');
    case 'QK_PASTGA_BERILGAN': case 'QK_QABULDAN_KAM': return qolgan == null ? t('hajm bajarilganidan kam') : t('eng kami: {n}', { n: qolgan });
    case 'QK_NARX_AKTLI': return t('akti yuborilgan, narxi o‘zgarmaydi');
    default: return t('qator kelishuvga mos emas');
  }
}

export function holatMatni(h: Holat): { matn: string; tus: HolatTusi } {
  switch (h) {
    case 'qoralama': return { matn: t('Qoralama'), tus: 'draft' };
    case 'taklif': return { matn: t('Subpudratchi javobi kutilmoqda'), tus: 'progress' };
    case 'qarshi': return { matn: t('Qarshi taklif keldi'), tus: 'progress' };
    case 'imzolangan': return { matn: t('Kelishildi'), tus: 'done' };
    case 'rad': return { matn: t('Rad etildi'), tus: 'late' };
    case 'bekor': return { matn: t('Bekor qilindi'), tus: 'draft' };
  }
}

export function usulNomi(u: Usul): string {
  return u === 'koef' ? t('Koeffitsient') : u === 'birlik' ? t('Birlik narx') : t('Foizlar');
}
export function usulIzohi(u: Usul): string {
  return u === 'koef' ? t('Smeta narxi bitta songa ko‘paytiriladi: 0,85 bo‘lsa subpudratchi smetaning 85 foizini oladi.')
    : u === 'birlik' ? t('Har bir ishga o‘zingiz narx yozasiz: subpudratchi hajm × shu narxni oladi.')
      : t('Subpudratchi smeta to‘g‘ri narxida ishlaydi va ustiga kelishilgan foizlarni qo‘shadi.');
}

/** Mavjud murojaat formasi oldindan to'ldiriladi (savol turi, aloqa, sarlavha). Manzilda summa yo'q. */
export const tolovSorashYoli = (q: Pick<Qamrov, 'aloqa_id' | 'obyekt_nom'>): string =>
  `/admin/murojaatlar?${new URLSearchParams({ aloqa: String(q.aloqa_id), yangi: 'savol', yonalish: 'mendan', sarlavha: t('To‘lov holati: {nom}', { nom: q.obyekt_nom ?? '—' }).slice(0, 200) }).toString()}`;
