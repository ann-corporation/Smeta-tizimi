/** Asboblar bo'limi uchun umumiy: servis, xato matnlari, yozuv nomlari, yuborish (operation_id). */
import { useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { omborXatoMatni } from './ombor-xato';
import { yangiOperationId } from '../../api/supabase';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { asbobKadr, asbobKimda, asbobRoyxat, asbobTarix, asbobYoz, type AsbobXato } from '../../api/t2-ombor-asbob';

/** Holat fotosi avval hujjatlar reestriga tushadi, asbob yozuvi uning raqamini oladi. */
export async function asbobFotoYukla(fayl: File, p: { kompaniyaId: number; obyektId: number | null }): Promise<{ ok: true; id: number } | { ok: false; xato: string }> {
  const r = await hujjatYukla({ file: fayl, kompaniyaId: p.kompaniyaId, obyektId: p.obyektId, documentType: 'hujjat' });
  return r.ok ? { ok: true, id: r.data.document_id } : { ok: false, xato: r.xato || t('Foto yuklanmadi') };
}

export type AsbobServis = { royxat: typeof asbobRoyxat; kimda: typeof asbobKimda; tarix: typeof asbobTarix; kadr: typeof asbobKadr; yoz: typeof asbobYoz; operationId: () => string; foto: typeof asbobFotoYukla };
export const ASBOB_SERVIS: AsbobServis = { royxat: asbobRoyxat, kimda: asbobKimda, tarix: asbobTarix, kadr: asbobKadr, yoz: asbobYoz, operationId: yangiOperationId, foto: asbobFotoYukla };

type Yuk = Record<string, unknown>;
export const kun = (s: string | null | undefined) => (s ? s.split('-').reverse().join('.') : '—');
export const asbobNomi = (a: { nom: string; inv_raqam: string | null }) => (a.inv_raqam ? `${a.nom} · № ${a.inv_raqam}` : a.nom);

export function asbobXatoMatni(x: AsbobXato): string {
  const nom = x.nom ? `«${x.nom}»: ` : '';
  switch (x.code) {
    case 'MIGRATSIYA_YOQ': return t('Asboblar hisobi serverda hali yoqilmagan.');
    case 'SHAKL': return t('Server javobi tushunarsiz. Sahifani yangilang.');
    case 'OMBORDA_YETMAYDI': return nom + t('omborda {n} ta bor, shuncha berib bo‘lmaydi.', { n: x.bor ?? '—' });
    case 'QOLIDA_YETMAYDI': return nom + t('bu odamda {n} ta bor. Ro‘yxatni yangilang.', { n: x.bor ?? '—' });
    case 'HOLATDA_YETMAYDI': return nom + t('bu holatda {n} ta bor. Ro‘yxatni yangilang.', { n: x.bor ?? '—' });
    case 'ASBOB_ODAMDA': return nom + t('hozir odamda. Avval qaytarib oling yoki topshirishni yozing.');
    case 'ASBOB_YAROQSIZ': return nom + t('shikastlangan, berib bo‘lmaydi.');
    case 'ASBOB_TAMIRDA': return nom + t('ta’mirda, berib bo‘lmaydi.');
    case 'ASBOB_YOQOLGAN': return nom + t('yo‘qolgan deb yozilgan, berib bo‘lmaydi.');
    case 'ASBOB_CHIQARILGAN': return nom + t('hisobdan chiqarilgan.');
    case 'ASBOB_OMBORI_YOPIQ': return nom + t('ombori yopilgan. Avval «Yopilgan ombordagilar» ro‘yxatidan shu omborga o‘tkazing.');
    case 'ASBOB_ALLAQACHON_BOR': return nom + t('allaqachon hisobda, ikkinchi kirim yozilmaydi.');
    case 'QIYOSLASH_OTGAN': return nom + t('qiyoslash muddati {s} da tugagan. Avval qiyoslashdan o‘tkazing va yangi muddatni yozing.', { s: kun(x.muddat) });
    case 'KADR_BOSHAGAN': return t('Bu xodim ishdan bo‘shagan, unga asbob berilmaydi.');
    case 'KADR_BEGONA': case 'KADR_KERAK': return t('Xodimni ro‘yxatdan tanlang.');
    case 'OBYEKT_BEGONA': return t('Obyekt shu kompaniyaga tegishli emas.');
    case 'OZIGA_TOPSHIRISH': return t('Kimga topshirilishini tanlang: o‘sha odam va o‘sha obyekt bo‘lmaydi.');
    case 'SABAB_KERAK': return t('Sababini yozing.');
    case 'MUDDAT_NOTOGRI': return t('Qaytarish kuni berilgan kundan oldin bo‘lishi mumkin emas.');
    case 'SANA_TARTIBI': return nom + t('bu sanadan keyin boshqa harakat yozilgan. Sanani tekshiring.');
    case 'KEYINGI_HARAKAT_BOR': return nom + t('bu yozuvdan keyingi harakatlar unga tayangan. Avval keyingilarini bekor qiling.');
    case 'INV_RAQAM_BAND': return t('Bu inventar raqami boshqa asbobda bor.');
    case 'OS_TOPILMADI': return t('Buxgalteriyada bunday inventar raqamli asosiy vosita yo‘q.');
    case 'VERSIYA_ESKI': return t('Kartani boshqa odam o‘zgartirgan. Oynani yopib, qaytadan oching.');
    case 'ASBOB_TOPILMADI': case 'ASBOB_BOSHQA_OMBOR': case 'HARAKAT_TOPILMADI': return t('Asbob bu omborda topilmadi. Ro‘yxatni yangilang.');
    case 'INVALID_INPUT': return nom + t('Ma’lumot noto‘g‘ri: nom, son yoki sanani tekshiring.');
    default: return omborXatoMatni(x.code);
  }
}

/** Yuborish: operation_id ma'lumotga bog'langan; javob kelmasa qayta bosilganda o'sha id ketadi. */
export function useYuborish({ kompaniyaId, skladId, servis }: { kompaniyaId: number; skladId: number; servis: AsbobServis }) {
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const op = useRef<{ key: string; id: string } | null>(null); const yurmoqda = useRef(false);
  /** Yuklangan foto qayta yuborishda ikkinchi marta yuklanmaydi (shu fayl — shu hujjat, operation_id ham o'zgarmaydi). */
  const yuklangan = useRef<{ fayl: File; id: number } | null>(null);
  /** Foto (bo'lsa) bilan yuborish. Foto yuklanmasa yozuv ham yozilmaydi: sabab ko'rsatiladi, odam fotosiz davom etishi mumkin. */
  const fotoBilan = async (harakat: string, yuk: Yuk, fayl: File | null, obyektId: number | null): Promise<number | null> => {
    if (!fayl) return yubor(harakat, yuk);
    if (yurmoqda.current) return null;
    if (yuklangan.current?.fayl !== fayl) {
      yurmoqda.current = true; setBand(true); setXato(null);
      try {
        const r = await servis.foto(fayl, { kompaniyaId, obyektId });
        if (!r.ok) { setXato(t('Foto yuklanmadi: {x}. Qayta urining yoki fotoni olib tashlang.', { x: t(r.xato) })); return null; }
        yuklangan.current = { fayl, id: r.id };
      } catch { setXato(t('Foto yuklanmadi: {x}. Qayta urining yoki fotoni olib tashlang.', { x: t('aloqa yo‘q') })); return null; }
      finally { yurmoqda.current = false; setBand(false); }
    }
    return yubor(harakat, { ...yuk, document_id: yuklangan.current.id });
  };
  const yubor = async (harakat: string, yuk: Yuk): Promise<number | null> => {
    if (yurmoqda.current) return null;
    const key = JSON.stringify([kompaniyaId, skladId, harakat, yuk]);
    if (op.current?.key !== key) op.current = { key, id: servis.operationId() };
    yurmoqda.current = true; setBand(true); setXato(null);
    try {
      const r = await servis.yoz(kompaniyaId, skladId, harakat, yuk, op.current.id);
      if (r.ok) { op.current = null; return r.operatsiya_id; }
      setXato(asbobXatoMatni(r)); return null;
    } finally { yurmoqda.current = false; setBand(false); }
  };
  return { band, xato, yubor, fotoBilan };
}

export const HARAKAT_NOMI = (amal: string, dan?: string | null): string => {
  switch (amal) {
    case 'berish': return t('Berildi'); case 'qaytarish': return t('Qaytarildi'); case 'topshirish': return t('Boshqaga topshirildi');
    case 'kirim': return t('Omborga kirim'); case 'shikast': return dan === 'kadr' ? t('Shikastlangan holda qaytdi') : t('Shikastlangan'); case 'tamirga': return t('Ta’mirga yuborildi');
    case 'tamirdan': return t('Ta’mirdan qaytdi'); case 'yoqotish': return t('Yo‘qolgan'); case 'topildi': return t('Topildi');
    case 'chiqarish': return t('Hisobdan chiqarildi'); case 'storno': return t('Bekor qilish yozuvi'); default: return amal;
  }
};
