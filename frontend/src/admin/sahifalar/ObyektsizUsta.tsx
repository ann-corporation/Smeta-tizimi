/** Obyekt biriktirilmagan usta/brigadir: bo'sh ekran emas - kim biriktirishi (ismi bilan) va nima deyish kerakligi. */
import { useEffect, useState } from 'react';
import { kompaniyaAzolariOl } from '../../api/t2-men';
import { ROLE_PERMISSIONS, type CompanyMembershipRole } from '../../lib/company-authorization/effective-authorization';
import { t } from '../../i18n/til';

/** Biriktira oladigan rollar - biriktirish buyrug'ining o'z ruxsati (mindmap_masul: company.member.manage). */
const biriktiradi = (rol: string) => !!ROLE_PERMISSIONS[rol as CompanyMembershipRole]?.includes('company.member.manage');

export function ObyektsizUsta({ kompaniyaId, onYangila }: { kompaniyaId: number; onYangila: () => void }) {
  const [kimlar, setKimlar] = useState<string[]>([]);
  useEffect(() => {
    let faol = true;
    void kompaniyaAzolariOl(kompaniyaId).then((a) => { if (faol) setKimlar([...new Set(a.filter((x) => x.holat === 'faol' && biriktiradi(x.rol)).map((x) => x.ism || x.login).filter(Boolean))].slice(0, 3)); }).catch(() => undefined);
    return () => { faol = false; };
  }, [kompaniyaId]);
  return (
    <div role="status" data-testid="usta-obyektsiz" className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-4">
      <p className="m-0 text-[17px] font-semibold text-text">{t('Sizga hali obyekt biriktirilmagan')}</p>
      <p className="m-0 text-[15px] text-text">{kimlar.length ? t('Sizni obyektga {kim} biriktiradi. Unga ayting.', { kim: kimlar.join(', ') }) : t('Sizni obyektga kompaniya rahbari biriktiradi. Unga ayting.')}</p>
      <p className="m-0 text-[14px] text-text-dim">{t('Obyekt prorabi ham biriktira oladi: obyektni ochib, «Odam biriktirish» tugmasidan sizni tanlaydi. Shundan keyin ishlaringiz shu yerda chiqadi.')}</p>
      <button type="button" onClick={onYangila} className="min-h-[56px] rounded-[var(--radius-md)] border border-border bg-surface-2 text-[16px] font-semibold text-text">{t('Biriktirildi, tekshirish')}</button>
    </div>
  );
}
