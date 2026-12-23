/**
 * Suhbatlar ro'yxati LOYIHA › SHARTNOMA › OBYEKT bo'yicha (docs/IYERARXIYA.md). Faqat guruh sarlavhasi va «Obyektga bog'lash»:
 * qator mazmunini chaqiruvchi chizadi. Havola o'qilmasa (server yo'q / kompaniya tanlanmagan) — `aks` (eski ro'yxat).
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronRight, Link2 } from 'lucide-react';
import { ModalOyna } from '../components/pto-workspace/ModalOyna';
import { t } from '../i18n/til';
import { qidiruvKaliti } from '../i18n/lotin-kirill';
import { daraxtQur, shartnomaYorligi, xomdanManba } from '../lib/obyekt-ierarxiya';
import { suhbatDaraxti } from '../qobiq/suhbat-guruh';
import { toast } from '../umumiy/ui/Toast';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { useOchiqTugunlar } from '../umumiy/ui/iyerarxiya-holat';
import { loyihaNomi, shartnomaNomi } from '../umumiy/ui/useIyerarxiya';
import { bogYoz, useSuhbatBoglari, type Nishon } from './bog';

export function SuhbatDaraxt<E extends { suhbat: string; kompaniya_id: number | null }>(p: {
  elementlar: readonly E[];
  qator: (e: E) => ReactNode;
  /** Obyekt kontekstidan yaratilgan suhbat: shu nishon bir marta avtomatik yoziladi. */
  yangi?: { suhbat: string; obyektId: number } | null;
  onYangiYozildi?: () => void;
  aks: ReactNode;
  /** Qadalganlar: daraxtga kirmaydi, tepada o'z sarlavhasi bilan turadi (bog'lash tugmasi bilan). */
  qadalgan?: readonly E[];
  qadalganNom?: string;
}) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const idlar = useMemo(() => p.elementlar.map((e) => e.suhbat), [p.elementlar]);
  const [tanlash, setTanlash] = useState<E | null>(null);
  const { boglar, daraxt, yangila } = useSuhbatBoglari(kid, idlar, tanlash !== null);
  const [ochiq, almashtir] = useOchiqTugunlar(`suhbat:${kid ?? '-'}`);

  const { yangi, onYangiYozildi } = p;
  useEffect(() => {
    if (!yangi || kid == null) return;
    onYangiYozildi?.();
    void bogYoz(kid, yangi.suhbat, { obyekt_id: yangi.obyektId }, 'yaratishda').then((r) => { if (r.ok) yangila(); });
  }, [yangi, kid, onYangiYozildi, yangila]);

  if (!boglar || kid == null || (boglar.length > 0 && !daraxt)) return <>{p.aks}</>;
  const qadalgan = p.qadalgan ?? [];
  const guruhlar = suhbatDaraxti(p.elementlar.filter((e) => !qadalgan.includes(e)), boglar, daraxt ?? { loyihalar: [], shartnomalar: [], obyektlar: [] }, {
    loyiha: (_id, nom) => loyihaNomi(nom), shartnoma: (s) => shartnomaNomi(shartnomaYorligi(s)),
  });
  const bogla = async (e: E, n: Nishon) => {
    setTanlash(null);
    const r = await bogYoz(kid, e.suhbat, n, 'qolda');
    if (r.ok) yangila(); else toast(r.code === 'RUXSAT_YOQ' ? t('Bu suhbatni bog‘lashga ruxsatingiz yo‘q.') : t('Bog‘lab bo‘lmadi.'), 'danger');
  };
  const satr = (e: E) => (
    <li className="flex items-center">
      <div className="min-w-0 flex-1">{p.qator(e)}</div>
      {(e.kompaniya_id == null || e.kompaniya_id === kid) && (
        <button type="button" data-testid={`suhbat-bogla-${e.suhbat}`} title={t('Obyektga bog‘lash')} aria-label={t('Obyektga bog‘lash')} onClick={() => setTanlash(e)}
          className="mr-1 flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-text-mute hover:bg-surface-2"><Link2 size={16} aria-hidden="true" /></button>
      )}
    </li>
  );
  return (
    <>
      {qadalgan.length > 0 && (
        <li data-testid="suhbat-guruh-qadalgan">
          <div className="px-3 pb-1 pt-3 text-[13px] font-semibold text-text-dim">{p.qadalganNom}</div>
          <ul>{qadalgan.map((e) => <Fragment key={e.suhbat}>{satr(e)}</Fragment>)}</ul>
        </li>
      )}
      {guruhlar.map((g) => {
        const yopiq = ochiq[g.kalit] === false;
        const nom = g.bogsiz ? t('Bog‘lanmagan') : g.yol.join(' › ');
        return (
          <li key={g.kalit} data-testid={`suhbat-daraxt-${g.kalit}`}>
            <button type="button" aria-expanded={!yopiq} onClick={() => almashtir(g.kalit, yopiq)} className="flex min-h-[40px] w-full items-center gap-2 bg-surface-2 px-3 py-1.5 text-left">
              <ChevronRight size={16} aria-hidden="true" className={`shrink-0 text-text-mute ${yopiq ? '' : 'rotate-90'}`} />
              <span className="min-w-0 flex-1 break-words text-[13px] font-semibold text-text-dim">{nom}</span>
              <span className="shrink-0 text-[13px] tabular-nums text-text-mute">{g.elementlar.length}</span>
            </button>
            {!yopiq && <ul>{g.elementlar.map((e) => (
              <Fragment key={e.suhbat}>{satr(e)}</Fragment>
            ))}</ul>}
          </li>
        );
      })}
      {tanlash && daraxt && <NishonTanlagich daraxt={daraxt} bogli={boglar.some((b) => b.suhbat === tanlash.suhbat)} yop={() => setTanlash(null)} tanla={(n) => void bogla(tanlash, n)} />}
    </>
  );
}

/** Uch qavat ham tanlanadi: loyiha, shartnoma yoki obyekt. */
function NishonTanlagich({ daraxt, bogli, yop, tanla }: { daraxt: NonNullable<ReturnType<typeof useSuhbatBoglari>['daraxt']>; bogli: boolean; yop: () => void; tanla: (n: Nishon) => void }) {
  const [q, setQ] = useState('');
  const bandlar = useMemo(() => daraxtQur(daraxt.obyektlar, xomdanManba(daraxt)).flatMap((l) => [
    ...(!l.yashirin ? [{ kalit: l.kalit, nom: loyihaNomi(l.nom), yol: '', daraja: 0, nishon: l.id != null ? ({ loyiha_id: l.id } as Nishon) : null }] : []),
    ...l.shartnomalar.flatMap((s) => [
      ...(!s.yashirin ? [{ kalit: s.kalit, nom: shartnomaNomi(s.nom), yol: loyihaNomi(l.nom), daraja: 1, nishon: s.id != null ? ({ shartnoma_id: s.id } as Nishon) : null }] : []),
      ...s.obyektlar.map(({ obyekt: o }) => ({ kalit: `o:${o.id}`, nom: o.nom ?? `#${o.id}`, yol: [loyihaNomi(l.nom), s.yashirin ? '' : shartnomaNomi(s.nom)].filter(Boolean).join(' › '), daraja: 2, nishon: { obyekt_id: o.id } as Nishon })),
    ]),
  ]), [daraxt]);
  const soz = qidiruvKaliti(q);
  const korinadi = soz ? bandlar.filter((b) => qidiruvKaliti(`${b.yol} ${b.nom}`).includes(soz)) : bandlar;
  return (
    <ModalOyna sarlavha={t('Obyektga bog‘lash')} yop={yop} kenglik={560}>
      <div className="flex flex-col gap-2" data-testid="suhbat-nishon">
        <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Qidirish')} placeholder={t('Qidirish')} className="min-h-[44px] w-full rounded-md border border-border bg-surface-2 px-3 text-[14px] text-text" />
        {bogli && <button type="button" data-testid="suhbat-bog-ochir" onClick={() => tanla({})} className="min-h-[44px] rounded-md px-3 text-left text-[14px] text-text-dim hover:bg-surface-2">{t('Bog‘lanishni olib tashlash')}</button>}
        {korinadi.length === 0 && <p className="px-3 py-3 text-[13px] text-text-mute">{t('Hech narsa topilmadi.')}</p>}
        <ul className="max-h-[60vh] overflow-y-auto overscroll-contain">
          {korinadi.map((b) => (
            <li key={b.kalit}>
              <button type="button" disabled={!b.nishon} onClick={() => b.nishon && tanla(b.nishon)} style={{ paddingLeft: 12 + b.daraja * 16 }} className="flex min-h-[44px] w-full flex-col justify-center py-1 pr-2 text-left hover:bg-surface-2">
                {soz && b.yol && <span className="break-words text-[11px] text-text-mute">{b.yol}</span>}
                <span className={`break-words text-[14px] ${b.daraja < 2 ? 'font-semibold text-text-dim' : 'text-text'}`}>{b.nom}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </ModalOyna>
  );
}
