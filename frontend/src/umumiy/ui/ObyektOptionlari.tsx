import { useEffect, useState } from 'react';
import { guruhYorligi, ierarxiyaOl, obyektGuruhla, type IerarxiyaManba, type ObyektLike } from '../../lib/obyekt-ierarxiya';
import { useKompaniya } from '../kontekst/KompaniyaKontekst';

/**
 * Obyekt <select> ichidagi variantlar — «Loyiha › Shartnoma» guruhlari (optgroup) bilan. Har qanday obyekt ro'yxati
 * shunchaki `{obyektlar.map(o => <option…>)}` o'rniga `<ObyektOptionlari obyektlar={obyektlar} />` yozadi.
 * `yordamchi` — sahifaning asosiy obyekti emas, forma ichidagi boshqa tanlov: qobiq (/q) uni yashirmaydi (qobiq-a.css data-obyekt-opt).
 * `qiymat` / `matn` — option qiymati id emas yoki yonida qo'shimcha yozuv bo'lsa. Kompaniya berilmasa — joriy kompaniya.
 * Ierarxiya o'qilmaguncha yoki o'qilmasa — oddiy ro'yxat (tanlov hech qachon bloklanmaydi).
 */
export function ObyektOptionlari<O extends ObyektLike & { kompaniya_id?: number | null }>(p: {
  obyektlar: readonly O[]; kompaniyaId?: number | null; yordamchi?: boolean; qiymat?: (o: O) => string | number; matn?: (o: O) => string;
}) {
  const belgi = p.yordamchi ? undefined : '';
  const k = useKompaniya();
  const kid = p.kompaniyaId ?? p.obyektlar.find((o) => o.kompaniya_id != null)?.kompaniya_id ?? k?.joriy?.id ?? null;
  const [m, setM] = useState<IerarxiyaManba | null>(null);
  useEffect(() => {
    if (kid == null) return;
    let faol = true;
    void ierarxiyaOl(kid).then((x) => { if (faol) setM(x); });
    return () => { faol = false; };
  }, [kid]);
  const variant = (o: O) => { const q = p.qiymat ? p.qiymat(o) : o.id; return <option key={q} value={q} data-obyekt-opt={belgi}>{p.matn ? p.matn(o) : o.nom}</option>; };
  if (!m) return <>{p.obyektlar.map(variant)}</>;
  return <>{obyektGuruhla(p.obyektlar, m).map((g) => (
    <optgroup key={g.kalit} label={guruhYorligi(g)}>{g.obyektlar.map(variant)}</optgroup>
  ))}</>;
}
