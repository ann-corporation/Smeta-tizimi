/**
 * Sanoqdagi farqlar: dalolatnoma (namuna) va tuzatish QORALAMASI. Qoldiq faqat odam belgilab «Tasdiqlash» bosganda o'zgaradi;
 * har qatorning o'z operation_id si bor — qayta bosish ikkinchi yozuv yaratmaydi.
 */
import { useRef, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { omborYoz } from '../../api/t2-ombor';
import { yangiOperationId } from '../../api/supabase';
import { bugunToshkent } from '../../lib/aosr-sana';
import { farqDalolatnomasi, tuzatishIzohi, tuzatishQoralama } from '../../lib/ombor-prixod/sanoq-farq';
import type { SanoqQator } from '../../lib/maydon-bugun/model';
import { omborXatoMatni } from './ombor-xato';

const n = (x: number) => raqamFormatla(x, { maximumFractionDigits: 3 });

export function SanoqFarq({ kompaniyaId, skladId, skladNomi, qatorlar, onYozildi }: { kompaniyaId: number; skladId: number; skladNomi: string; qatorlar: SanoqQator[]; onYozildi: () => void }) {
  const [akt, setAkt] = useState<Uint8Array | null>(null);
  const [ochiq, setOchiq] = useState(false);
  const [olingan, setOlingan] = useState<Record<string, boolean>>({});
  const [natija, setNatija] = useState<Record<string, string>>({});
  const [band, setBand] = useState(false);
  const op = useRef<Record<string, string>>({});
  const taklif = tuzatishQoralama(qatorlar);
  if (!qatorlar.some((q) => q.farq != null && q.farq !== 0)) return null;
  const tanlangan = taklif.filter((x) => olingan[x.kalit] !== false && natija[x.kalit] !== 'ok');

  const tasdiqla = async () => {
    setBand(true);
    const sana = bugunToshkent();
    let yozildi = false;
    try {
      for (const x of tanlangan) {
        const kalit = `${x.kalit}|${x.operatsiya}|${x.miqdor}`;
        op.current[kalit] ??= yangiOperationId();
        const r = await omborYoz(kompaniyaId, skladId, { operatsiya: x.operatsiya, nomi: x.nom, birligi: x.birlik, miqdor: String(x.miqdor), sana, izoh: tuzatishIzohi(sana), operation_id: op.current[kalit] });
        yozildi ||= r.ok;
        setNatija((s) => ({ ...s, [x.kalit]: r.ok ? 'ok' : omborXatoMatni(r.code, r.xabar) }));
      }
    } finally { setBand(false); if (yozildi) onYozildi(); }
  };

  return <div className="flex flex-col gap-2 rounded-md border border-border p-2" data-testid="sanoq-farq">
    <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => setAkt(farqDalolatnomasi({ sklad: skladNomi, sana: bugunToshkent(), qatorlar }))}>{t('Farq dalolatnomasi (namuna)')}</button>
    {taklif.length > 0 && !ochiq && <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => setOchiq(true)}>{t('Qoldiqni sanoqqa moslash ({n} qator)', { n: taklif.length })}</button>}
    {ochiq && <>
      <p className="m-0 text-[12px] text-text-dim">{t('Tuzatish qoralamasi. Belgilangan qatorlar tasdiqlangandan keyingina qoldiq o‘zgaradi.')}</p>
      <ul className="flex flex-col gap-1">{taklif.map((x) => <li key={x.kalit} className="rounded-md border border-border p-2 text-[13px]">
        <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" checked={olingan[x.kalit] !== false} disabled={band || natija[x.kalit] === 'ok'} onChange={(e) => setOlingan((s) => ({ ...s, [x.kalit]: e.target.checked }))} />
          <span className="min-w-0 break-words">{x.nom}: <b>{x.operatsiya === 'chiqim' ? t('kamomad — chiqim') : t('ortiqcha — kirim')} {n(x.miqdor)} {x.birlik}</b></span></label>
        {natija[x.kalit] && <p role="status" className={`m-0 text-[12px] ${natija[x.kalit] === 'ok' ? 'text-ok' : 'text-danger'}`}>{natija[x.kalit] === 'ok' ? t('Yozildi') : natija[x.kalit]}</p>}
      </li>)}</ul>
      <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center" disabled={band || !tanlangan.length} onClick={() => void tasdiqla()}>{band ? t('Saqlanmoqda…') : t('Tasdiqlash va yozish')}</button>
    </>}
    {akt && <BepulKorish bytes={akt} sarlavha={t('Farq dalolatnomasi (namuna)')} onClose={() => setAkt(null)} />}
  </div>;
}
