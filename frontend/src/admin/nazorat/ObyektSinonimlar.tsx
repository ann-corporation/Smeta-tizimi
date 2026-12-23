/**
 * ObyektSinonimlar — obyektning hujjatlardagi boshqa nomlari (obyekt kartasi va PTO nazoratida).
 * Importda va qidiruvda taklif uchun. Serverda funksiya yo‘q yoki ruxsat yo‘q bo‘lsa — hech narsa chizilmaydi.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { obyektSinonimYoz, useObyektNomlari } from '../../api/t2-document-control';
import { t } from '../../i18n/til';

export function ObyektSinonimlar({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number }) {
  const q = useObyektNomlari(kompaniyaId);
  const qc = useQueryClient();
  const [nom, setNom] = useState('');
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  if (!q.data) return null;
  const royxat = q.data.sinonimlar.filter((s) => s.obyekt_id === obyektId);
  const yoz = async (p: { nom?: string; ochirId?: number }) => {
    setBand(true); setXato('');
    try {
      await obyektSinonimYoz({ kompaniyaId, obyektId, ...p });
      if (p.nom) setNom('');
      await qc.invalidateQueries({ queryKey: ['obyektNomlari', kompaniyaId] });
    } catch (e) {
      setXato((e as { code?: string }).code === 'HTTP_403' ? t('Bu amal uchun ruxsat yo‘q.') : t('Saqlanmadi. Qayta urinib ko‘ring.'));
    } finally { setBand(false); }
  };
  return (
    <section className="flex flex-col gap-1.5" data-testid="obyekt-sinonimlar" aria-label={t('Hujjatlardagi boshqa nomlari')}>
      <h4 className="text-[13px] font-semibold">{t('Hujjatlardagi boshqa nomlari')}</h4>
      <p className="text-[12px] text-text-dim">{t('Akt, smeta yoki chizmada obyekt qanday atalsa, shu yerga yozing: import va qidiruv shu obyektni taklif qiladi.')}</p>
      {royxat.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {royxat.map((s) => (
            <li key={s.id} className="fz-chip inline-flex items-center gap-1">
              <span className="break-all">{s.nom}</span>
              <button type="button" disabled={band} aria-label={t('{nom} nomini olib tashlash', { nom: s.nom })} onClick={() => void yoz({ ochirId: s.id })}><X size={12} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (nom.trim().length >= 2) void yoz({ nom: nom.trim() }); }}>
        <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={200} aria-label={t('Yangi boshqa nom')} placeholder={t('Masalan, chizmadagi nomi')}
          className="h-9 min-w-0 flex-1 rounded-md border border-border bg-bg px-3 text-sm text-text" />
        <button type="submit" className="fz-btn" disabled={band || nom.trim().length < 2}>{t('Qo‘shish')}</button>
      </form>
      {xato && <p role="alert" className="text-[12px] text-danger">{xato}</p>}
    </section>
  );
}
