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

export default function YolPaneli({ nuqtalar, kalit, onIz }: { nuqtalar: readonly Nuqta[]; kalit?: string; onIz: (iz: Array<[number, number]> | undefined) => void }) {
  const tayyor = useGoogleXarita() === 'tayyor';
  const [pullikYolsiz, setPullik] = useState(false);
  const [kattaYolsiz, setKatta] = useState(false);
  const [tanlov, setTanlov] = useState(0);
  const [r, setR] = useState<{ k: string; j: YolNatija } | null>(null);
  const iz = useRef(onIz); iz.current = onIz;
  const k = tayyor && nuqtalar.length >= 2 ? `${kalit ?? nuqtalar.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';')}|${+pullikYolsiz}${+kattaYolsiz}` : '';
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
  useEffect(() => { iz.current(chiziq ? polylineOch(chiziq) : undefined); return () => iz.current(undefined); }, [chiziq]);
  if (!k) return null;
  const tugma = (bosilgan: boolean) => `min-h-[44px] rounded-full border px-4 text-[13px] ${bosilgan ? 'border-accent bg-accent/10 font-semibold' : 'border-border'}`;
  return (
    <section aria-label={t('Yo‘l')} aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      {!j && <p className="m-0 text-[14px] text-text-mute">{t('Yo‘l hisoblanmoqda…')}</p>}
      {j && !j.ok && <p role="alert" className="m-0 text-[14px]">{t(YOL_XATO[j.code] ?? YOL_XATO.PROVAYDER)}</p>}
      {tanlangan && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="m-0 text-[24px] font-semibold leading-tight">{vaqtSoniyadan(tanlangan.soniya)}</p>
          <p className="m-0 text-[16px] text-text-mute">{masofaMatni(tanlangan.metr / 1000, 'yol')}</p>
          <p className="m-0 w-full text-[12px] text-text-mute">{t('Hozirgi tirbandlik bilan. Yengil mashina yo‘li: yuk mashinasi cheklovlari hisobga olinmagan.')} <span translate="no">{t('Google Maps')}</span></p>
        </div>
      )}
      {j?.ok && j.marshrutlar.length > 1 && (
        <div role="group" aria-label={t('Yo‘l variantlari')} className="flex flex-wrap gap-2">
          {j.marshrutlar.map((m, i) => <button key={i} type="button" aria-pressed={i === tanlov} onClick={() => setTanlov(i)} className={tugma(i === tanlov)}>{vaqtSoniyadan(m.soniya)} · {masofaMatni(m.metr / 1000, 'yol')}</button>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={pullikYolsiz} onClick={() => setPullik(!pullikYolsiz)} className={tugma(pullikYolsiz)}>{t('Pullik yo‘lsiz')}</button>
        <button type="button" aria-pressed={kattaYolsiz} onClick={() => setKatta(!kattaYolsiz)} className={tugma(kattaYolsiz)}>{t('Katta trassasiz')}</button>
      </div>
    </section>
  );
}
