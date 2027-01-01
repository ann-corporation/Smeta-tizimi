/**
 * TexnikaHujjat.tsx — texnika va transport hujjatlari («Hujjat shablonlari» ichida):
 *   «Путевой лист» (mashina + kun) · «Рапорт о работе строительной машины» (mashina + davr) · «Ведомость расхода ГСМ» (davr).
 * Manba — saqlangan reyslar (t2_tr_*). Narx va xarajatga yozish YO'Q (egasi qarori kerak). Noma'lum qiymat bo'sh va «to'ldirilmagan» ro'yxatida.
 * Bir marta kiritish: tashkilot, mashina, haydovchi, buyurtmachi reestrdan o'zi to'ladi, manba ko'rsatiladi, «o'zgartirish mumkin».
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { texnikaMalumotOl, type TexnikaMalumot } from '../../api/t2-texnika-hujjat';
import { useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { gsmTuz, MASHINA_TURI_NOMI, putevoyTuz, raportTuz, sanaRu, type GsmModel, type PutevoyModel, type RaportModel, type Yetishmaydi } from '../../lib/texnika-hujjat/hisob';
import { Bolim } from './tomon-ui';
import { inp, tugmaAsosiy } from './tomon-yordam';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

export type TexnikaTuri = 'putevoy' | 'raport' | 'gsm';
export const TEXNIKA_TURLARI: readonly TexnikaTuri[] = ['putevoy', 'raport', 'gsm'];
export const TEXNIKA_NOMI: Record<TexnikaTuri, string> = { putevoy: 'Yo‘l varag‘i (Путевой лист)', raport: 'Mashina ish soati raporti (Рапорт)', gsm: 'Yoqilg‘i sarfi qaydnomasi (ГСМ)' };
export const texnikaTurimi = (v: string): v is TexnikaTuri => (TEXNIKA_TURLARI as readonly string[]).includes(v);

/**
 * Token kaliti: mavjud hujjat kalitlari ichida mashina/yoqilg'i hujjatiga mos kelmaydi (M-29 — ombor materiali, NARYAD — brigada).
 * Yangi kalit va narx — egasi qarori; qaror bo'lguncha yuklab olish o'chiq (tokensiz berilmaydi). Qaror kelsa — shu yerga kalit yoziladi.
 */
export const TEXNIKA_TOKEN_KODI: Readonly<Record<TexnikaTuri, string | null>> = { putevoy: null, raport: null, gsm: null };

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));
const Y = () => <span className="ml-1 rounded bg-danger/15 px-1 text-[11px] font-normal text-danger" data-testid="toldirilmagan">{t('to‘ldirilmagan')}</span>;

/* ───────── Sof ko'rinish ───────── */
type Ust = ReadonlyArray<{ k: string; nom: string; son?: boolean }>;
function Jadval({ ustunlar, qatorlar, jami, nomi }: { ustunlar: Ust; qatorlar: ReadonlyArray<Record<string, string | number | null>>; jami?: Record<string, string | number | null> | null; nomi: string }) {
  const hujayra = (v: string | number | null | undefined) => (typeof v === 'number' ? fmt(v) : v == null || v === '' ? '—' : v);
  return (
    <div className="overflow-x-auto rounded border border-border" role="region" aria-label={nomi} tabIndex={0}>
      <table className="w-full min-w-[640px] border-collapse text-xs" data-testid="texnika-jadval">
        <thead><tr className="bg-surface-2">{ustunlar.map((u) => <th key={u.k} className={`border-b border-border px-1.5 py-1 font-semibold ${u.son ? 'text-right' : 'text-left'}`}>{u.nom}</th>)}</tr></thead>
        <tbody>
          {qatorlar.map((q, i) => (
            <tr key={i} className="border-b border-border/60" data-testid="texnika-qator">{ustunlar.map((u) => <td key={u.k} className={`px-1.5 py-1 align-top ${u.son ? 'text-right tabular-nums' : ''}`} data-k={u.k}>{hujayra(q[u.k])}</td>)}</tr>))}
          {!qatorlar.length && <tr><td className="px-1.5 py-2 text-text-dim" colSpan={ustunlar.length}>{t('Ma’lumot yo‘q.')}</td></tr>}
          {jami && <tr className="bg-surface-2 font-semibold" data-testid="texnika-jami">{ustunlar.map((u) => <td key={u.k} className={`px-1.5 py-1 ${u.son ? 'text-right tabular-nums' : ''}`} data-k={u.k}>{hujayra(jami[u.k])}</td>)}</tr>}
        </tbody>
      </table>
    </div>
  );
}

const PUT_UST: Ust = [{ k: 'reys', nom: 'Рейс' }, { k: 'marshrut', nom: 'Маршрут' }, { k: 'chiqish', nom: 'Выезд' }, { k: 'qaytish', nom: 'Возвращение' },
  { k: 'kmBoshi', nom: 'Спидометр, выезд', son: true }, { k: 'kmOxiri', nom: 'Спидометр, возвр.', son: true }, { k: 'km', nom: 'Пробег, км', son: true }, { k: 'quyildi', nom: 'Заправлено, л', son: true },
  { k: 'norma', nom: 'По норме, л', son: true }, { k: 'fakt', nom: 'Факт, л', son: true }, { k: 'farq', nom: 'Откл., л', son: true }];
const RAP_UST: Ust = [{ k: 'sana', nom: 'Дата' }, { k: 'motoBoshi', nom: 'Моточасы, начало', son: true }, { k: 'motoOxiri', nom: 'Моточасы, конец', son: true }, { k: 'soat', nom: 'Отработано, ч', son: true },
  { k: 'obyekt', nom: 'Объект' }, { k: 'ishTuri', nom: 'Вид работ' }, { k: 'tokhtash', nom: 'Простой, мин', son: true }, { k: 'belgi', nom: 'Примечание' }];
const GSM_UST: Ust = [{ k: 'nom', nom: 'Машина' }, { k: 'raqam', nom: 'Гос. номер' }, { k: 'norma100km', nom: 'Норма л/100 км', son: true }, { k: 'normaMotosoat', nom: 'Норма л/мч', son: true }, { k: 'reyslarSoni', nom: 'Рейсов', son: true },
  { k: 'km', nom: 'Пробег, км', son: true }, { k: 'soat', nom: 'Часы работы', son: true }, { k: 'quyildi', nom: 'Заправлено, л', son: true }, { k: 'norma', nom: 'По норме, л', son: true }, { k: 'fakt', nom: 'Факт, л', son: true }, { k: 'farq', nom: 'Откл., л', son: true }, { k: 'belgi', nom: 'Примечание' }];

export function YetishmaydiRoyxat({ y }: { y: readonly Yetishmaydi[] }) {
  if (!y.length) return null;
  return (
    <section aria-label={t('To‘ldirilmagan')} className="rounded border border-danger/40 p-2" data-testid="yetishmaydi">
      <div className="text-xs font-semibold text-danger">{t('To‘ldirilmagan')} ({y.length})</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-danger">{y.map((x, i) => <li key={i}>{x.nom}: {x.sabab}</li>)}</ul>
    </section>
  );
}

export function PutevoyKorinish({ m }: { m: PutevoyModel }) {
  return (
    <div className="space-y-2" data-testid="putevoy-korinish">
      <Jadval nomi="Путевой лист" ustunlar={PUT_UST} qatorlar={m.qatorlar} jami={{ reys: 'Итого', ...m.jami }} />
      <p className="text-[11px] text-text-dim">{t('Sana')}: {sanaRu(m.sana) ?? '—'} · {t('Haydovchi')}: {m.haydovchi ?? '—'}{m.haydovchiManba ? ` (${t(m.haydovchiManba === 'reys' ? 'reysdan' : 'mashinaga biriktirilgan')})` : ''}
        {m.moto.soat != null ? ` · ${t('Ish soati')}: ${fmt(m.moto.soat)}` : ''}
        {m.tushirilgan > 0 ? ` · ${t('Hujjatga kirmagan reyslar (reja/bekor)')}: ${m.tushirilgan}` : ''}</p>
      <p className="text-[11px] text-text-dim">{t('Spidometr')}: {fmt(m.odometr.chiqishda)} / {fmt(m.odometr.qaytishda)} · {t('Bak qoldig‘i, l')}: {fmt(m.qoldiq.chiqishda)} / {fmt(m.qoldiq.qaytishda)}</p>
    </div>
  );
}
export function RaportKorinish({ m }: { m: RaportModel }) {
  return (
    <div className="space-y-2" data-testid="raport-korinish">
      <Jadval nomi="Рапорт" ustunlar={RAP_UST} qatorlar={m.qatorlar} jami={{ sana: 'Итого', soat: m.jami.soat, tokhtash: m.jami.tokhtash }} />
      {m.tushirilgan > 0 && <p className="text-[11px] text-text-dim">{t('Hujjatga kirmagan reyslar (reja/bekor)')}: {m.tushirilgan}</p>}
    </div>
  );
}
export function GsmKorinish({ m }: { m: GsmModel }) {
  return (
    <div className="space-y-3" data-testid="gsm-korinish">
      {!m.guruhlar.length && <p className="text-xs text-text-dim">{t('Ma’lumot yo‘q.')}</p>}
      {m.guruhlar.map((g) => (
        <section key={g.yoqilgi} aria-label={g.nom} className="space-y-1">
          <div className="text-xs font-semibold">{g.nom}</div>
          <Jadval nomi={g.nom} ustunlar={GSM_UST} qatorlar={g.qatorlar} jami={{ nom: `Итого: ${g.nom.toLowerCase()}`, ...g.jami }} />
        </section>))}
      {m.tushirilgan > 0 && <p className="text-[11px] text-text-dim">{t('Hujjatga kirmagan reyslar (reja/bekor)')}: {m.tushirilgan}</p>}
    </div>
  );
}

/* ───────── Konteyner ───────── */
type Manba = 'reestr' | 'kompaniya';

function Maydon({ nom, qiymat, auto, manba, ozgar, kerak = true }: { nom: string; qiymat: string; auto: boolean; manba: Manba; ozgar: (v: string) => void; kerak?: boolean }) {
  return (
    <label className="text-xs text-text-dim">{nom}{kerak && !qiymat.trim() && <Y />}
      <input className={`${inp} mt-1 block w-full`} value={qiymat} onChange={(e) => ozgar(e.target.value)} />
      {auto && qiymat.trim() && <span className="mt-0.5 block text-[11px] text-text-dim">{manba === 'reestr' ? t('transport reestridan') : t('kompaniya profilidan')} · {t('o‘zgartirish mumkin')}</span>}
    </label>
  );
}

export function TexnikaHujjat({ kompaniyaId, kompaniyaNom, tur, tanlov, mashinaId: boshMashina }: { kompaniyaId: number; kompaniyaNom: string | null; tur: TexnikaTuri; tanlov: ReactNode; /** Boshqa ekrandan tanlab kelingan mashina. */ mashinaId?: number | null }) {
  const bugun = bugunToshkent();
  const [dan, setDan] = useState(bugun.slice(0, 8) + '01');
  const [gacha, setGacha] = useState(bugun);
  const [sana, setSana] = useState(bugun);
  const [malumot, setMalumot] = useState<TexnikaMalumot | null>(null);
  const [xato, setXato] = useState('');
  const [mashinaId, setMashinaId] = useState<number | null>(boshMashina ?? null);
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [oz, setOz] = useState<Record<string, string>>({});
  const [ishTuri, setIshTuri] = useState<Record<string, string>>({});
  const [qoldiq, setQoldiq] = useState('');
  const [band, setBand] = useState(false);
  const [xabar, setXabar] = useState('');
  const [nomlar] = useHujjatTomonlari(kompaniyaId, obyektId);

  const d1 = tur === 'putevoy' ? sana : dan;
  const d2 = tur === 'putevoy' ? sana : gacha;
  useEffect(() => { let b = false; void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => { if (!b && r.ok && Array.isArray(r.qatorlar)) setObyektlar(r.qatorlar.map((o) => ({ id: o.id, nom: o.nom }))); }); return () => { b = true; }; }, [kompaniyaId]);
  useEffect(() => {
    let b = false; setMalumot(null); setXato('');
    void texnikaMalumotOl(kompaniyaId, d1, d2).then((r) => { if (b) return; if (r.ok) setMalumot(r); else setXato(r.error); }).catch(() => { if (!b) setXato(t('Ma’lumotni yuklab bo‘lmadi.')); });
    return () => { b = true; };
  }, [kompaniyaId, d1, d2]);

  const mashinalar = malumot?.mashinalar ?? [];
  const faolMashinaId = mashinaId ?? (malumot ? malumot.reyslar.find((r) => mashinalar.some((m) => m.id === r.mashina_id))?.mashina_id ?? null : null);
  const mashina = mashinalar.find((m) => m.id === faolMashinaId) ?? null;
  const haydovchi = malumot && mashina?.haydovchi_id != null ? malumot.haydovchilar.find((h) => h.id === mashina.haydovchi_id)?.ism ?? '' : '';
  const kalit = (k: string) => `${k}:${faolMashinaId ?? ''}`;
  const qiy = (k: string, auto: string) => oz[kalit(k)] ?? auto;
  const avtoMi = (k: string) => oz[kalit(k)] === undefined;

  const reysM = useMemo(() => (malumot && faolMashinaId != null ? malumot.reyslar.filter((r) => r.mashina_id === faolMashinaId) : []), [malumot, faolMashinaId]);
  const qoldiqSon = qoldiq.trim() === '' ? null : Number(qoldiq.replace(',', '.').replace(/\s/g, ''));
  const model = useMemo(() => {
    if (!malumot) return null;
    const obyektNomi = (id: number) => obyektlar.find((o) => o.id === id)?.nom ?? null;
    if (tur === 'putevoy') return putevoyTuz({ sana, mashina, haydovchilar: malumot.haydovchilar, reyslar: reysM, bekatlar: malumot.bekatlar, qoldiqChiqishda: qoldiqSon != null && Number.isFinite(qoldiqSon) ? qoldiqSon : null });
    if (tur === 'raport') return raportTuz({ dan, gacha, mashina, reyslar: reysM, bekatlar: malumot.bekatlar, obyektNomi, ishTuri });
    return gsmTuz({ dan, gacha, mashinalar: malumot.mashinalar, reyslar: malumot.reyslar });
  }, [malumot, tur, sana, dan, gacha, mashina, reysM, qoldiqSon, ishTuri, obyektlar]);

  const tashkilot = qiy('tashkilot', kompaniyaNom ?? '');
  const zakazchik = qiy('zakazchik', nomlar.zakazchik ?? '');
  const meta = {
    tashkilot, zakazchik, obyekt: obyektlar.find((o) => o.id === obyektId)?.nom ?? null,
    mashinaNomi: qiy('mashinaNomi', mashina?.nomi ?? ''), mashinaRaqam: qiy('mashinaRaqam', mashina?.davlat_raqami ?? ''),
    mashinaTuri: qiy('mashinaTuri', mashina?.turi ? MASHINA_TURI_NOMI[mashina.turi] ?? '' : ''),
    mashinaKod: mashina?.turi ?? null,
    haydovchi: qiy('haydovchi', model && 'haydovchi' in model && model.haydovchi ? model.haydovchi : haydovchi),
    smena: qiy('smena', ''), raqam: qiy('raqam', ''), dan, gacha,
  };
  const token = TEXNIKA_TOKEN_KODI[tur];

  const yukla = async () => {
    if (!model || !token) return;
    setBand(true); setXabar('');
    try {
      const { putevoyYoz, raportYoz, gsmYoz } = await import('../../lib/texnika-hujjat/eksport');
      const { downloadBlob } = await import('../../lib/construction-document-control/export/download-helper');
      const r = tur === 'putevoy' ? putevoyYoz(model as PutevoyModel, meta) : tur === 'raport' ? raportYoz(model as RaportModel, meta) : gsmYoz(model as GsmModel, meta);
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes: r.bytes, hujjat: token, disk: diskJoy({ tur: 'hujjat_aylanish', kompaniyaId, qism: `-`, qismNom: ` `.trim(), faylNomi: r.faylNomi }), sabab: `${tur} · ${d1} · ${d2}` }, () => downloadBlob(r.bytes, r.faylNomi));
      setXabar(tk.xabar);
    } finally { setBand(false); }
  };

  return (
    <Bolim sarlavha={t('Hujjat shablonlari')}>
      <p className="mb-2 text-xs text-text-dim">{t('Hujjat saqlangan reyslardan tuziladi: kiritilmagan qiymat bo‘sh qoladi va ro‘yxatda ko‘rsatiladi; narx va xarajat yo‘q.')}</p>
      <div className="grid gap-2 md:grid-cols-4">
        {tanlov}
        {tur === 'putevoy'
          ? <label className="text-xs text-text-dim">{t('Sana')}<input type="date" className={`${inp} mt-1 block w-full`} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
          : <>
            <label className="text-xs text-text-dim">{t('Davr: dan')}<input type="date" className={`${inp} mt-1 block w-full`} value={dan} onChange={(e) => setDan(e.target.value)} /></label>
            <label className="text-xs text-text-dim">{t('Davr: gacha')}<input type="date" className={`${inp} mt-1 block w-full`} value={gacha} onChange={(e) => setGacha(e.target.value)} /></label></>}
        {tur !== 'gsm' && <label className="text-xs text-text-dim">{t('Mashina')}{faolMashinaId == null && <Y />}
          <select className={`${inp} mt-1 block w-full`} value={faolMashinaId ?? ''} onChange={(e) => setMashinaId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— mashinani tanlang —')}</option>{mashinalar.map((m) => <option key={m.id} value={m.id}>{m.nomi}{m.davlat_raqami ? ` · ${m.davlat_raqami}` : ''}</option>)}</select></label>}
        {tur === 'raport' && <label className="text-xs text-text-dim">{t('Obyekt (buyurtmachi uchun)')}
          <select className={`${inp} mt-1 block w-full`} value={obyektId ?? ''} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— tanlang —')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select></label>}
        <Maydon nom={t('Tashkilot')} qiymat={tashkilot} auto={avtoMi('tashkilot')} manba="kompaniya" ozgar={(v) => setOz((x) => ({ ...x, [kalit('tashkilot')]: v }))} />
        {tur !== 'gsm' && <>
          <Maydon nom={t('Mashina nomi')} qiymat={meta.mashinaNomi} auto={avtoMi('mashinaNomi')} manba="reestr" ozgar={(v) => setOz((x) => ({ ...x, [kalit('mashinaNomi')]: v }))} />
          <Maydon nom={t('Davlat raqami')} qiymat={meta.mashinaRaqam} auto={avtoMi('mashinaRaqam')} manba="reestr" ozgar={(v) => setOz((x) => ({ ...x, [kalit('mashinaRaqam')]: v }))} />
          <Maydon nom={t('Haydovchi (mashinist)')} qiymat={meta.haydovchi} auto={avtoMi('haydovchi')} manba="reestr" ozgar={(v) => setOz((x) => ({ ...x, [kalit('haydovchi')]: v }))} /></>}
        {tur === 'raport' && <Maydon nom={t('Buyurtmachi')} qiymat={zakazchik} auto={avtoMi('zakazchik')} manba="reestr" kerak={false} ozgar={(v) => setOz((x) => ({ ...x, [kalit('zakazchik')]: v }))} />}
        {tur === 'putevoy' && <>
          <Maydon nom={t('Smena')} qiymat={meta.smena} auto={false} manba="reestr" kerak={false} ozgar={(v) => setOz((x) => ({ ...x, [kalit('smena')]: v }))} />
          <label className="text-xs text-text-dim">{t('Chiqishdagi bak qoldig‘i, l')}{qoldiqSon == null && <Y />}
            <input className={`${inp} mt-1 block w-full`} inputMode="decimal" value={qoldiq} onChange={(e) => setQoldiq(e.target.value)} /></label></>}
        <Maydon nom={t('Hujjat raqami')} qiymat={meta.raqam} auto={false} manba="reestr" kerak={false} ozgar={(v) => setOz((x) => ({ ...x, [kalit('raqam')]: v }))} />
      </div>

      <div className="mt-3 space-y-2">
        {xato && <p className="text-sm text-danger" role="alert">{xato}</p>}
        {!malumot && !xato && <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>}
        {tur === 'raport' && model && (model as RaportModel).qatorlar.length > 0 && (
          <div className="space-y-1 rounded border border-border p-2">
            <div className="text-xs font-semibold">{t('Ish turi (kun bo‘yicha)')}</div>
            {(model as RaportModel).qatorlar.map((q) => (
              <label key={q.sana} className="flex flex-col gap-1 text-xs text-text-dim md:flex-row md:items-center">{sanaRu(q.sana)}
                <input className={`${inp} block w-full md:max-w-md`} value={ishTuri[q.sana] ?? ''} onChange={(e) => setIshTuri((x) => ({ ...x, [q.sana]: e.target.value }))} aria-label={`${t('Ish turi')} ${sanaRu(q.sana)}`} /></label>))}
          </div>)}
        {model && tur === 'putevoy' && <PutevoyKorinish m={model as PutevoyModel} />}
        {model && tur === 'raport' && <RaportKorinish m={model as RaportModel} />}
        {model && tur === 'gsm' && <GsmKorinish m={model as GsmModel} />}
        {model && <YetishmaydiRoyxat y={(model as { yetishmaydi: Yetishmaydi[] }).yetishmaydi} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={tugmaAsosiy} disabled={!model || !token || band} onClick={() => void yukla()}>{t('Hujjatni yuklab olish (.xlsx)')}</button>
        {!token && <span className="text-xs text-text-dim" data-testid="token-kutilmoqda">{t('Yuklab olish: token kaliti va narxi egasi qarorini kutmoqda.')}</span>}
        {xabar && <span className="text-xs text-text-dim">{xabar}</span>}
      </div>
    </Bolim>
  );
}
