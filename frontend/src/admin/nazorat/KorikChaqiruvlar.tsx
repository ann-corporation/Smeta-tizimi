/** Menga kelgan ko'rik chaqiruvlari (nazorat uyi, eng tepada): qaysi kuni, qayerga, kim chaqirdi. Javob - bitta tugma yoki boshqa kun taklifi. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { murojaatJavob } from '../../api/t2-tomon';
import type { MengaChaqiruv } from '../../api/t2-korik-chaqiruv';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { Bolim } from '../zakazchik/tomon-ui';
import { inp, sana } from '../zakazchik/tomon-yordam';

const kunMatni = (n: number) => (n < 0 ? t('sana o‘tdi') : n === 0 ? t('bugun') : n === 1 ? t('ertaga') : t('{n} kundan keyin', { n }));

function Qator({ kompaniyaId, x, yangila }: { kompaniyaId: number; x: MengaChaqiruv; yangila: () => void }) {
  const [boshqa, setBoshqa] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const javob = async (matn: string) => {
    setBand(true); const r = await murojaatJavob(kompaniyaId, x.id, matn); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Javob yuborildi'), 'ok'); yangila();
  };
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-[13px]" data-testid="korik-chaqiruv">
      <span className={`fz-chip ${x.qolgan_kun <= 1 && x.holat === 'ochiq' ? 'fz-chip--warn' : ''}`}>{sana(x.sana)} · {kunMatni(x.qolgan_kun)}</span>
      <Link to={`/admin/murojaatlar?id=${x.id}`} className="min-w-0 flex-1 basis-full break-words font-semibold hover:text-accent sm:basis-0">{x.sarlavha}</Link>
      <span className="text-text-dim">{[x.obyekt_nom, x.joy, x.kimdan].filter(Boolean).join(' · ')}</span>
      {x.holat === 'bajarildi' ? <span className="fz-chip">{t('Javobingiz')}: {x.javob}</span> : boshqa == null ? <span className="ml-auto flex gap-1">
        <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void javob(t('Boraman'))}>{t('Boraman')}</button>
        <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => setBoshqa('')}>{t('Boshqa kun')}</button></span>
        : <span className="ml-auto flex items-center gap-1"><input type="date" aria-label={t('Taklif qilingan kun')} min={bugunToshkent()} className={inp} value={boshqa} onChange={(e) => setBoshqa(e.target.value)} />
          <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || !boshqa} onClick={() => void javob(t('Shu kuni bora olmayman, {sana} kuni boraman', { sana: sana(boshqa) }))}>{t('Yuborish')}</button></span>}
    </li>
  );
}

export function KorikChaqiruvlar({ kompaniyaId, royxat, yangila }: { kompaniyaId: number; royxat: readonly MengaChaqiruv[] | undefined; yangila: () => void }) {
  if (!royxat?.length) return null;
  return <Bolim sarlavha="Ko‘rikka chaqiruvlar"><ul className="divide-y divide-border">{royxat.map((x) => <Qator key={x.id} kompaniyaId={kompaniyaId} x={x} yangila={yangila} />)}</ul></Bolim>;
}
