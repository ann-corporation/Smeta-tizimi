/**
 * /uy/:slug — Uy sotish OCHIQ sahifasi (KIRMASDAN): turar-joy majmuasi shaxmatkasi, narx m², planirovka, filtr, so'rov qoldirish.
 * Mobil-birinchi. Ma'lumot: GET /api/uy-ochiq?slug= (R2 snapshot, edge kesh; bazaga har ko'rishda kirmaydi). Mijoz/bitim/to'lov ma'lumoti YO'Q.
 * Shaxmatka mantig'i admin bilan umumiy (lib/sotuv/shaxmatka-korinish). Narx bazadan tayyor; bu yerda hisob yo'q.
 */
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { t } from '../i18n/til';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';
import type { Birlik } from '../api/t2-sotuv';
import { HOLAT_NUQTA, HOLAT_RANG } from '../lib/sotuv/shaxmatka-korinish';
import {
  OCHIQ_BOSH_FILTR, binoShaxmatka, boshRoyxat, birlikShaklida, chorak, ochiqFiltrBormi, ochiqMos, telHavola, telegramHavola, xonaVariantlari,
  type OchiqFiltr, type OchiqSnapshot,
} from '../lib/sotuv/ochiq-korinish';
import { BirlikVaraq, SorovForma } from './UyOchiqForma';
import { m2Matn, pulQisqa } from './korinish';

const katta = 'flex min-h-[48px] items-center justify-center rounded-xl px-4 text-[16px] font-semibold';
const chip = (faol: boolean) => `min-h-[40px] rounded-full border px-3 text-[14px] ${faol ? 'border-accent bg-accent/10 font-semibold text-accent' : 'border-border text-text-dim'}`;
const sonOl = (s: string): number | null => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null; };

type Yuk = { holat: 'yuklanmoqda' } | { holat: 'topilmadi' } | { holat: 'xato' } | { holat: 'tayyor'; snap: OchiqSnapshot };

export default function UyOchiq() {
  const { slug = '' } = useParams();
  const [yuk, setYuk] = useState<Yuk>({ holat: 'yuklanmoqda' });
  useEffect(() => {
    let bekor = false;
    setYuk({ holat: 'yuklanmoqda' });
    fetch('/api/uy-ochiq?slug=' + encodeURIComponent(slug))
      .then(async (r) => {
        if (r.status === 404 || r.status === 400) return !bekor && setYuk({ holat: 'topilmadi' });
        const j = await r.json() as OchiqSnapshot;
        if (!r.ok || j.ok !== true) return !bekor && setYuk({ holat: 'xato' });
        if (!bekor) setYuk({ holat: 'tayyor', snap: j });
      })
      .catch(() => { if (!bekor) setYuk({ holat: 'xato' }); });
    return () => { bekor = true; };
  }, [slug]);

  useEffect(() => { if (yuk.holat === 'tayyor') document.title = yuk.snap.loyiha.nom; }, [yuk]);

  if (yuk.holat === 'yuklanmoqda') return <p role="status" className="p-6 text-center text-text-mute">{t('Yuklanmoqda…')}</p>;
  if (yuk.holat === 'topilmadi') return <p className="p-6 text-center">{t('Sahifa topilmadi yoki sotuv to‘xtatilgan.')}</p>;
  if (yuk.holat === 'xato') return <p role="alert" className="p-6 text-center">{t('Sahifani yuklab bo‘lmadi. Birozdan keyin urinib ko‘ring.')}</p>;
  return <Sahifa snap={yuk.snap} />;
}

function Sahifa({ snap }: { snap: OchiqSnapshot }) {
  const hozirS = useMemo(() => Math.floor(Date.now() / 1000), []);
  const [bino, setBino] = useState<number>(snap.binolar[0]?.id ?? 0);
  const [f, setF] = useState<OchiqFiltr>(OCHIQ_BOSH_FILTR);
  const [korinish, setKorinish] = useState<'shaxmatka' | 'royxat'>('shaxmatka');
  const [tanlangan, setTanlangan] = useState<Birlik | null>(null);
  const [umumiy, setUmumiy] = useState(false);

  const hammasi = useMemo(() => snap.birliklar.map((b) => birlikShaklida(b, hozirS)), [snap, hozirS]);
  const binoNomi = (id: number) => snap.binolar.find((b) => b.id === id)?.nom ?? '';
  const tuz = useMemo(() => binoShaxmatka(snap, bino, hozirS), [snap, bino, hozirS]);
  const xonalar = useMemo(() => xonaVariantlari(snap.birliklar), [snap]);
  const royxat = useMemo(() => boshRoyxat(hammasi, f), [hammasi, f]);
  const bosh = hammasi.filter((b) => b.holat === 'bosh').length;
  const minM2 = hammasi.filter((b) => b.holat === 'bosh' && b.narx_m2 != null).reduce<number | null>((m, b) => (m == null || (b.narx_m2 as number) < m ? b.narx_m2 : m), null);
  const tel = telHavola(snap.loyiha.tel);
  const tg = telegramHavola(snap.loyiha.telegram, t('Salom! {loyiha} haqida so‘ramoqchiman.', { loyiha: snap.loyiha.nom }));
  const topshirish = chorak(snap.loyiha.topshirish_sana);

  const xonaBos = (x: number) => setF((o) => ({ ...o, xonalar: o.xonalar.includes(x) ? o.xonalar.filter((y) => y !== x) : [...o.xonalar, x] }));
  const binoIdByBirlik = (b: Birlik) => snap.birliklar.find((x) => x.i === b.id)?.b ?? bino;

  return (
    <div className="mx-auto max-w-5xl pb-24">
      <header className="space-y-1 px-4 pb-3 pt-4">
        <h1 className="text-[24px] font-bold leading-tight">{snap.loyiha.nom}</h1>
        <p className="text-[14px] text-text-dim">{[snap.loyiha.hudud, snap.loyiha.sotuvchi].filter(Boolean).join(' · ')}</p>
        {snap.loyiha.tavsif ? <p className="text-[14px]">{snap.loyiha.tavsif}</p> : null}
        <ul className="flex flex-wrap gap-2 pt-1 text-[13px]">
          <li className="rounded-full bg-ok/15 px-3 py-1">{t('Bo‘sh: {n}', { n: bosh })}</li>
          {minM2 != null ? <li className="rounded-full bg-surface-2 px-3 py-1">{t('1 m² {narx} dan', { narx: pulQisqa(minM2, snap.birliklar.find((b) => b.n === minM2)?.v ?? 'UZS') })}</li> : null}
          {topshirish ? <li className="rounded-full bg-surface-2 px-3 py-1">{t('Topshirish: {sana}', { sana: topshirish })}</li> : null}
          {snap.loyiha.reyestr_raqam ? <li className="rounded-full bg-surface-2 px-3 py-1">{t('Reyestr № {r}', { r: snap.loyiha.reyestr_raqam })}</li> : null}
        </ul>
      </header>

      {snap.planirovkalar.length > 0 ? (
        <section aria-label={t('Planirovkalar')} className="px-4 pb-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {snap.planirovkalar.map((p) => (
              <button key={p.id} type="button" aria-pressed={f.planirovkaId === p.id} onClick={() => setF((o) => ({ ...o, planirovkaId: o.planirovkaId === p.id ? null : p.id }))}
                className={`min-w-[132px] rounded-xl border p-3 text-left text-[13px] ${f.planirovkaId === p.id ? 'border-accent bg-accent/10' : 'border-border'}`}>
                <span className="block text-[15px] font-semibold">{p.nom}</span>
                <span className="text-text-mute">{[p.xona ? t('{n} xona', { n: p.xona }) : null, p.maydon ? m2Matn(p.maydon) : null].filter(Boolean).join(' · ')}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label={t('Filtr')} className="sticky top-0 z-10 space-y-2 border-y border-border bg-surface/95 px-4 py-2 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          {xonalar.map((x) => <button key={x} type="button" aria-pressed={f.xonalar.includes(x)} onClick={() => xonaBos(x)} className={chip(f.xonalar.includes(x))}>{x >= 4 ? '4+' : x} {t('xona')}</button>)}
          <button type="button" aria-pressed={f.faqatBosh} onClick={() => setF((o) => ({ ...o, faqatBosh: !o.faqatBosh }))} className={chip(f.faqatBosh)}>{t('Faqat bo‘sh')}</button>
          {ochiqFiltrBormi(f) ? <button type="button" onClick={() => setF(OCHIQ_BOSH_FILTR)} className="min-h-[40px] px-2 text-[14px] text-accent">{t('Tozalash')}</button> : null}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input aria-label={t('Maydon, dan (m²)')} placeholder={t('m² dan')} inputMode="decimal" className="h-11 rounded-lg border border-border bg-surface px-3 text-[15px]"
            onChange={(e) => setF((o) => ({ ...o, maydonDan: sonOl(e.target.value) }))} />
          <input aria-label={t('Maydon, gacha (m²)')} placeholder={t('m² gacha')} inputMode="decimal" className="h-11 rounded-lg border border-border bg-surface px-3 text-[15px]"
            onChange={(e) => setF((o) => ({ ...o, maydonGacha: sonOl(e.target.value) }))} />
          <input aria-label={t('Narx, dan (mln so‘m)')} placeholder={t('mln so‘m dan')} inputMode="decimal" className="h-11 rounded-lg border border-border bg-surface px-3 text-[15px]"
            onChange={(e) => setF((o) => ({ ...o, narxDan: sonOl(e.target.value) == null ? null : (sonOl(e.target.value) as number) * 1_000_000 }))} />
          <input aria-label={t('Narx, gacha (mln so‘m)')} placeholder={t('mln so‘m gacha')} inputMode="decimal" className="h-11 rounded-lg border border-border bg-surface px-3 text-[15px]"
            onChange={(e) => setF((o) => ({ ...o, narxGacha: sonOl(e.target.value) == null ? null : (sonOl(e.target.value) as number) * 1_000_000 }))} />
        </div>
        <div role="tablist" className="flex gap-1">
          {(['shaxmatka', 'royxat'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={korinish === k} onClick={() => setKorinish(k)} className={chip(korinish === k)}>{k === 'shaxmatka' ? t('Shaxmatka') : t('Ro‘yxat')}</button>
          ))}
        </div>
      </section>

      {korinish === 'shaxmatka' ? (
        <section className="space-y-3 px-4 pt-3" aria-label={t('Shaxmatka')}>
          {snap.binolar.length > 1 ? (
            <div role="tablist" className="flex gap-2 overflow-x-auto">
              {snap.binolar.map((b) => <button key={b.id} type="button" role="tab" aria-selected={bino === b.id} onClick={() => setBino(b.id)} className={chip(bino === b.id)}>{b.nom}</button>)}
            </div>
          ) : null}
          <ul className="flex flex-wrap gap-3 text-[12px] text-text-dim" aria-label={t('Belgilar')}>
            {([['bosh', t('Sotuvda')], ['bron', t('Bron')], ['sotilgan', t('Sotilgan')]] as const).map(([h, nom]) => (
              <li key={h} className="flex items-center gap-1"><span className={`h-3 w-3 rounded-sm ${HOLAT_NUQTA[h]}`} />{nom}</li>
            ))}
          </ul>
          <div className="space-y-4 overflow-x-auto">
            {tuz.podyezdlar.map((pd) => (
              <div key={pd.podyezd} className="min-w-max">
                {tuz.podyezdlar.length > 1 ? <h3 className="mb-1 text-[13px] font-semibold text-text-dim">{t('{p}-podyezd', { p: pd.podyezd })}</h3> : null}
                <div className="space-y-1">
                  {tuz.qavatlar.map((q) => {
                    const qator = pd.qavatlar.get(q);
                    if (!qator) return null;
                    return (
                      <div key={q} className="flex items-stretch gap-1">
                        <span className="flex w-7 shrink-0 items-center justify-end pr-1 text-[12px] tabular-nums text-text-mute">{q}</span>
                        {qator.map((b) => {
                          const mos = ochiqMos(b, f);
                          return (
                            <button key={b.id} type="button" onClick={() => setTanlangan(b)} disabled={false}
                              aria-label={t('{raqam}-xonadon, {holat}', { raqam: b.raqam, holat: b.holat === 'bosh' ? t('sotuvda') : b.holat === 'bron' ? t('bron') : t('sotilgan') })}
                              className={`flex min-h-[52px] min-w-[64px] flex-col items-center justify-center rounded-md border px-1 py-1 text-[12px] leading-tight ${HOLAT_RANG[b.holat]} ${mos ? '' : 'opacity-25'}`}>
                              <span className="text-[14px] font-semibold">{b.raqam}</span>
                              <span className="text-text-dim">{[b.xona_soni != null ? b.xona_soni + 'x' : null, b.maydon != null ? Math.round(b.maydon) : null].filter(Boolean).join(' · ')}</span>
                              {b.holat === 'bosh' && b.narx_jami != null ? <span className="text-[11px] text-text-mute">{pulQisqa(b.narx_jami, b.valyuta)}</span> : null}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="px-4 pt-3" aria-label={t('Bo‘sh xonadonlar')}>
          {royxat.length === 0 ? <p className="py-6 text-center text-text-mute">{t('Filtrga mos bo‘sh xonadon yo‘q.')}</p> : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {royxat.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => setTanlangan(b)} className="w-full rounded-xl border border-border p-3 text-left">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[16px] font-semibold">{t('{raqam}-xonadon', { raqam: b.raqam })}</span>
                      <span className="text-[16px] font-bold tabular-nums">{b.narx_jami != null ? pulQisqa(b.narx_jami, b.valyuta) : t('Narxni so‘rang')}</span>
                    </span>
                    <span className="block text-[13px] text-text-dim">
                      {[binoNomi(binoIdByBirlik(b)), t('{q}-qavat', { q: b.qavat ?? 0 }), b.xona_soni != null ? t('{n} xona', { n: b.xona_soni }) : null, m2Matn(b.maydon)].filter(Boolean).join(' · ')}
                    </span>
                    {b.narx_m2 != null ? <span className="block text-[12px] text-text-mute">{t('1 m² — {narx}', { narx: pulQisqa(b.narx_m2, b.valyuta) })}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <p className="px-4 pt-6 text-[12px] text-text-mute">{t('Narxlar va holat o‘zgarishi mumkin. Aniq shartlar shartnomada belgilanadi.')}</p>
      <QuraiBelgisi manba="ulashish" />

      <nav aria-label={t('Bog‘lanish uchun')} className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-border bg-surface p-3">
        <button type="button" onClick={() => setUmumiy(true)} className={`${katta} flex-1 bg-accent text-white`}>{t('So‘rov qoldirish')}</button>
        {tel ? <a href={tel} className={`${katta} border border-border`} aria-label={t('Qo‘ng‘iroq qilish')}>{t('Qo‘ng‘iroq qilish')}</a> : null}
        {tg ? <a href={tg} target="_blank" rel="noopener noreferrer" className={`${katta} border border-border`}>{t('Telegram')}</a> : null}
      </nav>

      {tanlangan ? <BirlikVaraq snap={snap} birlik={tanlangan} bino={binoNomi(binoIdByBirlik(tanlangan))} yop={() => setTanlangan(null)} /> : null}
      {umumiy ? (
        <div role="dialog" aria-modal="true" aria-label={t('So‘rov qoldirish')} className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={() => setUmumiy(false)}>
          <div className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-surface p-4 sm:max-w-md sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-[20px] font-bold">{t('So‘rov qoldirish')}</h2>
              <button type="button" onClick={() => setUmumiy(false)} aria-label={t('Yopish')} className="min-h-[44px] min-w-[44px] rounded-lg border border-border text-[18px]">×</button></div>
            <SorovForma slug={snap.loyiha.slug} birlik={null} yop={() => setUmumiy(false)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
