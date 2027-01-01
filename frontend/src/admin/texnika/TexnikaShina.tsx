/**
 * Mexanik: qaysi shina qaysi mashinaning qaysi joyida, qachondan, necha km yurdi va qachon almashtirish kerak (20270304110200).
 * Mashinalar umumiy park (t2_tr_mashina); ombordan chiqqan shina o'sha chiqimga bog'lanadi, ikkinchi hisob yo'q. Pul yo'q. 390 px, 44 px bosish.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleDot, Plus, ShieldAlert } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { yangiOperationId } from '../../api/supabase';
import { shinaChiqimlar, shinaRoyxat, shinaYoz, type ShinaAmal, type ShinaXato } from '../../api/t2-texnika-shina';
import { OpsMaydon, OpsOyna } from '../../components/kompaniya-ops/OpsUi';
import { omborXatoMatni } from '../../components/ombor/ombor-xato';
import { sana } from '../../components/taminot-nazorat/matn';
import { hajmMatni } from '../../lib/format-yagona';
import { kmOqi, mashinaBoyicha, qaytarishTuri, resursHolati, type Shina, type ShinaChiqim, type ShinaMashina, type ShinaXom } from '../../lib/texnika-shina/model';
import { toast } from '../../umumiy/ui/Toast';

export type ShinaServis = { royxat: typeof shinaRoyxat; chiqimlar: typeof shinaChiqimlar; yoz: typeof shinaYoz; operationId: () => string };
const SERVIS: ShinaServis = { royxat: shinaRoyxat, chiqimlar: shinaChiqimlar, yoz: shinaYoz, operationId: yangiOperationId };
const K = 'min-h-[48px] w-full', T = 'fz-btn min-h-[44px]';
const km = (n: number) => t('{n} km', { n: hajmMatni(n, 0) });
const mashinaNomi = (m: { nomi: string; davlat_raqami: string | null }) => (m.davlat_raqami ? `${m.nomi} · ${m.davlat_raqami}` : m.nomi);
const shinaNomi = (s: Shina) => [s.olcham, s.marka, s.seriya && `№ ${s.seriya}`].filter(Boolean).join(' · ');

export function shinaXatoMatni(x: ShinaXato): string {
  switch (x.code) {
    case 'FUNKSIYA_YOQ': return t('Shina hisobi serverda hali yoqilmagan.');
    case 'SHAKL': return t('Server javobi tushunarsiz. Sahifani yangilang.');
    case 'VERSIYA_ESKI': return t('Buni boshqa odam o‘zgartirgan. Oynani yopib, qaytadan oching.');
    case 'JOY_BAND': return t('Bu joyda shu kunda boshqa shina turgan. Avval uni yeching yoki joy va kunni tekshiring.');
    case 'SHINA_BAND': return t('Bu shina zaxirada emas. Ro‘yxatni yangilang.');
    case 'SHINA_ORNATILMAGAN': return t('Bu shina mashinaga o‘rnatilmagan. Ro‘yxatni yangilang.');
    case 'SERIYA_BOR': return t('Shu seriya raqamli shina ro‘yxatda bor.');
    case 'KM_KICHIK': return t('Km o‘rnatilgan paytdagidan kichik. Hisoblagichni tekshiring.');
    case 'SANA_KERAK': return t('Sanani yozing.');
    case 'JOY_KERAK': return t('G‘ildirak joyini yozing.');
    case 'SANA_TARTIBI': return t('Sana oldingi yozuvdan oldin bo‘lib qoldi. Kunni tekshiring.');
    case 'DATE_IN_FUTURE': return t('Kelajakdagi kunni yozib bo‘lmaydi.');
    case 'SABAB_KERAK': return t('Sababini yozing.');
    case 'CHIQIM_TOPILMADI': return t('Ombor chiqimi topilmadi yoki ombor uni bekor qilgan. Ro‘yxatni yangilang.');
    case 'CHIQIM_YETMAYDI': return t('Bu chiqimda shuncha shina qolmagan.');
    case 'OMBOR_RUXSAT_YOQ': return t('Ombor yozuvlarini ko‘rishga ruxsatingiz yo‘q.');
    case 'MASHINA_TOPILMADI': case 'SHINA_TOPILMADI': return t('Yozuv topilmadi. Ro‘yxatni yangilang.');
    case 'INVALID_INPUT': return t('Ma’lumot noto‘g‘ri: matn, son yoki sanani tekshiring.');
    default: return omborXatoMatni(x.code);
  }
}
/** Bitta qator: km va me'yor. Km noma'lum bo'lsa shunday deyiladi. */
function kmMatni(s: Shina): string {
  const r = resursHolati(s);
  if (s.yurgan_km == null) return s.davrlar.length ? t('yurgan km noma’lum') : t('hali yurmagan');
  if (!r) return t('yurgan: {n}', { n: km(s.yurgan_km) });
  return r.tur === 'otgan' ? t('yurgan: {n}, me’yordan {q} o‘tgan', { n: km(s.yurgan_km), q: km(r.km) }) : t('yurgan: {n}, me’yorgacha {q}', { n: km(s.yurgan_km), q: km(r.km) });
}

type OynaTuri = { tur: 'yangi' } | { tur: 'tahrir' | 'ornat' | 'yech' | 'chiqar' | 'qaytar'; shina: Shina };
type FormaAsos = { kompaniyaId: number; servis: ShinaServis; d: ShinaXom; onYop: () => void; onYozildi: () => void };

function useYuborish({ kompaniyaId, servis, onYozildi }: FormaAsos) {
  const [band, setBand] = useState(false), [xato, setXato] = useState<string | null>(null);
  const op = useRef<{ key: string; id: string } | null>(null);
  // Javob kelmasa qayta bosilganda o'sha operation_id ketadi: ikkinchi yozuv yaratilmaydi.
  const yubor = async (amal: ShinaAmal, data: Record<string, unknown>) => {
    if (band) return;
    const key = JSON.stringify([amal, data]);
    if (op.current?.key !== key) op.current = { key, id: servis.operationId() };
    setBand(true); setXato(null);
    const r = await servis.yoz(kompaniyaId, amal, data, op.current.id);
    setBand(false);
    if (r.ok) { op.current = null; onYozildi(); } else setXato(shinaXatoMatni(r));
  };
  return { band, xato, yubor };
}
function Oyna({ sarlavha, tugma, taqiq, band, xato, onYop, bajar, children }: { sarlavha: string; tugma: string; taqiq: boolean; band: boolean; xato: string | null; onYop: () => void; bajar: () => void; children: ReactNode }) {
  return <OpsOyna ochiq onYop={onYop} band={band} kenglik={520} sarlavha={sarlavha} ikon={<CircleDot />} amallar={<>
    <button type="button" className="fz-btn min-h-[48px] px-4" onClick={onYop} disabled={band}>{t('Yopish')}</button>
    <button type="button" className="fz-btn fz-btn--primary min-h-[48px] px-4" disabled={taqiq || band} onClick={bajar}>{band ? t('Yozilmoqda…') : tugma}</button>
  </>}>{children}{xato && <div className="fz-note fz-note--danger" role="alert"><ShieldAlert size={16} aria-hidden="true" />{xato}</div>}</OpsOyna>;
}

type Joylash = { mashina: string; joy: string; sana: string; km: string };
const joylashXato = (v: Joylash) => !v.mashina || !v.joy.trim() || !v.sana || kmOqi(v.km) === undefined;
const joylashYuk = (v: Joylash) => ({ mashina_id: Number(v.mashina), joy: v.joy.trim(), sana: v.sana, km: kmOqi(v.km) });
function JoylashMaydonlari({ d, v, qoy }: { d: ShinaXom; v: Joylash; qoy: (x: Partial<Joylash>) => void }) {
  const m = d.mashinalar.find((x) => String(x.id) === v.mashina), band = d.shinalar.filter((s) => s.holat === 'ornatilgan' && s.mashina_id === m?.id).map((s) => s.joy);
  return <>
    <OpsMaydon nom={t('Mashina')} majburiy><select value={v.mashina} onChange={(e) => qoy({ mashina: e.target.value })} className={K}><option value="">{t('Tanlang')}</option>{d.mashinalar.filter((x) => x.holat !== 'nofaol').map((x) => <option key={x.id} value={x.id}>{mashinaNomi(x)}</option>)}</select></OpsMaydon>
    <OpsMaydon nom={t('G‘ildirak joyi')} majburiy izoh={band.length ? t('Hozir band: {x}', { x: band.join(', ') }) : undefined}><input value={v.joy} maxLength={40} placeholder={t('Masalan: old chap')} onChange={(e) => qoy({ joy: e.target.value })} className={K} /></OpsMaydon>
    <div className="grid gap-2 sm:grid-cols-2">
      <OpsMaydon nom={t('O‘rnatilgan kun')} majburiy><input type="date" value={v.sana} max={d.bugun} onChange={(e) => qoy({ sana: e.target.value })} className={K} /></OpsMaydon>
      <KmMaydon nom={t('O‘sha paytdagi km')} qiymat={v.km} onChange={(x) => qoy({ km: x })} mashina={m} />
    </div>
  </>;
}
function KmMaydon({ nom, qiymat, onChange, mashina }: { nom: string; qiymat: string; onChange: (v: string) => void; mashina?: ShinaMashina }) {
  return <OpsMaydon nom={nom} izoh={mashina?.km != null ? t('Mashina kartasida: {n}. Bilmasangiz bo‘sh qoldiring.', { n: km(mashina.km) }) : t('Bilmasangiz bo‘sh qoldiring, yurgan km noma’lum bo‘lib turadi.')}>
    <input inputMode="decimal" value={qiymat} onChange={(e) => onChange(e.target.value)} aria-invalid={kmOqi(qiymat) === undefined} className={K} /></OpsMaydon>;
}

function YangiForma(f: FormaAsos) {
  const { band, xato, yubor } = useYuborish(f);
  const [v, setV] = useState({ olcham: '', marka: '', seriya: '', resurs: '', soni: '1' }), [ornat, setOrnat] = useState(false), [j, setJ] = useState<Joylash>({ mashina: '', joy: '', sana: f.d.bugun, km: '' });
  const [chiqim, setChiqim] = useState<ShinaChiqim | null>(null);
  const soni = /^\d{1,2}$/.test(v.soni) ? Number(v.soni) : 0, kop = soni > 1;
  const taqiq = v.olcham.trim().length < 2 || soni < 1 || soni > 40 || kmOqi(v.resurs) === undefined || kmOqi(v.resurs) === 0 || (ornat && !kop && joylashXato(j)) || (chiqim != null && chiqim.qoldi < soni);
  return <Oyna sarlavha={t('Yangi shina')} tugma={t('Saqlash')} taqiq={taqiq} band={band} xato={xato} onYop={f.onYop} bajar={() => void yubor('qosh', { olcham: v.olcham.trim(), marka: v.marka.trim() || null, seriya: kop ? null : v.seriya.trim() || null, resurs_km: kmOqi(v.resurs), soni, harakat_id: chiqim?.id ?? null, ...(ornat && !kop ? joylashYuk(j) : {}) })}>
    {f.d.ombor && <ChiqimTanlash f={f} tanlangan={chiqim} onTanla={(c) => { setChiqim(c); if (c && !v.olcham.trim()) setV((o) => ({ ...o, olcham: c.nomi.slice(0, 60) })); }} />}
    <div className="grid gap-2 sm:grid-cols-2">
      <OpsMaydon nom={t('O‘lchami')} majburiy><input value={v.olcham} maxLength={60} placeholder="315/80 R22.5" onChange={(e) => setV({ ...v, olcham: e.target.value })} className={K} /></OpsMaydon>
      <OpsMaydon nom={t('Nechta')} izoh={kop ? t('Har biriga alohida karta ochiladi, zaxirada turadi.') : undefined}><input inputMode="numeric" value={v.soni} onChange={(e) => setV({ ...v, soni: e.target.value })} className={K} /></OpsMaydon>
      <OpsMaydon nom={t('Markasi')}><input value={v.marka} maxLength={120} onChange={(e) => setV({ ...v, marka: e.target.value })} className={K} /></OpsMaydon>
      {!kop && <OpsMaydon nom={t('Seriya raqami')}><input value={v.seriya} maxLength={60} onChange={(e) => setV({ ...v, seriya: e.target.value })} className={K} /></OpsMaydon>}
      <OpsMaydon nom={t('Necha km ga mo‘ljallangan')} izoh={t('Zavod me’yori yoki o‘z tartibingiz. Yozilsa, vaqti kelganda ko‘rsatiladi.')}><input inputMode="decimal" value={v.resurs} aria-invalid={kmOqi(v.resurs) === undefined} onChange={(e) => setV({ ...v, resurs: e.target.value })} className={K} /></OpsMaydon>
    </div>
    {!kop && f.d.mashinalar.length > 0 && <label className="flex min-h-[44px] items-center gap-2 text-[13px]"><input type="checkbox" checked={ornat} onChange={(e) => setOrnat(e.target.checked)} />{t('Hozir mashinada turibdi')}</label>}
    {ornat && !kop && <JoylashMaydonlari d={f.d} v={j} qoy={(x) => setJ((o) => ({ ...o, ...x }))} />}
  </Oyna>;
}
/** Ombordan chiqqan shina: mavjud chiqim tanlanadi. Majburiy emas (mashina bilan kelgan shina omborda yo'q). */
function ChiqimTanlash({ f, tanlangan, onTanla }: { f: FormaAsos; tanlangan: ShinaChiqim | null; onTanla: (c: ShinaChiqim | null) => void }) {
  const [ochiq, setOchiq] = useState(false), [qidir, setQidir] = useState(''), [xs, setXs] = useState<ShinaChiqim[] | null>(null), [xato, setXato] = useState<string | null>(null);
  const { kompaniyaId, servis } = f;
  useEffect(() => {
    if (!ochiq) return;
    let faol = true;
    const v = setTimeout(() => { void servis.chiqimlar(kompaniyaId, qidir).then((r) => { if (!faol) return; if (r.ok) { setXs(r.d); setXato(null); } else setXato(shinaXatoMatni(r)); }); }, qidir ? 300 : 0);
    return () => { faol = false; clearTimeout(v); };
  }, [ochiq, qidir, kompaniyaId, servis]);
  if (tanlangan) return <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="min-w-0 flex-1 break-words">{t('Ombordan: {nom}, {s}', { nom: tanlangan.nomi, s: sana(tanlangan.sana) })}</span><button type="button" className={T} onClick={() => onTanla(null)}>{t('Boshqasini tanlash')}</button></div>;
  if (!ochiq) return <button type="button" className={`${T} w-full justify-center`} onClick={() => setOchiq(true)}>{t('Ombor chiqimidan tanlash')}</button>;
  return <div className="flex flex-col gap-2">
    <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Ombor chiqimini nomi bo‘yicha qidirish')} aria-label={t('Ombor chiqimini nomi bo‘yicha qidirish')} className={K} />
    {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
    {!xato && xs == null && <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>}
    {!xato && xs?.length === 0 && <p className="m-0 text-[13px] text-text-mute">{t('Bog‘lanmagan shina chiqimi topilmadi.')}</p>}
    {!xato && xs != null && xs.length > 0 && <ul className="m-0 max-h-56 list-none overflow-auto p-0">{xs.map((c) => <li key={c.id}><button type="button" className="min-h-[44px] w-full border-b border-border/60 py-2 text-left text-[13px]" onClick={() => onTanla(c)}><b className="break-words">{c.nomi}</b><span className="block text-[12px] text-text-mute">{[sana(c.sana), t('qolgani: {n}', { n: `${hajmMatni(c.qoldi)} ${c.birligi ?? ''}`.trim() }), c.ombor].filter(Boolean).join(' · ')}</span></button></li>)}</ul>}
  </div>;
}
function TahrirForma({ shina: s, ...f }: FormaAsos & { shina: Shina }) {
  const { band, xato, yubor } = useYuborish(f);
  const [v, setV] = useState({ olcham: s.olcham, marka: s.marka ?? '', seriya: s.seriya ?? '', resurs: s.resurs_km == null ? '' : String(s.resurs_km) });
  const r = kmOqi(v.resurs);
  return <Oyna sarlavha={t('Shina ma’lumoti')} tugma={t('Saqlash')} taqiq={v.olcham.trim().length < 2 || r === undefined || r === 0} band={band} xato={xato} onYop={f.onYop} bajar={() => void yubor('tahrir', { id: s.id, versiya: s.versiya, olcham: v.olcham.trim(), marka: v.marka.trim() || null, seriya: v.seriya.trim() || null, resurs_km: r })}>
    <OpsMaydon nom={t('O‘lchami')} majburiy><input value={v.olcham} maxLength={60} onChange={(e) => setV({ ...v, olcham: e.target.value })} className={K} /></OpsMaydon>
    <OpsMaydon nom={t('Markasi')}><input value={v.marka} maxLength={120} onChange={(e) => setV({ ...v, marka: e.target.value })} className={K} /></OpsMaydon>
    <OpsMaydon nom={t('Seriya raqami')}><input value={v.seriya} maxLength={60} onChange={(e) => setV({ ...v, seriya: e.target.value })} className={K} /></OpsMaydon>
    <OpsMaydon nom={t('Necha km ga mo‘ljallangan')}><input inputMode="decimal" value={v.resurs} aria-invalid={r === undefined} onChange={(e) => setV({ ...v, resurs: e.target.value })} className={K} /></OpsMaydon>
  </Oyna>;
}
function OrnatForma({ shina: s, ...f }: FormaAsos & { shina: Shina }) {
  const { band, xato, yubor } = useYuborish(f), [j, setJ] = useState<Joylash>({ mashina: '', joy: '', sana: f.d.bugun, km: '' });
  return <Oyna sarlavha={t('Mashinaga o‘rnatish')} tugma={t('O‘rnatildi')} taqiq={joylashXato(j)} band={band} xato={xato} onYop={f.onYop} bajar={() => void yubor('ornat', { id: s.id, versiya: s.versiya, ...joylashYuk(j) })}>
    <p className="m-0 text-[13px] text-text-dim">{shinaNomi(s)}</p><JoylashMaydonlari d={f.d} v={j} qoy={(x) => setJ((o) => ({ ...o, ...x }))} />
  </Oyna>;
}
const QAYTARISH = { karta: () => t('Bu karta xato ochilgan bo‘lsa, ro‘yxatdan olinadi.'), ornatish: () => t('O‘rnatish yozuvi hisobdan chiqadi, shina zaxiraga qaytadi.'), yechish: () => t('Yechish yozuvi bekor bo‘ladi, shina yana o‘z joyida turadi.'), chiqarish: () => t('Shina hisobdan chiqarilmagan bo‘ladi va zaxiraga qaytadi.') };
function HarakatForma({ shina: s, tur, ...f }: FormaAsos & { shina: Shina; tur: 'yech' | 'chiqar' | 'qaytar' }) {
  const { band, xato, yubor } = useYuborish(f), [v, setV] = useState({ sana: f.d.bugun, km: '', sabab: '' }), [chiqar, setChiqar] = useState(false);
  const m = f.d.mashinalar.find((x) => x.id === s.mashina_id), son = kmOqi(v.km);
  const nom = { yech: t('Shinani yechish'), chiqar: t('Hisobdan chiqarish'), qaytar: t('Oxirgi yozuvni ortga qaytarish') }[tur];
  const yuk = { id: s.id, versiya: s.versiya, sabab: v.sabab.trim(), ...(tur === 'qaytar' ? {} : { sana: v.sana }), ...(tur === 'yech' ? { km: son, chiqar } : {}) };
  return <Oyna sarlavha={nom} tugma={{ yech: t('Yechildi'), chiqar: t('Chiqarish'), qaytar: t('Ortga qaytarish') }[tur]} taqiq={v.sabab.trim().length < 3 || (tur !== 'qaytar' && !v.sana) || son === undefined} band={band} xato={xato} onYop={f.onYop} bajar={() => void yubor(tur, yuk)}>
    <p className="m-0 text-[13px] text-text-dim">{[shinaNomi(s), m && mashinaNomi(m), s.joy].filter(Boolean).join(' · ')}</p>
    {tur === 'qaytar' && <p className="m-0 text-[13px]">{QAYTARISH[qaytarishTuri(s)]()}</p>}
    {tur !== 'qaytar' && <OpsMaydon nom={t('Kuni')} majburiy><input type="date" value={v.sana} max={f.d.bugun} min={tur === 'yech' ? s.dan ?? undefined : undefined} onChange={(e) => setV({ ...v, sana: e.target.value })} className={K} /></OpsMaydon>}
    {tur === 'yech' && <KmMaydon nom={t('O‘sha paytdagi km')} qiymat={v.km} onChange={(x) => setV({ ...v, km: x })} mashina={m} />}
    <OpsMaydon nom={t('Sababi')} majburiy><input value={v.sabab} maxLength={500} onChange={(e) => setV({ ...v, sabab: e.target.value })} className={K} /></OpsMaydon>
    {tur === 'yech' && <label className="flex min-h-[44px] items-center gap-2 text-[13px]"><input type="checkbox" checked={chiqar} onChange={(e) => setChiqar(e.target.checked)} />{t('Boshqa ishlatilmaydi, hisobdan chiqarilsin')}</label>}
  </Oyna>;
}

function ShinaQatori({ s, yozish, onOch }: { s: Shina; yozish: boolean; onOch: (o: OynaTuri) => void }) {
  const [ochiq, setOchiq] = useState(false), r = resursHolati(s);
  return <li className="border-b border-border/60 py-2" data-testid={`shina-${s.id}`}>
    <button type="button" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)} className="flex min-h-[44px] w-full flex-wrap items-center gap-x-2 text-left">
      {s.joy && <b className="text-[14px]">{s.joy}</b>}<span className="min-w-0 break-words text-[14px]">{shinaNomi(s)}</span>{r?.tur === 'otgan' && s.holat !== 'chiqarilgan' && <span className="fz-stamp fz-stamp--danger">{t('almashtirish vaqti')}</span>}
      <span className="block w-full text-[12px] text-text-mute">{[kmMatni(s), s.dan && t('{s} dan beri', { s: sana(s.dan) }), s.chiqarilgan_sana && t('chiqarilgan: {s}', { s: sana(s.chiqarilgan_sana) }), s.holat === 'chiqarilgan' ? s.sabab : null].filter(Boolean).join(' · ')}</span>
    </button>
    {ochiq && <div className="flex flex-col gap-2 pt-1">
      {s.davrlar.length > 0 && <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px] text-text-dim" aria-label={t('Qayerda turgan')}>{s.davrlar.map((x, i) => <li key={i}>{[`${x.mashina}, ${x.joy}`, `${sana(x.dan)} – ${x.gacha ? sana(x.gacha) : t('hozir')}`, x.km == null ? t('km noma’lum') : km(x.km), x.sabab].filter(Boolean).join(' · ')}</li>)}</ul>}
      {s.ombordan && <p className="m-0 text-[12px] text-text-mute">{t('Ombor chiqimiga bog‘langan')}</p>}
      {yozish && <div className="flex flex-wrap gap-2">
        {s.holat === 'ornatilgan' && <button type="button" className={`${T} fz-btn--primary`} onClick={() => onOch({ tur: 'yech', shina: s })}>{t('Yechish')}</button>}
        {s.holat === 'zaxira' && <button type="button" className={`${T} fz-btn--primary`} onClick={() => onOch({ tur: 'ornat', shina: s })}>{t('Mashinaga o‘rnatish')}</button>}
        {s.holat === 'zaxira' && <button type="button" className={T} onClick={() => onOch({ tur: 'chiqar', shina: s })}>{t('Hisobdan chiqarish')}</button>}
        <button type="button" className={T} onClick={() => onOch({ tur: 'tahrir', shina: s })}>{t('Tahrirlash')}</button>
        <button type="button" className={T} onClick={() => onOch({ tur: 'qaytar', shina: s })}>{t('Xato yozilgan')}</button>
      </div>}
    </div>}
  </li>;
}

export function TexnikaShina({ kompaniyaId, servis = SERVIS }: { kompaniyaId: number; servis?: ShinaServis }) {
  const [d, setD] = useState<ShinaXom | null>(null), [xato, setXato] = useState<ShinaXato | null>(null), [n, setN] = useState(0), [oyna, setOyna] = useState<OynaTuri | null>(null), [qidir, setQidir] = useState('');
  useEffect(() => {
    let faol = true;
    void servis.royxat(kompaniyaId).then((r) => { if (!faol) return; if (r.ok) { setD(r.d); setXato(null); } else setXato(r); });
    return () => { faol = false; };
  }, [kompaniyaId, servis, n]);
  const yangila = useCallback(() => setN((x) => x + 1), []);
  const mos = useMemo(() => {
    if (!d) return null;
    const nomi = new Map(d.mashinalar.map((m) => [m.id, mashinaNomi(m)]));
    return { mashinalar: d.mashinalar, shinalar: d.shinalar.filter((s) => !qidir.trim() || qidiruvdaBor(`${shinaNomi(s)} ${s.joy ?? ''} ${nomi.get(s.mashina_id ?? -1) ?? ''}`, qidir)) };
  }, [d, qidir]);

  if (xato?.code === 'FUNKSIYA_YOQ') return <p role="status" className="fz-note fz-note--info m-0"><CircleDot size={16} aria-hidden="true" />{shinaXatoMatni(xato)}</p>;
  if (!d || !mos) return xato ? <div className="flex flex-col items-start gap-2"><p role="alert" className="m-0 text-[13px] text-danger">{shinaXatoMatni(xato)}</p><button type="button" className={T} onClick={() => { setXato(null); yangila(); }}>{t('Qayta urinish')}</button></div> : <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>;
  const f: FormaAsos = { kompaniyaId, servis, d, onYop: () => setOyna(null), onYozildi: () => { setOyna(null); toast(t('Yozildi'), 'ok'); yangila(); } };
  const guruh = mashinaBoyicha(mos), zaxira = mos.shinalar.filter((s) => s.holat === 'zaxira'), chiqqan = mos.shinalar.filter((s) => s.holat === 'chiqarilgan');
  const qator = (s: Shina) => <ShinaQatori key={s.id} s={s} yozish={d.yozish} onOch={setOyna} />;

  return <section className="flex min-w-0 flex-col gap-3" aria-label={t('Shinalar')}>
    {d.yozish && <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center sm:self-start" onClick={() => setOyna({ tur: 'yangi' })}><Plus size={16} aria-hidden="true" />{t('Shina qo‘shish')}</button>}
    {xato && <p role="alert" className="m-0 text-[13px] text-danger">{shinaXatoMatni(xato)}</p>}
    {!d.mashinalar.length && <p className="m-0 text-[13px] text-text-dim">{t('Transport parkida mashina yo‘q. Shina o‘rnatish uchun avval mashinani parkka qo‘shing.')}</p>}
    {!d.shinalar.length && <p className="m-0 rounded-md border border-dashed border-[var(--border-strong)] px-4 py-6 text-center text-[13px] text-text-mute" data-testid="shina-bosh">{t('Hali shina yozilmagan.')}</p>}
    {d.shinalar.length > 5 && <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Mashina, o‘lcham yoki seriya…')} aria-label={t('Mashina, o‘lcham yoki seriya…')} className={K} />}
    {d.shinalar.length > 0 && !mos.shinalar.length && <p className="m-0 text-[13px] text-text-mute">{t('Mos yozuv topilmadi.')}</p>}
    {guruh.map((g) => <div key={g.mashina.id} className="fz-card p-3" data-testid={`shina-mashina-${g.mashina.id}`}>
      <h2 className="m-0 break-words text-[15px] font-semibold">{mashinaNomi(g.mashina)}</h2>
      <p className="m-0 text-[12px] text-text-mute">{[t('{n} ta shina', { n: g.shinalar.length }), g.mashina.km == null ? t('mashinaning km si noma’lum') : km(g.mashina.km), g.otgan > 0 ? t('almashtirish vaqti kelgan: {n}', { n: g.otgan }) : null].filter(Boolean).join(' · ')}</p>
      <ul className="m-0 list-none p-0">{g.shinalar.map(qator)}</ul></div>)}
    {zaxira.length > 0 && <div className="fz-card p-3" data-testid="shina-zaxira"><h2 className="m-0 text-[15px] font-semibold">{t('Zaxirada: {n}', { n: zaxira.length })}</h2><ul className="m-0 list-none p-0">{zaxira.map(qator)}</ul></div>}
    {chiqqan.length > 0 && <details className="rounded-lg border border-border p-3 text-[13px]"><summary className="min-h-[44px] cursor-pointer py-2">{t('Hisobdan chiqarilgan: {n}', { n: chiqqan.length })}</summary><ul className="m-0 list-none p-0">{chiqqan.map(qator)}</ul></details>}
    {oyna?.tur === 'yangi' && <YangiForma {...f} />}
    {oyna?.tur === 'tahrir' && <TahrirForma {...f} shina={oyna.shina} />}
    {oyna?.tur === 'ornat' && <OrnatForma {...f} shina={oyna.shina} />}
    {(oyna?.tur === 'yech' || oyna?.tur === 'chiqar' || oyna?.tur === 'qaytar') && <HarakatForma {...f} shina={oyna.shina} tur={oyna.tur} />}
  </section>;
}
