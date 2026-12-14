/**
 * Korzinka bo'limi (F4): «Men» (faqat o'zim o'chirganlar) va «Kompaniya» (hammasi) — 30 kun saqlanadi, keyin avto-tozalanadi
 * (migratsiya 20270212003800). Tiklash — hamma uchun; «Butunlay o'chirish» — faqat admin (server ham tekshiradi).
 * Eski 3 tur (obyekt, smeta, sklad) «kim o'chirgan»ini yozmaydi — ular faqat Kompaniya korzinkasida ko'rinadi va avto-o'chirilmaydi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2, RotateCcw, AlertTriangle } from 'lucide-react';
import { sbButunlayOchirish, sbKorzinkaOqish, sbKorzinkadanTiklash } from '../../api/supabase';
import { ARXIV_JADVAL, sbArxivButunlay, sbArxivdanTiklash } from '../../api/t2-arxiv';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

export const KORZINKA_KUN = 30;
type Qator = { id: number; nomi: string; jadval: string; kompaniya_id: number; ochirilgan_vaqt: string; ochirgan_id?: number | null };
const TUR_NOMI: Record<string, string> = {
  t2_loyiha: 'Loyiha', t2_obyekt: 'Obyekt', t2_shartnoma: 'Shartnoma', t2_kontragent: 'Kontragent', t2_aosr: 'AOSR qoralama',
  t2_akt: 'F2 qoralama', t2_shaxsiy_smeta: 'Smeta', t2_sklad_harakat: 'Sklad hujjati',
};
/** Avto-tozalanadigan turlar (migratsiya: t2_arxiv_yozuv). */
const AVTO = new Set(Object.keys(ARXIV_JADVAL));

/** Sof: nechta kun qoldi (0 dan kam emas); sana noto'g'ri bo'lsa null. */
export function qolganKun(ochirilgan: string | null | undefined, hozir = Date.now(), kun = KORZINKA_KUN): number | null {
  const ms = ochirilgan ? Date.parse(ochirilgan) : NaN;
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, kun - Math.floor((hozir - ms) / 86_400_000));
}

/** Sof: rejimga qarab qatorlar (men — faqat o'zim o'chirgan). */
export function korzinkaQatorlari(qatorlar: readonly Qator[], rejim: 'men' | 'kompaniya', uid: number | null): Qator[] {
  return rejim === 'kompaniya' ? [...qatorlar] : qatorlar.filter((q) => uid != null && q.ochirgan_id === uid);
}

export function KorzinkaBolimi({ rejim }: { rejim: 'men' | 'kompaniya' }) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const uid = k.foydalanuvchi?.id ?? null;
  const [qatorlar, setQatorlar] = useState<Qator[] | null>(null);
  const [xato, setXato] = useState('');
  const admin = k.superadmin || ['admin', 'superadmin'].includes((k.joriy?.rol ?? '').toLowerCase()) || ['admin', 'superadmin'].includes((k.joriy?.membershipRole ?? '').toLowerCase());

  const yukla = useCallback(async () => {
    if (!kid) return;
    setXato('');
    if (rejim === 'men' && !uid) { setQatorlar([]); return; }
    const r = await sbKorzinkaOqish(kid, rejim === 'men' ? uid : null);
    if (r.ok) setQatorlar((r.qatorlar ?? []) as Qator[]);
    else { setXato(r.error || t('O‘qilmadi')); setQatorlar([]); }
  }, [kid, rejim, uid]);
  useEffect(() => { setQatorlar(null); void yukla(); }, [yukla]);

  const korinadi = useMemo(() => korzinkaQatorlari(qatorlar ?? [], rejim, uid), [qatorlar, rejim, uid]);
  if (!kid) return <KompaniyaKerak nima="Korzinka" />;

  const tiklash = async (q: Qator) => {
    const tur = ARXIV_JADVAL[q.jadval];
    const r = tur ? await sbArxivdanTiklash(tur, q.id) : await sbKorzinkadanTiklash(q.jadval, q.id, q.nomi);
    if (!r || r.ok === false) { toast((r && (r.xabar || r.error)) || t('Tiklanmadi'), 'danger'); return; }
    toast(t('Muvaffaqiyatli tiklandi'), 'ok'); void yukla();
  };
  const ochirish = async (q: Qator) => {
    if (!(await tasdiqSora({ sarlavha: t('Butunlay o‘chirish'), matn: t('«{n}» butunlay o‘chirilsinmi? Tiklab bo‘lmaydi.', { n: q.nomi }), tasdiqMatni: t('Butunlay o‘chirish'), xavfli: true }))) return;
    const tur = ARXIV_JADVAL[q.jadval];
    const r = tur ? await sbArxivButunlay(tur, q.id) : await sbButunlayOchirish(q.jadval, q.id, q.nomi);
    if (!r || r.ok === false) { toast((r && (r.xabar || r.error)) || t('O‘chirilmadi'), 'danger'); return; }
    toast(t('Butunlay o‘chirildi'), 'ok'); void yukla();
  };

  return (
    <section className="fz-card" data-testid={`korzinka-${rejim}`} aria-label={t('Korzinka')}>
      <div className="fz-card__head"><div>
        <h3 className="fz-card__title">{rejim === 'men' ? t('Men o‘chirganlar') : t('Kompaniya korzinkasi')}</h3>
        <p className="fz-card__sub">{t('Korzinkadagi yozuv {n} kun saqlanadi, keyin avtomatik tozalanadi. Tiklash — istalgan paytda.', { n: KORZINKA_KUN })}</p>
      </div></div>
      {xato && <p role="alert" className="fz-note fz-note--danger m-4"><AlertTriangle aria-hidden="true" />{xato}</p>}
      {qatorlar == null && !xato && <div className="skel m-4 h-24 rounded-lg" aria-label={t('Yuklanmoqda…')} />}
      {qatorlar != null && korinadi.length === 0 && (
        <div className="flex flex-col items-center gap-2 p-8 text-text-mute"><Trash2 size={36} className="opacity-30" aria-hidden="true" /><p>{t('Korzinka bo‘sh')}</p></div>
      )}
      {korinadi.length > 0 && (
        <div className="overflow-x-auto">
          <table className="fz-table">
            <thead><tr><th>{t('Nomi')}</th><th>{t('Turi')}</th><th>{t('Qolgan muddat')}</th><th className="fz-c-num">{t('Amallar')}</th></tr></thead>
            <tbody>{korinadi.map((q) => {
              const kun = AVTO.has(q.jadval) ? qolganKun(q.ochirilgan_vaqt) : null;
              return (
                <tr key={`${q.jadval}-${q.id}`}>
                  <td className="font-medium text-text">{q.nomi || t('Nomsiz')}</td>
                  <td className="text-text-dim">{t(TUR_NOMI[q.jadval] ?? q.jadval)}</td>
                  <td className="text-text-dim">{kun == null ? t('qo‘lda') : t('{n} kun', { n: kun })}</td>
                  <td className="fz-c-num"><span className="inline-flex gap-1.5">
                    <button type="button" className="fz-btn fz-btn--sm" onClick={() => void tiklash(q)}><RotateCcw size={14} />{t('Tiklash')}</button>
                    {admin && rejim === 'kompaniya' && <button type="button" className="fz-btn fz-btn--danger fz-btn--sm" onClick={() => void ochirish(q)}><AlertTriangle size={14} />{t('Butunlay o‘chirish')}</button>}
                  </span></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {rejim === 'men' && <p className="px-4 pb-4 text-[12px] text-text-mute">{t('Obyekt, smeta va sklad hujjatlarini kim o‘chirgani yozilmaydi — ular Kompaniya korzinkasida.')}</p>}
    </section>
  );
}