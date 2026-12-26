/**
 * QabulXulosa - yuborilgan F-2 ning qatorlar kesimidagi ko'rigi: nechta qator e'tirozli, nechtasi e'tirozsiz.
 * Qabul AKT darajasida qoladi (mavjud taqdim qarori) - qator kesimida alohida «qabul» saqlanmaydi; e'tiroz mavjud qator izohlari.
 * Faqat soni: pul hisobi yo'q.
 */
import { t } from '../../i18n/til';
import type { QatorIzoh, TaqdimQator } from '../../api/t2-tomon';

export type BahsliQator = { aktQatorId: number; tartib: number; nom: string; matn: string };

/** Ochiq (hal qilinmagan), ichki bo'lmagan e'tirozi bor qatorlar. Matn - birinchi ochiq e'tiroz. */
export function bahsliQatorlar(qatorlar: readonly TaqdimQator[], izohlar: ReadonlyMap<number, QatorIzoh[]>): BahsliQator[] {
  const out: BahsliQator[] = [];
  for (const q of qatorlar) {
    if (q.akt_qator_id == null) continue;
    const bir = (izohlar.get(q.akt_qator_id) ?? []).find((i) => !i.ichki && !i.ota_izoh_id && i.holat === 'faol');
    if (bir) out.push({ aktQatorId: q.akt_qator_id, tartib: q.tartib, nom: q.nom ?? '', matn: bir.matn });
  }
  return out;
}

export const etirozMatni = (b: readonly BahsliQator[]): string =>
  [t('E’tirozli qatorlar ({n}):', { n: b.length }), ...b.slice(0, 30).map((x) => `№${x.tartib} ${x.nom.slice(0, 80)} — ${x.matn.slice(0, 120)}`)].join('\n').slice(0, 3900);

export function QabulXulosa({ jami, bahsli, faqatBahsli, setFaqatBahsli, onIzohTayyorla }: {
  jami: number; bahsli: readonly BahsliQator[]; faqatBahsli: boolean; setFaqatBahsli: (v: boolean) => void; onIzohTayyorla?: () => void;
}) {
  const n = bahsli.length;
  const toza = Math.max(0, jami - n);
  return (
    <section className="fz-card p-3" data-testid="qabul-xulosa" aria-label={t('Qatorlar bo‘yicha ko‘rik')}>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <b>{t('Qatorlar bo‘yicha ko‘rik')}</b>
        <span className="fz-chip fz-chip--ok" data-testid="qabul-toza">{t('E’tirozsiz: {n}', { n: toza })}</span>
        <span className={`fz-chip ${n ? 'fz-chip--warn' : ''}`} data-testid="qabul-bahsli">{t('E’tirozli: {n}', { n })}</span>
        {n > 0 && <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-pressed={faqatBahsli} onClick={() => setFaqatBahsli(!faqatBahsli)}>{faqatBahsli ? t('Barcha qatorlar') : t('Faqat e’tirozlilar')}</button>}
        {n > 0 && onIzohTayyorla && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={onIzohTayyorla}>{t('Qaror izohini tayyorlash')}</button>}
      </div>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={t('E’tirozsiz: {n}', { n: toza }) + ', ' + t('E’tirozli: {n}', { n })}>
        <span style={{ width: `${jami ? (toza / jami) * 100 : 0}%`, background: 'var(--ok)' }} />
        <span style={{ width: `${jami ? (n / jami) * 100 : 0}%`, background: 'var(--warn)' }} />
      </div>
      <p className="mt-1.5 text-[11.5px] text-text-mute">{t('E’tiroz qator izohi bo‘lib pudratchiga boradi. Qabul yoki tuzatish butun akt bo‘yicha beriladi.')}</p>
    </section>
  );
}
