import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { t } from '../../i18n/til';
import type { useF2Ogoh } from '../../lib/korrektirovka/useF2Ogoh';
import { TEKSHIRILMADI_MATN, ogohMatni, qismMatni, qismSababi } from '../../lib/korrektirovka/matn';

/** F-2 tasdig'idan OLDIN: shartnoma, ekspertiza bo'limi, ustama, kelishuvsiz ish. Faqat ogohlantiradi, tasdiqni to'xtatmaydi (egasi 2026-12-08). */
export function F2Ogohlar({ d, obyektId }: { d: ReturnType<typeof useF2Ogoh>; obyektId: number }) {
  if (!d) return null;
  if (d.xato || !d.natija) return d.xato ? <p className="fz-note fz-note--warn" role="status" data-testid="f2-ogoh-xato"><ShieldAlert />{t('Shartnoma va ekspertiza chegarasi tekshirilmadi: {x}', { x: d.xato })}</p> : null;
  const tekshirilmadi = d.natija.tekshirilmadi.map((x) => TEKSHIRILMADI_MATN(x.kod, x.sabab, x.soni)).filter((x): x is string => !!x);
  return <>
    {d.natija.ogohlar.map((o, i) => {
      const m = ogohMatni(o);
      return (
        <div key={`${m.kod}-${i}`} className="fz-note fz-note--warn" data-testid={`f2-ogoh-${m.kod}`}><ShieldAlert /><div className="min-w-0 space-y-1">
          <p><b>{m.sarlavha}.</b> {m.matn}</p>
          {m.qismlar && m.qismlar.length > 0 && <ul className="list-disc pl-4 text-[12px]" aria-label={t('Hisoblangan qismlar')}>{m.qismlar.map((q) => <li key={`${q.tur}-${q.id}`} className="[overflow-wrap:anywhere]">{qismMatni(q)} <b className="font-medium">({qismSababi(q)})</b></li>)}</ul>}
          {m.manba && <p className="text-[12px]">{t('Manba')}: {m.manba}</p>}
          <p className="text-[12px]">{m.qadam}{' '}
            {m.kod === 'SHARTNOMA_SUMMASI' && <><Link className="font-medium underline" to="/admin/shartnoma-liniya">{t('Shartnomalarni ochish')}</Link> · <Link className="font-medium underline" to={`/admin/nakopitelniy?obyekt=${obyektId}&ds=1#shartnoma-svod`}>{t('Kelishuvni kiritish')}</Link></>}
            {(m.kod === 'KELISHUVSIZ_ISH' || m.kod === 'BOLIM_EKSPERTIZA') && <Link className="font-medium underline" to={`/admin/holat/${obyektId}?korrektirovka=1`}>{t('Korrektirovkani ochish')}</Link>}</p>
        </div></div>
      );
    })}
    {tekshirilmadi.map((x) => <p key={x} className="fz-note" data-testid="f2-ogoh-tekshirilmadi"><ShieldAlert />{x}</p>)}
  </>;
}
