/**
 * Buyurtmachi akt-sverkasi: yuborilgan aktlar va to'lovlar, ekranda va chop etishda (bepul, QURAI belgisi bilan). Buxgalteriya talab qilinmaydi.
 * Jami qoldiq «Bugun» bilan bir manbadan (t2_zakazchik_bugun_v1); tafsilot qatorlari t2_zakazchik_sverka_v1 dan.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { sverkaOl, type BugunObyekt, type SverkaJavob, type TaqdimHolat } from '../../api/t2-tomon';
import { ChopOyna } from '../loyihachi/ChopOyna';
import { nullJami } from './bugun-yordam';
import { PulHolatiKatak } from './PulHolati';
import { pulHolati } from './pul-holati';
import { pulsizJavob } from './pul-yopiq';
import { PulsizIzoh } from './tomon-ui';
import { TAQDIM_HOLAT_NOMI, oyMatn, pul, tugma } from './tomon-yordam';

/** `pulsiz` — ota sahifa a'zoda pul huquqi yo'qligini biladi (javob kelguncha ham noto'g'ri sabab ko'rinmasin). */
export function SverkaOyna({ kid, o, yop, pulsiz: otadan = false }: { kid: number; o: BugunObyekt; yop: () => void; pulsiz?: boolean }) {
  const [d, setD] = useState<SverkaJavob | null>(null);
  const [holat, setHolat] = useState<'yuklanmoqda' | 'bor' | 'yoq' | 'xato'>('yuklanmoqda');
  const [xato, setXato] = useState('');
  useEffect(() => {
    let faol = true;
    void sverkaOl(kid, o.aloqa_id, o.obyekt_id).then((r) => {
      if (!faol) return;
      if (r.ok) { setD(r.natija); setHolat('bor'); } else { setXato(r.error); setHolat(r.code === 'FUNKSIYA_YOQ' ? 'yoq' : 'xato'); }
    });
    return () => { faol = false; };
  }, [kid, o.aloqa_id, o.obyekt_id]);
  const pulsiz = otadan || pulsizJavob(d);
  const h = pulHolati(o);
  const aktJami = d?.aktlar ? nullJami(d.aktlar.map((a) => a.qqs_bilan)) : null;
  const qabulJami = d?.aktlar ? nullJami(d.aktlar.filter((a) => a.taqdim_holat === 'qabul').map((a) => a.qqs_bilan)) : null;
  const tolovJami = d?.tolovlar ? nullJami(d.tolovlar.map((x) => x.summa)) : null;
  return (
    <ChopOyna yorliq={t('Akt-sverka')} testId="akt-sverka" yop={yop}>
      <h2 style={{ fontSize: 16, fontWeight: 700 }}>{t('Akt-sverka (solishtirma dalolatnoma)')} · {bugunToshkent()}</h2>
      <p>{t('Pudratchi')}: <b>{d?.pudratchi.nom ?? o.qarshi_nom}</b>{d?.pudratchi.inn ? ` · ${t('STIR')} ${d.pudratchi.inn}` : ''}</p>
      {d?.buyurtmachi.nom && <p>{t('Buyurtmachi')}: <b>{d.buyurtmachi.nom}</b>{d.buyurtmachi.inn ? ` · ${t('STIR')} ${d.buyurtmachi.inn}` : ''}</p>}
      <p>{t('Shartnoma')}: {o.shartnoma_raqam ? `№ ${o.shartnoma_raqam}` : o.obyekt_nom}</p>
      <div style={{ margin: '8px 0' }}>{pulsiz ? <PulsizIzoh /> : <PulHolatiKatak o={o} testId="sverka-qoldiq" chop />}</div>
      {holat === 'yuklanmoqda' && <p role="status">{t('Yuklanmoqda…')}</p>}
      {holat === 'yoq' && <p data-testid="sverka-server-yoq">{t('Akt va to‘lov qatorlari serverda hali yoqilmagan (yangilanish kutilmoqda). Yuqoridagi jami hisob amalda.')}</p>}
      {holat === 'xato' && <p role="alert">{t(xato)}</p>}
      {d && (
        <>
          <h3 style={{ fontWeight: 700, marginTop: 12 }}>{t('Sizga yuborilgan aktlar (QQS bilan)')}</h3>
          {d.aktlar == null ? <p>{t('Pudratchi F2 ni sizga hali ochmagan.')}</p> : d.aktlar.length === 0 ? <p>{t('Sizga hali akt yuborilmagan.')}</p> : (
            <table><thead><tr><th>№</th><th>{t('Oy')}</th><th>{t('Obyekt')}</th><th>{t('Holat')}</th><th>{t('Summa')}</th></tr></thead>
              <tbody>
                {d.aktlar.map((a) => <tr key={a.akt_id}><td>{a.raqam ?? a.akt_id}</td><td>{oyMatn(a.oy)}</td><td>{a.obyekt_nom}</td><td>{a.taqdim_holat ? t(TAQDIM_HOLAT_NOMI[a.taqdim_holat as TaqdimHolat] ?? a.taqdim_holat) : '—'}</td><td>{pul(a.qqs_bilan)}</td></tr>)}
                {!pulsiz && <><tr><td colSpan={4}><b>{t('Jami yuborilgan')}</b></td><td><b>{pul(aktJami?.summa)}</b></td></tr>
                <tr><td colSpan={4}>{t('shundan siz qabul qilgan')}</td><td>{pul(qabulJami?.summa ?? 0)}</td></tr></>}
              </tbody></table>)}
          {!!d.forma3?.length && !h.asosQabul && (
            <><h3 style={{ fontWeight: 700, marginTop: 12 }}>{t('Forma-3')}</h3>
              <table><thead><tr><th>{t('Sana')}</th><th>{t('Summa')}</th></tr></thead>
                <tbody>{d.forma3.map((x, i) => <tr key={i}><td>{x.sana ?? '—'}</td><td>{pul(x.summa)}</td></tr>)}</tbody></table></>)}
          <h3 style={{ fontWeight: 700, marginTop: 12 }}>{t('To‘lovlar')}</h3>
          {d.tolovlar == null ? <p>{t('Pudratchi to‘lov holatini sizga ochmagan.')}</p> : d.tolovlar.length === 0 ? <p>{t('To‘lov yozuvi yo‘q')}</p> : (
            <table><thead><tr><th>{t('Sana')}</th><th>{t('Hujjat raqami')}</th><th>{t('Summa')}</th></tr></thead>
              <tbody>
                {d.tolovlar.map((x, i) => <tr key={i}><td>{x.sana ?? '—'}</td><td>{x.raqam ?? '—'}</td><td>{pul(x.summa)}</td></tr>)}
                {!pulsiz && <tr><td colSpan={2}><b>{t('Jami')}</b></td><td><b>{pul(tolovJami?.summa)}</b></td></tr>}
              </tbody></table>)}
          {!pulsiz && h.asos != null && qabulJami && h.asosQabul && (qabulJami.summa ?? 0) !== h.asos && (
            <p data-testid="sverka-farq">{t('Hisob asosi {a}, platformada qabul qilgan aktlaringiz jami {b}. Farq imzolangan Forma-3 yoki hali qabul belgisi qo‘yilmagan aktlar hisobidan bo‘lishi mumkin — qatorlarni solishtiring.', { a: pul(h.asos), b: pul(qabulJami.summa ?? 0) })}</p>)}
        </>
      )}
      <p style={{ marginTop: 24 }}>{t('Pudratchi')}: ______________ &nbsp;&nbsp; {t('Buyurtmachi')}: ______________</p>
    </ChopOyna>
  );
}

export function SverkaTugma({ kid, o, matn, pulsiz }: { kid: number; o: BugunObyekt; matn?: string; pulsiz?: boolean }) {
  const [ochiq, setOchiq] = useState(false);
  return (
    <>
      <button type="button" className={tugma} data-testid="sverka-tugma" onClick={() => setOchiq(true)}>{matn ?? t('Akt-sverka')}</button>
      {ochiq && <SverkaOyna kid={kid} o={o} pulsiz={pulsiz} yop={() => setOchiq(false)} />}
    </>
  );
}
