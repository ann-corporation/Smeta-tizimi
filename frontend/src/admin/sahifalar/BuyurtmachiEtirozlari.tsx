/**
 * BuyurtmachiEtirozlari - buyurtmachining F-2 QATORIGA yozgan e'tirozlari pudratchi ekranida: qator nomi, bir bosishda javob,
 * tuzatish joyiga havola. Yozish mavjud yo'l bilan (t2_izoh); tasdiqlangan akt o'zgarmaydi.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { qatorIzohYoz } from '../../api/t2-tomon';
import { useQatorIzohlari } from '../zakazchik/qator-izohlari-hook';
import { useYuborilganTaqdim } from '../zakazchik/taqdim-holat-hook';
import { QatorIzohMuloqot } from '../zakazchik/QatorIzohlari';
import { TAQDIM_MANBA_JADVAL } from '../../lib/hujjat-dvigatel';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

type Props = {
  kompaniyaId: number; obyektId: number; oy: string; aktId: number;
  qatorlar: ReadonlyArray<{ akt_qator_id: number; qator_id: number; nom: string | null }>;
};

export function BuyurtmachiEtirozlari({ kompaniyaId, obyektId, oy, aktId, qatorlar }: Props) {
  const { taqdim } = useYuborilganTaqdim(kompaniyaId, TAQDIM_MANBA_JADVAL.f2, aktId);
  const { qator, xato, yukla } = useQatorIzohlari(kompaniyaId, aktId, null);
  const [ochiq, setOchiq] = useState<number | null>(null);
  const [band, setBand] = useState(false);

  const etirozli = [...qator.entries()]
    .map(([id, izohlar]) => ({ id, izohlar, faol: izohlar.filter((i) => i.holat === 'faol' && !i.meniki && !i.ichki) }))
    .filter((x) => x.faol.length > 0);
  const umumiy = taqdim?.holat === 'tuzatish' || taqdim?.holat === 'rad' ? taqdim.qaror_izoh : null;
  if (xato) return <p className="mt-2 text-[12px] text-warn" role="status">{t('Buyurtmachi e’tirozlari o‘qilmadi.')}</p>;
  if (!etirozli.length && !umumiy) return null;

  const tezJavob = async (aktQatorId: number, otaIzohId: number) => {
    if (!taqdim) return;
    setBand(true);
    const r = await qatorIzohYoz(kompaniyaId, { aloqaId: taqdim.aloqa_id, aktQatorId, matn: 'Исправлено, просим проверить повторно.', otaIzohId });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Javob yuborildi'), 'ok');
    void yukla();
  };

  return (
    <section className="mt-2 rounded-lg border border-warn/50 px-2.5 py-1.5 text-[13px]" data-testid="buyurtmachi-etirozlari" aria-label={t('Buyurtmachi e’tirozlari')}>
      <h4 className="font-medium">{t('Buyurtmachi e’tirozlari')}{etirozli.length ? ` — ${etirozli.length}` : ''}</h4>
      {umumiy && <p className="whitespace-pre-wrap text-text-dim">{umumiy}</p>}
      <ul className="divide-y divide-border">
        {etirozli.map(({ id, izohlar, faol }) => {
          const q = qatorlar.find((x) => x.akt_qator_id === id);
          const oxirgi = faol[faol.length - 1];
          return (
            <li key={id} className="py-1.5" data-testid="etiroz-qator">
              <div className="break-words font-medium">{q?.nom ?? t('Akt qatori')}</div>
              <div className="whitespace-pre-wrap text-text-dim">{oxirgi.matn}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {taqdim && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void tezJavob(id, oxirgi.id)}>{t('«Tuzatildi» deb javob berish')}</button>}
                <button type="button" className="fz-btn fz-btn--sm" aria-expanded={ochiq === id} onClick={() => setOchiq(ochiq === id ? null : id)}>{t('Javob yozish')}</button>
                {q && <>
                  <Link className="text-accent underline" to={`/admin/fakt?obyekt=${obyektId}&q=${encodeURIComponent(q.nom ?? '')}`}>{t('Faktni ochish')}</Link>
                  <Link className="text-accent underline" to={`/admin/aosr?obyekt=${obyektId}&oy=${oy}&qator=${q.qator_id}&taklif=1`}>{t('AOSR')}</Link>
                </>}
              </div>
              {ochiq === id && (taqdim
                ? <QatorIzohMuloqot kompaniyaId={kompaniyaId} aloqaId={taqdim.aloqa_id} aktQatorId={id} izohlar={izohlar} ichkiMumkin yangila={() => void yukla()} />
                : <p className="text-[12px] text-warn">{t('Bu akt buyurtmachiga yuborilmagan — javob yozib bo‘lmaydi.')}</p>)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
