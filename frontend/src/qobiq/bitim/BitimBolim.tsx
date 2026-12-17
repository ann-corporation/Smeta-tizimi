/**
 * BITIM bo'limi (Variant A): Suhbat dan va Obyekt sahifasidan ochiladi. /q/bitim — bitimlar ro'yxati (Telegram uslubidagi chat ro'yxati),
 * /q/bitim/:id — bitim suhbati. `?s=<tab>` — «kabinet» (eski sahifaning yangi uyi): ro'yxat shu tomonga mos bitimlar bilan cheklanadi,
 * bitim tanlanmaguncha o'ng oynada shu sahifaning o'zi ochiladi (hech narsa yo'qolmaydi). Faqat mavjud /api/bitim; summa/pul hisobi yo'q.
 */
import { Suspense, lazy, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Handshake, Plus, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { useAylanma } from '../useAylanma';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { bitimlarOl } from '../../api/t2-bitim';
import { QADAM_NOMI, ROL_NOMI, TUR_NOMI, qadamHolati, type BitimQator, type BitimTuri } from '../../lib/bitim/bitim';
import { BITIM_YOL, TUR_CHIPLAR, bitimTabi, bitimYoli, kabinetBitimlari } from './bitimTablar';

const BitimChat = lazy(() => import('./BitimChat'));
const BitimSahifaOyna = lazy(() => import('./BitimSahifaOyna'));
const YangiBitim = lazy(() => import('../../admin/bitim/YangiBitim').then((m) => ({ default: m.YangiBitim })));
const MehmonDavo = lazy(() => import('../../admin/bitim/MehmonDavo').then((m) => ({ default: m.MehmonDavo })));

const boshHarf = (nom: string) => (nom.trim()[0] ?? 'B').toUpperCase();

function joriyQadamNomi(b: BitimQator): string {
  const q = qadamHolati(b.holat_chizigi).find((x) => x.holat === 'joriy');
  return q ? t(QADAM_NOMI[q.kalit]) : '';
}

export function BitimQatori({ b, faol, yol }: { b: BitimQator; faol: boolean; yol: string }) {
  const qadam = joriyQadamNomi(b);
  return (
    <Link to={yol} data-testid="bitim-qator" aria-current={faol ? 'page' : undefined}
      className={`flex min-h-[64px] items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-3 ${faol ? 'bg-accent-soft' : ''}`}>
      <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-accent-soft text-[16px] font-bold text-accent-text">{boshHarf(b.qarshi_tomon || b.nom)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2"><span className="truncate text-[15px] font-semibold">{b.nom}</span>{qadam && <span className="flex-none text-[12px] text-accent-text">{qadam}</span>}</span>
        <span className="block truncate text-[13px] text-text-dim">{t(TUR_NOMI[b.turi] ?? b.turi_nom)} · {t(ROL_NOMI[b.mening_rolim])}{b.qarshi_tomon ? ` · ${b.qarshi_tomon}` : ''}</span>
        {b.obyektlar.length > 0 && <span className="block truncate text-[12px] text-text-dim">{b.obyektlar.map((o) => o.nom).join(', ')}</span>}
      </span>
    </Link>
  );
}

export function BitimBolim() {
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const superadmin = !!k.superadmin;
  const m = /^\/q\/bitim\/(\d{1,12})/.exec(joy.pathname);
  const id = m ? Number(m[1]) : null;
  const tab = params.get('tab');
  const kabinet = bitimTabi(params.get('s'));
  const [chip, setChip] = useState<BitimTuri | 'hammasi'>('hammasi');
  const [yangi, setYangi] = useState(false);
  const [havola, setHavola] = useState(false);
  const chipRef = useAylanma<HTMLDivElement>(chip);

  const royxat = useQuery({
    queryKey: ['qobiq-bitim', 'royxat', kid], enabled: kid != null, staleTime: 60_000, retry: 1, refetchOnWindowFocus: false, placeholderData: (e) => e,
    queryFn: async () => { const r = await bitimlarOl(kid as number); if (!r.ok) throw new Error(r.error); return r.natija; },
  });
  const korinadi = useMemo(() => {
    const barcha = royxat.data ?? [];
    const k1 = kabinetBitimlari(kabinet, barcha, superadmin);
    return chip === 'hammasi' ? k1 : k1.filter((b) => b.turi === chip);
  }, [royxat.data, kabinet, superadmin, chip]);

  const yolSiz = (x: number | null) => bitimYoli(x, { kabinet: kabinet?.kod });
  const ochilgan = id != null;
  const royxatKo = params.get('list') === '1';
  const orqaga = bitimYoli(null, { kabinet: kabinet?.kod }) + (kabinet ? '&list=1' : '');
  const yangilash = () => qc.invalidateQueries({ queryKey: ['qobiq-bitim', 'royxat', kid] });

  let oyna;
  if (kid == null) oyna = <p className="m-auto text-[14px] text-text-dim">{t('Bitimlar ish joyi tanlanganda ochiladi.')}</p>;
  else if (id != null) {
    oyna = (
      <Suspense fallback={<SahifaYuklanmoqda />}>
        <BitimChat key={id} kid={kid} id={id} tab={tab} superadmin={superadmin} orqaga={orqaga}
          tabYoli={(x) => bitimYoli(id, { tab: x, kabinet: kabinet?.kod })} />
      </Suspense>
    );
  } else if (kabinet) {
    oyna = (
      <div className="flex h-full min-h-0 flex-1 flex-col" data-testid="bitim-kabinet">
        <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
          <Link to={`${BITIM_YOL}?s=${kabinet.kod}&list=1`} aria-label={t('Bitimlar')} data-testid="kabinet-royxat" className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /></Link>
          <div className="min-w-0 flex-1"><h2 className="truncate text-[16px] font-semibold">{t(kabinet.nom)}</h2><p className="truncate text-[13px] text-text-dim">{t(kabinet.tavsif)}</p></div>
          <Link to={BITIM_YOL} aria-label={t('Filtrni olib tashlash')} className="hidden h-8 w-8 items-center justify-center rounded-md hover:bg-surface-2 md:inline-flex"><X size={16} aria-hidden="true" /></Link>
        </div>
        <Suspense fallback={<SahifaYuklanmoqda />}><BitimSahifaOyna tab={kabinet} /></Suspense>
      </div>
    );
  } else {
    oyna = (
      <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center" data-testid="bitim-bosh-oyna">
        <Handshake size={32} aria-hidden="true" className="text-text-dim" />
        <p className="text-[15px] font-semibold">{t('Bitimni tanlang')}</p>
        <p className="text-[13px] text-text-dim">{t('Bitim — ikki tomon orasidagi suhbat: kelishuv, ijro, topshirish-qabul va to‘lov bitta joyda.')}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-surface" data-testid="bitim-bolim">
      <aside className={`${ochilgan || (kabinet && !royxatKo) ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-border md:w-[360px] md:flex-shrink-0`} data-testid="bitim-royxat">
        <div className="flex items-center gap-2 px-3 py-2">
          <button type="button" aria-label={t('Suhbatlarga qaytish')} onClick={() => navigate('/q/suhbat')} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
          <h1 className="flex-1 text-[18px] font-bold">{t('Bitimlar')}</h1>
          {kid != null && (
            <button type="button" aria-label={t('Havola bilan qo‘shilish')} title={t('Havola bilan qo‘shilish')} onClick={() => { setHavola((v) => !v); setYangi(false); }} className="rounded-md px-2 py-1.5 text-[13px] hover:bg-surface-2">{t('Havola')}</button>
          )}
          {kid != null && superadmin && <button type="button" data-testid="yangi-bitim-tugma" aria-label={t('Yangi bitim')} title={t('Yangi bitim')} onClick={() => { setYangi((v) => !v); setHavola(false); }} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2"><Plus size={18} aria-hidden="true" /></button>}
        </div>
        {kabinet && (
          <p className="mx-3 mb-1 flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-1.5 text-[13px] text-accent-text" data-testid="bitim-kabinet-filtr">
            <span className="min-w-0 flex-1 truncate">{t(kabinet.nom)}</span>
            <Link to={BITIM_YOL} aria-label={t('Filtrni olib tashlash')}><X size={14} aria-hidden="true" /></Link>
          </p>
        )}
        {kid != null && (yangi || havola) && (
          <div className="mx-3 mb-2 rounded-xl border border-border bg-surface p-2">
            <Suspense fallback={<SahifaYuklanmoqda />}>
              {yangi && <YangiBitim kompaniyaId={kid} onYopish={() => setYangi(false)} onYaratildi={(nid) => { setYangi(false); void yangilash(); navigate(yolSiz(nid)); }} />}
              {havola && <MehmonDavo kompaniyaId={kid} onBog={(nid) => { setHavola(false); void yangilash(); navigate(yolSiz(nid)); }} />}
            </Suspense>
          </div>
        )}
        <div ref={chipRef} className="qb-aylanma flex gap-1.5 overflow-x-auto px-3 pb-2" role="tablist" aria-label={t('Bitim turi')} data-testid="bitim-chiplar">
          {TUR_CHIPLAR.map((c) => (
            <button key={c.kod} type="button" role="tab" aria-selected={chip === c.kod} onClick={() => setChip(c.kod)}
              className={`flex-none whitespace-nowrap rounded-full px-3 py-1 text-[13px] ${chip === c.kod ? 'bg-accent font-semibold text-on-accent' : 'bg-surface-2 text-text-dim hover:text-text'}`}>{t(c.nom)}</button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2" data-testid="bitim-royxat-tana">
          {royxat.isError && <p role="alert" className="px-3 py-2 text-[14px] text-warn">{t('Bitimlarni yuklab bo‘lmadi')} <button type="button" className="underline" onClick={() => void royxat.refetch()}>{t('Qayta urinish')}</button></p>}
          {royxat.isPending && kid != null && <p className="px-3 py-2 text-[14px] text-text-dim" role="status">{t('Yuklanmoqda…')}</p>}
          {royxat.data && korinadi.length === 0 && !royxat.isError && <p className="px-3 py-3 text-[14px] text-text-dim" data-testid="bitim-bosh">{t('Bu yerda siz tomon bo‘lgan bitim hali yo‘q')}</p>}
          {korinadi.map((b) => <BitimQatori key={b.id} b={b} faol={b.id === id} yol={yolSiz(b.id)} />)}
        </div>
      </aside>
      <section className={`${ochilgan || (kabinet && !royxatKo) ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col bg-bg`} data-testid="bitim-oyna">{oyna}</section>
    </div>
  );
}

export default BitimBolim;
