import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import {
  buxTannarxUlushli, buxUstamaHolatOl, buxUstamaTaqsimot, buxXato,
  type UlushliNatija, type UstamaHolat, type UstamaNatija,
} from '../../api/t2-bux-hisob';
import { ustamaHolatNom, ustamaHolatSinf, ustamaKalit, ustamaOraliqTogri, ustamaOylar, ustamaSababNom } from '../../lib/buxgalteriya/ustama';
import { Izoh, Son, XatoQator } from './umumiy';
import { kirit, td, th } from './yordamchi';

function HolatBelgi({ h, sabab }: { h: string; sabab?: string | null }) {
  return <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] ${ustamaHolatSinf(h)}`} title={sabab ? ustamaSababNom(sabab) : undefined}>{ustamaHolatNom(h)}</span>;
}

type Tur = 'taqsimot' | 'tannarx';

/**
 * Ustama taqsimoti (S3): 1) 2510 oyligi -> obyektlarga (Dt 2010 / Kt 2510, qoldiq 9420); 2) 2010 -> 9110 ulushli yopish.
 * Oqim: ko'rik (dry) -> tasdiqlash (accounting.approve). Tasdiqlash faqat AYNAN ko'rik qilingan oy/baza bilan yoqiladi. Noma'lum — tire + sabab (0 emas).
 */
export function UstamaTaqsimot({ kid, versiya, onOzgardi, tasdiqlaydi }: { kid: number; versiya: number; onOzgardi: () => void; tasdiqlaydi: boolean }) {
  const oylar = ustamaOylar();
  const [dan, setDan] = useState(oylar[0]);
  const [gacha, setGacha] = useState(oylar[0]);
  const [baza, setBaza] = useState<'' | '1' | '2'>('');
  const [holat, setHolat] = useState<UstamaHolat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [tur, setTur] = useState<Tur>('taqsimot');
  const [d, setD] = useState<UstamaNatija | null>(null);
  const [u, setU] = useState<UlushliNatija | null>(null);
  const [kalit, setKalit] = useState<string | null>(null);
  const oraliqOk = ustamaOraliqTogri(dan, gacha);
  const b: 1 | 2 | null = baza === '' ? null : (Number(baza) as 1 | 2);
  const joriy = ustamaKalit({ dan, gacha, baza: tur === 'taqsimot' ? b : null });

  const yukla = useCallback(async () => {
    const r = await buxUstamaHolatOl(kid);
    if (r.ok) setHolat(r.natija); else setXato(buxXato({ error: r.error }));
  }, [kid]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const almashtir = (x: Tur) => { setTur(x); setD(null); setU(null); setKalit(null); setXato(null); };
  const yur = async (dry: boolean) => {
    if (!oraliqOk) { setXato(t('Oraliq noto‘g‘ri: «dan» «gacha» dan keyin yoki 36 oydan ko‘p.')); return; }
    setBand(true);
    const op = yangiOperationId();
    const r = tur === 'taqsimot'
      ? await buxUstamaTaqsimot({ kompaniyaId: kid, dan, gacha, baza: b, dry, operationId: op })
      : await buxTannarxUlushli({ kompaniyaId: kid, dan, gacha, dry, operationId: op });
    setBand(false);
    if (!r.ok) { setXato(buxXato(r)); if (!dry) return; setD(null); setU(null); setKalit(null); return; }
    setXato(null);
    if (tur === 'taqsimot') setD(r as UstamaNatija); else setU(r as UlushliNatija);
    if (dry) { setKalit(joriy); return; }
    setKalit(null);
    toast(t('Yozildi: {n} ta provodka; yopiq oy o‘tkazildi: {y}', { n: r.yozildi ?? 0, y: r.yopiq_otkazildi ?? 0 }), 'ok');
    void yukla(); onOzgardi();
  };
  const tayyor = !!kalit && kalit === joriy && (tur === 'taqsimot' ? d?.dry : u?.dry);
  const yozish = tur === 'taqsimot' ? (d?.oylar ?? []).reduce((a, o) => a + o.farq_soni, 0) : (u?.oylar ?? []).reduce((a, o) => a + o.farq_soni, 0);

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} />
      <div className="fz-panel space-y-2 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <b>{t('Ustama taqsimoti va tannarx')}</b>
          <Izoh matn={t('1) Ustama (накладные, hisob 2510) oyligi obyektlarga baza ulushi bo‘yicha taqsimlanadi (Dt 2010 / Kt 2510, tiyingacha), qolgani 9420. 2) Tannarx: obyekt 2010 xarajati daromad / F-2 bajarilgan ulushiga ko‘ra 9110 ga o‘tadi. Avval ko‘rik, keyin tasdiqlash; qayta yurgizish faqat farqni yozadi, yopiq oy o‘tkaziladi. Baza va tannarx usuli — T: bosh buxgalter tasdiqlaydi.')} />
        </div>
        <div role="tablist" aria-label={t('Qadam')} className="flex gap-1">
          <button type="button" role="tab" aria-selected={tur === 'taqsimot'} className={`fz-btn ${tur === 'taqsimot' ? 'ring-1 ring-accent' : ''}`} onClick={() => almashtir('taqsimot')}>{t('1. Ustama taqsimoti')}</button>
          <button type="button" role="tab" aria-selected={tur === 'tannarx'} className={`fz-btn ${tur === 'tannarx' ? 'ring-1 ring-accent' : ''}`} onClick={() => almashtir('tannarx')}>{t('2. Ulushli tannarx (9110)')}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1">{t('Oydan')}
            <select aria-label={t('Oydan')} className={`${kirit} w-28`} value={dan} onChange={(e) => { setDan(e.target.value); setKalit(null); }}>{oylar.map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
          <label className="flex items-center gap-1">{t('Oygacha')}
            <select aria-label={t('Oygacha')} className={`${kirit} w-28`} value={gacha} onChange={(e) => { setGacha(e.target.value); setKalit(null); }}>{oylar.map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
          {tur === 'taqsimot' && (
            <label className="flex items-center gap-1">{t('Baza')}
              <select aria-label={t('Baza')} className={`${kirit} w-64`} value={baza} onChange={(e) => { setBaza(e.target.value as '' | '1' | '2'); setKalit(null); }}>
                <option value="">{t('Sozlamadagi baza')}{holat?.qoida.baza ? ` (${holat.qoida.baza})` : ''}</option>
                <option value="1">{t('1 — oyning to‘g‘ri xarajati (ustamasiz)')}</option>
                <option value="2">{t('2 — oyning daromadi (9010)')}</option>
              </select>
            </label>
          )}
          <button type="button" className="fz-btn" disabled={band || !oraliqOk} onClick={() => void yur(true)}>{t('Ko‘rik')}</button>
          {tasdiqlaydi
            ? <button type="button" className="fz-btn" disabled={band || !tayyor || yozish === 0} title={t('Faqat ko‘rik qilingan oy va baza bilan')} onClick={() => void yur(false)}>{t('Tasdiqlash va yozish')}</button>
            : <span className="text-[12px] text-text-mute">{t('Tasdiqlash uchun bosh buxgalter huquqi (accounting.approve) kerak.')}</span>}
        </div>
        {holat && tur === 'taqsimot' && !holat.qoida.yoqilgan && <p role="status" className="text-warn">{ustamaSababNom(holat.qoida.sabab ?? 'qoida_yoq')}</p>}
        {holat && tur === 'taqsimot' && <p className="text-text-mute">{t('NAK (ustama) xarajat qatorlari: {n}', { n: holat.nak_soni })}</p>}
        {holat && tur === 'tannarx' && !holat.tannarx.yoqilgan && <p role="status" className="text-warn">{t('Tannarx qoidasi (tannarx.yopish) yoki daromad qoidasi o‘chirilgan.')}</p>}
      </div>

      {tur === 'taqsimot' && d && (
        <div className="max-h-[70vh] overflow-auto space-y-3" role="status">
          <p className="text-[12px] text-text-mute">{d.dry ? t('Ko‘rik (jurnalga yozilmagan)') : t('Yozildi')} · {t('Yopiq oy o‘tkazildi: {n}', { n: d.yopiq_otkazildi ?? 0 })} · {t('Taqsimot farqi:')} <Son v={d.taqsimot_farq ?? null} /></p>
          {(d.oylar ?? []).map((o) => (
            <section key={o.oy} aria-label={o.oy} className="rounded border border-border/60 p-2">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[12.5px]">
                <b>{o.oy}</b> <HolatBelgi h={o.holat} sabab={o.sabab} />
                <span>{t('Ustama (2510):')} <Son v={o.pool} /></span>
                <span>{t('Baza jami:')} <Son v={o.baza} /></span>
                <span>{t('Taqsimlanadi:')} <Son v={o.taqsimot} /></span>
                <span>{t('Qoldiq (9420):')} <Son v={o.qoldiq} /></span>
              </div>
              {o.sabab && <p className="mb-1 text-[11.5px] text-text-mute">{ustamaSababNom(o.sabab)}</p>}
              {(o.qatorlar ?? []).length > 0 && (
                <table className="w-full min-w-[520px] text-[12.5px]" aria-label={t('Obyektlar bo‘yicha taqsimot')}>
                  <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Obyekt')}</th><th className={`${th} text-right`}>{t('Baza')}</th><th className={`${th} text-right`}>{t('Taqsimot')}</th><th className={`${th} text-right`}>{t('Avval yozilgan')}</th><th className={`${th} text-right`}>{t('Yoziladi (farq)')}</th></tr></thead>
                  <tbody>{(o.qatorlar ?? []).map((q) => (
                    <tr key={q.obyekt_id} className="border-t border-border/50"><td className={td}>#{q.obyekt_id}</td><td className={`${td} text-right`}><Son v={q.baza} /></td><td className={`${td} text-right`}><Son v={q.summa} /></td><td className={`${td} text-right`}><Son v={q.avval} /></td><td className={`${td} text-right`}><Son v={q.farq} qalin /></td></tr>
                  ))}</tbody>
                </table>
              )}
            </section>
          ))}
        </div>
      )}

      {tur === 'tannarx' && u && (
        <div className="max-h-[70vh] overflow-auto space-y-3" role="status">
          <p className="text-[12px] text-text-mute">{u.dry ? t('Ko‘rik (jurnalga yozilmagan)') : t('Yozildi')} · {t('Yopiq oy o‘tkazildi: {n}', { n: u.yopiq_otkazildi ?? 0 })} · {t('Tannarx farqi:')} <Son v={u.tannarx_farq ?? null} /> ({u.dt} / {u.kt})</p>
          {(u.oylar ?? []).map((o) => (
            <section key={o.oy} aria-label={o.oy} className="rounded border border-border/60 p-2">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[12.5px]"><b>{o.oy}</b> <HolatBelgi h={o.holat} />{o.baza_yoq_soni > 0 && <span className="text-warn">{t('F-2 bazasi yo‘q obyektlar: {n}', { n: o.baza_yoq_soni })}</span>}</div>
              {(o.qatorlar ?? []).length > 0 && (
                <table className="w-full min-w-[640px] text-[12.5px]" aria-label={t('Ulushli tannarx ko‘rigi')}>
                  <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Obyekt')}</th><th className={`${th} text-right`}>{t('Xarajat (2010)')}</th><th className={`${th} text-right`}>{t('Daromad')}</th><th className={`${th} text-right`}>{t('F-2 bajarilgan')}</th><th className={`${th} text-right`}>{t('Ulush')}</th><th className={`${th} text-right`}>{t('Tannarx (9110)')}</th><th className={`${th} text-right`}>{t('Yoziladi (farq)')}</th></tr></thead>
                  <tbody>{(o.qatorlar ?? []).map((q) => (
                    <tr key={q.obyekt_id} className="border-t border-border/50"><td className={td}>#{q.obyekt_id}</td><td className={`${td} text-right`}><Son v={q.xarajat} /></td><td className={`${td} text-right`}><Son v={q.daromad} /></td><td className={`${td} text-right`}><Son v={q.f2} /></td>
                      <td className={`${td} text-right`}>{q.ulush == null ? <span className="text-text-mute" title={q.sabab ? ustamaSababNom(q.sabab) : undefined}>—</span> : `${(q.ulush * 100).toFixed(2)}%`}</td>
                      <td className={`${td} text-right`}><Son v={q.summa} /></td><td className={`${td} text-right`}><Son v={q.farq} qalin /></td></tr>
                  ))}</tbody>
                </table>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
