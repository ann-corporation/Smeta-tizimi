/** Kompaniya bo'yicha javob muddati o'tgan yoki yaqin pretenziyalar (shartnoma sahifasi tepasida; `hammasi` — javob kutilayotgan hammasi, Hujjat aylanishida). Bunday pretenziya bo'lmasa yoki reestr yoqilmagan bo'lsa — hech narsa chiqmaydi; o'qib bo'lmasa — shunday deyiladi. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { pretenziyalarOl } from '../../api/t2-pretenziya';
import type { PretenziyaRoyxat } from '../../lib/pretenziya/model';
import { PretenziyaQatori } from './ShartnomaPretenziya';
import { usePretenziyaOqiy } from './umumiy';

export function PretenziyaMuddat({ kompaniyaId, yangila = 0, hammasi = false, onOch }: { kompaniyaId: number; /** O'zgarsa qayta o'qiladi. */ yangila?: number; hammasi?: boolean; onOch: (p: { shartnomaId: number; id: number }) => void }) {
  const [d, setD] = useState<PretenziyaRoyxat | null>(null);
  const [xato, setXato] = useState(false);
  const oqiy = usePretenziyaOqiy();
  useEffect(() => {
    if (!oqiy) { setD(null); setXato(false); return undefined; }
    let tirik = true;
    void pretenziyalarOl(kompaniyaId, null).then((r) => { if (!tirik) return; setD(r.ok ? r.data : null); setXato(!r.ok && !/FUNKSIYA_YOQ|PERMISSION_DENIED|42501|403/.test(`${r.code} ${r.error}`)); });
    return () => { tirik = false; };
  }, [kompaniyaId, yangila, oqiy]);
  const q = d?.qatorlar.filter((x) => hammasi || x.kechikkan || x.yaqin) ?? [];
  if (xato) return <p role="alert" className="m-0 text-[12px] text-warn" data-testid="pretenziya-muddat-xato">{t('Pretenziyalarning javob muddatlarini o‘qib bo‘lmadi.')}</p>;
  if (!d || q.length === 0) return null;
  return (
    <section className="fz-card border-warn/40 p-3 text-[12.5px]" aria-label={hammasi ? t('Javob kutilayotgan pretenziyalar') : t('Javob muddati yaqin pretenziyalar')} data-testid="pretenziya-muddat">
      <h2 className="m-0 mb-2 text-[13px] font-semibold">{hammasi ? t('Javob kutilayotgan pretenziyalar') : t('Javob muddati yaqin yoki o‘tgan pretenziyalar')} · {hammasi ? d.soni : q.length}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">{q.map((x) => <PretenziyaQatori key={x.id} q={x} summa={d.summaKorinadi} shartnomali onOch={() => onOch({ shartnomaId: x.shartnomaId, id: x.id })} />)}</ul>
      {hammasi && d.kesilgan && <p className="m-0 mt-2 text-warn">{t('{n} tasi ko‘rsatildi, jami {jami} ta.', { n: q.length, jami: d.soni })}</p>}
    </section>
  );
}
