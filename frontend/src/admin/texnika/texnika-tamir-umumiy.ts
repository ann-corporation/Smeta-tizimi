/** Texnika TO/ta'mir bo'limi uchun umumiy: servis, xato matnlari, ko'rsatkich va muddat matni, yuborish (operation_id). */
import { useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { yangiOperationId } from '../../api/supabase';
import { toast } from '../../umumiy/ui/Toast';
import { omborXatoMatni } from '../../components/ombor/ombor-xato';
import { parkMashinaQosh, tamirChiqimlar, tamirMashina, tamirPark, tamirProstoylar, tamirYoz, type TamirAmal, type TamirXato, type TamirYozildi } from '../../api/t2-texnika-tamir';
import { sbTexnikalarOl } from '../../api/t2-resurs';
import type { ParkMashina, ToHolat, ToMezon, ToQoida } from '../../lib/texnika-tamir/model';

export type TamirServis = {
  park: typeof tamirPark; mashina: typeof tamirMashina; chiqimlar: typeof tamirChiqimlar; prostoylar: typeof tamirProstoylar; yoz: typeof tamirYoz; mashinaQosh: typeof parkMashinaQosh;
  eskiRoyxat: (k: number) => Promise<EskiTexnika[]>; operationId: () => string;
};
export type EskiTexnika = { id: number; nomi: string; davlat_raqami: string | null };
export const TAMIR_SERVIS: TamirServis = {
  park: tamirPark, mashina: tamirMashina, chiqimlar: tamirChiqimlar, prostoylar: tamirProstoylar, yoz: tamirYoz, mashinaQosh: parkMashinaQosh, operationId: yangiOperationId,
  eskiRoyxat: async (k) => { const r = await sbTexnikalarOl(k).catch(() => null); return r?.ok && Array.isArray(r.qatorlar) ? r.qatorlar.map((x) => ({ id: x.id, nomi: x.nomi, davlat_raqami: x.davlat_raqami })) : []; },
};

export const kun = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '—');
export const son = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 3 }).replace(/\u00a0/g, ' '));
export const mashinaNomi = (m: { nomi: string; davlat_raqami: string | null }) => (m.davlat_raqami ? `${m.nomi} · ${m.davlat_raqami}` : m.nomi);

export function tamirXatoMatni(x: TamirXato): string {
  switch (x.code) {
    case 'FUNKSIYA_YOQ': return t('TO va ta’mir jurnali serverda hali yoqilmagan.');
    case 'SHAKL': return t('Server javobi tushunarsiz. Sahifani yangilang.');
    case 'VERSIYA_ESKI': return t('Buni boshqa odam o‘zgartirgan. Oynani yopib, qaytadan oching.');
    case 'KORSATKICH_KICHIK': return t('Ko‘rsatkich kartadagidan kichik ({km} km, {soat} moto-soat). Hisoblagich almashgan bo‘lsa, avval mashina kartasida ko‘rsatkichni yangilang.', { km: son(x.km), soat: son(x.motosoat) });
    case 'INTERVAL_KERAK': return t('Kamida bitta oraliqni yozing: km, moto-soat yoki kun.');
    case 'YAQIN_KATTA': return t('Ogohlantirish chegarasi oraliqdan katta bo‘lmasin va faqat yozilgan oraliqqa qo‘yiladi.');
    case 'QOIDA_BOR': return t('Bu mashinada shu nomli TO qoidasi bor.');
    case 'TO_BOR': return t('Shu kunga bu TO allaqachon yozilgan.');
    case 'SANA_KERAK': return t('Sanani yozing.');
    case 'SANA_TARTIBI': return t('Sanalar tartibi noto‘g‘ri: buzilgan kun, to‘xtagan kunlar va tugagan kunni tekshiring.');
    case 'TOXTAGAN_GACHA_KERAK': return t('Mashina ishlamagan oxirgi kunni yozing.');
    case 'NIMA_QILINDI_KERAK': return t('Nima qilinganini yozing.');
    case 'SABAB_KERAK': return t('Sababini yozing.');
    case 'TAMIR_YOPIQ': return t('Bu ta’mir yopilgan yoki bekor qilingan. Ro‘yxatni yangilang.');
    case 'ALREADY_REVERSED': return t('Bu yozuv allaqachon bekor qilingan.');
    case 'CHIQIM_BAND': return t('Bu ombor chiqimi boshqa ta’mirga bog‘langan.');
    case 'CHIQIM_TOPILMADI': return t('Ombor chiqimi topilmadi yoki ombor uni bekor qilgan. Ro‘yxatni yangilang.');
    case 'OMBOR_RUXSAT_YOQ': return t('Ombor yozuvlarini ko‘rishga ruxsatingiz yo‘q.');
    case 'DOIRA_YOQ': return t('Bu obyekt sizga biriktirilmagan.');
    case 'OBYEKT_BEGONA': return t('Obyekt shu kompaniyaga tegishli emas.');
    case 'PROSTOY_TOPILMADI': return t('To‘xtalish yozuvi topilmadi yoki bekor qilingan.');
    case 'MASHINA_TOPILMADI': case 'QOIDA_TOPILMADI': case 'TAMIR_TOPILMADI': case 'YOZUV_TOPILMADI': return t('Yozuv topilmadi. Ro‘yxatni yangilang.');
    case 'INVALID_INPUT': return t('Ma’lumot noto‘g‘ri: matn, son yoki sanani tekshiring.');
    default: return omborXatoMatni(x.code);
  }
}

/** Biriktirilmagan obyektdagi ta'mir: tafsilot berilmaydi, lekin mashina ta'mirda ekani yashirilmaydi. */
export const tavsifMatni = (x: { tavsif: string | null; yopiq: boolean }): string => (x.yopiq ? t('Boshqa obyektdagi ta’mir, tafsiloti sizga ochiq emas') : x.tavsif ?? '—');

export const TO_HOLAT: Record<ToHolat, { nom: () => string; rang: string }> = {
  otgan: { nom: () => t('muddati o‘tgan'), rang: 'fz-stamp--danger' }, yaqin: { nom: () => t('yaqin'), rang: 'fz-stamp--warn' },
  nomalum: { nom: () => t('noma’lum'), rang: 'fz-stamp--info' }, vaqtida: { nom: () => t('vaqtida'), rang: 'fz-stamp--ok' },
};
const qiymat = (m: ToMezon, n: number) => (m.tur === 'km' ? t('{n} km', { n: son(n) }) : m.tur === 'soat' ? t('{n} moto-soat', { n: son(n) }) : t('{n} kun', { n: son(n) }));
/** Bitta mezon: qancha qoldi yoki nega hisoblab bo'lmaydi. */
export function mezonMatni(m: ToMezon): string {
  if (m.sabab === 'oxirgi_yoq') return m.tur === 'kun' ? t('oxirgi TO kuni yozilmagan') : t('oxirgi TO dagi ko‘rsatkich yozilmagan');
  if (m.sabab === 'korsatkich_yoq') return m.tur === 'km' ? t('hozirgi km noma’lum') : t('hozirgi moto-soat noma’lum');
  if (m.sabab === 'hisoblagich_kichik') return t('hozirgi ko‘rsatkich oxirgi TO dagidan kichik — hisoblagich almashgan ko‘rinadi');
  if (m.qoldi == null) return '—';
  if (m.qoldi < 0) return t('{q} o‘tib ketdi', { q: qiymat(m, -m.qoldi) });
  return m.qoldi === 0 ? t('aynan yetdi') : t('{q} qoldi', { q: qiymat(m, m.qoldi) });
}
export const oraliqMatni = (q: Pick<ToQoida, 'interval_km' | 'interval_soat' | 'interval_kun'>): string =>
  [q.interval_km != null && t('{n} km', { n: son(q.interval_km) }), q.interval_soat != null && t('{n} moto-soat', { n: son(q.interval_soat) }), q.interval_kun != null && t('{n} kun', { n: son(q.interval_kun) })].filter(Boolean).join(' / ');
/** Mashinaning hozirgi ko'rsatkichi va qachongi ekani; ikkalasi ham noma'lum bo'lsa — shunday deyiladi. */
export function korsatkichMatni(m: Pick<ParkMashina, 'km' | 'km_sana' | 'motosoat' | 'soat_sana'>): string {
  const bir = (matn: string, sana: string | null) => (sana ? t('{q} ({s})', { q: matn, s: kun(sana) }) : t('{q} (qachongi ekani noma’lum)', { q: matn }));
  const l = [m.km != null && bir(t('{n} km', { n: son(m.km) }), m.km_sana), m.motosoat != null && bir(t('{n} moto-soat', { n: son(m.motosoat) }), m.soat_sana)].filter(Boolean);
  return l.length ? l.join(' · ') : t('ko‘rsatkich noma’lum');
}

/** Yuborish: operation_id ma'lumotga bog'langan — javob kelmasa qayta bosilganda o'sha id ketadi, ikkinchi yozuv yaratilmaydi. */
export function useTamirYuborish(kompaniyaId: number, servis: TamirServis) {
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const op = useRef<{ key: string; id: string } | null>(null); const yurmoqda = useRef(false);
  const bajar = async (key: string, ish: (id: string) => Promise<TamirYozildi | TamirXato>): Promise<boolean> => {
    if (yurmoqda.current) return false;
    if (op.current?.key !== key) op.current = { key, id: servis.operationId() };
    yurmoqda.current = true; setBand(true); setXato(null);
    try {
      const r = await ish(op.current.id);
      if (r.ok) {
        op.current = null;
        if (r.faqat_tarix) toast(t('Ko‘rsatkich tarixga yozildi, kartadagisi o‘zgarmadi: undan keyingi sanada ko‘rsatkich bor yoki hisoblagich almashgan.'), 'warn');
        return true;
      }
      setXato(tamirXatoMatni(r)); return false;
    } finally { yurmoqda.current = false; setBand(false); }
  };
  return {
    band, xato,
    yubor: (amal: TamirAmal, data: Record<string, unknown>) => bajar(JSON.stringify([amal, data]), (id) => servis.yoz(kompaniyaId, amal, data, id)),
    mashinaQosh: (data: Parameters<TamirServis['mashinaQosh']>[1]) => bajar(JSON.stringify(['mashina', data]), (id) => servis.mashinaQosh(kompaniyaId, data, id)),
  };
}
