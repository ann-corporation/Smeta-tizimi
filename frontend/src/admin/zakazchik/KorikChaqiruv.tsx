/**
 * KorikChaqiruv.tsx - qoralama АОСР yonidagi «Ko'rikka chaqirish»: kim, qaysi kuni, qayerda. Buyurtmachi tayinlagan texnadzorga chaqiruv o'zi boradi.
 * Oyna ochilganda shu aktning oldingi chaqiruvlari va javoblari ham ko'rinadi (reestrda har qator uchun alohida so'rov yo'q).
 */
import { useRef, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { aloqalarOl, type Aloqa } from '../../api/t2-tomon';
import { aosrChaqiruvlarOl, chaqiriladimi, korikkaChaqir, type AosrChaqiruv } from '../../api/t2-korik-chaqiruv';
import { bugunToshkent } from '../../lib/aosr-sana';
import { t } from '../../i18n/til';
import { inp, rolMatni, sana as sanaMatni, tugma, tugmaAsosiy } from './tomon-yordam';

export function KorikChaqiruv({ kompaniyaId, aosrId }: { kompaniyaId: number; aosrId: number }) {
  const [ochiq, setOchiq] = useState(false);
  const [aloqalar, setAloqalar] = useState<Aloqa[] | null>(null);
  const [oldingi, setOldingi] = useState<AosrChaqiruv[]>([]);
  const [tanlov, setTanlov] = useState<number[]>([]);
  const [kun, setKun] = useState('');
  const [joy, setJoy] = useState('');
  const [band, setBand] = useState(false);
  const urinish = useRef({ iz: '', id: '' });
  const routerBor = useInRouterContext();

  const och = async () => {
    setOchiq(true); setAloqalar(null);
    const [a, c] = await Promise.all([aloqalarOl(kompaniyaId), aosrChaqiruvlarOl(kompaniyaId, aosrId)]);
    if (!a.ok) { toast(a.error, 'danger'); setOchiq(false); return; }
    const mos = a.natija.filter((x) => x.holat === 'faol' && chaqiriladimi(x.qarshi_rol));
    setAloqalar(mos); setTanlov(mos.length === 1 ? [mos[0].id] : []);
    setOldingi(c.ok && Array.isArray(c.natija?.chaqiruvlar) ? c.natija.chaqiruvlar : []);
  };
  const yubor = async () => {
    /* Bir xil so'rov qayta bosilsa (tarmoq uzildi) o'sha operation_id: ikkinchi chaqiruv yozilmaydi. */
    const iz = JSON.stringify([tanlov, kun, joy]);
    if (urinish.current.iz !== iz) urinish.current = { iz, id: yangiOperationId() };
    setBand(true); const r = await korikkaChaqir(kompaniyaId, { aosrId, aloqaIdlar: tanlov, sana: kun, joy, operationId: urinish.current.id }); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    urinish.current = { iz: '', id: '' };
    toast(t('Ko‘rikka chaqiruv yuborildi: {sana}', { sana: sanaMatni(r.natija.sana) }), 'ok'); setOchiq(false);
  };
  const almashadi = oldingi.some((x) => x.holat !== 'yopildi' && tanlov.includes(x.aloqa_id));

  return (
    <span className="relative inline-flex">
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => void och()} data-testid="korikka-chaqir"><CalendarClock size={13} />{t('Ko‘rikka chaqirish')}</button>
      {ochiq && (
        <div role="dialog" aria-label={t('Ko‘rikka chaqirish')} className="absolute right-0 top-full z-30 mt-1 w-80 space-y-2 rounded-lg border border-border bg-surface p-3 text-left shadow-xl">
          {oldingi.length > 0 && (
            <ul className="space-y-1 text-xs" data-testid="chaqiruv-oldingi">
              {oldingi.slice(0, 4).map((x) => (
                <li key={x.id}><b>{sanaMatni(x.sana)}</b> · {x.kimga} · <span className={x.otgan ? 'text-warn' : 'text-text-dim'}>
                  {x.holat === 'yopildi' ? t('ko‘rik yopildi') : x.javob ? `${t('Javob')}: ${x.javob}` : x.otgan ? t('sana o‘tdi, javob kelmadi') : t('javob kutilmoqda')}</span></li>))}
            </ul>)}
          {aloqalar == null ? <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p> : aloqalar.length === 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-text-dim">{t('Chaqirib bo‘lmaydi: buyurtmachi yoki nazorat bilan faol aloqa yo‘q.')}</p>
              {routerBor && <Link to="/admin/aloqalar" className={`${tugmaAsosiy} inline-block no-underline`}>{t('Tomonlar aloqasi')}</Link>}
            </div>
          ) : <>
            <fieldset className="space-y-1 text-xs"><legend className="text-text-dim">{t('Kimni chaqirasiz')}</legend>
              {aloqalar.map((a) => (
                <label key={a.id} className="flex items-center gap-1.5"><input type="checkbox" checked={tanlov.includes(a.id)} onChange={(e) => setTanlov(e.target.checked ? [...tanlov, a.id] : tanlov.filter((x) => x !== a.id))} />
                  {a.qarshi_nom} ({rolMatni(a.qarshi_rol)})</label>))}
            </fieldset>
            <label className="block text-xs text-text-dim">{t('Ko‘rik kuni')}<input type="date" min={bugunToshkent()} className={`${inp} mt-1 block w-full`} value={kun} onChange={(e) => setKun(e.target.value)} /></label>
            <label className="block text-xs text-text-dim">{t('Soat va joy')}<input className={`${inp} mt-1 block w-full`} maxLength={200} value={joy} onChange={(e) => setJoy(e.target.value)} placeholder={t('masalan: 10:00, 2-qavat, A-B o‘qlari')} /></label>
            {almashadi && <p className="text-[11px] text-warn">{t('Oldingi chaqiruv o‘rniga yangi sana qoladi.')}</p>}
            <p className="text-[11px] text-text-dim">{t('Chaqiruv aktni yubormaydi: ko‘rikdan keyin aktni alohida yuborasiz.')}</p>
          </>}
          <div className="flex justify-end gap-2">
            <button type="button" className={tugma} onClick={() => setOchiq(false)}>{t('Yopish')}</button>
            {!!aloqalar?.length && <button type="button" className={tugmaAsosiy} disabled={band || !tanlov.length || !kun} onClick={() => void yubor()}>{t('Chaqirish')}</button>}
          </div>
        </div>)}
    </span>
  );
}
