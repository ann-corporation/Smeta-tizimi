/**
 * Obyekt tanlagichi: tugmada «Loyiha › Shartnoma › Obyekt», bosilganda barcha qavatlar bo'yicha qidiruvli daraxt (docs/IYERARXIYA.md).
 * Uch bosishdan ko'p emas: tugma, (yopiq bo'lsa) loyiha, obyekt. Oxirgi tanlangan obyekt tepada turadi; tanlov har odam uchun eslab qolinadi
 * (mavjud `oxirgi_obyekt` sozlamasi — boshqa qurilmada ham). Daraxt o'qilmasa — oddiy ro'yxat, tanlov hech qachon bloklanmaydi.
 */
import { useMemo, useState } from 'react';
import { ChevronDown, History, Search } from 'lucide-react';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { t } from '../../i18n/til';
import { daraxtFiltr, daraxtQur, type ObyektLike } from '../../lib/obyekt-ierarxiya';
import { oxirgiObyektOl, oxirgiObyektYoz } from '../kontekst/oxirgiObyekt';
import { IyerarxiyaRoyxat } from './IyerarxiyaRoyxat';
import { useIyerarxiya, yolMatni } from './useIyerarxiya';

export function IyerarxiyaTanlagich<O extends ObyektLike>(p: {
  obyektlar: readonly O[];
  kompaniyaId: number | null | undefined;
  qiymat: number | null;
  onTanla: (id: number | null) => void;
  /** Maydon nomi (ekran o'quvchi va oyna sarlavhasi). */
  yorliq: string;
  /** Oyna sarlavhasi (berilmasa — `yorliq`). */
  sarlavha?: string;
  /** Tanlanmagan holat matni. Berilsa va `bosBolishi` — ro'yxat tepasida shu band ham chiqadi («Barcha obyektlar», «Obyektsiz»). */
  bosMatn?: string;
  bosBolishi?: boolean;
  /** Berilsa razdelgacha tanlanadi. */
  onRazdel?: (obyektId: number, razdelId: number) => void;
  /** Tanlov «oxirgi obyekt» sifatida eslab qolinsinmi (forma ichidagi yordamchi tanlovda — yo'q). */
  eslab?: boolean;
  disabled?: boolean;
  id?: string;
  testid?: string;
  className?: string;
}) {
  const [ochiq, setOchiq] = useState(false);
  const [q, setQ] = useState('');
  const m = useIyerarxiya(p.kompaniyaId, !ochiq);   // to'liq daraxt faqat oyna ochilganda o'qiladi
  const tanlangan = p.obyektlar.find((o) => o.id === p.qiymat) ?? null;
  const daraxt = useMemo(() => (ochiq ? daraxtFiltr(daraxtQur([...p.obyektlar].sort((a, b) => (a.nom ?? '').localeCompare(b.nom ?? '', undefined, { numeric: true })), m), q) : []), [ochiq, p.obyektlar, m, q]);
  const oxirgi = useMemo(() => {
    if (!ochiq || p.kompaniyaId == null) return null;
    const id = oxirgiObyektOl(p.kompaniyaId)?.objectId;
    return id != null && id !== p.qiymat ? p.obyektlar.find((o) => o.id === id) ?? null : null;
  }, [ochiq, p.kompaniyaId, p.qiymat, p.obyektlar]);

  const yop = () => { setOchiq(false); setQ(''); };
  const eslabQol = (id: number) => {
    if (p.eslab === false || p.kompaniyaId == null) return;
    const e = oxirgiObyektOl(p.kompaniyaId);
    oxirgiObyektYoz(p.kompaniyaId, id, e?.objectId === id ? e.periodId : null);
  };
  const tanla = (id: number | null) => { if (id != null) eslabQol(id); p.onTanla(id); yop(); };
  const razdel = p.onRazdel ? (o: O, rid: number) => { eslabQol(o.id); p.onRazdel!(o.id, rid); yop(); } : undefined;

  const yol = tanlangan ? yolMatni(tanlangan, m) : '';
  const bos = p.bosMatn ?? t('Obyektni tanlang');
  const toliq = tanlangan ? [yol, tanlangan.nom].filter(Boolean).join(' › ') : bos;
  return (
    <>
      <button type="button" id={p.id} data-testid={p.testid} disabled={p.disabled} aria-haspopup="dialog" aria-expanded={ochiq} aria-label={p.yorliq} title={toliq} value={p.qiymat ?? ''}
        onClick={() => setOchiq(true)}
        className={`inline-flex min-w-0 items-center gap-2 rounded-md border border-border bg-surface-2 px-2 text-left text-text disabled:cursor-not-allowed disabled:opacity-50 ${p.className ?? 'min-h-[44px] w-full py-1 text-[13px]'}`}>
        <span className="min-w-0 flex-1 leading-tight">
          {yol && <span className="block truncate text-[11px] text-text-mute">{yol}</span>}
          <span className={`block truncate ${tanlangan ? 'font-medium' : 'text-text-mute'}`}>{tanlangan ? tanlangan.nom : bos}</span>
        </span>
        <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-text-mute" />
      </button>
      {ochiq && (
        <ModalOyna sarlavha={p.sarlavha ?? p.yorliq} yop={yop} kenglik={560}>
          <div className="flex flex-col gap-2" data-testid="iyerarxiya-tanlagich">
            <label className="relative block">
              <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-mute" />
              <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" aria-label={t('Loyiha, shartnoma, obyekt yoki razdel')} placeholder={t('Loyiha, shartnoma, obyekt yoki razdel')}
                style={{ paddingLeft: 38 }} className="min-h-[44px] w-full rounded-md border border-border bg-surface-2 pr-3 text-[14px] text-text" />
            </label>
            {!q && p.bosBolishi && p.qiymat != null && (
              <button type="button" data-testid="tanlagich-bosh" onClick={() => tanla(null)}
                className="min-h-[44px] rounded-md px-3 text-left text-[14px] text-text-dim hover:bg-surface-2">{t('Tanlovni tozalash')}</button>
            )}
            {!q && oxirgi && (
              <button type="button" data-testid="tanlagich-oxirgi" onClick={() => tanla(oxirgi.id)} className="flex min-h-[44px] items-center gap-2 rounded-md border border-border px-3 py-1.5 text-left hover:bg-surface-2">
                <History size={16} aria-hidden="true" className="shrink-0 text-text-mute" />
                <span className="min-w-0 flex-1"><span className="block text-[11px] text-text-mute">{t('Oxirgi tanlangan')}</span>
                  <span className="block break-words text-[14px] text-text">{[yolMatni(oxirgi, m), oxirgi.nom].filter(Boolean).join(' › ')}</span></span>
              </button>
            )}
            {daraxt.length === 0 && <p className="px-3 py-3 text-[13px] text-text-mute">{p.obyektlar.length ? t('Hech narsa topilmadi.') : t('Obyekt yo‘q.')}</p>}
            <div className="max-h-[60vh] overflow-y-auto overscroll-contain">
              <IyerarxiyaRoyxat daraxt={daraxt} joy={`tanlagich:${p.kompaniyaId ?? '-'}`} tanlangan={p.qiymat} hammasiOchiq={!!q.trim()} onTanla={(o) => tanla(o.id)} onRazdel={razdel} />
            </div>
          </div>
        </ModalOyna>
      )}
    </>
  );
}
