/**
 * Superadmin ko'rigi: taklif qabul qilinganda INN mavjud kompaniyaga to'g'ri kelgan yoki noaniq bo'lgan so'rovlar (KOMPANIYA-ONBOARDING-20261203).
 * «Ulash» faqat ANIQ INN li nomzod kompaniyaga; «Yangi» — alohida kompaniya; «Rad» — rad. Ruxsat bazada (RPC ichida superadmin).
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { tekshiruvQarori, tekshiruvRoyxati, type TekshiruvQator } from '../../api/t2-kompaniya-taklif';

export function KompaniyaTaklifTekshiruv() {
  const [royxat, setRoyxat] = useState<TekshiruvQator[] | null>(null);
  const [xato, setXato] = useState('');
  async function yukla() { const r = await tekshiruvRoyxati(); if (r.ok) setRoyxat(r.natija); else setXato(r.error); }
  useEffect(() => { void yukla(); }, []);
  async function qaror(id: number, q: 'ulash' | 'yangi' | 'rad', kid?: number) {
    const r = await tekshiruvQarori(id, q, kid); if (!r.ok) setXato(r.error); else setXato('');
    await yukla();
  }
  if (!royxat?.length && !xato) return null;
  return (
    <section className="fz-card" aria-label={t('Taklif orqali kelgan so‘rovlar')}>
      <h3 className="fz-panel__h">{t('Taklif orqali kelgan so‘rovlar (tekshiruvda)')}</h3>
      {xato && <p role="alert" className="text-sm text-rose-400">{xato}</p>}
      <ul className="divide-y divide-border text-sm">
        {(royxat ?? []).map((x) => <li key={x.id} className="space-y-1 py-2">
          <p className="text-text">{x.nom} · STIR {x.inn} · {x.login}</p>
          <p className="text-[12px] text-text-dim">{t('Taklif qiluvchi')}: {x.taklif_qiluvchi ?? '—'} · {x.sabab_turi === 'noaniq' ? t('Bir nechta kompaniya shu STIR da') : t('STIR mavjud kompaniyaga to‘g‘ri keldi')}</p>
          <div className="flex flex-wrap gap-2">
            {(x.kandidatlar ?? []).map((k) => <button key={k.id} type="button" className="tugma" onClick={() => void qaror(x.id, 'ulash', k.id)}>{t('Ulash')}: {k.nom}</button>)}
            <button type="button" className="tugma" onClick={() => void qaror(x.id, 'yangi')}>{t('Yangi kompaniya')}</button>
            <button type="button" className="tugma" onClick={() => void qaror(x.id, 'rad')}>{t('Rad etish')}</button>
          </div>
        </li>)}
      </ul>
    </section>
  );
}
