/**
 * Buyurtmachi ko'zi bilan yuborilgan F-2 aktining qatorlari. Manba faqat mavjud o'qishlar: `taqdim` tafsiloti (hajm) va
 * qator izohlari. Smeta, oldingi va qoldiq hajm bu javobda yo'q — ular hisoblab chiqarilmaydi, yo'qligi aytiladi.
 * Narx/summa ustuni yo'q: javobdagi summa ustamasiz (ichki asos).
 */
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { taqdimTafsilotOl, type TaqdimTafsilot } from '../../api/t2-tomon';
import { t } from '../../i18n/til';
import { QatorIzohMuloqot, QatorIzohTugma } from './QatorIzohlari';
import { useQatorIzohlari } from './qator-izohlari-hook';
import { pul } from './tomon-yordam';
import { YuklashXatosi } from './YuklashXatosi';

const KORINADIGAN = 200;

export default function AktQatorlari({ kompaniyaId, taqdimId }: { kompaniyaId: number; taqdimId: number }) {
  const [d, setD] = useState<TaqdimTafsilot | null>(null);
  const [xato, setXato] = useState('');
  const [hammasi, setHammasi] = useState(false);
  const [ochiq, setOchiq] = useState<number | null>(null);
  const ol = useCallback(async () => {
    setXato('');
    const r = await taqdimTafsilotOl(kompaniyaId, taqdimId);
    if (r.ok) setD(r.natija); else setXato(r.error);
  }, [kompaniyaId, taqdimId]);
  useEffect(() => { setD(null); void ol(); }, [ol]);
  const q = d?.taqdim;
  const aktId = q && q.manba_jadval === 't2_akt' ? q.manba_id ?? null : null;
  const izoh = useQatorIzohlari(kompaniyaId, aktId, q?.aloqa_id);

  if (xato) return <YuklashXatosi xato={xato} qayta={() => void ol()} />;
  if (!d || !q) return <div className="skel h-24 rounded-xl" role="status" aria-label={t('Yuklanmoqda…')} />;
  const qatorlar = hammasi ? d.qatorlar : d.qatorlar.slice(0, KORINADIGAN);
  // Yangi server buyurtmachiga smeta/oldingi/qoldiq hajmni ham beradi (20270227100000); eski serverda ustunlar chizilmaydi.
  const toliq = d.qatorlar.some((x) => x.smeta_hajm !== undefined);
  return (
    <div className="sticky left-0 max-w-[calc(100vw-4.5rem)] space-y-2" data-testid="akt-qatorlari">
      {d.butunlik_ok === false && <p role="alert" className="fz-note fz-note--danger">{t('DIQQAT: yuborilgandan keyin hujjat qatorlari o‘zgargan (butunlik xeshi mos kelmaydi). Qaror chiqarishdan oldin yuboruvchidan aniqlang.')}</p>}
      {d.qatorlar.length === 0 ? <p className="text-[13px] text-text-mute">{t('Aktda qator yo‘q')}</p> : (
        <div className="fz-table-wrap max-h-96">
          <table className="fz-table sm:min-w-[560px]">
            <thead><tr><th className="max-sm:hidden">№</th><th className="max-sm:hidden">{t('Kod')}</th><th>{t('Nomi')}</th><th>{t('Birlik')}</th>{toliq && <><th className="fz-c-num">{t('Smeta hajmi')}</th><th className="fz-c-num">{t('Oldingi aktlar')}</th></>}<th className="fz-c-num">{t('Shu aktdagi hajm')}</th>{toliq && <th className="fz-c-num">{t('Qoldiq hajm')}</th>}{aktId != null && <th>{t('Izoh')}</th>}</tr></thead>
            <tbody>{qatorlar.map((x) => (
              <Fragment key={x.qator_id}>
                <tr><td className="tabular-nums text-text-mute max-sm:hidden">{x.tartib}</td><td className="fz-c-shifr max-sm:hidden">{x.kod}</td><td>{x.nom}</td><td className="fz-c-unit">{x.birlik}</td>
                  {toliq && <><td className="fz-c-num">{pul(x.smeta_hajm)}</td><td className="fz-c-num">{pul(x.oldingi_hajm)}</td></>}
                  <td className="fz-c-num">{pul(x.hajm)}</td>
                  {toliq && <td className="fz-c-num">{pul(x.qoldiq_hajm)}</td>}
                  {aktId != null && <td>{x.akt_qator_id != null && <QatorIzohTugma soni={izoh.ochiqSoni(x.akt_qator_id)} jami={(izoh.qator.get(x.akt_qator_id) ?? []).length} ochiq={ochiq === x.akt_qator_id} onClick={() => setOchiq(ochiq === x.akt_qator_id ? null : x.akt_qator_id!)} />}</td>}</tr>
                {aktId != null && x.akt_qator_id != null && ochiq === x.akt_qator_id && (
                  <tr><td colSpan={toliq ? 9 : 6} className="p-0"><QatorIzohMuloqot sabablar kompaniyaId={kompaniyaId} aloqaId={q.aloqa_id} aktQatorId={x.akt_qator_id} izohlar={izoh.qator.get(x.akt_qator_id) ?? []} ichkiMumkin={false} yangila={() => void izoh.yukla()} /></td></tr>)}
              </Fragment>))}</tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-text-mute">{t('Qatorlar')}: {d.qator_jami}. {!toliq && t('Smeta, oldingi va qoldiq hajm hozircha bu ko‘rinishda berilmaydi.')}
        {!hammasi && d.qatorlar.length > KORINADIGAN && <button type="button" className="ml-2 text-accent underline" onClick={() => setHammasi(true)}>{t('Hammasini ko‘rsatish')}</button>}</p>
      <Link to={`/admin/taqdimlar?id=${q.id}`} className="fz-btn fz-btn--sm fz-btn--primary">{t('Qabul qilish yoki qaytarish')}</Link>
    </div>
  );
}
