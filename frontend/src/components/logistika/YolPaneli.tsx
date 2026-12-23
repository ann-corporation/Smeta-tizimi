/**
 * Jonli yo'l (Google): masofa, tirbandlik bilan vaqt, variantlar, pullik yo'lsiz / trassasiz. Faqat Google xaritasi ishlayotganda ko'rinadi.
 * Natija ko'rsatiladi, xolos — saqlanmaydi va keshlanmaydi. So'rov faqat `kalit` yoki tanlov o'zgarganda (xarajat).
 * Narx va bazadagi masofa bu yerdan OLINMAYDI.
 */
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { masofaMatni, vaqtSoniyadan } from '../../lib/logistika/masofa';
import { useGoogleXarita } from '../../lib/xarita/google';
import { polylineOch } from '../../lib/xarita/polyline';
import { yolSora, YOL_XATO, type YolNatija } from '../../lib/xarita/yol';
import type { Nuqta } from '../../lib/yuk-tashish/geo';

type Iz = Array<[number, number]>;

export default function YolPaneli({ nuqtalar, kalit, onYangila, onIz }: { nuqtalar: readonly Nuqta[]; kalit?: string; onYangila?: () => void; onIz: (iz: Iz | undefined, muqobil?: Iz[]) => void }) {
  const tayyor = useGoogleXarita() === 'tayyor';
  const [pullikYolsiz, setPullik] = useState(false);
  const [kattaYolsiz, setKatta] = useState(false);
  const [tanlov, setTanlov] = useState(0);
  const [urinish, setUrinish] = useState(0);
  const [r, setR] = useState<{ k: string; j: YolNatija } | null>(null);
  const iz = useRef(onIz); iz.current = onIz;
  const k = tayyor && nuqtalar.length >= 2 ? `${kalit ?? nuqtalar.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';')}|${+pullikYolsiz}${+kattaYolsiz}|${urinish}` : '';
  useEffect(() => {
    if (!k) return;
    let tirik = true;
    setTanlov(0);
    void yolSora({ nuqtalar: nuqtalar.map((p) => ({ lat: p.lat, lng: p.lng })), pullikYolsiz, katta_yolsiz: kattaYolsiz }).then((j) => { if (tirik) setR({ k, j }); });
    return () => { tirik = false; };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps -- k nuqtalar va tanlovni to'liq ifodalaydi
  const j = k && r?.k === k ? r.j : null;
  const tanlangan = j?.ok ? j.marshrutlar[tanlov] ?? j.marshrutlar[0] : null;
  const chiziq = tanlangan?.polyline;
  const boshqa = j?.ok ? j.marshrutlar.filter((m) => m !== tanlangan).map((m) => m.polyline).join(' ') : '';
  useEffect(() => {
    iz.current(chiziq ? polylineOch(chiziq) : undefined, chiziq && boshqa ? boshqa.split(' ').map(polylineOch) : undefined);
    return () => iz.current(undefined);
  }, [chiziq, boshqa]);
  if (!k) return null;
  const belgi = (matn: string, bor: boolean, qoy: (x: boolean) => void) => (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={bor} onChange={(e) => qoy(e.target.checked)} />{matn}</label>
  );
  return (
    <section aria-label={t('Yo‘l')} aria-live="polite" className="dz-karta flex flex-col gap-3">
      {!j && <p className="dz-izoh">{t('Yo‘l hisoblanmoqda…')}</p>}
      {j && !j.ok && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="dz-matn m-0 min-w-0 flex-1 basis-48">{t(YOL_XATO[j.code] ?? YOL_XATO.PROVAYDER)}</p>
          {j.code !== 'YOL_TOPILMADI' && j.code !== 'CHEGARA' && <button type="button" className="dz-btn dz-btn--kichik dz-btn--yumshoq" onClick={() => setUrinish((x) => x + 1)}>{t('Qayta urinish')}</button>}
        </div>
      )}
      {tanlangan && (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="m-0 flex flex-wrap items-baseline gap-x-2"><b className="dz-sarlavha">{vaqtSoniyadan(tanlangan.soniya)}</b><span className="dz-izoh">{masofaMatni(tanlangan.metr / 1000, 'yol')}</span></p>
            <p className="dz-izoh">{t('Hozirgi tirbandlik bilan')} · <span translate="no">{t('Google Maps')}</span></p>
          </div>
          {onYangila && <button type="button" className="dz-havola shrink-0" onClick={onYangila}>{t('Vaqtni yangilash')}</button>}
        </div>
      )}
      {j?.ok && j.marshrutlar.length > 1 && (
        <div role="group" aria-label={t('Yo‘l variantlari')} className="dz-chiplar">
          {j.marshrutlar.map((m, i) => (
            <button key={i} type="button" aria-pressed={i === tanlov} onClick={() => setTanlov(i)} className="dz-chip"><b>{vaqtSoniyadan(m.soniya)}</b> {masofaMatni(m.metr / 1000, 'yol')}</button>
          ))}
        </div>
      )}
      {(tanlangan || pullikYolsiz || kattaYolsiz) && <>
      <div className="flex flex-wrap items-center gap-x-5">
        {belgi(t('Pullik yo‘lsiz'), pullikYolsiz, setPullik)}
        {belgi(t('Katta trassasiz'), kattaYolsiz, setKatta)}
      </div>
      <p className="dz-izoh">{t('Yengil mashina yo‘li: yuk mashinasi cheklovlari hisobga olinmagan.')}</p>
      </>}
    </section>
  );
}
