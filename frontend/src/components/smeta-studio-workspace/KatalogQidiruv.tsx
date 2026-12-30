import { useState } from 'react';
import { t } from '../../i18n/til';
import type { TanlovNomzodi } from '../../lib/smeta-ai/protokol';
import { katalogSahifasi, type AiKatalog } from '../../lib/smeta-ai/worker';

/** Normani katalogdan qo‘lda qidirish: Smetachi AI takliflari va ishlar ro‘yxati bitta qidiruvni ishlatadi. */
export function KatalogQidiruv({ katalog, onPick }: { katalog: AiKatalog; onPick: (n: TanlovNomzodi) => void }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ query: string; page: number; rows: TanlovNomzodi[]; total: number; hasNext: boolean; manoBoyicha?: boolean } | null>(null);
  const search = (q: string, page: number) => setResult({ query: q, page, ...katalogSahifasi(katalog, q, page) });
  return <details className="text-[11px] text-text-dim">
    <summary>{t('Boshqa normani katalogdan qidirish')}</summary>
    <div className="mt-1 flex gap-1">
      <input aria-label={t('Norma kodi yoki nomi')} className="input h-7 flex-1" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(query, 0); } }} />
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => search(query, 0)}>{t('Qidirish')}</button>
    </div>
    {result && <div className="space-y-1">
      <p>{result.manoBoyicha ? t('Aynan mos yozuv yo‘q — ma’no bo‘yicha eng yaqin ishlar') : <>{t('Topildi')}: {result.total}</>} · {t('Sahifa')}: {result.page + 1}</p>
      {result.rows.map(n => <button key={n.id} type="button" className="block w-full rounded border border-border p-1 text-left" onClick={() => onPick(n)}>
        {n.kod} · {n.nom} · {n.birlik ?? '—'}
      </button>)}
      <div className="flex gap-1">
        <button type="button" className="fz-btn fz-btn--sm" disabled={result.page === 0} onClick={() => search(result.query, result.page - 1)}>{t('Oldingi')}</button>
        <button type="button" className="fz-btn fz-btn--sm" disabled={!result.hasNext} onClick={() => search(result.query, result.page + 1)}>{t('Keyingi')}</button>
      </div>
    </div>}
  </details>;
}
