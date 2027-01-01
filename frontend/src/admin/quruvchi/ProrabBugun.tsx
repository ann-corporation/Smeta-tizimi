/**
 * ProrabBugun — prorabning telefondagi «Bugun»i: ishlar o'zi chiqadi (smeta qoldig'i + grafik + kechagi fakt), fakt 25/50/75/100% yoki son bilan
 * bir bosishda (oflayn navbat), foto, bugungi ishlarga kerakli material ↔ sklad va bir bosishda zayavka, kunlik hisobot va ish jurnali varag'i.
 * Faqat HAJM: pul ko'rsatilmaydi. Noma'lum — «—» (0 emas). Server funksiyasi yo'q bo'lsa — sababi yoziladi, qolgani ishlaydi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Link2 } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { toast } from '../../umumiy/ui/Toast';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { bugunManbaOl } from '../../api/t2-quruvchi';
import { faktOl } from '../../api/t2-ish-jurnali';
import { vaqtinchalikXato } from '../../api/t2-usta';
import { Link } from 'react-router-dom';
import { navbatOzgardi, prorabFaktiniYubor, prorabOmbori } from '../../lib/quruvchi/maydon-navbat';
import { xabarVaqti } from '../darvoza/HseXabarlar';
import { ProrabAvval } from './ProrabAvval';
import { sbZayavkaHolatYoz, sbZayavkaYoz, sbZayavkalarOl, type ProcurementRequest } from '../../api/t2-zayavka';
import { kodMatni, funksiyaYoqmi, kunlikHisobotYoz } from '../../api/t2-maydon';
import { texnikaMalumotOl } from '../../api/t2-texnika-hujjat';
import { texnikaKunlik } from '../../lib/quruvchi/texnika-kunlik';
import { kunlikBolimlar } from '../../lib/quruvchi/kunlik-hisobot';
import { bugunTaxta } from '../../lib/quruvchi/bugun-taxta';
import { kunQosh } from '../../lib/quruvchi/umumiy';
import { bugungiIshlarManbasi } from '../../lib/usta/bugungi-ishlar';
import { keshOqi, keshYoz, type NavbatYozuv } from '../../lib/usta/navbat';
import { fotoSiq } from '../../lib/usta/foto-siq';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { m29KirishOl } from '../../lib/oylik-hujjat/m29';
import { YagonaQoldiqBolimi } from '../../components/ombor/YagonaQoldiq';
import { markaziyQoldiqOl } from '../../lib/maydon-bugun/markaziy-qoldiq';
import { omborKontekst } from '../../api/t2-ombor';
import { BugunQabul } from '../../components/ombor/BugunQabul';
import { matKalit, type M29Kirish } from '../../lib/m29';
import { bugunIshlari, materialEhtiyoji, songa, ulushHajm, type BugunIsh, type MaterialEhtiyoj } from '../../lib/maydon-bugun/model';
import { ishJurnaliVaragi } from '../../lib/maydon-bugun/hujjatlar';
import { useFaktManba } from '../sahifalar/fakt-manba/useFaktManba';
import { ManbaTanlovi, type TanlovQiymati } from '../sahifalar/fakt-manba/ManbaTanlovi';
import { TANLANADIGAN_MANBA, manbaTekshir } from '../../lib/fakt-manba/mantiq';
import { r3 } from '../../lib/quruvchi/umumiy';
import { xatoMaydoniga } from '../../lib/xato-fokus';
import { OvozHajm } from '../../umumiy/ui/OvozHajm';
import { birlikIzohi } from '../../lib/usta/birlik';
import { KeyingiQadam } from './KeyingiQadam';
import { EmptyState, ErrorState, LoadingState } from '../../umumiy/ui/tizim';

const n = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : raqamFormatla(x, { maximumFractionDigits: 3 }));
const inp = 'fz-input min-h-[48px] w-full text-[16px]';
const katta = 'fz-btn min-h-[48px] justify-center';
const SABAB = { kechikkan: 'kechikmoqda', reja: 'bugun rejada', kecha: 'kecha ishlangan' } as const;
const OB_HAVO = ['Ochiq', 'Bulutli', 'Yomg‘ir', 'Qor', 'Shamol', 'Issiq'] as const;
/* Oxirgi tanlangan fakt manbasi eslab qolinadi - har ishda qayta so'ralmaydi. */
const MANBA_KALIT = 'qurai:fakt-manba';
function oxirgiManba(): TanlovQiymati {
  try {
    const x = JSON.parse(localStorage.getItem(MANBA_KALIT) ?? 'null') as TanlovQiymati | null;
    if (x?.manba && (TANLANADIGAN_MANBA as readonly string[]).includes(x.manba)) return { manba: x.manba, kim: String(x.kim ?? '') };
  } catch { /* buzilgan yozuv */ }
  return { manba: null, kim: '' };
}

function qoralamaOqi(kalit: string, bugun: string): { obHavo: string; muammo: string } {
  try {
    const x = JSON.parse(localStorage.getItem(kalit) ?? 'null') as { kun?: string; obHavo?: string; muammo?: string } | null;
    if (x?.kun === bugun) return { obHavo: String(x.obHavo ?? ''), muammo: String(x.muammo ?? '') };
  } catch { /* buzilgan yozuv */ }
  return { obHavo: '', muammo: '' };
}

type Manbalar = {
  ishlar: BugunIsh[]; odam: number | null; texnika: string[]; texnikaKun: ReturnType<typeof texnikaKunlik>['qatorlar'];
  bugunFakt: Array<{ qatorId: number; kod: string | null; nom: string; birlik: string | null; hajm: number; sana: string }>; ogoh: string[];
};

async function manbalarOl(kid: number, obyektId: number, bugun: string): Promise<Manbalar> {
  const kecha = kunQosh(bugun, -1);
  const [ish, taxta, fakt, tex] = await Promise.all([
    bugungiIshlarManbasi(obyektId, 'bl'),
    bugunManbaOl({ kompaniyaId: kid, obyektId, bugun }).catch(() => null),
    faktOl(obyektId, kecha, bugun).catch(() => null),
    texnikaMalumotOl(kid, bugun, bugun).catch(() => null),
  ]);
  if (!ish.ok) throw Object.assign(new Error(t('Smeta ishlari o‘qilmadi.')), { code: ish.code });
  const ogoh: string[] = [];
  const b = taxta ? bugunTaxta({ bugun, ...taxta }) : null;
  const grafik = taxta?.grafik.ok ? taxta.grafik.qatorlar.map((q) => ({ id: q.id, kechikmoqda: q.holat === 'kechikmoqda', bosh: q.oz?.bosh, tugash: q.oz?.tugash })) : [];
  if (!taxta?.grafik.ok) ogoh.push(t('Ish grafigi o‘qilmadi — ishlar kod bo‘yicha tartiblandi.'));
  if (!fakt || !fakt.ok) ogoh.push(t('Kechagi fakt o‘qilmadi.'));
  const f = fakt && fakt.ok ? fakt.qatorlar : [];
  const texnikaKun = tex && tex.ok ? texnikaKunlik({ obyektId, dan: bugun, gacha: bugun, mashinalar: tex.mashinalar, haydovchilar: tex.haydovchilar, reyslar: tex.reyslar, bekatlar: tex.bekatlar }).qatorlar : [];
  return {
    ishlar: bugunIshlari({ ishlar: ish.qatorlar, grafik, fakt: f, bugun, kecha }),
    odam: b?.odam.ok ? b.odam.keldi : null,
    texnika: texnikaKun.map((x) => x.mashina), texnikaKun,
    bugunFakt: f.filter((x) => x.sana === bugun), ogoh,
  };
}

/** Aloqasiz ochilganda oxirgi ro'yxat (pul yo'q). Boshqa kunniki bo'lsa «bugun kiritilgan» belgilari olib tashlanadi. */
type Kesh = { vaqt: number; kun: string; m: Manbalar };
const keshdan = (k: Kesh, bugun: string): Manbalar => (k.kun === bugun ? k.m : { ...k.m, odam: null, texnika: [], texnikaKun: [], bugunFakt: [], ishlar: k.m.ishlar.map((x) => ({ ...x, bugunKiritilgan: null, kecha: null })) });

export function ProrabBugun({ kompaniyaId, obyektId, obyektNom, bugun, yangilik = 0 }: { kompaniyaId: number; obyektId: number; obyektNom: string; bugun: string; /** Navbatdan yozuv ketganda oshadi: ro'yxat qayta o'qiladi. */ yangilik?: number }) {
  const { joriy, superadmin, foydalanuvchi } = useKompaniya() as { joriy?: { permissions?: string[] } | null; superadmin?: boolean; foydalanuvchi?: { id?: number } | null };
  const uid = foydalanuvchi?.id ?? null;
  const [eski, setEski] = useState<number | null>(null);
  const ruxsat = (p: string) => !!superadmin || !!joriy?.permissions?.includes(p);
  const faktYoza = ruxsat('fakt.write');
  const [m, setM] = useState<Manbalar | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [v, setV] = useState(0);
  const [kiritma, setKiritma] = useState<Record<number, string>>({});
  const [foto, setFoto] = useState<Record<number, Blob>>({});
  const [ochiq, setOchiq] = useState<number | null>(null);
  const [yuk, setYuk] = useState<number | null>(null);
  const [xabar, setXabar] = useState<{ tur: 'ok' | 'xato'; matn: string; id: number } | null>(null);
  /* Smeta qoldig'i keshi kechikadi: hozirgina yozilgan hajm darhol ayiriladi (server yangilangach - server qiymati). */
  const [yozildi, setYozildi] = useState<Record<number, { eski: number; hajm: number }>>({});
  const [qidir, setQidir] = useState('');
  const [hammasi, setHammasi] = useState(false);
  const { holat } = useFaktManba(kompaniyaId, obyektId);
  const manbaKerak = holat.t === 'bor';
  const [manba, setManba] = useState<TanlovQiymati>(oxirgiManba);
  const royxat = useRef<HTMLUListElement | null>(null);
  const [fokus, setFokus] = useState<{ id: number; maydon: 'hajm' | 'manba'; n: number } | null>(null);
  useEffect(() => {
    if (fokus) xatoMaydoniga(() => royxat.current, `[data-qator="${fokus.id}"] ${fokus.maydon === 'hajm' ? 'input[data-hajm]' : '[role="radio"]'}`);
  }, [fokus]);

  useEffect(() => {
    let faol = true; setXato(null);
    const kalit = `prorab-bugun:${kompaniyaId}:${uid ?? 0}:${obyektId}`;
    manbalarOl(kompaniyaId, obyektId, bugun).then((x) => { if (!faol) return; setM(x); setEski(null); void keshYoz(kalit, { vaqt: Date.now(), kun: bugun, m: x } satisfies Kesh); }, async (e: unknown) => {
      /* Faqat aloqa uzilganda oxirgi ro'yxat ochiladi; ruxsat rad etilsa - yo'q. */
      const k = vaqtinchalikXato((e as { code?: string } | null)?.code) ? await keshOqi<Kesh>(kalit) : null;
      if (!faol) return;
      if (k) { setM(keshdan(k, bugun)); setEski(k.vaqt); } else setXato(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi'));
    });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, bugun, v, uid, yangilik]);
  useEffect(() => { setM(null); setKiritma({}); setFoto({}); setOchiq(null); setXabar(null); setYozildi({}); }, [obyektId]);

  const manbaOzgar = (x: TanlovQiymati) => {
    setManba(x); setXabar(null);
    try { localStorage.setItem(MANBA_KALIT, JSON.stringify(x)); } catch { /* xotira yopiq */ }
  };

  const saqla = async (q: BugunIsh) => {
    const id = q.qator_id;
    const xatoBer = (matn: string, maydon: 'hajm' | 'manba') => {
      setXabar({ tur: 'xato', matn, id });
      setFokus((f) => ({ id, maydon, n: (f?.n ?? 0) + 1 }));
    };
    const hajm = songa(kiritma[id] ?? '');
    if (hajm == null || hajm <= 0) return xatoBer(t('Bajarilgan hajmni yozing yoki foiz tugmasini bosing.'), 'hajm');
    if (manbaKerak && (!manba.manba || manbaTekshir(manba.manba, manba.kim))) return xatoBer(t('Fakt manbasini tanlang.'), 'manba');
    setYuk(id); setXabar(null);
    const y: NavbatYozuv = {
      id: crypto.randomUUID(), tur: 'fakt', kompaniyaId, obyektId, yaratildi: Date.now(), urinish: 0,
      payload: { sana: bugun, qatorlar: [{ qator_id: id, hajm }], izoh: '', aktorId: uid, nom: q.nom, ...(manbaKerak && manba.manba ? { manba: manba.manba, kelishdi_kim: manba.manba === 'kelishilgan' ? manba.kim.trim() : null } : {}) },
      ...(foto[id] ? { foto: foto[id], fotoOperationId: crypto.randomUUID() } : {}),
    };
    try {
      const ombor = prorabOmbori();
      const topil = async () => (await ombor.hammasi()).find((x) => x.id === y.id);
      await ombor.qosh(y);
      const h = await prorabFaktiniYubor(uid, faktYoza);
      let qoldi = await topil();
      /* Fondagi yuborish shu yozuvdan oldin boshlangan bo'lsa - yana bir marta. */
      if (qoldi && !qoldi.xato && !qoldi.urinish && navigator.onLine) { h.yuborildi += (await prorabFaktiniYubor(uid, faktYoza)).yuborildi; qoldi = await topil(); }
      navbatOzgardi();
      if (qoldi?.xato) { await ombor.ochir(y.id); navbatOzgardi(); return xatoBer(qoldi.xato, 'hajm'); }
      setKiritma((k) => ({ ...k, [id]: '' })); setFoto((k) => { const x = { ...k }; delete x[id]; return x; }); setOchiq(null);
      if (!qoldi && faktYoza && q.qoldiq_hajm != null) {
        const server = q.qoldiq_hajm;
        setYozildi((k) => ({ ...k, [id]: k[id]?.eski === server ? { eski: server, hajm: r3(k[id].hajm + hajm) } : { eski: server, hajm } }));
      }
      setXabar({ tur: 'ok', id, matn: qoldi ? t('Telefonda saqlandi — internet qaytganda o‘zi yuboriladi.') : faktYoza ? t('Fakt yozildi.') : t('Yuborildi — rahbar tasdiqlagach faktga o‘tadi.') });
      if (h.yuborildi) setV((x) => x + 1);
    } catch (e) { xatoBer(e instanceof Error ? e.message : t('Saqlanmadi.'), 'hajm'); } finally { setYuk(null); }
  };

  const korinadigan = useMemo(() => {
    const r = (m?.ishlar ?? []).filter((x) => !qidir.trim() || `${x.kod ?? ''} ${x.nom}`.toLowerCase().includes(qidir.trim().toLowerCase()));
    return hammasi || qidir.trim() ? r.slice(0, 60) : r.slice(0, 8);
  }, [m, qidir, hammasi]);

  if (xato) return <ErrorState reason={xato} onRetry={() => setV((x) => x + 1)} />;
  if (!m) return <LoadingState variant="cards" rows={3} />;

  const kiritilganSoni = m.ishlar.filter((x) => x.bugunKiritilgan != null).length;
  return (
    <div className="flex flex-col gap-4" data-testid="prorab-bugun">
      {eski != null && <p role="status" className="m-0 rounded-md border border-warn p-3 text-[14px]" data-testid="prorab-eski">{t('Aloqa yo‘q: ishlar ro‘yxati oxirgi saqlangan holatda ({v}). Yozganingiz telefonda qoladi va keyin yuboriladi.', { v: xabarVaqti(new Date(eski).toISOString()) })}</p>}
      <ProrabAvval kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} ishlar={m.ishlar} faktYoza={faktYoza} tabelYoza={ruxsat('hr.tabel.write')} yangilik={yangilik} onFakt={() => setV((x) => x + 1)} />
      <BugunQabul kompaniyaId={kompaniyaId} obyektId={obyektId} mumkin={ruxsat('warehouse.write') || ruxsat('document.write')} />
      <section aria-label={t('Bugungi ishlar')}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="m-0 text-[18px] font-semibold">{t('Bugungi ishlar')}</h3>
          <span className="fz-chip" data-testid="bugun-soni">{t('Bugun kiritildi: {a} / {j}', { a: kiritilganSoni, j: m.ishlar.length })}</span>
        </div>
        <p className="mb-3 mt-1 text-[12px] text-text-mute">{t('Manba: smeta qoldig‘i, ish grafigi va kechagi fakt. Foizni bosing — hajm o‘zi to‘ladi.')}</p>
        {m.ogoh.map((o) => <p key={o} className="mb-1 text-[12px] text-warn">{o}</p>)}
        {m.ishlar.length > 8 && <input className={`${inp} mb-3`} value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Ish qidirish')} aria-label={t('Ish qidirish')} />}
        {!m.ishlar.length && <EmptyState compact title={t('Qoldig‘i bor ish yo‘q.')} />}
        <OvozHajm className="mb-3" ishlar={m.ishlar.map((x) => ({ id: x.qator_id, nom: x.nom, birlik: x.birlik }))} onQollash={(i, h) => {
          const q = m.ishlar.find((x) => x.qator_id === i.id);
          if (!q) return;
          setKiritma((k) => ({ ...k, [i.id]: String(h) })); setOchiq(i.id); setXabar(null); setQidir(q.nom);
        }} />
        <ul ref={royxat} className="grid gap-3 lg:grid-cols-2">
          {korinadigan.map((q) => {
            const s = yozildi[q.qator_id];
            const kechikkan = !!s && q.qoldiq_hajm === s.eski;
            const qoldiq = kechikkan ? Math.max(0, r3(s.eski - s.hajm)) : q.qoldiq_hajm;
            const bajarildi = q.fakt_hajm == null ? null : kechikkan ? r3(q.fakt_hajm + s.hajm) : q.fakt_hajm;
            const jami = q.smeta_hajm != null && q.smeta_hajm > 0 ? q.smeta_hajm : null;
            const bugungi = q.bugunKiritilgan ?? 0;
            const foiz = jami != null && bajarildi != null ? Math.min(100, Math.max(0, (bajarildi / jami) * 100)) : null;
            const bugunFoiz = jami != null && foiz != null ? Math.min(foiz, Math.max(0, (bugungi / jami) * 100)) : 0;
            const shu = ochiq === q.qator_id || !!kiritma[q.qator_id];
            return (
              <li key={q.qator_id} data-qator={q.qator_id} className={`rounded-xl border bg-surface p-3 ${shu ? 'border-accent' : 'border-border'}`} data-testid="bugun-ish">
                <button type="button" className="block min-h-[48px] w-full text-left" aria-expanded={ochiq === q.qator_id} onClick={() => setOchiq(ochiq === q.qator_id ? null : q.qator_id)}>
                  <span className="block text-[15px] font-semibold leading-snug">{q.nom}</span>
                  <span className="block text-[12px] text-text-mute">{q.kod ?? ''}{q.sabab && <span className={q.sabab === 'kechikkan' ? 'text-warn' : ''}>{q.kod ? ' · ' : ''}{t(SABAB[q.sabab])}</span>}{q.kecha != null && ` · ${t('kecha')}: ${n(q.kecha)} ${q.birlik ?? ''}`}</span>
                </button>
                <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label={t('{nom}: bajarilish', { nom: q.nom })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={foiz == null ? undefined : Math.round(foiz)}>
                  {foiz != null && <><span className="bg-accent" style={{ width: `${foiz - bugunFoiz}%` }} /><span className="bg-ok" style={{ width: `${bugunFoiz}%` }} /></>}
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-[12px]">
                  <div><dt className="text-text-mute">{t('Bajarilgan')}</dt><dd className="m-0 text-[15px] font-semibold">{foiz == null ? '—' : `${n(Math.round(foiz))}%`}</dd></div>
                  <div><dt className="text-text-mute">{t('Bugun')}</dt><dd className={`m-0 text-[15px] font-semibold ${bugungi ? 'text-ok' : ''}`}>{bugungi ? <><Check size={14} className="mr-0.5 inline" aria-hidden="true" />{n(bugungi)}</> : '—'} <span className="text-[12px] font-normal text-text-mute">{bugungi ? q.birlik : ''}</span></dd></div>
                  <div><dt className="text-text-mute">{t('Qoldiq')}</dt><dd className="m-0 text-[15px] font-semibold" data-testid="bugun-qoldiq">{n(qoldiq)} <span className="text-[12px] font-normal text-text-mute">{q.birlik}</span></dd></div>
                </dl>
                <p className="mb-1 mt-2 text-[12px] text-text-dim">{t('Bugun qoldiqdan qancha bajarildi?')}</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {[25, 50, 75, 100].map((f) => {
                    const h = ulushHajm(qoldiq, f);
                    const tanlangan = h != null && kiritma[q.qator_id] === String(h);
                    return <button key={f} type="button" className={`${katta} min-h-[56px] flex-col gap-0 leading-tight ${tanlangan ? 'fz-btn--primary' : ''}`} disabled={h == null} aria-pressed={tanlangan} aria-label={t('{nom}: qoldiqning {foiz}%', { nom: q.nom, foiz: f })}
                      onClick={() => { setKiritma((k) => ({ ...k, [q.qator_id]: String(h) })); setOchiq(q.qator_id); setXabar(null); }}>
                      <span className="text-[15px] font-semibold">{f}%</span><span className="max-w-full truncate text-[11px] font-normal">{h == null ? '—' : n(h)}</span></button>;
                  })}
                </div>
                {shu && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                      <input data-hajm className="fz-input min-h-[48px] w-[140px] text-right text-[18px] font-semibold" inputMode="decimal" value={kiritma[q.qator_id] ?? ''} aria-label={t('{nom}: bajarilgan hajm', { nom: q.nom })} onChange={(e) => { setKiritma((k) => ({ ...k, [q.qator_id]: e.target.value })); setXabar(null); }} />
                      <span className="text-[13px] text-text-dim">{q.birlik}</span>
                      <label className={`${katta} ml-auto cursor-pointer`}><Camera size={18} aria-hidden="true" />{foto[q.qator_id] ? t('Foto tayyor') : t('Foto')}
                        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { if (ruxsat('document.write')) void aslFaylSaqla(f, { kompaniyaId, turi: 'asl_boshqa' }); const b = await fotoSiq(f); setFoto((k) => ({ ...k, [q.qator_id]: b })); } }} /></label>
                    </div>
                    {birlikIzohi(q.birlik, songa(kiritma[q.qator_id] ?? '')) && <p className="m-0 text-[13px] text-text-dim">{birlikIzohi(q.birlik, songa(kiritma[q.qator_id] ?? ''))}</p>}
                    {qoldiq != null && (songa(kiritma[q.qator_id] ?? '') ?? 0) > qoldiq + 1e-9 && <p role="alert" className="m-0 rounded-md bg-warn-soft p-2 text-[13px]" data-testid="prorab-oshdi">{t('Diqqat: smeta qoldig‘i {q} {b}, siz ko‘proq yozyapsiz. Saqlashdan oldin tekshiring.', { q: n(qoldiq), b: q.birlik ?? '' })}</p>}
                    {manbaKerak && <div><p className="m-0 mb-1 text-[12px] text-text-dim">{t('Fakt manbasi')}</p><ManbaTanlovi qiymat={manba} onOzgar={manbaOzgar} katta /></div>}
                    <button type="button" className={`${katta} fz-btn--primary w-full`} disabled={yuk != null} onClick={() => void saqla(q)}>{yuk === q.qator_id ? t('Saqlanmoqda…') : t('Saqlash')}</button>
                    {xabar?.tur === 'xato' && xabar.id === q.qator_id && <p role="alert" className="m-0 text-[14px] text-danger">{xabar.matn}</p>}
                  </div>
                )}
                {xabar?.tur === 'ok' && xabar.id === q.qator_id && <p role="status" className="mt-2 text-[14px] text-ok">{xabar.matn}</p>}
              </li>
            );
          })}
        </ul>
        {!qidir && !hammasi && m.ishlar.length > 8 && <button type="button" className={`${katta} mt-2 w-full`} onClick={() => setHammasi(true)}>{t('Yana ishlar')} ({m.ishlar.length - 8})</button>}
        {xabar?.tur === 'ok' && !korinadigan.some((q) => q.qator_id === xabar.id) && <p role="status" className="mt-2 text-[14px] text-ok">{xabar.matn}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2" data-testid="bugun-odam-texnika">
          <Link className={`${katta} min-w-0`} to={`/admin/maydon?tab=brigada&obyekt=${obyektId}`}><span className="truncate">{t('Odamlar')}: {m.odam == null ? '—' : m.odam}</span></Link>
          <Link className={`${katta} min-w-0`} to={`/admin/maydon?tab=texnika&obyekt=${obyektId}`}><span className="truncate">{t('Texnika')}: {m.texnika.length ? m.texnika.join(', ') : '—'}</span></Link>
        </div>
      </section>
      <KeyingiQadam kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} fakt={m.bugunFakt} />
      <MaterialVaHisobot kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} bugun={bugun} uid={uid} m={m} kiritma={kiritma} zayavkaYoza={ruxsat('document.write') || ruxsat('supply.write') || faktYoza} />
    </div>
  );
}

function MaterialVaHisobot({ kompaniyaId, obyektId, obyektNom, bugun, uid, m, kiritma, zayavkaYoza }: {
  kompaniyaId: number; obyektId: number; obyektNom: string; bugun: string; uid: number | null; m: Manbalar; kiritma: Record<number, string>; zayavkaYoza: boolean;
}) {
  const [smeta, setSmeta] = useState<M29Kirish | null>(null);
  const [zayavkalar, setZayavkalar] = useState<ProcurementRequest[]>([]);
  const [matXato, setMatXato] = useState<string | null>(null);
  /* Omborchi ko'radigan AYNAN o'sha qoldiq; null - o'qilmadi yoki ombor ruxsati yo'q (0 emas). */
  const [markaziy, setMarkaziy] = useState<Map<string, number> | null>(null);
  const [markaziyNom, setMarkaziyNom] = useState('');
  const [yuk, setYuk] = useState(false);
  const [band, setBand] = useState<string | null>(null);
  /* Ob-havo va muammo saqlangunicha telefonda turadi: hisobotning o'zi navbatga qo'yilmaydi (kech ketgan eski surat yangisini bosib ketardi). */
  const kalit = `qurai:kunlik-qoralama:${kompaniyaId}:${uid ?? 0}:${obyektId}`;
  const [obHavo, setObHavo] = useState('');
  const [muammo, setMuammo] = useState('');
  useEffect(() => { const q = qoralamaOqi(kalit, bugun); setObHavo(q.obHavo); setMuammo(q.muammo); }, [kalit, bugun]);
  const qoralama = (o: string, x: string) => { setObHavo(o); setMuammo(x); try { localStorage.setItem(kalit, JSON.stringify({ kun: bugun, obHavo: o, muammo: x })); } catch { /* xotira yopiq */ } };
  const [jurnal, setJurnal] = useState<Uint8Array | null>(null);
  const [hisobot, setHisobot] = useState<string | null>(null);

  const materialOl = async (): Promise<M29Kirish | null> => {
    if (smeta) return smeta;
    setYuk(true); setMatXato(null);
    try {
      const [r, z] = await Promise.all([m29KirishOl(obyektId, { yengil: true }), sbZayavkalarOl(kompaniyaId, obyektId).catch(() => null)]);
      void markaziyQoldiqOl(kompaniyaId).then(setMarkaziy);
      void Promise.resolve().then(() => omborKontekst()).then((k) => {
        if (k.ok) setMarkaziyNom((k.omborlar ?? []).filter((o) => o.kompaniya_id === kompaniyaId).map((o) => `«${o.nomi}»`).join(', '));
      }).catch(() => undefined);
      setSmeta(r.kirish); if (z?.ok && Array.isArray(z.qatorlar)) setZayavkalar(z.qatorlar);
      if (r.ogoh) setMatXato(r.ogoh);
      return r.kirish;
    } catch (e) { setMatXato(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); return null; } finally { setYuk(false); }
  };
  /* Bugungi hajm: yozilgan fakt; yozilmagan bo'lsa — kiritilayotgan son. */
  const hajmlar = useMemo(() => {
    const h = new Map<number, number>();
    for (const f of m.bugunFakt) h.set(f.qatorId, (h.get(f.qatorId) ?? 0) + f.hajm);
    for (const [id, s] of Object.entries(kiritma)) { const x = songa(s); if (x) h.set(Number(id), (h.get(Number(id)) ?? 0) + x); }
    return h;
  }, [m.bugunFakt, kiritma]);
  const ehtiyoj = useMemo(() => (smeta ? materialEhtiyoji(smeta.smeta, hajmlar, smeta.sklad) : null), [smeta, hajmlar]);
  const faktBor = m.bugunFakt.length > 0;
  const ozOchildi = useRef<number | null>(null);
  useEffect(() => {
    if (!faktBor || ozOchildi.current === obyektId) return;
    ozOchildi.current = obyektId; void materialOl();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faktBor, obyektId]);
  /* Ochiq zayavkalarda hali kelmagan miqdor (null - ochiq zayavka yo'q). */
  const zayavkadagi = (x: MaterialEhtiyoj): number | null => {
    const q = zayavkalar.filter((z) => !['delivered', 'closed', 'cancelled'].includes(z.status) && matKalit(z.itemText, z.unit) === x.kalit);
    return q.length ? r3(q.reduce((a, z) => a + Math.max(0, (z.requestedQty ?? 0) - (z.deliveredQty ?? 0)), 0)) : null;
  };

  /** Zayavkasi yetmaydigan materiallar — bitta bosishda hammasi. */
  const taklif = (ehtiyoj?.materiallar ?? []).flatMap((x) => {
    const miqdor = r3((x.yetmaydi ?? 0) - (zayavkadagi(x) ?? 0));
    return x.yetmaydi != null && x.yetmaydi > 0 && miqdor > 0 ? [{ x, miqdor }] : [];
  });
  const hammasigaZayavka = async () => { for (const q of taklif) if (!(await zayavka(q.x, q.miqdor))) break; };

  const zayavka = async (x: MaterialEhtiyoj, miqdor: number): Promise<boolean> => {
    setBand(x.kalit);
    try {
      const r = await sbZayavkaYoz(kompaniyaId, { obyektId, itemText: x.nom, requestedQty: miqdor, unit: x.birlik ?? undefined, requiredDate: bugun, note: t('Bugungi ishlar smeta normasi bo‘yicha') });
      if (!r.ok) { toast(t('Zayavka yozilmadi.'), 'danger'); return false; }
      const z = await sbZayavkalarOl(kompaniyaId, obyektId);
      const q = z.ok && Array.isArray(z.qatorlar) ? z.qatorlar : [];
      const yangi = q.find((y) => y.id === r.id);
      const yuborildi = yangi ? (await sbZayavkaHolatYoz(kompaniyaId, yangi, 'submitted')).ok : false;
      setZayavkalar(yangi ? q.map((y) => (y.id === yangi.id && yuborildi ? { ...y, status: 'submitted' as const } : y)) : q);
      toast(yuborildi ? t('Zayavka yuborildi.') : t('Zayavka qoralama bo‘lib saqlandi — Ta’minotda yuboring.'), 'ok');
      return true;
    } finally { setBand(null); }
  };

  const muzlatilganIzoh = (material: Array<{ nom: string; birlik: string | null; hajm: number }>) =>
    [obHavo && `Погода: ${obHavo}`, material.length ? `Материалы (расход со склада): ${material.map((x) => `${x.nom} ${x.hajm} ${x.birlik ?? ''}`).join('; ')}` : '', muammo.trim() && `Проблемы: ${muammo.trim()}`].filter(Boolean).join('\n');
  const bugunChiqim = (k: M29Kirish | null) => (k?.sklad ?? []).filter((s) => s.operatsiya === 'rasxod' && s.sana.slice(0, 10) === bugun && s.obyomi != null).map((s) => ({ nom: s.nomi ?? '', birlik: s.birligi, hajm: Number(s.obyomi) }));

  const korish = async () => {
    const k = await materialOl();
    setJurnal(ishJurnaliVaragi({ obyekt: obyektNom, sana: bugun, obHavo, muammo: muammo.trim(), odamlar: m.odam, texnika: m.texnika, ishlar: m.bugunFakt, materiallar: bugunChiqim(k) }));
  };
  const hisobotYoz = async () => {
    setBand('hisobot'); setHisobot(null);
    try {
      const k = await materialOl();
      const bolimlar = kunlikBolimlar({ sana: bugun, fakt: m.bugunFakt, texnika: m.texnikaKun, fotoSoni: null, izoh: muzlatilganIzoh(bugunChiqim(k)) });
      const r = await kunlikHisobotYoz({ kompaniyaId, obyektId, sana: bugun, bolimlar });
      setHisobot(r.ok ? t('Kunlik hisobot saqlandi — u shu sahifadagi «Buyurtmachiga kunlik hisobot» bo‘limida ko‘rinadi.') : funksiyaYoqmi(r) ? t('Server hali yangilanmagan — jurnal varag‘ini ko‘rish ishlaydi.') 
        : r.code === 'TARMOQ' || vaqtinchalikXato(r.code) ? t('Aloqa yo‘q: hisobot saqlanmadi. Ob-havo va muammo telefonda qoldi, aloqa qaytganda shu tugmani yana bosing.') : t(kodMatni(r.code)));
    } finally { setBand(null); }
  };
  const havola = async () => {
    const url = `${window.location.origin}/admin/maydon?tab=bugun&obyekt=${obyektId}`;
    try { await navigator.clipboard.writeText(url); toast(t('Ichki havola nusxalandi.'), 'ok'); } catch { toast(url, 'ok'); }
  };

  return (
    <>
      <section className="rounded-md border border-border p-3" aria-label={t('Bugunga material')}>
        <h3 className="mb-2 text-[16px] font-semibold">{t('Bugunga material')}</h3>
        {!smeta && <button type="button" className={`${katta} w-full`} disabled={yuk} onClick={() => void materialOl()}>{yuk ? t('Yuklanmoqda…') : t('Sklad bilan solishtirish')}</button>}
        {matXato && <p className="text-[12px] text-warn">{matXato}</p>}
        {ehtiyoj && !ehtiyoj.materiallar.length && <p className="text-[13px] text-text-mute">{hajmlar.size ? t('Bugun yozilgan hajm bo‘yicha smeta normasidan material chiqmadi.') : t('Avval bugungi hajmni yozing — kerakli material smeta normasi bo‘yicha chiqadi.')}</p>}
        {zayavkaYoza && taklif.length > 1 && (
          <button type="button" className={`${katta} fz-btn--primary mb-2 w-full`} disabled={band != null} data-testid="zayavka-hammasi" onClick={() => void hammasigaZayavka()}>
            {t('Yetmaydigan {n} ta materialga zayavka yuborish', { n: taklif.length })}
          </button>
        )}
        <ul className="flex flex-col gap-2">
          {ehtiyoj?.materiallar.map((x) => {
            const bor = zayavkadagi(x);
            const qolgan = r3((x.yetmaydi ?? x.kerak) - (bor ?? 0));
            const tugma = qolgan > 0 && zayavkaYoza && (x.yetmaydi == null || x.yetmaydi > 0);
            return (
              <li key={x.kalit} className="rounded-md border border-border p-2 text-[13px]" data-testid="ehtiyoj">
                <div className="font-medium">{x.nom}</div>
                <div className="text-text-mute">{t('kerak')}: {n(x.kerak)} · {t('shu obyektda')}: {n(x.skladda)} {x.birlik ?? ''}</div>
                <div className="text-text-mute" data-testid="ehtiyoj-markaziy">{markaziy == null ? t('Markaziy ombor qoldig‘i sizga ko‘rinmaydi.') : <>{t('markaziy ombor')} {markaziyNom}: {n(markaziy.get(x.kalit) ?? null)} {x.birlik ?? ''}</>}</div>
                {x.yetmaydi != null && x.yetmaydi > 0 && <div className="text-danger">{t('yetmaydi')}: {n(x.yetmaydi)} {x.birlik ?? ''}</div>}
                {x.skladda == null && <div className="text-warn">{t('Skladda bu material bo‘yicha yozuv yo‘q — qoldiq noma’lum.')}</div>}
                {bor != null && <div className={tugma ? 'text-warn' : 'text-ok'}>{tugma ? t('Zayavka bor, lekin faqat') : t('Zayavka allaqachon bor')}: {n(bor)} {x.birlik ?? ''}</div>}
                {tugma && <button type="button" className={`${katta} mt-1 w-full`} disabled={band != null} onClick={() => void zayavka(x, qolgan)}>{t('Zayavka yuborish')}: {n(qolgan)} {x.birlik ?? ''}</button>}
              </li>
            );
          })}
        </ul>
        {!!ehtiyoj?.normasiz && <p className="mt-1 text-[12px] text-text-mute">{t('{n} ta resursda norma yo‘q — hisobga kirmadi.', { n: ehtiyoj.normasiz })}</p>}
      </section>
      <YagonaQoldiqBolimi kompaniyaId={kompaniyaId} obyektlar={[{ id: obyektId, nom: obyektNom }]} obyektId={obyektId} />
      <section className="rounded-md border border-border p-3" aria-label={t('Kunlik hisobot va jurnal')}>
        <details>
        <summary className="min-h-[48px] cursor-pointer py-3 text-[16px] font-semibold">{t('Kunlik hisobot va jurnal')}</summary>
        <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={t('Ob-havo')}>
          {OB_HAVO.map((o) => <button key={o} type="button" role="radio" aria-checked={obHavo === o} className={`${katta} ${obHavo === o ? 'fz-btn--primary' : ''}`} onClick={() => qoralama(obHavo === o ? '' : o, muammo)}>{t(o)}</button>)}
        </div>
        <textarea className={`${inp} mt-2 min-h-[72px]`} value={muammo} maxLength={800} onChange={(e) => qoralama(obHavo, e.target.value)} aria-label={t('Muammolar')} placeholder={t('Muammo bo‘lsa yozing (ixtiyoriy)')} />
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <button type="button" className={katta} onClick={() => void korish()}>{t('Jurnal varag‘ini ko‘rish')}</button>
          <button type="button" className={`${katta} fz-btn--primary`} disabled={band != null} onClick={() => void hisobotYoz()}>{t('Kunlik hisobotni saqlash')}</button>
          <button type="button" className={katta} onClick={() => void havola()}><Link2 size={16} aria-hidden="true" />{t('Ichki havola')}</button>
        </div>
        {hisobot && <p role="status" className="mt-2 text-[13px]">{hisobot}</p>}
        <p className="mt-2 text-[11px] text-text-mute">{t('Hujjat tashqariga yuborilmaydi: ko‘rish bepul, yuklab olish bu yerda yo‘q (narx kaliti belgilanmagan).')}</p>
        </details>
      </section>
      {jurnal && <BepulKorish bytes={jurnal} sarlavha={t('Umumiy ish jurnali')} onClose={() => setJurnal(null)} />}
    </>
  );
}
