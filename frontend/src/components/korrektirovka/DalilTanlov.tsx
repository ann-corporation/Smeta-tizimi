import { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatRoyxatOl, hujjatYukla, hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';

/** Dalil hujjati: obyektning mavjud hujjatlaridan tanlash yoki yangisini yuklash (mavjud hujjat yo'li: R2 + reestr). */
export function DalilTanlov({ kompaniyaId, obyektId, qiymat, nom, yopiq, onTanla }: {
  kompaniyaId: number; obyektId: number; qiymat: number | null; nom: string | null; yopiq?: boolean; onTanla: (id: number | null, nom: string | null) => void;
}) {
  const [ochiq, setOchiq] = useState(false);
  const [royxat, setRoyxat] = useState<Array<{ id: number; nom: string }> | null>(null);
  const [band, setBand] = useState(false);
  const fayl = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!ochiq || royxat) return;
    let tirik = true;
    hujjatRoyxatOl({ kompaniyaId, obyektId, limit: 300 }).then((r) => { if (tirik) setRoyxat(r.documents.map((d) => ({ id: Number(d.id), nom: d.filename })).filter((d) => Number.isSafeInteger(d.id) && d.id > 0)); })
      .catch(() => { if (tirik) { setRoyxat([]); toast(t('Hujjatlar ro‘yxati o‘qilmadi'), 'warn'); } });
    return () => { tirik = false; };
  }, [ochiq, royxat, kompaniyaId, obyektId]);
  async function yukla(f: File | undefined) {
    if (!f) return;
    setBand(true);
    const r = await hujjatYukla({ file: f, kompaniyaId, obyektId, documentType: 'ozgarish_dalili' });
    setBand(false);
    if (fayl.current) fayl.current.value = '';
    if (!r.ok) { toast(r.xato || t('Fayl yuklanmadi'), 'danger'); return; }
    setOchiq(false); setRoyxat(null); onTanla(r.data.document_id, f.name);
  }
  if (qiymat != null && !ochiq) return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px]">
      <a href={hujjatYuklabOlishUrl(qiymat)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline [overflow-wrap:anywhere]"><FileText size={12} aria-hidden="true" />{nom ?? `№ ${qiymat}`}</a>
      {!yopiq && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setOchiq(true)}>{t('Almashtirish')}</button>}
    </span>
  );
  if (yopiq) return <span className="text-text-mute">—</span>;
  if (!ochiq) return <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setOchiq(true)}><Paperclip size={12} aria-hidden="true" />{t('Dalil hujjati')}</button>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <select aria-label={t('Dalil hujjati')} className="input h-8 max-w-[220px] px-2 text-[12px]" value={qiymat ?? ''} disabled={band || !royxat}
        onChange={(e) => { const id = Number(e.target.value) || null; setOchiq(false); onTanla(id, royxat?.find((x) => x.id === id)?.nom ?? null); }}>
        <option value="">{royxat ? t('hujjatni tanlang') : t('o‘qilmoqda…')}</option>
        {(royxat ?? []).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
      </select>
      <input ref={fayl} type="file" className="hidden" aria-label={t('Yangi fayl')} onChange={(e) => void yukla(e.target.files?.[0])} />
      <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => fayl.current?.click()}>{band ? t('Yuklanmoqda…') : t('Yangi fayl')}</button>
      <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setOchiq(false)}>{t('Yopish')}</button>
    </span>
  );
}
