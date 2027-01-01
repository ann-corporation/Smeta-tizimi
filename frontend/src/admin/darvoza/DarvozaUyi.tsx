/**
 * QOROVULNING ISH JOYI (telefon, /admin/bugun): avval «Sizdan kutilmoqda», keyin olti katta tugma, hozir ichkaridagilar rasmi va bugungi lenta.
 * Kutilgan yuk ro'yxatdan bosib qabul qilinadi (raqam yoki hujjat nomeri so'ralmaydi). Har yozuv avval telefonga saqlanadi; o'zgartirib bo'lmaydi — xatosi yangi yozuv bilan tuzatiladi.
 */
import { useState, type ReactNode } from 'react';
import { AlertTriangle, Ban, CheckCircle2, CloudOff, Footprints, Minus, PackageCheck, Plus, Truck, User, Users, WifiOff } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { darvozaOl, darvozaXato, serverSoatFarqi } from '../../api/t2-darvoza';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { IyerarxiyaTanlagich } from '../../umumiy/ui/IyerarxiyaTanlagich';
import { toast } from '../../umumiy/ui/Toast';
import { kunSiljit, raqamNotogri, raqamTozala, soat, vazifalar, YOZUV_NOMI, type Vazifa } from '../../lib/darvoza/mantiq';
import type { DvYozuv, Ichkarida, Kutilgan, YangiYozuv } from '../../lib/darvoza/tur';
import { t } from '../../i18n/til';
import { Blok, FotoTugma, IchkaridaRasmi, Katta, Lenta } from './qismlar';
import { useDarvoza, type Foto, type Yozish } from './useDarvoza';
import { raqamEslabQol, tezRaqamlar } from './raqamlar';

type Oyna = { t: 'mashina' | 'mehmon' | 'material' | 'sanoq' | 'aylanma' | 'hodisa' } | { t: 'kutilgan'; k: Kutilgan } | { t: 'chiqish'; kalit: string } | { t: 'chiqdi'; i: Ichkarida } | { t: 'tuzat'; y: DvYozuv };
const kalit = (x: { manbaTur: string; manbaId: number }) => `${x.manbaTur}:${x.manbaId}`;
/** Klaviaturadagi Enter — shu oynaning asosiy tugmasi (u yopiq yoki yo'q bo'lsa hech narsa bo'lmaydi). */
const enterAsosiy = (e: React.KeyboardEvent<HTMLInputElement>) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  e.currentTarget.closest('[data-testid^="shakl-"]')?.querySelector<HTMLButtonElement>('button[data-asosiy]:not(:disabled)')?.click();
};
const Maydon = ({ nom, ...p }: { nom: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="flex flex-col gap-1 text-[14px] text-text-dim">{nom}<input onKeyDown={enterAsosiy} {...p} className="input h-14 w-full px-3 text-[20px] font-semibold text-text" /></label>
);
/** Ko'p uchraydigan xavflar: bir bosish; matnni yozish shart emas. */
const XAVFLAR = ['Begona odam', 'O‘g‘irlik', 'Yong‘in', 'Odam jarohatlandi', 'Devor yoki panjara buzilgan', 'Chiroq yoki kamera ishlamayapti'] as const;

export default function DarvozaUyi() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null); const uid = k.foydalanuvchi?.id ?? null;
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const d = useDarvoza(kid, uid, tanlangan);
  const [oyna, setOyna] = useState<Oyna | null>(null);
  const h = d.holat;

  const yoz: Yozish = async (y, foto) => {
    if (!h) return;
    await d.yoz(h.obyekt.id, y, foto);
    setOyna(null);
    toast(d.onlayn ? t('Yozildi: {nom}', { nom: t(YOZUV_NOMI[y.tur]) }) : t('Telefonga yozildi, internet kelganda o‘zi ketadi'), 'ok');
  };
  const vazifaBos = (v: Vazifa) => {
    if (v.kod === 'yuk' || v.kod === 'mehmon') { const x = h!.kutilayotgan.find((q) => kalit(q) === v.kalit); if (x) setOyna({ t: 'kutilgan', k: x }); }
    else if (v.kod === 'material') setOyna({ t: 'chiqish', kalit: v.kalit! });
    else setOyna({ t: v.kod });
  };

  let mazmun: ReactNode;
  if (kid == null) mazmun = <Xabar matn={t('Avval kompaniyani tanlang.')} />;
  else if (!h && d.royxat && d.royxat.length > 1) mazmun = <div className="flex flex-col gap-2">
    <p className="m-0 text-[16px] text-text">{t('Bugun qaysi darvozadasiz?')}</p>
    <IyerarxiyaTanlagich testid="darvoza-obyekt" yorliq={t('Obyekt')} bosMatn={t('Obyektni tanlang')} obyektlar={d.royxat} kompaniyaId={kid} qiymat={tanlangan} onTanla={setTanlangan} /></div>;
  else if (!h && d.royxat) mazmun = <Xabar matn={t('Sizga hali obyekt biriktirilmagan. Prorab yoki rahbarga ayting: u «Darvoza» sahifasida sizni biriktiradi.')} />;
  else if (!h && d.xato) mazmun = <Xabar matn={t(darvozaXato(d.xato))} amal={<Katta onClick={() => void d.yangila()}>{t('Qayta urinish')}</Katta>} />;
  else if (!h) mazmun = <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>;
  else {
    const v = vazifalar(h, d.hozir, t);
    mazmun = <>
      <Blok nom={t('Sizdan kutilmoqda')}>
        {v.length === 0 && <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--ok-soft)] p-4 text-[16px] font-semibold text-text"><CheckCircle2 size={24} className="shrink-0 text-ok" aria-hidden="true" />{t('Hammasi joyida. Kirgan-chiqqanni belgilab turing.')}</div>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {v.map((x) => { const B = x.kod === 'aylanma' ? Footprints : x.kod === 'sanoq' ? Users : x.kod === 'mehmon' ? User : x.kod === 'material' ? PackageCheck : Truck; return (
            <li key={x.kalit ? `${x.kod}:${x.kalit}` : x.kod}><button type="button" onClick={() => vazifaBos(x)} data-testid={`vazifa-${x.kod}`} className={`flex min-h-[64px] w-full items-center gap-3 rounded-[var(--radius-md)] border px-3 py-2 text-left active:scale-[0.99] ${x.ogir ? 'border-transparent bg-[var(--warn-soft)]' : 'border-border bg-surface'}`}>
              <B size={26} aria-hidden="true" className="shrink-0 text-[var(--accent-text)]" />
              <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold leading-5 text-text">{x.matn}</span>{x.izoh && <span className="block text-[13px] text-text-dim">{x.izoh}</span>}</span>
            </button></li>); })}
        </ul>
      </Blok>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Yozish')}>
        <Katta asosiy onClick={() => setOyna({ t: 'mashina' })}><Truck size={22} aria-hidden="true" />{t('Mashina keldi')}</Katta>
        <Katta asosiy onClick={() => setOyna({ t: 'mehmon' })}><User size={22} aria-hidden="true" />{t('Mehmon keldi')}</Katta>
        <Katta onClick={() => setOyna({ t: 'material' })}><PackageCheck size={22} aria-hidden="true" />{t('Material chiqadi')}</Katta>
        <Katta onClick={() => setOyna({ t: 'sanoq' })}><Users size={22} aria-hidden="true" />{t('Odam sanog‘i')}</Katta>
        <Katta onClick={() => setOyna({ t: 'aylanma' })}><Footprints size={22} aria-hidden="true" />{t('Aylanib chiqdim')}</Katta>
        <Katta onClick={() => setOyna({ t: 'hodisa' })} className="!bg-[var(--danger-soft)]"><AlertTriangle size={22} aria-hidden="true" className="text-danger" />{t('Xavf bor')}</Katta>
      </div>
      <Blok nom={t('Hozir ichkarida')} yon={h.ichkarida.length > 0 ? <span className="text-[13px] text-text-dim">{t('chiqsa — bosing')}</span> : undefined}>
        <IchkaridaRasmi royxat={h.ichkarida} onTanla={(i) => setOyna({ t: 'chiqdi', i })} />
      </Blok>
      <Blok nom={t('Bugun')}><Lenta yozuvlar={h.yozuvlar} kompaniyaId={kid} onTuzat={(y) => setOyna({ t: 'tuzat', y })} /></Blok>
      <Kecha key={`${h.obyekt.id}:${h.bugun}`} kid={kid} obyektId={h.obyekt.id} kun={kunSiljit(h.bugun, -1)} onTuzat={(y) => setOyna({ t: 'tuzat', y })} />
    </>;
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-3 pb-24 pt-3" data-testid="darvoza-uyi">
      <header>
        <h1 className="m-0 text-[22px] font-bold text-text">{h?.obyekt.nom ?? t('Darvoza')}</h1>
        {h && <p className="m-0 text-[13px] text-text-dim">{[h.obyekt.loyiha, h.obyekt.shartnoma].filter(Boolean).join(' · ')}</p>}
        {tanlangan != null && <button type="button" onClick={() => setTanlangan(null)} className="min-h-11 text-[14px] font-semibold text-[var(--accent-text)]">{t('Boshqa darvoza')}</button>}
      </header>
      {(!d.onlayn || d.eski != null) && <div role="status" className="flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[14px] text-text"><WifiOff size={18} className="shrink-0" aria-hidden="true" />
        <span>{d.xato && d.xato !== 'NETWORK' ? t(darvozaXato(d.xato)) : !d.onlayn || d.xato ? t('Internet yo‘q. Yozavering: hammasi telefonda saqlanadi va o‘zi ketadi.') : t('Internet sekin. Yozavering: hammasi telefonda saqlanadi va o‘zi ketadi.')}{d.eski != null && ` ${t('Ro‘yxat {s} dagi holat.', { s: soat(new Date(d.eski).toISOString()) })}`}</span></div>}
      {serverSoatFarqi() !== 0 && <p role="status" className="m-0 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[14px] text-text">{t('Telefoningiz soati {n} daqiqaga adashgan. Yozuvlar to‘g‘ri vaqt bilan saqlanadi.', { n: Math.round(Math.abs(serverSoatFarqi()) / 60_000) })}</p>}
      {d.kutmoqda > 0 && <div role="status" data-testid="darvoza-navbat" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-2 p-3 text-[14px] text-text"><span className="flex items-center gap-2"><CloudOff size={18} aria-hidden="true" />{t('Hali ketmagan yozuv: {n} ta', { n: d.kutmoqda })}</span>
        <button type="button" className="fz-btn" onClick={() => void d.yubor()}>{t('Hozir yuborish')}</button></div>}
      {d.rad.map((y) => { const p = y.payload as YangiYozuv; return (
        <div key={y.id} role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--danger-soft)] p-3 text-[14px] text-text">
          <b>{t(YOZUV_NOMI[p.tur])}{[p.raqam, p.ism, p.matn].filter(Boolean).length > 0 && `: ${[p.raqam, p.ism, p.matn].filter(Boolean).join(' · ')}`} — {t('qabul qilinmadi')}</b><span>{t(darvozaXato(y.xato ?? ''))}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="fz-btn" onClick={() => void d.qayta(y)}>{t('Qayta yuborish')}</button>
            {p.tur === 'material_chiqdi' && h && <button type="button" className="fz-btn" onClick={() => void yoz({ tur: 'hodisa', matn: t('Material chiqib ketgan, propusk qabul qilinmadi: {nom}', { nom: p.matn ?? '' }) }).then(() => d.ochir(y.id))}>{t('Xavf deb yozish')}</button>}
            <button type="button" className="fz-btn fz-btn--ghost" onClick={() => void d.ochir(y.id)}>{t('Olib tashlash')}</button>
          </div></div>); })}
      {mazmun}
      {oyna && h && kid != null && <Shakl kid={kid} key={oyna.t} oyna={oyna} h={h} yop={() => setOyna(null)} boshqa={setOyna} yoz={yoz} />}
    </div>
  );
}

/** Kechagi yozuvlar: tungi navbat yarim tundan o'tadi — 23:50 dagi xatoni ertalab ham tuzatish mumkin. Bosilganda o'qiladi (internet kerak). */
function Kecha({ kid, obyektId, kun, onTuzat }: { kid: number; obyektId: number; kun: string; onTuzat: (y: DvYozuv) => void }) {
  const [y, setY] = useState<DvYozuv[] | null>(null); const [xato, setXato] = useState(''); const [band, setBand] = useState(false);
  const ol = async () => {
    setBand(true); setXato('');
    const r = await darvozaOl(kid, obyektId, kun);
    setBand(false);
    if (r.ok && r.natija.t === 'obyekt') setY(r.natija.holat.yozuvlar); else setXato(t(darvozaXato(r.ok ? '' : r.code)));
  };
  if (y) return <Blok nom={t('Kecha')}><Lenta yozuvlar={y} kompaniyaId={kid} onTuzat={(q) => { setY(null); onTuzat(q); }} /></Blok>;
  return <div className="flex flex-col gap-2"><Katta disabled={band} onClick={() => void ol()}>{t('Kechagi yozuvlar')}</Katta>{xato && <p role="alert" className="m-0 text-[14px] text-danger">{xato}</p>}</div>;
}

const Xabar = ({ matn, amal }: { matn: string; amal?: ReactNode }) => <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-4 text-[16px] text-text" role="status">{matn}{amal}</div>;

function Shakl({ kid, oyna, h, yop, boshqa, yoz }: { kid: number; oyna: Oyna; h: NonNullable<ReturnType<typeof useDarvoza>['holat']>; yop: () => void; boshqa: (o: Oyna) => void; yoz: Yozish }) {
  const [raqam, setRaqam] = useState(oyna.t === 'kutilgan' ? oyna.k.raqam ?? '' : '');
  const [ism, setIsm] = useState(oyna.t === 'kutilgan' && oyna.k.tur === 'mehmon' ? oyna.k.qayerdan ?? '' : '');
  const [matn, setMatn] = useState('');
  /* Noma'lum son bo'sh turadi: 0 oldindan yozilsa, bir bosishda «hech kim yo'q» bo'lib ketardi. */
  const [soni, setSoni] = useState<number | null>(h.sanoq.soni ?? h.sanoq.tabel);
  const [foto, setFoto] = useState<Foto | null>(null);
  const [band, setBand] = useState(false);
  const saqla = async (y: YangiYozuv) => { if (band) return; setBand(true); if (y.tur === 'mashina_kirdi' && y.raqam) raqamEslabQol(kid, y.raqam); await yoz(y, foto); };
  const kutilgan = (tur: 'mashina' | 'mehmon') => h.kutilayotgan.filter((x) => x.tur === tur && (x.manbaTur === 'buyurtma' || x.keldiSoni === 0));
  /* Bitta mashina — bitta raqam: bo'sh joy, chiziqcha, kirill yoki lotin harfi farq qilmaydi. */
  const toza = raqamTozala(raqam); const raqamYomon = raqamNotogri(toza);
  const ichkaridagi = toza ? h.ichkarida.find((i) => i.tur === 'mashina_kirdi' && raqamTozala(i.raqam) === toza) : undefined;
  const ikkiMarta = ichkaridagi && <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">
    <span>{t('Bu mashina {s} dan beri ichkarida: chiqqani yozilmagan.', { s: soat(ichkaridagi.vaqt) })}</span>
    <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => boshqa({ t: 'chiqdi', i: ichkaridagi })}>{t('Avval chiqqanini yozish')}</button></div>;
  const kirgiz = ikkiMarta ? t('Baribir kirdi') : t('Kirdi');
  const raqamXato = raqamYomon && <p role="alert" className="m-0 text-[14px] text-danger">{t('Mashina raqamini tekshiring.')}</p>;
  const kutilganlar = (tur: 'mashina' | 'mehmon') => (kutilgan(tur).length === 0 ? null : <div className="flex flex-col gap-2">
    <p className="m-0 text-[14px] text-text-dim">{t('Kutilganlardan bo‘lsa — bosing:')}</p>
    {kutilgan(tur).map((x) => <Katta key={kalit(x)} className="justify-start text-left" onClick={() => boshqa({ t: 'kutilgan', k: x })}>{tur === 'mashina' ? <Truck size={20} aria-hidden="true" /> : <User size={20} aria-hidden="true" />}{(tur === 'mehmon' ? x.qayerdan : null) ?? x.nom ?? t('Yuk')}</Katta>)}
    <p className="m-0 text-[14px] text-text-dim">{t('Boshqa bo‘lsa — yozing:')}</p></div>);

  let sarlavha = ''; let ich: ReactNode;
  switch (oyna.t) {
    case 'mashina': {
      sarlavha = 'Mashina keldi';
      const tez = tezRaqamlar(kid, h.yozuvlar);
      const mos = toza ? kutilgan('mashina').find((x) => x.raqam && raqamTozala(x.raqam) === toza) : undefined;
      ich = <>{kutilganlar('mashina')}{tez.length > 0 && <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Tez-tez kiradigan mashinalar')}>
        {tez.map((r) => <button key={r} type="button" aria-pressed={toza === raqamTozala(r)} className={`min-h-[48px] rounded-[var(--radius-md)] border px-2 text-[16px] font-semibold text-text ${toza === raqamTozala(r) ? 'border-accent bg-accent/15' : 'border-border'}`} onClick={() => setRaqam(r)}>{r}</button>)}
      </div>}<Maydon nom={t('Mashina raqami')} value={raqam} onChange={(e) => setRaqam(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder={t('masalan: 85 A 000 AA')} />
        <FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} />
        {!raqam.trim() && !foto && <p className="m-0 text-[13px] text-text-dim">{t('Raqamni yozing yoki rasmga oling: bittasi yetadi.')}</p>}
        {raqamXato}{ikkiMarta}{mos && <p role="status" className="m-0 rounded-[var(--radius-md)] bg-[var(--ok-soft)] p-3 text-[15px] text-text">{t('Bu kutilgan yuk: {nom}', { nom: mos.nom ?? t('Yuk') })}</p>}
        <Katta asosiy={!ikkiMarta} disabled={band || raqamYomon || (!raqam.trim() && !foto)} onClick={() => void saqla({ tur: 'mashina_kirdi', ...(raqam.trim() ? { raqam: raqam.trim() } : {}),
          ...(mos ? { matn: mos.nom ?? undefined, manba_tur: mos.manbaTur, manba_id: mos.manbaId } : {}) })}>{kirgiz}</Katta></>;
      break;
    }
    case 'kutilgan': {
      const x = oyna.k; const mash = x.tur === 'mashina';
      sarlavha = mash ? 'Kutilgan yuk keldi' : 'Kutilgan mehmon keldi';
      ich = <><div className="rounded-[var(--radius-md)] bg-surface-2 p-3"><div className="text-[18px] font-bold text-text">{(mash ? x.nom : x.qayerdan) ?? x.nom}</div><div className="text-[14px] text-text-dim">{[mash ? x.qayerdan : x.nom, x.keldiSoni > 0 ? t('Avval {n} ta mashina kelgan', { n: x.keldiSoni }) : null].filter(Boolean).join(' · ')}</div></div>
        {mash && <Maydon nom={t('Mashina raqami')} value={raqam} onChange={(e) => setRaqam(e.target.value)} autoCapitalize="characters" autoComplete="off" />}
        <FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} />
        {mash && !raqam.trim() && !foto && <p className="m-0 text-[13px] text-text-dim">{t('Raqamni yozing yoki rasmga oling: bittasi yetadi.')}</p>}
        {mash && raqamXato}{mash && ikkiMarta}
        <Katta asosiy={!mash || !ikkiMarta} disabled={band || (mash && (raqamYomon || (!raqam.trim() && !foto)))} onClick={() => void saqla(mash
          ? { tur: 'mashina_kirdi', ...(raqam.trim() ? { raqam: raqam.trim() } : {}), matn: x.nom ?? undefined, manba_tur: x.manbaTur, manba_id: x.manbaId }
          : { tur: 'mehmon_kirdi', ism: ism.trim() || t('Mehmon'), matn: x.nom ?? undefined, manba_tur: x.manbaTur, manba_id: x.manbaId })}>{mash ? kirgiz : t('Kirdi')}</Katta></>;
      break;
    }
    case 'mehmon': {
      sarlavha = 'Mehmon keldi';
      ich = <>{kutilganlar('mehmon')}<Maydon nom={t('Ismi')} value={ism} onChange={(e) => setIsm(e.target.value)} autoComplete="off" /><Maydon nom={t('Kimga keldi (ixtiyoriy)')} value={matn} onChange={(e) => setMatn(e.target.value)} autoComplete="off" />
        <Katta asosiy disabled={band || ism.trim().length < 2} onClick={() => void saqla({ tur: 'mehmon_kirdi', ism: ism.trim(), ...(matn.trim() ? { matn: matn.trim() } : {}) })}>{t('Kirdi')}</Katta></>;
      break;
    }
    case 'chiqdi': {
      const i = oyna.i; const mash = i.tur === 'mashina_kirdi';
      sarlavha = mash ? 'Mashina chiqdi' : 'Mehmon chiqdi';
      ich = <><div className="rounded-[var(--radius-md)] bg-surface-2 p-3"><div className="text-[20px] font-bold text-text">{i.raqam ?? i.ism ?? t('Noma‘lum')}</div><div className="text-[14px] text-text-dim">{t('{s} da kirgan', { s: soat(i.vaqt) })}{i.matn ? ` · ${i.matn}` : ''}</div></div>
        <Katta asosiy disabled={band} onClick={() => void saqla({ tur: mash ? 'mashina_chiqdi' : 'mehmon_chiqdi', bog_operation_id: i.operationId, ...(i.raqam ? { raqam: i.raqam } : {}), ...(i.ism ? { ism: i.ism } : {}) })}>{t('Chiqdi')}</Katta></>;
      break;
    }
    case 'material': {
      sarlavha = 'Material chiqadi';
      ich = <>{h.chiqish.length > 0 ? <><p className="m-0 text-[15px] text-text">{t('Ruxsat berilganlar. Qaysi biri chiqyapti?')}</p>
        {h.chiqish.map((c) => <Katta key={kalit(c)} className="justify-start text-left" onClick={() => boshqa({ t: 'chiqish', kalit: kalit(c) })}><PackageCheck size={20} aria-hidden="true" className="shrink-0 text-ok" />{c.nom ?? t('Material')}</Katta>)}</>
        : <p className="m-0 text-[15px] text-text">{t('Hozir ruxsat berilgan material yo‘q.')}</p>}
        <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3"><p className="m-0 text-[15px] font-semibold text-text">{t('Ro‘yxatda yo‘q bo‘lsa — chiqarmang')}</p>
          <Maydon nom={t('Nima olib chiqmoqchi?')} value={matn} onChange={(e) => setMatn(e.target.value)} autoComplete="off" /><FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} />
          <Katta className="!bg-[var(--danger-soft)]" disabled={band || matn.trim().length < 2} onClick={() => void saqla({ tur: 'material_toxtatildi', matn: matn.trim() })}><Ban size={20} className="text-danger" aria-hidden="true" />{t('To‘xtatdim, rahbarga xabar')}</Katta></div></>;
      break;
    }
    case 'chiqish': {
      const c = h.chiqish.find((x) => kalit(x) === oyna.kalit);
      sarlavha = 'Ruxsat bilan chiqadi';
      ich = !c ? <p className="m-0 text-[15px] text-text">{t('Bu propusk endi yo‘q. Rahbardan so‘rang.')}</p> : <>
        <div className="rounded-[var(--radius-md)] bg-[var(--ok-soft)] p-3"><div className="text-[18px] font-bold text-text">{c.nom ?? t('Material')}</div><div className="text-[14px] text-text-dim">{[c.kim, c.raqam, c.bergan ? t('ruxsat bergan: {kim}', { kim: c.bergan }) : null].filter(Boolean).join(' · ')}</div></div>
        <p className="m-0 text-[15px] text-text">{t('Yuk shu matnga to‘g‘ri kelsa — chiqaring.')}</p><FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} />
        <Katta asosiy disabled={band} onClick={() => void saqla({ tur: 'material_chiqdi', matn: c.nom ?? undefined, ...(c.raqam ? { raqam: c.raqam } : {}), manba_tur: c.manbaTur, manba_id: c.manbaId })}>{t('To‘g‘ri, chiqdi')}</Katta>
        <Katta onClick={() => boshqa({ t: 'material' })}>{t('To‘g‘ri kelmadi')}</Katta></>;
      break;
    }
    case 'sanoq': {
      sarlavha = 'Bugun nechta odam ishda?';
      ich = <>{h.sanoq.tabel != null && <p className="m-0 text-center text-[15px] text-text-dim">{t('Tabelda {n} kishi', { n: h.sanoq.tabel })}</p>}
        <div className="flex items-center gap-3"><button type="button" aria-label={t('Kamaytirish')} onClick={() => setSoni((n) => Math.max(0, (n ?? 0) - 1))} className="grid h-20 w-20 shrink-0 place-items-center rounded-[var(--radius-lg)] border border-border bg-surface"><Minus size={34} /></button>
          <input type="number" inputMode="numeric" min={0} max={5000} aria-label={t('Odam soni')} value={soni ?? ''} onChange={(e) => setSoni(e.target.value.trim() === '' ? null : Math.min(5000, Math.max(0, Math.trunc(Number(e.target.value) || 0))))} className="input num h-20 w-full text-center text-[34px] font-bold" />
          <button type="button" aria-label={t('Ko‘paytirish')} onClick={() => setSoni((n) => Math.min(5000, (n ?? 0) + 1))} className="grid h-20 w-20 shrink-0 place-items-center rounded-[var(--radius-lg)] border border-border bg-surface"><Plus size={34} /></button></div>
        <Katta asosiy disabled={band || soni == null} onClick={() => { if (soni != null) void saqla({ tur: 'ishchi_sanoq', soni }); }}>{t('Saqlash')}</Katta></>;
      break;
    }
    case 'aylanma': {
      sarlavha = 'Aylanib chiqdingizmi?';
      ich = <><FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} /><Katta asosiy disabled={band} onClick={() => void saqla({ tur: 'aylanma' })}><CheckCircle2 size={22} aria-hidden="true" />{t('Ha, hammasi joyida')}</Katta>
        <Katta className="!bg-[var(--danger-soft)]" onClick={() => boshqa({ t: 'hodisa' })}><AlertTriangle size={22} className="text-danger" aria-hidden="true" />{t('Muammo bor')}</Katta></>;
      break;
    }
    case 'hodisa': {
      sarlavha = 'Xavf bor';
      ich = <><div className="flex flex-wrap gap-2">{XAVFLAR.map((x) => <button key={x} type="button" aria-pressed={matn === t(x)} onClick={() => setMatn(t(x))} className={`min-h-11 rounded-full border px-4 text-[15px] ${matn === t(x) ? 'border-accent bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'border-border bg-surface text-text'}`}>{t(x)}</button>)}</div>
        <textarea rows={2} value={matn} onChange={(e) => setMatn(e.target.value)} aria-label={t('Nima bo‘ldi?')} placeholder={t('Nima bo‘ldi?')} className="input w-full p-3 text-[16px]" /><FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} />
        <p className="m-0 text-[13px] text-text-dim">{t('Ismingizni faqat mehnat muhofazasi muhandisi va rahbariyat ko‘radi.')}</p>
        <Katta asosiy disabled={band || matn.trim().length < 2} onClick={() => void saqla({ tur: 'hodisa', matn: matn.trim() })}>{t('Rahbarga xabar berish')}</Katta></>;
      break;
    }
    case 'tuzat': {
      sarlavha = 'Xato yozilganmi?';
      ich = <><p className="m-0 text-[15px] text-text">{t('Yozuv o‘chmaydi: yonida «tuzatildi» deb sababi turadi.')}</p><Maydon nom={t('Sababi')} value={matn} onChange={(e) => setMatn(e.target.value)} autoComplete="off" placeholder={t('masalan: raqam adashgan')} />
        <Katta asosiy disabled={band || matn.trim().length < 2} onClick={() => void saqla({ tur: 'tuzatish', bog_operation_id: oyna.y.operationId, matn: matn.trim() })}>{t('Tuzatish')}</Katta></>;
    }
  }
  return <ModalOyna sarlavha={sarlavha} yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid={`shakl-${oyna.t}`}>{ich}</div></ModalOyna>;
}
