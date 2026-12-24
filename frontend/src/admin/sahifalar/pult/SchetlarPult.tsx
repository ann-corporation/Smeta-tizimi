import { useCallback, useEffect, useState } from 'react';
import { boshqaruvOqi, boshqaruvYoz } from '../../../api/t2-boshqaruv';
import { yangiOperationId } from '../../../api/supabase';
import { SCHET_HOLAT_NOMI, type Rekvizit, type Schet } from '../../../api/t2-schet';
import { aktFaylNomi, aktPdf, pdfYuklab, sanaRu, schetFaylNomi, schetPdf } from '../../../lib/schet/schet-hujjat';
import { matnSora, tasdiqSora } from '../../../umumiy/ui/Tasdiq';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';

const MAYDONLAR: Array<[Exclude<keyof Rekvizit, 'tayyor' | 'qqs_foiz' | 'narx_qqs_bilan'>, string]> = [['nom', 'Tashkilot nomi'], ['inn', 'STIR (INN)'], ['mfo', 'MFO'], ['hisob_raqam', 'Hisob raqam'], ['bank', 'Bank'], ['manzil', 'Manzil'], ['direktor', 'Direktor (F.I.Sh.)']];
const kir = 'rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] text-text outline-none focus:border-accent';
const tugma = 'fz-btn fz-btn--sm fz-btn--ghost';

/** Superadmin: «Schetlar» — bizning rekvizitlar (bitta joy) va mijoz schetlari; «Toʻlandi» tokenni mavjud superadmin yoʻli bilan kreditlaydi (takror bosish xavfsiz). */
export function SchetlarPult() {
  const [holat, setHolat] = useState('kutilmoqda');
  const [royxat, setRoyxat] = useState<Schet[]>([]);
  const [rek, setRek] = useState<Rekvizit | null>(null);
  const [forma, setForma] = useState<Partial<Rekvizit>>({});
  const [xato, setXato] = useState<string | null>(null);

  const yukla = useCallback(async () => {
    const [a, b] = await Promise.all([boshqaruvOqi<Schet[]>('schetlar', { holat }), boshqaruvOqi<Rekvizit>('rekvizit')]);
    if (a.ok) { setRoyxat(a.natija); setXato(null); } else setXato(a.error);
    if (b.ok) { setRek(b.natija); setForma(b.natija); }
  }, [holat]);
  useEffect(() => { void yukla(); }, [yukla]);

  const saqla = async () => {
    const r = await boshqaruvYoz('rekvizit_saqla', { ...forma, operation_id: yangiOperationId() });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };
  const qaror = async (s: Schet, q: 'tolandi' | 'bekor') => {
    let sabab: string | undefined;
    if (q === 'bekor') { const x = await matnSora({ matn: t('Bekor qilish sababi'), yorliq: t('Sabab'), majburiy: true, tasdiqMatni: t('Saqlash') }); if (!x?.trim()) return; sabab = x.trim(); }
    else if (!(await tasdiqSora({ matn: t('{r}: toʻlov kelganini tasdiqlaysizmi? {n} token kompaniya hisobiga yoziladi.', { r: s.raqam ?? `#${s.id}`, n: s.token }), tasdiqMatni: t('Toʻlandi') }))) return;
    const r = await boshqaruvYoz('schet_holat', { schet_id: s.id, qaror: q, sabab, operation_id: yangiOperationId() });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };
  const hujjat = async (s: Schet, akt: boolean) => { try { pdfYuklab(await (akt ? aktPdf(s) : schetPdf(s)), akt ? aktFaylNomi(s) : schetFaylNomi(s)); } catch { toast(t('PDF yaratib boʻlmadi'), 'danger'); } };

  return (
    <div className="space-y-4" data-testid="schetlar-pult">
      <section className="fz-card p-4" aria-label={t('Bizning rekvizitlar')}>
        <h3 className="mb-1 text-[14px] font-semibold text-text">{t('Bizning rekvizitlar (schet va aktda)')}</h3>
        {rek && !rek.tayyor && <p className="fz-note fz-note--warn mb-2">{t('Hamma maydonni toʻldiring — aks holda mijozlarga schet berilmaydi.')}</p>}
        <div className="grid gap-2 md:grid-cols-2">
          {MAYDONLAR.map(([k, nom]) => (
            <label key={k} className="text-[12px] text-text-dim">{t(nom)}
              <input className={`${kir} mt-1 w-full`} value={(forma[k] as string | null | undefined) ?? ''} onChange={(e) => setForma({ ...forma, [k]: e.target.value })} />
            </label>))}
          <label className="text-[12px] text-text-dim">{t('QQS stavkasi, %')}
            <input type="number" min={0} max={100} step="0.01" className={`${kir} mt-1 w-full`} value={forma.qqs_foiz ?? 12} onChange={(e) => setForma({ ...forma, qqs_foiz: e.target.value === '' ? null : Number(e.target.value) })} />
          </label>
          <label className="flex items-center gap-2 text-[12px] text-text-dim md:col-span-2">
            <input type="checkbox" checked={forma.narx_qqs_bilan === true} onChange={(e) => setForma({ ...forma, narx_qqs_bilan: e.target.checked })} />
            {t('Paket narxi QQS bilan (QQS narx ichida)')}
          </label>        </div>
        <button type="button" className="fz-btn fz-btn--primary mt-3" onClick={() => void saqla()}>{t('Saqlash')}</button>
      </section>
      <section className="fz-card p-4" aria-label={t('Schetlar')}>
        <div className="mb-2 flex items-center gap-2">
          <h3 className="text-[14px] font-semibold text-text">{t('Schetlar')}</h3>
          <select value={holat} onChange={(e) => setHolat(e.target.value)} aria-label={t('Holat')} className="rounded-lg border border-border bg-surface px-2 py-1 text-sm">
            <option value="">{t('Barchasi')}</option>
            {Object.entries(SCHET_HOLAT_NOMI).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
          </select>
        </div>
        {xato && <p role="alert" className="fz-note fz-note--danger">{xato}</p>}
        {royxat.length === 0 ? <p className="text-[12px] text-text-mute">{t('Schet yoʻq.')}</p> : (
          <div className="fz-table-wrap"><table className="fz-table">
            <thead><tr><th>{t('Schet')}</th><th>{t('Kompaniya')}</th><th className="fz-c-num">{t('Token')}</th><th className="fz-c-num">{t('Summa, soʻm')}</th><th>{t('Holat')}</th><th /></tr></thead>
            <tbody>{royxat.map((s) => (
              <tr key={s.id}>
                <td className="text-text-mute">{s.raqam} · {sanaRu(s.yaratildi)}</td>
                <td className="text-text">{s.kompaniya ?? s.kompaniya_id}<div className="text-[11px] text-text-mute">{s.mijoz.inn ? `STIR ${s.mijoz.inn}` : ''}</div></td>
                <td className="fz-c-num">{s.token}</td><td className="fz-c-num">{s.summa_som}</td>
                <td>{t(SCHET_HOLAT_NOMI[s.holat])}</td>
                <td className="whitespace-nowrap">
                  {s.holat === 'kutilmoqda' && <><button type="button" className={tugma} onClick={() => void qaror(s, 'tolandi')}>{t('Toʻlandi')}</button><button data-sorovli="" type="button" className={tugma} onClick={() => void qaror(s, 'bekor')}>{t('Bekor')}</button></>}
                  {s.holat !== 'bekor' && <button type="button" className={tugma} onClick={() => void hujjat(s, false)}>{t('Schet (PDF)')}</button>}
                  {s.holat === 'tolandi' && <button type="button" className={tugma} onClick={() => void hujjat(s, true)}>{t('Akt (PDF)')}</button>}
                </td>
              </tr>))}</tbody>
          </table></div>)}
      </section>
    </div>
  );
}
