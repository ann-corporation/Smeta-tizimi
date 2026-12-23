/** Taklifda nima ochilishi — odam tilida: qaysi obyektlar, nimalarni ko'radi. Resurs nomlari server katalogidan. */
import { Check } from 'lucide-react';
import type { TaklifDoira } from '../api/t2-kompaniya-taklif';
import { t, tilOl } from '../i18n/til';

export function ResursRoyxati({ resurslar }: { resurslar: TaklifDoira['resurslar'] }) {
  return <ul className="m-0 list-none space-y-0.5 p-0 text-[13px] text-text">{resurslar.map((r) => (
    <li key={r.kalit} className="flex items-start gap-1.5"><Check size={14} className="mt-0.5 flex-none text-ok" aria-hidden="true" />{tilOl() === 'ru' && r.nom_ru ? r.nom_ru : r.nom}</li>))}</ul>;
}

export function TaklifDoirasi({ doira }: { doira: TaklifDoira }) {
  return (
    <section aria-label={t('Sizga nima ochiladi')} data-testid="taklif-doirasi" className="space-y-2 rounded-xl border border-border p-3">
      <h2 className="m-0 text-[14px] font-semibold text-text">{t('Sizga nima ochiladi')}</h2>
      {doira.shartnoma && <p className="m-0 text-[13px] text-text">{t('Shartnoma {n} bo‘yicha barcha obyektlar', { n: doira.shartnoma })}</p>}
      {doira.obyektlar.length > 0 && <p className="m-0 text-[13px] text-text">{t('Obyekt')}: {doira.obyektlar.join(', ')}</p>}
      {doira.vakolat && <p className="m-0 text-[13px] text-text">{t('Buyurtmachi nomidan texnik tekshiruv: F-2 va АОСР sizga keladi, siz ish va hajmni tasdiqlaysiz.')}</p>}
      {doira.resurslar.length > 0 && <ResursRoyxati resurslar={doira.resurslar} />}
      <p className="m-0 text-[12px] text-text-dim">{t('Boshqa obyekt va shartnomalar ko‘rinmaydi.')}</p>
    </section>
  );
}
