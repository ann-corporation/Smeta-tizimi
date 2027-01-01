/**
 * BegonaSmetaTekshir.tsx — «Begona smetani tekshirish»: o'zga tuzgan smeta (Excel: LRV / RS / ABC) obyektga import qilinmasdan
 * bir daqiqada tekshiriladi. Foydalanuvchi FAQAT faylni tashlaydi: davr, hudud, ustunlar, fayl turi, ustama foizlari fayldan yoki
 * oxirgi tanlovdan aniqlanadi va chip bo'lib ko'rinadi (o'zgartirish mumkin; ishonch past bo'lsa chipda aytiladi, to'sqinlik qilinmaydi).
 * Obyekt yoki smetaga hech narsa yozilmaydi; faylning asli umumiy qoida bo'yicha kompaniya diskida (R2) saqlanadi. Hisob yadrosi — lib/begona-smeta (mavjud anatomiya, hujjat-tekshir, compareMarket, norma katalogi qayta ishlatilgan).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, UploadCloud, Loader2, AlertTriangle, Download } from 'lucide-react';
import { t } from '../../i18n/til';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { periodKey, type MarketPeriod } from '../../lib/smeta-studio/market-comparison';
import { OqishXatosi } from '../../lib/begona-smeta/oqish';
import { narxTekshir, type NarxManba } from '../../lib/begona-smeta/narx';
import { normaTekshir, type NormaManba } from '../../lib/begona-smeta/norma';
import { eslabQol, eslanganniOqi, tanlovniAniqla, type Tanlov, type TanlovManba } from '../../lib/begona-smeta/aniqla';
import { filtrla, natijaYig, tartibla, type QamrovKaliti, type Tartib } from '../../lib/begona-smeta/yigish';
import { fmtSon } from '../../lib/begona-smeta/format';
import type { FaylFaktlari, NarxNatija, NormaNatija, Topilma, TopilmaKichik, TopilmaTuri } from '../../lib/begona-smeta/turlar';

import { HAQIQIY, type BegonaDeps } from '../../lib/begona-smeta/deps';

const SAHIFA = 50;
const CHEGARALAR = [0, 1, 5, 10, 20];
const TURLAR: TopilmaTuri[] = ['norma', 'narx', 'arifmetika', 'takror'];

const turNomi = (x: TopilmaTuri): string => ({
  norma: t('Norma'), narx: t('Narx'), arifmetika: t('Arifmetika'), takror: t('Takror'), ustama: t('Ustama'),
}[x]);
const kichikNomi = (k: TopilmaKichik): string => ({
  norma_kod_yoq: t('Shifr katalogda topilmadi'), norma_nom: t('Nomi shifrdagi normaga mos emas'), norma_birlik: t('Birlik farq qiladi'), norma_sarf: t('Sarf normadan farq qiladi'), norma_koef: t('Butun ish uchun koeffitsient'),
  narx_yuqori: t('Narx katalogdan yuqori'), narx_past: t('Narx katalogdan past'), narx_topilmadi: t('Narx topilmadi'),
  ar_qator: t('Hajm × narx ≠ summa'), ar_ish: t('Ish summasi ≠ resurslar yig‘indisi'), ar_jami: t('Jami isbotlanmadi'), ar_formula: t('Formula natijasi farq qiladi'),
  takror: t('Ehtimoliy takror'), ustama: t('Ustama foizi'),
}[k]);
const kichikIzoh = (k: TopilmaKichik): string => ({
  norma_kod_yoq: t('Katalog to‘liq bo‘lmasligi mumkin (mahalliy normalar): bu «topilmadi», «xato» emas.'),
  norma_nom: t('Shu shifr katalogda boshqa ishniki ko‘rinadi. O‘xshash norma (аналог) olingan bo‘lishi mumkin: bu «farq», «xato» emas.'),
  norma_birlik: t('O‘lchov birligi yoki miqyosi normadagidan boshqa.'),
  norma_koef: t('Ishning bir nechta resursi bir xil koeffitsient bilan farq qiladi — odatda qabul qilingan koeffitsient (К=…). Bu «farq», «xato» emas.'),
  norma_sarf: t('Qabul qilingan koeffitsient qonuniy bo‘lishi mumkin: bu «farq», «xato» emas. Koeffitsient = fayl / katalog.'),
  narx_yuqori: t('Pul = |fayl − katalog| × miqdor, QQS siz.'),
  narx_past: t('Pul = |fayl − katalog| × miqdor, QQS siz.'),
  narx_topilmadi: t('Katalogda narx yo‘q — narx nomaʼlum (0 emas), solishtirilmadi.'),
  ar_qator: t('Pul = hujjatdagi summa va hisoblangan summa farqi.'),
  ar_ish: t('Ish summasi uning resurslari summalari yig‘indisiga teng emas.'),
  ar_jami: t('ИТОГО qatori dalil bilan tasdiqlanmadi. «Isbotlanmadi» ≠ «xato»: ustama yoki kaskad bo‘lishi mumkin.'),
  ar_formula: t('Hujjatdagi formula qayta hisoblansa, saqlangan qiymatdan farq qiladi.'),
  takror: t('Bir bo‘limda bir xil shifr va hajm ikki marta. Ikki xonada bir xil ish bo‘lishi mumkin — tekshirib ko‘ring.'),
  ustama: t('Fayldan o‘qilgan, baho berilmaydi.'),
}[k]);
const sababNomi = (s: string): string => ({
  shifr_kod_emas: t('shifr norma kodiga o‘xshamaydi'), kod_ikki_manoli: t('kod katalogda ikki maʼnoli'), fayl_birlik_yoq: t('fayldagi birlik nomaʼlum'),
  katalog_birlik_yoq: t('katalogda birlik nomaʼlum'), resurs_kod_sarf_yoq: t('resursda kod yoki sarf yo‘q'), birlik_mos_emas: t('birlik bazasi mos emas yoki nomaʼlum'),
  katalog_yuklanmadi: t('katalog yuklanmadi'), resurs_normada_yoq: t('resurs normada yo‘q'), resurs_kodi_takror: t('resurs kodi takrorlangan'),
  katalog_sarf_yoq: t('katalogda sarf nomaʼlum'), mehnat_mashina: t('mehnat va mashina material katalogida yo‘q'), fayl_narx_yoq: t('faylda narx yo‘q'),
  fayl_narx_nol: t('fayldagi narx 0 (qasddan nol bo‘lishi mumkin)'), katalog_narx_yoq: t('katalogda narx topilmadi'), moslik_noaniq: t('mos mahsulot noaniq'),
  birlik_nomalum: t('birlik nomaʼlum'), davr_nomalum: t('katalog davri nomaʼlum'), nom_yoq: t('resurs nomi yo‘q'), ish_nomi_yoq: t('ish nomi yo‘q'), nom_solishtirilmadi: t('nomi ruscha emas yoki so‘zsiz: solishtirib bo‘lmadi'), katalog_nom_yoq: t('katalogda ish nomi yo‘q'), boshqa: t('solishtirib bo‘lmadi'),
  toxtatildi: t('tekshiruv to‘xtatildi'), toplam_katalogda_yoq: t('shifr to‘plami katalogda yo‘q'), dop_shifr: t('ШНК «ДОП» qo‘shimcha shifri katalogda alohida emas'),
  birlik_noaniq: t('birlik nomi aniq emas'), resurs_birlik_farqli: t('resurs birligi katalogdagidan farqli va o‘tkazib bo‘lmadi'), jami_isbotlanmadi: t('ИТОГО qatori yig‘indi bilan isbotlanmadi (xato degani emas)'),
}[s] ?? s);
const qamrovNomi = (k: QamrovKaliti): string => ({
  ish: t('Ishlar: shifr katalogda tekshirildi'), nom: t('Ishlar: nomi shifrdagi normaga solishtirildi'), birlik: t('Ishlar: birlik solishtirildi'), sarf: t('Resurslar: sarf normaga solishtirildi'),
  narx: t('Resurslar: narx katalogga solishtirildi'), arifmetika: t('Arifmetika: qator va formulalar tekshirildi'),
}[k]);
const manbaYorlig = (m: TanlovManba, yoq: boolean): string => yoq ? t('fayldagi davr katalogda yo‘q — eng yaqini olindi')
  : ({ fayl: t('fayldan aniqlandi'), taxminiy: t('taxminan aniqlandi — tekshiring'), eslab: t('oxirgi tanlovingiz'), standart: t('avtomatik tanlandi') }[m]);
const xatoMatni = (k: string): string => ({
  pdf: t('PDF qo‘llab-quvvatlanmaydi — Excel (.xlsx yoki .xls) faylini tashlang.'),
  format: t('Bu Excel fayli emas. .xlsx yoki .xls tashlang.'), katta: t('Fayl juda katta (60 MB dan oshdi).'),
  bosh: t('Faylda maʼlumot topilmadi.'), oqilmadi: t('Faylni o‘qib bo‘lmadi. Boshqa fayl bilan urinib ko‘ring.'),
}[k] ?? t('Faylni o‘qib bo‘lmadi. Boshqa fayl bilan urinib ko‘ring.'));

export default function BegonaSmetaTekshir({ deps = HAQIQIY }: { deps?: BegonaDeps }) {
  const { joriyId } = useKompaniya();
  const [holat, setHolat] = useState<'bosh' | 'oqilmoqda' | 'tayyor' | 'xato'>('bosh');
  const [xatoKod, setXatoKod] = useState<string>('oqilmadi');
  const [faktlar, setFaktlar] = useState<FaylFaktlari | null>(null);
  const [narxM, setNarxM] = useState<NarxManba | null>(null);
  const [normaM, setNormaM] = useState<NormaManba | null>(null);
  const [narxXato, setNarxXato] = useState(false);
  const [normaXato, setNormaXato] = useState(false);
  const [tanlov, setTanlov] = useState<Tanlov | null>(null);
  const [chegara, setChegara] = useState(5);
  const [norma, setNorma] = useState<NormaNatija | null>(null);
  const [narx, setNarx] = useState<NarxNatija | null>(null);
  const [tur, setTur] = useState<Set<TopilmaTuri>>(new Set());
  const [tartib, setTartib] = useState<Tartib>('pul');
  const [sahifa, setSahifa] = useState(0);
  const [tortilmoqda, setTortilmoqda] = useState(false);
  const fayl = useRef<HTMLInputElement>(null);

  // Kataloglar sahifa ochilishi bilan (fayl tashlanmasdan oldin) isitiladi: natija darrov chiqsin.
  useEffect(() => {
    let tirik = true;
    deps.narxManbasi().then((m) => { if (tirik) setNarxM(m); }).catch(() => { if (tirik) setNarxXato(true); });
    deps.normaManbasi().then((m) => { if (tirik) setNormaM(m); }).catch(() => { if (tirik) setNormaXato(true); });
    return () => { tirik = false; };
  }, [deps]);

  const faylTanla = useCallback(async (f: File | undefined | null) => {
    if (!f) return;
    void aslFaylSaqla(f, { kompaniyaId: joriyId, turi: 'asl_boshqa' });   // asl nusxa diskda; saqlash xatosi tekshiruvni to'xtatmaydi
    setHolat('oqilmoqda'); setFaktlar(null); setNorma(null); setNarx(null); setTanlov(null); setTur(new Set()); setSahifa(0);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const fk = await deps.oqi(bytes, f.name);
      setFaktlar(fk); setHolat('tayyor');
    } catch (e) { setXatoKod(e instanceof OqishXatosi ? e.kod : 'oqilmadi'); setHolat('xato'); }
  }, [deps, joriyId]);

  // Davr/hudud: fayldan → oxirgi tanlov → standart. Foydalanuvchidan hech narsa so'ralmaydi.
  useEffect(() => {
    if (!faktlar || !narxM) return;
    setTanlov(tanlovniAniqla({ matn: faktlar.matn, davrlar: narxM.davrlar, hududlar: narxM.hududlar, eslangan: eslanganniOqi() }));
  }, [faktlar, narxM]);

  useEffect(() => {
    if (!faktlar || !normaM) return;
    let bekor = false;
    setNorma(null);
    normaTekshir(faktlar, normaM).then((n) => { if (!bekor) setNorma(n); }).catch(() => { if (!bekor) setNormaXato(true); });
    return () => { bekor = true; };
  }, [faktlar, normaM]);

  useEffect(() => {
    if (!faktlar || !narxM || !tanlov) return;
    const ac = new AbortController();
    setNarx(null);
    narxTekshir(faktlar, narxM, { davr: tanlov.davr, hudud: tanlov.hudud, chegaraFoiz: chegara, signal: ac.signal })
      .then((n) => { if (!ac.signal.aborted) setNarx(n); }).catch(() => { if (!ac.signal.aborted) setNarxXato(true); });
    return () => ac.abort();
  }, [faktlar, narxM, tanlov, chegara]);

  const narxKutilmoqda = !!faktlar && !narxXato && (!narxM || !narx);
  const normaKutilmoqda = !!faktlar && !normaXato && (!normaM || !norma);
  const natija = useMemo(() => (faktlar ? natijaYig(faktlar, norma, narx) : null), [faktlar, norma, narx]);
  const korinadigan = useMemo(() => (natija ? tartibla(filtrla(natija.topilmalar, tur), tartib) : []), [natija, tur, tartib]);
  const oxirgiSahifa = Math.max(0, Math.ceil(korinadigan.length / SAHIFA) - 1);
  const joriy = Math.min(sahifa, oxirgiSahifa);

  const davrOzgart = (kalit: string) => {
    const p = narxM?.davrlar.find((x) => periodKey(x) === kalit) ?? null;
    if (!tanlov) return;
    setTanlov({ ...tanlov, davr: p, davrManba: 'eslab', davrKatalogdaYoq: false });
    eslabQol({ davr: p, hudud: tanlov.hudud });
  };
  const hududOzgart = (kalit: string) => {
    if (!tanlov) return;
    const h = kalit || null;
    setTanlov({ ...tanlov, hudud: h, hududManba: 'eslab' });
    eslabQol({ davr: tanlov.davr, hudud: h });
  };
  const turBelgila = (x: TopilmaTuri) => { const s = new Set(tur); if (s.has(x)) s.delete(x); else s.add(x); setTur(s); setSahifa(0); };

  const qamrovPending = (k: QamrovKaliti) => (k === 'narx' ? narxKutilmoqda : k === 'arifmetika' ? false : normaKutilmoqda);

  return <Sahifa sarlavha={t('Begona smetani tekshirish')} tavsif={t('Boshqa tuzgan smetani tashlang — hech narsa import qilinmaydi. Nima noto‘g‘ri va qancha pulga ekani birdaniga ko‘rinadi.')}>
    <div className="space-y-4">
      <label
        className={`karta flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed p-6 text-center text-sm focus-within:outline-2 focus-within:outline-accent ${tortilmoqda ? 'border-accent bg-surface-2' : 'border-border'}`}
        onDragOver={(e) => { e.preventDefault(); setTortilmoqda(true); }} onDragLeave={() => setTortilmoqda(false)}
        onDrop={(e) => { e.preventDefault(); setTortilmoqda(false); void faylTanla(e.dataTransfer.files?.[0]); }}>
        <UploadCloud aria-hidden className="h-7 w-7 text-text-dim" />
        <span className="font-medium">{faktlar ? t('Boshqa fayl tashlash') : t('Smeta faylini shu yerga tashlang yoki tanlang')}</span>
        <span className="text-xs text-text-dim">{t('Excel: .xlsx, .xls (LRV, RS, ABC). PDF qo‘llab-quvvatlanmaydi.')}</span>
        <span className="text-xs text-text-dim">{t('Smetangizga hech narsa yozilmaydi; faylning asli kompaniya diskida saqlanadi.')}</span>
        <input ref={fayl} type="file" accept=".xlsx,.xls" className="sr-only" data-testid="begona-fayl"
          onChange={(e) => { void faylTanla(e.target.files?.[0]); e.target.value = ''; }} />
      </label>

      {holat === 'oqilmoqda' && <p role="status" className="flex items-center gap-2 text-sm text-text-dim"><Loader2 aria-hidden className="h-4 w-4 animate-spin" />{t('Fayl o‘qilmoqda…')}</p>}
      {holat === 'xato' && <p role="alert" className="flex items-center gap-2 rounded border border-danger/40 p-3 text-sm text-danger"><AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />{xatoMatni(xatoKod)}</p>}

      {faktlar && natija && <>
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="begona-chiplar">
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1"><FileSpreadsheet aria-hidden className="h-4 w-4" />{faktlar.fayl}</span>
          <span className="rounded-full bg-surface-2 px-3 py-1 text-text-dim">{t('{n} ta varaq, ustunlar avtomatik aniqlandi', { n: faktlar.varaqlar.filter((v) => !v.otkazildi).length })}</span>
          {tanlov && narxM && <>
            <label className="inline-flex flex-wrap items-center gap-1 rounded-full bg-surface-2 px-3 py-1">
              <span className="text-text-dim">{t('Katalog davri')}</span>
              <select className="input h-7 min-w-0 max-w-[11rem] text-xs" aria-label={t('Katalog davri')} value={tanlov.davr ? periodKey(tanlov.davr) : ''} onChange={(e) => davrOzgart(e.target.value)}>
                {!narxM.davrlar.length && <option value="">{t('Katalog davri nomaʼlum')}</option>}
                {narxM.davrlar.map((p: MarketPeriod) => <option key={periodKey(p)} value={periodKey(p)}>{t('{yil}-yil, {chorak}-chorak', { yil: p.year, chorak: p.quarter })}</option>)}
              </select>
              <span className="text-[11px] text-text-dim">{manbaYorlig(tanlov.davrManba, tanlov.davrKatalogdaYoq)}</span>
            </label>
            <label className="inline-flex flex-wrap items-center gap-1 rounded-full bg-surface-2 px-3 py-1">
              <span className="text-text-dim">{t('Hudud')}</span>
              <select className="input h-7 min-w-0 max-w-[11rem] text-xs" aria-label={t('Katalog hududi')} value={tanlov.hudud ?? ''} onChange={(e) => hududOzgart(e.target.value)}>
                <option value="">{t('Barcha hududlar')}</option>
                {narxM.hududlar.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
              <span className="text-[11px] text-text-dim">{manbaYorlig(tanlov.hududManba, false)}</span>
            </label>
            <label className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1">
              <span className="text-text-dim">{t('Narx farqi chegarasi')}</span>
              <select className="input h-7 text-xs" aria-label={t('Narx farqi chegarasi')} value={chegara} onChange={(e) => setChegara(Number(e.target.value))}>
                {CHEGARALAR.map((c) => <option key={c} value={c}>{c}%</option>)}
              </select>
            </label>
          </>}
          {narxXato && <span className="rounded-full bg-surface-2 px-3 py-1 text-warn">{t('Narx katalogi yuklanmadi — narx solishtirilmadi')}</span>}
          {normaXato && <span className="rounded-full bg-surface-2 px-3 py-1 text-warn">{t('Norma katalogi yuklanmadi — norma solishtirilmadi')}</span>}
        </div>

        {(narxKutilmoqda || normaKutilmoqda) && <p role="status" className="flex items-center gap-2 text-xs text-text-dim"><Loader2 aria-hidden className="h-3 w-3 animate-spin" />{t('Katalog bilan solishtirilmoqda… Fayl ichidagi topilmalar allaqachon ko‘rinadi.')}</p>}

        <section aria-label={t('Natija')} className="grid gap-3 md:grid-cols-3">
          <div className="karta space-y-1 p-3" data-testid="begona-pul">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-dim">{t('Narx farqi (ustamasiz, QQS siz)')}</h3>
            <p className="text-sm">{t('Fayl narxi katalogdan yuqori')}: <b className="tabular-nums text-warn">{fmtSon(natija.pul.yuqori)} {t('so‘m')}</b> <span className="text-xs text-text-dim">({natija.pul.yuqoriSoni})</span></p>
            <p className="text-sm">{t('Fayl narxi katalogdan past')}: <b className="tabular-nums text-danger">{fmtSon(natija.pul.past)} {t('so‘m')}</b> <span className="text-xs text-text-dim">({natija.pul.pastSoni})</span></p>
            {natija.pul.pulsiz > 0 && <p className="text-xs text-text-dim">{t('Miqdori nomaʼlum, pulga qo‘shilmagan: {n}', { n: natija.pul.pulsiz })}</p>}
            <p className="text-[11px] text-text-dim">{t('Faqat {c}% dan katta farqlar. Fayl narxlari QQS siz deb olingan.', { c: chegara })}</p>
          </div>
          <div className="karta space-y-1 p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-dim">{t('Topilmalar soni')}</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('Tur bo‘yicha filtr')}>
              {TURLAR.map((x) => <button key={x} type="button" aria-pressed={tur.has(x)} onClick={() => turBelgila(x as TopilmaTuri)}
                className={`rounded-full border px-3 py-1 text-sm ${tur.has(x) ? 'border-accent bg-accent/10' : 'border-border'}`}>{turNomi(x)}: <b className="tabular-nums">{natija.sanoq[x as Exclude<TopilmaTuri, 'ustama'>]}</b></button>)}
            </div>
            <p className="text-[11px] text-text-dim">{t('Ustama foizlari topilma emas — pastda, fayldan o‘qilgandek ko‘rsatiladi.')}</p>
          </div>
          <div className="karta space-y-1 p-3" data-testid="begona-qamrov">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-dim">{t('Nima solishtirildi')}</h3>
            {natija.qamrovlar.map((q) => <details key={q.kalit} className="text-sm">
              <summary className="cursor-pointer">{qamrovNomi(q.kalit)}: {qamrovPending(q.kalit) ? <span className="text-text-dim">…</span> : <b className="tabular-nums">{t('solishtirildi {a} / {b}', { a: q.solishtirildi, b: q.jami })}</b>}</summary>
              {!qamrovPending(q.kalit) && Object.keys(q.sabablar).length > 0 && <ul className="ml-4 list-disc text-xs text-text-dim">
                {Object.entries(q.sabablar).map(([s, c]) => <li key={s}>{sababNomi(s)}: {c}</li>)}
              </ul>}
            </details>)}
            <p className="text-[11px] text-text-dim">{t('Solishtirilmagan qator «yaxshi» degani emas.')}</p>
          </div>
        </section>

        <section aria-label={t('Topilmalar')} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-xs text-text-dim">{t('Tartib')}
              <select className="input h-8 text-xs text-text" value={tartib} onChange={(e) => { setTartib(e.target.value as Tartib); setSahifa(0); }}>
                <option value="pul">{t('Pul bo‘yicha (kattadan)')}</option><option value="qator">{t('Fayldagi tartibda')}</option>
              </select>
            </label>
            <button type="button" disabled className="btn inline-flex items-center gap-1 text-xs opacity-60" title={t('Excel hisobot tayyor — yuklab berish tez orada ochiladi')}>
              <Download aria-hidden className="h-4 w-4" />{t('Excel hisobot (rus tilida)')}
            </button>
            <span className="text-[11px] text-text-dim">{korinadigan.length} / {natija.topilmalar.length}</span>
          </div>
          {!korinadigan.length ? <p role="status" className="rounded bg-surface-2/40 px-3 py-2 text-sm text-text-dim">{t('Ko‘rsatadigan topilma yo‘q. Solishtirilmagan qatorlar uchun «Nima solishtirildi» ga qarang.')}</p>
            : <div className="max-w-full overflow-x-auto rounded border border-border/70"><table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-xs" data-testid="begona-jadval">
              <thead><tr>{[t('Tur'), t('Fayldagi joy'), t('Shifr / nomi'), t('Faylda'), t('Solishtirilgan'), t('Koef.'), t('Pul (QQS siz)')].map((h, i) => <th key={h} scope="col" className={`sticky top-0 border-b border-border bg-surface-2 px-3 py-2 text-[11px] font-semibold text-text-dim ${i >= 5 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
              <tbody>{korinadigan.slice(joriy * SAHIFA, (joriy + 1) * SAHIFA).map((x: Topilma) => <tr key={x.id} className="align-top odd:bg-surface even:bg-surface-2/25 [&>td]:border-b [&>td]:border-border/50 [&>td]:px-3 [&>td]:py-2">
                <td className="whitespace-nowrap"><b>{kichikNomi(x.kichik)}</b></td>
                <td className="whitespace-nowrap">«{x.varaq}» · {t('qator')} {x.qator}{(x.soni ?? 1) > 1 && <details className="text-[11px] text-text-dim"><summary className="cursor-pointer">{t('{n} qator', { n: x.soni ?? 1 })}</summary><span className="block max-h-32 overflow-auto whitespace-normal">{(x.joylar ?? []).map(([v, q]) => `«${v}» ${q}`).join(', ')}</span></details>}</td>
                <td className="max-w-72 break-words">{x.kod && <span className="font-mono">{x.kod} </span>}{x.nom}<br /><span className="text-[11px] text-text-dim">{kichikIzoh(x.kichik)}</span></td>
                <td className="break-words tabular-nums">{x.kichik === 'norma_koef' ? t('{a} ta resurs', { a: x.fayl }) : x.fayl}</td>
                <td className="break-words tabular-nums">{x.kichik === 'norma_koef' ? t('{b} dan', { b: x.solishtirilgan }) : x.solishtirilgan}</td>
                <td className="text-right tabular-nums">{x.koef == null ? '—' : `×${fmtSon(x.koef, 4)}`}</td>
                <td className="text-right tabular-nums">{x.pul == null ? '—' : fmtSon(x.pul)}</td>
              </tr>)}</tbody>
            </table></div>}
          {oxirgiSahifa > 0 && <div className="flex items-center gap-2 text-xs">
            <button type="button" className="btn" disabled={joriy === 0} onClick={() => setSahifa(joriy - 1)}>{t('Oldingi')}</button>
            <span className="tabular-nums">{joriy + 1} / {oxirgiSahifa + 1}</span>
            <button type="button" className="btn" disabled={joriy >= oxirgiSahifa} onClick={() => setSahifa(joriy + 1)}>{t('Keyingi')}</button>
          </div>}
        </section>

        {natija.ustama.length > 0 && <details className="karta p-3 text-sm" data-testid="begona-ustama">
          <summary className="cursor-pointer font-medium">{t('Fayldan o‘qilgan ustama foizlari ({n}) — baho berilmaydi', { n: natija.ustama.length })}</summary>
          <ul className="mt-2 space-y-1 text-xs">{natija.ustama.map((u) => <li key={u.id}>«{u.varaq}» · {t('qator')} {u.qator}: {u.nom} — <b className="tabular-nums">{u.fayl}</b>{u.solishtirilgan !== '—' && <span className="text-text-dim"> ({u.solishtirilgan})</span>}</li>)}</ul>
        </details>}
      </>}
    </div>
  </Sahifa>;
}
