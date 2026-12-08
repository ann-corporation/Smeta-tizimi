/**
 * «MEN KIMMAN» IXCHAM karta (UX audit 2026-12-08: katta oyna sahifani to'sardi). Bir qatorli taklif; «Belgilash» bosilganda shu yerning
 * o'zida chiplar ochiladi (forma — MenKimman.tsx dagi MenKimmanForma). «Keyinroq» / ✕ — shu foydalanuvchi uchun eslab qolinadi
 * (MenKimman.tsx bilan BIR kalit: `t2_men_kimman_kech:<uid>`), qayta so'ralmaydi. Faqat hali yo'nalishi yo'q foydalanuvchiga.
 */
import { useState } from 'react';
import { UserCheck, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { useYonalishlar } from '../../api/t2-shaxsiy';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { MenKimmanForma, kechiktirilganmi } from './MenKimman';

const kechiktir = (uid: number) => { try { localStorage.setItem(`t2_men_kimman_kech:${uid}`, '1'); } catch { /* private mode */ } };

export function MenKimmanIxcham() {
  const k = useKompaniya();
  const uid = k.foydalanuvchi?.id;
  const q = useYonalishlar(uid != null);
  const [yopildi, setYopildi] = useState(false);
  const [ochiq, setOchiq] = useState(false);
  if (uid == null || yopildi || !q.data || q.data.mening.length > 0 || kechiktirilganmi(uid)) return null;
  const keyinroq = () => { kechiktir(uid); setYopildi(true); };
  return (
    <section className="fz-card mb-3 max-w-3xl" aria-label={t('Men kimman')} data-testid="men-kimman-karta">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <UserCheck size={16} aria-hidden="true" className="shrink-0 text-accent" />
        <p className="m-0 min-w-0 flex-1 text-[13px]"><b>{t('Men kimman')}</b> <span className="text-text-dim">{t('Faoliyatingizni belgilang — tizim sizga mos ishlarni oldinga chiqaradi.')}</span></p>
        {!ochiq && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => setOchiq(true)}>{t('Belgilash')}</button>}
        <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={keyinroq}>{t('Keyinroq')}</button>
        <button type="button" className="rounded p-1 text-text-dim hover:text-text" aria-label={t('Yopish')} title={t('Yopish')} onClick={keyinroq}><X size={14} aria-hidden="true" /></button>
      </div>
      {ochiq && <div className="border-t border-border px-3 py-3"><MenKimmanForma ixcham onTayyor={() => setYopildi(true)} /></div>}
    </section>
  );
}
