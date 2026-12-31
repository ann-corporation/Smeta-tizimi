/** Obyekt sahifasi (kabinet): shu obyekt bo'yicha pul holati, smeta/shartnoma farqi va akt-sverka — «Bugun» bilan bir manbadan. */
import { useEffect, useState } from 'react';
import { bugunOl, type BugunObyekt } from '../../api/t2-tomon';
import { PulHolatiKatak, SmetaShartnoma } from './PulHolati';
import { SverkaTugma } from './AktSverka';
import { pulsizJavob } from './pul-yopiq';
import { PulsizIzoh } from './tomon-ui';

export default function MijozXulosa({ kompaniyaId, aloqaId, obyektId }: { kompaniyaId: number; aloqaId: number; obyektId: number }) {
  const [d, setD] = useState<{ o: BugunObyekt; barchasi: BugunObyekt[]; pulsiz: boolean } | null>(null);
  useEffect(() => {
    let faol = true;
    setD(null);
    void (async () => {
      const r = await bugunOl(kompaniyaId);
      if (!faol || !r?.ok) return;
      const o = r.natija.obyektlar.find((x) => x.aloqa_id === aloqaId && x.obyekt_id === obyektId);
      if (o) setD({ o, barchasi: r.natija.obyektlar, pulsiz: pulsizJavob(r.natija) });
    })();
    return () => { faol = false; };
  }, [kompaniyaId, aloqaId, obyektId]);
  if (d?.pulsiz) return <div className="space-y-2" data-testid="mijoz-xulosa"><PulsizIzoh />{(d.o.f3 != null || d.o.tolangan != null) && <SverkaTugma kid={kompaniyaId} o={d.o} pulsiz />}</div>;
  if (!d || (d.o.f3 == null && d.o.tolangan == null && d.o.qarz == null && d.o.smeta == null)) return null;
  return (
    <div className="space-y-2" data-testid="mijoz-xulosa">
      <SmetaShartnoma o={d.o} barchasi={d.barchasi} />
      {(d.o.f3 != null || d.o.tolangan != null) && <><PulHolatiKatak o={d.o} /><SverkaTugma kid={kompaniyaId} o={d.o} /></>}
    </div>
  );
}
