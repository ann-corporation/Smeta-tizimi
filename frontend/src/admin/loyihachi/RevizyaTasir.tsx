/**
 * Revizya oqimining ko'rinishi: komplekt farqi (nima o'zgardi), ishga berish nakladnoyi (ekranda, bepul chop etiladi) va
 * «bu reviziya nimaga ta'sir qiladi» kartasi. Ta'sir faqat mavjud bog'lanishlar va loyihachi belgilagan bo'limlardan, varaq belgisining aniq mosligidan (TasirBelgi) — taxmin yo'q.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { bolimBelgila, bolimlarOl, tasirKartaOl, type BolimTanlovi, type RevizyaKorinishi, type TasirKarta, type ToplamKorinishi } from '../../api/t2-loyihachi';
import { FARQ_NOMI, komplektFarqi, type FarqTuri } from '../../lib/loyihachi/reviziya-farq';
import { nakladnoyQatorlari, nakladnoyRaqami } from '../../lib/loyihachi/nakladnoy';
import { inp, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { murojaatlarOl } from '../../api/t2-tomon';
import { REESTR_BOSHI, RFI_BOSHI, reestrQatorlari, rfiQatorlari } from '../../lib/loyihachi/hujjat-toplami';
import { ChopOyna } from './ChopOyna';
import { nomdaBelgiBormi, varaqAniqBelgi } from '../../lib/loyihachi/varaq-mos';
import { BelgiIshlari } from './TasirBelgi';
import { bajarilganSoni, belgiSoni, useBelgiIshlari } from './belgi-holati';

/* ───────────── Komplekt farqi ───────────── */
const RANG: Record<FarqTuri, string> = { yangi: 'border-ok bg-ok/10 text-ok', ozgargan: 'border-warn bg-warn/10 text-warn', bekor: 'border-border text-text-mute line-through', ozgarishsiz: 'border-border text-text-dim' };

function Fayl({ r, nom }: { r: RevizyaKorinishi; nom: string }) {
  if (r.document_id == null) return null;
  return <KorishHavola className="text-accent underline" url={hujjatYuklabOlishUrl(r.document_id)} nom={r.fayl} kalit={`doc:${r.document_id}`}>{nom} (rev. {r.revizya})</KorishHavola>;
}

export function KomplektFarqi({ toplamlar, onOch, onSolishtir }: { toplamlar: ToplamKorinishi[]; onOch: (toplamId: number) => void; onSolishtir?: (toplamId: number, yangiId: number) => void }) {
  const royxat = komplektFarqi(toplamlar.filter((x) => x.egasi));
  if (!royxat.length) return null;
  return (
    <div className="space-y-2" data-testid="komplekt-farqi">{royxat.map((k) => (
      <details key={k.kalit} className="rounded-lg border border-border p-2 text-xs" open={royxat.length === 1}>
        <summary className="cursor-pointer text-sm font-semibold">
          {t('{komplekt}: chiqarishga tayyor o‘zgarishlar — {yangi} yangi, {ozgargan} o‘zgargan, {qolgan} o‘zgarishsiz', { komplekt: `${k.obyektNom ?? ''} · ${k.marka}`, yangi: k.soni.yangi, ozgargan: k.soni.ozgargan, qolgan: k.soni.ozgarishsiz })}
        </summary>
        <ul className="mt-2 flex flex-wrap gap-1" aria-label={t('Varaqlar farqi')}>{k.qatorlar.map((q) => (
          <li key={q.toplamId}><button type="button" className={`min-h-9 rounded border px-2 py-1 ${RANG[q.tur]}`} title={t(FARQ_NOMI[q.tur])} onClick={() => onOch(q.toplamId)}>
            {k.marka}-{q.varaq}{q.yangi ? ` · rev. ${q.yangi.revizya}` : ''}</button></li>))}
        </ul>
        <ul className="mt-2 space-y-1">{k.qatorlar.filter((q) => q.tur !== 'ozgarishsiz').map((q) => (
          <li key={q.toplamId} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
            <b>{k.marka}-{q.varaq}</b><span>{t(FARQ_NOMI[q.tur])}</span>
            {q.yangi?.ozgarish_izohi && <span className="text-text-dim">{q.yangi.ozgarish_izohi}</span>}
            <span className="ml-auto flex flex-wrap gap-2">{q.eski && <Fayl r={q.eski} nom={t('Oldingi')} />}{q.yangi && <Fayl r={q.yangi} nom={t('Yangi')} />}
              {onSolishtir && q.eski && q.yangi && <button type="button" className="text-accent underline" onClick={() => onSolishtir(q.toplamId, q.yangi!.id)}>{t('Solishtirish')}</button>}</span>
          </li>))}
        </ul>
      </details>))}
    </div>
  );
}

/* ───────────── Nakladnoy ───────────── */
function NakladnoyOyna({ toplam, r, menNom, yop }: { toplam: ToplamKorinishi; r: RevizyaKorinishi; menNom: string | null; yop: () => void }) {
  return (
    <ChopOyna yorliq={t('Nakladnoy')} testId="chizma-nakladnoy" yop={yop}>
      <h2 style={{ textAlign: 'center', fontWeight: 700, margin: '0 0 12px' }}>{'НАКЛАДНАЯ № '}{nakladnoyRaqami(toplam, r)}<br />{'передачи рабочей документации в производство работ'}</h2>
      <table><tbody>{nakladnoyQatorlari(toplam, r, menNom).map(([a, b]) => <tr key={a}><td style={{ fontWeight: 600, width: '36%' }}>{a}</td><td>{b}</td></tr>)}</tbody></table>
      <p style={{ marginTop: 24 }}>{'Передал ______________ (подпись, Ф.И.О.)'}</p>
      <p>{'Получил ______________ (подпись, Ф.И.О.)'}</p>
    </ChopOyna>
  );
}

/* ───────────── Tayyor hujjatlar: reyestr va RFI jurnali ───────────── */
function Jadval({ sarlavha, boshi, qatorlar }: { sarlavha: string; boshi: string[]; qatorlar: string[][] }) {
  return (
    <>
      <p style={{ textAlign: 'right', fontSize: 11, margin: 0 }}>{'НАМУНА (образец): форма не утверждена'}</p>
      <h2 style={{ textAlign: 'center', fontWeight: 700, margin: '0 0 12px' }}>{sarlavha}</h2>
      <table><thead><tr>{boshi.map((b) => <th key={b}>{b}</th>)}</tr></thead>
        <tbody>{qatorlar.length === 0 ? <tr><td colSpan={boshi.length}>{'Записей нет'}</td></tr> : qatorlar.map((q, i) => <tr key={i}>{q.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table>
    </>
  );
}

export function HujjatToplami({ kompaniyaId, toplamlar }: { kompaniyaId: number; toplamlar: ToplamKorinishi[] }) {
  const [ochiq, setOchiq] = useState<{ tur: 'reestr' } | { tur: 'rfi'; qatorlar: string[][] } | null>(null);
  const [band, setBand] = useState(false);
  const yop = useCallback(() => setOchiq(null), []);
  const rfi = async () => {
    setBand(true);
    try {
      const j = await Promise.all([murojaatlarOl(kompaniyaId, { yonalish: 'menga' }), murojaatlarOl(kompaniyaId, { yonalish: 'mendan' })]);
      const xato = j.find((x) => !x.ok || !Array.isArray(x.natija));
      // Bitta yo'nalish o'qilmasa jurnal chala bo'ladi - umuman ochilmaydi.
      if (xato) toast(xato.ok ? t('Server javobi noto‘g‘ri') : xato.error, 'danger');
      else setOchiq({ tur: 'rfi', qatorlar: rfiQatorlari(j.flatMap((x) => (x.ok ? x.natija : []))) });
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'danger'); }
    setBand(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="hujjat-toplami">
      <span className="font-semibold">{t('Tayyor hujjatlar')}:</span>
      <button type="button" className={tugma} disabled={toplamlar.length === 0} onClick={() => setOchiq({ tur: 'reestr' })}>{t('Revizyalar reyestri')}</button>
      <button type="button" className={tugma} disabled={band} onClick={() => void rfi()}>{t('Savollar (RFI) jurnali')}</button>
      {ochiq?.tur === 'reestr' && <ChopOyna yorliq={t('Revizyalar reyestri')} testId="chizma-reestr-shakli" yotiq yop={yop}>
        <Jadval sarlavha="РЕЕСТР изменений рабочей документации" boshi={REESTR_BOSHI} qatorlar={reestrQatorlari(toplamlar)} /></ChopOyna>}
      {ochiq?.tur === 'rfi' && <ChopOyna yorliq={t('Savollar (RFI) jurnali')} testId="chizma-rfi-shakli" yotiq yop={yop}>
        <Jadval sarlavha="ЖУРНАЛ запросов на разъяснение проектной документации" boshi={RFI_BOSHI} qatorlar={ochiq.qatorlar} /></ChopOyna>}
    </div>
  );
}
export function NakladnoyTugma(p: { toplam: ToplamKorinishi; r: RevizyaKorinishi; menNom: string | null }) {
  const [ochiq, setOchiq] = useState(false);
  const yop = useCallback(() => setOchiq(false), []);
  return (
    <>
      <button type="button" className={tugma} onClick={() => setOchiq(true)}><FileText size={12} aria-hidden="true" className="mr-1 inline" />{t('Nakladnoy')}</button>
      {ochiq && <NakladnoyOyna {...p} yop={yop} />}
    </>
  );
}

/* ───────────── Ta'sir kartasi ───────────── */
type Holat<T> = { tur: 'yuklanmoqda' } | { tur: 'yoq' } | { tur: 'xato'; matn: string } | { tur: 'bor'; d: T };

function BolimBelgilash({ kompaniyaId, revizyaId, belgi, onSaqlandi }: { kompaniyaId: number; revizyaId: number; belgi: string | null; onSaqlandi: () => void }) {
  const [h, setH] = useState<Holat<BolimTanlovi>>({ tur: 'yuklanmoqda' });
  const [tanlangan, setTanlangan] = useState<string[]>([]);
  const [qolda, setQolda] = useState('');
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => {
    setH({ tur: 'yuklanmoqda' });
    const x = await bolimlarOl(kompaniyaId, revizyaId);
    if (!x.ok) { setH(x.code === 'FUNKSIYA_YOQ' ? { tur: 'yoq' } : { tur: 'xato', matn: x.error }); return; }
    setTanlangan(x.natija.tanlangan); setH({ tur: 'bor', d: x.natija });
  }, [kompaniyaId, revizyaId]);
  useEffect(() => { void ol(); }, [ol]);
  if (h.tur === 'yuklanmoqda') return <p className="text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (h.tur === 'yoq') return null;
  if (h.tur === 'xato') return <p role="alert" className="text-danger">{h.matn} <button type="button" className="underline" onClick={() => void ol()}>{t('Qayta urinish')}</button></p>;
  const nomlar = [...new Set([...h.d.bolimlar, ...tanlangan])];
  const saqla = async () => {
    const royxat = qolda.trim() ? [...tanlangan, qolda.trim()] : tanlangan;
    setBand(true); const x = await bolimBelgila(kompaniyaId, revizyaId, royxat); setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    setQolda(''); toast(t('Ta’sirlangan bo‘limlar saqlandi'), 'ok'); void ol(); onSaqlandi();
  };
  return (
    <fieldset className="space-y-1 rounded border border-dashed border-border p-2" data-testid="bolim-belgilash">
      <legend className="font-semibold">{t('Bu o‘zgarish qaysi smeta bo‘limlariga tegadi?')}</legend>
      {h.d.yopiq && <p className="text-text-dim">{t('Obyekt smetasi sizga ochilmagan — bo‘lim nomini qo‘lda yozing.')}</p>}
      <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">{nomlar.map((n) => (
        <label key={n} className="inline-flex items-center gap-2 py-1"><input type="checkbox" checked={tanlangan.includes(n)}
          onChange={(e) => setTanlangan((s) => (e.target.checked ? [...s, n] : s.filter((x) => x !== n)))} />{n}
          {belgi && nomdaBelgiBormi(n, belgi) && <span className="fz-stamp fz-stamp--ok">{t('varaq belgisi mos: {belgi}', { belgi })}</span>}</label>))}</div>
      <input className={`${inp} block w-full`} value={qolda} onChange={(e) => setQolda(e.target.value)} placeholder={t('Boshqa bo‘lim nomi (ixtiyoriy)')} />
      <button type="button" className={tugma} disabled={band} onClick={() => void saqla()}>{t('Bo‘limlarni saqlash')}</button>
    </fieldset>
  );
}

/** `soni` null — noma'lum: «—» (0 emas). */
function Qadam({ soni, nom }: { soni: number | null; nom: string }) {
  return (
    <div className={`min-w-0 flex-1 basis-16 rounded border px-2 py-1.5 text-center ${soni != null && soni > 0 ? 'border-warn bg-warn/10' : 'border-border text-text-mute'}`}>
      <div className="text-lg font-semibold tabular-nums">{soni ?? '—'}</div><div className="text-[11px] leading-tight">{nom}</div>
    </div>
  );
}

export function TasirKartasi({ kompaniyaId, toplam, r, koruvchi = false }: { kompaniyaId: number; toplam: ToplamKorinishi; r: RevizyaKorinishi; koruvchi?: boolean }) {
  const [ochiq, setOchiq] = useState(false);
  const [h, setH] = useState<Holat<TasirKarta>>({ tur: 'yuklanmoqda' });
  const ol = useCallback(async () => {
    const x = await tasirKartaOl(kompaniyaId, r.id);
    setH(x.ok ? { tur: 'bor', d: x.natija } : x.code === 'FUNKSIYA_YOQ' ? { tur: 'yoq' } : { tur: 'xato', matn: x.error });
  }, [kompaniyaId, r.id]);
  useEffect(() => { if (ochiq) void ol(); }, [ochiq, ol]);
  const belgi = useMemo(() => varaqAniqBelgi(toplam.marka, toplam.varaq), [toplam.marka, toplam.varaq]);
  const B = useBelgiIshlari(kompaniyaId, toplam, r.id, ochiq);
  const topildi = belgiSoni(B.h);
  const d = h.tur === 'bor' ? h.d : null;
  const qolda = useMemo(() => new Set((d?.qatorlar ?? []).map((q) => q.qator_id)), [d]);
  const bajarilgan = d ? bajarilganSoni(d.qatorlar) : 0;
  return (
    <div className="basis-full space-y-2">
      <button type="button" className={ochiq ? tugmaAsosiy : tugma} aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{t('Bu reviziya nimaga ta’sir qiladi')}</button>
      {ochiq && (
        <div className="space-y-2 rounded border border-border p-2" data-testid="tasir-kartasi">
          {toplam.egasi && r.holat !== 'bekor' && <BolimBelgilash kompaniyaId={kompaniyaId} revizyaId={r.id} belgi={belgi} onSaqlandi={() => void ol()} />}
          <BelgiIshlari kompaniyaId={kompaniyaId} toplam={toplam} r={r} koruvchi={koruvchi} h={B.h} ol={B.ol} qolda={qolda} />
          {h.tur === 'yuklanmoqda' && <p className="text-text-dim">{t('Yuklanmoqda…')}</p>}
          {h.tur === 'yoq' && <p className="text-text-dim">{t('Ta’sir kartasi server yangilangach ochiladi.')}</p>}
          {h.tur === 'xato' && <p role="alert" className="text-danger">{h.matn} <button type="button" className="underline" onClick={() => void ol()}>{t('Qayta urinish')}</button></p>}
          {d && (
            <>
              <div className="flex flex-wrap gap-1">
                <Qadam soni={topildi} nom={t('Varaq belgisi bo‘yicha ish')} />
                <Qadam soni={d.bolimlar.length} nom={t('Belgilangan bo‘lim')} />
                <Qadam soni={d.qatorlar.length} nom={t('Qo‘lda bog‘langan smeta ishi')} />
                <Qadam soni={bajarilgan} nom={t('Shundan bajarilgan')} />
                <Qadam soni={d.aosr.length} nom="АОСР" />
              </div>
              <p>{d.bolimlar.length + d.qatorlar.length + d.aosr.length === 0
                ? (topildi ? t('Qo‘lda bog‘langan ish yo‘q — yuqoridagi ishlar varaq belgisi bo‘yicha topildi.') : t('Qo‘lda bog‘langan ish yo‘q: bo‘lim belgilanmagan va smeta qatori yoki АОСР bu varaqqa bog‘lanmagan.'))
                : t('Eski varaq bo‘yicha qilingan {ish} ta ish va {aosr} ta АОСР qayta ko‘rilishi kerak.', { ish: bajarilgan, aosr: d.aosr.length })}</p>
              {d.qatorlar.length + d.aosr.length > 0 && <div className="font-semibold">{t('Qo‘lda bog‘langan (eski revizyaga)')}</div>}
              {d.bolimlar.length > 0 && <p><b>{t('Bo‘limlar')}:</b> {d.bolimlar.join('; ')}</p>}
              <ul className="space-y-1">
                {d.qatorlar.map((q, i) => (
                  <li key={`q${q.qator_id}-${i}`} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
                    {/* Smetani faqat o'z obyekti egasi ochadi: loyihachi va buyurtmachida nom matn bo'lib qoladi. */}
                    {koruvchi || toplam.egasi ? <b>{[q.kod, q.nom].filter(Boolean).join(' ') || `#${q.qator_id}`}</b>
                      : <Link className="text-accent underline" to={`/admin/holat/${q.obyekt_id}?panel=smeta`}>{[q.kod, q.nom].filter(Boolean).join(' ') || `#${q.qator_id}`}</Link>}
                    {q.bolim && <span className="text-text-dim">{q.bolim}</span>}
                    <span>{q.fakt_hajm == null ? t('Fakt yo‘q') : t('Bajarilgan: {hajm}', { hajm: `${Number(q.fakt_hajm).toLocaleString('ru-RU')} ${q.birlik ?? ''}` })}</span>
                    <span className="text-text-dim">rev. {q.ishlatilgan}{q.kompaniya_nom ? ` · ${q.kompaniya_nom}` : ''}</span>
                  </li>))}
                {d.aosr.map((a, i) => (
                  <li key={`a${a.aosr_id}-${i}`} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
                    <Link className="text-accent underline" to="/admin/aosr">{`АОСР № ${a.raqam ?? a.aosr_id}`}</Link>
                    {a.ish_nomi && <span>{a.ish_nomi}</span>}
                    <span className="text-text-dim">rev. {a.ishlatilgan}{a.kompaniya_nom ? ` · ${a.kompaniya_nom}` : ''}</span>
                  </li>))}
              </ul>
            </>)}
        </div>)}
    </div>
  );
}
