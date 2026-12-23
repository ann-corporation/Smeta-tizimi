/**
 * Yig'iladigan ro'yxat: LOYIHA › SHARTNOMA › OBYEKT › RAZDEL (docs/IYERARXIYA.md). Obyekt ro'yxati chiqadigan har ekran shuni ishlatadi.
 * Obyekt qatorini ekran o'zi chizishi mumkin (`qator`); bo'lmasa oddiy tugma. Ochiq/yopiq holati har odam va ekran uchun eslab qolinadi.
 */
import { Fragment, type ReactNode } from 'react';
import { ChevronRight, FileText, FolderOpen } from 'lucide-react';
import { t } from '../../i18n/til';
import { razdelTekis, type DaraxtLoyiha, type ObyektLike } from '../../lib/obyekt-ierarxiya';
import { loyihaBoshdaOchiq, useOchiqTugunlar, type JadvalGuruhi } from './iyerarxiya-holat';
import { loyihaNomi, shartnomaNomi } from './useIyerarxiya';

const Strelka = ({ ochiq }: { ochiq: boolean }) => <ChevronRight size={16} aria-hidden="true" className={`shrink-0 text-text-mute transition-transform ${ochiq ? 'rotate-90' : ''}`} />;

export type IyerarxiyaRoyxatProps<O extends ObyektLike> = {
  daraxt: readonly DaraxtLoyiha<O>[];
  /** Ochiq/yopiq holat xotirasi kaliti. */
  joy: string;
  tanlangan?: number | null;
  tanlanganRazdel?: number | null;
  /** Qidiruv vaqtida hammasi ochiq ko'rinadi (eslab qolinmaydi). */
  hammasiOchiq?: boolean;
  /** Obyekt qatori; razdel ochish tugmasi va chekinish shu komponentda qoladi. */
  qator?: (o: O) => ReactNode;
  onTanla?: (o: O) => void;
  /** Berilsa razdel qavati ham ochiladi. */
  onRazdel?: (o: O, razdelId: number) => void;
  /** Loyiha/shartnoma sarlavhasi o'ng chetidagi belgi (masalan kutilayotgan ishlar soni). */
  belgi?: (obyektlar: readonly O[]) => ReactNode;
};

export function IyerarxiyaRoyxat<O extends ObyektLike>({ daraxt, joy, tanlangan = null, tanlanganRazdel = null, hammasiOchiq = false, qator, onTanla, onRazdel, belgi }: IyerarxiyaRoyxatProps<O>) {
  const [xotira, almashtir] = useOchiqTugunlar(joy);
  const ochiqmi = (kalit: string, boshda: boolean) => hammasiOchiq || (xotira[kalit] ?? boshda);

  const obyektQatori = ({ obyekt: o, razdellar }: DaraxtLoyiha<O>['shartnomalar'][number]['obyektlar'][number]) => {
    const rk = `o:${o.id}`;
    const razdelBor = !!onRazdel && razdellar.length > 0;
    const razdelOchiq = razdelBor && ochiqmi(rk, false);
    return (
      <li key={o.id}>
        <div className="flex items-center">
          {razdelBor
            ? <button type="button" aria-expanded={razdelOchiq} aria-label={t('Razdellar: {nom}', { nom: o.nom ?? '' })} data-testid={`daraxt-razdel-och-${o.id}`} onClick={() => almashtir(rk, !razdelOchiq)}
                className="flex h-11 w-7 shrink-0 items-center justify-center rounded-md hover:bg-surface-2"><Strelka ochiq={razdelOchiq} /></button>
            : <span className="w-7 shrink-0" aria-hidden="true" />}
          <div className="min-w-0 flex-1">
            {qator ? qator(o) : (
              <button type="button" aria-current={o.id === tanlangan ? 'true' : undefined} data-testid={`daraxt-obyekt-${o.id}`} onClick={() => onTanla?.(o)}
                className={`flex min-h-[44px] w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[14px] text-text hover:bg-surface-2 ${o.id === tanlangan ? 'bg-accent/15 font-semibold' : ''}`}>
                <span className="min-w-0 flex-1 break-words">{o.nom}</span>
              </button>
            )}
          </div>
        </div>
        {razdelOchiq && (
          <ul className="ml-7 border-l border-border" aria-label={t('Razdellar: {nom}', { nom: o.nom ?? '' })}>
            {razdelTekis(razdellar).map(({ r, daraja }) => (
              <li key={r.id}>
                <button type="button" data-testid={`daraxt-razdel-${r.id}`} aria-current={r.id === tanlanganRazdel ? 'true' : undefined} onClick={() => onRazdel!(o, r.id)}
                  style={{ paddingLeft: 12 + Math.min(daraja, 4) * 14 }}
                  className={`flex min-h-[40px] w-full items-center pr-2 text-left text-[13px] text-text-dim hover:bg-surface-2 ${r.id === tanlanganRazdel ? 'bg-accent/15 font-semibold' : ''}`}>
                  <span className="min-w-0 flex-1 break-words">{r.nom || t('Nomsiz razdel')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <ul data-testid="iyerarxiya-royxat">
      {daraxt.map((l) => {
        const lOchiq = l.yashirin || ochiqmi(l.kalit, loyihaBoshdaOchiq(l, daraxt, tanlangan));
        return (
          <li key={l.kalit} data-testid={`daraxt-${l.kalit}`}>
            {!l.yashirin && (
              <button type="button" aria-expanded={lOchiq} data-testid={`daraxt-och-${l.kalit}`} onClick={() => almashtir(l.kalit, !lOchiq)}
                className="flex min-h-[44px] w-full items-center gap-2 px-2 py-2 text-left hover:bg-surface-2">
                <Strelka ochiq={lOchiq} />
                <FolderOpen size={17} aria-hidden="true" className={`shrink-0 ${l.id == null ? 'text-text-mute' : 'text-accent'}`} />
                <span className={`min-w-0 flex-1 break-words text-[14px] font-semibold ${l.id == null ? 'text-text-dim' : 'text-text'}`}>{loyihaNomi(l.nom)}</span>
                {!lOchiq && belgi?.(l.shartnomalar.flatMap((s) => s.obyektlar.map((o) => o.obyekt)))}
                <span className="shrink-0 text-[13px] tabular-nums text-text-mute" title={t('{n} ta obyekt', { n: l.soni })}>{l.soni}</span>
              </button>
            )}
            {lOchiq && l.shartnomalar.map((s) => {
              /* «Loyihasiz» ichida yagona «Shartnomasiz» — ikkinchi sarlavha ma'lumot bermaydi. */
              const sarlavhasiz = s.yashirin || (l.id == null && !l.yashirin && s.id == null && l.shartnomalar.length === 1);
              const sOchiq = sarlavhasiz || ochiqmi(s.kalit, true);
              return (
                <Fragment key={s.kalit}>
                  {!sarlavhasiz && (
                    <button type="button" aria-expanded={sOchiq} data-testid={`daraxt-och-${s.kalit}`} onClick={() => almashtir(s.kalit, !sOchiq)}
                      className={`flex min-h-[40px] w-full items-center gap-2 py-1.5 pr-2 text-left hover:bg-surface-2 ${l.yashirin ? 'pl-2' : 'pl-5'}`}>
                      <Strelka ochiq={sOchiq} />
                      <FileText size={15} aria-hidden="true" className="shrink-0 text-text-mute" />
                      <span className="min-w-0 flex-1 break-words text-[13px] font-medium text-text-dim">{shartnomaNomi(s.nom)}</span>
                      {!sOchiq && belgi?.(s.obyektlar.map((o) => o.obyekt))}
                      <span className="shrink-0 text-[13px] tabular-nums text-text-mute">{s.obyektlar.length}</span>
                    </button>
                  )}
                  {sOchiq && <ul className={l.yashirin ? '' : 'pl-3'}>{s.obyektlar.map(obyektQatori)}</ul>}
                </Fragment>
              );
            })}
          </li>
        );
      })}
    </ul>
  );
}

/** Jadval ichidagi guruh sarlavhasi: «Loyiha › Shartnoma · n». */
export function GuruhQatori<Q>({ guruh, ustun }: { guruh: JadvalGuruhi<Q>; ustun: number }) {
  if (!guruh.loyiha && !guruh.shartnoma) return null;
  return (
    <tr data-testid={`jadval-guruh-${guruh.kalit}`} className="bg-surface-2">
      <td colSpan={ustun} style={{ padding: 0 }}>
        <button type="button" aria-expanded={guruh.ochiq} onClick={guruh.almashtir} className="sticky left-0 flex min-h-[40px] max-w-[min(100%,calc(100vw-5rem))] items-center gap-2 px-2 py-1.5 text-left">
          <Strelka ochiq={guruh.ochiq} />
          <span className="min-w-0 break-words text-[13px] font-semibold text-text">{[guruh.loyiha, guruh.shartnoma].filter(Boolean).join(' › ')}
            <span className="ml-2 inline-block text-[12px] font-normal text-text-mute">{t('{n} ta obyekt', { n: guruh.qatorlar.length })}</span></span>
        </button>
      </td>
    </tr>
  );
}
