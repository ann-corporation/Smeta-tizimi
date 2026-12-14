/**
 * MehmonDavo.tsx — hisobsiz mehmon sifatida kirgan suhbatni (shu qurilmada saqlangan) kompaniya hisobiga BOG'LASH (da'vo / yangilash, F7).
 * Faqat shu brauzerda mehmon sessiyasi bor bo'lsa ko'rinadi. Bog'lash: tomon o'rni kompaniyaga o'tadi (server); huquq — kompaniya boshqaruvchisi.
 */
import { useState } from 'react';
import { bitimYoz } from '../../api/t2-bitim';
import { mehmonSessiyalar, sessiyaTozala } from '../../api/t2-bitim-eshik';
import { t } from '../../i18n/til';

export function MehmonDavo({ kompaniyaId, onBog }: { kompaniyaId: number; onBog: (bitimId: number) => void }) {
  const [royxat, setRoyxat] = useState(() => mehmonSessiyalar());
  const [xato, setXato] = useState('');
  if (royxat.length === 0) return null;
  const bogla = async (x: { token: string; sir: string }) => {
    const r = await bitimYoz<{ bitim_id: number }>({ amal: 'talab', kompaniya_id: kompaniyaId, sessiya: x.sir });
    if (!r.ok) { setXato(r.error); return; }
    sessiyaTozala(x.token); setRoyxat(mehmonSessiyalar()); setXato(''); onBog(r.natija.bitim_id);
  };
  return (
    <section className="fz-card" data-testid="mehmon-davo" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <strong>{t('Mehmon sifatida kirgan suhbatlaringiz')}</strong>
      <small>{t('Havola orqali hisobsiz kirgansiz. Ularni shu kompaniyangizga bog‘lasangiz, bitim doimiy ro‘yxatingizda turadi.')}</small>
      {xato && <div role="alert">{xato}</div>}
      {royxat.map((x) => (
        <div key={x.token} style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
          <span>{x.nom || t('Bitim suhbati')}</span>
          <button type="button" className="fz-btn fz-btn--primary" onClick={() => void bogla(x)}>{t('Kompaniyamga bog‘lash')}</button>
        </div>
      ))}
    </section>
  );
}
