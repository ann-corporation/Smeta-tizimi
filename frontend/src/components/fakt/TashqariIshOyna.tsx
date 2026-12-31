/**
 * Smetada yo'q ish - prorab yo'li: nom, birlik, hajm, sabab. Yozuv: mavjud `fakt_smetadan_tashqari_v1` (qator va fakt bitta tranzaksiyada).
 * Narx so'ralmaydi: narxsiz (NULL, 0 emas) saqlanadi, narxni smeta huquqi borlar keyin qo'yadi. Smeta huquqi borlarda avvalgi to'liq oyna (IshAbcModal).
 */
import { useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { yangiOperationId, yozAmali } from '../../api/supabase';
import { abcXato } from '../../api/t2-ish-abc';
import { ModalOyna } from '../pto-workspace/ModalOyna';
import { sonOqi } from '../../lib/fakt-jurnal';

const inp = 'h-10 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-[13px] text-text';
const lab = 'flex flex-col gap-1 text-[12px] font-semibold text-text-dim';

export function TashqariIshOyna({ kompaniyaId, obyektId, sana, onYop, onSaqlandi }: {
  kompaniyaId: number; obyektId: number; sana: string; onYop: () => void; onSaqlandi: (xabar: string) => void;
}) {
  const [f, setF] = useState({ nom: '', birlik: '', hajm: '', sabab: '' });
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  // Qayta urinish xuddi shu kalit bilan ketadi (ish ikki marta qo'shilmaydi); matn o'zgarsa - yangi amal.
  const kalit = useRef({ shakl: '', id: '' });
  const hajm = sonOqi(f.hajm);
  const kam = [!f.nom.trim() && t('Ish nomi'), !f.birlik.trim() && t('Birlik'), !(hajm != null && hajm > 0) && t('Hajm'), !f.sabab.trim() && t('Sabab')].filter(Boolean) as string[];
  const saqla = async () => {
    if (band) return;
    if (kam.length) { setXato(t('To‘ldiring: {x}', { x: kam.join(', ') })); return; }
    const shakl = JSON.stringify([f, sana, obyektId]);
    if (kalit.current.shakl !== shakl) kalit.current = { shakl, id: yangiOperationId() };
    setBand(true); setXato(null);
    try {
      const r = await yozAmali({ amal: 'fakt_smetadan_tashqari_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId, command: 'additional', ota_qator_id: null,
        nom: f.nom.trim(), birlik: f.birlik.trim(), hajm, sana, sabab: f.sabab.trim(), operation_id: kalit.current.id, kutilgan_versiya: 0 });
      if (r.ok) onSaqlandi(t('Ish qo‘shildi: {nom}, {h} {b}. Narxini PTO yoki smetachi qo‘yadi.', { nom: f.nom.trim(), h: f.hajm.trim(), b: f.birlik.trim() }));
      else setXato(t(abcXato(r)));
    } catch { setXato(t('Aloqa uzildi. Qayta bosing: ish ikki marta qo‘shilmaydi.')); }
    finally { setBand(false); }
  };
  const maydon = (k: keyof typeof f, nom: string, qosh: Record<string, unknown> = {}) =>
    <label className={lab}>{nom}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={inp} {...qosh} /></label>;
  return (
    <ModalOyna sarlavha="Smetada yo‘q ish" yop={onYop} kenglik={460}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
        <p className="m-0 text-[12px] text-text-dim">{t('Joyida qilingan, lekin smetada yo‘q ish. Narxsiz yoziladi: narxini PTO yoki smetachi qo‘yadi.')}</p>
        {maydon('nom', t('Ish nomi'), { autoFocus: true, maxLength: 300 })}
        <div className="grid grid-cols-2 gap-3">{maydon('hajm', t('Hajm'), { inputMode: 'decimal' })}{maydon('birlik', t('Birlik'), { maxLength: 40 })}</div>
        {maydon('sabab', t('Sabab'), { maxLength: 500, placeholder: t('masalan: buyurtmachi vakili joyida aytdi') })}
        {xato && <p role="alert" className="m-0 rounded border border-danger/40 bg-danger/5 px-2.5 py-1.5 text-[12px] text-danger">{xato}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="fz-btn fz-btn--ghost" onClick={onYop} disabled={band}>{t('Yopish')}</button>
          <button type="submit" className="fz-btn fz-btn--primary" disabled={band}>{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
        </div>
      </form>
    </ModalOyna>
  );
}
