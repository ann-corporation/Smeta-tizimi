/**
 * EslatmaBayroq.tsx — F-2 qoralamasi ustida QIZIL BAYROQ: shu obyekt bo'yicha ochiq (yoki tekshiruv kutayotgan) KRITIK texnadzor eslatmalari.
 * FAQAT OGOHLANTIRISH: summa, hajm va F-2 holatiga tegmaydi, hech narsani to'smaydi. Ma'lumot — o'z kompaniyamga ko'rinadigan eslatmalar (server).
 */
import { useEffect, useState } from 'react';
import { f2EslatmaBayrogiOl, type F2EslatmaBayroq } from '../../api/t2-nazorat';
import { t } from '../../i18n/til';

export function EslatmaBayroq({ kompaniyaId, obyektId, aktId }: { kompaniyaId: number; obyektId: number; aktId?: number | null }) {
  const [d, setD] = useState<F2EslatmaBayroq | null>(null);
  useEffect(() => {
    let bekor = false; setD(null);
    void f2EslatmaBayrogiOl(kompaniyaId, { obyektId, aktId }).then((r) => { if (!bekor && r.ok) setD(r.natija); }).catch(() => undefined);
    return () => { bekor = true; };
  }, [kompaniyaId, obyektId, aktId]);
  if (!d || d.bayroq !== 'qizil') return null;
  return (
    <section role="alert" className="fz-note fz-note--warn space-y-1" data-testid="eslatma-bayroq" aria-label={t('Ochiq kritik eslatmalar')}>
      <p className="text-sm font-semibold">{`🚩 ${t('Ochiq kritik eslatmalar')}: ${d.kritik_soni}`}</p>
      <p className="text-[13px]">{t('Bu faqat ogohlantirish: F-2 summasi va holati o‘zgarmaydi, jo‘natish to‘silmaydi.')}</p>
      <ul className="list-disc pl-5 text-[13px]">
        {d.eslatmalar.map((e) => (
          <li key={e.id}>{e.sarlavha}{e.joy ? ` — ${e.joy}` : ''}{e.muddat ? ` · ${t('muddat')}: ${e.muddat}` : ''}{e.holat === 'bajarildi' ? ` · ${t('texnadzor tekshiruvini kutmoqda')}` : ''}{e.manba === 'lab_avto' ? ` · ${t('laboratoriya (avtomatik)')}` : ''}</li>
        ))}
      </ul>
    </section>
  );
}