/** Kompaniya daraxti manbasi (loyiha › shartnoma › razdel bog'lanishlari) — hamma ekran shu bitta hookdan oladi. */
import { useEffect, useState } from 'react';
import { ierarxiyaBoglariOl, ierarxiyaEskirdi, ierarxiyaOl, LOYIHA_NOMALUM, obyektYoli, type IerarxiyaManba, type ObyektLike } from '../../lib/obyekt-ierarxiya';
import { onEntityChanged } from '../../api/entity-consistency';
import { t } from '../../i18n/til';

/** `razdelsiz` — ekran razdel qavatini ko'rsatmaydi: og'ir daraxt o'qilmaydi, faqat loyiha/shartnoma bog'lanishlari. */
export function useIyerarxiya(kompaniyaId: number | null | undefined, razdelsiz = false): IerarxiyaManba | null {
  const [h, setH] = useState<{ kid: number; m: IerarxiyaManba | null } | null>(null);
  const [token, setToken] = useState(0);
  /* Shartnoma/loyiha/obyekt shu oynada o'zgardi — bog'lanish darhol yangilanadi. */
  useEffect(() => onEntityChanged((e) => {
    if (e.detail.type === 'loyiha' || e.detail.type === 'shartnoma' || e.detail.type === 'obyekt') { ierarxiyaEskirdi(); setToken((n) => n + 1); }
  }), []);
  useEffect(() => {
    if (kompaniyaId == null) return;
    let faol = true;
    void (razdelsiz ? ierarxiyaBoglariOl : ierarxiyaOl)(kompaniyaId).then((m) => { if (faol) setH({ kid: kompaniyaId, m }); });
    return () => { faol = false; };
  }, [kompaniyaId, razdelsiz, token]);
  return h && h.kid === kompaniyaId ? h.m : null;
}

export const loyihaNomi = (nom: string | null) => (nom === LOYIHA_NOMALUM ? t('Loyihasi aniqlanmagan') : nom ?? t('Loyihasiz'));
export const shartnomaNomi = (nom: string | null) => (nom ? `${t('Shartnoma')} ${nom}` : t('Shartnomasiz'));

/** «Loyiha › Shartnoma» yo'li; ma'lumot kelmagan yoki ruxsat yo'q qavat yozilmaydi (bo'sh matn). */
export function yolMatni(o: ObyektLike, m: IerarxiyaManba | null): string {
  const y = obyektYoli(o, m);
  return [y.loyihaYashirin ? null : loyihaNomi(y.loyiha), y.shartnomaYashirin ? null : shartnomaNomi(y.shartnoma)].filter(Boolean).join(' › ');
}
