/**
 * SvodniyRaschet.tsx — «Сводный сметный расчёт стоимости строительства» (ССР). Hujjat aylanishi bo'limidagi alohida tab (yangi sahifa yo'q).
 * Pul: obyekt smetasining TAYYOR summa paketi (rahbar paneli keshi: faol versiya + smeta podvali kaskadi) — bu yerda faqat bobga joylash va yig'ish
 * (`lib/svodniy-raschet`). Bob taklifi nom/turdan, sababi bilan; foydalanuvchi o'zgartiradi va shartnoma bo'yicha brauzerda eslab qolinadi.
 * 8–12 boblar va zaxira — foydalanuvchi bir marta kiritadi (foiz yoki summa). Noma'lum — «—» va «to'ldirilmagan» ro'yxatida, hech qachon 0 emas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { useRahbarPanel } from '../../api/t2-rahbar-panel';
import { useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import {
  ASOS_NOMI, BOB_NOMI, OBYEKT_BOBLARI, ssrHisobla,
  type SsrBand, type SsrKiritma, type SsrNatija, type SsrObyekt, type SsrYetishmaydi,
} from '../../lib/svodniy-raschet/hisob';
import { BOSH_QORALAMA, ssrQoralamaOl, ssrQoralamaYoz, type SsrQoralama } from '../../lib/svodniy-raschet/qoralama';
import { inp, tugmaAsosiy } from './tomon-yordam';

/**
 * Token kaliti. Mavjud hujjat kalitlari ichida «сводный сметный расчёт» ga mos keladigani yo'q (F2/F3/LRV/… boshqa hujjatlar) — yangi kalit
 * egasi qarori bilan qo'shiladi. Shu paytgacha Excel tugmasi o'chiq turadi (tokensiz, bepul yuklab berilmaydi).
 */
export const SSR_TOKEN_KODI: string | null = null;

const pulMatn = (x: number | null | undefined) => (x == null ? '—' : x.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const sonOl = (v: string): number | null => { const x = v.replace(/[\s ]/g, '').replace(',', '.'); if (!x) return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
const foizMatn = (x: number) => String(x).replace('.', ',');

const Yetmaydi = ({ matn }: { matn?: string }) => <span className="ml-1 rounded bg-danger/15 px-1 text-[11px] font-normal text-danger" data-testid="toldirilmagan">{matn ?? t('to‘ldirilmagan')}</span>;

/** «To'ldirilmagan» ro'yxati (ekran) — hujjatdagi «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» bilan bir xil bandlar. */
export function yetishmaydiMatni(y: SsrYetishmaydi): string {
  switch (y.kod) {
    case 'obyekt_yoq': return t('Hech bir obyekt tanlanmagan.');
    case 'obyekt_summa_yoq': return t('{nom}: smeta summasi hisoblanmagan — bob va undan pastdagi jamilar to‘ldirilmaydi.', { nom: y.nom });
    case 'narxsiz': return t('{nom}: {son} ta narxsiz qator bor — summa to‘liq emas.', { nom: y.nom, son: String(y.son ?? 0) });
    case 'bob_kiritilmagan': return t('{nom}: foiz yoki summa kiritilmagan — jamiga kiritilmagan.', { nom: y.nom });
    case 'qqs_yoq': return t('QQS stavkasi aniqlanmagan — QQS va «Всего» hisoblanmadi. Stavkani o‘zingiz kiriting.');
    case 'qqs_har_xil': return t('Smetalardagi QQS stavkalari farq qiladi ({nom}) — QQS va «Всего» hisoblanmadi.', { nom: y.nom });
  }
}

/* ───────── Sof ko'rinish (fixture bilan ham ishlaydi) ───────── */
export type SvodniyKorinishProps = {
  shartnomalar: ReadonlyArray<{ id: number; nom: string }>; shartnomaId: number; tanlaShartnoma: (id: number) => void;
  /** Tanlash uchun mavjud obyektlar (shartnoma yoki hammasi). */
  royxat: ReadonlyArray<SsrObyekt>;
  d: SsrQoralama; ozgar: (n: SsrQoralama) => void; natija: SsrNatija;
  manbalar: Partial<Record<string, string>>;
  yuklanmoqda?: boolean; xato?: string; onExcel?: () => void;
};

function Summa({ x, ustamasiz, katta = false }: { x: number | null; ustamasiz?: number | null; katta?: boolean }) {
  return (
    <span className="inline-flex flex-col items-end leading-tight tabular-nums">
      <b className={katta ? 'text-[15px]' : 'text-[13px]'} data-testid="summa-ustamali">{pulMatn(x)}</b>
      {ustamasiz !== undefined && <span className="text-[10.5px] text-text-dim" data-testid="summa-ustamasiz">{t('ustamasiz')}: {pulMatn(ustamasiz)}</span>}
    </span>
  );
}

function BandQator({ b, kiritma, ozgar, manba }: { b: SsrBand; kiritma: SsrKiritma | null | undefined; ozgar: (k: SsrKiritma | null) => void; manba: string }) {
  const rejim = kiritma?.rejim ?? 'foiz';
  const qiymat = kiritma?.qiymat ?? null;
  return (
    <li className="space-y-1 rounded border border-border p-2" data-testid="ssr-band">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 text-sm"><b>{b.raqam <= 12 ? `${t('Bob')} ${b.raqam}.` : ''}</b> <span className="break-words">{b.nom}</span>{b.holat === 'kiritilmagan' && <Yetmaydi />}</div>
        <Summa x={b.summa} />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-text-dim">{t('Usul')}
          <select className={`${inp} mt-1 block`} value={rejim} onChange={(e) => ozgar({ rejim: e.target.value === 'summa' ? 'summa' : 'foiz', qiymat })}>
            <option value="foiz">{t('Foiz')}</option><option value="summa">{t('Summa')}</option></select></label>
        <label className="text-xs text-text-dim">{rejim === 'foiz' ? t('Foiz, %') : t('Summa, so‘m (QQS siz)')}
          <input className={`${inp} mt-1 block w-36`} inputMode="decimal" key={`${b.raqam}:${rejim}:${qiymat ?? ''}`} defaultValue={qiymat == null ? '' : String(qiymat).replace('.', ',')}
            onBlur={(e) => { const n = sonOl(e.target.value); ozgar(n == null ? null : { rejim, qiymat: n }); }} /></label>
        {kiritma && <button type="button" className="fz-btn fz-btn--sm" onClick={() => ozgar(null)}>{t('Tozalash')}</button>}
      </div>
      <p className="text-[11px] text-text-dim">
        {b.rejim === 'foiz' ? t('Asos: {asos} = {summa}', { asos: ASOS_NOMI[b.asos], summa: pulMatn(b.asosSumma) }) : t('Asos: {asos}', { asos: ASOS_NOMI[b.asos] })} · {manba}
      </p>
    </li>
  );
}

export function SvodniyKorinish({ shartnomalar, shartnomaId, tanlaShartnoma, royxat, d, ozgar, natija, manbalar, yuklanmoqda, xato, onExcel }: SvodniyKorinishProps) {
  const tanlanganSet = useMemo(() => new Set(d.tanlangan ?? royxat.map((o) => o.id)), [d.tanlangan, royxat]);
  const belgila = (id: number, bor: boolean) => {
    const yangi = new Set(tanlanganSet); if (bor) yangi.add(id); else yangi.delete(id);
    ozgar({ ...d, tanlangan: royxat.map((o) => o.id).filter((x) => yangi.has(x)) });
  };
  const q = d.q;
  const qOl = (k: string, v: string) => ozgar({ ...d, q: { ...d.q, [k]: v } });
  const maydon = (nom: string, k: string, kerak = true) => (
    <label key={k} className="text-xs text-text-dim">{t(nom)}{kerak && !(q[k] ?? '').trim() && <Yetmaydi />}
      <input className={`${inp} mt-1 block w-full`} value={q[k] ?? ''} onChange={(e) => qOl(k, e.target.value)} />
      {manbalar[k] && (q[k] ?? '').trim() && <span className="mt-0.5 block text-[11px] text-text-dim" data-testid={`manba-${k}`}>{manbalar[k]} · {t('o‘zgartirish mumkin')}</span>}
    </label>
  );
  const bandlar: Array<[SsrBand, string]> = [[natija.band8, '8'], [natija.band9, '9'], [natija.band10, '10'], [natija.band11, '11'], [natija.band12, '12']];
  const manbaNom = t('foydalanuvchi kiritadi (shartnoma bo‘yicha eslab qolinadi)');
  return (
    <div className="space-y-3" data-testid="svodniy-raschet">
      <p className="text-xs text-text-dim">{t('«Сводный сметный расчёт»: obyektlar boblarga joylanadi, summalar smetaning tayyor natijasidan olinadi (yangi formula yo‘q). Noma’lum qiymat «—» bo‘lib qoladi.')}</p>
      <div className="grid gap-2 md:grid-cols-4">
        <label className="text-xs text-text-dim md:col-span-2">{t('Shartnoma')}
          <select className={`${inp} mt-1 block w-full`} value={shartnomaId} onChange={(e) => tanlaShartnoma(Number(e.target.value))}>
            {shartnomalar.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            <option value={0}>{t('Boshqa: obyektlarni o‘zim tanlayman')}</option></select></label>
        {maydon('Raqam', 'raqam', false)}
        <label className="text-xs text-text-dim">{t('Sana')}<input type="date" className={`${inp} mt-1 block w-full`} value={q.sana ?? ''} onChange={(e) => qOl('sana', e.target.value)} /></label>
        {maydon('Qurilish (obyekt) nomi', 'obyekt')}
        {maydon('Buyurtmachi', 'zakazchik')}
        {maydon('Pudratchi', 'pudratchi')}
        {maydon('Shartnoma (raqam, sana)', 'shartnoma')}
      </div>

      <details className="rounded border border-border p-2" open={shartnomaId === 0}>
        <summary className="cursor-pointer text-xs font-semibold focus-visible:outline focus-visible:outline-2">{t('Hujjatga kiradigan obyektlar')} ({tanlanganSet.size}/{royxat.length})</summary>
        <ul className="mt-2 space-y-1">
          {royxat.map((o) => (
            <li key={o.id}><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={tanlanganSet.has(o.id)} onChange={(e) => belgila(o.id, e.target.checked)} />
              <span className="min-w-0 break-words">{o.nom}{o.paket == null && <Yetmaydi matn={t('summa yo‘q')} />}</span></label></li>))}
          {!royxat.length && !yuklanmoqda && <li className="text-xs text-text-dim">{t('Obyekt topilmadi.')}</li>}
        </ul>
      </details>
      {yuklanmoqda && <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>}
      {xato && <p className="text-xs text-danger">{xato}</p>}

      {natija.boblar.map((b) => (
        <section key={b.raqam} aria-label={`${t('Bob')} ${b.raqam}`} className="space-y-1" data-testid={`ssr-bob-${b.raqam}`}>
          <h3 className="text-sm font-semibold"><span className="text-text-dim">{t('Bob')} {b.raqam}.</span> {b.nom}</h3>
          {b.qatorlar.length === 0 && <p className="text-xs text-text-dim">{t('Bu bobda obyekt yo‘q.')}</p>}
          <ul className="space-y-1">
            {b.qatorlar.map((o) => (
              <li key={o.id} className="space-y-1 rounded border border-border p-2" data-testid="ssr-obyekt">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 break-words text-sm">{o.nom}{o.ustamali == null && <Yetmaydi />}</div>
                  <Summa x={o.ustamali} ustamasiz={o.ustamasiz} />
                </div>
                <div className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <label className="text-xs text-text-dim">{t('Bob')}
                    <select className={`${inp} mt-1 block w-full`} value={o.bob} onChange={(e) => ozgar({ ...d, qoldaBob: { ...d.qoldaBob, [o.id]: Number(e.target.value) } })}>
                      {OBYEKT_BOBLARI.map((n) => <option key={n} value={n}>{n}. {BOB_NOMI[n]}</option>)}</select>
                    <span className="mt-0.5 block text-[11px] text-text-dim" data-testid="bob-sabab">
                      {o.bobManba === 'qolda' ? t('Siz belgilagansiz.') : `${t('Taklif')}: ${t(o.sabab)}`}{o.bobManba === 'taklif' && o.ishonch === 'past' && <Yetmaydi matn={t('tekshiring')} />}</span>
                  </label>
                  <label className="text-xs text-text-dim">{t('Smeta raqami')}
                    <input className={`${inp} mt-1 block w-full`} value={d.smetaRaqam[o.id] ?? ''} onChange={(e) => ozgar({ ...d, smetaRaqam: { ...d.smetaRaqam, [o.id]: e.target.value } })} /></label>
                </div>
                {o.narxsizSoni > 0 && o.ustamali != null && <p className="text-[11px] text-warn">{t('{son} ta narxsiz qator — summa to‘liq emas.', { son: String(o.narxsizSoni) })}</p>}
              </li>))}
          </ul>
          <div className="flex items-center justify-between gap-2 border-t border-border pt-1 text-sm"><span>{t('Bob {n} bo‘yicha jami', { n: String(b.raqam) })}</span>
            {b.qatorlar.length ? <Summa x={b.jami} ustamasiz={b.ustamasizJami} /> : <span className="text-text-dim">—</span>}</div>
        </section>))}

      <div className="flex items-center justify-between gap-2 rounded bg-surface-2 p-2 text-sm font-semibold" data-testid="ssr-itogo17"><span>{t('Jami 1–7 boblar')}</span><Summa x={natija.itogo17} katta /></div>

      <section aria-label={t('8–12 boblar va zaxira')} className="space-y-2">
        <h3 className="text-sm font-semibold">{t('Boblar 8–12 va zaxira')}</h3>
        <p className="text-xs text-text-dim">{t('Bu boblar smetadan emas: foiz yoki summani bir marta o‘zingiz kiriting, shartnoma bo‘yicha eslab qolinadi.')}</p>
        <ul className="space-y-2">
          {bandlar.map(([b, k]) => (
            <BandQator key={k} b={b} kiritma={d.qoshimcha[k]} manba={manbaNom} ozgar={(n) => ozgar({ ...d, qoshimcha: { ...d.qoshimcha, [k]: n } })} />))}
          <li className="flex items-center justify-between gap-2 rounded bg-surface-2 p-2 text-sm font-semibold" data-testid="ssr-itogo112"><span>{t('Jami 1–12 boblar')}</span><Summa x={natija.itogo112} katta /></li>
          <BandQator b={natija.zaxira} kiritma={d.qoshimcha['13']} manba={manbaNom} ozgar={(n) => ozgar({ ...d, qoshimcha: { ...d.qoshimcha, '13': n } })} />
        </ul>
      </section>

      <section aria-label={t('Yakuniy jamilar')} className="space-y-1 rounded border border-border p-2 text-sm" data-testid="ssr-yakun">
        <div className="flex items-center justify-between gap-2"><span>{t('Zaxira bilan jami')}</span><Summa x={natija.itogoZaxira} /></div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="text-xs text-text-dim">{t('QQS stavkasi, %')}{natija.qqsFoiz == null && <Yetmaydi />}
            <input className={`${inp} mt-1 block w-24`} inputMode="decimal" key={`qqs:${d.qqsFoiz ?? ''}`} defaultValue={d.qqsFoiz == null ? '' : String(d.qqsFoiz).replace('.', ',')}
              placeholder={natija.qqsFoiz != null && natija.qqsManba === 'smeta' ? foizMatn(natija.qqsFoiz) : ''}
              onBlur={(e) => ozgar({ ...d, qqsFoiz: sonOl(e.target.value) })} />
            <span className="mt-0.5 block text-[11px] text-text-dim">{natija.qqsFoiz != null ? (natija.qqsManba === 'qolda' ? t('Siz kiritgansiz.') : t('Smeta podvalidan olindi.')) : t('Smetada yagona stavka yo‘q — kiriting.')}</span></label>
          <Summa x={natija.qqs} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border pt-1 text-base font-semibold" data-testid="ssr-vsego"><span>{t('Hammasi (QQS bilan)')}</span><Summa x={natija.vsego} katta /></div>
      </section>

      {natija.toldirilmagan.length > 0 && (
        <section aria-label={t('To‘ldirilmagan')} className="rounded border border-danger/40 p-2" data-testid="ssr-toldirilmagan">
          <div className="text-xs font-semibold text-danger">{t('To‘ldirilmagan')} ({natija.toldirilmagan.length})</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">{natija.toldirilmagan.map((y, i) => <li key={`${y.kod}:${i}`}>{yetishmaydiMatni(y)}</li>)}</ul>
        </section>)}

      <div className="space-y-1">
        <button type="button" className={tugmaAsosiy} disabled={!onExcel} onClick={onExcel} data-testid="ssr-excel">{t('Excel (.xlsx) yuklab olish')}</button>
        {!onExcel && <p className="text-[11px] text-text-dim" data-testid="ssr-excel-izoh">{t('Fayl chiqarish uchun token narxi kaliti hali yo‘q — egasi qarori kerak. Ekrandagi hisob tayyor.')}</p>}
        <p className="text-[11px] text-text-dim">{t('Grafalar: «Всего» smetaning ustamali summasi (QQS siz). Qurilish/montaj/uskuna bo‘linishi smeta ma’lumotida yuritilmaydi, shuning uchun 4–7-grafalar bo‘sh.')}</p>
      </div>
    </div>
  );
}

/* ───────── Konteyner: ma'lumotni yuklaydi, qoralamani eslaydi ───────── */
export function SvodniyRaschet({ kompaniyaId }: { kompaniyaId: number }) {
  const panel = useRahbarPanel(kompaniyaId);
  const [turlar, setTurlar] = useState<Record<number, string | null>>({});
  const [shId, setShId] = useState<number | null>(null);
  const [d, setD] = useState<SsrQoralama>(BOSH_QORALAMA);
  const [manbalar, setManbalar] = useState<Partial<Record<string, string>>>({});
  const avto = useRef<Record<string, string>>({});
  const qRef = useRef(d.q); qRef.current = d.q;

  useEffect(() => {
    let bekor = false;
    void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => { if (!bekor && r.ok && Array.isArray(r.qatorlar)) setTurlar(Object.fromEntries(r.qatorlar.map((o) => [o.id, o.tur ?? null]))); });
    return () => { bekor = true; };
  }, [kompaniyaId]);

  const natijaPanel = panel.data;
  const shartnomalar = useMemo(() => (natijaPanel?.shartnomalar ?? []).filter((s) => Array.isArray(s.obyektlar) && s.obyektlar.length > 0)
    .map((s) => ({ id: s.id, nom: `№ ${s.raqam ?? s.id}${s.nom ? ` — ${s.nom}` : ''}`, raqam: s.raqam, shNom: s.nom, obyektlar: s.obyektlar })), [natijaPanel]);
  const joriyShId = shId ?? shartnomalar[0]?.id ?? 0;
  const sh = shartnomalar.find((s) => s.id === joriyShId) ?? null;

  const royxat: SsrObyekt[] = useMemo(() => {
    const idlar = sh ? new Set(sh.obyektlar) : null;
    return (natijaPanel?.obyektlar ?? []).filter((o) => !idlar || idlar.has(o.obyekt_id))
      .map((o) => ({ id: o.obyekt_id, nom: o.nom, tur: turlar[o.obyekt_id] ?? null, paket: o.smeta ?? null }));
  }, [natijaPanel, sh, turlar]);

  // Shartnoma almashganda: avvalgi qoralama saqlanadi, yangisi o'qiladi.
  const yuklangan = useRef<number | null>(null);
  const [tayyorShId, setTayyorShId] = useState<number | null>(null);
  useEffect(() => {
    if (natijaPanel == null || yuklangan.current === joriyShId) return;
    yuklangan.current = joriyShId;
    avto.current = {};
    setManbalar({});
    setD(ssrQoralamaOl(globalThis.localStorage, kompaniyaId, joriyShId));
    setTayyorShId(joriyShId);
  }, [natijaPanel, joriyShId, kompaniyaId]);
  const dRef = useRef(d); dRef.current = d;
  useEffect(() => {
    if (yuklangan.current !== joriyShId) return;
    ssrQoralamaYoz(globalThis.localStorage, kompaniyaId, joriyShId, d);
  }, [d, joriyShId, kompaniyaId]);

  const tanlangan = useMemo(() => (d.tanlangan ? royxat.filter((o) => d.tanlangan!.includes(o.id)) : royxat), [royxat, d.tanlangan]);
  const natija = useMemo(() => ssrHisobla({ obyektlar: tanlangan, qoldaBob: d.qoldaBob, smetaRaqam: d.smetaRaqam, qoshimcha: d.qoshimcha, qqsFoiz: d.qqsFoiz }), [tanlangan, d]);

  // Bir marta kiritish: bo'sh maydon shartnomadan / imzochilar reestridan to'ladi (qo'lda yozilgan saqlanadi), manbasi ko'rsatiladi.
  const [nomlar] = useHujjatTomonlari(kompaniyaId, tanlangan[0]?.id ?? null);
  const toldir = useCallback((k: string, v: string | null | undefined, manba: string) => {
    const yangi = (v ?? '').trim(); if (!yangi || tayyorShId !== joriyShId) return;
    const joriy = (qRef.current[k] ?? '').trim();
    if (joriy && joriy !== avto.current[k]) return;
    if (joriy === yangi) return;
    avto.current[k] = yangi; setD((x) => ({ ...x, q: { ...x.q, [k]: yangi } })); setManbalar((m) => ({ ...m, [k]: manba }));
  }, [joriyShId, tayyorShId]);
  useEffect(() => {
    toldir('shartnoma', sh ? `№ ${sh.raqam ?? sh.id}${sh.shNom ? `, ${sh.shNom}` : ''}` : null, t('shartnomadan'));
    toldir('obyekt', sh?.shNom ?? null, t('shartnomadan'));
    toldir('zakazchik', nomlar.zakazchik, t('imzochilar reestridan'));
    toldir('pudratchi', nomlar.pudratchi, t('imzochilar reestridan'));
    if (!(qRef.current.sana ?? '').trim()) setD((x) => (x.q.sana ? x : { ...x, q: { ...x.q, sana: bugunToshkent() } }));
  }, [sh, nomlar.zakazchik, nomlar.pudratchi, toldir, d.q.sana, tayyorShId]);

  const excel = useCallback(async () => {
    if (!SSR_TOKEN_KODI) return;
    const [{ ssrYoz }, { hujjatTokenBilan }, { downloadBlob }, { toast }] = await Promise.all([
      import('../../lib/svodniy-raschet/eksport'), import('../../lib/token-hujjat'), import('../../lib/construction-document-control/export/download-helper'), import('../../umumiy/ui/Toast'),
    ]);
    const f = ssrYoz(natija, d.q);
    const tk = await hujjatTokenBilan({ kompaniyaId, bytes: f.bytes, hujjat: SSR_TOKEN_KODI, sabab: `ССР · ${d.q.obyekt ?? ''} · ${d.q.raqam ?? ''}` }, () => downloadBlob(f.bytes, f.faylNomi));
    if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
    if (tk.xabar) toast(tk.xabar, 'ok');
  }, [natija, d.q, kompaniyaId]);

  return <SvodniyKorinish shartnomalar={shartnomalar} shartnomaId={joriyShId} tanlaShartnoma={setShId} royxat={royxat} d={d} ozgar={setD} natija={natija} manbalar={manbalar}
    yuklanmoqda={panel.isLoading} xato={panel.isError ? t('Smeta summalarini o‘qib bo‘lmadi. Qayta urinib ko‘ring.') : undefined} onExcel={SSR_TOKEN_KODI ? () => void excel() : undefined} />;
}
