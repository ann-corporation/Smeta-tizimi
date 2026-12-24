import { useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import TileMap from '../yuk/TileMap';
import { xaritaQamrov } from '../../lib/logistika/xarita';
import { togriKoordinata } from '../../lib/geo';

export type XaritaObyekt = { id: number; nom: string; lat: number | null; lng: number | null; loyiha_id?: number | null };

/** Kompaniya (yoki tanlangan loyiha) obyektlarini bitta xaritada ko'rsatadi.
 *  Koordinatasiz obyektlar xaritaga chiqmaydi - soni alohida aytiladi. */
export default function ObyektlarXaritasi(props: {
  obyektlar: XaritaObyekt[];
  loyihaNomi?: (id: number) => string | undefined;
  onOpen?: (o: XaritaObyekt) => void;
  onBelgila?: (o: XaritaObyekt) => void;
}) {
  const { joylangan, joysiz } = useMemo(() => {
    const j: XaritaObyekt[] = []; let s = 0;
    for (const o of props.obyektlar) {
      if (o.lat != null && o.lng != null && togriKoordinata(Number(o.lat), Number(o.lng))) j.push(o); else s++;
    }
    return { joylangan: j, joysiz: s };
  }, [props.obyektlar]);
  const qamrov = useMemo(() => xaritaQamrov(joylangan.map((o) => ({ lat: Number(o.lat), lng: Number(o.lng) })), 640, 360), [joylangan]);
  const belgilar = useMemo(() => joylangan.map((o) => ({ id: String(o.id), lat: Number(o.lat), lng: Number(o.lng), yorliq: o.nom, rang: 'joy' as const })), [joylangan]);
  const [tanlangan, setTanlangan] = useState<XaritaObyekt | null>(null);

  return (
    <div className="space-y-1.5">
      <p className="text-[12px] text-text-dim">
        {t('Xaritada')}: <b>{joylangan.length}</b>
        {joysiz > 0 && <> · <span className="text-warn">{t('lokatsiyasiz')}: {joysiz}</span></>}
      </p>
      <TileMap markaz={qamrov.markaz} zoom={qamrov.zoom} sigdir={15} balandlik={360} yorliq={t('Xaritada')} belgilar={belgilar} onBelgi={(id) => setTanlangan(joylangan.find((o) => String(o.id) === id) ?? null)} />
      {tanlangan && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-2 text-[13px]" aria-live="polite">
          <span className="min-w-0 flex-1 break-words"><b>{tanlangan.nom}</b>{tanlangan.loyiha_id != null && props.loyihaNomi?.(tanlangan.loyiha_id) && <span className="block text-text-dim">{props.loyihaNomi(tanlangan.loyiha_id)}</span>}</span>
          {props.onOpen && <button type="button" className="min-h-[44px] underline" onClick={() => props.onOpen!(tanlangan)}>{t('Ochish')}</button>}
          {props.onBelgila && <button type="button" className="min-h-[44px] underline" onClick={() => props.onBelgila!(tanlangan)}>{t('Joyini o‘zgartirish')}</button>}
        </div>
      )}
      {!joylangan.length && <p className="text-[11px] text-text-mute">{t('Hali birorta obyektning lokatsiyasi belgilanmagan. Obyektni tahrirlab, xaritadan joyini belgilang.')}</p>}
    </div>
  );
}
