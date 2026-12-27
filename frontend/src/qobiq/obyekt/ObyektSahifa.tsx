/**
 * QOBIQ F2 — Obyekt sahifasi (Variant A, egasi 08.12): sarlavha (pasport, bitim zanjiri, navbat) + tablar:
 * Smeta va fakt · Fakt · Hujjatlar · Bitimlar (faqat o'qish). Hammasi `/q/bosh?o=<id>&tab=<kod>` ichida; eski menyu tegilmaydi.
 * So'rov byudjeti (§5.3, ≤3): sarlavha 1 (`/api/bitim?sarlavha=1`) + tab: Smeta va fakt 1 (paket, ETag), Fakt 0–1 (paketni bo'lishadi),
 * Hujjatlar 2 (AOSR agregat + Disk), Bitimlar 0 (sarlavha ro'yxati). Kutilmoqda — Bosh bilan bir xil so'rov (keshdan). Polling yo'q.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../../i18n/til';
import { bitimOl } from '../../api/t2-bitim';
import { HolatChizigiKorinish } from '../../admin/bitim/Bitimlar';
import { ROL_NOMI, TUR_NOMI, QADAM_NOMI, asbobHavolalari, type BitimQator, type BitimTafsilot } from '../../lib/bitim/bitim';
import { kartaHavolasi } from '../../lib/kutilmoqda/kutilmoqda';
import { useKutilmoqda } from '../useKutilmoqda';
import { useAylanma } from '../useAylanma';
import { qobiqYoliga, sahifaKalitKorinadi } from '../reestr';
import type { BoshObyekt } from '../bosh';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import { useSarlavha } from './hooks';
import { bitimZanjiri, faolTab, sahifaTablari, type Pasport } from './obyekt-mantiq';
import { nativKalit } from '../nativ/nativReestr';
import { ObyektOdamTugmasi } from './ObyektOdamlar';
import { BoshqaTab, FaktTab, HujjatlarTab, OgirOyna, SmetaFaktTab } from './Tablar';

const karta = 'rounded-lg border border-border bg-surface px-3 py-3';
const OYNA_PARAMLARI = ['o', 'tab', 'k', 'bar', 'bitim'] as const;

function Pasportsatri({ p }: { p: Pasport }) {
  const qismlar = [p.tur, p.hudud, p.manzil, p.boshqaruvchi ? t('Boshqaruvchi: {nom}', { nom: p.boshqaruvchi }) : null].filter((x): x is string => !!x);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-text-dim" data-testid="obyekt-pasport">
      {p.holat && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-text" data-testid="pasport-holat">{t(p.holat)}</span>}
      {p.bosqich && <span data-testid="pasport-bosqich">{t(p.bosqich)}</span>}
      {qismlar.map((x) => <span key={x}>{x}</span>)}
      {!p.egasimi && <span className="text-warn" data-testid="pasport-tomon">{t('Siz bu obyektda bitim tomonisiz')}</span>}
    </div>
  );
}

function Zanjir({ bitimlar, och }: { bitimlar: BitimQator[]; och: (id: number) => void }) {
  const zanjir = useMemo(() => bitimZanjiri(bitimlar), [bitimlar]);
  if (zanjir.length === 0) return null;
  return (
    <ol className="flex flex-wrap items-center gap-1.5" aria-label={t('Bitimlar zanjiri')} data-testid="bitim-zanjir">
      {zanjir.map((b, i) => (
        <li key={b.id} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true" className="text-text-dim">{b.daraja > 0 ? '↳' : '·'}</span>}
          <button type="button" data-testid="zanjir-band" onClick={() => och(b.id)} title={b.nom}
            className="rounded-full border border-border bg-surface px-2.5 py-1 text-[13px] hover:bg-surface-2">
            {t(TUR_NOMI[b.turi as keyof typeof TUR_NOMI] ?? b.turiNom)}
            <span className="text-text-dim"> · {t(ROL_NOMI[b.rol as keyof typeof ROL_NOMI] ?? b.rol)}</span>
            {b.joriy && <span className="text-accent"> · {t(QADAM_NOMI[b.joriy])}</span>}
          </button>
        </li>
      ))}
    </ol>
  );
}

function Navbat({ kid, oid }: { kid: number | null; oid: number }) {
  const navigate = useNavigate();
  const kut = useKutilmoqda(kid); // Bosh bilan bir xil so'rov kaliti — qo'shimcha so'rov emas
  const royxat = (kut.data?.qatorlar ?? []).filter((c) => c.obyekt_id === oid);
  if (royxat.length === 0) return null;
  return (
    <section data-testid="obyekt-navbat" aria-label={t('Sizdan kutilmoqda')}>
      <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-text-dim">{t('Sizdan kutilmoqda')} · {royxat.length}</p>
      <ul className="flex flex-col gap-1">
        {royxat.slice(0, 3).map((c) => (
          <li key={`${c.manba_jadval}:${c.manba_id}`}>
            <button type="button" data-testid="navbat-karta" onClick={() => navigate(qobiqYoliga(kartaHavolasi(c)))} className="flex w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-[14px] hover:bg-surface-2">
              <span className="min-w-0 flex-1 truncate font-medium">{c.sarlavha}</span>
              <span className="rounded-md bg-accent px-2 py-0.5 text-[13px] text-white">{t('Ochish')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BitimlarTab({ kid, bitimlar, tanlangan, tanla }: { kid: number; bitimlar: BitimQator[]; tanlangan: number | null; tanla: (id: number | null) => void }) {
  const tafsilot = useQuery({
    queryKey: ['qobiq-obyekt', 'bitim', kid, tanlangan], enabled: tanlangan != null, staleTime: Infinity, refetchOnWindowFocus: false, retry: false,
    queryFn: async () => { const r = await bitimOl(kid, tanlangan as number); if (!r.ok) throw new Error(r.error); return r.natija; },
  });
  return (
    <div className="h-full overflow-y-auto p-4" data-testid="tab-bitimlar">
      {bitimlar.length === 0 && <p className="text-[14px] text-text-dim" data-testid="bitim-bosh">{t('Bu yerda siz tomon bo‘lgan bitim hali yo‘q')}</p>}
      <ul className="flex flex-col gap-2">
        {bitimlar.map((b) => (
          <li key={b.id} className={karta} data-testid="bitim-karta">
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[15px] font-semibold">{b.nom}</h3><span className="text-[13px] text-text-dim">{t(TUR_NOMI[b.turi] ?? b.turi_nom)} · {t(ROL_NOMI[b.mening_rolim])}</span></div>
            {b.qarshi_tomon && <p className="text-[13px]">{t('Qarshi tomon: {nom}', { nom: b.qarshi_tomon })}</p>}
            <div className="mt-2 text-[13px]"><HolatChizigiKorinish h={b.holat_chizigi} /></div>
            <button type="button" className="mt-2 rounded-lg border border-border px-3 py-1.5 text-[14px] hover:bg-surface-2" onClick={() => tanla(tanlangan === b.id ? null : b.id)} aria-expanded={tanlangan === b.id}>
              {tanlangan === b.id ? t('Yopish') : t('Ochish')}
            </button>
            <Link to={`/q/bitim/${b.id}`} data-testid="bitim-suhbatga" className="ml-2 mt-2 inline-block rounded-lg bg-accent px-3 py-1.5 text-[14px] font-semibold text-on-accent hover:opacity-90">{t('Suhbat')}</Link>
            {tanlangan === b.id && (
              <div className="mt-2 border-t border-border pt-2 text-[14px]" data-testid="bitim-tafsilot">
                {tafsilot.isPending && <p role="status" className="text-text-dim">{t('Yuklanmoqda…')}</p>}
                {tafsilot.isError && <p role="alert" className="text-warn">{t('Bitimlarni yuklab bo‘lmadi')}</p>}
                {tafsilot.data && <TafsilotKorinish b={tafsilot.data} />}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TafsilotKorinish({ b }: { b: BitimTafsilot }) {
  const asboblar = asbobHavolalari(b.asboblar ?? []);
  return (
    <>
      <strong>{t('Tomonlar')}</strong>
      <ul data-testid="bitim-tomonlar">
        {b.tomonlar.map((x, i) => (
          <li key={i}>{t(ROL_NOMI[x.rol])}: {x.nom ?? '—'}{x.vakil_qilgan && <> ({x.vakil_qilgan})</>}{x.ozimiz && <> · {t('siz')}</>}{x.holat === 'kutilmoqda' && <> · {t('hali tizimga kirmagan (havola bilan chaqiriladi)')}</>}</li>
        ))}
      </ul>
      {asboblar.length > 0 && <div className="mt-2 flex flex-wrap gap-2" data-testid="bitim-asboblar">{asboblar.map((a) => <Link key={a.kalit} className="rounded-lg border border-border px-3 py-1.5 hover:bg-surface-2" to={qobiqYoliga(a.yol)}>{t(a.nom)}</Link>)}</div>}
    </>
  );
}

export function ObyektSahifa({ obyekt, tab, nk }: { obyekt: BoshObyekt; tab: string | null; nk: NavKontekst }) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const [params, setP] = useSearchParams();
  const navigate = useNavigate();
  const sar = useSarlavha(kid, obyekt.id);
  const pasport = sar.data?.pasport ?? null;
  const bitimlar = sar.data?.bitimlar ?? [];
  // Sarlavha xatosi: egasimi noma'lum — owner-only tablar yashiriladi (fail-closed), faqat `faqatTomon` tab qoladi.
  const xato = sar.isError;
  const tablar = useMemo(() => sahifaTablari(nk, xato ? { egasimi: false } : pasport), [nk, pasport, xato]);
  // Sarlavha `kid == null` bo'lsa so'rov o'chiq: `isPending` doim true bo'lardi — skelet faqat haqiqiy yuklanishda.
  const yuklanmoqda = kid != null && sar.isPending;
  // Egasi emas (faqat tomon) bo'lsa birinchi ko'rinadigan tab — Bitimlar; pasport kelguncha sukut tab — ro'yxatdagi birinchisi.
  const faol = faolTab(tab, tablar);
  const tabRef = useAylanma<HTMLElement>(faol?.kod);
  const [ogir, setOgir] = useState<{ manzil: string; sarlavha: string } | null>(null);
  const bitimParam = /^\d{1,12}$/.test(params.get('bitim') ?? '') ? Number(params.get('bitim')) : null;
  const yangila = (f: (n: URLSearchParams) => void) => setP((p) => { const n = new URLSearchParams(p); f(n); return n; });
  const tabTanla = (kod: string) => { setOgir(null); yangila((n) => { n.set('tab', kod); n.delete('bitim'); }); };
  const bitimTanla = (id: number | null) => yangila((n) => { if (id == null) n.delete('bitim'); else n.set('bitim', String(id)); });
  /* Iframesiz asbob — /q/a/... ga o'tish (URL, F5, orqaga/ulashish ishlaydi); qolganlari shu tab ichida iframe zaxirasi. */
  const ogirOch = (manzil: string, sarlavha: string) => { if (nativKalit(manzil)) navigate(qobiqYoliga(manzil)); else setOgir({ manzil, sarlavha }); };
  const zanjirdanOch = (id: number) => yangila((n) => { n.set('tab', 'bitimlar'); n.set('bitim', String(id)); });

  let tana: ReactNode = null;
  if (yuklanmoqda && !ogir) tana = <div className="p-4" role="status" data-testid="obyekt-skelet"><div className="h-24 animate-pulse rounded-lg bg-surface-2" /></div>;
  else if (ogir) tana =<OgirOyna manzil={ogir.manzil} sarlavha={ogir.sarlavha} orqaga={() => setOgir(null)} />;
  else if (!faol || kid == null) tana = <p className="p-6 text-[15px] text-text-dim">{t('Bu obyektda ochiladigan bo‘lim yo‘q.')}</p>;
  else if (faol.kod === 'holat') tana = <SmetaFaktTab kid={kid} oid={obyekt.id} loyihaId={obyekt.loyihaId} nk={nk} ogirOch={ogirOch} />;
  else if (faol.kod === 'fakt') tana = <FaktTab oid={obyekt.id} nk={nk} ogirOch={ogirOch} />;
  else if (faol.kod === 'boshqa') tana = <BoshqaTab oid={obyekt.id} nk={nk} ogirOch={ogirOch} />;
  else if (faol.kod === 'hujjatlar') tana = <HujjatlarTab kid={kid} oid={obyekt.id} nk={nk} ogirOch={ogirOch} />;
  else tana = <BitimlarTab kid={kid} bitimlar={bitimlar} tanlangan={bitimParam} tanla={bitimTanla} />;

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="obyekt-oyna">
      <header className="flex flex-col gap-2 border-b border-border px-3 py-2" data-testid="obyekt-sarlavha-blok">
        <div className="flex items-center gap-2">
          <button type="button" aria-label={t('Orqaga')} onClick={() => yangila((n) => { for (const x of OYNA_PARAMLARI) n.delete(x); })} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /></button>
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold" data-testid="obyekt-sarlavha">{obyekt.nom}</h2>
          <ObyektOdamTugmasi oid={obyekt.id} obyektNom={obyekt.nom} />
        </div>
        {yuklanmoqda && <div className="h-5 w-2/3 animate-pulse rounded bg-surface-2" role="status" aria-label={t('Yuklanmoqda…')} />}
        {sar.isError && <p role="alert" className="text-[13px] text-warn" data-testid="sarlavha-xato">{sar.error instanceof Error ? sar.error.message : t('Obyekt ma’lumotini o‘qib bo‘lmadi')} <button type="button" className="underline" onClick={() => { void sar.refetch(); }}>{t('Qayta urinish')}</button></p>}
        {pasport && <Pasportsatri p={pasport} />}
        {bitimlar.length > 0 && <Zanjir bitimlar={bitimlar} och={zanjirdanOch} />}
        {pasport?.egasimi && sahifaKalitKorinadi('subpudrat', nk) && (
          <div className="flex flex-wrap gap-2" data-testid="obyekt-subpudrat">
            <Link to={`/q/a/subpudrat?bolim=ajratish&obyekt=${obyekt.id}`} data-testid="obyekt-ajratish" className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">{t('Ishlarni ajratish')}</Link>
            <Link to="/q/a/subpudrat" data-testid="obyekt-subchilar" className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">{t('Subpudratchilar')}</Link>
          </div>
        )}
        <Navbat kid={kid} oid={obyekt.id} />
      </header>
      {tablar.length > 0 && (
        <nav aria-label={t('Obyekt bo‘limlari')} ref={tabRef} data-testid="obyekt-tablar" className="qb-aylanma flex flex-shrink-0 gap-1 overflow-x-auto border-b border-border px-2">
          {tablar.map((x) => (
            <button key={x.kod} type="button" data-testid={`obyekt-tab-${x.kod}`} aria-current={faol?.kod === x.kod ? 'page' : undefined} onClick={() => tabTanla(x.kod)}
              className={`shrink-0 border-b-2 px-3 py-2.5 text-[15px] ${faol?.kod === x.kod ? 'border-accent font-semibold text-accent' : 'border-transparent text-text-dim hover:text-text'}`}>{t(x.nom)}</button>
          ))}
        </nav>
      )}
      <div className="min-h-0 flex-1">{tana}</div>
    </div>
  );
}

export default ObyektSahifa;
