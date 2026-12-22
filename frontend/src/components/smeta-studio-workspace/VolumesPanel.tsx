import { useEffect, useId, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import type { EstimateDoc, NamedVolume } from '../../lib/smeta-studio/model';
import type { StudioCommand } from '../../lib/smeta-studio/commands';
import { checkVolumes, resolveVolumes, type VolumeErrorCode } from '../../lib/smeta-studio/named-volumes';

const MESSAGES: Record<VolumeErrorCode, string> = {
  VOLUME_NAME_INVALID: 'Nom harf bilan boshlanadi, 30 belgigacha, x/х harfidan boshlanmaydi (u ko‘paytirish belgisi).',
  VOLUME_NAME_DUPLICATE: 'Bunday nom allaqachon bor.',
  VOLUME_FORMULA_INVALID: 'Formula noto‘g‘ri yoki natija manfiy / nolga bo‘lingan.',
  VOLUME_UNDEFINED: 'Formulada noma’lum nom bor.',
  VOLUME_CYCLE: 'Nomlar bir-biriga aylanma bog‘langan.',
  VOLUME_TOO_MANY: 'Nomli hajmlar soni 100 tadan oshmasin.',
};

/** Named volumes of the estimate (ABC style): name + formula; the number is shown next to it, errors are explained in place. */
export function VolumesPanel({ doc, command }: { doc: EstimateDoc; command: (c: StudioCommand) => boolean }) {
  const saved = doc.volumes ?? [];
  const [draft, setDraft] = useState<NamedVolume[]>(saved);
  const [error, setError] = useState('');
  const id = useId();
  useEffect(() => { setDraft(doc.volumes ?? []); setError(''); }, [doc.volumes, doc.draftId]);
  const values = useMemo(() => { try { return resolveVolumes(saved); } catch { return new Map<string, string>(); } }, [saved]);

  function commit(next: NamedVolume[]) {
    // Half-filled new rows stay local until both fields are there.
    const complete = next.filter(v => v.name.trim() && v.formula.trim());
    const check = checkVolumes(complete);
    if (!check.ok) { setError(`${t(MESSAGES[check.code])}${check.volume ? ` (${check.volume})` : ''}`); return; }
    if (JSON.stringify(complete) === JSON.stringify(saved)) { setError(''); return; }
    if (command({ type: 'SET_VOLUMES', volumes: complete })) setError('');
    else setError(t('Nomni o‘zgartirib bo‘lmadi: uni ishlatayotgan hajm formulasi buziladi.'));
  }
  /** A saved name was edited: rename it everywhere (formulas of other names and of works) in one step; a new row is committed as usual. */
  function commitName(i: number) {
    const was = saved[i], now = draft[i]?.name.trim();
    if (!was || !now || now === was.name) { commit(draft); return; }
    const check = checkVolumes(saved.map((v, k) => (k === i ? { ...v, name: now } : v)));
    if (!check.ok && check.code !== 'VOLUME_UNDEFINED' && check.code !== 'VOLUME_CYCLE') { setError(`${t(MESSAGES[check.code])} (${now})`); return; }
    if (command({ type: 'RENAME_VOLUME', from: was.name, to: now })) setError('');
    else setError(t('Nomni o‘zgartirib bo‘lmadi.'));
  }
  const edit = (i: number, patch: Partial<NamedVolume>) => setDraft(d => d.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  const hasAny = draft.length > 0;
  return <details className="studio-volumes" open={hasAny || undefined}>
    <summary>{t('Nomli hajmlar')}{saved.length ? ` · ${saved.length}` : ''}</summary>
    <p className="text-xs text-text-dim">{t('Nom bering (Ф1, Ф2 yoki so‘z) va formula yozing; hajm katagida “Ф1+Ф2*0,5” deb yozsangiz bo‘ladi. Nom o‘zgarsa, unga bog‘liq hajmlar o‘zi qayta hisoblanadi.')}</p>
    {draft.map((v, i) => {
      const done = values.get(v.name.trim().toLowerCase());
      return <div key={i} className="flex flex-wrap items-center gap-2 py-1">
        <input className="input w-28" aria-label={t('Nom')} value={v.name} onChange={e => edit(i, { name: e.target.value })} onBlur={() => commitName(i)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitName(i); } }} placeholder="Ф1" />
        <span aria-hidden="true">=</span>
        <input className="input min-w-40 flex-1" aria-label={t('Formula')} value={v.formula} onChange={e => edit(i, { formula: e.target.value })} onBlur={() => commit(draft)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(draft); } }} placeholder="12 * 0,6" />
        <output className="tabular-nums" aria-label={t('Natija')}>{done != null ? `= ${done}` : ''}</output>
        {v.source && <span className="text-xs text-text-dim" title={`${v.source.marka ?? ''}-${v.source.varaq ?? ''} · ${t('bet')} ${v.source.sahifa} · rev. ${v.source.revizya}`}>{t('chizmadan')}</span>}
        <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Nomni o‘chirish')} onClick={() => { const next = draft.filter((_, k) => k !== i); setDraft(next); commit(next); }}>×</button>
      </div>;
    })}
    {error && <p id={id} role="alert" className="text-xs text-danger">{error}</p>}
    <button type="button" className="fz-btn fz-btn--sm" onClick={() => setDraft(d => [...d, { name: '', formula: '' }])}>{t('Nom qo‘shish')}</button>
  </details>;
}
