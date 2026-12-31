/**
 * «Imzongiz kutilyapti» - bajarilgan naryadga usta (master o'rnida) va brigadir o'z imzosini telefonda qo'yadi.
 * Naryad odatda brigadirga yoziladi, shuning uchun usta uni o'z naryadlarida ko'rmaydi: ro'yxat obyekt bo'yicha, pulsiz keladi. O'rinni rol belgilaydi, kim nimani imzolay olishini server tekshiradi.
 */
import { useEffect, useState } from 'react';
import { PenLine } from 'lucide-react';
import { kodMatni, naryadImzola, naryadImzolariOl, type ImzoNaryad } from '../../api/t2-maydon';
import { naryadImzolari } from '../../lib/quruvchi/maydon';
import { KAT_NOMI } from '../../lib/ish-abc';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

export function UstaImzo({ kompaniyaId, obyektId, orin, belgi }: { kompaniyaId: number; obyektId: number; orin: 'master' | 'brigadir'; /** o'zgarsa qayta o'qiladi */ belgi?: unknown }) {
  const [royxat, setRoyxat] = useState<Array<ImzoNaryad & { qayta: boolean }>>([]);
  const [band, setBand] = useState<number | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let faol = true;
    void naryadImzolariOl(kompaniyaId, obyektId).then((r) => {
      if (!faol || !r.ok) return;
      setRoyxat((r.naryadlar ?? []).filter((x) => x.holat === 'bajarildi').filter((x) => orin !== 'brigadir' || !x.boshqa_brigadirniki).map((x) => ({ x, h: naryadImzolari(r.qatorlar, x.id)[orin] })).filter(({ h }) => !h || h.ozgargan === true).map(({ x, h }) => ({ ...x, qayta: !!h })));
    }, () => undefined);
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, orin, belgi, n]);
  const imzola = async ({ id, versiya }: ImzoNaryad) => {
    setBand(id); const r = await naryadImzola({ kompaniyaId, naryadId: id, rol: orin, versiya }); setBand(null);
    toast(r.ok ? t('Imzolandi') : t(kodMatni(r.code)), r.ok ? 'ok' : 'danger'); setN((x) => x + 1);
  };
  if (!royxat.length) return null;
  return (
    <section aria-label={t('Imzongiz kutilyapti')} data-testid="usta-imzo" className="flex flex-col gap-2">
      <p className="m-0 text-[13px] font-semibold uppercase tracking-wide text-text-mute">{t('Imzongiz kutilyapti')}</p>
      {royxat.map((x) => (
        <div key={x.id} className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3">
          <span className="text-[16px] font-semibold leading-5 text-text">{x.ishlar ?? t('Naryad')}</span>
          {!!x.satrlar?.length && <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[15px] text-text" data-testid="usta-imzo-hajm">{x.satrlar.map((q, i) => <li key={i}>{x.satrlar!.length > 1 ? `${q.nom}: ` : ''}<b>{q.hajm == null ? '—' : Number(q.hajm).toLocaleString('ru-RU', { maximumFractionDigits: 4 })}</b> {q.birlik ?? ''}{q.kat && q.kat !== 'ЧЕЛ' ? ` · ${t(KAT_NOMI[q.kat])}` : ''}</li>)}</ul>}
          <span className="text-[13px] text-text-dim">№ {x.raqam} · {x.brigada ?? x.usta_nom}</span>
          {x.qayta && <span className="text-[14px] text-warn">{t('Siz imzolagandan keyin hajm yoki narx o‘zgargan: qayta imzolang.')}</span>}
          <button type="button" disabled={band != null} onClick={() => void imzola(x)} className="flex min-h-[52px] items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface-2 px-4 text-[16px] font-semibold text-text disabled:opacity-50"><PenLine size={20} aria-hidden="true" />{t('Imzolayman')}</button>
        </div>))}
    </section>
  );
}
