import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, FileUp, LoaderCircle, Sparkles, X } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import type { TokenHolat } from '../../api/t2-token';
import { omborXatoMatni } from './ombor-xato';
import { HAQIQIY_SERVIS, faylBase64, type HujjatServis } from './hujjat-servis';
import { esfJsonOqi, jsonFaylMi } from '../../lib/hujjat-oqish/esf-json';
import { FARQ_MATNI, hujjatNazorat, type Farq } from '../../lib/hujjat-oqish/nazorat';
import { hujjatNarxTaxmini } from '../../lib/hujjat-oqish/narx';
import {
  birlikFarqi, boshlangichTanlov, oyrenishKerak, qatorHolati, qatorMosla, tanlovVariantdan, tanlovYangi,
  type Moslik, type SmetaMaterial, type Tanlov,
} from '../../lib/hujjat-oqish/moslash';
import { kirimYuklari, sanaIso } from '../../lib/hujjat-oqish/yozish';
import { summadanNarx } from '../../lib/taminot-nazorat/narx-kiritish';
import { birlikLugat, lugatMosla, oyrenishYozuvi, type LugatSinonim, type Nomzod } from '../../lib/ombor-moslash/lugat';
import type { OqilganHujjat, OqilganQator } from '../../lib/hujjat-oqish/turlar';
import { oxirgiObyektOl } from '../../lib/xarid-avto';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

/**
 * «Hujjatdan to'ldirish»: ombor kirimi va xarid «Keldi» uchun YAGONA panel. Rasm/PDF -> AI (narx oldindan ko'rsatiladi, tasdiqdan keyin),
 * ЭСФ JSON -> to'g'ridan-to'g'ri o'qiladi (AI siz, tekin). Hech narsa foydalanuvchi tasdiqlamaguncha yozilmaydi; yozish MAVJUD omborYoz orqali.
 */
const inp = 'h-[48px] w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] text-text';
const n = (v: number | null | undefined) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 4 }));
const pul = (v: number | null | undefined) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 2 }));
const bugun = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const MAX_BAYT = 8 * 1024 * 1024;
const RUXSAT_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif']);

type Bosqich = 'bosh' | 'narx' | 'oqilmoqda' | 'korik' | 'yozilmoqda';
type QatorHolatMa = { moslik: Moslik; tanlov: Tanlov | null; birlikRozi: boolean; otkaz: boolean; miqdor: string; birlik: string; ochiq: boolean };

export type XaridTanlov = { miqdor: number; birligi: string | null; nomi: string; hujjat: string };
/** «Qabul» kartasiga qoralama: hujjatdagi bitta qator (odam tekshirib o'zi saqlaydi). narxSiz — faqat hujjatda QQS siz summa bo'lsa. */
export type QabulQoralama = { nomi: string; birligi: string | null; miqdor: number | null; narxSiz: number | null; raqam: string | null; yetkazuvchi: string | null; qatorSoni: number };
type Props = {
  kompaniyaId: number;
  rejim: 'kirim' | 'xarid' | 'qabul';
  onQoralama?: (q: QabulQoralama) => void;
  /** kirim: omborning o'zi. xarid: ombor ma'lum bo'lsa (alias eslab qolish uchun), bo'lmasa null. */
  skladId: number | null;
  /** xarid: «Keldi» kartasidagi material (qator shunga solishtiriladi). */
  xarid?: { nomi: string; birligi: string | null; miqdor: number; obyektId?: number | null };
  onYozildi?: () => void;
  onXaridTanlandi?: (x: XaridTanlov) => void;
  servis?: HujjatServis;
};

const faylMatni = (f: File): Promise<string> => (typeof f.text === 'function' ? f.text() : new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(f); }));
function moslikSatri(tanlov: Tanlov | null, sinonimdan: boolean) {
  if (tanlov == null) return <b className="text-warn">{t('Bir nechta variant — birini tanlang')}</b>;
  if (tanlov.yangi) return <><b>{t('Yangi material')}:</b> {tanlov.nomi}</>;
  return <><b>{sinonimdan ? t('Oldin tasdiqlangan') : t('Omborda topildi')}:</b> {tanlov.nomi}{tanlov.birligi ? ` (${tanlov.birligi})` : ''}</>;
}
const farqSatri = (f: Farq) => `${t(FARQ_MATNI[f.tur])}: ${t('kutilgan')} ${pul(f.kutilgan)}, ${t('hujjatda')} ${pul(f.hujjatda)} (${f.farq > 0 ? '+' : ''}${pul(f.farq)})`;

export function HujjatdanToldirish({ kompaniyaId, rejim, skladId, xarid, onYozildi, onXaridTanlandi, onQoralama, servis = HAQIQIY_SERVIS }: Props) {
  const [bosqich, setBosqich] = useState<Bosqich>('bosh');
  const [fayl, setFayl] = useState<File | null>(null);
  const [holat, setHolat] = useState<TokenHolat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [hujjat, setHujjat] = useState<OqilganHujjat | null>(null);
  const [qatorlar, setQatorlar] = useState<QatorHolatMa[]>([]);
  const [yetkazuvchi, setYetkazuvchi] = useState(''); const [sana, setSana] = useState('');
  const [obyektlar, setObyektlar] = useState<{ id: number; nom: string }[]>([]); const [obyektId, setObyektId] = useState<number | null>(null);
  const [smeta, setSmeta] = useState<SmetaMaterial[]>([]);
  const [ochiq, setOchiq] = useState(false);
  const kamera = useRef<HTMLInputElement>(null); const galereya = useRef<HTMLInputElement>(null);
  const faylXesh = useRef<string | null>(null);

  // Obyekt ro'yxati (kirim): oxirgi ishlatilgan obyekt oldindan; obyektsiz ham bo'ladi.
  useEffect(() => {
    if (rejim !== 'kirim' || !ochiq) return;
    let faol = true;
    void servis.obyektlar(kompaniyaId).then((q) => { if (!faol) return; setObyektlar(q); const o = oxirgiObyektOl(kompaniyaId); if (o != null && q.some((x) => x.id === o)) setObyektId(o); }).catch(() => undefined);
    return () => { faol = false; };
  }, [rejim, ochiq, kompaniyaId, servis]);
  useEffect(() => {
    const oid = rejim === 'kirim' ? obyektId : xarid?.obyektId ?? null;
    setSmeta([]);
    if (oid == null) return;
    let faol = true;
    void servis.smeta(oid).then((q) => { if (faol) setSmeta(q); }).catch(() => undefined);
    return () => { faol = false; };
  }, [rejim, obyektId, xarid?.obyektId, servis]);
  // Token narxi: fayl tanlangach (faqat AI yo'li uchun).
  useEffect(() => {
    if (bosqich !== 'narx') return;
    let faol = true;
    void servis.tokenHolat(kompaniyaId).then((h) => { if (faol) setHolat(h); }).catch(() => undefined);
    return () => { faol = false; };
  }, [bosqich, kompaniyaId, servis]);

  const tozala = () => { setBosqich('bosh'); setFayl(null); setHujjat(null); setQatorlar([]); setXato(null); setYetkazuvchi(''); setSana(''); faylXesh.current = null; if (kamera.current) kamera.current.value = ''; if (galereya.current) galereya.current.value = ''; };

  async function moslikHisobla(h: OqilganHujjat) {
    const sk = skladId;
    const sinonim: LugatSinonim[] = sk != null ? await servis.sinonimlar(kompaniyaId, sk).catch(() => []) : [];
    const natija: QatorHolatMa[] = [];
    for (const q of h.qatorlar) {
      const nomzod: Nomzod[] = sk != null ? await servis.nomzodlar(kompaniyaId, sk, q.nomi).catch(() => []) : [];
      const m = qatorMosla(q, rejim === 'xarid' && xarid ? [{ nomi: xarid.nomi, birligi: xarid.birligi, manba: 'ombor', soni: 1, oxirgi_sana: null }] : nomzod, sinonim, rejim === 'kirim' ? smeta : []);
      natija.push({ moslik: m, tanlov: boshlangichTanlov(q, m), birlikRozi: false, otkaz: false, miqdor: q.miqdori != null ? String(q.miqdori) : '', birlik: q.birligi ?? '', ochiq: false });
    }
    setQatorlar(natija);
  }

  async function natijaQabul(h: OqilganHujjat) {
    setHujjat(h); setYetkazuvchi(h.yetkazuvchi ?? ''); setSana(sanaIso(h.sana) ?? '');
    await moslikHisobla(h);
    setBosqich('korik');
  }

  async function faylTanlandi(f: File | undefined) {
    if (!f) return;
    setXato(null);
    // Asl fayl har doim R2 ga (saqlash qo'riqchisi shartnomasi): xato foydalanuvchi ishini to'xtatmaydi.
    void aslFaylSaqla(f, { kompaniyaId, obyektId: rejim === 'kirim' ? obyektId : xarid?.obyektId ?? null, turi: 'asl_boshqa' })
      .then((r) => { if (!r.ok) toast(t('Hujjatning asl surati saqlanmadi: {sabab}. Kirimni davom ettiraverishingiz mumkin.', { sabab: r.xato }), 'warn'); });
    faylXesh.current = `${f.name}:${f.size}:${f.lastModified}`;
    setFayl(f);
    if (jsonFaylMi(f)) {
      // ЭСФ JSON: to'g'ridan-to'g'ri, AI siz, tekin.
      setBosqich('oqilmoqda');
      const r = esfJsonOqi(await faylMatni(f));
      if (!r.ok) { setXato(r.xabar); setBosqich('bosh'); return; }
      await natijaQabul(r.hujjat);
      return;
    }
    if (!RUXSAT_MIME.has(f.type)) { setXato(t('Fayl turi mos emas: rasm, PDF yoki ЭСФ JSON tanlang.')); setBosqich('bosh'); return; }
    if (f.size > MAX_BAYT) { setXato(t('Fayl 8 MB dan oshmasligi kerak.')); setBosqich('bosh'); return; }
    setBosqich('narx');
  }

  async function oqishniBoshla() {
    if (!fayl) return;
    setBosqich('oqilmoqda'); setXato(null);
    let r;
    try { r = await servis.oqi({ base64: await faylBase64(fayl), mimeType: fayl.type || 'application/pdf', nomi: fayl.name, kompaniyaId }); }
    catch { r = { ok: false as const, xabar: 'NETWORK' }; }
    if (!r.ok) {
      setXato(t('AI hozir hujjatni o‘qiy olmadi: {x}. Qo‘lda kiritish ishlayveradi.', { x: r.xabar === 'NETWORK' ? t('aloqa yo‘q') : r.xabar }));
      setBosqich('narx'); return;
    }
    await natijaQabul(r.hujjat);
  }

  const nazorat = useMemo(() => (hujjat ? hujjatNazorat(hujjat) : null), [hujjat]);
  const narx = useMemo(() => (fayl ? hujjatNarxTaxmini(holat, fayl.size) : null), [holat, fayl]);

  const yangila = (i: number, p: Partial<QatorHolatMa>) => setQatorlar((x) => x.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const samarali = (i: number): OqilganQator => {
    const q = hujjat!.qatorlar[i], s = qatorlar[i];
    const m = Number(String(s.miqdor).replace(',', '.'));
    return { ...q, miqdori: s.miqdor.trim() !== '' && Number.isFinite(m) ? m : null, birligi: s.birlik.trim() || null };
  };
  const holatlar = hujjat ? qatorlar.map((s, i) => (s.otkaz ? 'otkaz' : qatorHolati(samarali(i), s.tanlov, s.birlikRozi))) : [];
  const tayyorSoni = holatlar.filter((h) => h === 'tayyor').length;
  const kutayotgan = holatlar.filter((h) => h !== 'tayyor' && h !== 'otkaz').length;

  async function yozish() {
    if (!hujjat || skladId == null || kutayotgan > 0 || tayyorSoni === 0) return;
    setBosqich('yozilmoqda'); setXato(null);
    const tanlanganlar = hujjat.qatorlar.map((_, i) => i).filter((i) => holatlar[i] === 'tayyor');
    const yuklar = await kirimYuklari({
      kompaniyaId, skladId, hujjat: { ...hujjat, yetkazuvchi: yetkazuvchi.trim() || null, sana: sana || null }, faylXesh: faylXesh.current, obyektId,
      qatorlar: tanlanganlar.map((i) => ({ q: samarali(i), tanlov: qatorlar[i].tanlov! })), bugun: bugun(),
    });
    let yozildi = 0;
    for (const y of yuklar) {
      const r = await servis.yoz(kompaniyaId, skladId, y);
      if (!r.ok) { setXato(`${omborXatoMatni(r.code)} (${yozildi}/${yuklar.length} ${t('qator yozildi; qayta bossangiz qolganlari yoziladi')})`); setBosqich('korik'); return; }
      yozildi++;
    }
    // Tasdiqlangan moslik lug'atga o'rganiladi: shu yetkazuvchi iborasi qayta so'ralmaydi.
    for (const i of tanlanganlar) {
      const oy = oyrenishKerak(samarali(i), qatorlar[i].tanlov);
      if (oy) await servis.oyren(kompaniyaId, skladId, { tur: 'material', ibora: oy.ibora, kanonik: oy.kanonik, ...(oy.birlik ? { birlik: oy.birlik } : {}) }).catch(() => undefined);
    }
    toast(t('Kirim yozildi: {n} qator', { n: yozildi }), 'ok');
    tozala(); setOchiq(false); onYozildi?.();
  }

  if (!ochiq) {
    return <button type="button" className="fz-btn min-h-[48px] w-full justify-center" onClick={() => setOchiq(true)} data-testid="hujjat-toldirish-och">
      <Sparkles size={16} aria-hidden="true" />{t('Hujjatdan to‘ldirish')}</button>;
  }

  return <section className="flex flex-col gap-3 rounded-lg border border-border p-3" aria-label={t('Hujjatdan to‘ldirish')} data-testid="hujjat-toldirish">
    <div className="flex items-center justify-between gap-2">
      <p className="m-0 text-[15px] font-semibold">{t('Hujjatdan to‘ldirish')}</p>
      <button type="button" className="fz-btn min-h-[40px]" aria-label={t('Yopish')} onClick={() => { tozala(); setOchiq(false); }}><X size={16} aria-hidden="true" /></button>
    </div>

    {(bosqich === 'bosh' || bosqich === 'narx') && <>
      <p className="m-0 text-[13px] text-text-dim">{t('Yetkazuvchi hisob-fakturasi yoki накладной rasmini/PDF ni yoki ЭСФ JSON faylini yuklang. Tekshirib tasdiqlaysiz — shundan keyingina yoziladi.')}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="fz-btn min-h-[52px] justify-center" onClick={() => kamera.current?.click()} data-testid="hujjat-kamera"><Camera size={18} aria-hidden="true" />{t('Suratga olish')}</button>
        <button type="button" className="fz-btn min-h-[52px] justify-center" onClick={() => galereya.current?.click()} data-testid="hujjat-fayl"><FileUp size={18} aria-hidden="true" />{t('Fayl tanlash')}</button>
      </div>
      <input ref={kamera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label={t('Hujjat suratga olish')} data-testid="hujjat-kamera-input" onChange={(e) => void faylTanlandi(e.target.files?.[0])} />
      <input ref={galereya} type="file" accept="image/*,application/pdf,application/json,.json" className="sr-only" tabIndex={-1} aria-label={t('Hujjat faylini tanlash')} data-testid="hujjat-fayl-input" onChange={(e) => void faylTanlandi(e.target.files?.[0])} />
    </>}

    {bosqich === 'narx' && fayl && <div className="rounded-md border border-accent p-3" role="group" aria-label={t('O‘qish narxi')} data-testid="hujjat-narx">
      <p className="m-0 text-[13px] break-words"><b>{fayl.name}</b></p>
      <p className="m-0 mt-1 text-[13px] text-text-dim">{t('Rasm yoki PDF ni sun’iy intellekt o‘qiydi — shu uchun pullik. ЭСФ JSON fayli bepul o‘qiladi.')}</p>
      <p className="m-0 mt-2 text-[15px] font-semibold" data-testid="hujjat-narx-qiymat">
        {narx ? <>≈ {narx.token} {t('token')}{narx.som != null ? ` (≈ ${pul(narx.som)} ${t('so‘m')})` : ''}</> : t('Narx hozir ko‘rinmadi — o‘qish tokenlardan yechiladi.')}</p>
      <p className="m-0 text-[12px] text-text-mute">{t('Taxminiy: haqiqiy sarf hujjat hajmiga bog‘liq, limitingizdan oshmaydi.')}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center" onClick={() => void oqishniBoshla()} data-testid="hujjat-oqish">{t('O‘qish')}{narx ? ` · ≈ ${narx.token} ${t('token')}` : ''}</button>
        <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={tozala}>{t('Bekor')}</button>
      </div>
    </div>}

    {bosqich === 'oqilmoqda' && <p role="status" className="m-0 flex items-center gap-2 text-[14px]"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" />{t('Hujjat o‘qilmoqda…')}</p>}
    {xato && <p role="alert" className="m-0 text-[13px] text-danger" data-testid="hujjat-xato">{xato}</p>}

    {(bosqich === 'korik' || bosqich === 'yozilmoqda') && hujjat && nazorat && <>
      <p className="m-0 text-[12px] text-text-mute" data-testid="hujjat-manba">{hujjat.manba === 'esf_json' ? t('ЭСФ JSON dan to‘g‘ridan-to‘g‘ri o‘qildi — AI ishlatilmadi, to‘lov yo‘q.') : t('Hujjatdan o‘qildi. Hamma raqamni tekshiring.')}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="text-[12px] text-text-dim">{t('Yetkazuvchi')}<input className={inp} value={yetkazuvchi} onChange={(e) => setYetkazuvchi(e.target.value)} aria-label={t('Yetkazuvchi')} /></label>
        <label className="text-[12px] text-text-dim">{t('Hujjat raqami')}<input className={inp} value={hujjat.raqam ?? ''} readOnly aria-label={t('Hujjat raqami')} /></label>
        <label className="text-[12px] text-text-dim">{t('Sana')}<input type="date" className={inp} value={sana} max={bugun()} onChange={(e) => setSana(e.target.value)} aria-label={t('Sana')} /></label>
      </div>
      {!sana && rejim === 'kirim' && <p className="m-0 text-[12px] text-warn">{t('Hujjatda sana o‘qilmadi — bugungi sana yoziladi (o‘zgartirishingiz mumkin).')}</p>}
      {rejim === 'kirim' && <label className="text-[12px] text-text-dim">{t('Obyekt (ixtiyoriy)')}
        <select className={inp} value={obyektId ?? ''} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)} aria-label={t('Obyekt')}>
          <option value="">{t('Obyektsiz')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} kompaniyaId={kompaniyaId} /></select></label>}

      {nazorat.hujjat.length > 0 && <ul className="m-0 list-none rounded-md border border-warn p-2 text-[12px] text-warn" data-testid="hujjat-farq">{nazorat.hujjat.map((f, i) => <li key={i}>⚠ {farqSatri(f)}</li>)}</ul>}
      {nazorat.tekshirilmadi.length > 0 && <p className="m-0 text-[12px] text-text-mute">{t('Hujjat jami to‘liq tekshirilmadi: hujjatda yoki qatorlarda summa yo‘q.')}</p>}

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {hujjat.qatorlar.map((q0, i) => {
          const s = qatorlar[i]; const qn = nazorat.qatorlar[i]; const q = samarali(i); const h = holatlar[i];
          if (!s) return null;
          const xaridMos = rejim === 'xarid' && xarid ? lugatMosla({ nomi: q0.nomi, birlik: q0.birligi }, [{ nomi: xarid.nomi, birligi: xarid.birligi, manba: 'ombor', soni: 1, oxirgi_sana: null }], []) : null;
          const xaridBirlikFarqi = rejim === 'xarid' && xarid != null && !!xarid.birligi && !!q.birligi && birlikLugat(xarid.birligi) !== birlikLugat(q.birligi);
          return <li key={i} className={`rounded-md border p-3 ${s.otkaz ? 'opacity-50' : ''} ${h === 'tayyor' ? 'border-border' : 'border-warn'}`} data-testid="hujjat-qator">
            <p className="m-0 break-words text-[14px] font-medium">{q0.nomi}</p>
            <p className="m-0 mt-1 text-[13px] text-text-dim">
              {n(q0.miqdori)} {q0.birligi ?? '—'} × {pul(q0.narxi)} = {pul(q0.jamiNdsSiz)} <span className="text-text-mute">({t('QQS siz')})</span>
              {q0.ndsSummasi != null && <> · {t('QQS')} {q0.ndsStavkasi != null ? `${n(q0.ndsStavkasi)}% ` : ''}{pul(q0.ndsSummasi)}</>}
              {q0.jamiNdsBilan != null && <> · {t('QQS bilan')} {pul(q0.jamiNdsBilan)}</>}</p>
            {qn.farqlar.map((f, k) => <p key={k} className="m-0 mt-1 text-[12px] text-warn" data-testid="hujjat-qator-farq">⚠ {farqSatri(f)}</p>)}

            {rejim === 'kirim' && !s.otkaz && <div className="mt-2">
              <p className="m-0 flex flex-wrap items-center gap-2 text-[13px]" data-testid="hujjat-moslik">
                {moslikSatri(s.tanlov, s.moslik.sinonimdan)}
                {s.tanlov != null && <button type="button" className="fz-btn min-h-[40px]" onClick={() => yangila(i, { ochiq: !s.ochiq })}>{t('O‘zgartirish')}</button>}
              </p>
              {(s.tanlov == null || s.ochiq) && <div className="mt-2 flex flex-col gap-2" role="group" aria-label={t('Variantlar')}>
                {s.moslik.variantlar.map((v) => <button key={v.nomi + (v.birligi ?? '')} type="button" className="fz-btn min-h-[48px] justify-between text-left" onClick={() => yangila(i, { tanlov: tanlovVariantdan(v), ochiq: false, birlikRozi: false })}>
                  <span className="min-w-0 break-words">{v.nomi}{v.birligi ? ` (${v.birligi})` : ''}</span><span className="shrink-0 text-[12px] text-text-dim">{v.manba === 'katalog' ? t('smetadan') : t('ombordan')}</span></button>)}
                <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => yangila(i, { tanlov: tanlovYangi(q0), ochiq: false, birlikRozi: false })}>{t('Yangi material: «{n}»', { n: q0.nomi })}</button>
              </div>}
              {s.moslik.smeta && <p className="m-0 mt-1 text-[12px] text-text-dim" data-testid="hujjat-smeta">{t('Smetada')}: {s.moslik.smeta.nomi} ({s.moslik.smeta.birligi}){s.moslik.smeta.qoldiq != null ? ` · ${t('qoldiq')} ${n(s.moslik.smeta.qoldiq)}` : ''}</p>}
              {s.tanlov && birlikFarqi(q, s.tanlov) && <div className="mt-2 rounded-md border border-warn p-2 text-[12px] text-warn" data-testid="hujjat-birlik-farq">
                {t('Birlik farq qiladi: hujjatda «{a}», omborda «{b}». Birlik aylantirilmaydi.', { a: q.birligi ?? '—', b: s.tanlov.birligi ?? '—' })}
                <label className="mt-1 flex min-h-[40px] items-center gap-2 text-text"><input type="checkbox" checked={s.birlikRozi} onChange={(e) => yangila(i, { birlikRozi: e.target.checked })} />{t('Hujjat birligida yozish: {b}', { b: q.birligi ?? '—' })}</label></div>}
              {(q0.miqdori == null || !q0.birligi) && <div className="mt-2 grid grid-cols-2 gap-2">
                <input className={inp} inputMode="decimal" aria-label={t('Miqdor')} placeholder={t('Miqdor')} value={s.miqdor} onChange={(e) => yangila(i, { miqdor: e.target.value })} />
                <input className={inp} aria-label={t('Birlik')} placeholder={t('Birlik')} value={s.birlik} onChange={(e) => yangila(i, { birlik: e.target.value })} /></div>}
            </div>}

            {rejim === 'xarid' && xarid && <div className="mt-2">
              {xaridMos && xaridMos.holat !== 'yangi' && <p className="m-0 text-[12px] text-accent">{t('Bu xarid materialiga mos ko‘rinadi')}</p>}
              {xaridBirlikFarqi && <p className="m-0 text-[12px] text-warn" data-testid="hujjat-birlik-farq">{t('Birlik farq qiladi: hujjatda «{a}», xaridda «{b}». Birlik aylantirilmaydi — miqdorni o‘zingiz kiriting.', { a: q.birligi ?? '—', b: xarid.birligi ?? '—' })}</p>}
              <button type="button" className="fz-btn min-h-[48px] mt-2 w-full justify-center" disabled={q.miqdori == null || !(q.miqdori > 0) || xaridBirlikFarqi}
                onClick={() => {
                  // Foydalanuvchi bosdi = tasdiqlangan moslik: shu yetkazuvchi iborasi lug'atga o'rganiladi (qayta so'ralmaydi).
                  const oy = skladId != null ? oyrenishYozuvi('material', q0.nomi, xarid.nomi, xarid.birligi) : null;
                  if (oy && skladId != null) void servis.oyren(kompaniyaId, skladId, { tur: 'material', ibora: oy.ibora, kanonik: oy.kanonik, ...(oy.birlik ? { birlik: oy.birlik } : {}) }).catch(() => undefined);
                  onXaridTanlandi?.({ miqdor: q.miqdori!, birligi: q.birligi, nomi: q0.nomi, hujjat: [hujjat.raqam ? '№' + hujjat.raqam : '', hujjat.sana ?? ''].filter(Boolean).join(' ') }); tozala(); setOchiq(false); }}>{t('Shu qator keldi')}: {n(q.miqdori)} {q.birligi ?? ''}</button>
            </div>}

            {rejim === 'qabul' && <button type="button" className="fz-btn mt-2 min-h-[48px] w-full justify-center" data-testid="hujjat-qabulga"
              onClick={() => {
                const narxSiz = q0.jamiNdsSiz != null && q0.miqdori != null ? summadanNarx(q0.jamiNdsSiz, q0.miqdori) : null;
                const tn = s.tanlov && !s.tanlov.yangi ? s.tanlov : null;
                onQoralama?.({ nomi: tn?.nomi ?? q0.nomi, birligi: tn && !birlikFarqi(q, tn) ? tn.birligi ?? q0.birligi : q0.birligi, miqdor: q.miqdori, narxSiz,
                  raqam: hujjat.raqam, yetkazuvchi: yetkazuvchi.trim() || null, qatorSoni: hujjat.qatorlar.length });
                tozala(); setOchiq(false);
              }}>{t('Qabul kartasiga')}: {n(q.miqdori)} {q.birligi ?? ''}</button>}

            {rejim === 'kirim' && <label className="mt-2 flex min-h-[40px] items-center gap-2 text-[12px] text-text-dim"><input type="checkbox" checked={s.otkaz} onChange={(e) => yangila(i, { otkaz: e.target.checked })} />{t('Bu qatorni yozmaslik')}</label>}
          </li>;
        })}
      </ul>

      {rejim === 'kirim' && <>
        <p className="m-0 text-[13px] text-text-dim" data-testid="hujjat-holat">{t('{a} qator tayyor', { a: tayyorSoni })}{kutayotgan > 0 ? ` · ${t('{k} qatorda sizning bosishingiz kerak', { k: kutayotgan })}` : ''}</p>
        <button type="button" className="fz-btn fz-btn--primary min-h-[52px] w-full justify-center text-[15px] font-semibold" disabled={kutayotgan > 0 || tayyorSoni === 0 || bosqich === 'yozilmoqda' || skladId == null} onClick={() => void yozish()} data-testid="hujjat-tasdiq">
          {bosqich === 'yozilmoqda' && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{t('Tasdiqlash va kirim yozish')}</button>
      </>}
      <button type="button" className="fz-btn min-h-[44px] justify-center" onClick={tozala}>{t('Bekor')}</button>
    </>}
  </section>;
}
