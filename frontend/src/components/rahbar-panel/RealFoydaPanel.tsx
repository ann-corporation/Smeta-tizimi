/**
 * REAL FOYDA / ZARAR (NARX-DINAMIKA R1) — direktor pultidagi kichik panel.
 * Obyekt tanlanadi, narx manbasi tanlanadi (smeta · choraklik katalog · birja · ombor prixodi · faktura), ixtiyoriy hudud.
 * Hisob serverda (`t2_rahbar_pult_pnl_v1`; ustama jonli qayta hisoblanadi); bu yerda HISOB YO'Q.
 * Qoida: noma'lum — «—» (0 emas); QQS alohida; ustamali (asosiy) va ustamasiz (kichik) alohida.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import type { F2TasdiqRejimi } from '../../lib/f2-lifecycle-workflow';
import { SummaJuft } from '../../umumiy/ui/SummaJuft';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { usePnl, PNL_MANBALAR, type PnlManba, type PnlNatija } from '../../api/t2-rahbar-pnl';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

const MANBA_NOMI: Record<PnlManba, () => string> = {
  smeta: () => t('Smeta narxi (shartnoma)'),
  katalog: () => t('Choraklik katalog'),
  birja: () => t('Birja takliflari'),
  prixod: () => t('Ombor kirimi (prixod)'),
  faktura: () => t('Buxgalteriya fakturasi'),
};
const SABAB: Record<string, (rejim: F2TasdiqRejimi) => string> = {
  f2_yoq: (r) => f2Yorliq('yoq', r),
  smeta_yoq: () => t('Smeta yo‘q'),
  xarajat_toliq_emas: () => t('Xarajat to‘liq kiritilmagan'),
};

const Pul = ({ v, cl = '' }: { v: number | null | undefined; cl?: string }) =>
  v == null ? <span className="text-text-mute" title={t('Manba qiymati yo‘q')}>—</span> : <FmtN val={v} kasr={0} cl={cl} />;

export function PnlTanasi({ n }: { n: PnlNatija }) {
  const q = n.qamrov;
  const f2Rejim = useF2Rejim();
  const yoq = n.manba !== 'smeta' && n.joriy == null;
  return (
    <div className="grid gap-3 md:grid-cols-3" data-testid="pnl-tana">
      <div className="min-w-0">
        <div className="text-[12px] uppercase text-text-dim">{t('Shartnoma (smeta)')}</div>
        {n.smeta ? <SummaJuft paket={n.smeta} kichik kesimYoq /> : <span className="text-text-mute">—</span>}
      </div>
      <div className="min-w-0" data-testid="pnl-joriy">
        <div className="text-[12px] uppercase text-text-dim">{t('Joriy narxlarda')}</div>
        {n.joriy ? <SummaJuft paket={n.joriy} kichik kesimYoq /> : <span className="text-text-mute">—</span>}
        {n.farq && (
          <div className="mt-1 text-[13px] text-text-mute tabular-nums" data-testid="pnl-farq">
            {t('Farq, ustamali')}: <Pul v={n.farq.ustamali} /> · {t('ustamasiz')}: <Pul v={n.farq.ustamasiz} />
          </div>
        )}
        {yoq && <div className="mt-1 text-[13px] text-text-mute" role="status">{q?.manbaYoq ? t('Bu manba bazada hali yo‘q.') : t('Tanlangan manbada narx topilmadi — joriy qiymat noma’lum.')}</div>}
      </div>
      <div className="min-w-0" data-testid="pnl-foyda">
        <div className="text-[12px] uppercase text-text-dim">{t('Real foyda / zarar')}</div>
        <div className="text-[22px] font-semibold tabular-nums"><Pul v={n.foyda.ustamali} /> <span className="text-[12px] font-normal text-text-mute">{t('ustamali')}</span></div>
        <div className="text-[13px] text-text-mute tabular-nums">{t('ustamasiz')}: <Pul v={n.foyda.ustamasiz} /></div>
        <div className="mt-1 text-[13px] text-text-mute tabular-nums">
          {t('F2 yopilgan')}: <Pul v={n.f2?.ustamali} /> · {t('Xarajat')}: <Pul v={n.fakt.jami} />{n.fakt.mat.asos && <> ({t('material')}: {n.fakt.mat.asos === 'bux' ? t('buxgalteriya') : t('prixod')})</>}
          {n.foyda.sabab && <> · <span data-testid="pnl-sabab">{(SABAB[n.foyda.sabab] ?? (() => n.foyda.sabab ?? ''))(f2Rejim)}</span></>}
          {n.fakt.yetishmaydi.length > 0 && <> ({n.fakt.yetishmaydi.join(', ')})</>}
        </div>
      </div>
      <p className="md:col-span-3 text-[13px] tabular-nums" data-testid="pnl-mat">
        {t('Material')}: {t('buxgalteriya')} <Pul v={n.fakt.mat.buxgalteriya} /> | {t('prixod')} <Pul v={n.fakt.mat.prixod} /> | {t('farq')}{' '}
        <span data-testid="pnl-mat-farq" className={n.fakt.mat.farq != null && n.fakt.mat.farq !== 0 ? 'fz-chip fz-chip--warn' : ''}
          title={n.fakt.mat.farq != null && n.fakt.mat.farq !== 0 ? t('Buxgalteriya va prixod mos emas') : undefined}>
          {n.fakt.mat.farq != null && n.fakt.mat.farq !== 0 && <span aria-hidden="true">⚠ </span>}<Pul v={n.fakt.mat.farq} />
        </span>
        {n.fakt.mat.asos && <> · <span data-testid="pnl-mat-asos" className="text-text-mute">{t('foyda asosi')}: {n.fakt.mat.asos === 'bux' ? t('buxgalteriya') : t('prixod')}</span></>}
      </p>
      {q && n.manba !== 'smeta' && (
        <p className="md:col-span-3 text-[12px] text-text-mute tabular-nums" data-testid="pnl-qamrov">
          {t('Qamrov')}: {q.foizSumma == null ? '—' : `${q.foizSumma}%`}
          {q.narxsizSoni != null && <> · {t('narxi topilmagan qatorlar')}: {q.narxsizSoni}</>}
          {q.hududNomalum > 0 && <> · {t('hududi noma’lum narxlar')}: {q.hududNomalum}</>}
          {q.hududBoshqa > 0 && <> · {t('boshqa hudud (ishlatilmadi)')}: {q.hududBoshqa}</>}
          {q.ndsOtkazildi > 0 && <> · {t('QQS holati noma’lum/QQS bilan (ishlatilmadi)')}: {q.ndsOtkazildi}</>}
          {q.engEskiSana && <> · {t('eng eski narx')}: {q.engEskiSana}</>}
          {!q.toliq && q.foizSumma != null && <> · <strong>{t('qisman (taxminiy)')}</strong></>}
        </p>
      )}
    </div>
  );
}

export function RealFoydaPanel({ kompaniyaId }: { kompaniyaId: number }) {
  const { obyektlar } = useT2ObyektlarRoyxati(kompaniyaId);
  const [oid, setOid] = useState<number | null>(null);
  const [manba, setManba] = useState<PnlManba>('smeta');
  const [hudud, setHudud] = useState('');
  const tanlangan = oid ?? obyektlar[0]?.id ?? null;
  const q = usePnl({ kompaniyaId, obyektId: tanlangan, manba, hudud });
  return (
    <section className="karta flex flex-col gap-3 p-5" data-testid="real-foyda" aria-label={t('Real foyda / zarar')}>
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="text-[15px] font-semibold">{t('Real foyda / zarar')}</h2>
        <label className="flex flex-col text-[12px] text-text-dim">{t('Obyekt')}
          <select className="fz-input" value={tanlangan ?? ''} onChange={(e) => setOid(Number(e.target.value) || null)} data-testid="pnl-obyekt">
            <ObyektOptionlari yordamchi obyektlar={obyektlar} />
          </select>
        </label>
        <label className="flex flex-col text-[12px] text-text-dim">{t('Narx manbasi')}
          <select className="fz-input" value={manba} onChange={(e) => setManba(e.target.value as PnlManba)} data-testid="pnl-manba">
            {PNL_MANBALAR.map((m) => <option key={m} value={m}>{MANBA_NOMI[m]()}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-[12px] text-text-dim">{t('Hudud (shahar)')}
          <input className="fz-input" value={hudud} onChange={(e) => setHudud(e.target.value)} placeholder={t('obyekt hududi')} data-testid="pnl-hudud" />
        </label>
      </div>
      {tanlangan == null && <p className="text-[13px] text-text-mute">{t('Obyekt yo‘q')}</p>}
      {q.isLoading && <p className="text-[13px] text-text-mute" role="status">{t('Yuklanmoqda…')}</p>}
      {q.isError && <p role="alert" className="text-[13px] text-danger">{t('Real foyda/zarar yuklanmadi. Qayta urinib ko‘ring.')}</p>}
      {q.data && <PnlTanasi n={q.data} />}
    </section>
  );
}
