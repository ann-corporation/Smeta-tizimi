/**
 * EkspertizaRaundi.tsx — /admin/hujjat-aylanish «Ekspertiza» bo'limi: topshirildi → izohlar → javob → tuzatilgan varaq → xulosa, muddat bilan bitta joyda.
 * Yangi modul emas: raund — hujjat zanjiri, izohni boshqa kompaniyaga berish — murojaat, tuzatilgan varaq — chizma revizyasi, xulosa — hujjat reyestri.
 * Holat, raund va muddatni baza hisoblaydi; bu yerda har holat uchun bitta keyingi qadam ko'rsatiladi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { matnSora, tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { DataTable, DateText, ErrorState, LoadingState, StatusBadge, type HolatTusi } from '../../umumiy/ui/tizim';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { sbT2ObyektlarOlKomp, yangiOperationId, type T2Obyekt } from '../../api/supabase';
import { zakazchikObyektlarOl, type Aloqa } from '../../api/t2-tomon';
import { kompaniyaAzolariOl, type KompaniyaAzo } from '../../api/t2-men';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { ekspertizaAmali, ekspertizaOl, ekspertizaSaqla, ekspertizalarOl, type Ekspertiza, type EkspertizaKirish, type EkspertizaTafsilot, type EkspertizaYur as Yur, type FaylYukla } from '../../api/t2-hujjat-aylanish';
import { EKSPERTIZA_HOLAT_NOMI, JAVOB_BOSHI, MUDDAT_NOMI, javobBoshliq, javobJadvali, type EkspertizaHolat } from '../../lib/hujjat-aylanish/ekspertiza';
import { bugunToshkent } from '../../lib/aosr-sana';
import { ChopOyna } from '../loyihachi/ChopOyna';
import { EkspertizaIzohlar, IzohKiritish } from './EkspertizaIzohlar';
import { Bolim } from './tomon-ui';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';

const TUS: Record<EkspertizaHolat, HolatTusi> = { tayyorlanmoqda: 'draft', topshirildi: 'progress', izoh: 'late', ijobiy: 'done', salbiy: 'late', bekor: 'draft' };
const BOSQICH_NOMI: Record<Ekspertiza['bosqich'], string> = { PD: 'PD — loyiha hujjati', RD: 'RD — ishchi hujjat', smeta: 'Smeta', boshqa: 'Boshqa' };
const REESTR_SABAB: Record<string, string> = {
  TUZATING: 'Obyekt ruxsatlari reestridagi oldingi yozuvni ham tuzating',
  ROL_RUXSATSIZ: 'Obyekt ruxsatlari reestriga yozilmadi: bunga direktor, PTO yoki admin ruxsati kerak',
};

function Holat({ e }: { e: Ekspertiza }) {
  return <StatusBadge tone={e.kechikkan ? 'late' : TUS[e.holat]}>{t(EKSPERTIZA_HOLAT_NOMI[e.holat])}{e.kechikkan ? ` · ${t('muddat o‘tgan')}` : ''}</StatusBadge>;
}

/* ───────────── Yaratish / tahrir ───────────── */
function Forma({ kompaniyaId, aloqalar, mavjud, tayyor, yop }: { kompaniyaId: number; aloqalar: Aloqa[]; mavjud: Ekspertiza | null; tayyor: (id: number) => void; yop: () => void }) {
  const [f, setF] = useState<EkspertizaKirish>(() => ({
    obyektId: mavjud?.obyekt_id ?? null, nom: mavjud?.nom ?? '', bosqich: mavjud?.bosqich ?? 'PD', tashkilot: mavjud?.tashkilot ?? '', tashkilotKompaniyaId: mavjud?.tashkilot_kompaniya_id ?? null,
    arizaRaqam: mavjud?.ariza_raqam ?? '', rejaSana: mavjud?.reja_sana ?? '', masulId: mavjud?.masul_id ?? null, izoh: mavjud?.izoh ?? '',
    ...(mavjud && (mavjud.holat === 'topshirildi' || mavjud.holat === 'izoh') ? { joriyMuddat: mavjud.muddat ?? '' } : {}),
  }));
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [azolar, setAzolar] = useState<KompaniyaAzo[]>([]);
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  useEffect(() => {
    let bekor = false;
    void Promise.all([sbT2ObyektlarOlKomp(kompaniyaId), zakazchikObyektlarOl(kompaniyaId)]).then(([oz, ochiq]) => {
      if (bekor) return;
      const m = new Map<number, string>();
      for (const o of (oz.ok ? oz.qatorlar ?? [] : []) as T2Obyekt[]) m.set(o.id, o.nom);
      for (const o of ochiq.ok ? ochiq.natija : []) if (!m.has(o.obyekt_id)) m.set(o.obyekt_id, `${o.obyekt_nom} (${o.qarshi_nom})`);
      setObyektlar([...m].map(([id, nom]) => ({ id, nom })));
    });
    kompaniyaAzolariOl(kompaniyaId).then((r) => { if (!bekor) setAzolar(r.filter((a) => a.holat === 'faol')); }).catch(() => { /* mas'ul ixtiyoriy: ro'yxat olinmasa forma ishlayveradi */ });
    return () => { bekor = true; };
  }, [kompaniyaId]);
  const faol = aloqalar.filter((a) => a.holat === 'faol' && a.qarshi_kompaniya_id != null);
  const qulf = (mavjud?.raund ?? 0) > 0;
  const ol = (p: Partial<EkspertizaKirish>) => setF((x) => ({ ...x, ...p }));
  const saqla = async () => {
    setBand(true);
    const r = await ekspertizaSaqla(kompaniyaId, f, op.current, mavjud ?? undefined);
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Saqlandi'), 'ok'); tayyor(r.natija.id);
  };
  return (
    <div className="grid gap-2 rounded border border-border p-3 md:grid-cols-3" data-testid="ekspertiza-forma">
      <label className="text-xs text-text-dim">{t('Obyekt')}
        <select className={`${inp} mt-1 block w-full`} disabled={!!mavjud} value={f.obyektId ?? ''} onChange={(e) => ol({ obyektId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{t('— tanlang —')}</option><ObyektOptionlari obyektlar={obyektlar} /></select></label>
      <label className="text-xs text-text-dim">{t('Nima topshiriladi')}
        <input className={`${inp} mt-1 block w-full`} maxLength={160} value={f.nom} placeholder={t('Masalan: 1-navbat loyiha hujjati')} onChange={(e) => ol({ nom: e.target.value })} /></label>
      <label className="text-xs text-text-dim">{t('Bosqich')}
        <select className={`${inp} mt-1 block w-full`} value={f.bosqich} onChange={(e) => ol({ bosqich: e.target.value })}>{Object.entries(BOSQICH_NOMI).map(([k, n]) => <option key={k} value={k}>{t(n)}</option>)}</select></label>
      <label className="text-xs text-text-dim">{t('Ekspertiza tashkiloti')}
        <input className={`${inp} mt-1 block w-full`} maxLength={160} disabled={qulf || f.tashkilotKompaniyaId != null} value={f.tashkilot} onChange={(e) => ol({ tashkilot: e.target.value })} /></label>
      {faol.length > 0 && <label className="text-xs text-text-dim">{t('Tashkilot QURAI da bo‘lsa')}
        <select className={`${inp} mt-1 block w-full`} disabled={qulf} value={f.tashkilotKompaniyaId ?? ''} onChange={(e) => {
          const a = faol.find((x) => x.qarshi_kompaniya_id === Number(e.target.value)); ol({ tashkilotKompaniyaId: a?.qarshi_kompaniya_id ?? null, tashkilot: a?.qarshi_nom ?? '' });
        }}><option value="">{t('— yo‘q, natijani o‘zim yozaman —')}</option>{faol.map((a) => <option key={a.id} value={a.qarshi_kompaniya_id ?? ''}>{a.qarshi_nom}</option>)}</select></label>}
      <label className="text-xs text-text-dim">{t('Ariza raqami')}<input className={`${inp} mt-1 block w-full`} maxLength={60} value={f.arizaRaqam} onChange={(e) => ol({ arizaRaqam: e.target.value })} /></label>
      <label className="text-xs text-text-dim">{t('Topshirish rejasi')}<input type="date" className={`${inp} mt-1 block w-full`} value={f.rejaSana} onChange={(e) => ol({ rejaSana: e.target.value })} /></label>
      {mavjud && f.joriyMuddat !== undefined && <label className="text-xs text-text-dim">{t(MUDDAT_NOMI[mavjud.holat] ?? 'Muddat')}<input type="date" className={`${inp} mt-1 block w-full`} value={f.joriyMuddat} onChange={(e) => ol({ joriyMuddat: e.target.value })} /></label>}
      {azolar.length > 0 && <label className="text-xs text-text-dim">{t('Mas’ul (muddat eslatmasi shu odamga boradi)')}
        <select className={`${inp} mt-1 block w-full`} value={f.masulId ?? ''} onChange={(e) => ol({ masulId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{t('Men')}</option>{azolar.map((a) => <option key={a.azolik_id} value={a.foydalanuvchi_id}>{a.ism || a.login}</option>)}</select></label>}
      <div className="flex items-end gap-2 md:col-span-3">
        <button type="button" className={tugmaAsosiy} disabled={band || !f.obyektId || f.nom.trim().length < 3 || f.tashkilot.trim().length < 2} onClick={() => void saqla()}>{t('Saqlash')}</button>
        <button type="button" className={tugma} onClick={yop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}

/* ───────────── Keyingi qadam ───────────── */

function Topshirish({ d, yur, band }: { d: EkspertizaTafsilot; yur: Yur; band: boolean }) {
  const [sana, setSana] = useState(bugunToshkent());
  const [muddat, setMuddat] = useState('');
  const e = d.ekspertiza;
  const yubor = async () => {
    let ochiq = false;
    if (e.ochiq_soni > 0) {
      ochiq = await tasdiqSora({ matn: t('{n} ta izohga javob yozilmagan. Shunday topshirilsinmi?', { n: String(e.ochiq_soni) }) });
      if (!ochiq) return;
    }
    await yur('topshirildi', { sana, muddat: muddat || null, ochiq_bilan: ochiq }, t('Topshirildi deb yozildi'));
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs text-text-dim">{t('Topshirilgan sana')}<input type="date" className={`${inp} mt-1 block`} max={bugunToshkent()} value={sana} onChange={(x) => setSana(x.target.value)} /></label>
      <label className="text-xs text-text-dim">{t('Ko‘rib chiqish muddati')}<input type="date" className={`${inp} mt-1 block`} min={sana} value={muddat} onChange={(x) => setMuddat(x.target.value)} /></label>
      <button type="button" className={tugmaAsosiy} disabled={band || !sana} onClick={() => void yubor()}>{e.raund > 0 ? t('Qayta topshirildi') : e.tashkilot_kompaniya_id ? t('Ekspertizaga yuborish') : t('Topshirildi')}</button>
    </div>
  );
}

function Xulosa({ kompaniyaId, e, yur, band, faylYukla }: { kompaniyaId: number; e: Ekspertiza; yur: Yur; band: boolean; faylYukla: FaylYukla }) {
  const tayyor = e.zanjir_id != null; // natijani tashkilotning o'zi chiqargan: faqat raqam, sana va fayl yoziladi
  const [natija, setNatija] = useState<'ijobiy' | 'salbiy'>(e.holat === 'salbiy' ? 'salbiy' : 'ijobiy');
  const [raqam, setRaqam] = useState(e.xulosa_raqam ?? '');
  const [sana, setSana] = useState(e.xulosa_sana ?? bugunToshkent());
  const [muddat, setMuddat] = useState('');
  const [fayl, setFayl] = useState<File | null>(null);
  const [reestrga, setReestrga] = useState(e.obyekt_ozimniki);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const saqla = async () => {
    if (natija === 'ijobiy' && e.ochiq_soni > 0 && !(await tasdiqSora({ matn: t('{n} ta izoh javobsiz qoladi. Ijobiy xulosa yozilsinmi?', { n: String(e.ochiq_soni) }) }))) return;
    setYuklanmoqda(true);
    const doc = await faylYukla(kompaniyaId, fayl, 'ekspertiza_xulosa');
    setYuklanmoqda(false);
    if (doc === 'xato') return;
    const r = await yur('xulosa', { natija, raqam, sana, muddat: muddat || null, document_id: doc, reestrga: natija === 'ijobiy' && reestrga && e.obyekt_ozimniki }, t('Xulosa yozildi'));
    if (r?.reestr && r.reestr !== 'yozildi') toast(t(REESTR_SABAB[r.reestr] ?? 'Obyekt ruxsatlari reestriga yozilmadi'), 'danger');
  };
  return (
    <div className="flex flex-wrap items-end gap-2" data-testid="ekspertiza-xulosa">
      {!tayyor && <label className="text-xs text-text-dim">{t('Xulosa')}
        <select className={`${inp} mt-1 block`} value={natija} onChange={(x) => setNatija(x.target.value as 'ijobiy' | 'salbiy')}><option value="ijobiy">{t('Ijobiy xulosa')}</option><option value="salbiy">{t('Salbiy xulosa')}</option></select></label>}
      <label className="text-xs text-text-dim">{t('Xulosa raqami')}<input className={`${inp} mt-1 block`} maxLength={60} value={raqam} onChange={(x) => setRaqam(x.target.value)} /></label>
      <label className="text-xs text-text-dim">{t('Xulosa sanasi')}<input type="date" className={`${inp} mt-1 block`} max={bugunToshkent()} value={sana} onChange={(x) => setSana(x.target.value)} /></label>
      <label className="text-xs text-text-dim">{t('Xulosa fayli')}<input type="file" className="mt-1 block text-xs" onChange={(x) => setFayl(x.target.files?.[0] ?? null)} /></label>
      {natija === 'ijobiy' && e.obyekt_ozimniki && <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={reestrga} onChange={(x) => setReestrga(x.target.checked)} />{t('Obyekt ruxsatlari reestriga ham yozish')}</label>}
      {natija === 'ijobiy' && reestrga && e.obyekt_ozimniki && <label className="text-xs text-text-dim">{t('Amal qilish muddati')}<input type="date" className={`${inp} mt-1 block`} min={sana} value={muddat} onChange={(x) => setMuddat(x.target.value)} /></label>}
      <button type="button" className={tugmaAsosiy} disabled={band || yuklanmoqda || !raqam.trim() || !sana} onClick={() => void saqla()}>{t('Xulosani yozish')}</button>
    </div>
  );
}

function KeyingiQadam({ kompaniyaId, d, yur, band, faylYukla }: { kompaniyaId: number; d: EkspertizaTafsilot; yur: Yur; band: boolean; faylYukla: FaylYukla }) {
  const e = d.ekspertiza;
  const qurai = e.tashkilot_kompaniya_id != null;
  const [ochiq, setOchiq] = useState<'izoh' | 'xulosa' | null>(null);
  useEffect(() => { setOchiq(null); }, [e.versiya, e.holat]);
  const qaytganlar = d.izohlar.filter((x) => x.holat !== 'ochiq');
  const kiritish = <IzohKiritish boshlangich={d.izohlar.some((x) => x.raund === e.raund) ? '' : d.ekspert_matni ?? ''} qaytganlar={qaytganlar} band={band} raundi={e.raund}
    saqla={async (yuk) => { const r = await yur('izoh_keldi', yuk, t('Izohlar yozildi')); if (r && r.takror > 0) toast(t('{n} ta izoh oldin yozilgan edi, takrorlanmadi', { n: String(r.takror) }), 'ok'); return !!r; }} />;
  if (e.holat === 'bekor') return <p className="text-sm text-text-dim">{t('Ekspertiza bekor qilingan.')}</p>;
  if (e.holat === 'tayyorlanmoqda') return <Topshirish d={d} yur={yur} band={band} />;
  if (e.holat === 'topshirildi') return qurai
    ? <p className="text-sm">{t('Hujjat ekspertizada. Tashkilot qaror chiqarishi bilan holat shu yerda o‘zi yangilanadi.')}</p>
    : <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ochiq === 'izoh' ? tugmaAsosiy : tugma} onClick={() => setOchiq(ochiq === 'izoh' ? null : 'izoh')}>{t('Izohlar keldi')}</button>
          <button type="button" className={ochiq === 'xulosa' ? tugmaAsosiy : tugma} onClick={() => setOchiq(ochiq === 'xulosa' ? null : 'xulosa')}>{t('Xulosa keldi')}</button></div>
        {ochiq === 'izoh' && kiritish}
        {ochiq === 'xulosa' && <Xulosa kompaniyaId={kompaniyaId} e={e} yur={yur} band={band} faylYukla={faylYukla} />}
      </div>;
  if (e.holat === 'izoh') return (
    <div className="space-y-3">
      {d.ekspert_matni && !d.izohlar.some((x) => x.raund === e.raund) && <p className="text-sm">{t('Tashkilot izoh bilan qaytardi. Izohlarni ajratib yozing, keyin har biriga javob bering.')}</p>}
      {e.izoh_soni > 0 && <Topshirish d={d} yur={yur} band={band} />}
      <button type="button" className={tugma} onClick={() => setOchiq(ochiq === 'izoh' ? null : 'izoh')}>{e.izoh_soni > 0 ? t('Yana izoh qo‘shish') : t('Izohlarni yozish')}</button>
      {(ochiq === 'izoh' || e.izoh_soni === 0) && kiritish}
    </div>);
  return (
    <div className="space-y-3">
      {e.xulosa_raqam && <p className="text-sm">{t('Xulosa')} № <b>{e.xulosa_raqam}</b>{e.xulosa_sana && <> · <DateText value={e.xulosa_sana} /></>}
        {e.xulosa_document_id != null && <> · <KorishHavola className="text-accent underline" url={hujjatYuklabOlishUrl(e.xulosa_document_id)} kalit={`doc:${e.xulosa_document_id}`}>{t('Xulosa fayli')}</KorishHavola></>}
        <button type="button" className={`${tugma} ml-2`} onClick={() => setOchiq(ochiq === 'xulosa' ? null : 'xulosa')}>{t('Tuzatish')}</button></p>}
      {(!e.xulosa_raqam || ochiq === 'xulosa') && <Xulosa kompaniyaId={kompaniyaId} e={e} yur={yur} band={band} faylYukla={faylYukla} />}
      {e.holat === 'salbiy' && <><p className="text-sm">{t('Tuzatib, yangi raund bilan qayta topshirish mumkin.')}</p><Topshirish d={d} yur={yur} band={band} /></>}
    </div>);
}

/* ───────────── Bitta ekspertiza ───────────── */
function Tafsilot({ kompaniyaId, id, aloqalar, faylYukla, ozgardi }: { kompaniyaId: number; id: number; aloqalar: Aloqa[]; faylYukla: FaylYukla; ozgardi: () => void }) {
  const [d, setD] = useState<EkspertizaTafsilot | null>(null);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [tahrir, setTahrir] = useState(false);
  const [chop, setChop] = useState(false);
  const navbat = useRef(0);
  const yukla = useCallback(async () => {
    const n = ++navbat.current;
    const r = await ekspertizaOl(kompaniyaId, id);
    if (n !== navbat.current) return;
    if (r.ok) { setD(r.natija); setXato(''); } else setXato(r.error);
  }, [kompaniyaId, id]);
  useEffect(() => { setD(null); setTahrir(false); setChop(false); void yukla(); return () => { navbat.current++; }; }, [yukla]);
  const yangila = useCallback(async () => { await yukla(); ozgardi(); }, [yukla, ozgardi]);
  const yopChop = useCallback(() => setChop(false), []);
  if (xato) return <ErrorState reason={xato} onRetry={() => { setXato(''); void yukla(); }} />;
  if (!d) return <LoadingState rows={4} columns={3} />;
  const e = d.ekspertiza;
  const yur: Yur = async (harakat, yuk, xabar) => {
    setBand(true);
    const r = await ekspertizaAmali(kompaniyaId, e, harakat, yuk);
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); if (r.code === 'ESKIRGAN') void yangila(); return null; }
    toast(xabar, 'ok'); await yangila();
    return r.natija;
  };
  const bekor = async () => {
    const sabab = await matnSora({ matn: t('Ekspertiza bekor qilinsinmi? Sababini yozing.'), majburiy: true, xavfli: true });
    if (sabab) await yur('bekor', { sabab }, t('Bekor qilindi'));
  };
  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3" data-testid="ekspertiza-tafsilot">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <b className="text-base">{e.nom}</b><Holat e={e} />{e.raund > 0 && <span className="text-text-dim">{t('raund')} {e.raund}</span>}
        {e.muddat && <span className={e.kechikkan ? 'text-danger' : 'text-text-dim'}>{t(MUDDAT_NOMI[e.holat] ?? 'Muddat')}: <DateText value={e.muddat} /></span>}
        <span className="ml-auto flex flex-wrap gap-2">
          {d.izohlar.length > 0 && <button type="button" className={tugma} onClick={() => setChop(true)}><Printer size={13} aria-hidden="true" /> {t('Izohlarga javoblar')}</button>}
          {!['ijobiy', 'bekor'].includes(e.holat) && <button type="button" className={tugma} onClick={() => setTahrir((x) => !x)}>{t('Tahrirlash')}</button>}
          {['tayyorlanmoqda', 'topshirildi', 'izoh'].includes(e.holat) && <button type="button" className={tugma} disabled={band} onClick={() => void bekor()}>{t('Bekor qilish')}</button>}
        </span>
      </div>
      <p className="text-xs text-text-dim">{[e.obyekt_nom, e.tashkilot, t(BOSQICH_NOMI[e.bosqich]), e.ariza_raqam && `${t('Ariza raqami')}: ${e.ariza_raqam}`, e.masul_nom && `${t('Mas’ul')}: ${e.masul_nom}`].filter(Boolean).join(' · ')}</p>
      {tahrir && <Forma key={e.versiya} kompaniyaId={kompaniyaId} aloqalar={aloqalar} mavjud={e} yop={() => setTahrir(false)} tayyor={() => { setTahrir(false); void yangila(); }} />}
      <div className="rounded border border-border p-3"><h3 className="mb-2 text-sm font-semibold">{e.holat === 'ijobiy' ? t('Xulosa') : t('Keyingi qadam')}</h3>
        <KeyingiQadam key={`${e.id}:${e.versiya}`} kompaniyaId={kompaniyaId} d={d} yur={yur} band={band} faylYukla={faylYukla} /></div>
      {d.izohlar.length > 0 && <EkspertizaIzohlar kompaniyaId={kompaniyaId} d={d} aloqalar={aloqalar} yangila={yangila} />}
      {d.raundlar.length > 1 && <details className="text-sm"><summary className="cursor-pointer">{t('Raundlar tarixi')} ({d.raundlar.length})</summary>
        <ul className="mt-2 space-y-1">{d.raundlar.map((r) => <li key={r.raund}>{r.raund}. {t('Topshirildi')}: <DateText value={r.topshirildi} />
          {r.izoh_sana && <> · {t('Izohlar keldi')}: <DateText value={r.izoh_sana} /> ({r.izoh_soni})</>}{r.natija && r.natija !== 'izoh' && <> · {t(EKSPERTIZA_HOLAT_NOMI[r.natija])}</>}</li>)}</ul></details>}
      {chop && <ChopOyna yorliq={t('Izohlarga javoblar')} testId="ekspertiza-javoblar" yotiq yop={yopChop}>
        {/* Telefonda ustunlar harflab sinmasin: jadval yon tomonga suriladi. */}<div style={{ minWidth: 760 }}>
        <h2 style={{ textAlign: 'center', fontWeight: 700, margin: '0 0 12px' }}>{'ОТВЕТЫ на замечания экспертизы'}</h2>
        <table style={{ marginBottom: 12 }}><tbody>{javobBoshliq(e).map(([a, b]) => <tr key={a}><td style={{ fontWeight: 600, width: '24%' }}>{a}</td><td>{b}</td></tr>)}</tbody></table>
        <table><thead><tr>{JAVOB_BOSHI.map((x, n) => <th key={x} style={{ width: ['6%', '10%', '40%', '30%', '14%'][n] }}>{x}</th>)}</tr></thead>
          <tbody>{javobJadvali(d.izohlar).map((q, i) => <tr key={i}>{q.map((x, n) => <td key={n}>{x}</td>)}</tr>)}</tbody></table>
        <p style={{ marginTop: 24 }}>{'Главный инженер проекта ______________ (подпись, Ф.И.О.)'}</p></div>
      </ChopOyna>}
    </div>
  );
}

/* ───────────── Bo'lim ───────────── */
export function EkspertizaRaundi({ kompaniyaId, aloqalar, tanlangan, tanlash, faylYukla }: {
  kompaniyaId: number; aloqalar: Aloqa[]; tanlangan: number | null; tanlash: (id: number | null) => void; faylYukla: FaylYukla;
}) {
  const [qatorlar, setQatorlar] = useState<Ekspertiza[] | null>(null);
  const [xato, setXato] = useState('');
  const [yangi, setYangi] = useState(false);
  const [filtr, setFiltr] = useState<'ochiq' | 'hammasi'>('ochiq');
  const yukla = useCallback(async () => {
    const r = await ekspertizalarOl(kompaniyaId);
    if (r.ok) { setQatorlar(r.natija.qatorlar); setXato(''); } else setXato(r.error);
  }, [kompaniyaId]);
  useEffect(() => { setQatorlar(null); setYangi(false); void yukla(); }, [yukla]);
  const korinadi = useMemo(() => (qatorlar ?? []).filter((x) => filtr === 'hammasi' || x.id === tanlangan || !['ijobiy', 'bekor'].includes(x.holat)), [qatorlar, filtr, tanlangan]);
  const kechikkan = (qatorlar ?? []).filter((x) => x.kechikkan).length;
  return (
    <Bolim sarlavha={t('Ekspertiza')} amal={<span className="flex flex-wrap items-center gap-2">
      {kechikkan > 0 && <StatusBadge tone="late">{t('muddat o‘tgan')}: {kechikkan}</StatusBadge>}
      <select aria-label={t('Ko‘rsatish')} className={inp} value={filtr} onChange={(e) => setFiltr(e.target.value as 'ochiq' | 'hammasi')}><option value="ochiq">{t('Tugamaganlari')}</option><option value="hammasi">{t('Hammasi')}</option></select>
      <button type="button" className={tugmaAsosiy} onClick={() => setYangi((x) => !x)}>{t('Yangi ekspertiza')}</button></span>}>
      {yangi && <div className="mb-3"><Forma kompaniyaId={kompaniyaId} aloqalar={aloqalar} mavjud={null} yop={() => setYangi(false)} tayyor={(id) => { setYangi(false); void yukla(); tanlash(id); }} /></div>}
      <DataTable<Ekspertiza> label={t('Ekspertiza')} rows={korinadi} rowKey={(x) => x.id} loading={qatorlar == null && !xato} error={xato || undefined} onRetry={() => void yukla()}
        empty={{ title: t('Hozircha ekspertiza yo‘q.'), hint: t('Loyiha yoki smeta ekspertizaga topshirilsa, izohlar, javoblar va muddat shu yerda yuradi.') }}
        onRowClick={(x) => tanlash(tanlangan === x.id ? null : x.id)} selected={(x) => tanlangan === x.id}
        columns={[
          { key: 'nom', header: t('Nima topshiriladi'), primary: true, minWidth: 220, value: (x) => x.nom },
          { key: 'obyekt', header: t('Obyekt'), truncate: 220, value: (x) => x.obyekt_nom },
          { key: 'tashkilot', header: t('Ekspertiza tashkiloti'), truncate: 200, value: (x) => x.tashkilot },
          { key: 'raund', header: t('raund'), type: 'number', value: (x) => x.raund || null },
          { key: 'izoh', header: t('Javobsiz izoh'), value: (x) => (x.izoh_soni ? `${x.ochiq_soni} / ${x.izoh_soni}` : null) },
          { key: 'muddat', header: t('Muddat'), render: (x) => (x.muddat ? <DateText value={x.muddat} className={x.kechikkan ? 'text-danger' : ''} /> : '—') },
          { key: 'holat', header: t('Holat'), type: 'status', render: (x) => <Holat e={x} /> },
        ]} />
      {tanlangan != null && <Tafsilot key={tanlangan} kompaniyaId={kompaniyaId} id={tanlangan} aloqalar={aloqalar} faylYukla={faylYukla} ozgardi={() => void yukla()} />}
    </Bolim>
  );
}
