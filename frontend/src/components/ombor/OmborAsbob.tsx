/** Asboblar va uskunalar: hozir kimda, ro'yxat, tarix. Hamma son serverdagi harakatlardan (t2_ombor_asbob_*), pul yo'q. Telefon birinchi (390 px, 44 px bosish). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, FileText, Pencil, Plus, Printer, Undo2, UserCheck, Wrench } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { toast } from '../../umumiy/ui/Toast';
import { useKoruvchi } from '../../umumiy/koruvchi/useKoruvchi';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { matnSora } from '../../umumiy/ui/tasdiq-yadro';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { asbobAkti, asbobKartochkasi, aktgaKiradi } from '../../lib/ombor-asbob/hujjat';
import { kimdaGuruhla, type Asbob, type AsbobHarakat, type AsbobQolda, type AsbobXodim, type AsbobXulosa, type Guruh } from '../../lib/ombor-asbob/model';
import { AsbobBerishForm, AsbobHarakatForm, AsbobKartaForm, AsbobQaytarishForm, type Nomli } from './OmborAsbobFormalar';
import { ASBOB_SERVIS, HARAKAT_NOMI, asbobNomi, asbobXatoMatni, kun, useYuborish, type AsbobServis } from './ombor-asbob-umumiy';

type Korinish = 'kimda' | 'royxat' | 'tarix';
type Oyna = { tur: 'berish'; asbob: Asbob | null } | { tur: 'karta'; asbob: Asbob | null } | { tur: 'harakat'; asbob: Asbob } | { tur: 'qaytarish' | 'topshirish'; lotlar: AsbobQolda[] };
type Kimda = { qatorlar: AsbobQolda[]; xodimlar: AsbobXodim[]; shaxs: boolean; yashirin: number };
const SAHIFA = 50;
const BOSH: readonly AsbobXodim[] = [];
const Belgi = ({ rang, children }: { rang: 'ok' | 'warn' | 'danger'; children: React.ReactNode }) => <span className={`fz-stamp fz-stamp--${rang}`}>{children}</span>;
/** O'qish xatosi: qayta urinish tugmasi bilan — aks holda bo'lim sahifa yangilanmaguncha xato holatida qolardi. */
const OqishXatosi = ({ matn, qayta }: { matn: string; qayta: () => void }) => <div className="flex flex-wrap items-center gap-2"><p role="alert" className="m-0 text-[13px] text-danger">{matn}</p><button type="button" className="fz-btn min-h-[44px]" onClick={qayta}>{t('Qayta urinish')}</button></div>;
const Yuklash = () => <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>;

export function OmborAsbob({ kompaniyaId, kompaniyaNomi, skladId, skladNomi, skladlar, obyektlar, yozishMumkin, servis = ASBOB_SERVIS }: {
  kompaniyaId: number; kompaniyaNomi?: string | null; skladId: number; skladNomi: string; skladlar: readonly Nomli[]; obyektlar: readonly Nomli[]; yozishMumkin: boolean; servis?: AsbobServis;
}) {
  const [korinish, setKorinish] = useState<Korinish>('kimda');
  const [oyna, setOyna] = useState<Oyna | null>(null);
  const [yangilash, setYangilash] = useState(0);
  const [kimda, setKimda] = useState<Kimda | null>(null);
  const [xato, setXato] = useState<{ code: string; matn: string } | null>(null);
  const [oxirgi, setOxirgi] = useState<number | null>(null);
  const [hujjat, setHujjat] = useState<{ bytes: Uint8Array; nom: string } | null>(null);
  const [tarixAsbob, setTarixAsbob] = useState<Asbob | null>(null);

  useEffect(() => {
    let faol = true;
    void servis.kimda(kompaniyaId, skladId).then((r) => {
      if (!faol) return;
      if (r.ok) { setKimda({ qatorlar: r.qatorlar, xodimlar: r.xodimlar, shaxs: r.shaxs !== false, yashirin: r.yashirin_soni ?? 0 }); setXato(null); } else setXato({ code: r.code, matn: asbobXatoMatni(r) });
    });
    return () => { faol = false; };
  }, [kompaniyaId, skladId, servis, yangilash]);

  const aktKorsat = useCallback(async (operatsiyaId: number) => {
    const r = await servis.tarix(kompaniyaId, skladId, { operatsiyaId, limit: 500 });
    if (!r.ok) { toast(asbobXatoMatni(r), 'danger'); return; }
    const bytes = asbobAkti({ tashkilot: kompaniyaNomi, sklad: skladNomi, harakatlar: r.qatorlar });
    if (bytes) setHujjat({ bytes, nom: t('Qabul-topshirish akti (namuna)') }); else toast(t('Bu yozuv bekor qilingan, akt yo‘q.'), 'danger');
  }, [kompaniyaId, kompaniyaNomi, skladId, skladNomi, servis]);
  const kartochka = async (kadrId: number) => {
    const r = await servis.kadr(kompaniyaId, kadrId);
    if (r.ok) setHujjat({ bytes: asbobKartochkasi({ tashkilot: kompaniyaNomi, d: r }), nom: t('Asbob hisobi kartochkasi (namuna)') }); else toast(asbobXatoMatni(r), 'danger');
  };

  if (xato?.code === 'MIGRATSIYA_YOQ') return <p role="status" className="fz-note fz-note--info m-0"><Wrench size={16} aria-hidden="true" />{xato.matn}</p>;
  const yop = () => setOyna(null);
  const yozildi = (operatsiyaId: number, akt: boolean) => { setOyna(null); setOxirgi(akt ? operatsiyaId : null); toast(t('Yozildi'), 'ok'); setYangilash((n) => n + 1); };
  const asos = { kompaniyaId, skladId, servis, onYop: yop, onYozildi: yozildi };
  const xodimlar = kimda?.xodimlar ?? BOSH;
  const tab = (k: Korinish, nom: string) => <button key={k} type="button" role="tab" aria-selected={korinish === k} onClick={() => { setKorinish(k); if (k === 'tarix') setTarixAsbob(null); }}
    className={`min-h-[44px] flex-1 rounded-md px-3 text-[14px] font-medium ${korinish === k ? 'bg-[var(--accent-soft)] text-text' : 'text-text-dim'}`}>{nom}</button>;

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={t('Asboblar')}>
      {yozishMumkin && <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-[48px] flex-1 justify-center sm:flex-none" disabled={!kimda} onClick={() => setOyna({ tur: 'berish', asbob: null })}><UserCheck size={16} aria-hidden="true" />{t('Asbob berish')}</button>
        <button type="button" className="fz-btn min-h-[48px] flex-1 justify-center sm:flex-none" disabled={!kimda} onClick={() => setOyna({ tur: 'karta', asbob: null })}><Plus size={16} aria-hidden="true" />{t('Yangi asbob')}</button>
      </div>}
      {oxirgi != null && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2 text-[13px]"><span>{t('Yozildi: akt № {n}', { n: oxirgi })}</span>
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => void aktKorsat(oxirgi)}><FileText size={16} aria-hidden="true" />{t('Aktni ko‘rish')}</button></div>}
      <div role="tablist" aria-label={t('Asboblar bo‘limi')} className="flex gap-1 rounded-lg border border-border p-1">{tab('kimda', t('Kimda'))}{tab('royxat', t('Ro‘yxat'))}{tab('tarix', t('Tarix'))}</div>
      {xato && <OqishXatosi matn={xato.matn} qayta={() => setYangilash((n) => n + 1)} />}

      {korinish === 'kimda' && !xato && (kimda ? <KimdaKorinish shaxs={kimda.shaxs} yashirinSoni={kimda.yashirin} qatorlar={kimda.qatorlar} yozishMumkin={yozishMumkin} onAmal={(tur, lotlar) => setOyna({ tur, lotlar })} onKartochka={kimda.shaxs ? (k) => void kartochka(k) : undefined} /> : <Yuklash />)}
      {korinish === 'royxat' && <RoyxatKorinish kompaniyaId={kompaniyaId} skladId={skladId} servis={servis} yangilash={yangilash} yozishMumkin={yozishMumkin && !!kimda} onOyna={setOyna} onTarix={(x) => { setTarixAsbob(x); setKorinish('tarix'); }} onOzgardi={() => setYangilash((n) => n + 1)} />}
      {korinish === 'tarix' && <TarixKorinish key={tarixAsbob?.id ?? 0} kompaniyaId={kompaniyaId} skladId={skladId} servis={servis} yangilash={yangilash} asbob={tarixAsbob} yozishMumkin={yozishMumkin} onHammasi={() => setTarixAsbob(null)} onAkt={(o) => void aktKorsat(o)} onOzgardi={() => setYangilash((n) => n + 1)} />}

      {oyna?.tur === 'berish' && <AsbobBerishForm {...asos} bosh={oyna.asbob} xodimlar={xodimlar} obyektlar={obyektlar} />}
      {(oyna?.tur === 'qaytarish' || oyna?.tur === 'topshirish') && <AsbobQaytarishForm {...asos} rejim={oyna.tur} lotlar={oyna.lotlar} xodimlar={xodimlar} obyektlar={obyektlar} />}
      {oyna?.tur === 'karta' && <AsbobKartaForm {...asos} asbob={oyna.asbob} skladlar={skladlar} />}
      {oyna?.tur === 'harakat' && <AsbobHarakatForm {...asos} asbob={oyna.asbob} />}
      {hujjat && <BepulKorish bytes={hujjat.bytes} sarlavha={hujjat.nom} onClose={() => setHujjat(null)} />}
    </section>
  );
}

function KimdaKorinish({ shaxs, yashirinSoni, qatorlar, yozishMumkin, onAmal, onKartochka }: { shaxs: boolean; yashirinSoni: number; qatorlar: AsbobQolda[]; yozishMumkin: boolean; onAmal: (tur: 'qaytarish' | 'topshirish', lotlar: AsbobQolda[]) => void; onKartochka?: (kadrId: number) => void }) {
  const [boyicha, setBoyicha] = useState<'odam' | 'obyekt'>('odam'); const [kech, setKech] = useState(false); const [qidir, setQidir] = useState('');
  const kechikkan = qatorlar.filter((q) => q.kechikkan > 0).length;
  const guruhlar = useMemo(() => kimdaGuruhla(qatorlar.filter((q) => (!kech || q.kechikkan > 0) && (!qidir.trim() || qidiruvdaBor(`${q.ism} ${q.nom} ${q.inv_raqam ?? ''} ${q.obyekt ?? ''}`, qidir))), boyicha), [qatorlar, kech, qidir, boyicha]);
  /** Qaytarish oynasi odamning HAMMA asbobini ko'rsatadi (filtr yashirgani ham). */
  const odamniki = (kadrId: number) => qatorlar.filter((q) => q.kadr_id === kadrId);
  const yashirinMatn = yashirinSoni > 0 ? t('Yana {n} ta yozuv sizga ochiq bo‘lmagan obyektlarda.', { n: yashirinSoni })
    : shaxs ? '' : t('Asbob kimda ekanini ombor yoki kadrlar ruxsati bor xodim ko‘radi. Bu yerda faqat o‘zingiz olgan asboblar.');
  const yashirin = yashirinMatn ? <p className="fz-note fz-note--info m-0">{yashirinMatn}</p> : null;
  if (!qatorlar.length && yashirin) return yashirin;
  if (!qatorlar.length) return <p className="m-0 rounded-md border border-dashed border-[var(--border-strong)] px-4 py-6 text-center text-[13px] text-text-mute">{t('Hozir hech kimda asbob yo‘q.')}</p>;
  return <>
    {yashirin}
    <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Odam, asbob yoki obyekt…')} aria-label={t('Odam, asbob yoki obyekt…')} className="min-h-[48px] w-full" />
    <div className="flex flex-wrap gap-2 text-[13px]">
      <select value={boyicha} onChange={(e) => setBoyicha(e.target.value === 'obyekt' ? 'obyekt' : 'odam')} aria-label={t('Guruhlash')} className="min-h-[44px]"><option value="odam">{t('Odam bo‘yicha')}</option><option value="obyekt">{t('Obyekt bo‘yicha')}</option></select>
      <button type="button" aria-pressed={kech} disabled={!kechikkan && !kech} onClick={() => setKech((v) => !v)} className={`fz-btn min-h-[44px] ${kech ? 'fz-btn--primary' : ''}`}>{t('Muddati o‘tgan: {n}', { n: kechikkan })}</button>
    </div>
    <ul className="m-0 flex list-none flex-col gap-2 p-0">{guruhlar.map((g) => <GuruhKarta key={g.kalit} g={g} boyicha={boyicha} yozishMumkin={yozishMumkin} onAmal={(tur, k) => onAmal(tur, odamniki(k))} onKartochka={onKartochka} />)}</ul>
    {!guruhlar.length && <p className="m-0 text-[13px] text-text-mute">{t('Mos yozuv topilmadi.')}</p>}
  </>;
}

function GuruhKarta({ g, boyicha, yozishMumkin, onAmal, onKartochka }: { g: Guruh; boyicha: 'odam' | 'obyekt'; yozishMumkin: boolean; onAmal: (tur: 'qaytarish' | 'topshirish', kadrId: number) => void; onKartochka?: (kadrId: number) => void }) {
  return <li className="rounded-lg border border-border bg-surface p-3" data-testid={`kimda-${g.kalit}`}>
    <div className="flex flex-wrap items-center gap-2"><b className="min-w-0 break-words text-[14px]">{g.nom || t('Obyekt ko‘rsatilmagan')}</b>{g.izoh && <span className="text-[12px] text-text-mute">{g.izoh}</span>}
      {!g.kadrFaol && <Belgi rang="danger">{t('ishdan bo‘shagan')}</Belgi>}{g.kechikkan > 0 && <Belgi rang="warn">{t('muddati o‘tgan')}</Belgi>}</div>
    <ul className="m-0 my-2 list-none divide-y divide-border p-0 text-[13px]">{g.qatorlar.map((q) => <li key={`${q.asbob_id}:${q.kadr_id}:${q.obyekt_id ?? ''}`} className="py-1.5">
      <span className="break-words">{asbobNomi(q)}{q.hisob_turi === 'soni' && <b className="tabular-nums"> · {q.soni} {q.birlik}</b>}{q.sklad_yopiq && <> <Belgi rang="warn">{t('ombori yopilgan: {o}', { o: q.sklad ?? '—' })}</Belgi></>}</span>
      <span className="block text-[12px] text-text-mute">{[boyicha === 'odam' ? q.obyekt : q.ism, t('{s} dan beri', { s: kun(q.sana) })].filter(Boolean).join(' · ')}
        {q.muddat && <> · <span className={q.kechikkan > 0 ? 'text-danger' : ''}>{q.kechikkan > 0 ? t('{s} da qaytishi kerak edi', { s: kun(q.muddat) }) : t('{s} gacha', { s: kun(q.muddat) })}{q.kechikkan > 0 && q.kechikkan < q.soni ? ` (${q.kechikkan} ${q.birlik})` : ''}</span></>}</span>
    </li>)}</ul>
    {g.kadrId != null && <div className="flex flex-wrap gap-2">
      {yozishMumkin && <><button type="button" className="fz-btn min-h-[44px]" onClick={() => onAmal('qaytarish', g.kadrId!)}>{t('Qaytarishni qabul qilish')}</button>
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => onAmal('topshirish', g.kadrId!)}>{t('Boshqaga topshirish')}</button></>}
      {onKartochka && <button type="button" className="fz-btn min-h-[44px]" onClick={() => onKartochka(g.kadrId!)}><Printer size={16} aria-hidden="true" />{t('Kartochka')}</button>}
    </div>}
  </li>;
}

function RoyxatKorinish({ kompaniyaId, skladId, servis, yangilash, yozishMumkin, onOyna, onTarix, onOzgardi }: { kompaniyaId: number; skladId: number; servis: AsbobServis; yangilash: number; yozishMumkin: boolean; onOyna: (o: Oyna) => void; onTarix: (a: Asbob) => void; onOzgardi: () => void }) {
  const [qidir, setQidir] = useState(''); const [filtr, setFiltr] = useState(''); const [chegara, setChegara] = useState(SAHIFA); const [qayta, setQayta] = useState(0);
  const [d, setD] = useState<{ jami: number; xulosa: AsbobXulosa; qatorlar: Asbob[] } | null>(null); const [xato, setXato] = useState<string | null>(null);
  useEffect(() => {
    let faol = true;
    const f = { ...(qidir.trim() ? { qidir: qidir.trim() } : {}), ...(filtr === 'kechikkan' || filtr === 'qiyoslash' || filtr === 'yopiq_ombor' ? { belgi: filtr } : filtr ? { joy: filtr } : {}) };
    const id = setTimeout(() => { void servis.royxat(kompaniyaId, skladId, f, chegara, 0).then((r) => { if (!faol) return; if (r.ok) { setD(r); setXato(null); } else setXato(asbobXatoMatni(r)); }); }, qidir ? 300 : 0);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, skladId, servis, yangilash, qidir, filtr, chegara, qayta]);
  const otkaz = useYuborish({ kompaniyaId, skladId, servis });
  /** Yopilgan ombordagi karta tanlangan (faol) omborga o'tadi — qo'ldagilari bilan. */
  const otkazish = async (a: Asbob) => { if (await otkaz.yubor('tahrir', { asbob_id: a.id, versiya: a.versiya, yangi_sklad_id: skladId }) != null) { toast(t('Asbob shu omborga o‘tkazildi'), 'ok'); onOzgardi(); } };
  const xatosi = xato ? <OqishXatosi matn={xato} qayta={() => { setXato(null); setQayta((n) => n + 1); }} /> : null;
  if (!d) return xatosi ?? <Yuklash />;
  const x = d.xulosa, yopiq = filtr === 'yopiq_ombor';
  return <>
    <p className="m-0 text-[13px] text-text-dim">{t('Hisobda: {a} nom, {m} ta; odamlarda: {q} ta; shikastlangan yoki ta’mirda: {y} ta', { a: x.asboblar, m: x.mavjud, q: x.qolda, y: x.yaroqsiz })}</p>
    {x.qiyoslash_otgan > 0 && <p className="fz-note fz-note--warn m-0">{t('Qiyoslash muddati o‘tgan asboblar: {n}. Ular berilmaydi.', { n: x.qiyoslash_otgan })}</p>}
    <input type="search" value={qidir} onChange={(e) => { setQidir(e.target.value); setChegara(SAHIFA); }} placeholder={t('Asbob nomi yoki raqami…')} aria-label={t('Asbob nomi yoki raqami…')} className="min-h-[48px] w-full" />
    <select value={filtr} onChange={(e) => { setFiltr(e.target.value); setChegara(SAHIFA); }} aria-label={t('Holat bo‘yicha')} className="min-h-[44px] w-full sm:w-auto">
      <option value="">{t('Hammasi')}</option><option value="ombor">{t('Omborda')}</option><option value="kadr">{t('Odamlarda')}</option><option value="kechikkan">{t('Qaytarish muddati o‘tgan')}</option><option value="qiyoslash">{t('Qiyoslash muddati bo‘yicha')}</option>
      <option value="yaroqsiz">{t('Shikastlangan')}</option><option value="tamir">{t('Ta’mirda')}</option><option value="yoqolgan">{t('Yo‘qolgan')}</option><option value="chiqarilgan">{t('Hisobdan chiqarilgan')}</option>
      <option value="yopiq_ombor">{t('Yopilgan ombordagilar')}</option>
    </select>
    {xatosi}
    {otkaz.xato && <p role="alert" className="fz-note fz-note--danger m-0">{otkaz.xato}</p>}
    <ul className="m-0 flex list-none flex-col gap-2 p-0">{d.qatorlar.map((a) => <AsbobKartasi key={a.id} a={a} yozishMumkin={yozishMumkin} onOyna={onOyna} onTarix={onTarix} otkazish={yopiq ? () => void otkazish(a) : undefined} band={otkaz.band} />)}</ul>
    {!d.qatorlar.length && <p className="m-0 text-[13px] text-text-mute">{qidir || filtr ? t('Mos asbob topilmadi.') : t('Hali asbob kiritilmagan. «Yangi asbob» tugmasi bilan boshlang.')}</p>}
    {d.jami > d.qatorlar.length && (chegara < 500 ? <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => setChegara((n) => Math.min(500, n + 100))}>{t('Yana ko‘rsatish ({s} / {j})', { s: d.qatorlar.length, j: d.jami })}</button>
      : <p className="m-0 text-[12px] text-warn">{t('{j} tadan {s} tasi ko‘rsatildi. Qolganini nomi yoki raqami bilan qidiring.', { j: d.jami, s: d.qatorlar.length })}</p>)}
  </>;
}

function AsbobKartasi({ a, yozishMumkin, onOyna, onTarix, otkazish, band }: { a: Asbob; yozishMumkin: boolean; onOyna: (o: Oyna) => void; onTarix: (a: Asbob) => void;
  /** Berilsa — karta yopilgan omborda: faqat shu omborga o'tkazish mumkin. */ otkazish?: () => void; band?: boolean }) {
  const joylar: [string, number][] = [[t('omborda'), a.soni.ombor], [t('odamlarda'), a.soni.kadr], [t('shikastlangan'), a.soni.yaroqsiz], [t('ta’mirda'), a.soni.tamir], [t('yo‘qolgan'), a.soni.yoqolgan], [t('hisobdan chiqarilgan'), a.soni.chiqarilgan]];
  const holat = joylar.filter(([, n]) => n > 0).map(([m, n]) => (a.hisob_turi === 'dona' ? m : `${m} ${n}`)).join(' · ');
  return <li className="rounded-lg border border-border bg-surface p-3 text-[13px]" data-testid={`asbob-${a.id}`}>
    <div className="flex flex-wrap items-center gap-2"><b className="min-w-0 break-words text-[14px]">{asbobNomi(a)}</b>
      {a.kechikkan > 0 && <Belgi rang="warn">{t('muddati o‘tgan')}</Belgi>}{a.qiyoslash_otgan && <Belgi rang="danger">{t('qiyoslash o‘tgan')}</Belgi>}</div>
    <p className="m-0 mt-1 text-text-dim">{a.hisob_turi === 'soni' && <>{t('jami')} {a.soni.jami} {a.birlik} · </>}{holat || t('hisobda yo‘q (kirimi bekor qilingan)')}</p>
    {otkazish && <p className="m-0 text-warn">{t('ombori yopilgan: {o}', { o: a.sklad ?? '—' })}</p>}
    {a.kimda.length > 0 && <p className="m-0 text-text-dim">{a.kimda.map((k) => `${k.ism}${a.hisob_turi === 'soni' ? ` — ${k.soni}` : ''}${k.obyekt ? ` (${k.obyekt})` : ''}`).join('; ')}</p>}
    {(a.qiyoslash_muddat || a.kategoriya.endsWith('.olchov_asbob')) && <p className={`m-0 text-[12px] ${a.qiyoslash_otgan ? 'text-danger' : 'text-text-mute'}`}>{a.qiyoslash_muddat ? t('Qiyoslash: {s} gacha', { s: kun(a.qiyoslash_muddat) }) : t('Qiyoslash muddati kiritilmagan')}</p>}
    <div className="mt-2 flex flex-wrap gap-2">
      {otkazish && yozishMumkin && <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band} onClick={otkazish}>{t('Shu omborga o‘tkazish')}</button>}
      {!otkazish && yozishMumkin && <>{a.soni.ombor > 0 && !a.qiyoslash_otgan && <button type="button" className="fz-btn min-h-[44px]" onClick={() => onOyna({ tur: 'berish', asbob: a })}>{t('Berish')}</button>}
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => onOyna({ tur: 'harakat', asbob: a })}><Wrench size={16} aria-hidden="true" />{t('Harakat')}</button>
        <button type="button" className="fz-btn fz-btn--icon min-h-[44px] min-w-[44px]" aria-label={t('{nom}: tahrirlash', { nom: a.nom })} onClick={() => onOyna({ tur: 'karta', asbob: a })}><Pencil size={16} /></button></>}
      <button type="button" className="fz-btn min-h-[44px]" onClick={() => onTarix(a)}>{t('Tarixi')}</button>
    </div>
  </li>;
}

function TarixKorinish({ kompaniyaId, skladId, servis, yangilash, asbob, yozishMumkin, onHammasi, onAkt, onOzgardi }: {
  kompaniyaId: number; skladId: number; servis: AsbobServis; yangilash: number; asbob: Asbob | null; yozishMumkin: boolean; onHammasi: () => void; onAkt: (operatsiyaId: number) => void; onOzgardi: () => void;
}) {
  const [d, setD] = useState<{ jami: number; qatorlar: AsbobHarakat[] } | null>(null); const [yuklash, setYuklash] = useState<string | null>(null); const [chegara, setChegara] = useState(SAHIFA); const [qayta, setQayta] = useState(0);
  const { band, xato, yubor } = useYuborish({ kompaniyaId, skladId, servis }); const asbobId = asbob?.id; const koruvchi = useKoruvchi();
  useEffect(() => {
    let faol = true;
    void servis.tarix(kompaniyaId, skladId, { asbobId, limit: chegara }).then((r) => { if (!faol) return; if (r.ok) { setD(r); setYuklash(null); } else setYuklash(asbobXatoMatni(r)); });
    return () => { faol = false; };
  }, [kompaniyaId, skladId, servis, yangilash, asbobId, chegara, qayta]);
  const bekor = async (h: AsbobHarakat) => {
    const sabab = await matnSora({ matn: t('«{nom}» yozuvi bekor qilinadi, asbob oldingi joyiga qaytadi. Nega?', { nom: h.nom }), yorliq: t('Sababi'), majburiy: true, minUzunlik: 3, tasdiqMatni: t('Yozuvni bekor qilish') });
    if (sabab == null || sabab.trim().length < 3) return;
    if (await yubor('storno', { harakat_id: h.id, sabab: sabab.trim() }) != null) { toast(t('Yozuv bekor qilindi'), 'ok'); onOzgardi(); }
  };
  if (yuklash) return <OqishXatosi matn={yuklash} qayta={() => { setYuklash(null); setQayta((n) => n + 1); }} />;
  if (!d) return <Yuklash />;
  return <>
    {koruvchi.oyna}
    {asbob && <div className="flex flex-wrap items-center justify-between gap-2"><b className="min-w-0 break-words text-[14px]">{asbobNomi(asbob)}</b><button type="button" className="fz-btn min-h-[44px]" onClick={onHammasi}>{t('Hamma asboblar tarixi')}</button></div>}
    {xato && <p role="alert" className="fz-note fz-note--danger m-0">{xato}</p>}
    <ul className="m-0 list-none divide-y divide-border border-y border-border p-0 text-[13px]">{d.qatorlar.map((h) => <li key={h.id} className={`flex flex-col gap-1 py-2 ${h.bekor ? 'text-text-mute' : ''}`} data-testid={`harakat-${h.id}`}>
      <span className="break-words"><b>{kun(h.sana)}</b> · {HARAKAT_NOMI(h.amal, h.dan)}{!asbob && <> · {asbobNomi(h)}</>}{h.soni > 1 && <> · {h.soni} {h.birlik}</>} {h.bekor && <Belgi rang="warn">{t('bekor qilingan')}</Belgi>}</span>
      <span className="break-words text-[12px] text-text-mute">{[h.dan_ism && h.ga_ism ? `${h.dan_ism} → ${h.ga_ism}` : h.ga_ism ?? h.dan_ism, h.ga_obyekt ?? h.dan_obyekt, h.qaytarish_muddati ? t('{s} gacha', { s: kun(h.qaytarish_muddati) }) : null, h.sabab, h.izoh].filter(Boolean).join(' · ')}</span>
      {(h.document_id != null || aktgaKiradi(h) || (yozishMumkin && !h.bekor && h.amal !== 'storno')) && <span className="flex flex-wrap gap-2">
        {h.document_id != null && <button type="button" className="fz-btn min-h-[44px]" onClick={() => koruvchi.och([{ url: hujjatYuklabOlishUrl(h.document_id!), nom: `${h.nom} ${kun(h.sana)}.jpg`, kalit: `doc:${h.document_id}` }])}><Camera size={16} aria-hidden="true" />{t('Foto')}</button>}
        {aktgaKiradi(h) && <button type="button" className="fz-btn min-h-[44px]" onClick={() => onAkt(h.operatsiya_id)}><FileText size={16} aria-hidden="true" />{t('Akt')}</button>}
        {yozishMumkin && !h.bekor && h.amal !== 'storno' && <button type="button" className="fz-btn min-h-[44px]" disabled={band} onClick={() => void bekor(h)}><Undo2 size={16} aria-hidden="true" />{t('Bekor qilish')}</button>}
      </span>}
    </li>)}</ul>
    {!d.qatorlar.length && <p className="m-0 text-[13px] text-text-mute">{t('Hali harakat yo‘q.')}</p>}
    {d.jami > d.qatorlar.length && chegara < 500 && <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => setChegara((n) => Math.min(500, n + 100))}>{t('Yana ko‘rsatish ({s} / {j})', { s: d.qatorlar.length, j: d.jami })}</button>}
  </>;
}
