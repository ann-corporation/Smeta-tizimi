/**
 * korinishlar.tsx — «Qurilish maydoni» 7 ko'rinishi. Har biri: bitta o'qish (mavjud o'quvchilar) -> sof model (lib/quruvchi) -> kartalar.
 * O'qilmagan manba sabab bilan ko'rsatiladi. Pul yo'q; hajmlar birligi bilan.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useFaqatOqish } from '../../umumiy/kontekst/FaqatOqish';
import { bugunManbaOl, brigadaManbaOl, haftalikManbaOl, ijroManbaOl, kirimlarOl, kuzatuvManbaOl } from '../../api/t2-quruvchi';
import { texnikaMalumotOl } from '../../api/t2-texnika-hujjat';
import { TexnikaTamirBelgisi } from '../texnika/TexnikaTamirBelgisi';
import { bugunTaxta, type BugunTaxta } from '../../lib/quruvchi/bugun-taxta';
import { brigadaHisoboti, type BrigadaHisobot, type BrigadaIsh } from '../../lib/quruvchi/brigada-hisobot';
import { texnikaKunlik, type TexnikaKunlik } from '../../lib/quruvchi/texnika-kunlik';
import { kirishJurnali, KIRISH_OGOH_NOMI, type KirishJurnal } from '../../lib/quruvchi/kirish-jurnal';
import { ijroToliqlik, type AosrHolati, type IjroQator, type IjroToliqlik } from '../../lib/quruvchi/ijro-toliqlik';
import { ijroXaritasi, type IjroRoyxat, type NazoratRoyxat } from '../../lib/quruvchi/sifat';
import { ijroRoyxatOl, nazoratRoyxatOl, SIFAT_YOQ_SABAB, type SifatOqish } from '../../api/t2-sifat';
import { qaytarishlarOl } from '../../api/t2-qaytarish';
import { QaytarishRoyxati } from './Qaytarish';
import { rejaRoyxatOl } from '../../api/t2-sifat-reja';
import { PPR_ISH_NOMI, pprIshHolatlari, type RejaRoyxat } from '../../lib/quruvchi/sifat-reja';
import { bugunToshkent } from '../../lib/aosr-sana';
import { AktHajmQator } from './AktHajmQator';
import { ishNomlari, KirishNatijaChip, KirishNazoratXulosa, NazoratForma, NazoratYopish, SertifikatChip, SifatYoqOgoh, SxemaForma, SxemaKarta } from './sifat-korinish';
import { kuzatuv, KUZATUV_MANBA_NOMI, type Kuzatuv } from '../../lib/quruvchi/eslatma-kuzatuv';
import { haftalikOl, keshKaliti, type Haftalik, type HaftalikManba } from '../../lib/quruvchi/haftalik';
import { davrOqiOmbor, guruhlar as hseGuruhlar } from '../../lib/hse/hisob';
import type { BirlikJami, Manba } from '../../lib/quruvchi/umumiy';

/* ───── umumiy bo'laklar ───── */
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const son = (x: number | null | undefined): string => (x == null || !Number.isFinite(x) ? '—' : NF.format(x));
const jamiMatn = (j: readonly BirlikJami[]): string => (j.length ? j.map((x) => `${son(x.hajm)} ${x.birlik || t('birliksiz')}`).join(' · ') : '—');

/** `tayyor` berilsa o'qish bo'lmaydi (sinov va namuna ko'rinishi uchun). */
function useYukla<T>(fn: { (): Promise<T> }, deps: readonly unknown[], tayyor?: T): { data: T | null; yuk: boolean; xato: string | null; qayta: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [yuk, setYuk] = useState(true);
  const [xato, setXato] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const joriy = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useCallback(fn, deps);
  useEffect(() => {
    if (tayyor !== undefined) return;
    const id = ++joriy.current; setYuk(true); setXato(null);
    f().then((d) => { if (joriy.current === id) { setData(d); setYuk(false); } }, (e: unknown) => { if (joriy.current === id) { setXato(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); setYuk(false); } });
  }, [f, n, tayyor]);
  if (tayyor !== undefined) return { data: tayyor, yuk: false, xato: null, qayta: () => undefined };
  return { data, yuk, xato, qayta: () => setN((x) => x + 1) };
}

export function Bolim({ sarlavha, xom, soni, manba, havola, children, testId }: { sarlavha: string; xom?: boolean; soni?: number | null; manba: string; havola?: string; children: ReactNode; testId?: string }) {
  return (
    <section className="rounded-md border border-border p-3" aria-label={xom ? sarlavha : t(sarlavha)} data-testid={testId}>
      <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-[14px] font-semibold">{xom ? sarlavha : t(sarlavha)}{soni != null && <span className="text-[12px] font-normal text-text-mute">({soni})</span>}</h3>
      {children}
      <div className="mt-2 text-[11px] text-text-mute" data-testid="manba">{t('Manba')}: {t(manba)}{havola && <> · <Link className="underline" to={havola}>{t('Ochish')}</Link></>}</div>
    </section>
  );
}
const Yoq = ({ sabab }: { sabab: string }) => <div className="text-[13px] text-text-dim" data-testid="malumot-yoq">{t('ma’lumot yo‘q')} <span className="text-[11px]">({t(sabab)})</span></div>;
const Bosh = ({ matn }: { matn: string }) => <div className="text-[13px] text-text-mute">{t(matn)}</div>;
const Yuklanmoqda = () => <div className="text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</div>;
const Xato = ({ x, qayta }: { x: string; qayta: () => void }) => <div className="text-[13px] text-danger" role="alert">{x} <button type="button" className="fz-btn fz-btn--sm" onClick={qayta}>{t('Qayta urinish')}</button></div>;
const Chip = ({ rang, children }: { rang: 'ok' | 'warn' | 'danger' | 'dim'; children: ReactNode }) => {
  const c = { ok: 'text-ok border-ok', warn: 'text-warn border-warn', danger: 'text-danger border-danger', dim: 'text-text-mute border-border' }[rang];
  return <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] leading-none ${c}`}>{children}</span>;
};
function ManbaRoyxat<T>({ m, bosh, children }: { m: Manba<T>; bosh: string; children: (q: T[]) => ReactNode }) {
  if (!m.ok) return <Yoq sabab={m.sabab} />;
  return <>{m.qatorlar.length ? children(m.qatorlar) : <Bosh matn={bosh} />}{m.toliqEmas && <div className="mt-1 text-[11px] text-warn">{t('Ro‘yxat to‘liq emas: manbalardan biri o‘qilmadi yoki chegara')}</div>}</>;
}
const Karta = ({ children, testId }: { children: ReactNode; testId?: string }) => <li className="rounded border border-border px-2 py-1.5 text-[13px]" data-testid={testId}>{children}</li>;

/* ───── 1. Bugun ───── */
export function BugunKorinish({ kompaniyaId, obyektId, bugun, tayyor }: { kompaniyaId: number; obyektId: number; bugun: string; tayyor?: Awaited<ReturnType<typeof bugunManbaOl>> }) {
  const r = useYukla(() => bugunManbaOl({ kompaniyaId, obyektId, bugun }), [kompaniyaId, obyektId, bugun], tayyor);
  const b: BugunTaxta | null = useMemo(() => (r.data ? bugunTaxta({ bugun, ...r.data }) : null), [r.data, bugun]);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !b) return <Yuklanmoqda />;
  return (
    <div className="grid gap-3 md:grid-cols-2" data-testid="maydon-bugun">
      <Bolim sarlavha="Bugun rejadagi ishlar" soni={b.reja.ok ? b.reja.qatorlar.length : null} manba="Ish grafigi (kalendar reja)" havola="/admin/grafik">
        <ManbaRoyxat m={b.reja} bosh="Bugunga grafikda ish yo‘q">{(q) => <ul className="flex flex-col gap-1">{q.map((x) => (
          <Karta key={x.id}><div className="font-medium">{x.kod ? `${x.kod} · ` : ''}{x.nom}</div><div className="text-[12px] text-text-mute">{x.bosh} — {x.tugash}{x.faktFoiz != null && ` · ${t('bajarildi')} ${Math.round(x.faktFoiz * 100)}%`}{x.kechikmoqda && <> · <Chip rang="danger">{t('kechikmoqda')}</Chip></>}</div></Karta>
        ))}</ul>}</ManbaRoyxat>
      </Bolim>
      <Bolim sarlavha="Kechikayotgan ishlar" soni={b.kechikayotgan.ok ? b.kechikayotgan.qatorlar.length : null} manba="Ish grafigi va fakt" havola="/admin/grafik">
        <ManbaRoyxat m={b.kechikayotgan} bosh="Kechikayotgan ish yo‘q">{(q) => <ul className="flex flex-col gap-1">{q.slice(0, 15).map((x) => (
          <Karta key={x.id}><div className="font-medium">{x.nom}</div><div className="text-[12px] text-text-mute">{t('{n} kun kechikish', { n: x.kechikishKun })} · {x.bosh} — {x.tugash}</div></Karta>
        ))}</ul>}</ManbaRoyxat>
      </Bolim>
      <Bolim sarlavha="Kutilayotgan materiallar" soni={b.material.ok ? b.material.qatorlar.length : null} manba="Material zayavkalari (hali kelmagan, muddati 2 kun ichida yoki o‘tgan)" havola="/admin/xarid">
        <ManbaRoyxat m={b.material} bosh="Kutilayotgan material yo‘q">{(q) => <ul className="flex flex-col gap-1">{q.map((x) => (
          <Karta key={x.id}><div className="font-medium">{x.nom}</div><div className="text-[12px] text-text-mute">{t('Qoldi')}: {son(x.qoldi)} {x.birlik ?? ''} · {t('kerak')}: {x.kerak}{x.muddatOtgan && <> · <Chip rang="danger">{t('muddati o‘tgan')}</Chip></>}</div></Karta>
        ))}</ul>}</ManbaRoyxat>
      </Bolim>
      <Bolim sarlavha="Odamlar (bugungi tabel)" manba="Tabel va ta’tillar (obyektga biriktirilgan xodimlar)" havola="/admin/hr">
        {!b.odam.ok ? <Yoq sabab={b.odam.sabab} /> : (
          <div className="text-[13px]">
            <div>{t('Keldi')}: <b>{b.odam.keldi}</b> · {t('Kelmadi')}: <b>{b.odam.kelmadi.length}</b> · {t('Belgilanmagan')}: <b>{b.odam.belgilanmagan}</b></div>
            {b.odam.kelmadi.length > 0 && <ul className="mt-1 flex flex-col gap-1">{b.odam.kelmadi.map((o) => <Karta key={o.ism}>{o.ism} — <span className="text-text-mute">{t(o.sabab)}</span></Karta>)}</ul>}
            {b.odam.belgilanmagan > 0 && <div className="mt-1 text-[12px] text-warn">{t('Tabelda bugun belgisi qo‘yilmagan xodimlar bor')}</div>}
          </div>
        )}
      </Bolim>
      <Bolim sarlavha="Imzo yoki natija kutayotgan hujjatlar" soni={b.aktlar.ok ? b.aktlar.qatorlar.length : null} manba="АОСР reestri (imzolanmagan) va laboratoriya protokollari (natija kutilmoqda)" havola="/admin/aosr">
        <ManbaRoyxat m={b.aktlar} bosh="Kutayotgan hujjat yo‘q">{(q) => <ul className="flex flex-col gap-1">{q.map((x, i) => (
          <Karta key={`${x.tur}${x.raqam}${i}`}><Chip rang={x.tur === 'aosr' ? 'warn' : 'dim'}>{x.tur === 'aosr' ? 'АОСР' : t('Laboratoriya')}</Chip> {x.raqam ?? '—'} {x.nom ? `· ${x.nom}` : ''}<span className="text-[12px] text-text-mute">{x.sana ? ` · ${x.sana}` : ''}</span></Karta>
        ))}</ul>}</ManbaRoyxat>
      </Bolim>
    </div>
  );
}

/* ───── 2. Brigada hisoboti ───── */
const IshQator = ({ i }: { i: BrigadaIsh }) => <li className="flex justify-between gap-2 text-[13px]"><span className="min-w-0">{i.kod ? <span className="text-text-mute">{i.kod} </span> : null}{i.nom}</span><span className="shrink-0 tabular-nums">{son(i.hajm)} {i.birlik ?? ''}</span></li>;
export function BrigadaKorinish({ kompaniyaId, obyektId, kun, tayyor }: { kompaniyaId: number; obyektId: number; kun: string; tayyor?: Awaited<ReturnType<typeof brigadaManbaOl>> }) {
  const r = useYukla(() => brigadaManbaOl({ kompaniyaId, obyektId, dan: kun, gacha: kun }), [kompaniyaId, obyektId, kun], tayyor);
  const h: BrigadaHisobot | null = useMemo(() => (r.data && r.data.fakt.ok && r.data.naryad.ok
    ? brigadaHisoboti({ sana: kun, fakt: r.data.fakt.qatorlar, odam: r.data.odam.ok ? r.data.odam.qatorlar : [], naryad: r.data.naryad.qatorlar }) : null), [r.data, kun]);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !r.data) return <Yuklanmoqda />;
  const d = r.data;
  return (
    <div className="flex flex-col gap-3" data-testid="maydon-brigada">
      {!d.fakt.ok && <Yoq sabab={d.fakt.sabab} />}
      {!d.naryad.ok && <Yoq sabab={d.naryad.sabab} />}
      {h && (
        <>
          <div className="text-[13px]">{t('Jami bajarilgan')}: <b>{jamiMatn(h.jami)}</b></div>
          {h.brigadalar.length === 0 && <Bosh matn="Bu kunda faol naryad (brigada) yo‘q" />}
          {h.brigadalar.map((b) => (
            <Bolim key={b.raqam} xom sarlavha={b.brigada ? `${b.usta} · ${b.brigada}` : b.usta} manba="Naryad va fakt jurnali" havola="/admin/naryad" testId="brigada-karta">
              <div className="mb-1 text-[12px] text-text-mute">{t('Naryad')} № {b.raqam}</div>
              {b.tafsilotYoq && <Yoq sabab="Naryad tafsiloti o‘qilmadi — ishlar bog‘lanmadi" />}
              {!b.tafsilotYoq && b.ishlar.length === 0 && <Bosh matn="Bu kunda naryad ishlari bo‘yicha fakt yozilmagan" />}
              {b.ishlar.length > 0 && <ul className="flex flex-col gap-0.5">{b.ishlar.map((i) => <IshQator key={i.qatorId} i={i} />)}</ul>}
              {b.ishlar.length > 0 && <div className="mt-1 text-[12px]">{t('Jami')}: {jamiMatn(b.jami)}</div>}
            </Bolim>
          ))}
          {h.ikkilangan.length > 0 && (
            <Bolim sarlavha="Bir nechta brigadada turgan ishlar" soni={h.ikkilangan.length} manba="Naryad (bir kunda bir qator bir nechta faol naryadda)">
              <ul className="flex flex-col gap-0.5">{h.ikkilangan.map((i) => <li key={i.qatorId} className="text-[13px]">{i.nom} — {son(i.hajm)} {i.birlik ?? ''} <span className="text-text-mute">({i.naryadlar.join(', ')})</span></li>)}</ul>
            </Bolim>
          )}
          {h.brigadasiz.length > 0 && (
            <Bolim sarlavha="Brigadasi noma’lum ishlar" soni={h.brigadasiz.length} manba="Fakt jurnali (hech bir faol naryadda yo‘q)" havola="/admin/fakt">
              <ul className="flex flex-col gap-0.5">{h.brigadasiz.map((i) => <IshQator key={i.qatorId} i={i} />)}</ul>
            </Bolim>
          )}
        </>
      )}
      <Bolim sarlavha="Ishga kelganlar" soni={d.odam.ok ? (h?.odamlar.length ?? new Set(d.odam.qatorlar.map((o) => o.ism)).size) : null} manba="Tabel («K» — keldi); brigadaga bo‘linmaydi — tabelda brigada a’zoligi yo‘q" havola="/admin/hr">
        {!d.odam.ok ? <Yoq sabab={d.odam.sabab} /> : (h?.odamlar.length ?? 0) > 0 ? <div className="text-[13px]">{h!.odamlar.join(', ')}</div> : <Bosh matn="Tabelda bu kunga «keldi» belgisi yo‘q" />}
      </Bolim>
    </div>
  );
}

/* ───── 3. Texnika jurnali ───── */
export function TexnikaKorinish({ kompaniyaId, obyektId, dan, gacha, tayyor }: { kompaniyaId: number; obyektId: number; dan: string; gacha: string; tayyor?: Awaited<ReturnType<typeof texnikaMalumotOl>> }) {
  const r = useYukla(() => texnikaMalumotOl(kompaniyaId, dan, gacha), [kompaniyaId, dan, gacha], tayyor);
  const k: TexnikaKunlik | null = useMemo(() => (r.data && r.data.ok ? texnikaKunlik({ obyektId, dan, gacha, ...r.data }) : null), [r.data, obyektId, dan, gacha]);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !r.data) return <Yuklanmoqda />;
  if (!r.data.ok) return <Yoq sabab={r.data.error} />;
  if (!k) return null;
  return (<>
    <TexnikaTamirBelgisi kompaniyaId={kompaniyaId} obyektId={obyektId} dan={dan} gacha={gacha} jurnal={k.qatorlar} />
    <Bolim sarlavha="Texnika kunlik jurnali" soni={k.qatorlar.length} manba="Transport reyslari (bekatida shu obyekt bo‘lgan, bajarilgan reyslar)" havola="/admin/haydovchi" testId="maydon-texnika">
      <div className="mb-2 text-[13px]">{t('Mashinalar')}: <b>{k.mashinaSoni}</b> · {t('Reyslar')}: <b>{k.reysSoni}</b></div>
      {k.boglanmagan > 0 && <div className="mb-2 text-[12px] text-warn">{t('{n} ta reys hech bir obyektga bog‘lanmagan — bu ro‘yxatga kirmadi', { n: k.boglanmagan })}</div>}
      {k.qatorlar.length === 0 ? <Bosh matn="Bu davrda obyektga texnika reysi yozilmagan" /> : (
        <ul className="flex flex-col gap-1">{k.qatorlar.map((q) => (
          <Karta key={`${q.sana}${q.mashinaId}`} testId="texnika-qator">
            <div className="flex flex-wrap justify-between gap-x-2"><span className="font-medium">{q.mashina}{q.raqam ? ` · ${q.raqam}` : ''}</span><span className="text-text-mute">{q.sana}</span></div>
            <div className="text-[12px] text-text-mute">{q.haydovchilar.join(', ') || t('haydovchi yozilmagan')} · {t('reys')}: {q.reysSoni} · {t('km')}: {son(q.km)} · {t('motosoat')}: {son(q.soat)} · {t('yoqilg‘i (l)')}: {son(q.faktL)}{q.normaL != null && ` / ${t('me’yor')} ${son(q.normaL)}`}</div>
            {q.olchovsiz > 0 && <div className="text-[11px] text-warn">{t('{n} ta reysda km ham, motosoat ham yozilmagan', { n: q.olchovsiz })}</div>}
          </Karta>
        ))}</ul>
      )}
    </Bolim>
  </>);
}

/* ───── 4. Kirish nazorati ───── */
export function KirishKorinish({ kompaniyaId, obyektId, obyektNom, dan, gacha, tayyor, tayyorNazorat }: {
  kompaniyaId: number; obyektId: number; obyektNom: string; dan: string; gacha: string; tayyor?: Awaited<ReturnType<typeof kirimlarOl>>; tayyorNazorat?: SifatOqish<NazoratRoyxat>;
}) {
  const r = useYukla(() => kirimlarOl({ kompaniyaId, obyektId, obyektNom, dan, gacha }), [kompaniyaId, obyektId, obyektNom, dan, gacha], tayyor);
  const nz = useYukla(() => nazoratRoyxatOl(kompaniyaId, obyektId), [kompaniyaId, obyektId], tayyorNazorat);
  const qt = useYukla(() => qaytarishlarOl(kompaniyaId, obyektId), [kompaniyaId, obyektId]);
  const [ochiq, setOchiq] = useState<number | null>(null);
  const faqatOqish = useFaqatOqish();
  const omborKoradi = useRuxsat('warehouse.read');
  const nazorat = nz.data;
  const qaytarishlar = qt.data?.ok ? qt.data.qaytarishlar : [];
  const xarita = useMemo(() => (nazorat?.ok ? new Map(nazorat.data.yozuvlar.map((y) => [y.harakatId, y] as const)) : null), [nazorat]);
  const j: KirishJurnal | null = useMemo(() => (r.data && r.data.ok ? kirishJurnali(r.data.qatorlar, dan, gacha, xarita) : null), [r.data, dan, gacha, xarita]);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !r.data || nz.yuk) return <Yuklanmoqda />;
  if (!r.data.ok) return <Yoq sabab={r.data.sabab} />;
  if (!j) return null;
  const yoqilgan = !!nazorat?.ok;
  /* Qaytarish kirimning o'zini ham o'zgartiradi (qolgani yangi qator): uchalasi birga o'qiladi. */
  const yangila = () => { setOchiq(null); nz.qayta(); r.qayta(); qt.qayta(); };
  return (
    <Bolim sarlavha="Materiallarni kirish nazorati jurnali" soni={j.qatorlar.length} manba="Ombor kirimlari (prixod) — qayta kiritilmaydi; ko‘rik natijasi va sifat hujjati — kirish nazorati yozuvidan" havola={omborKoradi ? '/admin/logistika' : undefined} testId="maydon-kirish">
      {nazorat ? <KirishNazoratXulosa nazorat={nazorat} obyektNom={obyektNom} son={j.nazoratSon} /> : <SifatYoqOgoh sabab={nz.xato ?? SIFAT_YOQ_SABAB} />}
      {!yoqilgan && <div className="mb-2 text-[12px] text-text-mute">{t('Sertifikat (pasport) raqami va ko‘rik natijasi hali o‘qilmadi — «noma’lum» deb ko‘rsatiladi, «mos» deb emas.')}</div>}
      <div className="mb-2 text-[13px]">{t('Jami')}: <b>{jamiMatn(j.jami)}</b>{j.ogohSoni > 0 && <> · <Chip rang="warn">{t('{n} ta yozuvda kamchilik', { n: j.ogohSoni })}</Chip></>}</div>
      <QaytarishRoyxati qaytarishlar={qaytarishlar} obyektNom={obyektNom} />
      {j.qatorlar.some((q) => q.ombor) && <div className="fz-note fz-note--info mb-2" data-testid="kirish-omborda">{t('Ombor nomi yozilgan qatorlar omborga kelgan (obyekti ko‘rsatilmagan) — ularni ham shu yerda tekshirish mumkin.')}</div>}
      {j.qatorlar.length === 0 ? <Bosh matn="Bu davrda obyektga material kirimi yozilmagan" /> : (
        <ul className="flex flex-col gap-1">{j.qatorlar.map((q) => (
          <Karta key={q.id} testId="kirish-qator">
            <div className="flex flex-wrap justify-between gap-x-2"><span className="font-medium">{q.tartib}. {q.nomi}</span><span className="tabular-nums">{son(q.hajm)} {q.birlik ?? ''}</span></div>
            <div className="text-[12px] text-text-mute">{q.sana} · {q.yetkazuvchi ?? t('yetkazuvchi yozilmagan')}{q.ombor ? ` · ${q.ombor}` : ''}</div>
            <div className="mt-0.5 flex flex-wrap gap-1"><SertifikatChip q={q} malum={yoqilgan} /><KirishNatijaChip q={q} />{q.ogoh.map((o) => <Chip key={o} rang="warn">{t(KIRISH_OGOH_NOMI[o])}</Chip>)}</div>
            {q.nazorat?.izoh && <div className="text-[12px]">{t('Ko‘rik izohi')}: {q.nazorat.izoh}</div>}
            {q.nazorat?.tekshirdi && <div className="text-[12px] text-text-mute">{t('Tekshirdi')}: {q.nazorat.tekshirdi} · {q.nazorat.tekshiruvSana}{q.nazorat.labRaqam ? ` · ${t('lab. protokol')} № ${q.nazorat.labRaqam}` : q.nazorat.labNamuna ? ` · ${t('laboratoriyaga namuna olingan')}` : ''}</div>}
            {q.izoh && <div className="text-[12px]">{t('Izoh (omborda)')}: {q.izoh}</div>}
            {!faqatOqish && yoqilgan && q.hajm > 0 && !q.nazorat && ochiq !== q.id && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary mt-1 min-h-[40px]" onClick={() => setOchiq(q.id)} data-testid="kirish-tekshir">{t('Tekshirish')}</button>}
            {!faqatOqish && yoqilgan && q.nazorat && <NazoratYopish kompaniyaId={kompaniyaId} n={q.nazorat} yoqilgan={yoqilgan} aktBor={qaytarishlar.some((x) => x.nazoratId === q.nazorat?.id)} onYopildi={yangila} />}
            {ochiq === q.id && <NazoratForma kompaniyaId={kompaniyaId} obyektId={obyektId} q={q} yoqilgan={yoqilgan} onSaqlandi={yangila} onYop={() => setOchiq(null)} />}
          </Karta>
        ))}</ul>
      )}
    </Bolim>
  );
}

/* ───── 5. Ijro hujjatlari to'liqligi ───── */
const AOSR_NOMI: Record<AosrHolati, { nom: string; rang: 'ok' | 'warn' | 'danger' | 'dim' }> = {
  tasdiqlangan: { nom: 'АОСР: imzo belgisi bor', rang: 'ok' }, qogoz: { nom: 'АОСР: imzo belgisi (qog‘ozda)', rang: 'ok' }, yangi: { nom: 'АОСР imzolanmagan', rang: 'warn' },
  yoq: { nom: 'АОСР yo‘q', rang: 'danger' }, kerak_emas: { nom: 'АОСР talab qilinmaydi', rang: 'dim' }, bor_holat_nomalum: { nom: 'АОСР bor, holati noma’lum', rang: 'dim' },
};
const SXEMA_CHIP: Record<IjroQator['sxema'], { nom: string; rang: 'ok' | 'warn' | 'danger' | 'dim' }> = {
  bor: { nom: 'Ijro sxemasi bor', rang: 'ok' }, chetda: { nom: 'Ijro sxemasi: dopuskdan chetlanish', rang: 'danger' }, yoq: { nom: 'Ijro sxemasi yo‘q', rang: 'danger' },
  kerak_emas: { nom: 'Ijro sxemasi talab qilinmaydi', rang: 'dim' }, nomalum: { nom: 'Ijro sxemasi: noma’lum', rang: 'dim' },
};
const SERT_CHIP: Record<IjroQator['sertifikat'], { nom: string; rang: 'ok' | 'warn' | 'danger' | 'dim' }> = {
  bor: { nom: 'Material: sifat hujjati bor', rang: 'ok' }, izohli: { nom: 'Material izoh bilan qabul qilingan', rang: 'warn' }, rad: { nom: 'Material rad etilgan', rang: 'danger' },
  hujjatsiz: { nom: 'Material sifat hujjatisiz', rang: 'warn' }, bogsiz: { nom: 'Kirish nazorati bu ishga bog‘lanmagan', rang: 'warn' }, nomalum: { nom: 'Sertifikat: noma’lum', rang: 'dim' },
};
export function IjroKorinish({ kompaniyaId, obyektId, obyektNom, tayyor, tayyorSifat, tayyorReja }: {
  kompaniyaId: number; obyektId: number; obyektNom?: string; tayyor?: Awaited<ReturnType<typeof ijroManbaOl>>;
  tayyorSifat?: { ijro: SifatOqish<IjroRoyxat>; nazorat: SifatOqish<NazoratRoyxat> }; tayyorReja?: SifatOqish<RejaRoyxat>;
}) {
  const r = useYukla(() => ijroManbaOl({ kompaniyaId, obyektId }), [kompaniyaId, obyektId], tayyor);
  const s = useYukla(async () => { const [ijro, nazorat] = await Promise.all([ijroRoyxatOl(kompaniyaId, obyektId), nazoratRoyxatOl(kompaniyaId, obyektId)]); return { ijro, nazorat }; }, [kompaniyaId, obyektId], tayyorSifat);
  /* PPR holati alohida o'qiladi: o'qilmasa yoki bazada hali yo'q bo'lsa qolgan ekran avvalgidek ishlaydi. */
  const pr = useYukla(() => rejaRoyxatOl(kompaniyaId, obyektId), [kompaniyaId, obyektId], tayyorReja);
  const [faqatPprsiz, setFaqatPprsiz] = useState(false);
  const [faqatKam, setFaqatKam] = useState(true);
  const [sxemaOchiq, setSxemaOchiq] = useState<number | null>(null);
  const faqatOqish = useFaqatOqish();
  const xarita = useMemo(() => (r.data?.ok && s.data?.ijro.ok
    ? ijroXaritasi({ ijro: s.data.ijro.data, nazorat: s.data.nazorat.ok ? s.data.nazorat.data.yozuvlar : null, aosrBog: r.data.aosrBog, meta: r.data.meta }) : null), [r.data, s.data]);
  const m: IjroToliqlik | null = useMemo(() => (r.data && r.data.ok ? ijroToliqlik({ ...r.data, xarita }) : null), [r.data, xarita]);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !r.data || s.yuk) return <Yuklanmoqda />;
  if (!r.data.ok) return <Yoq sabab={r.data.sabab} />;
  if (!m) return null;
  const sifatYoq = !s.data ? (s.xato ?? SIFAT_YOQ_SABAB) : !s.data.ijro.ok ? (s.data.ijro.yoq ? SIFAT_YOQ_SABAB : s.data.ijro.sabab) : null;
  const yoqilgan = !sifatYoq;
  const bog = r.data.aosrBog;
  const ishNomi = ishNomlari(r.data);
  const qatorAosr = (qid: number): number | null => { for (const [aid, qs] of bog) if (qs.includes(qid)) return aid; return null; };
  const aktQisqa = new Map(r.data.aosrlar.map((a) => [a.id, { raqam: a.raqam, holat: a.holat }] as const));
  const aosrRaqam = new Map(r.data.aosrlar.map((a) => [a.id, a.raqam] as const));
  const yangila = () => { setSxemaOchiq(null); s.qayta(); };
  const ppr = pr.data?.ok ? pprIshHolatlari(pr.data.data.pprlar, bugunToshkent()) : null;
  const pprsiz = (id: number) => !!ppr && ppr.get(id) !== 'amalda';
  const pprsizSoni = ppr ? m.qatorlar.filter((q) => q.faktHajm !== 0 && pprsiz(q.qatorId)).length : null;
  const royxat = faqatPprsiz && ppr ? m.qatorlar.filter((q) => q.faktHajm !== 0 && pprsiz(q.qatorId)) : faqatKam ? m.qatorlar.filter((q) => q.kamchilik.length > 0) : m.qatorlar;
  return (
    <Bolim sarlavha="Ijro hujjatlari to‘liqligi (har ish bo‘yicha)" soni={m.son.jami} manba="Fakt hajmi bor ishlar, АОСР reestri va bog‘lari, laboratoriya protokollari" havola="/admin/aosr" testId="maydon-ijro">
      <div className="mb-2 grid grid-cols-2 gap-1 text-[13px] sm:grid-cols-3">
        <div>{t('Yashirin ishlar')}: <b>{m.son.yashirin}</b></div><div>{t('АОСР yo‘q')}: <b className={m.son.aosrYoq ? 'text-danger' : ''}>{m.son.aosrYoq}</b></div>
        <div>{t('АОСР imzolanmagan')}: <b>{m.son.aosrImzosiz}</b></div><div>{t('Laboratoriya: mos emas')}: <b className={m.son.labMosEmas ? 'text-danger' : ''}>{m.son.labMosEmas}</b></div>
        <div>{t('Ma’lum qismi to‘liq')}: <b>{m.son.malumToliq}</b></div>
        {m.hajmSon && <><div data-testid="hajm-kam">{t('Fakt akt hajmidan ko‘p')}: <b className={m.hajmSon.kam ? 'text-warn' : ''}>{m.hajmSon.kam}</b></div>
          <div data-testid="hajm-ortiq">{t('Fakt akt hajmidan kam')}: <b className={m.hajmSon.ortiq ? 'text-danger' : ''}>{m.hajmSon.ortiq}</b></div>
          <div data-testid="hajm-nomalum">{t('Akt hajmi noma’lum')}: <b>{m.hajmSon.nomalum}</b></div></>}
        {m.sertifikatBogsiz != null && m.sertifikatBogsiz > 0 && <div data-testid="sertifikat-bogsiz">{t('Material hujjati ishga bog‘lanmagan')}: <b className="text-warn">{m.sertifikatBogsiz}</b></div>}
      </div>
      {!m.hajmSon && <p className="mb-2 text-[12px] text-text-mute">{t('Akt hajmlari o‘qilmadi — faktga mosligi noma’lum.')}</p>}
      <p className="mb-2 text-[11px] text-text-mute" data-testid="ijro-sanoq-izoh">{t('Bu yerda faqat fakti bor ishlar sanaladi; chala qoralama АОСР hisobga olinmaydi.')}</p>
      {m.ijroSon && <div className="mb-2 grid grid-cols-2 gap-1 text-[13px] sm:grid-cols-3">
        <div>{t('Ijro sxemasi yo‘q')}: <b className={m.ijroSon.sxemaYoq ? 'text-danger' : ''}>{m.ijroSon.sxemaYoq}</b></div>
        <div>{t('Sxemada chetlanish')}: <b className={m.ijroSon.sxemaChetda ? 'text-danger' : ''}>{m.ijroSon.sxemaChetda}</b></div>
        <div>{t('Material rad etilgan')}: <b className={m.ijroSon.materialRad ? 'text-danger' : ''}>{m.ijroSon.materialRad}</b></div>
      </div>}
      {r.data.labYoq && <div className="mb-1"><Yoq sabab={r.data.labYoq} /></div>}
      {sifatYoq && <div className="mb-2"><SifatYoqOgoh sabab={sifatYoq} /></div>}
      {sifatYoq && <div className="mb-2 text-[12px] text-text-mute">{t('Ijro sxemasi va material sertifikati holati o‘qilmadi — «noma’lum».')}</div>}
      {pprsizSoni != null && <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px]" data-testid="ijro-pprsiz">
        <span>{t('Tasdiqlangan PPR yoki texnologik kartasi yo‘q')}: <b className={pprsizSoni ? 'text-warn' : ''}>{pprsizSoni}</b></span>
        {pprsizSoni > 0 && <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" aria-pressed={faqatPprsiz} onClick={() => setFaqatPprsiz((x) => !x)}>{faqatPprsiz ? t('Hammasini ko‘rsatish') : t('Faqat shularni ko‘rsatish')}</button>}
        <Link className="underline" to={`/admin/maydon?tab=reja&obyekt=${obyektId}`}>{t('Sifat rejasi')}</Link>
      </div>}
      {pr.data?.ok === false && !pr.data.yoq && <div className="mb-2 text-[12px] text-text-mute">{t('PPR holati o‘qilmadi — noma’lum.')}</div>}
      {xarita && xarita.aosrSxema.size > 0 && (
        <details className="mb-2 rounded border border-border px-2 py-1 text-[13px]" data-testid="aosr-sxema">
          <summary className="min-h-[36px] cursor-pointer py-1">{t('АОСР ga biriktirilgan ijro sxemalari')} ({[...xarita.aosrSxema.values()].reduce((a, l) => a + l.length, 0)})</summary>
          <ul className="mt-1 flex flex-col gap-1">{[...xarita.aosrSxema.entries()].map(([aid, l]) => l.map((sx) => (
            <SxemaKarta key={`${aid}-${sx.id}`} s={{ ...sx, aosrRaqam: sx.aosrRaqam ?? aosrRaqam.get(aid) ?? null }} ish={ishNomi(sx)} obyektNom={obyektNom ?? ''} kompaniyaId={kompaniyaId} yoqilgan={yoqilgan} onBekor={yangila} />
          )))}</ul>
        </details>
      )}
      <label className="mb-2 flex min-h-[40px] items-center gap-2 text-[13px]"><input type="checkbox" checked={faqatKam} onChange={(e) => setFaqatKam(e.target.checked)} />{t('Faqat kamchiligi borlar')}</label>
      {royxat.length === 0 ? <Bosh matn={faqatKam ? 'Ma’lum qismida kamchilik topilmadi' : 'Fakt hajmi bor ish yo‘q'} /> : (
        <ul className="flex flex-col gap-1">{royxat.slice(0, 300).map((q) => (
          <Karta key={q.qatorId} testId="ijro-qator">
            <div className="font-medium">{q.kod ? <span className="text-text-mute">{q.kod} </span> : null}{q.nom}</div>
            <div className="text-[12px] text-text-mute">{t('Fakt')}: {son(q.faktHajm)} {q.birlik ?? ''}{q.yashirin ? ` · ${t('yashirin ish')}` : ''}{q.aosrRaqamlar.length ? ` · № ${q.aosrRaqamlar.join(', ')}` : ''}</div>
            <div className="mt-0.5 flex flex-wrap gap-1">
              <Chip rang={AOSR_NOMI[q.aosr].rang}>{t(AOSR_NOMI[q.aosr].nom)}</Chip>
              <Chip rang={q.lab.mosEmas ? 'danger' : q.lab.kutilmoqda ? 'warn' : q.lab.soni ? 'ok' : 'dim'}>{q.lab.soni ? t('Laboratoriya: {n} ta protokol', { n: q.lab.soni }) : t('Laboratoriya protokoli bog‘lanmagan')}</Chip>
              <Chip rang={SXEMA_CHIP[q.sxema].rang}>{t(SXEMA_CHIP[q.sxema].nom)}</Chip>
              <Chip rang={SERT_CHIP[q.sertifikat].rang}>{q.sertifikat === 'nomalum' && q.materiallarYozilgan ? t('Materiallar АОСР da yozilgan; sertifikat: noma’lum') : t(SERT_CHIP[q.sertifikat].nom)}</Chip>
              {ppr && q.faktHajm !== 0 && <Chip rang={ppr.get(q.qatorId) === 'amalda' ? 'ok' : (ppr.get(q.qatorId) ?? 'yoq') === 'yoq' ? 'dim' : 'warn'}>{t(PPR_ISH_NOMI[ppr.get(q.qatorId) ?? 'yoq'])}</Chip>}
              {q.oraliq.soni > 0 && <Chip rang={q.oraliq.imzolangan ? 'ok' : 'warn'}>{t('Oraliq qabul akti: {n} ta, imzoli {i}', { n: q.oraliq.soni, i: q.oraliq.imzolangan })}</Chip>}
            </div>
            {q.hajm && q.hajm.holat !== 'yetarli' && <AktHajmQator kompaniyaId={kompaniyaId} obyektId={obyektId} qatorId={q.qatorId} birlik={q.birlik} hajm={q.hajm} aktlar={aktQisqa} yozish={!faqatOqish} onTayyor={r.qayta} />}
            {!faqatOqish && yoqilgan && q.sxema !== 'kerak_emas' && q.faktHajm !== 0 && sxemaOchiq !== q.qatorId && (
              <button type="button" className="fz-btn fz-btn--sm mt-1 min-h-[40px]" onClick={() => setSxemaOchiq(q.qatorId)} data-testid="ijro-sxema-qosh">
                {qatorAosr(q.qatorId) ? t('Ijro sxemasini АОСР ga biriktirish') : t('Ijro sxemasini qo‘shish')}
              </button>
            )}
            {sxemaOchiq === q.qatorId && <SxemaForma kompaniyaId={kompaniyaId} obyektId={obyektId} aosrId={qatorAosr(q.qatorId)} qatorId={q.qatorId} ishNom={q.nom} yoqilgan={yoqilgan} onSaqlandi={yangila} onYop={() => setSxemaOchiq(null)} />}
          </Karta>
        ))}</ul>
      )}
      {royxat.length > 300 && <div className="mt-1 text-[12px] text-text-mute">{t('Birinchi 300 tasi ko‘rsatildi')}</div>}
    </Bolim>
  );
}

/* ───── 6. Remark va predpisaniyalar ───── */
export function EslatmaKorinish({ kompaniyaId, obyektId, bugun, tayyor }: { kompaniyaId: number; obyektId: number; bugun: string; tayyor?: Awaited<ReturnType<typeof kuzatuvManbaOl>> }) {
  const r = useYukla(() => kuzatuvManbaOl({ kompaniyaId, obyektId }), [kompaniyaId, obyektId], tayyor);
  const davr = useMemo(() => davrOqiOmbor(globalThis.localStorage, kompaniyaId), [kompaniyaId]);
  const k: Kuzatuv | null = useMemo(() => {
    if (!r.data) return null;
    const hse = r.data.hse.ok ? hseGuruhlar(r.data.hse.odamlar, r.data.hse.yozuvlar, bugun, davr).qatorlar : null;
    return kuzatuv({ bugun, kamchiliklar: r.data.kamchilik.ok ? r.data.kamchilik.royxat : [], hse, hseDavrOy: davr });
  }, [r.data, bugun, davr]);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !r.data || !k) return <Yuklanmoqda />;
  const d = r.data;
  return (
    <Bolim sarlavha="Remark va predpisaniyalar kuzatuvi" soni={k.son.ochiq} manba="Texnik nazorat, buyurtmachi, laboratoriya eslatmalari, bitim nuqsonlari va mehnat muhofazasi (instruktaj muddati)" havola="/admin/murojaatlar" testId="maydon-eslatma">
      <div className="mb-2 flex flex-wrap gap-1 text-[12px]">
        <Chip rang={k.son.kechikkan ? 'danger' : 'dim'}>{t('Muddati o‘tgan')}: {k.son.kechikkan}</Chip>
        <Chip rang={k.son.yaqin7 ? 'warn' : 'dim'}>{t('7 kun ichida')}: {k.son.yaqin7}</Chip>
        <Chip rang="dim">{t('Muddatsiz')}: {k.son.muddatsiz}</Chip>
        <Chip rang="dim">{t('Tekshiruvda')}: {k.son.tekshiruvda}</Chip>
      </div>
      {!d.kamchilik.ok && <Yoq sabab={d.kamchilik.sabab} />}
      {d.kamchilik.ok && d.kamchilik.yetishmaydi.length > 0 && <div className="text-[12px] text-warn">{t('Ba’zi manbalar o‘qilmadi')}: {d.kamchilik.yetishmaydi.join('; ')}</div>}
      {!d.hse.ok && <div className="text-[12px] text-text-dim">{t('Mehnat muhofazasi')}: {t('ma’lumot yo‘q')} ({d.hse.sabab})</div>}
      {k.hseDavrYoq && <div className="text-[12px] text-text-dim">{t('Takroriy instruktaj davri kiritilmagan — muddat hisoblanmaydi.')} <Link className="underline" to="/admin/hr">{t('Kiritish')}</Link></div>}
      {k.qatorlar.length === 0 ? <Bosh matn="Ochiq remark yoki predpisaniya yo‘q" /> : (
        <ul className="mt-1 flex flex-col gap-1">{k.qatorlar.map((q) => (
          <Karta key={q.kalit} testId="eslatma-qator">
            <div className="flex flex-wrap items-center gap-1"><Chip rang="dim">{t(KUZATUV_MANBA_NOMI[q.manba])}</Chip>{q.manba === 'hse' && <span className="text-[12px]">{t('Takroriy instruktaj')}:</span>}<span className="font-medium">{q.sarlavha}</span></div>
            <div className="text-[12px] text-text-mute">
              {q.joy ? `${q.joy} · ` : ''}
              {q.muddat ? <>{t('muddat')}: {q.muddat} {q.kechikkan ? <Chip rang="danger">{t('{n} kun o‘tdi', { n: Math.abs(q.qolganKun ?? 0) })}</Chip> : q.qolganKun != null ? <span>({t('{n} kun qoldi', { n: q.qolganKun })})</span> : null}</> : t('muddatsiz')}
              {q.tekshiruvda && <> · <Chip rang="warn">{t('tekshiruvda')}</Chip></>}
              {q.menga === false && <> · {t('boshqa tomon tuzatadi')}</>}
              {' · '}<Link className="underline" to={q.havola}>{t('Ochish')}</Link>
            </div>
          </Karta>
        ))}</ul>
      )}
    </Bolim>
  );
}

/* ───── 7. Haftalik xulosa ───── */
const KESH_NOMI: Record<HaftalikManba, string> = {
  kesh_yopiq_hafta: 'Yopilgan hafta — saqlangan natija (manba qayta so‘ralmadi)',
  kesh_iz_mos: 'Manbalar o‘zgarmagan — saqlangan natija',
  hisoblandi: 'Yangi hisoblandi va saqlandi',
};
const Kart = ({ nom, qiymat, izoh }: { nom: string; qiymat: ReactNode; izoh?: ReactNode }) => (
  <div className="rounded border border-border p-2"><div className="text-[11px] text-text-mute">{t(nom)}</div><div className="text-[16px] font-semibold tabular-nums">{qiymat}</div>{izoh && <div className="text-[11px] text-text-mute">{izoh}</div>}</div>
);
/** Saqlangan vaqt (UTC ISO) — Toshkent vaqtida. */
const vaqtMatn = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const yoki = <T,>(x: T | null, f: (v: T) => ReactNode): ReactNode => (x == null ? <span className="text-[13px] font-normal text-text-dim">{t('ma’lumot yo‘q')}</span> : f(x));
export function HaftaKorinish({ kompaniyaId, obyektId, obyektNom, dan, gacha, bugun, tayyor }: { kompaniyaId: number; obyektId: number; obyektNom: string; dan: string; gacha: string; bugun: string; tayyor?: Awaited<ReturnType<typeof haftalikOl>> }) {
  const [majburiy, setMajburiy] = useState(0);
  const r = useYukla(() => haftalikOl({
    ombor: globalThis.localStorage, kalit: keshKaliti(kompaniyaId, obyektId, dan), dan, gacha, bugun, majburiy: majburiy > 0,
    oqi: () => haftalikManbaOl({ kompaniyaId, obyektId, obyektNom, dan, gacha }),
  }), [kompaniyaId, obyektId, obyektNom, dan, gacha, bugun, majburiy], tayyor);
  if (r.xato) return <Xato x={r.xato} qayta={r.qayta} />;
  if (r.yuk || !r.data) return <Yuklanmoqda />;
  const h: Haftalik = r.data.natija;
  return (
    <Bolim sarlavha="Haftalik xulosa (rahbar uchun)" manba="Fakt, tabel, naryad, reyslar, ombor kirimi, АОСР, laboratoriya, remarklar, ish grafigi" havola="/admin/dashboard" testId="maydon-hafta">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-text-mute" data-testid="hafta-kesh">
        <span>{t(KESH_NOMI[r.data.manba])} · {t('hisoblangan')}: {vaqtMatn(r.data.hisoblandi)}</span>
        <button type="button" className="fz-btn fz-btn--sm min-h-[36px]" onClick={() => setMajburiy((x) => x + 1)}>{t('Qayta tekshirish')}</button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Kart nom="Bajarilgan ishlar" qiymat={yoki(h.ish, (x) => x.qatorlar)} izoh={h.ish ? <>{t('{n} ish kuni', { n: h.ish.kunlar })} · {jamiMatn(h.ish.jami)}</> : null} />
        <Kart nom="Odam-kun" qiymat={yoki(h.odam, (x) => x.odamKun)} izoh={h.odam ? <>{t('o‘rtacha')} {son(h.odam.ortacha)} · {t('eng ko‘p')} {h.odam.eng}</> : null} />
        <Kart nom="Brigadalar" qiymat={yoki(h.brigada, (x) => x.soni)} />
        <Kart nom="Texnika reyslari" qiymat={yoki(h.texnika, (x) => x.reys)} izoh={h.texnika ? t('{n} ta mashina', { n: h.texnika.mashina }) : null} />
        <Kart nom="Material kirimlari" qiymat={yoki(h.material, (x) => x.kirim)} izoh={h.material ? t('{n} xil material', { n: h.material.turlar }) : null} />
        <Kart nom="АОСР" qiymat={yoki(h.aosr, (x) => x.tasdiqlangan)} izoh={h.aosr ? <>{t('imzo belgisi bor')} · {t('imzolanmagan')}: {h.aosr.yangi}</> : null} />
        <Kart nom="Laboratoriya" qiymat={yoki(h.lab, (x) => x.jami)} izoh={h.lab ? <span className={h.lab.mosEmas ? 'text-danger' : ''}>{t('mos emas')}: {h.lab.mosEmas}</span> : null} />
        <Kart nom="Remarklar" qiymat={yoki(h.remark, (x) => x.berildi)} izoh={h.remark ? <>{t('yopildi')}: {h.remark.yopildi} · <span className={h.remark.ochiqMuddatiOtgan ? 'text-danger' : ''}>{t('muddati o‘tgan')}: {h.remark.ochiqMuddatiOtgan}</span></> : null} />
        <Kart nom="Grafikdan kechikayotgan ishlar" qiymat={yoki(h.grafik, (x) => <span className={x.kechikmoqda ? 'text-danger' : ''}>{x.kechikmoqda}</span>)} />
      </div>
      {h.yoq.length > 0 && <div className="mt-2 text-[12px] text-text-dim">{t('O‘qilmagan manbalar')}: {h.yoq.map((y) => y.sabab).join('; ')}</div>}
    </Bolim>
  );
}
