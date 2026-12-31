/** Yetkazuvchiga qaytarish: server rad kodi -> oddiy gap + keyingi qadam. Qoidalar serverda (20270303132000), bu yerda faqat matn. */
import { t, raqamFormatla } from '../i18n/til';
import type { Rad } from '../api/t2-xarid-storno';
import { stornoRadMatni, umumiyRad } from './xarid-storno';

const n = (v: unknown): string => (v == null || !Number.isFinite(Number(v)) ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 3 }));

export function qaytarishRadMatni(r: Rad): string {
  const j = r.javob;
  switch (r.code) {
    case 'QOLDIQ_YETMAYDI': return j.kirim == null ? t('Omborda bu materialning qoldig‘i yetmaydi: mol ishlatilgan yoki berilgan. Avval o‘sha chiqimni qaytaring.')
      : t('Omborda {q} {b} qolgan, qaytariladigani esa {k} {b}: mol ishlatilgan yoki ko‘chirilgan. Avval o‘sha chiqimni qaytaring.', { q: n(j.qoldiq), k: n(j.kirim), b: String(j.birligi ?? '') });
    case 'DAVR_YOPIQ': return t('Dalolatnoma sanasi tushgan oy ({oy}) buxgalteriyada yopilgan. Ochiq oydagi sanani tanlang.', { oy: String(j.oy ?? '—') });
    case 'MJSH_TASDIQLAGAN': case 'QARZ_ASOSI_BOR': case 'PROVODKA_BOR': case 'AOSR_BOGLANGAN': return stornoRadMatni(r);
    case 'OMBORDAN_BERILGAN': return t('Bu mol obyektga markaziy ombordan berilgan. Avval omborda o‘sha chiqimni tuzating, keyin mol kelgan kirimni «Kirish nazorati»da rad etib qaytaring.');
    case 'KIRIM_BEKOR': case 'ALREADY_REVERSED': case 'MOVEMENT_NOT_FOUND': return t('Bu kirim bekor qilingan. Sahifani yangilang.');
    case 'MOVEMENT_NOT_CORRECTABLE': return t('Bu ombor kirimini shu yerdan qaytarib bo‘lmaydi. Omborchi ombor bo‘limida tuzatsin.');
    case 'DALOLATNOMA_BOR': return t('Bu partiya uchun dalolatnoma tuzilgan. Uni «Qaytarish dalolatnomalari» ro‘yxatidan oching.');
    case 'YETKAZUVCHI_KERAK': return t('Yetkazuvchi nomini yozing: kirimda u ko‘rsatilmagan.');
    case 'SABAB_KERAK': return t('Qaytarish sababini yozing (kamida 3 belgi).');
    case 'SANA_NOTOGRI': return t('Dalolatnoma sanasi kirim sanasidan oldin yoki kelajakda bo‘lmaydi.');
    case 'HOLAT': case 'TOPILMADI': case 'RAD_EMAS': return t('Nazorat yozuvi o‘zgargan. Sahifani yangilang.');
    default: return umumiyRad(r);
  }
}
