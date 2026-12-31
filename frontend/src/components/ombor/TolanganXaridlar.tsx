/**
 * «To'langan xaridlar»: buxgalter xato qo'yilgan «To'landi» belgisini qaytaradi (faqat belgi, pul yozuvi emas). Kelgan molni qaytarishdan oldin ham kerak:
 * to'langan xarid kirimi qaytarilmaydi. Ro'yxat faqat ochilganda o'qiladi (oxirgi 30 tasi, eskisi qidiruv bilan). Narx noma'lum bo'lsa «—» (0 emas).
 */
import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { t, raqamFormatla, sanaFormatla } from '../../i18n/til';
import { tolanganXaridlarOl, xaridTolovBekor, type TolanganXarid } from '../../api/t2-xarid-storno';
import { oqishRadMatni, SABAB_KAMIDA, tolovBekorRadMatni } from '../../lib/xarid-storno';
import { XaridQidir } from './XaridQidir';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';

const n = (v: number | null) => (v == null ? '—' : raqamFormatla(v, { maximumFractionDigits: 3 }));
const pul = (v: number | null) => (v == null ? '—' : raqamFormatla(v, { maximumFractionDigits: 2 }));

export function TolanganXaridlar({ kompaniyaId, yangilash, onOzgardi }: { kompaniyaId: number; yangilash: unknown; onOzgardi: () => void }) {
  const [ochiq, setOchiq] = useState(false);
  const [data, setData] = useState<{ xaridlar: TolanganXarid[]; jami: number } | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [izla, setIzla] = useState('');
  const [band, setBand] = useState(false);
  const yukla = useCallback(async () => {
    const r = await tolanganXaridlarOl(kompaniyaId, izla);
    if (r.ok) { setData(r); setXato(null); } else { setData(null); setXato(oqishRadMatni(r)); }
  }, [kompaniyaId, izla]);
  useEffect(() => { if (ochiq) void yukla(); }, [ochiq, yukla, yangilash]);
  const qaytar = async (x: TolanganXarid) => {
    const sabab = (await matnSora({ matn: (x.oyYopiq ? t('Diqqat: bu to‘lov belgisi qo‘yilgan oy yopilgan.') + ' ' : '') + t('To‘lov belgisi nega qaytariladi?'), majburiy: true }))?.trim();
    if (!sabab) return;
    if (sabab.length < SABAB_KAMIDA) { toast(t('Sababni yozing (kamida {n} belgi).', { n: SABAB_KAMIDA }), 'warn'); return; }
    setBand(true); const r = await xaridTolovBekor({ kompaniyaId, xaridId: x.id, sabab }); setBand(false);
    if (!r.ok) { toast(tolovBekorRadMatni(r), 'warn'); return; }
    toast(t('To‘lov belgisi qaytarildi: xarid yana «To‘lash» ro‘yxatida.'), 'ok'); void yukla(); onOzgardi();
  };
  return (
    <section className="space-y-2" aria-label={t('To‘langan xaridlar')} data-testid="tolangan-xaridlar">
      <button type="button" className="fz-btn fz-btn--ghost" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{ochiq ? <ChevronDown /> : <ChevronRight />}{t('To‘langan xaridlar')}</button>
      {ochiq && xato && <p className="fz-note fz-note--info m-0">{xato}</p>}
      {ochiq && !xato && !data && <p className="m-0 text-text-dim">{t('Yuklanmoqda…')}</p>}
      {ochiq && data && (izla !== '' || data.jami > data.xaridlar.length) && <XaridQidir onQidir={setIzla} />}
      {ochiq && data && data.xaridlar.length === 0 && <p className="m-0 text-text-dim">{izla ? t('Topilmadi.') : t('Hali to‘langan xarid yo‘q.')}</p>}
      {ochiq && data?.xaridlar.map((x) => (
        <div key={x.id} className="fz-card flex items-center gap-2 p-3" data-testid="tolangan-karta">
          <div className="min-w-0 flex-1">
            <div className="font-medium">{x.yetkazuvchi} <span className="font-normal">{t('{s} so‘m', { s: pul(x.summa) })}</span></div>
            <div className="text-[12px] text-text-dim">{x.nomi} {n(x.miqdor)} {x.birligi} · {x.obyekt ?? '—'}{x.tolandi ? ' · ' + sanaFormatla(x.tolandi) + (x.oyYopiq ? ' (' + t('oy yopilgan') + ')' : '') : ''}{x.qaytarilgan > 0 ? ' · ' + t('yetkazuvchiga qaytarilgan: {n} {b}', { n: n(x.qaytarilgan), b: x.birligi }) : x.keldi ? '' : ' · ' + t('hali kelmagan')}</div>
          </div>
          <button type="button" className="fz-btn text-danger" disabled={band} onClick={() => void qaytar(x)}><RotateCcw />{t('To‘lov belgisini qaytarish')}</button>
        </div>
      ))}
      {ochiq && data && data.jami > data.xaridlar.length && <p className="m-0 text-[12px] text-text-mute">{t('Oxirgi {n} tasi ko‘rsatildi (jami {j}).', { n: data.xaridlar.length, j: data.jami })}</p>}
    </section>
  );
}
