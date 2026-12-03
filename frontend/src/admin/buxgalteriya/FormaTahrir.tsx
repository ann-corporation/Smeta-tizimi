import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { buxHisobotSaqla, type BuxHisobot } from '../../api/t2-bux-hisob';
import { formaRaqami, rpcQatorlar, royxatniAjrat, tahrirniTekshir, type FormaTuri, type TahrirQator } from '../../lib/buxgalteriya/forma12';
import { kirit, td, th } from './yordamchi';

/** Forma № 1 / № 2 shakl tahriri: qator -> hisoblar xaritasi (t2_bux_hisobot_saqla_v1, accounting.approve). Bo'sh ro'yxat saqlansa — standart shablonga qaytadi. */
export function FormaTahrir({ kid, forma, d, onSaqlandi, onYopish }: { kid: number; forma: FormaTuri; d: BuxHisobot | null; onSaqlandi: () => void; onYopish: () => void }) {
  const [q, setQ] = useState<TahrirQator[]>([]);
  const [band, setBand] = useState(false);
  const op = useRef<string | null>(null);
  useEffect(() => {
    setQ((d?.qatorlar ?? []).map((x, i) => ({
      kod: x.kod, tartib: x.tartib ?? (i + 1) * 10, nom_uz: x.nom_uz, nom_ru: x.nom_ru, tur: x.tur, hisoblar: x.hisoblar,
      jami_kodlar: x.jami_kodlar ?? [], ishora: x.ishora ?? 1,
    })));
    op.current = null;
  }, [d]);
  const yangila = (i: number, p: Partial<TahrirQator>) => { op.current = null; setQ((a) => a.map((x, j) => (j === i ? { ...x, ...p } : x))); };
  const xatolar = tahrirniTekshir(q);
  const jamiYoq = q.some((x) => x.tur === 'jami' && x.jami_kodlar.length === 0);
  const saqla = async (bosh = false) => {
    if (!bosh && xatolar.length > 0) { toast(xatolar[0], 'danger'); return; }
    setBand(true);
    const r = await buxHisobotSaqla({ kompaniyaId: kid, forma, qatorlar: bosh ? [] : rpcQatorlar(q), operationId: op.current ?? (op.current = yangiOperationId()) });
    setBand(false);
    if (r.ok) { toast(bosh ? t('Standart shaklga qaytarildi') : t('Shakl saqlandi'), 'ok'); onSaqlandi(); } else toast(r.xabar || r.error || t('Saqlab bo‘lmadi'), 'danger');
  };
  const sarlavha = t('Forma № {n} shakli', { n: formaRaqami(forma) });
  return (
    <section className="space-y-2 rounded-md border border-border p-3" aria-label={sarlavha}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{sarlavha}</span>
        <button type="button" className="fz-btn" onClick={() => setQ((a) => [...a, { kod: '', tartib: (a.length + 1) * 10, nom_uz: '', nom_ru: '', tur: 'hisob', hisoblar: [], jami_kodlar: [], ishora: 1 }])}><Plus size={13} /> {t('Qator qo‘shish')}</button>
        <button type="button" className="fz-btn" disabled={band || xatolar.length > 0 || jamiYoq} onClick={() => void saqla()}>{t('Saqlash')}</button>
        <button type="button" className="fz-btn" disabled={band} onClick={() => void saqla(true)}>{t('Standart shaklga qaytarish')}</button>
        <button type="button" className="fz-btn" onClick={onYopish}>{t('Yopish')}</button>
      </div>
      <p className="text-[11.5px] text-text-mute">{t('Hisob qatori: ko‘rsatilgan hisoblar bo‘yicha (Dt − Kt) × ishora. Jami qatori: yuqoridagi qatorlar yig‘indisi. Saqlangan shakl tasdiqlangan hisoblanadi (T belgisi olinadi) — bosh buxgalter tasdig‘idan keyin saqlang.')}</p>
      {xatolar.length > 0 && <ul role="alert" className="list-disc pl-5 text-[12px] text-danger">{xatolar.slice(0, 5).map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="max-h-[50vh] overflow-auto">
        <table className="w-full min-w-[760px] text-[12px]" aria-label={t('Shakl qatorlari')}>
          <thead className="sticky top-0 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
            <th className={th}>{t('Kod')}</th><th className={th}>{t('Nomi (uz)')}</th><th className={th}>{t('Nomi (ru)')}</th><th className={th}>{t('Tur')}</th>
            <th className={th}>{t('Hisoblar / jami qatorlari')}</th><th className={th}>{t('Ishora')}</th><th className={th} />
          </tr></thead>
          <tbody>
            {q.map((x, i) => (
              <tr key={i} className="border-t border-border/50">
                <td className={td}><input aria-label={t('Kod')} className={`${kirit} w-20`} value={x.kod} onChange={(e) => yangila(i, { kod: e.target.value.toUpperCase() })} /></td>
                <td className={td}><input aria-label={t('Nomi (uz)')} className={kirit} value={x.nom_uz} onChange={(e) => yangila(i, { nom_uz: e.target.value })} /></td>
                <td className={td}><input aria-label={t('Nomi (ru)')} className={kirit} value={x.nom_ru} onChange={(e) => yangila(i, { nom_ru: e.target.value })} /></td>
                <td className={td}><select aria-label={t('Tur')} className={`${kirit} w-24`} value={x.tur} onChange={(e) => yangila(i, { tur: e.target.value as 'hisob' | 'jami' })}><option value="hisob">{t('Hisob')}</option><option value="jami">{t('Jami')}</option></select></td>
                <td className={td}>
                  <input aria-label={t('Hisoblar / jami qatorlari')} className={kirit} defaultValue={(x.tur === 'hisob' ? x.hisoblar : x.jami_kodlar).join(', ')} key={`${i}-${x.tur}`}
                    onBlur={(e) => yangila(i, x.tur === 'hisob' ? { hisoblar: royxatniAjrat(e.target.value) } : { jami_kodlar: royxatniAjrat(e.target.value.toUpperCase()) })} />
                </td>
                <td className={td}><select aria-label={t('Ishora')} className={`${kirit} w-16`} value={x.ishora} disabled={x.tur === 'jami'} onChange={(e) => yangila(i, { ishora: Number(e.target.value) === -1 ? -1 : 1 })}><option value={1}>+</option><option value={-1}>−</option></select></td>
                <td className={td}><button type="button" className="fz-btn" aria-label={t('Qatorni o‘chirish')} onClick={() => { op.current = null; setQ((a) => a.filter((_, j) => j !== i)); }}><Trash2 size={13} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
