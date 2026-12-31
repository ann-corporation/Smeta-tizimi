import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAylanma } from './useAylanma';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search, Star } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import { havolaBandlari, useKontekstMenyu } from '../umumiy/ui/KontekstMenyu';
import { useNavKontekst } from './useNavKontekst';
import { oxirgiOl, oxirgiYoz } from './reestr';
import { asbobKalitYoli, asbobKatalogi, asbobMos, katalogIkoni, rangUslubi } from './asbobKatalog';
import { faqatBuyurtmachiYokiNazorat, ishingizBirinchi, OZ_OBYEKT_ASBOBLARI, ozObyektsizKatalog, ozObyektsizYashirin, SUB_OBYEKTSIZ_ASBOBLARI } from './tomon/asbobProfil';
import { useSevimlilar } from './sevimli';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { haqiqiyObyektlar } from '../lib/namuna';
import { useModullar } from '../api/t2-modul';
import { sahifaKalitKorinadi } from './reestr';
import { SUB_AMALLAR, subpudratchiIshJoyi } from './subpudratchi/aniqlash';
import { profillar } from './tomon/asbobProfil';
import { TomonIshingiz, useTomonTuri } from './tomon/TomonIshingiz';
import { roldanProfil, useUlashilgan } from './tomon/ulashilgan';

/* Asbobdan qaytganda ro'yxat o'sha joyida tursin (foydalanuvchi + ish joyi bo'yicha, xotirada). */
const SKROLL = new Map<string, number>();
/* Tanlangan guruh va «Boshqa asboblar» ochiqligi ham qaytganda saqlanadi — aks holda ro'yxat qisqarib, aylantirish o'rni yo'qoladi. */
const KORINISH = new Map<string, { guruh: string; boshqaOchiq: boolean }>();

/** «Asboblar» (Variant A): guruh chiplari + qidiruv + ikonkali kartalar (nom + bir qatorlik tavsif). Asbob sahifasi o'ng oynada (/q/a/…). */
export function AsboblarBolim() {
  const k = useKompaniya();
  const nk = useNavKontekst();
  const navigate = useNavigate();
  const { bog, menyu } = useKontekstMenyu();
  const uid = k.foydalanuvchi?.id ?? null;
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const korinishKaliti = `${uid ?? '-'}:${kid ?? '-'}`;
  const [guruh, setGuruh] = useState(() => KORINISH.get(korinishKaliti)?.guruh ?? 'hammasi');
  const [q, setQ] = useState('');
  const guruhRef = useAylanma<HTMLDivElement>(guruh);
  const tomon = useTomonTuri();
  const sevimli = useSevimlilar(uid, kid);
  const [boshqaOchiq, setBoshqaOchiq] = useState(() => KORINISH.get(korinishKaliti)?.boshqaOchiq ?? false);
  useEffect(() => { KORINISH.set(korinishKaliti, { guruh, boshqaOchiq }); }, [korinishKaliti, guruh, boshqaOchiq]);
  /* Buyurtmachi/nazorat ish joyida o'z obyekti bo'lmasa, o'z obyektini o'qiydigan asboblar taklif qilinmaydi (ro'yxat kelguncha ham). */
  const { obyektlar: hammaObyektlar, yuklanmoqda } = useT2ObyektlarRoyxati(kid);
  /* Namuna (uydirma) obyekt «o'z obyekti bor» degani emas. */
  const ozObyektlar = useMemo(() => haqiqiyObyektlar(hammaObyektlar), [hammaObyektlar]);
  /* Ro'yxat tartibiga ta'sir qiladigan hamma javob kelguncha skelet: kartalar chizilgandan keyin siljimasin. */
  const ozKutilmoqda = !tomon.tayyor || (yuklanmoqda && ozObyektlar.length === 0);
  const ulashilgan = useUlashilgan(ozKutilmoqda || tomon.profil.length || ozObyektlar.length ? null : kid, useMemo(() => new Set(ozObyektlar.map((o) => o.id)), [ozObyektlar]));
  const modullarYuk = !!useModullar(kid).isLoading;
  /* Bir marta chizilgan ro'yxat qayta skeletga aylanmaydi; yangi javob to'liq kelguncha oldingi tartib turadi. */
  const chizildi = useRef<string | null>(null);
  const oxirgiHolat = useRef<{ profil: ReturnType<typeof roldanProfil>; sub: boolean; subObyektsiz: boolean }>({ profil: [], sub: false, subObyektsiz: false });
  /* Subpudratchi: kompaniya turi yoki faol aloqadagi roli. O'z obyekti yo'q bo'lsa obyektsiz ishlaydiganlari birinchi turadi (hech narsa yashirilmaydi). */
  const hozirSub = kid != null && !ozKutilmoqda && subpudratchiIshJoyi(tomon.profil, ulashilgan.aloqalar, ozObyektlar.length);
  const hozirSubObyektsiz = hozirSub && ozObyektlar.length === 0;
  const asosProfil = tomon.profil.length || ozObyektlar.length ? tomon.profil : hozirSub ? profillar(['subpudratchi']) : roldanProfil(ulashilgan.royxat);
  const hozirgiProfil = hozirSubObyektsiz ? asosProfil.map((p) => (p.kod === 'subpudratchi' ? { ...p, asboblar: SUB_OBYEKTSIZ_ASBOBLARI } : p)) : asosProfil;
  const malum = !ozKutilmoqda && !ulashilgan.yuklanmoqda && !modullarYuk;
  if (malum) { chizildi.current = korinishKaliti; oxirgiHolat.current = { profil: hozirgiProfil, sub: hozirSub, subObyektsiz: hozirSubObyektsiz }; }
  const { profil, sub, subObyektsiz } = malum ? { profil: hozirgiProfil, sub: hozirSub, subObyektsiz: hozirSubObyektsiz } : oxirgiHolat.current;
  const subKabinet = sub && !!sahifaKalitKorinadi('subpudratchi', nk);
  const obyektsiz = faqatBuyurtmachiYokiNazorat(profil) && ozObyektlar.length === 0;
  const toliq = useMemo(() => asbobKatalogi(nk), [nk]);
  const katalog = useMemo(() => ishingizBirinchi(obyektsiz ? ozObyektsizKatalog(toliq, profil) : toliq, profil), [toliq, profil.map((p) => p.kod).join(), obyektsiz, subObyektsiz]); // eslint-disable-line react-hooks/exhaustive-deps
  const yashirinKalit = useMemo(() => new Set(obyektsiz ? toliq.flatMap((g) => g.asboblar.filter((a) => ozObyektsizYashirin(a.kod, profil) && a.sahifa).map((a) => a.sahifa!.kalit)) : []), [toliq, obyektsiz, profil.map((p) => p.kod).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const oxirgi = useMemo(() => oxirgiOl(uid, kid).filter((x) => x.tur === 'asbob' && !yashirinKalit.has(x.kalit)).slice(0, 4), [uid, kid, yashirinKalit]);
  const kutish = chizildi.current !== korinishKaliti;
  const skrollKaliti = `${uid ?? '-'}:${kid ?? '-'}`;
  const skroll = useRef<HTMLDivElement>(null);
  const tayyor = katalog.length > 0 && !kutish;
  useLayoutEffect(() => { if (tayyor && skroll.current) skroll.current.scrollTop = SKROLL.get(skrollKaliti) ?? 0; }, [tayyor, skrollKaliti]);
  const korinadi = katalog
    .filter((g) => guruh === 'hammasi' || g.kod === guruh)
    .map((g) => ({ ...g, asboblar: g.asboblar.filter((a) => asbobMos(a, q, t)) }))
    .filter((g) => g.asboblar.length > 0);
  /* Tomon profili bor: boshqa guruhlar yig'iq (qidiruv yoki guruh tanlansa hammasi ko'rinadi). */
  const yigiq = katalog[0]?.kod === 'sizning' && guruh === 'hammasi' && !q.trim() && !boshqaOchiq;
  const koriladi = yigiq ? korinadi.slice(0, 1) : korinadi;
  const boshqaSoni = katalog.slice(1).reduce((n, g) => n + g.asboblar.length, 0);
  const jami = katalog.reduce((n, g) => n + g.asboblar.length, 0);
  const chip = (faol: boolean) => `h-9 flex-none rounded-full border px-3.5 text-[13px] font-medium ${faol ? 'border-transparent bg-accent text-on-accent' : 'border-border bg-surface hover:bg-surface-3'}`;
  return (
    <div ref={skroll} onScroll={(e) => SKROLL.set(skrollKaliti, e.currentTarget.scrollTop)} className="h-full overflow-y-auto" data-testid="asboblar-panjara">
      <div className="mx-auto max-w-[1100px] p-4 md:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-[24px] font-bold leading-tight">{t('Asboblar')}</h1>
          <span className="text-[13px] text-text-dim">{jami}</span>
          <label className="relative ml-auto min-w-[180px] flex-1 sm:max-w-[320px]">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Asbob qidirish')} aria-label={t('Asbob qidirish')} data-testid="asbob-qidiruv"
              className="h-10 w-full rounded-[10px] border border-border bg-surface-2 pl-9 pr-3 text-[15px] outline-none focus:border-accent" />
          </label>
        </div>
        {kutish && katalog.length > 0 ? (
          <div role="status" aria-label={t('Yuklanmoqda…')} data-testid="asboblar-skelet" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }, (_, i) => <div key={i} className="h-[68px] animate-pulse rounded-xl bg-surface-2" />)}
          </div>
        ) : (<>
        {subKabinet && (
          <section className="mb-5 rounded-xl border border-accent/40 bg-accent-soft p-3" data-testid="asbob-subpudrat">
            <h2 className="text-[15px] font-semibold">{t('Subpudrat ishim')}</h2>
            <p className="mb-2 text-[13px] text-text-dim">{t('Bosh pudratchi bergan ish shu yerda yoziladi, kartalardagi asboblarda emas.')}</p>
            <div className="flex flex-wrap gap-2">
              <Link to="/q/bosh?ishlarim=1" data-testid="asbob-sub-ishlarim" className="inline-flex min-h-11 items-center rounded-[10px] bg-accent px-4 text-[15px] font-semibold text-on-accent hover:opacity-90">{t('Mening ishlarim')}</Link>
              {SUB_AMALLAR.map((a) => <Link key={a.kalit} to={a.yol} data-testid={`asbob-${a.kalit}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-border bg-surface px-4 text-[14px] font-medium hover:bg-surface-3">{t(a.nom)}</Link>)}
            </div>
          </section>
        )}
        <TomonIshingiz tur={{ ...tomon, profil }} nk={nk} yashir={katalog[0]?.kod === 'sizning' ? katalog[0].asboblar.flatMap((a) => (a.sahifa ? [a.sahifa.kalit] : [])) : undefined} />
        {obyektsiz && <p className="mb-4 text-[13px] text-text-dim" data-testid="asbob-obyektsiz">{t('O‘z obyektingiz yo‘q: obyekt bilan ishlaydigan asboblar ko‘rsatilmaydi. Sizga ochilgan obyektlar, aktlar va to‘lovlar — kabinet va qabul navbatida.')}</p>}
        {katalog.length === 0 && <p className="text-[15px] text-text-dim">{t('Bu ish joyida ochiladigan asbob yo‘q.')}</p>}
        {katalog.length > 0 && (
          <div ref={guruhRef} className="qb-aylanma -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" role="tablist" aria-label={t('Asbob guruhlari')}>
            <button type="button" role="tab" aria-selected={guruh === 'hammasi'} data-testid="asbob-guruh-hammasi" className={chip(guruh === 'hammasi')} onClick={() => setGuruh('hammasi')}>{t('Hammasi')}</button>
            {katalog.map((g) => <button key={g.kod} type="button" role="tab" aria-selected={guruh === g.kod} data-testid={`asbob-guruh-${g.kod}`} className={chip(guruh === g.kod)} onClick={() => setGuruh(g.kod)}>{t(g.nom)}</button>)}
          </div>
        )}
        {katalog.length > 0 && guruh === 'hammasi' && !q && sevimli.royxat.length > 0 && (
          <section className="mb-4" data-testid="asboblar-sevimli">
            <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim">{t('Sevimlilar')}</h2>
            <div className="flex flex-wrap gap-2">
              {sevimli.royxat.map((x) => <Link key={x.kalit} to={x.yol} data-testid={`sevimli-${x.kalit}`} className="rounded-full border border-border bg-surface px-3.5 py-2 text-[14px] font-medium hover:bg-surface-3">★ {t(x.nom)}</Link>)}
            </div>
          </section>
        )}
        {/* Joy doim band: «Oxirgi ishlatilganlar» kech paydo bo'lib kartalarni surib yubormasin (noto'g'ri asbob bosilardi). */}
        {katalog.length > 0 && guruh === 'hammasi' && !q && (
          <section className="mb-5" data-testid="asboblar-oxirgi">
            <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim">{t('Oxirgi ishlatilganlar')}</h2>
            <div className="flex h-[42px] flex-nowrap items-start gap-2 overflow-x-auto">
              {oxirgi.length === 0 && <p className="py-2 text-[13px] text-text-dim">{t('Ochgan asboblaringiz shu yerda turadi.')}</p>}
              {oxirgi.map((x) => <Link key={x.kalit} to={x.yol} data-testid={`oxirgi-${x.kalit}`} className="flex-none whitespace-nowrap rounded-full border border-border bg-surface px-3.5 py-2 text-[14px] font-medium hover:bg-surface-3">{t(x.nom)}</Link>)}
            </div>
          </section>
        )}
        {katalog.length > 0 && korinadi.length === 0 && <p className="text-[15px] text-text-dim" data-testid="asbob-topilmadi">{t('Hech narsa topilmadi.')}</p>}
        {koriladi.map((g) => {
          const GIkon = katalogIkoni(g.ikon);
          return (
            <section key={g.kod} className="mb-6" data-testid={`asbob-bolim-${g.kod}`}>
              <h2 className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
                <span className="grid h-7 w-7 place-items-center rounded-lg" style={rangUslubi(g.rang)} aria-hidden="true"><GIkon size={16} strokeWidth={1.9} /></span>
                {t(g.nom)}<span className="text-[13px] font-normal text-text-dim">{g.asboblar.length}</span>
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {g.asboblar.map((a) => {
                  const Ikon = katalogIkoni(a.ikon);
                  const ichki = (
                    <>
                      <span className="grid h-11 w-11 flex-none place-items-center rounded-xl" style={rangUslubi(g.rang)} aria-hidden="true"><Ikon size={21} strokeWidth={1.8} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{t(a.nom)}</span>
                        <span className="block truncate text-[13px] text-text-dim">{subObyektsiz && OZ_OBYEKT_ASBOBLARI.has(a.kod) ? t('O‘z obyektingiz uchun') : t(a.tavsif)}</span>
                      </span>
                      {!a.sahifa && <span className="flex-none rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-text-dim">{t('Keyin')}</span>}
                    </>
                  );
                  const sinf = 'flex min-h-[68px] items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left';
                  return a.sahifa
                    ? <Link key={a.kod} to={asbobKalitYoli(a, q, t) ?? a.sahifa.qobiqYol} {...bog(() => [{ nom: t('Ochish'), belgi: <ArrowRight size={16} aria-hidden="true" />, bos: () => navigate(a.sahifa!.qobiqYol) }, { nom: sevimli.royxat.some((x) => x.kalit === a.sahifa!.kalit) ? t('Sevimlilardan olib tashlash') : t('Sevimlilarga qo‘shish'), belgi: <Star size={16} aria-hidden="true" />, bos: () => sevimli.almashtir({ kalit: a.sahifa!.kalit, nom: a.sahifa!.nom, yol: a.sahifa!.qobiqYol }) }, ...havolaBandlari(a.sahifa!.qobiqYol)], { nom: t(a.nom) })} data-testid={`asbob-${a.kod}`} className={`${sinf} hover:bg-surface-3`}
                        onClick={() => { const s = a.sahifa!; oxirgiYoz(uid, kid, { tur: 'asbob', kalit: a.sorov ? a.kod : s.kalit, nom: a.sorov ? a.nom : s.nom, yol: s.qobiqYol }); }}>{ichki}{asbobKalitYoli(a, q, t)?.endsWith('tab=jurnal') && <span className="ml-auto shrink-0 text-[12px] font-semibold text-accent" data-testid="asbob-ichki-sahifa">→ {t('Ish jurnallari')}</span>}</Link>
                    : <button type="button" key={a.kod} data-testid={`asbob-${a.kod}`} aria-disabled="true" className={`${sinf} cursor-not-allowed border-dashed opacity-60`}
                        onClick={() => toast(t('«{nom}» hali tayyor emas.', { nom: t(a.nom) }), 'warn')}>{ichki}</button>;
                })}
              </div>
            </section>
          );
        })}
        {katalog[0]?.kod === 'sizning' && guruh === 'hammasi' && !q.trim() && boshqaSoni > 0 && (
          <button type="button" data-testid="asbob-boshqalar" aria-expanded={boshqaOchiq} onClick={() => setBoshqaOchiq(!boshqaOchiq)} className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-[15px] font-semibold hover:bg-surface-3">
            {boshqaOchiq ? t('Boshqa asboblarni yig‘ish') : `${t('Boshqa asboblar')} · ${boshqaSoni}`}
          </button>
        )}
        </>)}
      </div>
      {menyu}
    </div>
  );
}