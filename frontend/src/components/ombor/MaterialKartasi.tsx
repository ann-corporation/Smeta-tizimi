/** Material kartasi (ombor): harakatlar tarixi, tuzatish va storno. */
import { useCallback, useEffect, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { omborRoyxat, omborTarix, omborTuzat, type OmborGuruh, type OmborHarakat, type OmborTarix } from '../../api/t2-ombor';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { KirimStornoOyna, type StornoQator } from './KirimStorno';
import { omborXatoMatni } from './ombor-xato';

const n = (v: number | null | undefined) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 4 }));
const inp = 'h-[48px] w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] text-text';
/* ───────────── material kartasi: tarix + tuzatish ───────────── */
const TUZATILADI = new Set(['ombor_prixod_v1', 'ombor_chiqim_v1', 'ombor_prixod_sinxron_v1', 'c11_warehouse_receipt_v1', 'c11_warehouse_berdim_v1']);
export function MaterialKartasi({ kompaniyaId, skladId, guruh, yozishMumkin, obyektNomi, onYop, onO_zgardi }: { kompaniyaId: number; skladId: number; guruh: OmborGuruh; yozishMumkin: boolean; obyektNomi?: (id: number) => string; onYop: () => void; onO_zgardi: () => void }) {
  const [tarix, setTarix] = useState<OmborTarix | null>(null); const [xato, setXato] = useState<string | null>(null);
  const [tuzat, setTuzat] = useState<{ h: OmborHarakat; miqdor: string; sabab: string; op: string; band: boolean } | null>(null);
  const [storno, setStorno] = useState<StornoQator | null>(null);
  const { bog, menyu } = useKontekstMenyu();
  /* Chiqim qaysi obyektga berilgan - harakat ro'yxatidan (harakat izi yo'qolmasin). O'qilmasa belgi shunchaki chiqmaydi. */
  const [berildi, setBerildi] = useState<Map<number, number>>(new Map());
  useEffect(() => {
    let faol = true;
    void (async () => {
      try {
        const r = await omborRoyxat(kompaniyaId, skladId, { qidir: guruh.nomi }, 500, 0);
        if (!faol || !r.ok || !Array.isArray(r.qatorlar)) return;
        setBerildi(new Map(r.qatorlar.flatMap((h) => { const ob = (h as { obyekt_id?: number | null }).obyekt_id; return h.operatsiya !== 'prixod' && ob != null ? [[h.id, ob] as const] : []; })));
      } catch { /* belgisiz qoladi */ }
    })();
    return () => { faol = false; };
  }, [kompaniyaId, skladId, guruh]);
  const stornoMumkinmi = (h: OmborHarakat) => yozishMumkin && !h.teskari && h.operatsiya === 'prixod' && TUZATILADI.has(h.manba);
  const yukla = useCallback(async () => {
    const r = await omborTarix(kompaniyaId, skladId, guruh.kalit, guruh.birligi, 100);
    if (r.ok) setTarix(r); else setXato(omborXatoMatni(r.code));
  }, [kompaniyaId, skladId, guruh]);
  useEffect(() => { void yukla(); }, [yukla]);
  const yubor = async (bekorQil: boolean) => {
    if (!tuzat) return;
    if (!tuzat.sabab.trim() || (!bekorQil && !(Number(tuzat.miqdor.replace(',', '.')) > 0))) { setXato(t('Sabab va to‘g‘ri miqdorni yozing.')); return; }
    setTuzat({ ...tuzat, band: true }); setXato(null);
    const r = await omborTuzat(kompaniyaId, skladId, { harakat_id: tuzat.h.id, yangi: bekorQil ? null : { miqdor: tuzat.miqdor.replace(',', '.') }, sabab: tuzat.sabab.trim(), operation_id: tuzat.op });
    if (!r.ok) { setTuzat({ ...tuzat, band: false }); setXato(omborXatoMatni(r.code)); return; }
    toast(t('Tuzatildi'), 'ok'); setTuzat(null); await yukla(); onO_zgardi();
  };
  return <OpsOyna ochiq sarlavha={guruh.nomi} onYop={onYop} kenglik={720}>
    <p className="m-0 text-[13px] text-text-dim">{t('Ostatka')}: <b>{n(guruh.qoldiq)} {guruh.birligi}</b> · {t('Kirim')} {n(guruh.kirim)} · {t('Chiqim')} {n(guruh.chiqim)}{guruh.variantlar_soni > 1 && <> · {guruh.variantlar_soni} {t('xil yozilish bitta materialga jamlangan')}</>}</p>
    {xato && <p role="alert" className="m-0 mt-2 text-[13px] text-danger">{xato}</p>}
    <ul className="m-0 mt-3 list-none p-0">{(tarix?.qatorlar ?? []).map((h) => <li key={h.id} {...(stornoMumkinmi(h) ? bog(() => [{ nom: t('Storno'), xavfli: true, bos: () => setStorno({ id: h.id, nomi: h.nomi, izoh: h.izoh }) }, nusxaBandi(t('Nomni nusxalash'), h.nomi)], { nom: h.nomi }) : {})} className={`border-t border-border py-2 text-[13px] ${h.teskari ? 'opacity-50 line-through' : ''}`}>
      <div className="flex items-start justify-between gap-3"><span><b>{h.sana}</b> · {h.manba === 'ombor_tuzat_storno_v1' || h.manba === 'c11_warehouse_storno_v1' ? <span className="fz-stamp fz-stamp--danger mr-1">{t('Storno (bekor)')}</span> : null}{h.operatsiya === 'prixod' ? '+' : '−'}{n(h.obyomi)} {h.birligi}<br /><span className="text-text-dim">{h.nomi}{h.postavshik ? ` · ${h.postavshik}` : ''}{h.qabul_qiluvchi ? ` → ${h.qabul_qiluvchi}` : ''}{berildi.has(h.id) ? ` · ${t('Obyektga berildi')}: ${obyektNomi?.(berildi.get(h.id) as number) ?? `#${berildi.get(h.id)}`}` : ''}</span></span>
        {stornoMumkinmi(h) && <button type="button" className="fz-btn min-h-[40px] text-danger" onClick={() => setStorno({ id: h.id, nomi: h.nomi, izoh: h.izoh })}>{t('Storno')}</button>}
        {yozishMumkin && !h.teskari && TUZATILADI.has(h.manba) && <button type="button" className="fz-btn min-h-[40px]" onClick={() => setTuzat({ h, miqdor: String(h.obyomi), sabab: '', op: yangiOperationId(), band: false })}>{t('Tuzatish')}</button>}</div>
      {tuzat?.h.id === h.id && <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input aria-label={t('Yangi miqdor')} inputMode="decimal" value={tuzat.miqdor} onChange={(e) => setTuzat({ ...tuzat, miqdor: e.target.value })} className={inp} />
        <input aria-label={t('Sabab')} placeholder={t('Sabab (majburiy)')} value={tuzat.sabab} onChange={(e) => setTuzat({ ...tuzat, sabab: e.target.value })} className={inp} />
        <div className="flex gap-2"><button type="button" className="fz-btn fz-btn--primary min-h-[48px] flex-1 justify-center" disabled={tuzat.band} onClick={() => void yubor(false)}>{t('Saqlash')}</button>
          <button type="button" className="fz-btn min-h-[48px] flex-1 justify-center" disabled={tuzat.band} onClick={() => void yubor(true)}>{t('Bekor qilish')}</button></div></div>}</li>)}</ul>
    {menyu}
    {storno && <KirimStornoOyna kompaniyaId={kompaniyaId} skladId={skladId} qator={storno} onYop={() => setStorno(null)} onTayyor={() => { void yukla(); onO_zgardi(); }} />}
  </OpsOyna>;
}
