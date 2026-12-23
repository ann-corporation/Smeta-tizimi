import { useEffect, useState } from 'react';
import { guruhYorligi, ierarxiyaBoglariOl, ierarxiyaOl, obyektGuruhla, type IerarxiyaManba, type ObyektLike } from '../../lib/obyekt-ierarxiya';

/**
 * Obyekt <select> ichidagi variantlar — «Loyiha › Shartnoma» guruhlari (optgroup) bilan. Har qanday obyekt ro'yxati
 * shunchaki `{obyektlar.map(o => <option…>)}` o'rniga `<ObyektOptionlari obyektlar={obyektlar} />` yozadi.
 * `yordamchi` — sahifaning asosiy obyekti emas, forma ichidagi boshqa tanlov: qobiq (/q) uni yashirmaydi (qobiq-a.css data-obyekt-opt).
 * Ierarxiya o'qilmaguncha yoki o'qilmasa — oddiy ro'yxat (tanlov hech qachon bloklanmaydi).
 */
export function ObyektOptionlari<O extends ObyektLike & { kompaniya_id?: number | null }>(p: { obyektlar: readonly O[]; kompaniyaId?: number | null; yordamchi?: boolean }) {
  const belgi = p.yordamchi ? undefined : '';
  const kid = p.kompaniyaId ?? p.obyektlar.find((o) => o.kompaniya_id != null)?.kompaniya_id ?? null;
  /* Ro'yxat obyekt loyihasini bermasa — u faqat to'liq daraxtda bor; aks holda razdelsiz yengil o'qish yetarli. */
  const loyihaYoq = !!p.yordamchi && p.obyektlar.some((o) => o.loyiha_id === undefined);
  const [m, setM] = useState<IerarxiyaManba | null>(null);
  useEffect(() => {
    if (kid == null) return;
    let faol = true;
    void (loyihaYoq ? ierarxiyaOl : ierarxiyaBoglariOl)(kid).then((x) => { if (faol) setM(x); });
    return () => { faol = false; };
  }, [kid, loyihaYoq]);
  if (!m) return <>{p.obyektlar.map((o) => <option key={o.id} value={o.id} data-obyekt-opt={belgi}>{o.nom}</option>)}</>;
  return <>{obyektGuruhla(p.obyektlar, m).map((g) => (
    <optgroup key={g.kalit} label={guruhYorligi(g)}>
      {g.obyektlar.map((o) => <option key={o.id} value={o.id} data-obyekt-opt={belgi}>{o.nom}</option>)}
    </optgroup>
  ))}</>;
}
