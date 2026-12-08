/**
 * Asbob oynasi: mavjud /admin sahifasi Qobiqning o'ng oynasida ochiladi (sahifa qayta yozilmaydi). Sahifa o'zining
 * ruxsat/modul himoyasi bilan ishlaydi — oyna faqat uni ko'rsatadi. `name` — admin qobig'i o'zini ixcham (embed) tutishi uchun
 * belgi; ish joyi almashganda oyna qayta yuklanadi (`key`). Oyna ichida havola bosilsa oyna ota /q/a/... manzilini yangilaydi
 * (postMessage): orqaga/oldinga va yangilash ochiq sahifani saqlaydi; ota manzili oyna aytgan manzilga teng bo'lsa — oyna QAYTA yuklanmaydi.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { QOBIQ_OYNA_NOMI } from './reestr';
import { xabardanQobiqYol } from './oynaXabar';

export function AsbobOyna({ manzil, sarlavha }: { manzil: string | null; sarlavha?: string }) {
  const k = useKompaniya();
  const navigate = useNavigate();
  const [src, setSrc] = useState(manzil);
  const oxirgi = useRef<string | null>(manzil); // oyna o'zi ko'rsatib turgan manzil
  useEffect(() => {
    if (manzil !== oxirgi.current) { oxirgi.current = manzil; setSrc(manzil); }
  }, [manzil]);
  useEffect(() => {
    const f = (e: MessageEvent) => {
      const qy = xabardanQobiqYol(e.data, e.origin, window.location.origin);
      if (!qy) return;
      const [yol, qidiruv = ''] = qy.split('?');
      const yangi = '/admin/' + yol.slice('/q/a/'.length) + (qidiruv ? `?${qidiruv}` : '');
      if (yangi === oxirgi.current) return;
      oxirgi.current = yangi;
      navigate(qy);
    };
    window.addEventListener('message', f);
    return () => window.removeEventListener('message', f);
  }, [navigate]);
  if (!src) return <p role="alert" className="p-6 text-sm text-text-dim">{t('Sahifa topilmadi.')}</p>;
  return (
    <iframe
      key={`${src}|${k.globalRejim ? 'g' : (k.joriyId ?? '')}`}
      name={QOBIQ_OYNA_NOMI}
      src={src}
      title={sarlavha ?? t('Asbob')}
      data-testid="qobiq-asbob-oyna"
      className="h-full w-full border-0 bg-bg"
    />
  );
}
