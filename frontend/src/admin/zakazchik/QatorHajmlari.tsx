/**
 * Obyektning ishlari qatorma-qator: smeta hajmi, oldingi aktlar, joriy akt, pudratchi fakti va dalil havolalari. Narx/summa YO'Q.
 * Progress obyekt sahifasidagi bilan bir xil qoida (ishHolati) — serverda butun obyekt bo'yicha sanaladi. Ruxsat yo'q bo'lsa sababi yoziladi.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { hajmOl, type HajmJavob, type HajmQator } from '../../api/t2-tomon';
import { Bolim } from './tomon-ui';
import { oyMatn, pul, tugma } from './tomon-yordam';

function Dalil({ x }: { x: HajmQator }) {
  if (!x.aosr.length && !x.murojaat.length) return <span className="text-text-mute">—</span>;
  const nom = (turi: string) => (turi === 'predpisaniya' ? t('Predpisaniya') : turi === 'remark' ? t('Remark') : t('Murojaat'));
  return (
    <span className="flex flex-wrap gap-x-2">
      {x.aosr.map((id) => <Link key={`a${id}`} to={`/admin/taqdimlar?id=${id}`} className="text-accent underline">{t('АОСР')}</Link>)}
      {x.murojaat.map((m) => <Link key={m.id} to={`/admin/murojaatlar?id=${m.id}&yonalish=${m.meniki ? 'mendan' : 'menga'}`} className="text-accent underline">{nom(m.turi)}</Link>)}
    </span>
  );
}

export default function QatorHajmlari({ kompaniyaId, aloqaId, obyektId }: { kompaniyaId: number; aloqaId: number; obyektId: number }) {
  const [d, setD] = useState<HajmJavob | null>(null);
  const [xato, setXato] = useState<{ matn: string; yoq: boolean } | null>(null);
  const [band, setBand] = useState(false);
  const ol = useCallback(async (offset: number) => {
    setBand(true);
    const r = await hajmOl(kompaniyaId, aloqaId, obyektId, offset);
    setBand(false);
    if (!r.ok) { setXato({ matn: r.error, yoq: r.code === 'FUNKSIYA_YOQ' }); return; }
    setXato(null);
    setD((old) => (offset && old ? { ...r.natija, qatorlar: [...old.qatorlar, ...r.natija.qatorlar] } : r.natija));
  }, [kompaniyaId, aloqaId, obyektId]);
  useEffect(() => { setD(null); void ol(0); }, [ol]);

  return (
    <Bolim sarlavha="Ishlar: hajm va bajarilish">
      {xato ? (
        <p className="text-[13px] text-text-dim" data-testid="hajm-xato">{xato.yoq ? t('Qator hajmlari serverda hali yoqilmagan (yangilanish kutilmoqda).') : t(xato.matn)}
          {!xato.yoq && <button type="button" className="ml-2 text-accent underline" onClick={() => void ol(0)}>{t('Qayta urinish')}</button>}</p>
      ) : !d ? <div className="skel h-16 rounded-xl" role="status" aria-label={t('Yuklanmoqda…')} /> : (
        <div className="space-y-2" data-testid="qator-hajmlari">
          <p className="text-[13px]" data-testid="hajm-progress">
            {d.xulosa.boshlangan == null ? t('Bajarilish ko‘rinmaydi: pudratchi sizga fakt hajmlarini ochmagan.')
              : d.xulosa.tugagan == null ? t('{n} ta ishdan {b} tasi boshlangan (pudratchi hisoboti). Tugaganini bilish uchun smeta ochilmagan.', { n: d.xulosa.jami, b: d.xulosa.boshlangan })
                : t('{n} ta ishdan {b} tasi boshlangan, {g} tasi to‘liq bajarilgan (pudratchi hisoboti).', { n: d.xulosa.jami, b: d.xulosa.boshlangan, g: d.xulosa.tugagan })}
          </p>
          {!d.ruxsat.smeta && <p className="text-[12px] text-text-dim">{t('Smeta hajmi yopiq: pudratchi shartnoma ma’lumotini ochmagan.')}</p>}
          {!d.ruxsat.f2 ? <p className="text-[12px] text-text-dim">{t('Akt hajmlari yopiq: pudratchi F2 ni ochmagan.')}</p>
            : !d.joriy_akt ? <p className="text-[12px] text-text-dim">{t('Sizga hali akt yuborilmagan.')}</p>
              : <p className="text-[12px] text-text-dim">{t('Joriy akt')}: № {d.joriy_akt.raqam ?? d.joriy_akt.akt_id} ({oyMatn(d.joriy_akt.oy)})</p>}
          {d.qatorlar.length === 0 ? <p className="text-[13px] text-text-mute">{t('Smetada ish qatori yo‘q')}</p> : (
            <div className="fz-table-wrap max-h-[70vh]"><table className="fz-table sm:min-w-[760px]">
              <thead><tr><th>{t('Ish')}</th><th>{t('Birlik')}</th><th className="fz-c-num">{t('Smeta hajmi')}</th><th className="fz-c-num">{t('Oldingi aktlar')}</th><th className="fz-c-num">{t('Joriy akt')}</th><th className="fz-c-num">{t('Pudratchi fakti')}</th><th>{t('Dalil')}</th></tr></thead>
              <tbody>{d.qatorlar.map((x) => (
                <tr key={x.qator_id}><td>{x.nom}{(x.bolim || x.kod) && <span className="block text-[10px] text-text-mute">{[x.kod, x.bolim].filter(Boolean).join(' · ')}</span>}</td><td className="fz-c-unit">{x.birlik}</td>
                  <td className="fz-c-num">{pul(x.smeta_hajm)}</td><td className="fz-c-num">{pul(x.oldingi_hajm)}</td><td className="fz-c-num">{pul(x.joriy_hajm)}</td><td className="fz-c-num">{pul(x.fakt_hajm)}</td><td><Dalil x={x} /></td></tr>))}</tbody>
            </table></div>)}
          {d.qatorlar.length < d.xulosa.jami && <button type="button" className={tugma} disabled={band} onClick={() => void ol(d.qatorlar.length)}>{t('Yana ko‘rsatish')} ({d.qatorlar.length}/{d.xulosa.jami})</button>}
          <p className="text-[11px] text-text-mute">{t('АОСР oynasida foto va laboratoriya protokollari ochiladi. Qatorga biriktirilgan alohida foto buyurtmachiga hozircha berilmaydi.')}</p>
        </div>
      )}
    </Bolim>
  );
}
