/** Kompaniya bo'yicha javob muddati o'tgan yoki yaqin pretenziyalar (shartnoma sahifasi tepasida). Bunday pretenziya bo'lmasa yoki reestr yoqilmagan bo'lsa — hech narsa chiqmaydi; o'qib bo'lmasa — shunday deyiladi. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { pretenziyalarOl } from '../../api/t2-pretenziya';
import type { PretenziyaRoyxat } from '../../lib/pretenziya/model';
import { PretenziyaQatori } from './ShartnomaPretenziya';

export function PretenziyaMuddat({ kompaniyaId, yangila, onOch }: { kompaniyaId: number; /** O'zgarsa qayta o'qiladi. */ yangila: number; onOch: (p: { shartnomaId: number; id: number }) => void }) {
  const [d, setD] = useState<PretenziyaRoyxat | null>(null);
  const [xato, setXato] = useState(false);
  useEffect(() => {
    let tirik = true;
    void pretenziyalarOl(kompaniyaId, null).then((r) => { if (!tirik) return; setD(r.ok ? r.data : null); setXato(!r.ok && !/FUNKSIYA_YOQ|PERMISSION_DENIED|42501|403/.test(`${r.code} ${r.error}`)); });
    return () => { tirik = false; };
  }, [kompaniyaId, yangila]);
  const q = d?.qatorlar.filter((x) => x.kechikkan || x.yaqin) ?? [];
  if (xato) return <p role="alert" className="m-0 text-[12px] text-warn" data-testid="pretenziya-muddat-xato">{t('Pretenziyalarning javob muddatlarini o‘qib bo‘lmadi.')}</p>;
  if (!d || q.length === 0) return null;
  return (
    <section className="fz-card border-warn/40 p-3 text-[12.5px]" aria-label={t('Javob muddati yaqin pretenziyalar')} data-testid="pretenziya-muddat">
      <h2 className="m-0 mb-2 text-[13px] font-semibold">{t('Javob muddati yaqin yoki o‘tgan pretenziyalar')} · {q.length}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">{q.map((x) => <PretenziyaQatori key={x.id} q={x} summa={d.summaKorinadi} shartnomali onOch={() => onOch({ shartnomaId: x.shartnomaId, id: x.id })} />)}</ul>
    </section>
  );
}
