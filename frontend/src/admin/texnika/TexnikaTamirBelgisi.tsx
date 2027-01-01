/** Obyekt texnika jurnalida faqat o'qiladigan belgi: qaysi mashina ta'mirda (demak yo'q), va ta'mir kunida yozilgan reys. Yozish — mexanikning «TO va ta'mir» bo'limida. */
import { useEffect, useMemo, useState } from 'react';
import { Wrench } from 'lucide-react';
import { t } from '../../i18n/til';
import { tamirBandlik } from '../../api/t2-texnika-tamir';
import { bandmi, obyektdaToxtagan, type Bandlik } from '../../lib/texnika-tamir/model';
import { kun, mashinaNomi, tamirXatoMatni } from './texnika-tamir-umumiy';

export function TexnikaTamirBelgisi({ kompaniyaId, obyektId, dan, gacha, jurnal, ol = tamirBandlik }: {
  kompaniyaId: number; obyektId: number; dan: string; gacha: string; jurnal: ReadonlyArray<{ sana: string; mashinaId: number; mashina: string; raqam: string | null }>; ol?: typeof tamirBandlik;
}) {
  const [d, setD] = useState<{ qatorlar: Bandlik[] } | { xato: string } | null>(null);
  useEffect(() => {
    let faol = true; setD(null);
    void ol(kompaniyaId, dan, gacha).then((r) => { if (faol) setD(r.ok ? { qatorlar: r.qatorlar } : { xato: tamirXatoMatni(r) }); });
    return () => { faol = false; };
  }, [kompaniyaId, dan, gacha, ol]);
  const mashinalar = useMemo(() => new Set(jurnal.map((q) => q.mashinaId)), [jurnal]);
  if (!d) return null;
  if ('xato' in d) return <p className="mb-2 mt-0 text-[12px] text-text-mute" data-testid="tamir-nomalum">{t('Qaysi mashina ta’mirda ekani noma’lum: {x}', { x: d.xato })}</p>;
  const yoq = obyektdaToxtagan(d.qatorlar, obyektId, mashinalar, gacha);
  const zid = jurnal.filter((q) => d.qatorlar.some((b) => b.mashina_id === q.mashinaId && bandmi(b, q.sana)));
  if (!yoq.length && !zid.length) return null;
  return <div className="fz-note fz-note--warn mb-2" role="status" data-testid="tamir-belgi"><Wrench size={16} aria-hidden="true" /><div className="min-w-0">
    {yoq.length > 0 && <p className="m-0 text-[13px]"><b>{t('{s} holatiga ta’mirda, ishlamaydi', { s: kun(gacha) })}:</b> {yoq.map((b) => `${mashinaNomi(b)} (${t('{s} dan', { s: kun(b.dan) })})`).join(', ')}</p>}
    {zid.length > 0 && <p className="m-0 text-[12px]">{t('Ta’mirda deb yozilgan kunda reys ham bor, sanani tekshiring')}: {zid.map((q) => `${mashinaNomi({ nomi: q.mashina, davlat_raqami: q.raqam })} — ${kun(q.sana)}`).join(', ')}</p>}
  </div></div>;
}
