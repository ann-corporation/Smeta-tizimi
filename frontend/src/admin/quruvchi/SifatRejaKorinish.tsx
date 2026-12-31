/**
 * SifatRejaKorinish.tsx — «Sifat rejasi» (/admin/maydon?tab=reja): 1) PPR va texnologik kartalar reestri (reviziya, kim tasdiqlagan, qaysi ishlarga);
 * 2) ish bo'yicha nazorat nuqtalari. Nuqta bajarilgani serverda АОСР, protokol, sxema, sertifikat va fotolardan hisoblanadi; qo'lda faqat tizimda dalili
 * bo'lmaydigan nuqta belgilanadi. PPR yo'qligi fakt kiritishni to'smaydi. Pul yo'q. Bazada hali yoqilmagan bo'lsa — sababi ko'rinadi, yozish yopiq.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { useFaqatOqish } from '../../umumiy/kontekst/FaqatOqish';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { toast } from '../../umumiy/ui/Toast';
import { sbAosrCoverageOl, sbQatorMetaOl } from '../../api/t2-aosr';
import { yangiOperationId } from '../../api/supabase';
import type { SifatOqish, SifatYozNatija } from '../../api/t2-sifat';
import { nuqtaYoz, pprYoz, rejaRoyxatOl, type NuqtaMalumot, type NuqtaYuk, type PprYuk } from '../../api/t2-sifat-reja';
import type { QatorMeta } from '../../lib/razdel-xaritasi';
import { qidiruvTayyorla } from '../../lib/qidiruv-normalizatsiya';
import {
  BAJARILISH_NOMI, DALIL_HAVOLA, DALIL_NOMI, DALIL_TURLARI, ertaBoshlanadi, ishBoyicha, NUQTA_TUR_NOMI, NUQTA_TURLARI, PPR_HOLAT_NOMI, PPR_ISH_NOMI, PPR_TUR_NOMI, pprIshHolatlari, rejaIshlari, rejaXulosa, shablonNuqtalar,
  type Bajarilish, type DalilTur, type NuqtaTur, type NuqtaYozuv, type PprTur, type PprYozuv, type RejaIsh, type RejaRoyxat,
} from '../../lib/quruvchi/sifat-reja';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { sifatRejaVaragi } from '../../lib/quruvchi/sifat-reja-hujjat';
import { SChip, SifatFaylMaydoni, sifatFaylYukla, SifatYoqOgoh } from './sifat-korinish';

const inp = 'mt-1 block min-h-[44px] w-full rounded border border-border bg-transparent px-2 text-[14px]';
const lbl = 'block text-[12px] text-text-dim';
const tugma = 'fz-btn fz-btn--sm min-h-[44px]';
const BIR_YOLA = 1000;
const RANG: Record<Bajarilish, 'ok' | 'warn' | 'danger' | 'dim'> = { bajarildi: 'ok', kutilmoqda: 'warn', muammo: 'danger', ochiq: 'dim' };

/** Bir xil yuk qayta yuborilsa (aloqa uzilgan bo'lsa) — o'sha operation_id: server ikkinchi marta yozmaydi. */
function useOperatsiya() {
  const oxirgi = useRef<{ iz: string; id: string } | null>(null);
  return useCallback((yuk: unknown) => {
    const iz = JSON.stringify(yuk);
    if (oxirgi.current?.iz !== iz) oxirgi.current = { iz, id: yangiOperationId() };
    return oxirgi.current.id;
  }, []);
}

/* ───── Ish tanlash ───── */
export function IshTanla({ ishlar, tanlov, onTanlov }: { ishlar: readonly RejaIsh[]; tanlov: ReadonlySet<number>; onTanlov: (s: ReadonlySet<number>) => void }) {
  const [qidir, setQidir] = useState('');
  const [razdel, setRazdel] = useState('');
  const razdellar = useMemo(() => [...new Map(ishlar.filter((i) => i.razdelId != null).map((i) => [i.razdelId as number, i.razdel])).entries()], [ishlar]);
  const topilgan = useMemo(() => { const mos = qidiruvTayyorla(qidir); return ishlar.filter((i) => (!razdel || i.razdelId === Number(razdel)) && mos(i.nom)); }, [ishlar, qidir, razdel]);
  const ozgar = (idlar: readonly number[], qoshish: boolean) => { const n = new Set(tanlov); for (const id of idlar) if (qoshish) n.add(id); else n.delete(id); onTanlov(n); };
  const hammasi = topilgan.length > 0 && topilgan.every((i) => tanlov.has(i.id));
  return (
    <fieldset className="flex flex-col gap-2 rounded border border-border p-2" data-testid="ish-tanla">
      <legend className="px-1 text-[12px] text-text-dim">{t('Qaysi ishlarga')}: <b>{tanlov.size}</b></legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <input type="search" className={inp} value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Ish nomi')} aria-label={t('Ish nomi')} />
        {razdellar.length > 1 && <select className={inp} value={razdel} onChange={(e) => setRazdel(e.target.value)} aria-label={t('Razdel')}>
          <option value="">{t('Hamma razdellar')}</option>{razdellar.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
        </select>}
      </div>
      <button type="button" className={tugma} disabled={!topilgan.length} onClick={() => ozgar(topilgan.map((i) => i.id), !hammasi)}>{hammasi ? t('Topilganlarni olib tashlash ({n})', { n: topilgan.length }) : t('Topilganlarning hammasini tanlash ({n})', { n: topilgan.length })}</button>
      <ul className="max-h-60 overflow-auto rounded border border-border">
        {topilgan.slice(0, 100).map((i) => (
          <li key={i.id}><label className="flex min-h-[44px] items-center gap-2 px-2 text-[13px]">
            <input type="checkbox" checked={tanlov.has(i.id)} onChange={(e) => ozgar([i.id], e.target.checked)} /><span className="min-w-0">{i.nom}{i.razdel && <span className="block text-[11px] text-text-mute">{i.razdel}</span>}</span>
          </label></li>
        ))}
        {!topilgan.length && <li className="px-2 py-2 text-[13px] text-text-mute">{t('Ish topilmadi')}</li>}
      </ul>
      {topilgan.length > 100 && <div className="text-[11px] text-text-mute">{t('Birinchi 100 tasi ko‘rsatildi — qidiruv bilan toraytiring.')}</div>}
    </fieldset>
  );
}

const Forma = ({ sarlavha, xato, band, matn, onSaqla, onYop, children, testId }: { sarlavha: string; xato: string | null; band: boolean; matn?: string; onSaqla: () => void; onYop: () => void; children: ReactNode; testId: string }) => (
  <div className="mt-2 flex flex-col gap-2 rounded border border-border p-2" data-testid={testId}>
    <div className="text-[13px] font-semibold">{sarlavha}</div>
    {children}
    {xato && <div className="text-[12px] text-warn" role="status">{xato}</div>}
    <div className="flex gap-2">
      <button type="button" className="fz-btn fz-btn--primary min-h-[44px] flex-1" disabled={band || !!xato} onClick={onSaqla} data-testid={`${testId}-saqla`}>{band ? t('Saqlanmoqda…') : matn ?? t('Saqlash')}</button>
      <button type="button" className="fz-btn min-h-[44px]" onClick={onYop}>{t('Yopish')}</button>
    </div>
  </div>
);

type YozVada = Promise<SifatYozNatija>;
type YozOk = Extract<SifatYozNatija, { ok: true }>;
type Umumiy = { kompaniyaId: number; obyektId: number; onTayyor: () => void; onYop: () => void };
/** Yozish + natija xabari. Muvaffaqiyatda yopiladi va ro'yxat yangilanadi; versiya eskirgan bo'lsa ham ro'yxat yangilanadi. */
function useYozish(onTayyor: () => void, onYop: () => void) {
  const [band, setBand] = useState(false);
  const op = useOperatsiya();
  const yubor = async (yuk: unknown, f: (opId: string) => YozVada, xabar: (r: YozOk) => string = () => t('Saqlandi')) => {
    setBand(true);
    try {
      const r = await f(op(yuk));
      if (r.ok === false) { toast(t(r.xato), 'danger'); if (r.code === 'VERSIYA_ESKI') onTayyor(); return; }
      toast(xabar(r), 'ok'); onYop(); onTayyor();
    } finally { setBand(false); }
  };
  return { band, setBand, yubor };
}

/* ───── PPR formalari ───── */
export function PprForma({ kompaniyaId, obyektId, onTayyor, onYop, ishlar, manba, rejim }: Umumiy & { ishlar: readonly RejaIsh[]; manba: PprYozuv | null; rejim: 'yangi' | 'tahrir' | 'reviziya' }) {
  const [f, setF] = useState({ tur: (manba?.tur ?? 'ppr') as PprTur, nom: manba?.nom ?? '', raqam: manba?.raqam ?? '', reviziya: rejim === 'tahrir' ? manba?.reviziya ?? '' : '', izoh: rejim === 'tahrir' ? manba?.izoh ?? '' : '' });
  const [tanlov, setTanlov] = useState<ReadonlySet<number>>(new Set(manba?.ishlar ?? []));
  const [fayl, setFayl] = useState<File | null>(null);
  /* Yuklangan fayl eslab qolinadi: saqlash qaytarilsa ikkinchi nusxa yuklanmaydi. */
  const yuklangan = useRef<{ fayl: File; id: number | null } | null>(null);
  const { band, setBand, yubor } = useYozish(onTayyor, onYop);
  const o = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const xato = f.nom.trim().length < 2 ? t('Hujjat nomini yozing.') : !f.raqam.trim() ? t('Hujjat raqamini yozing') : rejim === 'reviziya' && !f.reviziya.trim() ? t('Yangi reviziya belgisini yozing.') : null;
  const saqla = async () => {
    let documentId = rejim === 'tahrir' ? manba?.documentId ?? null : null;
    if (fayl) {
      if (yuklangan.current?.fayl !== fayl) {
        setBand(true);
        const y = await sifatFaylYukla(kompaniyaId, fayl, f.tur === 'ppr' ? 'loyiha_ish_ishlab_chiqarish' : 'texnologik_karta');
        setBand(false);
        if (y.ok === false) { toast(t(y.xato), 'danger'); return; }
        yuklangan.current = { fayl, id: y.id };
      }
      documentId = yuklangan.current.id;
    }
    const yuk: PprYuk = { kompaniyaId, obyektId, amal: rejim === 'reviziya' ? 'reviziya' : 'saqla', id: manba?.id ?? null, documentId, ishlar: [...tanlov].sort((a, b) => a - b),
      malumot: { ...(manba ? { versiya: manba.versiya } : {}), tur: f.tur, nom: f.nom.trim(), raqam: f.raqam.trim(), reviziya: f.reviziya.trim(), izoh: f.izoh.trim() } };
    await yubor(yuk, (id) => pprYoz(yuk, id));
  };
  return (
    <Forma testId="ppr-forma" sarlavha={rejim === 'reviziya' ? t('Yangi reviziya: {x}', { x: manba?.raqam ?? '' }) : rejim === 'tahrir' ? t('Qoralamani tahrirlash') : t('Yangi PPR yoki texnologik karta')} xato={xato} band={band} onSaqla={() => void saqla()} onYop={onYop}>
      <div className="grid gap-2 sm:grid-cols-3">
        {rejim === 'yangi' && <label className={lbl}>{t('Turi')}<select className={inp} value={f.tur} onChange={(e) => o('tur', e.target.value)}>{(['ppr', 'texkarta'] as const).map((x) => <option key={x} value={x}>{t(PPR_TUR_NOMI[x])}</option>)}</select></label>}
        <label className={lbl}>{t('Raqami')}<input className={inp} value={f.raqam} maxLength={100} disabled={manba?.oldingiId != null || rejim === 'reviziya'} onChange={(e) => o('raqam', e.target.value)} /></label>
        <label className={lbl}>{t('Reviziya')}<input className={inp} value={f.reviziya} maxLength={20} onChange={(e) => o('reviziya', e.target.value)} /></label>
      </div>
      <label className={lbl}>{t('Nomi')}<input className={inp} value={f.nom} maxLength={300} onChange={(e) => o('nom', e.target.value)} /></label>
      <label className={lbl}>{t('Fayl (skan, PDF, DWG)')}<SifatFaylMaydoni onFayl={setFayl} />{rejim === 'tahrir' && manba?.fayl && !fayl && <span>{t('Hozirgi fayl')}: {manba.fayl}</span>}</label>
      <label className={lbl}>{t('Izoh')}<input className={inp} value={f.izoh} maxLength={1000} onChange={(e) => o('izoh', e.target.value)} /></label>
      <IshTanla ishlar={ishlar} tanlov={tanlov} onTanlov={setTanlov} />
      <p className="m-0 text-[12px] text-text-mute">{t('Hujjat qoralama bo‘lib saqlanadi. Tasdiqni keyin alohida belgilaysiz.')}</p>
    </Forma>
  );
}

function TasdiqForma({ kompaniyaId, obyektId, onTayyor, onYop, p, bugun, almashtiradi }: Umumiy & { p: PprYozuv; bugun: string; almashtiradi: PprYozuv | null }) {
  const [fio, setFio] = useState(''); const [sana, setSana] = useState(''); const [boshi, setBoshi] = useState('');
  const { band, yubor } = useYozish(onTayyor, onYop);
  const erta = ertaBoshlanadi(almashtiradi, boshi || sana);
  const xato = fio.trim().length < 2 ? t('Kim tasdiqlaganini yozing.') : !sana ? t('Tasdiqlangan sanani yozing.') : boshi && boshi < sana ? t('Amal qilish sanasi tasdiqdan oldin bo‘lmaydi.')
    : erta ? t('Oldingi reviziya {d} dan amal qiladi: yangisi undan oldin boshlanmaydi.', { d: erta }) : null;
  const yuk: PprYuk = { kompaniyaId, obyektId, amal: 'tasdiqla', id: p.id, malumot: { versiya: p.versiya, tasdiqladi_fio: fio.trim(), tasdiq_sana: sana, amal_boshi: boshi || undefined } };
  return (
    <Forma testId="ppr-tasdiq" sarlavha={t('Tasdiqni belgilash')} xato={xato} band={band} matn={t('Tasdiqlangan deb belgilash')} onSaqla={() => void yubor(yuk, (id) => pprYoz(yuk, id))} onYop={onYop}>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className={lbl}>{t('Kim tasdiqlagan (F.I.Sh., lavozim)')}<input className={inp} value={fio} maxLength={200} onChange={(e) => setFio(e.target.value)} /></label>
        <label className={lbl}>{t('Tasdiqlangan sana')}<input type="date" className={inp} value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} /></label>
        <label className={lbl}>{t('Qachondan amal qiladi')}<input type="date" className={inp} value={boshi} min={sana || undefined} onChange={(e) => setBoshi(e.target.value)} /><span className="text-[11px]">{t('Bo‘sh bo‘lsa — tasdiqlangan kundan')}</span></label>
      </div>
      {almashtiradi && <p className="m-0 text-[12px] text-warn">{t('Oldingi reviziya ({x}) shu kundan almashtirilgan bo‘ladi.', { x: almashtiradi.reviziya ?? '—' })}</p>}
      {!p.fayl && <p className="m-0 text-[12px] text-warn">{t('Fayl biriktirilmagan')}</p>}
    </Forma>
  );
}

function BoglaForma({ kompaniyaId, obyektId, onTayyor, onYop, p, ishlar }: Umumiy & { p: PprYozuv; ishlar: readonly RejaIsh[] }) {
  const [tanlov, setTanlov] = useState<ReadonlySet<number>>(new Set(p.ishlar));
  const { band, yubor } = useYozish(onTayyor, onYop);
  const yuk: PprYuk = { kompaniyaId, obyektId, amal: 'bogla', id: p.id, ishlar: [...tanlov].sort((a, b) => a - b), malumot: { versiya: p.versiya } };
  return <Forma testId="ppr-bogla" sarlavha={t('Ishlarga bog‘lash')} xato={null} band={band} onSaqla={() => void yubor(yuk, (id) => pprYoz(yuk, id))} onYop={onYop}><IshTanla ishlar={ishlar} tanlov={tanlov} onTanlov={setTanlov} /></Forma>;
}

function SababForma({ sarlavha, onYubor, band, onYop }: { sarlavha: string; onYubor: (sabab: string) => void; band: boolean; onYop: () => void }) {
  const [s, setS] = useState('');
  return <Forma testId="sabab-forma" sarlavha={sarlavha} xato={s.trim().length < 3 ? t('Sababini yozing') : null} band={band} onSaqla={() => onYubor(s.trim())} onYop={onYop}><label className={lbl}>{t('Sabab')}<input className={inp} value={s} maxLength={1000} onChange={(e) => setS(e.target.value)} /></label></Forma>;
}

function PprKarta({ kompaniyaId, obyektId, onTayyor, p, hammasi, ishlar, yozadi, bugun }: { kompaniyaId: number; obyektId: number; onTayyor: () => void; p: PprYozuv; hammasi: readonly PprYozuv[]; ishlar: readonly RejaIsh[]; yozadi: boolean; bugun: string }) {
  const [amal, setAmal] = useState<'tasdiq' | 'tahrir' | 'reviziya' | 'bogla' | 'bekor' | null>(null);
  const yop = () => setAmal(null);
  const { band, yubor } = useYozish(onTayyor, yop);
  const u = { kompaniyaId, obyektId, onTayyor, onYop: yop };
  const qoralamaBor = hammasi.some((x) => x.oldingiId === p.id && x.holat === 'qoralama');
  const kelgusi = p.holat === 'tasdiqlangan' && (p.amalBoshi ?? '') > bugun;
  const b = (k: NonNullable<typeof amal>, nom: string, asosiy = false) => <button type="button" className={`${tugma} ${asosiy ? 'fz-btn--primary' : ''}`} aria-expanded={amal === k} onClick={() => setAmal(amal === k ? null : k)}>{t(nom)}</button>;
  return (
    <li className="rounded border border-border px-2 py-1.5 text-[13px]" data-testid="ppr-karta" data-holat={p.holat}>
      <div className="flex flex-wrap items-start justify-between gap-1">
        <span className="min-w-0 font-medium">{t(PPR_TUR_NOMI[p.tur])} № {p.raqam}{p.reviziya && ` · ${t('rev. {x}', { x: p.reviziya })}`}<span className="block font-normal">{p.nom}</span></span>
        <SChip rang={p.holat === 'tasdiqlangan' ? (kelgusi ? 'warn' : 'ok') : p.holat === 'qoralama' ? 'warn' : 'dim'}>{kelgusi ? t('{d} dan amal qiladi', { d: p.amalBoshi! }) : t(PPR_HOLAT_NOMI[p.holat])}</SChip>
      </div>
      <div className="mt-0.5 text-[12px] text-text-mute">
        {p.tasdiqladi && p.tasdiqSana && <div>{t('Tasdiqladi')}: {p.tasdiqladi}, {p.tasdiqSana}</div>}
        {p.amalBoshi && <div>{t('Amal qiladi')}: {p.amalBoshi}{p.amalTugash ? ` — ${p.amalTugash}` : ''}</div>}
        <div>{t('Bog‘langan ishlar')}: {p.ishlar.length}{p.eskiIshlar > 0 && <span className="text-warn"> · {t('eski smetada qolgan: {n}', { n: p.eskiIshlar })}</span>}</div>
        {p.izoh && <div>{p.izoh}</div>}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {p.documentId ? <KorishHavola url={`/api/hujjat-ol?id=${p.documentId}`} nom={p.fayl} className="inline-flex min-h-[44px] items-center px-1 text-accent underline">{p.fayl ?? t('Fayl')}</KorishHavola> : <SChip rang="warn">{t('Fayl biriktirilmagan')}</SChip>}
        {yozadi && p.holat === 'qoralama' && <>{b('tasdiq', 'Tasdiqni belgilash', true)}{b('tahrir', 'Tahrirlash')}</>}
        {yozadi && p.holat === 'tasdiqlangan' && <>{b('bogla', 'Ishlarga bog‘lash')}{!qoralamaBor && b('reviziya', 'Yangi reviziya')}</>}
        {yozadi && p.holat !== 'almashtirilgan' && b('bekor', 'Bekor qilish')}
      </div>
      {amal === 'tasdiq' && <TasdiqForma {...u} p={p} bugun={bugun} almashtiradi={hammasi.find((x) => x.id === p.oldingiId && x.holat === 'tasdiqlangan') ?? null} />}
      {amal === 'bogla' && <BoglaForma {...u} p={p} ishlar={ishlar} />}
      {(amal === 'tahrir' || amal === 'reviziya') && <PprForma key={amal} {...u} ishlar={ishlar} manba={p} rejim={amal} />}
      {amal === 'bekor' && <SababForma sarlavha={t('Hujjatni bekor qilish')} band={band} onYop={yop} onYubor={(sabab) => { const yuk: PprYuk = { kompaniyaId, obyektId, amal: 'bekor', id: p.id, malumot: { versiya: p.versiya, sabab } }; void yubor(yuk, (id) => pprYoz(yuk, id), () => t('Bekor qilindi')); }} />}
    </li>
  );
}

/* ───── Nuqta formalari ───── */
type NuqtaF = { tur: NuqtaTur; nima: string; dalil: DalilTur | ''; masul: string; talab: string; davriylik: string };
function NuqtaMaydon({ f, o }: { f: NuqtaF; o: (k: keyof NuqtaF, v: string) => void }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={lbl}>{t('Nazorat turi')}<select className={inp} value={f.tur} onChange={(e) => o('tur', e.target.value)}>{NUQTA_TURLARI.map((x) => <option key={x} value={x}>{t(NUQTA_TUR_NOMI[x])}</option>)}</select></label>
        <label className={lbl}>{t('Kutilayotgan dalil')}<select className={inp} value={f.dalil} onChange={(e) => o('dalil', e.target.value)}><option value="">{t('Tizimda hujjati yo‘q — qo‘lda belgilanadi')}</option>{DALIL_TURLARI.map((x) => <option key={x} value={x}>{t(DALIL_NOMI[x])}</option>)}</select></label>
      </div>
      <label className={lbl}>{t('Nima tekshiriladi')}<input className={inp} value={f.nima} maxLength={300} onChange={(e) => o('nima', e.target.value)} /></label>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className={lbl}>{t('Mas‘ul (F.I.Sh. yoki lavozim)')}<input className={inp} value={f.masul} maxLength={200} onChange={(e) => o('masul', e.target.value)} /></label>
        <label className={lbl}>{t('Talab (norma, dopusk — o‘zingiz yozasiz)')}<input className={inp} value={f.talab} maxLength={500} onChange={(e) => o('talab', e.target.value)} /></label>
        <label className={lbl}>{t('Qachon / necha marta')}<input className={inp} value={f.davriylik} maxLength={200} onChange={(e) => o('davriylik', e.target.value)} /></label>
      </div>
    </>
  );
}
const tozaNuqta = (f: NuqtaF) => ({ tur: f.tur, nima: f.nima.trim(), dalil: f.dalil || null, masul: f.masul.trim(), talab: f.talab.trim(), davriylik: f.davriylik.trim() });
const qoshildiXabar = (r: { qoshildi?: number; otkazildi?: number }) => t('{n} ta nuqta qo‘shildi', { n: r.qoshildi ?? 0 }) + (r.otkazildi ? ` · ${t('{n} tasi oldindan bor edi', { n: r.otkazildi })}` : '');

export function NuqtaForma({ kompaniyaId, obyektId, onTayyor, onYop, ishlar, n }: Umumiy & { ishlar: readonly RejaIsh[]; n: NuqtaYozuv | null }) {
  const [f, setF] = useState<NuqtaF>({ tur: n?.tur ?? 'operatsion', nima: n?.nima ?? '', dalil: n?.dalil ?? '', masul: n?.masul ?? '', talab: n?.talab ?? '', davriylik: n?.davriylik ?? '' });
  const [tanlov, setTanlov] = useState<ReadonlySet<number>>(new Set());
  const { band, yubor } = useYozish(onTayyor, onYop);
  const xato = f.nima.trim().length < 2 ? t('Nima tekshirilishini yozing.') : !n && !tanlov.size ? t('Kamida bitta ish tanlang') : tanlov.size > BIR_YOLA ? t('Bir yo‘la {n} tadan ko‘p nuqta qo‘shilmaydi', { n: BIR_YOLA }) : null;
  const saqla = () => {
    const x = tozaNuqta(f);
    const yuk: NuqtaYuk = n ? { kompaniyaId, obyektId, amal: 'tahrir', id: n.id, malumot: { ...x, dalil: x.dalil ?? '', versiya: n.versiya } }
      : { kompaniyaId, obyektId, amal: 'qosh', nuqtalar: [...tanlov].sort((a, b) => a - b).map((q) => ({ qator_id: q, ...x })) };
    void yubor(yuk, (id) => nuqtaYoz(yuk, id), n ? undefined : qoshildiXabar);
  };
  return (
    <Forma testId="nuqta-forma" sarlavha={n ? t('Nuqtani tahrirlash') : t('Nazorat nuqtasi qo‘shish')} xato={xato} band={band} onSaqla={saqla} onYop={onYop}>
      <NuqtaMaydon f={f} o={(k, v) => setF((s) => ({ ...s, [k]: v }))} />
      {!n && <IshTanla ishlar={ishlar} tanlov={tanlov} onTanlov={setTanlov} />}
    </Forma>
  );
}

export function ShablonForma({ kompaniyaId, obyektId, onTayyor, onYop, ishlar, mavjud }: Umumiy & { ishlar: readonly RejaIsh[]; mavjud: readonly NuqtaYozuv[] }) {
  const [tanlov, setTanlov] = useState<ReadonlySet<number>>(new Set());
  const [chiqar, setChiqar] = useState<ReadonlySet<DalilTur>>(new Set());
  const [masul, setMasul] = useState('');
  /* Yashirin ish belgisi server qamrovidan (fakti bor ishlar); o'qilmasa yoki yo'q bo'lsa — ish nomidan. */
  const [yashirin, setYashirin] = useState<ReadonlyMap<number, boolean>>(new Map());
  useEffect(() => {
    let faol = true;
    void sbAosrCoverageOl(obyektId).then((r) => { if (faol && r.ok) setYashirin(new Map((r.qatorlar ?? []).map((c) => [c.qator_id, !!c.yashirin]))); }, () => undefined);
    return () => { faol = false; };
  }, [obyektId]);
  const { band, yubor } = useYozish(onTayyor, onYop);
  const taklif = useMemo(() => shablonNuqtalar({ ishlar: ishlar.filter((i) => tanlov.has(i.id)), yashirin, mavjud, nom: (s) => t(s) }), [ishlar, tanlov, yashirin, mavjud]);
  const son = useMemo(() => { const m = new Map<DalilTur, number>(); for (const x of taklif) if (x.dalil) m.set(x.dalil, (m.get(x.dalil) ?? 0) + 1); return [...m]; }, [taklif]);
  const yuboriladi = taklif.filter((x) => !x.dalil || !chiqar.has(x.dalil)).map((x) => ({ ...x, masul: masul.trim() }));
  const xato = !tanlov.size ? t('Kamida bitta ish tanlang') : !yuboriladi.length ? t('Bu ishlar uchun yangi taklif yo‘q') : yuboriladi.length > BIR_YOLA ? t('Bir yo‘la {n} tadan ko‘p nuqta qo‘shilmaydi', { n: BIR_YOLA }) : null;
  const yuk: NuqtaYuk = { kompaniyaId, obyektId, amal: 'qosh', nuqtalar: yuboriladi };
  return (
    <Forma testId="shablon-forma" sarlavha={t('Andozadan taklif')} xato={xato} band={band} matn={t('{n} ta nuqtani qo‘shish', { n: yuboriladi.length })} onSaqla={() => void yubor(yuk, (id) => nuqtaYoz(yuk, id), qoshildiXabar)} onYop={onYop}>
      <p className="m-0 text-[12px] text-text-mute">{t('Andoza faqat hujjat turlarini taklif qiladi: yashirin ishga АОСР va ijro sxemasi, materialga sifat hujjati, beton, zichlash va payvandga protokol. Norma, dopusk va davriylikni o‘zingiz yozasiz.')}</p>
      <IshTanla ishlar={ishlar} tanlov={tanlov} onTanlov={setTanlov} />
      {son.length > 0 && <fieldset className="flex flex-wrap gap-x-4 text-[13px]" data-testid="shablon-taklif"><legend className="text-[12px] text-text-dim">{t('Taklif qilinadi')}</legend>
        {son.map(([d, n]) => <label key={d} className="flex min-h-[44px] items-center gap-1"><input type="checkbox" checked={!chiqar.has(d)} onChange={(e) => setChiqar((s) => { const x = new Set(s); if (e.target.checked) x.delete(d); else x.add(d); return x; })} />{t(DALIL_NOMI[d])}: {n}</label>)}
      </fieldset>}
      <label className={lbl}>{t('Mas‘ul (F.I.Sh. yoki lavozim)')}<input className={inp} value={masul} maxLength={200} onChange={(e) => setMasul(e.target.value)} /></label>
    </Forma>
  );
}

function NuqtaKarta({ kompaniyaId, obyektId, onTayyor, n, yozadi, bugun }: { kompaniyaId: number; obyektId: number; onTayyor: () => void; n: NuqtaYozuv; yozadi: boolean; bugun: string }) {
  const [amal, setAmal] = useState<'belgila' | 'belgi_yech' | 'tahrir' | 'bekor' | null>(null);
  const [fio, setFio] = useState(''); const [sana, setSana] = useState(bugun); const [izoh, setIzoh] = useState('');
  const yop = () => setAmal(null);
  const { band, yubor } = useYozish(onTayyor, yop);
  const yoz = (a: 'belgila' | 'belgi_yech' | 'bekor', m: NuqtaMalumot) => { const yuk: NuqtaYuk = { kompaniyaId, obyektId, amal: a, id: n.id, malumot: { ...m, versiya: n.versiya } }; void yubor(yuk, (id) => nuqtaYoz(yuk, id)); };
  const b = (k: NonNullable<typeof amal>, nom: string, asosiy = false) => <button type="button" className={`${tugma} ${asosiy ? 'fz-btn--primary' : ''}`} aria-expanded={amal === k} onClick={() => setAmal(amal === k ? null : k)}>{t(nom)}</button>;
  return (
    <li className="border-t border-border py-1.5 text-[13px] first:border-t-0" data-testid="nuqta" data-bajarilish={n.bajarilish}>
      <div className="flex flex-wrap items-start justify-between gap-1"><span className="min-w-0"><span className="text-text-mute">{t(NUQTA_TUR_NOMI[n.tur])}: </span>{n.nima}</span><SChip rang={RANG[n.bajarilish]}>{t(BAJARILISH_NOMI[n.bajarilish])}</SChip></div>
      <div className="text-[12px] text-text-mute">
        {[n.masul && t('Mas‘ul: {nom}', { nom: n.masul }), n.talab && `${t('Talab')}: ${n.talab}`, n.davriylik].filter(Boolean).join(' · ')}
        {n.dalil && <div>{t('Dalil')}: {t(DALIL_NOMI[n.dalil])}{n.dalilSoni ? ` — ${n.dalilRaqamlar ?? t('{n} ta', { n: n.dalilSoni })}` : ` — ${t('hali yo‘q')}`} {n.bajarilish !== 'bajarildi' && <Link className="underline" to={DALIL_HAVOLA[n.dalil]}>{t('Ochish')}</Link>}</div>}
        {n.belgiFio && <div>{t('Tekshirdi')}: {n.belgiFio}, {n.belgiSana}{n.belgiIzoh ? ` — ${n.belgiIzoh}` : ''}</div>}
      </div>
      {yozadi && <div className="mt-1 flex flex-wrap gap-1">
        {!n.dalil && !n.belgiFio && b('belgila', 'Bajarildi deb belgilash', true)}
        {n.belgiFio ? b('belgi_yech', 'Belgini yechish') : b('tahrir', 'Tahrirlash')}
        {b('bekor', 'Olib tashlash')}
      </div>}
      {amal === 'belgila' && (
        <Forma testId="belgi-forma" sarlavha={t('Bajarildi deb belgilash')} xato={fio.trim().length < 2 ? t('Kim tekshirganini yozing.') : !sana ? t('Sanani yozing') : null} band={band} onSaqla={() => yoz('belgila', { belgi_fio: fio.trim(), belgi_sana: sana, belgi_izoh: izoh.trim() })} onYop={yop}>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className={lbl}>{t('Kim tekshirdi (F.I.Sh.)')}<input className={inp} value={fio} maxLength={200} onChange={(e) => setFio(e.target.value)} /></label>
            <label className={lbl}>{t('Sana')}<input type="date" className={inp} value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} /></label>
            <label className={lbl}>{t('Izoh')}<input className={inp} value={izoh} maxLength={500} onChange={(e) => setIzoh(e.target.value)} /></label>
          </div>
        </Forma>
      )}
      {amal === 'tahrir' && <NuqtaForma kompaniyaId={kompaniyaId} obyektId={obyektId} onTayyor={onTayyor} onYop={yop} ishlar={[]} n={n} />}
      {(amal === 'belgi_yech' || amal === 'bekor') && <SababForma key={amal} sarlavha={amal === 'bekor' ? t('Nuqtani rejadan olib tashlash') : t('Belgini yechish')} band={band} onYop={yop} onYubor={(sabab) => yoz(amal, { sabab })} />}
    </li>
  );
}

/* ───── Sahifa ───── */
export type RejaTayyor = { reja: SifatOqish<RejaRoyxat>; meta: QatorMeta[] };
export function SifatRejaKorinish({ kompaniyaId, obyektId, obyektNom, tashkilot, bugun, tayyor }: { kompaniyaId: number; obyektId: number; obyektNom?: string | null; tashkilot?: string | null; bugun: string; tayyor?: RejaTayyor }) {
  const [data, setData] = useState<RejaTayyor | null>(tayyor ?? null);
  const [xato, setXato] = useState<string | null>(null);
  const [forma, setForma] = useState<'ppr' | 'nuqta' | 'shablon' | null>(null);
  const [filtr, setFiltr] = useState<Bajarilish | 'tugallanmagan' | 'hammasi'>('tugallanmagan');
  const [pprsizOchiq, setPprsizOchiq] = useState(false);
  const [chop, setChop] = useState<Uint8Array | null>(null);
  const joriy = useRef(0);
  const faqatOqish = useFaqatOqish();
  const ruxsat = useRuxsat('document.write');
  const smetaOqiydi = useRuxsat('smeta.read');
  const yukla = useCallback(() => {
    if (tayyor) return;
    const id = ++joriy.current; setXato(null);
    Promise.all([rejaRoyxatOl(kompaniyaId, obyektId), sbQatorMetaOl(obyektId)]).then(([reja, meta]) => { if (joriy.current === id) setData({ reja, meta }); },
      (e: unknown) => { if (joriy.current === id) setXato(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); });
  }, [kompaniyaId, obyektId, tayyor]);
  useEffect(() => { if (!tayyor) setData(null); setForma(null); yukla(); }, [yukla, tayyor]);
  const ishlar = useMemo(() => rejaIshlari(data?.meta ?? []), [data]);

  if (xato) return <div className="text-[13px] text-danger" role="alert">{xato} <button type="button" className={tugma} onClick={yukla}>{t('Qayta urinish')}</button></div>;
  if (!data) return <div className="text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</div>;
  if (data.reja.ok === false) return <div data-testid="maydon-reja"><SifatYoqOgoh sabab={data.reja.sabab} />{!data.reja.yoq && <button type="button" className={`${tugma} mt-2`} onClick={yukla}>{t('Qayta urinish')}</button>}</div>;

  const { pprlar, nuqtalar } = data.reja.data;
  const yozadi = ruxsat && !faqatOqish;
  const holat = pprIshHolatlari(pprlar, bugun);
  const pprsiz = ishlar.filter((i) => holat.get(i.id) !== 'amalda');
  const x = rejaXulosa(nuqtalar);
  const korinadi = nuqtalar.filter((n) => filtr === 'hammasi' || (filtr === 'tugallanmagan' ? n.bajarilish !== 'bajarildi' : n.bajarilish === filtr));
  const guruhlar = ishBoyicha(korinadi);
  const u = { kompaniyaId, obyektId, onTayyor: yukla };
  const yop = () => setForma(null);
  function qosh(k: NonNullable<typeof forma>, nom: string) {
    if (!yozadi) return null;
    return <button type="button" className={tugma} disabled={!ishlar.length} aria-expanded={forma === k} onClick={() => setForma(forma === k ? null : k)} data-testid={`reja-${k}`}>{t(nom)}</button>;
  }
  const sonTugma = (k: Bajarilish, rang = '') => <button key={k} type="button" aria-pressed={filtr === k} onClick={() => setFiltr(filtr === k ? 'tugallanmagan' : k)} className={`fz-btn fz-btn--sm min-h-[44px] ${filtr === k ? 'fz-btn--primary' : ''}`} data-testid={`son-${k}`}>{t(BAJARILISH_NOMI[k])}: <b className={x[k] && filtr !== k ? rang : ''}>{x[k]}</b></button>;
  return (
    <div className="flex flex-col gap-3" data-testid="maydon-reja">
      {data.reja.tashlandi > 0 && <p className="m-0 text-[12px] text-warn" role="status">{t('{n} ta yozuv o‘qilmadi (shakli noto‘g‘ri)', { n: data.reja.tashlandi })}</p>}
      {!ishlar.length && <p className="m-0 text-[13px] text-text-mute">{smetaOqiydi ? t('Bu obyektning joriy smetasida ish topilmadi — avval smeta yuklang.') : t('Smeta ishlari ro‘yxati sizga ochiq emas: hujjatlar va nuqtalar ko‘rinadi, ishlar soni bu yerda hisoblanmaydi.')}</p>}

      {(pprlar.length > 0 || nuqtalar.length > 0) && <button type="button" className={`${tugma} self-start`} onClick={() => setChop(sifatRejaVaragi({ tashkilot, obyekt: obyektNom ?? '', bugun, reja: { pprlar, nuqtalar }, ishlar }))}>{t('Chop shaklini ko‘rish')}</button>}
      {chop && <BepulKorish bytes={chop} sarlavha={t('Sifat rejasi (namuna)')} onClose={() => setChop(null)} />}
      <section className="rounded-md border border-border p-3" aria-label={t('PPR va texnologik kartalar')} data-testid="ppr-bolim">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="m-0 text-[14px] font-semibold">{t('PPR va texnologik kartalar')} <span className="text-[12px] font-normal text-text-mute">({pprlar.length})</span></h3>{qosh('ppr', 'Hujjat qo‘shish')}</div>
        {ishlar.length > 0 && <p className="m-0 text-[13px]" data-testid="ppr-qamrov">{t('{n} ta ishdan {m} tasi tasdiqlangan PPR yoki texnologik karta bilan', { n: ishlar.length, m: ishlar.length - pprsiz.length })}</p>}
        {forma === 'ppr' && <PprForma {...u} onYop={yop} ishlar={ishlar} manba={null} rejim="yangi" />}
        {pprsiz.length > 0 && (
          <details className="mt-1" open={pprsizOchiq} onToggle={(e) => setPprsizOchiq((e.target as HTMLDetailsElement).open)}>
            <summary className="flex min-h-[44px] cursor-pointer items-center text-[13px]">{t('Tasdiqlangan hujjati yo‘q ishlar')}: {pprsiz.length}</summary>
            {pprsizOchiq && <ul className="flex flex-col gap-1" data-testid="pprsiz">{pprsiz.slice(0, 200).map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-1 rounded border border-border px-2 py-1 text-[13px]"><span className="min-w-0">{i.nom}</span><SChip rang={(holat.get(i.id) ?? 'yoq') === 'yoq' ? 'dim' : 'warn'}>{t(PPR_ISH_NOMI[holat.get(i.id) ?? 'yoq'])}</SChip></li>)}</ul>}
            {pprsizOchiq && pprsiz.length > 200 && <div className="text-[12px] text-text-mute">{t('Birinchi {n} tasi ko‘rsatildi', { n: 200 })}</div>}
            <p className="m-0 mt-1 text-[12px] text-text-mute">{t('Bu faqat ko‘rsatma: fakt kiritish to‘xtatilmaydi.')}</p>
          </details>
        )}
        {pprlar.length > 0 && <ul className="mt-2 flex flex-col gap-1">{pprlar.map((p) => <PprKarta key={p.id} {...u} p={p} hammasi={pprlar} ishlar={ishlar} yozadi={yozadi} bugun={bugun} />)}</ul>}
      </section>

      <section className="rounded-md border border-border p-3" aria-label={t('Nazorat nuqtalari')} data-testid="nuqta-bolim">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="m-0 text-[14px] font-semibold">{t('Nazorat nuqtalari')} <span className="text-[12px] font-normal text-text-mute">({x.jami})</span></h3><div className="flex flex-wrap gap-1">{qosh('shablon', 'Andozadan taklif')}{qosh('nuqta', 'Nuqta qo‘shish')}</div></div>
        {forma === 'nuqta' && <NuqtaForma {...u} onYop={yop} ishlar={ishlar} n={null} />}
        {forma === 'shablon' && <ShablonForma {...u} onYop={yop} ishlar={ishlar} mavjud={nuqtalar} />}
        {nuqtalar.length === 0 ? <p className="m-0 text-[13px] text-text-mute">{t('Reja hali tuzilmagan. Andozadan boshlash yoki nuqtani qo‘lda qo‘shish mumkin.')}</p> : <>
          <div className="mb-2 flex flex-wrap gap-1">{sonTugma('ochiq')}{sonTugma('kutilmoqda', 'text-warn')}{sonTugma('muammo', 'text-danger')}{sonTugma('bajarildi', 'text-ok')}
            <button type="button" aria-pressed={filtr === 'hammasi'} className={`fz-btn fz-btn--sm min-h-[44px] ${filtr === 'hammasi' ? 'fz-btn--primary' : ''}`} onClick={() => setFiltr(filtr === 'hammasi' ? 'tugallanmagan' : 'hammasi')}>{t('Hammasi')}</button></div>
          <p className="m-0 mb-2 text-[11px] text-text-mute">{t('Dalili ko‘rsatilgan nuqta АОСР, protokol, sxema, sifat hujjati va fotolardan o‘zi yopiladi.')}</p>
          {x.eski > 0 && <p className="m-0 mb-2 text-[12px] text-warn" data-testid="nuqta-eski">{t('{n} ta nuqta eski smeta versiyasidagi ishda qolgan — joriy ishga qayta qo‘shing.', { n: x.eski })}</p>}
          {!guruhlar.length && <p className="m-0 text-[13px] text-text-mute">{filtr === 'tugallanmagan' ? t('Hamma nuqta bajarilgan') : t('Bunday nuqta yo‘q')}</p>}
          <ul className="flex flex-col gap-2">{guruhlar.slice(0, 100).map((g) => (
            <li key={g.qatorId} className="rounded border border-border px-2 py-1.5" data-testid="nuqta-ish">
              <div className="text-[13px] font-medium">{g.kod && <span className="text-text-mute">{g.kod} </span>}{g.nom}{!g.faol && <> <SChip rang="warn">{t('eski smeta versiyasi')}</SChip></>}</div>
              <ul>{g.nuqtalar.map((n) => <NuqtaKarta key={n.id} {...u} n={n} yozadi={yozadi} bugun={bugun} />)}</ul>
            </li>
          ))}</ul>
          {guruhlar.length > 100 && <div className="mt-1 text-[12px] text-text-mute">{t('Birinchi {n} tasi ko‘rsatildi', { n: 100 })}</div>}
        </>}
      </section>
    </div>
  );
}
