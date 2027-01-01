/**
 * Bitim suhbati ko'rinishi (Telegram uslubi): qadalgan sarlavha (tomonlar, shartnoma, summa — MAVJUD /api/bitim dan, hisobsiz) +
 * zanjir kartalari lentasi (mavjud karta turlari: xabar, hujjat, imzo, ma'lumot, javob) + yozish qatori + tablar (so'ndirilgan
 * eski sahifalar). Barcha amallar mavjud POST /api/bitim (karta, karta_amal, taklif...). Ruxsat/ko'rinish serverda.
 */
import { Suspense, lazy, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, CheckCheck, FileText, Link2, Lock, PenLine, Reply, Send } from 'lucide-react';
import { t } from '../../i18n/til';
import { useAylanma } from '../useAylanma';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { bitimOl, bitimYoz, suhbatOl, yangiOperatsiya } from '../../api/t2-bitim';
import { hisobliTopshirishApi } from '../../api/t2-uk-topshirish';
import { pulMatni } from '../../lib/format-yagona';
import {
  KARTA_NOMI, QADAMLAR, QADAM_NOMI, ROL_NOMI, TUR_NOMI, asbobHavolalari, kartaDaraxti, menBajaraman, qadamHolati,
  type BitimTafsilot, type Karta, type KartaTuri, type KutilganRol, type QadamKalit, type Suhbat,
} from '../../lib/bitim/bitim';
import { qobiqYoliga } from '../reestr';
import { bitimTabi, bitimTablari } from './bitimTablar';

const BitimSahifaOyna = lazy(() => import('./BitimSahifaOyna'));
const TopshirishPanel = lazy(() => import('../../admin/bitim/TopshirishPanel').then((m) => ({ default: m.TopshirishPanel })));

type Havola = { havola: string; telegram_havola: string };
type YangiKarta = { qadam: QadamKalit; turi: KartaTuri; sarlavha: string; matn: string; kutilgan_rol: KutilganRol | null; ota_karta_id: number | null };
const SUHBAT = 'suhbat';
const TOPSHIRISH = 'topshirish';

/** Qadalgan sarlavha: tomonlar, shartnoma (manba), summa (faqat server bersa), holat chizig'i, asbob havolalari. */
export function BitimSarlavha({ b, orqaga }: { b: BitimTafsilot; orqaga: string }) {
  const qadamlar = qadamHolati(b.holat_chizigi);
  const tomonRef = useAylanma<HTMLUListElement>(b.tomonlar.length);
  const holatRef = useAylanma<HTMLOListElement>(b.holat);
  const asbobRef = useAylanma<HTMLDivElement>();
  const asboblar = asbobHavolalari(b.asboblar ?? []);
  const shartnoma = b.manba_jadval && /shartnoma/.test(b.manba_jadval) ? t('Shartnoma №{id}', { id: String(b.manba_id) }) : null;
  const summa = typeof b.summa_qqs_siz === 'number' ? b.summa_qqs_siz : null;
  return (
    <header className="flex-shrink-0 border-b border-border bg-surface px-3 py-2" data-testid="bitim-sarlavha">
      <div className="flex items-center gap-2">
        <Link to={orqaga} aria-label={t('Orqaga')} className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-md hover:bg-surface-2 md:hidden"><ArrowLeft size={18} aria-hidden="true" /></Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-semibold" data-testid="bitim-nom">{b.nom}</h2>
          <p className="truncate text-[13px] text-text-dim">{t(TUR_NOMI[b.turi] ?? b.turi_nom)} · {t(ROL_NOMI[b.mening_rolim])}{b.holat ? ` · ${b.holat}` : ''}</p>
        </div>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[12px] font-semibold text-accent-text">{t('Bitim')}</span>
      </div>
      <ul ref={tomonRef} className="qb-aylanma mt-2 flex gap-1.5 overflow-x-auto" data-testid="bitim-tomonlar" aria-label={t('Tomonlar')}>
        {b.tomonlar.map((x, i) => (
          <li key={i} className={`flex-none whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[13px] ${x.ozimiz ? 'border-accent bg-accent-soft text-accent-text' : 'border-border bg-surface-2'}`}>
            {t(ROL_NOMI[x.rol])}: {x.nom ?? '—'}{x.vakil_qilgan ? ` (${x.vakil_qilgan})` : ''}{x.ozimiz ? ` · ${t('siz')}` : ''}{x.holat === 'kutilmoqda' ? ` · ${t('kutilmoqda')}` : ''}
          </li>
        ))}
      </ul>
      {(shartnoma || summa != null || b.summa_yashirin) && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface-2 px-3 py-1.5 text-[13px]" data-testid="bitim-shartnoma">
          <FileText size={15} aria-hidden="true" className="text-text-dim" />
          {shartnoma && <span className="font-medium">{shartnoma}</span>}
          {summa != null && <span data-testid="bitim-summa">{t('Summa (QQS siz)')}: <b>{pulMatni(summa, 0)}</b></span>}
          {summa == null && b.summa_yashirin && <span data-testid="bitim-summa-yopiq" className="text-text-dim">{t('Summa sizga yopiq')}</span>}
        </p>
      )}
      <ol ref={holatRef} className="qb-aylanma mt-2 flex gap-x-3 overflow-x-auto whitespace-nowrap text-[13px]" data-testid="holat-chizigi" aria-label={t('Holat')}>
        {qadamlar.map((q) => (
          <li key={q.kalit} data-holat={q.holat} className={q.holat === 'joriy' ? 'font-bold text-accent-text' : q.holat === 'bajarildi' ? 'text-text' : 'text-text-dim'}>
            {q.holat === 'bajarildi' ? '●' : q.holat === 'joriy' ? '◐' : '○'} {t(QADAM_NOMI[q.kalit])}
          </li>
        ))}
      </ol>
      {asboblar.length > 0 && (
        <div ref={asbobRef} className="qb-aylanma mt-2 flex gap-1.5 overflow-x-auto" data-testid="bitim-asboblar">
          {asboblar.map((a) => <Link key={a.kalit} to={qobiqYoliga(a.yol)} className="flex-none rounded-lg border border-border px-2.5 py-0.5 text-[13px] hover:bg-surface-2">{t(a.nom)}</Link>)}
        </div>
      )}
    </header>
  );
}

const KARTA_BELGI: Record<KartaTuri, typeof FileText> = { xabar: Send, hujjat: FileText, imzo: PenLine, yuklama: Link2, javob: Reply };

function Balon({ k, javoblar, rol, band, onAmal, onJavob }: { k: Karta; javoblar: Karta[]; rol: Suhbat['mening_rolim']; band: boolean; onAmal: (id: number, a: 'imzola' | 'korildi') => void; onJavob: (id: number) => void }) {
  const kerak = menBajaraman(k, rol);
  const mening = k.muallif_rol === rol;
  const Belgi = KARTA_BELGI[k.turi];
  const oddiy = k.turi === 'xabar';
  return (
    <li data-testid="bitim-karta-qator" data-turi={k.turi} data-holat={k.holat} className={`flex flex-col ${mening ? 'items-end' : 'items-start'}`}>
      <div className={`max-w-[88%] rounded-2xl border px-3 py-2 text-[14px] md:max-w-[70%] ${mening ? 'border-accent/30 bg-accent-soft' : 'border-border bg-surface'} ${oddiy ? '' : 'min-w-[240px] shadow-sm'}`}>
        {!mening && <p className="text-[12px] font-semibold text-accent-text">{k.muallif_nom} · {t(ROL_NOMI[k.muallif_rol])}</p>}
        {!oddiy && (
          <p className="flex items-center gap-1.5 text-[12px] uppercase tracking-wide text-text-dim"><Belgi size={14} aria-hidden="true" />{t(KARTA_NOMI[k.turi])} · {t(QADAM_NOMI[k.qadam])}</p>
        )}
        <p className={oddiy ? 'whitespace-pre-wrap' : 'font-semibold'}>{oddiy && k.matn ? k.matn : k.sarlavha}</p>
        {!oddiy && k.matn && <p className="whitespace-pre-wrap text-text-dim">{k.matn}</p>}
        {k.holat === 'bajarildi' && (
          <p className="mt-1 flex items-center gap-1 text-[12px] text-ok" data-testid="karta-bajarildi">
            {k.bajardi_usul === 'havola' ? <Check size={14} aria-hidden="true" /> : <CheckCheck size={14} aria-hidden="true" />}
            {k.bajardi_nom ?? ''}{k.bajardi_usul === 'havola' ? ` · ${t('havola orqali, tasdiqlanmagan')}` : ''}
          </p>
        )}
        {k.holat === 'ochiq' && k.kutilgan_rol && <p className="mt-1 text-[12px] text-warn">{t('Kutilmoqda: {rol}', { rol: t(ROL_NOMI[k.kutilgan_rol]) })}</p>}
        {javoblar.map((j) => <p key={j.id} className="mt-1 border-l-2 border-border pl-2 text-[13px]"><span className="text-text-dim">{j.muallif_nom}:</span> {j.matn || j.sarlavha}</p>)}
        {(kerak || k.turi !== 'javob') && (
          <div className="mt-2 flex flex-wrap gap-2">
            {kerak && k.turi === 'imzo' && <button type="button" disabled={band} onClick={() => onAmal(k.id, 'imzola')} className="rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent disabled:opacity-50">{t('Imzolash')}</button>}
            {kerak && k.turi !== 'imzo' && <button type="button" disabled={band} onClick={() => onAmal(k.id, 'korildi')} className="rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent disabled:opacity-50">{t('Ko‘rdim')}</button>}
            {k.turi !== 'javob' && <button type="button" disabled={band} onClick={() => onJavob(k.id)} className="rounded-lg border border-border px-3 py-1.5 text-[13px] hover:bg-surface-2 disabled:opacity-50">{t('Javob yozish')}</button>}
          </div>
        )}
        <p className="mt-1 text-right text-[11px] text-text-dim">{new Date(k.yaratildi).toLocaleString()}</p>
      </div>
    </li>
  );
}

export function Lenta({ s, band, onAmal, onJavob }: { s: Suhbat; band: boolean; onAmal: (id: number, a: 'imzola' | 'korildi') => void; onJavob: (id: number) => void }) {
  const daraxt = useMemo(() => kartaDaraxti(s.kartalar), [s.kartalar]);
  if (daraxt.length === 0) return <p data-testid="bitim-suhbat-bosh" className="m-auto max-w-xs text-center text-[14px] text-text-dim">{t('Bu bitimda hali karta yo‘q. Birinchi xabar yoki hujjatni yuboring.')}</p>;
  let oxirgi: QadamKalit | null = null;
  return (
    <ul className="flex flex-col gap-2" data-testid="bitim-lenta">
      {daraxt.flatMap(({ karta, javoblar }) => {
        const bosh = karta.qadam !== oxirgi; oxirgi = karta.qadam;
        return [
          ...(bosh ? [<li key={`q${karta.id}`} className="my-1 self-center rounded-full bg-surface-2 px-3 py-0.5 text-[12px] font-semibold text-text-dim" data-testid="qadam-ajratgich">{t(QADAM_NOMI[karta.qadam])}</li>] : []),
          <Balon key={karta.id} k={karta} javoblar={javoblar} rol={s.mening_rolim} band={band} onAmal={onAmal} onJavob={onJavob} />,
        ];
      })}
    </ul>
  );
}

function Yozish({ joriy, onYoz, ota, onBekor }: { joriy: QadamKalit; onYoz: { (k: YangiKarta): Promise<string | null> }; ota: number | null; onBekor: () => void }) {
  const [matn, setMatn] = useState('');
  const [sarlavha, setSarlavha] = useState('');
  const [turi, setTuri] = useState<KartaTuri>('xabar');
  const [qadam, setQadam] = useState<QadamKalit>(joriy);
  const [kutilgan, setKutilgan] = useState<KutilganRol | ''>('');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const murakkab = !ota && turi !== 'xabar';
  const bosh = ota ? matn.trim() === '' : murakkab ? sarlavha.trim() === '' || (turi === 'imzo' && !kutilgan) : matn.trim() === '';
  const yubor = async (e: FormEvent) => {
    e.preventDefault();
    if (bosh) return;
    setBand(true);
    const m = matn.trim();
    const err = await onYoz(ota
      ? { qadam, turi: 'javob', sarlavha: t('Javob'), matn: m, kutilgan_rol: null, ota_karta_id: ota }
      : { qadam, turi, sarlavha: murakkab ? sarlavha.trim() : (m.split('\n')[0] || m).slice(0, 200), matn: m, kutilgan_rol: kutilgan || null, ota_karta_id: null });
    setBand(false); setXato(err ?? '');
    if (!err) { setMatn(''); setSarlavha(''); setKutilgan(''); setTuri('xabar'); }
  };
  const tanlov = 'rounded-lg border border-border bg-surface px-2 py-1.5 text-[13px]';
  return (
    <form onSubmit={(e) => void yubor(e)} data-testid="bitim-karta-forma" className="flex-shrink-0 border-t border-border bg-surface px-3 py-2">
      {xato && <p role="alert" className="mb-1 text-[13px] text-warn">{xato}</p>}
      {ota && <p className="mb-1 text-[13px] text-text-dim">{t('Javob yozilmoqda')} <button type="button" onClick={onBekor} className="underline">{t('Bekor')}</button></p>}
      {!ota && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          <select aria-label={t('Karta turi')} className={tanlov} value={turi} onChange={(e) => setTuri(e.target.value as KartaTuri)}>
            {(['xabar', 'hujjat', 'imzo', 'yuklama'] as KartaTuri[]).map((x) => <option key={x} value={x}>{t(KARTA_NOMI[x])}</option>)}
          </select>
          {murakkab && (
            <>
              <select aria-label={t('Qadam')} className={tanlov} value={qadam} onChange={(e) => setQadam(e.target.value as QadamKalit)}>{QADAMLAR.map((q) => <option key={q} value={q}>{t(QADAM_NOMI[q])}</option>)}</select>
              <select aria-label={t('Kimdan javob kerak')} className={tanlov} value={kutilgan} onChange={(e) => setKutilgan(e.target.value as KutilganRol | '')}>
                <option value="">{t('Javob shart emas')}</option>
                {(['buyurtmachi', 'ijrochi', 'nazoratchi'] as KutilganRol[]).map((r) => <option key={r} value={r}>{t(ROL_NOMI[r])}</option>)}
              </select>
            </>
          )}
        </div>
      )}
      {murakkab && <input aria-label={t('Sarlavha')} placeholder={t('Sarlavha')} value={sarlavha} maxLength={200} onChange={(e) => setSarlavha(e.target.value)} className="mb-1.5 w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-[14px]" />}
      <div className="flex items-end gap-2">
        <textarea aria-label={t('Matn')} placeholder={t('Xabar yozing…')} value={matn} maxLength={4000} rows={1} onChange={(e) => setMatn(e.target.value)} className="max-h-32 min-h-[40px] min-w-0 flex-1 resize-none rounded-2xl border border-border bg-surface-2 px-3 py-2 text-[14px]" />
        <button type="submit" disabled={band || bosh} aria-label={t('Yuborish')} className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-50"><Send size={18} aria-hidden="true" /></button>
      </div>
    </form>
  );
}

function TaklifBlok({ kid, id, b, s, superadmin, yangila, xatoBer }: { kid: number; id: number; b: BitimTafsilot; s: Suhbat; superadmin: boolean; yangila: { (): Promise<unknown> }; xatoBer: (e: string) => void }) {
  const [havola, setHavola] = useState<Havola | null>(null);
  const kutayotgan = b.tomonlar.find((x) => x.holat === 'kutilmoqda');
  const faol = s.takliflar.some((x) => x.faol);
  const yarat = async (usul: 'havola' | 'telegram') => {
    const r = await bitimYoz<Havola>({ amal: 'taklif', kompaniya_id: kid, bitim_id: id, kirish_usuli: usul, soat: 168, operation_id: yangiOperatsiya() });
    if (!r.ok) { xatoBer(r.error); return; }
    setHavola({ havola: r.natija.havola, telegram_havola: r.natija.telegram_havola }); await yangila();
  };
  const bekor = async () => { const r = await bitimYoz({ amal: 'taklif_bekor', kompaniya_id: kid, bitim_id: id }); if (!r.ok) { xatoBer(r.error); return; } setHavola(null); await yangila(); };
  const chiqar = async (mid: number) => { const r = await bitimYoz({ amal: 'mehmon_chiqar', kompaniya_id: kid, bitim_id: id, mehmon_id: mid }); if (!r.ok) { xatoBer(r.error); return; } await yangila(); };
  const mehmonlar = s.mehmonlar.filter((m) => m.holat === 'faol');
  if (!(kutayotgan && superadmin) && mehmonlar.length === 0) return null;
  const tugma = 'rounded-lg border border-border px-3 py-1.5 text-[13px] hover:bg-surface-2';
  return (
    <section className="mb-2 rounded-xl border border-border bg-surface px-3 py-2 text-[13px]" data-testid="bitim-taklif">
      {kutayotgan && superadmin && (
        <div className="flex flex-col gap-1.5">
          <p>{t('{rol} hali tizimda yo‘q: {nom}', { rol: t(ROL_NOMI[kutayotgan.rol]), nom: kutayotgan.nom ?? '—' })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={tugma} onClick={() => void yarat('havola')}>{t('Taklif havolasi yaratish')}</button>
            <button type="button" className={tugma} onClick={() => void yarat('telegram')}>{t('Telegram havolasi')}</button>
            {faol && <button type="button" className={tugma} onClick={() => void bekor()}>{t('Takliflarni bekor qilish')}</button>}
          </div>
          {havola && (
            <div data-testid="bitim-taklif-havola" className="flex flex-col gap-1">
              <input readOnly aria-label={t('Havola')} value={havola.havola} onFocus={(e) => e.currentTarget.select()} className="w-full rounded border border-border bg-surface-2 px-2 py-1" />
              <input readOnly aria-label={t('Telegram havolasi')} value={havola.telegram_havola} onFocus={(e) => e.currentTarget.select()} className="w-full rounded border border-border bg-surface-2 px-2 py-1" />
              <small className="text-text-dim">{t('Havola 7 kun amal qiladi. Uni faqat shu tomonga yuboring.')}</small>
            </div>
          )}
        </div>
      )}
      {mehmonlar.length > 0 && (
        <div data-testid="bitim-mehmonlar" className="mt-1 flex flex-col gap-1">
          <small className="text-text-dim">{t('Kirganlar')}</small>
          {mehmonlar.map((m) => <div key={m.id} className="flex items-center gap-2"><span>{m.ism}</span>{superadmin && <button type="button" className={tugma} onClick={() => void chiqar(m.id)}>{t('Chiqarish')}</button>}</div>)}
        </div>
      )}
    </section>
  );
}

export default function BitimChat({ kid, id, tab, superadmin, orqaga, tabYoli }: { kid: number; id: number; tab: string | null; superadmin: boolean; orqaga: string; tabYoli: (tab: string | null) => string }) {
  const qc = useQueryClient();
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [ota, setOta] = useState<number | null>(null);
  const tafsilot = useQuery({ queryKey: ['qobiq-bitim', 'tafsilot', kid, id], staleTime: 60_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await bitimOl(kid, id); if (!r.ok) throw new Error(r.error); return r.natija; } });
  const suhbat = useQuery({ queryKey: ['qobiq-bitim', 'suhbat', kid, id], staleTime: 15_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await suhbatOl(kid, id); if (!r.ok) throw new Error(r.error); return r.natija; } });
  const yangila = () => Promise.all([qc.invalidateQueries({ queryKey: ['qobiq-bitim', 'suhbat', kid, id] }), qc.invalidateQueries({ queryKey: ['qobiq-bitim', 'royxat', kid] })]);

  const b = tafsilot.data ?? null;
  const s = suhbat.data ?? null;
  const tablar = useMemo(() => (b ? bitimTablari(b, superadmin) : []), [b, superadmin]);
  const ukTab = b?.turi === 'uk_topshirish';
  const faolTab = tab === TOPSHIRISH && ukTab ? TOPSHIRISH : tab && tablar.some((x) => x.kod === tab) ? tab : SUHBAT;
  const topshirishApi = useMemo(() => (ukTab ? hisobliTopshirishApi(kid, id) : null), [ukTab, kid, id]);
  const tabRef = useAylanma<HTMLElement>(faolTab + '|' + tablar.length);
  const joriyQadam: QadamKalit = b?.holat_chizigi?.joriy ?? 'kelishuv';

  const onAmal = async (kartaId: number, amal: 'imzola' | 'korildi') => {
    setBand(true);
    const r = await bitimYoz({ amal: 'karta_amal', kompaniya_id: kid, bitim_id: id, karta_id: kartaId, amal_turi: amal });
    setBand(false);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); await yangila();
  };
  const onYoz = async (k: YangiKarta): Promise<string | null> => {
    const r = await bitimYoz({ amal: 'karta', kompaniya_id: kid, bitim_id: id, operation_id: yangiOperatsiya(), ...k });
    if (!r.ok) return r.error;
    setOta(null); await yangila(); return null;
  };

  if (tafsilot.isError) {
    return (
      <div className="m-auto flex max-w-xs flex-col items-center gap-2 p-6 text-center" data-testid="bitim-yopiq">
        <Lock size={28} aria-hidden="true" className="text-text-dim" />
        <p className="font-semibold">{t('Bu bitim sizga ko‘rinmaydi yoki topilmadi')}</p>
        <p className="text-[13px] text-text-dim">{t('Faqat tomonlar bitim suhbatini ko‘radi.')}</p>
        <Link to={orqaga} className="rounded-lg border border-border px-3 py-1.5 text-[14px] hover:bg-surface-2">{t('Bitimlarga qaytish')}</Link>
      </div>
    );
  }
  if (!b) return <div className="m-auto" role="status"><SahifaYuklanmoqda /></div>;
  const tabBelgi = (faol: boolean) => `flex-none whitespace-nowrap rounded-full px-3 py-1 text-[13px] ${faol ? 'bg-accent font-semibold text-on-accent' : 'bg-surface-2 text-text-dim hover:text-text'}`;
  const faolTabObj = bitimTabi(faolTab);
  const lentaYuklashXato = suhbat.isError;
  const lentaHolat = lentaYuklashXato
    ? <p role="alert" className="text-[14px] text-warn">{t('Suhbatni yuklab bo‘lmadi')}</p>
    : <SahifaYuklanmoqda />;
  const lentaBlok = s ? <Lenta s={s} band={band} onAmal={(i, a) => void onAmal(i, a)} onJavob={setOta} /> : lentaHolat;
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col" data-testid="bitim-chat">
      <BitimSarlavha b={b} orqaga={orqaga} />
      {(tablar.length > 0 || ukTab) && (
        <nav ref={tabRef} className="qb-aylanma flex flex-shrink-0 gap-1.5 overflow-x-auto border-b border-border bg-surface px-3 py-1.5" aria-label={t('Bitim bo‘limlari')} data-testid="bitim-tablar">
          <Link to={tabYoli(null)} data-testid="bitim-tab-suhbat" aria-current={faolTab === SUHBAT ? 'page' : undefined} className={tabBelgi(faolTab === SUHBAT)}>{t('Suhbat')}</Link>
          {ukTab && <Link to={tabYoli(TOPSHIRISH)} data-testid="bitim-tab-topshirish" aria-current={faolTab === TOPSHIRISH ? 'page' : undefined} className={tabBelgi(faolTab === TOPSHIRISH)}>{t('Topshirish-qabul')}</Link>}
          {tablar.map((x) => <Link key={x.kod} to={tabYoli(x.kod)} data-testid={`bitim-tab-${x.kod}`} aria-current={faolTab === x.kod ? 'page' : undefined} className={tabBelgi(faolTab === x.kod)}>{t(x.nom)}</Link>)}
        </nav>
      )}
      {faolTab === SUHBAT && (
        <>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3" data-testid="bitim-lenta-oyna">
            {xato && <p role="alert" className="mb-2 text-[13px] text-warn">{xato}</p>}
            {s && <TaklifBlok kid={kid} id={id} b={b} s={s} superadmin={superadmin} yangila={yangila} xatoBer={setXato} />}
            {lentaBlok}
          </div>
          <Yozish key={ota ?? 'yangi'} joriy={joriyQadam} onYoz={onYoz} ota={ota} onBekor={() => setOta(null)} />
        </>
      )}
      {faolTab === TOPSHIRISH && topshirishApi && (
        <div className="min-h-0 flex-1 overflow-y-auto p-3" data-testid="bitim-topshirish">
          <Suspense fallback={<SahifaYuklanmoqda />}><TopshirishPanel api={topshirishApi} vakilYoq={!b.tomonlar.some((x) => x.rol === 'nazoratchi' && x.holat === 'faol')} /></Suspense>
        </div>
      )}
      {faolTabObj && faolTab !== SUHBAT && faolTab !== TOPSHIRISH && (
        <div className="flex min-h-0 flex-1 flex-col" data-testid="bitim-tab-oyna">
          <Suspense fallback={<SahifaYuklanmoqda />}><BitimSahifaOyna tab={faolTabObj} /></Suspense>
        </div>
      )}
    </div>
  );
}
