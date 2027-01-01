/**
 * Bosh o'ng oynasi (Variant A): «Bugun» (Holat kartalari, Sizdan kutilmoqda, Oxirgi ochilganlar, Tez amallar) va native «Kutilmoqda»
 * (iframe o'rniga A kartalari). Ma'lumot MAVJUD manbalardan (useKutilmoqda, obyektlar ro'yxati, push o'qilmagan) — yangi og'ir so'rov yo'q.
 * Kutilmoqda kartasi hech narsani qaror qilmaydi: «Ochish» qaror chiqariladigan mavjud oqimga olib boradi (kartaHavolasi).
 */
import { Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { useAylanma } from './useAylanma';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, Clock, HardHat, Inbox, MessageSquare, PenLine, Upload, type LucideIcon } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { sanaMatn } from '../umumiy/ui/tizim/format';
import { kartaXulosasi } from '../lib/kutilmoqda/navbat';
import { kartaHavolasi, turSanoq, type Karta, type KartaTuri } from '../lib/kutilmoqda/kutilmoqda';
import { useNavKontekst } from './useNavKontekst';
import { useBoshKutilmoqda } from './useBoshKutilmoqda';
import { qobiqYoliga, sahifaKalitKorinadi, type Oxirgi } from './reestr';
import { rangUslubi, type AsbobRang } from './asbobKatalog';
import { rolTugmalari } from '../lib/reestr/tomonProfil';
import type { KartaId } from '../components/vizual/RahbarKartalari';
import { KeyingiQadamQatori } from '../admin/components/KeyingiQadamQatori';

/* Grafik kutubxonasi bilan og'ir: Bosh ro'yxati uni kutmaydi. */
const RahbarKartalari = lazy(() => import('../components/vizual/RahbarKartalari').then((m) => ({ default: m.RahbarKartalari })));

/** Rahbarning uch savoli birinchi ekranda: pulim qayerda, kim kechiktiryapti, qaysi obyekt zararda. */
const RAHBAR_ROLLARI = new Set(['boss', 'rahbar', 'director']);
const RAHBAR_KARTALARI: readonly KartaId[] = ['qotgan', 'kechikish', 'zarar'];

/** Bo'sh holat dizayni: katta yumshoq ikon + sarlavha + bir qator izoh (+ ixtiyoriy amal). */
export function BoshHolat({ ikon: Ikon, sarlavha, matn, amal, testid }: { ikon: LucideIcon; sarlavha: string; matn?: string; amal?: ReactNode; testid?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-surface px-4 py-7 text-center" data-testid={testid}>
      <span className="grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-accent-text" aria-hidden="true"><Ikon size={26} strokeWidth={1.7} /></span>
      <p className="text-[15px] font-semibold">{sarlavha}</p>
      {matn && <p className="max-w-[320px] text-[13px] text-text-dim">{matn}</p>}
      {amal}
    </div>
  );
}

function HolatKarta({ id, ikon: Ikon, rang, qiymat, nom, izoh, onClick }: { id: string; ikon: LucideIcon; rang: AsbobRang; qiymat: ReactNode; nom: string; izoh?: string; onClick?: () => void }) {
  const ichki = (
    <>
      <span className="grid h-10 w-10 flex-none place-items-center rounded-xl" style={rangUslubi(rang)} aria-hidden="true"><Ikon size={20} strokeWidth={1.8} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[24px] font-bold leading-none" data-testid={`${id}-qiymat`}>{qiymat}</span>
        <span className="mt-1 block truncate text-[13px] font-medium">{nom}</span>
        {izoh && <span className="block truncate text-[12px] text-text-dim">{izoh}</span>}
      </span>
    </>
  );
  const sinf = 'flex w-full items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left';
  return onClick
    ? <button type="button" data-testid={id} onClick={onClick} className={`${sinf} hover:bg-surface-3`}>{ichki}</button>
    : <div data-testid={id} className={sinf}>{ichki}</div>;
}

/** Raqam o'rniga bitta rasm va bitta jumla: kutilayotgan ishlarning qanchasi kechikkan (mavjud ro'yxatdan). */
function KechikishUlushi({ jami, kechikkan }: { jami: number; kechikkan: number }) {
  return (
    <div className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5" data-testid="holat-ulush">
      <span aria-hidden="true" className="h-2 w-24 flex-none overflow-hidden rounded-full" style={{ background: 'var(--ok)' }}>
        <span className="block h-full" style={{ width: `${Math.min(100, (kechikkan / jami) * 100)}%`, background: 'var(--warn)' }} />
      </span>
      <p className="min-w-0 text-[13px]">{kechikkan > 0
        ? t('{jami} ta ishdan {soni} tasining muddati oʻtgan — avval shularni oching.', { jami, soni: kechikkan })
        : t('Sizni {jami} ta ish kutyapti, muddati oʻtgani yoʻq.', { jami })}</p>
    </div>
  );
}

const TUR_IKON: Record<KartaTuri, LucideIcon> = { imzo: PenLine, tasdiq: CheckCircle2, javob: MessageSquare, yuklash: Upload };
const TUR_NOMI: Record<KartaTuri, string> = { imzo: 'Imzo', tasdiq: 'Tasdiq', javob: 'Javob', yuklash: 'Yuklash' };

function KutilmoqdaKarta({ c, onOchish }: { c: Karta; onOchish: () => void }) {
  const Ikon = TUR_IKON[c.tur] ?? Inbox;
  const x = kartaXulosasi(c);
  return (
    <li>
      <button type="button" onClick={onOchish} data-testid="kutilmoqda-karta"
        className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 py-3 text-left hover:bg-surface-3">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-xl" style={rangUslubi(c.kechikkan ? 'warn' : 'accent')} aria-hidden="true"><Ikon size={20} strokeWidth={1.8} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            {c.oqilmagan && <span className="h-2 w-2 flex-none rounded-full bg-accent" data-testid="yangi-belgi" aria-label={t('Yangi')} />}
            <span className="truncate text-[15px] font-semibold">{c.sarlavha}</span>
          </span>
          {x && <span className="block text-[13px] text-text" data-testid="karta-xulosa">{t(x.matn, x.params)}</span>}
          <span className="block truncate text-[13px] text-text-dim">
            {t(c.manba_jadval === 't2_topshiriq' ? 'Topshiriq' : TUR_NOMI[c.tur])}{c.kimdan ? ` · ${c.kimdan}` : ''}{c.muddat ? ` · ${t('Muddat: {sana}', { sana: sanaMatn(c.muddat) })}` : ''}
          </span>
        </span>
        {c.kechikkan && <span className="flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold" style={rangUslubi('warn')}>{t('Kechikkan')}</span>}
        <span className="flex-none rounded-[10px] bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent">{t('Ochish')}</span>
      </button>
    </li>
  );
}

/** «Ochish» aynan o'sha yozuvni ochadi: topshiriq o'z oynasida (umumiy ro'yxat emas), qolganlari mavjud havola bilan. */
const ochishYoli = (c: Karta) => (c.manba_jadval === 't2_topshiriq' ? `/q/bosh?k=1&topshiriq=${c.manba_id}` : qobiqYoliga(kartaHavolasi(c)));

/** «Kutilmoqda» (native, A): tur chiplari + kartalar. Eski /admin/kutilmoqda sahifasi o'z joyida (to'liq ko'rinish havolasi). */
export function KutilmoqdaOyna({ orqaga }: { orqaga?: ReactNode }) {
  const k = useKompaniya();
  const navigate = useNavigate();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const kut = useBoshKutilmoqda(kid);
  const [tur, setTur] = useState<KartaTuri | ''>('');
  const turRef = useAylanma<HTMLDivElement>(tur);
  const hammasi = useMemo(() => kut.data?.qatorlar ?? [], [kut.data]);
  const sanoq = useMemo(() => turSanoq(hammasi), [hammasi]);
  const royxat = hammasi.filter((c) => !tur || c.tur === tur);
  const chip = (faol: boolean) => `h-9 flex-none rounded-full border px-3.5 text-[13px] font-medium ${faol ? 'border-transparent bg-accent text-on-accent' : 'border-border bg-surface hover:bg-surface-3'}`;
  return (
    <div className="h-full overflow-y-auto" data-testid="kutilmoqda-oyna">
      <div className="mx-auto flex max-w-[760px] flex-col gap-3 p-4 md:p-6">
        <div className="flex items-center gap-2">{orqaga}<h2 className="text-[20px] font-bold">{t('Sizdan kutilmoqda')}{kut.data ? <span className="ml-2 text-[15px] font-normal text-text-dim">{kut.data.jami}</span> : null}</h2></div>
        {kid == null && <BoshHolat ikon={Building2} sarlavha={t('Avval yuqoridan ish joyini tanlang.')} testid="kutilmoqda-ish-joyi-yoq" />}
        {kid != null && kut.isError && <BoshHolat ikon={Inbox} sarlavha={t('Ro‘yxatni yuklab bo‘lmadi')} amal={<button type="button" onClick={() => void kut.refetch()} className="mt-1 rounded-[10px] border border-border px-3 py-1.5 text-[13px] font-medium hover:bg-surface-3">{t('Qayta urinish')}</button>} testid="kutilmoqda-xato" />}
        {kid != null && !kut.isError && hammasi.length > 0 && (
          <div ref={turRef} className="qb-aylanma flex gap-2 overflow-x-auto" role="tablist">
            <button type="button" role="tab" aria-selected={tur === ''} className={chip(tur === '')} onClick={() => setTur('')}>{t('Hammasi')} · {hammasi.length}</button>
            {(Object.keys(TUR_NOMI) as KartaTuri[]).filter((x) => sanoq[x] > 0).map((x) => <button key={x} type="button" role="tab" aria-selected={tur === x} data-testid={`kutilmoqda-tur-${x}`} className={chip(tur === x)} onClick={() => setTur(x)}>{t(TUR_NOMI[x])} · {sanoq[x]}</button>)}
          </div>
        )}
        {kid != null && kut.isPending && <div className="h-16 animate-pulse rounded-xl bg-surface-2" />}
        {kid != null && kut.data && hammasi.length === 0 && <BoshHolat ikon={CheckCircle2} sarlavha={t('Hammasi tayyor')} matn={t('Hozircha sizdan hech narsa kutilmayapti')} testid="kutilmoqda-bosh" />}
        <ul className="flex flex-col gap-2">{royxat.map((c) => <KutilmoqdaKarta key={`${c.manba_jadval}:${c.manba_id}`} c={c} onOchish={() => navigate(ochishYoli(c))} />)}</ul>
      </div>
    </div>
  );
}

/** «Bugun» (Bosh o'ng paneli): 3 Holat kartasi + Sizdan kutilmoqda + Oxirgi ochilganlar + Tez amallar. Hech qaysi blok «Hozircha hech narsa» matni emas — bo'sh holat dizayni. */
export function BugunOyna({ oxirgi, qosh, obyektSoni, oqilmagan, onKutilmoqda, tezTomon, birinchi }: { oxirgi: Oxirgi[]; qosh: ReactNode; obyektSoni: number | string; oqilmagan: number; onKutilmoqda: () => void;
  /** Tomon turiga mos tez amallar (berilsa rol tugmalari o'rniga). */
  tezTomon?: readonly { kalit: string; nom: string; qobiqYol: string }[];
  /** Tomon ish joyining asosiy bloki (subpudratchi: «Mening ishlarim») — sahifa tepasida. */
  birinchi?: ReactNode }) {
  const navigate = useNavigate();
  const k = useKompaniya();
  const nk = useNavKontekst();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const kut = useBoshKutilmoqda(kid);
  const kartalar = (kut.data?.qatorlar ?? []).slice(0, 4);
  const kechikkan = (kut.data?.qatorlar ?? []).filter((c) => c.kechikkan).length;
  /* Har rolning o'z tugmalari (tomonProfil): buxgalterga «Moliya», kadrga «Kadrlar» — hammaga bir xil «Fakt» emas. */
  const tez = tezTomon ?? (nk.superadmin ? ['fakt', 'f2-tayyorlash'] : rolTugmalari(nk.rol)).flatMap((x) => { const s = sahifaKalitKorinadi(x, nk); return s ? [s] : []; });
  const h2 = 'mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim';
  const oxirgilar = oxirgi.slice(0, 5);
  return (
    <div className="h-full overflow-y-auto" data-testid="bugun-oyna">
      <div className="mx-auto max-w-[760px] p-4 md:p-6">
        <h2 className="mb-4 text-[24px] font-bold leading-tight">{t('Bugun')}</h2>
        <KeyingiQadamQatori yol={qobiqYoliga} className="mb-4" />
        {birinchi && <div className="mb-6 empty:mb-0 has-[>:empty]:mb-0">{birinchi}</div>}
        <section className="mb-6" data-testid="bugun-holat">
          <h3 className={h2}>{t('Holat')}</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <HolatKarta id="holat-obyektlar" ikon={HardHat} rang="accent" qiymat={obyektSoni} nom={t('Obyektlar')} />
            <HolatKarta id="holat-kutilmoqda" ikon={Clock} rang={kechikkan > 0 ? 'warn' : 'ok'} qiymat={kut.data ? kut.data.jami : '—'} nom={t('Sizdan kutilmoqda')} izoh={kechikkan > 0 ? t('Kechikkan') + ': ' + kechikkan : undefined} onClick={onKutilmoqda} />
            <HolatKarta id="holat-oqilmagan" ikon={MessageSquare} rang={oqilmagan > 0 ? 'accent' : 'dim'} qiymat={oqilmagan} nom={t('O‘qilmagan suhbatlar')} />
          </div>
          {!!kut.data?.qatorlar?.length && <KechikishUlushi jami={kut.data.qatorlar.length} kechikkan={kechikkan} />}
        </section>
        {kid != null && !nk.superadmin && RAHBAR_ROLLARI.has(nk.rol) && nk.permissions?.includes('financial.read') && (
          <section className="mb-6" data-testid="bugun-rahbar">
            <h3 className={h2}>{t('Pul va kechikish')}</h3>
            <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-surface-2" />}><RahbarKartalari kid={kid} kartalar={RAHBAR_KARTALARI} yol={(id) => qobiqYoliga(`/admin/moliya?tab=${id}`)} /></Suspense>
          </section>
        )}
        <section className="mb-6" data-testid="bugun-kutilmoqda">
          <h3 className={h2}>{t('Sizdan kutilmoqda')}{kut.data ? ` · ${kut.data.jami}` : ''}</h3>
          {/* Son faqat joriy ish joyiniki; bot barcha ish joylarini qo'shib sanaydi — farq shundan ekanini aytamiz. */}
          {kid != null && (k.kompaniyalar?.length ?? 0) > 1 && <p className="mb-2 text-[13px] text-text-dim" data-testid="kutilmoqda-ish-joyi">{t('Faqat shu ish joyi: {kompaniya}. Telegram bot barcha ish joylaringizni qo‘shib sanaydi.', { kompaniya: k.joriy?.nom ?? '' })}</p>}
          {kut.data && kartalar.length === 0 &&<BoshHolat ikon={CheckCircle2} sarlavha={t('Hammasi tayyor')} matn={t('Hozircha sizdan hech narsa kutilmayapti')} testid="bugun-kutilmoqda-bosh" />}
          <ul className="flex flex-col gap-2">{kartalar.map((c) => <KutilmoqdaKarta key={`${c.manba_jadval}:${c.manba_id}`} c={c} onOchish={() => navigate(ochishYoli(c))} />)}</ul>
        </section>
        <section className="mb-6" data-testid="bugun-oxirgi">
          <h3 className={h2}>{t('Oxirgi ochilganlar')}</h3>
          {oxirgilar.length === 0
            ? <BoshHolat ikon={Inbox} sarlavha={t('Bu yerda oxirgi ochganlaringiz turadi')} matn={t('Obyekt yoki asbobni oching — u shu yerda paydo bo‘ladi.')} testid="bugun-oxirgi-bosh" />
            : <div className="flex flex-wrap gap-2">{oxirgilar.map((x) => <Link key={`${x.tur}:${x.kalit}`} to={x.yol} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-2 text-[14px] font-medium hover:bg-surface-3">{x.tur === 'obyekt' ? <HardHat size={16} aria-hidden="true" /> : <Clock size={16} aria-hidden="true" />}{x.nom}</Link>)}</div>}
        </section>
        <section data-testid="bugun-tez">
          <h3 className={h2}>{t('Tez amallar')}</h3>
          <div className="flex flex-wrap gap-2">
            {tez.map((s) => <Link key={s.kalit} to={s.qobiqYol} className="rounded-[10px] bg-accent px-4 py-2.5 text-[15px] font-semibold text-on-accent hover:opacity-90">{s.nom}</Link>)}
            {qosh}
          </div>
        </section>
      </div>
    </div>
  );
}