/**
 * «Yuklash joyigacha»: ro'yxatdagi raqam (server joydan_km) — to'g'ri chiziq, faqat saralash va taxminiy tasavvur uchun va shunday deb yoziladi.
 * Haydovchi taklifni ochganda (yoki tugmani bosganda) yo'l masofasi va vaqti so'raladi (keshlanadi). Yo'l olinmasa chiziq yorlig'i qoladi.
 */
import { useEffect, useState } from 'react';
import { GEO_PROVAYDER, type Nuqta } from '../../lib/yuk-tashish/geo';
import { masofaMatni } from '../../lib/logistika/masofa';
import { qurilmaJoy, rozilikOl } from '../../lib/logistika/qurilma-joy';
import { t } from '../../i18n/til';
import { vaqtMatni } from './vaqt-matni';

export function YuklashYoli({ mendan, a_lat, a_lng, chiziqKm, ochilganda = false }: { /** Haydovchi turgan (yoki tanlagan) joy. */ mendan?: Nuqta | null; a_lat?: number | null; a_lng?: number | null; chiziqKm: number | null; ochilganda?: boolean }) {
  const [sora, setSora] = useState(ochilganda);
  const [yol, setYol] = useState<{ km: number; daqiqa: number } | 'xato' | 'kutish' | null>(null);
  const lat = mendan?.lat, lng = mendan?.lng;
  const manzilBor = a_lat != null && a_lng != null;
  useEffect(() => {
    if (!sora || a_lat == null || a_lng == null) return;
    let tirik = true;
    setYol('kutish');
    void (async () => {
      /* Joy berilmagan bo'lsa — faqat oldin ruxsat berilgan qurilmadan (yangi so'rov oynasi chiqmaydi). */
      const q = lat != null && lng != null ? { lat, lng } : rozilikOl() === 'ha' ? await qurilmaJoy() : null;
      const r = q ? await GEO_PROVAYDER.marshrut({ lat: q.lat, lng: q.lng }, { lat: Number(a_lat), lng: Number(a_lng) }) : null;
      if (tirik) setYol(r?.manba === 'yol' ? r : 'xato');
    })();
    return () => { tirik = false; };
  }, [sora, lat, lng, a_lat, a_lng]);
  const chiziq = masofaMatni(chiziqKm, 'chiziq');
  if (yol && typeof yol === 'object') {
    const v = vaqtMatni(yol.daqiqa);
    return <span data-testid="yuklash-yoli">{t('Yuklash joyigacha')}: {masofaMatni(yol.km, 'yol')} ({t('yo‘l bo‘yicha')}{v ? `, ${v}` : ''})</span>;
  }
  return (
    <span data-testid="yuklash-yoli">{t('Yuklash joyigacha')}: {yol === 'kutish' ? t('Yo‘l hisoblanmoqda…') : chiziq ?? '—'}
      {manzilBor && !ochilganda && !yol && <> <button type="button" className="dz-havola" onClick={() => setSora(true)}>{t('Yo‘lni hisoblash')}</button></>}
    </span>
  );
}
