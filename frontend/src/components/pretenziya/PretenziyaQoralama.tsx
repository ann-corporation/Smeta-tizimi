/**
 * Kechikish sabablaridan pretenziya qoralamasi: tanlangan davrdagi yozilgan to'xtalishlar dalil bo'lib biriktiriladi (id bo'yicha).
 * O'zimiz va tabiat javobgar bo'lgan to'xtalishlar sukut bo'yicha OLINMAYDI. Qarshi tomon aniq bo'lsa oldindan tanlanadi. Hech narsa yuborilmaydi.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { toast } from '../../umumiy/ui/Toast';
import { JAVOBGARLAR, JAVOBGAR_NOMI, type Javobgar, type MProstoy } from '../../lib/quruvchi/maydon';
import { r3 } from '../../lib/quruvchi/umumiy';
import { pretenziyaManbaOl, pretenziyaYarat, type PretenziyaNatija } from '../../api/t2-pretenziya';
import { qarshiTomonlar, sukutJavobgar, yagonaQarshi, type ManbaShartnoma, type PretenziyaManba } from '../../lib/pretenziya/model';
import { toxtashMatni } from '../../lib/pretenziya/xat';
import { useAmalId } from '../shartnoma-liniya/useAmalId';
import { Maydon, kirish, tugma, xatoMatni } from './umumiy';

const CHEGARA = 200; // server bir amalda 200 tagacha dalil oladi

export function PretenziyaQoralama({ kompaniyaId, obyektId, obyektNom, toxtash }: { kompaniyaId: number; obyektId: number; obyektNom: string; /** Tanlangan davrdagi faol to'xtalishlar. */ toxtash: readonly MProstoy[] }) {
  const [ochiq, setOchiq] = useState(false);
  const [m, setM] = useState<PretenziyaNatija<PretenziyaManba> | null>(null);
  const [shId, setShId] = useState<number | null>(null);
  const [tomon, setTomon] = useState('');
  const [kim, setKim] = useState<readonly Javobgar[] | null>(null); // null — sukut (tomon roliga qarab)
  const [band, setBand] = useState(false);
  const [tayyor, setTayyor] = useState<{ id: number; shartnomaId: number } | null>(null);
  const op = useAmalId();
  const yozadi = useRuxsat('document.write'); // qoralama yozolmaydigan odamga tugma ham, so'rov ham yo'q
  const bor = useMemo(() => JAVOBGARLAR.filter((j) => toxtash.some((q) => q.javobgar === j)), [toxtash]);

  useEffect(() => {
    if (!ochiq) return undefined;
    let tirik = true; setM(null);
    void pretenziyaManbaOl(kompaniyaId, { obyektId }).then((r) => {
      if (!tirik) return;
      setM(r);
      if (r.ok && r.data.shartnomalar.length === 1) tanla(r.data.shartnomalar[0]);
    });
    return () => { tirik = false; };
  }, [ochiq, kompaniyaId, obyektId]);
  function tanla(s: ManbaShartnoma | null) { setShId(s?.id ?? null); setTomon(yagonaQarshi(s)?.nom ?? ''); setKim(null); }

  const shartnoma = m?.ok ? m.data.shartnomalar.find((s) => s.id === shId) ?? null : null;
  const rol = shartnoma?.tomonlar.find((x) => x.nom === tomon)?.rol ?? null;
  const tanlangan = kim ?? sukutJavobgar(bor, rol);
  const olinadi = toxtash.filter((q) => tanlangan.includes(q.javobgar));
  const yarat = async () => {
    if (!shartnoma || !tomon || !olinadi.length || olinadi.length > CHEGARA || band) return;
    const yuk = { shartnomaId: shartnoma.id, malumot: { yonalish: 'bizdan', mavzu: 'kechikish', tomon_nom: tomon, tomon_rol: rol, obyekt_id: obyektId, matn: toxtashMatni(olinadi, obyektNom) }, dalillar: olinadi.map((q) => ({ tur: 'prostoy' as const, id: q.id })) };
    setBand(true); const r = await pretenziyaYarat({ kompaniyaId, ...yuk, operationId: op(yuk) }); setBand(false);
    if (!r.ok || r.id == null) { toast(xatoMatni(r), 'danger'); return; }
    op.tozala(); setTayyor({ id: r.id, shartnomaId: shartnoma.id }); setOchiq(false); toast(t('Pretenziya qoralamasi saqlandi'), 'ok');
  };

  if (!yozadi) return null;
  if (tayyor) return <p className="m-0" data-testid="qoralama-tayyor">{t('Pretenziya qoralamasi saqlandi, to‘xtalishlar biriktirildi. Hech narsa yuborilmadi.')} <Link className="fz-btn inline-flex min-h-[44px] items-center" to={`/admin/shartnoma-liniya?shartnoma=${tayyor.shartnomaId}&pretenziya=${tayyor.id}`}>{t('Pretenziyani ochish')}</Link></p>;
  if (!ochiq) return <button type="button" className={tugma} disabled={toxtash.length === 0} onClick={() => setOchiq(true)}>{t('Pretenziya qoralamasi')}</button>;
  return (
    <section className="rounded-md border border-border p-2" aria-label={t('Pretenziya qoralamasi')} data-testid="pretenziya-qoralama">
      {!m && <div className="skel h-16 rounded-md" aria-busy="true" />}
      {m && !m.ok && <p role="alert" className="m-0">{xatoMatni(m)}</p>}
      {m?.ok && !m.data.yozish && <p className="m-0">{t('Pretenziya yozish uchun hujjat yozish huquqi kerak.')}</p>}
      {m?.ok && m.data.yozish && m.data.shartnomalar.length === 0 && <p className="m-0">{t('Obyekt shartnomaga bog‘lanmagan: pretenziya shartnoma bo‘yicha yoziladi.')} <Link className="text-accent underline" to="/admin/shartnoma-liniya">{t('Shartnomalarni ochish')}</Link></p>}
      {m?.ok && m.data.yozish && m.data.shartnomalar.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Maydon nom={t('Shartnoma')}><select className={kirish} value={shId ?? ''} onChange={(e) => tanla(m.data.shartnomalar.find((s) => s.id === Number(e.target.value)) ?? null)}>
            <option value="">{t('— tanlang —')}</option>{m.data.shartnomalar.map((s) => <option key={s.id} value={s.id}>№ {s.raqam}{s.nom ? ` · ${s.nom}` : ''}</option>)}</select></Maydon>
          <Maydon nom={t('Qarshi tomon')}><select className={kirish} value={tomon} disabled={!shartnoma} onChange={(e) => { setTomon(e.target.value); setKim(null); }}>
            <option value="">{t('— tanlang —')}</option>{qarshiTomonlar(shartnoma).map((x, i) => <option key={`${i}|${x.nom}`} value={x.nom}>{x.nom}{x.rol ? ` (${x.rol})` : ''}</option>)}</select></Maydon>
          <fieldset className="m-0 border-0 p-0 sm:col-span-2"><legend className="text-[12px] text-text-dim">{t('Kim javobgar bo‘lgan to‘xtalishlar biriktiriladi')}</legend>
            {bor.map((j) => { const q = toxtash.filter((x) => x.javobgar === j); return (
              <label key={j} className="mr-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2"><input type="checkbox" checked={tanlangan.includes(j)} onChange={(e) => setKim(e.target.checked ? [...tanlangan, j] : tanlangan.filter((x) => x !== j))} />
                {t(JAVOBGAR_NOMI[j])}: {t('{soat} soat', { soat: String(r3(q.reduce((s, x) => s + x.soat, 0))).replace('.', ',') })}, {t('{n} ta yozuv', { n: q.length })}</label>); })}</fieldset>
          {olinadi.length > CHEGARA && <p role="alert" className="m-0 text-danger sm:col-span-2">{t('Bir martada {n} tagacha yozuv biriktiriladi: davrni qisqartiring.', { n: CHEGARA })}</p>}
          {tomon && olinadi.length > 0 && <p className="m-0 break-words text-text-dim sm:col-span-2" lang="ru" data-testid="qoralama-matn">{toxtashMatni(olinadi, obyektNom)}</p>}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="button" className={`${tugma} fz-btn--primary`} disabled={band || !shartnoma || !tomon || olinadi.length === 0 || olinadi.length > CHEGARA} onClick={() => void yarat()}>{t('Qoralamani saqlash')} ({olinadi.length})</button>
            <button type="button" className={tugma} onClick={() => setOchiq(false)}>{t('Yopish')}</button></div>
        </div>)}
    </section>
  );
}
