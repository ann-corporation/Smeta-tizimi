/** TO va ta'mir oynalari: qoida, TO bajarildi, ko'rsatkich, nosozlik/ta'mir, ta'mirni tugatish, ombor chiqimini bog'lash, mashina qo'shish. Telefon birinchi (48 px maydonlar). */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { t } from '../../i18n/til';
import { OpsOyna } from '../../components/kompaniya-ops/OpsUi';
import { Tanlov } from '../../umumiy/ui/Tanlov';
import { TEXNIKA_MANBA } from '../../lib/tanlov/manba';
import { serverTuri, texnikaTopish } from '../../lib/texnika/reestr';
import { sonKirit, toMuddati, toxtaganKun, type OmborChiqim, type ParkMashina, type Tamir, type TexnikaProstoy, type ToQoida } from '../../lib/texnika-tamir/model';
import { kun, mashinaNomi, mezonMatni, son, tamirXatoMatni, useTamirYuborish, type EskiTexnika, type TamirServis } from './texnika-tamir-umumiy';

export type Nomli = { id: number; nom: string };
export type FormaAsos = { kompaniyaId: number; servis: TamirServis; bugun: string; onYop: () => void; onYozildi: () => void };
const K = 'min-h-[48px] w-full';
const matnQ = (s: string) => s.trim() || null;

const Maydon = ({ nom, izoh, children }: { nom: string; izoh?: string; children: ReactNode }) => <label className="flex min-w-0 flex-col gap-1 text-[12px] text-text-dim">{nom}{children}{izoh && <span className="text-[11px] text-text-mute">{izoh}</span>}</label>;
function Xato({ matn }: { matn: string | null }) {
  if (!matn) return null;
  return <div className="fz-note fz-note--danger" role="alert"><ShieldAlert size={16} aria-hidden="true" />{matn}</div>;
}
function Son({ nom, qiymat, onChange, izoh }: { nom: string; qiymat: string; onChange: (v: string) => void; izoh?: string }) {
  return <Maydon nom={nom} izoh={izoh}><input inputMode="decimal" value={qiymat} onChange={(e) => onChange(e.target.value)} aria-invalid={sonKirit(qiymat) === undefined} className={`${K} ${sonKirit(qiymat) === undefined ? 'border-danger' : ''}`} /></Maydon>;
}
const Sana = ({ nom, qiymat, max, min, onChange, izoh }: { nom: string; qiymat: string; max: string; min?: string; onChange: (v: string) => void; izoh?: string }) =>
  <Maydon nom={nom} izoh={izoh}><input type="date" value={qiymat} max={max} min={min} onChange={(e) => onChange(e.target.value)} className={K} /></Maydon>;
function Oyna({ sarlavha, f, band, taqiq, nom, bajar, xato, children }: { sarlavha: string; f: FormaAsos; band: boolean; taqiq: boolean; nom: string; bajar: () => void; xato: string | null; children: ReactNode }) {
  return <OpsOyna ochiq onYop={f.onYop} band={band} kenglik={560} sarlavha={sarlavha} amallar={<>
    <button type="button" className="fz-btn min-h-[48px] px-4" onClick={f.onYop} disabled={band}>{t('Yopish')}</button>
    <button type="button" className="fz-btn fz-btn--primary min-h-[48px] px-4" disabled={taqiq || band} onClick={bajar}>{band ? t('Yozilmoqda…') : nom}</button>
  </>}>{children}<Xato matn={xato} /></OpsOyna>;
}
/** Kartadagi qiymat bilan farq: bitta ortiqcha raqam darhol ko'rinadi (chegara o'ylab topilmaydi, faqat ko'rsatiladi). */
function Farq({ m, km, soat }: { m: ParkMashina; km: string; soat: string }) {
  const bir = (v: string, h: number | null, nom: string) => { const n = sonKirit(v); return n == null || h == null ? null : t('{nom}: kartada {h}, farq {f}', { nom, h: son(h), f: `${n >= h ? '+' : ''}${son(n - h)}` }); };
  const l = [bir(km, m.km, t('km')), bir(soat, m.motosoat, t('moto-soat'))].filter(Boolean);
  return l.length ? <p className="m-0 text-[12px] text-text-dim" data-testid="korsatkich-farqi">{l.join(' · ')}</p> : null;
}

/** TO QOIDASI: oraliq va chegarani odam yozadi; tizim me'yor taklif qilmaydi. */
export function QoidaForm({ mashina: m, qoida: q, ...f }: FormaAsos & { mashina: ParkMashina; qoida: ToQoida | null }) {
  const { band, xato, yubor } = useTamirYuborish(f.kompaniyaId, f.servis);
  const s = (n: number | null | undefined) => (n == null ? '' : String(n));
  const [v, setV] = useState({ nom: q?.nom ?? '', ikm: s(q?.interval_km), isoat: s(q?.interval_soat), ikun: s(q?.interval_kun), ykm: s(q?.yaqin_km), ysoat: s(q?.yaqin_soat), ykun: s(q?.yaqin_kun), izoh: q?.izoh ?? '', sana: '', km: '', soat: '' });
  const qoy = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  const n = { interval_km: sonKirit(v.ikm), interval_soat: sonKirit(v.isoat), interval_kun: sonKirit(v.ikun), yaqin_km: sonKirit(v.ykm), yaqin_soat: sonKirit(v.ysoat), yaqin_kun: sonKirit(v.ykun) };
  const km = sonKirit(v.km), soat = sonKirit(v.soat);
  const xatoSon = Object.values(n).some((x) => x === undefined) || km === undefined || soat === undefined || [n.interval_kun, n.yaqin_kun].some((x) => x != null && !Number.isInteger(x));
  const interval = [n.interval_km, n.interval_soat, n.interval_kun].some((x) => x != null && x > 0) && ![n.interval_km, n.interval_soat, n.interval_kun].includes(0);
  const tayyor = v.nom.trim().length >= 2 && !xatoSon && interval && (q != null || !!v.sana || (km == null && soat == null));
  const oldindan = tayyor && !xatoSon ? toMuddati(n as never, q ? q.oxirgi : v.sana ? { sana: v.sana, km: km ?? null, motosoat: soat ?? null } : null, { km: m.km, motosoat: m.motosoat }, f.bugun) : null;
  const saqla = async () => {
    const ok = await yubor('qoida_saqla', { ...(q ? { id: q.id, versiya: q.versiya } : { mashina_id: m.id, oxirgi_sana: v.sana || null, km, motosoat: soat }), nom: v.nom.trim(), ...n, izoh: matnQ(v.izoh) });
    if (ok) f.onYozildi();
  };
  return <Oyna f={f} sarlavha={q ? t('TO qoidasini tahrirlash') : t('Yangi TO qoidasi')} band={band} taqiq={!tayyor} nom={t('Saqlash')} bajar={() => void saqla()} xato={xato}>
    <p className="m-0 text-[13px] text-text-dim">{mashinaNomi(m)}</p>
    <Maydon nom={t('Xizmat turi')}><input value={v.nom} maxLength={120} placeholder={t('Masalan: TO-1, moy almashtirish')} onChange={(e) => qoy('nom')(e.target.value)} className={K} /></Maydon>
    <p className="m-0 text-[12px] text-text-mute">{t('Oraliqni mashina pasporti yoki o‘z tartibingiz bo‘yicha yozing. Bir nechtasi yozilsa, qaysi biri oldin yetsa o‘shanda TO kerak bo‘ladi.')}</p>
    <div className="grid grid-cols-2 gap-2">
      <Son nom={t('Har necha moto-soatda')} qiymat={v.isoat} onChange={qoy('isoat')} /><Son nom={t('Necha soat qolganda ogohlantirsin')} qiymat={v.ysoat} onChange={qoy('ysoat')} />
      <Son nom={t('Har necha km da')} qiymat={v.ikm} onChange={qoy('ikm')} /><Son nom={t('Necha km qolganda ogohlantirsin')} qiymat={v.ykm} onChange={qoy('ykm')} />
      <Son nom={t('Har necha kunda')} qiymat={v.ikun} onChange={qoy('ikun')} /><Son nom={t('Necha kun qolganda ogohlantirsin')} qiymat={v.ykun} onChange={qoy('ykun')} />
    </div>
    {!q && <fieldset className="m-0 rounded-lg border border-border p-3"><legend className="px-1 text-[12px] text-text-dim">{t('Oxirgi marta qachon qilingan (bilsangiz)')}</legend>
      <div className="grid gap-2 sm:grid-cols-3"><Sana nom={t('Kuni')} qiymat={v.sana} max={f.bugun} onChange={qoy('sana')} /><Son nom={t('O‘shandagi km')} qiymat={v.km} onChange={qoy('km')} /><Son nom={t('O‘shandagi moto-soat')} qiymat={v.soat} onChange={qoy('soat')} /></div></fieldset>}
    <Maydon nom={t('Izoh')}><input value={v.izoh} maxLength={500} onChange={(e) => qoy('izoh')(e.target.value)} className={K} /></Maydon>
    {oldindan && <p className="m-0 text-[12px] text-text-dim" role="status" data-testid="qoida-oldindan">{oldindan.mezonlar.map(mezonMatni).join(' · ')}</p>}
  </Oyna>;
}

/** TO BAJARILDI: bitta borishda bir nechta xizmat (masalan TO-2 va moy) birga yoziladi. */
export function ToBajarildiForm({ mashina: m, bosh, ...f }: FormaAsos & { mashina: ParkMashina; bosh: number | null }) {
  const { band, xato, yubor } = useTamirYuborish(f.kompaniyaId, f.servis);
  const [tanlov, setTanlov] = useState<number[]>(bosh != null ? [bosh] : m.qoidalar.length === 1 ? [m.qoidalar[0].id] : []);
  const [sana, setSana] = useState(f.bugun); const [km, setKm] = useState(''); const [soat, setSoat] = useState(''); const [kim, setKim] = useState(''); const [izoh, setIzoh] = useState('');
  const olingan = m.qoidalar.filter((q) => tanlov.includes(q.id));
  const kmKerak = olingan.some((q) => q.interval_km != null), soatKerak = olingan.some((q) => q.interval_soat != null);
  const a = sonKirit(km), b = sonKirit(soat);
  const bajar = async () => { if (await yubor('to_bajarildi', { mashina_id: m.id, qoida_idlar: olingan.map((q) => q.id), sana, km: a, motosoat: b, bajaruvchi: matnQ(kim), izoh: matnQ(izoh) })) f.onYozildi(); };
  return <Oyna f={f} sarlavha={t('TO bajarildi')} band={band} taqiq={!olingan.length || !sana || sana > f.bugun || a === undefined || b === undefined} nom={t('Yozish')} bajar={() => void bajar()} xato={xato}>
    <p className="m-0 text-[13px] text-text-dim">{mashinaNomi(m)}</p>
    <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label={t('Qaysi xizmat qilindi')}>{m.qoidalar.map((q) => <li key={q.id}><label className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-3 text-[14px]">
      <input type="checkbox" className="h-5 w-5 shrink-0" checked={tanlov.includes(q.id)} onChange={() => setTanlov((l) => (l.includes(q.id) ? l.filter((x) => x !== q.id) : [...l, q.id]))} />{q.nom}</label></li>)}</ul>
    <div className="grid gap-2 sm:grid-cols-3"><Sana nom={t('Qilingan kun')} qiymat={sana} max={f.bugun} onChange={setSana} /><Son nom={t('O‘shandagi km')} qiymat={km} onChange={setKm} /><Son nom={t('O‘shandagi moto-soat')} qiymat={soat} onChange={setSoat} /></div>
    <Farq m={m} km={km} soat={soat} />
    {((kmKerak && a === null) || (soatKerak && b === null)) && <p className="m-0 text-[12px] text-warn" data-testid="korsatkichsiz">{t('Ko‘rsatkich yozilmasa, keyingi TO muddati noma’lum bo‘lib qoladi.')}</p>}
    <Maydon nom={t('Kim qildi')}><input value={kim} maxLength={200} onChange={(e) => setKim(e.target.value)} className={K} /></Maydon>
    <Maydon nom={t('Izoh')}><input value={izoh} maxLength={1000} onChange={(e) => setIzoh(e.target.value)} className={K} /></Maydon>
  </Oyna>;
}

/** KO'RSATKICH: kamayishi faqat sabab bilan (hisoblagich almashgan yoki avval xato yozilgan). */
export function KorsatkichForm({ mashina: m, ...f }: FormaAsos & { mashina: ParkMashina }) {
  const { band, xato, yubor } = useTamirYuborish(f.kompaniyaId, f.servis);
  const [km, setKm] = useState(''); const [soat, setSoat] = useState(''); const [sana, setSana] = useState(f.bugun); const [sabab, setSabab] = useState('');
  const a = sonKirit(km), b = sonKirit(soat);
  // Kartadagi qiymatdan oldingi kunniki kichik bo'lishi tabiiy: u tarixga yoziladi, sabab so'ralmaydi (server ham shunday).
  const kichik = (n: number | null | undefined, manba: string | null, hozir: number | null, kuni: string | null) => n != null && manba === 'karta' && hozir != null && n < hozir && !(kuni != null && sana < kuni);
  const kamaydi = kichik(a, m.km_manba, m.km, m.km_sana) || kichik(b, m.soat_manba, m.motosoat, m.soat_sana);
  const tayyor = a !== undefined && b !== undefined && (a != null || b != null) && a !== 0 && b !== 0 && !!sana && sana <= f.bugun && (!kamaydi || sabab.trim().length >= 3);
  const bajar = async () => { if (await yubor('hisoblagich', { mashina_id: m.id, versiya: m.versiya, sana, km: a, motosoat: b, sabab: matnQ(sabab) })) f.onYozildi(); };
  return <Oyna f={f} sarlavha={t('Ko‘rsatkichni yangilash')} band={band} taqiq={!tayyor} nom={t('Saqlash')} bajar={() => void bajar()} xato={xato}>
    <p className="m-0 text-[13px] text-text-dim">{mashinaNomi(m)}</p>
    <div className="grid gap-2 sm:grid-cols-3"><Son nom={t('Odometr, km')} qiymat={km} onChange={setKm} /><Son nom={t('Moto-soat')} qiymat={soat} onChange={setSoat} /><Sana nom={t('Ko‘rilgan kun')} qiymat={sana} max={f.bugun} onChange={setSana} /></div>
    <Farq m={m} km={km} soat={soat} />
    {kamaydi && <p className="m-0 text-[12px] text-warn">{t('Yangi qiymat kartadagidan kichik. Hisoblagich almashganmi yoki avvalgisi xatomi — sababini yozing.')}</p>}
    {kamaydi && <Maydon nom={t('Sabab')}><input value={sabab} maxLength={500} onChange={(e) => setSabab(e.target.value)} className={K} /></Maydon>}
  </Oyna>;
}

const BajaruvchiMaydon = ({ tur, kim, setTur, setKim }: { tur: string; kim: string; setTur: (v: string) => void; setKim: (v: string) => void }) => <div className="grid gap-2 sm:grid-cols-2">
  <Maydon nom={t('Kim ta’mirlaydi')}><select value={tur} onChange={(e) => setTur(e.target.value)} className={K}><option value="">{t('Ko‘rsatilmagan')}</option><option value="oz">{t('O‘zimiz')}</option><option value="tashqi">{t('Tashqi usta yoki servis')}</option></select></Maydon>
  <Maydon nom={t('Ismi yoki nomi')}><input value={kim} maxLength={200} onChange={(e) => setKim(e.target.value)} className={K} /></Maydon></div>;

/** NOSOZLIK / TA'MIR: yangi xabar yoki ochiq ta'mirni tahrirlash. */
export function TamirForm({ park, mashina, tamir: x, obyektlar, ...f }: FormaAsos & { park: readonly ParkMashina[]; mashina: ParkMashina | null; tamir: Tamir | null; obyektlar: readonly Nomli[] }) {
  const { band, xato, yubor } = useTamirYuborish(f.kompaniyaId, f.servis);
  const [mid, setMid] = useState(mashina ? String(mashina.id) : ''); const m = park.find((p) => String(p.id) === mid) ?? mashina;
  const [v, setV] = useState({ sana: x?.buzilgan_sana ?? f.bugun, kimXabar: x?.xabar_bergan ?? '', tavsif: x?.tavsif ?? '', toxtagan: x ? !!x.toxtagan_dan : false, dan: x?.toxtagan_dan ?? '', km: '', soat: '', obyekt: x?.obyekt_id ? String(x.obyekt_id) : '',
    tur: x?.bajaruvchi_turi ?? '', kim: x?.bajaruvchi ?? '', holat: x?.holat === 'tamirda' ? 'tamirda' : 'xabar', prostoy: x?.prostoy_id ? String(x.prostoy_id) : '', qilindi: x?.nima_qilindi ?? '' });
  const qoy = <T extends keyof typeof v>(k: T) => (q: (typeof v)[T]) => setV((o) => ({ ...o, [k]: q }));
  const [prostoylar, setProstoylar] = useState<TexnikaProstoy[]>([]);
  const { kompaniyaId, servis } = f;
  useEffect(() => { let faol = true; void servis.prostoylar(kompaniyaId).then((r) => { if (faol && r.ok) setProstoylar(r.qatorlar); }); return () => { faol = false; }; }, [kompaniyaId, servis]);
  const prostoyRoyxat = prostoylar.filter((p) => !v.obyekt || String(p.obyekt_id) === v.obyekt || String(p.id) === v.prostoy);
  const a = sonKirit(v.km), b = sonKirit(v.soat); const dan = v.toxtagan ? v.dan || v.sana : null;
  const tayyor = !!m && !!v.sana && v.sana <= f.bugun && v.tavsif.trim().length >= 3 && a !== undefined && b !== undefined && (!dan || (dan >= v.sana && dan <= f.bugun));
  const bajar = async () => {
    const umumiy = { obyekt_id: v.obyekt ? Number(v.obyekt) : null, prostoy_id: v.prostoy ? Number(v.prostoy) : null, xabar_bergan: matnQ(v.kimXabar), tavsif: v.tavsif.trim(), toxtagan_dan: dan, bajaruvchi_turi: v.tur || null, bajaruvchi: matnQ(v.kim), holat: v.holat };
    const ok = x ? await yubor('tamir_tahrir', { id: x.id, versiya: x.versiya, ...umumiy, nima_qilindi: matnQ(v.qilindi) }) : await yubor('tamir_och', { mashina_id: m!.id, buzilgan_sana: v.sana, km: a, motosoat: b, ...umumiy });
    if (ok) f.onYozildi();
  };
  return <Oyna f={f} sarlavha={x ? t('Ta’mirni tahrirlash') : t('Nosozlik yozish')} band={band} taqiq={!tayyor} nom={x ? t('Saqlash') : t('Yozish')} bajar={() => void bajar()} xato={xato}>
    {mashina ? <p className="m-0 text-[13px] text-text-dim">{mashinaNomi(mashina)}</p>
      : <Maydon nom={t('Mashina')}><select value={mid} onChange={(e) => setMid(e.target.value)} className={K}><option value="">{t('Mashinani tanlang')}</option>{park.map((p) => <option key={p.id} value={p.id}>{mashinaNomi(p)}</option>)}</select></Maydon>}
    <Maydon nom={t('Nima buzildi')}><textarea rows={3} value={v.tavsif} maxLength={2000} onChange={(e) => qoy('tavsif')(e.target.value)} className="w-full py-2" /></Maydon>
    <div className="grid gap-2 sm:grid-cols-2">
      {!x && <Sana nom={t('Buzilgan kun')} qiymat={v.sana} max={f.bugun} onChange={qoy('sana')} />}
      <Maydon nom={t('Kim xabar berdi')}><input value={v.kimXabar} maxLength={200} onChange={(e) => qoy('kimXabar')(e.target.value)} className={K} /></Maydon>
      <Maydon nom={t('Obyekt')}><select value={v.obyekt} onChange={(e) => setV((o) => ({ ...o, obyekt: e.target.value, prostoy: '' }))} className={K}><option value="">{t('Ko‘rsatilmagan')}</option>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</select></Maydon>
      <Maydon nom={t('Holati')}><select value={v.holat} onChange={(e) => qoy('holat')(e.target.value)} className={K}><option value="xabar">{t('Xabar berildi')}</option><option value="tamirda">{t('Ta’mirlanmoqda')}</option></select></Maydon>
    </div>
    <label className="flex min-h-[44px] items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={v.toxtagan} onChange={(e) => qoy('toxtagan')(e.target.checked)} />{t('Mashina ishlamayapti')}</label>
    {v.toxtagan && <Sana nom={t('Qaysi kundan ishlamayapti')} qiymat={v.dan || v.sana} min={v.sana} max={f.bugun} onChange={qoy('dan')} izoh={t('Mashina kartasi «ta’mirda» bo‘ladi: unga yangi reys rejalashtirilmaydi.')} />}
    {!x && <div className="grid grid-cols-2 gap-2"><Son nom={t('O‘shandagi km')} qiymat={v.km} onChange={qoy('km')} /><Son nom={t('O‘shandagi moto-soat')} qiymat={v.soat} onChange={qoy('soat')} /></div>}
    {m && !x && <Farq m={m} km={v.km} soat={v.soat} />}
    <BajaruvchiMaydon tur={v.tur} kim={v.kim} setTur={(q) => qoy('tur')(q as never)} setKim={qoy('kim')} />
    {x && <Maydon nom={t('Hozircha nima qilindi')}><textarea rows={2} value={v.qilindi} maxLength={2000} onChange={(e) => qoy('qilindi')(e.target.value)} className="w-full py-2" /></Maydon>}
    {(prostoyRoyxat.length > 0 || v.prostoy) && <Maydon nom={t('Obyektdagi to‘xtalish yozuvi (ixtiyoriy)')}><select value={v.prostoy} onChange={(e) => qoy('prostoy')(e.target.value)} className={K}><option value="">{t('Bog‘lanmagan')}</option>
      {v.prostoy && !prostoyRoyxat.some((p) => String(p.id) === v.prostoy) && <option value={v.prostoy}>{`#${v.prostoy}`}</option>}
      {prostoyRoyxat.map((p) => <option key={p.id} value={p.id}>{`${kun(p.sana)} · ${p.obyekt} · ${t('{n} soat', { n: son(p.soat) })}`}</option>)}</select></Maydon>}
  </Oyna>;
}

/** TA'MIR TUGADI. */
export function TugatishForm({ tamir: x, ...f }: FormaAsos & { tamir: Tamir }) {
  const { band, xato, yubor } = useTamirYuborish(f.kompaniyaId, f.servis);
  const [sana, setSana] = useState(f.bugun); const [qilindi, setQilindi] = useState(x.nima_qilindi ?? ''); const [gacha, setGacha] = useState(''); const [tur, setTur] = useState<string>(x.bajaruvchi_turi ?? ''); const [kim, setKim] = useState(x.bajaruvchi ?? '');
  const gachaTogri = !x.toxtagan_dan || (!!gacha && gacha >= x.toxtagan_dan && gacha <= f.bugun);
  const kunlar = x.toxtagan_dan && gachaTogri ? toxtaganKun({ holat: 'tugadi', toxtagan_dan: x.toxtagan_dan, toxtagan_gacha: gacha }, f.bugun) : null;
  const bajar = async () => { if (await yubor('tamir_tugat', { id: x.id, versiya: x.versiya, tugagan_sana: sana, nima_qilindi: qilindi.trim(), toxtagan_gacha: x.toxtagan_dan ? gacha : null, bajaruvchi_turi: tur || null, bajaruvchi: matnQ(kim) })) f.onYozildi(); };
  return <Oyna f={f} sarlavha={t('Ta’mir tugadi')} band={band} taqiq={!sana || sana > f.bugun || sana < x.buzilgan_sana || qilindi.trim().length < 1 || !gachaTogri} nom={t('Ta’mirni yopish')} bajar={() => void bajar()} xato={xato}>
    <p className="m-0 text-[13px] text-text-dim">{x.tavsif}</p>
    <Maydon nom={t('Nima qilindi')}><textarea rows={3} value={qilindi} maxLength={2000} onChange={(e) => setQilindi(e.target.value)} className="w-full py-2" /></Maydon>
    <div className="grid gap-2 sm:grid-cols-2"><Sana nom={t('Tugagan kun')} qiymat={sana} min={x.buzilgan_sana} max={f.bugun} onChange={setSana} />
      {x.toxtagan_dan && <Sana nom={t('Ishlamagan oxirgi kun')} qiymat={gacha} min={x.toxtagan_dan} max={f.bugun} onChange={setGacha} izoh={t('{s} dan ishlamayapti. Shu kun ham hisobga kiradi.', { s: kun(x.toxtagan_dan) })} />}</div>
    {kunlar != null && <p className="m-0 text-[13px]" role="status" data-testid="toxtagan-kunlar">{t('Ishlamagan kunlar: {n}', { n: kunlar })}</p>}
    <BajaruvchiMaydon tur={tur} kim={kim} setTur={setTur} setKim={setKim} />
  </Oyna>;
}

/** EHTIYOT QISM: mavjud ombor chiqimi tanlanadi; soni ombor yozuvidan keladi, bu yerda yozilmaydi. */
export function QismForm({ tamir: x, ...f }: FormaAsos & { tamir: Tamir }) {
  const { band, xato, yubor } = useTamirYuborish(f.kompaniyaId, f.servis);
  const [qidir, setQidir] = useState(''); const [r, setR] = useState<{ jami: number; qatorlar: OmborChiqim[] } | null>(null); const [oqish, setOqish] = useState<string | null>(null);
  const [tanlov, setTanlov] = useState<Record<number, OmborChiqim>>({});
  const { kompaniyaId, servis } = f;
  useEffect(() => {
    let faol = true;
    const id = setTimeout(() => { void servis.chiqimlar(kompaniyaId, qidir).then((j) => { if (!faol) return; if (j.ok) { setR(j); setOqish(null); } else { setR({ jami: 0, qatorlar: [] }); setOqish(tamirXatoMatni(j)); } }); }, qidir ? 300 : 0);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, servis, qidir]);
  const olingan = Object.values(tanlov); const korinadi = [...olingan, ...(r?.qatorlar ?? []).filter((c) => !tanlov[c.id])];
  const bajar = async () => { if (await yubor('qism_bogla', { id: x.id, harakat_idlar: olingan.map((c) => c.id) })) f.onYozildi(); };
  return <Oyna f={f} sarlavha={t('Ombordan olingan ehtiyot qismlar')} band={band} taqiq={!olingan.length} nom={t('Bog‘lash')} bajar={() => void bajar()} xato={xato ?? oqish}>
    <p className="m-0 text-[12px] text-text-mute">{t('Ro‘yxat — omborning chiqim yozuvlari. Kerakli qism yo‘q bo‘lsa, avval omborchi uni chiqim qilib yozadi.')}</p>
    <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Qism nomi…')} aria-label={t('Qism nomi…')} className={K} />
    <ul className="m-0 flex max-h-[45vh] list-none flex-col gap-1 overflow-y-auto p-0" aria-label={t('Ombor chiqimlari')}>
      {korinadi.map((c) => <li key={c.id}><label className="flex min-h-[44px] items-start gap-2 rounded-lg border border-border px-3 py-2 text-[13px]"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={!!tanlov[c.id]}
        onChange={() => setTanlov((s) => { const n = { ...s }; if (n[c.id]) delete n[c.id]; else n[c.id] = c; return n; })} />
        <span className="min-w-0 break-words"><b className="font-medium">{c.nomi}</b> · {son(c.miqdor)} {c.birligi}{c.qaytgan > 0 && ` (${t('qaytgan: {n}', { n: son(c.qaytgan) })})`}
          <span className="block text-[12px] text-text-mute">{[kun(c.sana), c.ombor ?? c.obyekt, c.kimga, c.izoh].filter(Boolean).join(' · ')}</span></span></label></li>)}
      {!r && <li className="p-2 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</li>}
      {r && !korinadi.length && !oqish && <li className="p-2 text-[13px] text-text-dim">{t('Bog‘lanmagan ombor chiqimi topilmadi.')}</li>}
    </ul>
    {r && r.jami > r.qatorlar.length && <p className="m-0 text-[12px] text-text-mute">{t('{j} tadan {s} tasi ko‘rsatildi. Qolganini nomi bilan qidiring.', { j: r.jami, s: r.qatorlar.length })}</p>}
  </Oyna>;
}

const YOQILGI = [['dizel', 'Dizel'], ['benzin', 'Benzin'], ['metan', 'Metan'], ['propan', 'Propan'], ['elektr', 'Elektr']] as const;
/** MASHINA QO'SHISH: umumiy park (t2_tr_mashina) ga, eski ro'yxatdagi texnika bo'lsa unga bog'lab. */
export function MashinaForm({ eski, ...f }: FormaAsos & { eski: EskiTexnika | null }) {
  const { band, xato, mashinaQosh } = useTamirYuborish(f.kompaniyaId, f.servis);
  const [nomi, setNomi] = useState(eski?.nomi ?? ''); const [raqam, setRaqam] = useState(eski?.davlat_raqami ?? ''); const [tur, setTur] = useState(''); const [yoqilgi, setYoqilgi] = useState('');
  const yoqilgiKod = yoqilgi || (tur ? texnikaTopish(tur)?.yoqilgi ?? '' : '');
  const variantlar = useMemo(() => YOQILGI.map(([kod, nom]) => ({ kod, nom: t(nom) })), []);
  const bajar = async () => { if (await mashinaQosh({ nomi: nomi.trim(), davlat_raqami: matnQ(raqam), turi: serverTuri(tur), yoqilgi_turi: yoqilgiKod, texnika_id: eski?.id ?? null })) f.onYozildi(); };
  return <Oyna f={f} sarlavha={eski ? t('Parkka qo‘shish') : t('Yangi mashina')} band={band} taqiq={!nomi.trim() || !tur || !yoqilgiKod} nom={t('Qo‘shish')} bajar={() => void bajar()} xato={xato}>
    <Maydon nom={t('Nomi')}><input value={nomi} maxLength={200} onChange={(e) => setNomi(e.target.value)} className={K} /></Maydon>
    <Maydon nom={t('Davlat raqami')}><input value={raqam} maxLength={30} onChange={(e) => setRaqam(e.target.value)} className={K} /></Maydon>
    <div className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Turi')}<Tanlov manba={TEXNIKA_MANBA} qiymat={tur} xotira="texnika" yorliq={t('Turi')} placeholder={t('Mashina turini qidiring…')} onTanla={(kod) => setTur(kod)} /></div>
    <Maydon nom={t('Yoqilg‘i turi')}><select value={yoqilgiKod} onChange={(e) => setYoqilgi(e.target.value)} className={K}><option value="">{t('Tanlang')}</option>{variantlar.map((y) => <option key={y.kod} value={y.kod}>{y.nom}</option>)}</select></Maydon>
  </Oyna>;
}
