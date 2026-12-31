/** Mexanik oynalari: mashina tanlash, kartasi, ish soati, ta'mir, yo'l varag'i, hujjat muddati, yangi mashina. Har saqlash bitta operation_id bilan: qayta bosish ikkinchi yozuv qilmaydi. */
import { useRef, useState, type ReactNode } from 'react';
import { ClipboardList, FileClock, Gauge, Truck, Wrench } from 'lucide-react';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { yangiOperationId } from '../../api/supabase';
import { mexanikYoz, type YozJavob } from '../../api/t2-mexanik';
import { ijaraKunYoz } from '../../api/t2-texnika-ijara';
import { soatliMashinami } from '../../lib/texnika-hujjat/hisob';
import { MUDDAT_NOMI, TAMIR_SABABLARI, mashinaXulosasi, mexanikXato, sonKirit, type MexanikKun, type MxIjara, type MxMashina, type TamirSababi } from '../../lib/texnika/mexanik';
import { SERVER_TURLAR, texnikaTopish } from '../../lib/texnika/reestr';
import { raqamFormatla, t } from '../../i18n/til';
import { sanaMatn } from '../../umumiy/ui/tizim/format';
import { Katta } from '../darvoza/qismlar';
import { muddatNomi, qachondan, sababMatni } from './mexanikMatn';
import { useSaqla } from './useMexanikSaqla';

export type Oyna = { tur: 'soat' | 'holat' | 'varaq' | 'karta'; mId?: number; iId?: number } | { tur: 'muddat'; mId: number } | { tur: 'mashina' };
type Umumiy = { kid: number; d: MexanikKun; obyektlar: Array<{ id: number; nom: string }> | null; yop: () => void; tayyor: (xabar: string) => void; yangila: () => void };

const maydon = 'input min-h-12 w-full px-3 text-[16px]';
const Maydon = ({ nom, children }: { nom: string; children: ReactNode }) => <label className="flex flex-col gap-1 text-[14px] text-text-dim">{nom}{children}</label>;

const Xato = ({ m }: { m: string }) => (m ? <p role="alert" className="m-0 rounded-[var(--radius-md)] bg-[var(--danger-soft)] p-3 text-[15px] text-text">{m}</p> : null);

export function MexanikOyna({ o, setO, ...u }: Umumiy & { o: Oyna; setO: (o: Oyna) => void }) {
  if (o.tur === 'mashina') return <YangiMashina {...u} />;
  const m = o.mId == null ? null : u.d.mashinalar.find((x) => x.id === o.mId) ?? null;
  const i = 'iId' in o && o.iId != null ? u.d.ijaralar.find((x) => x.id === o.iId) ?? null : null;
  if (o.tur === 'muddat') return m ? <Muddat {...u} m={m} /> : null;
  if (o.tur === 'soat' && i) return <IjaraSoat {...u} id={i.id} nomi={i.nomi} obyekt={i.obyekt} bor={i.bugunSoat} />;
  if (!m) return <Tanla {...u} tur={o.tur} tanla={(x) => setO({ tur: o.tur, ...x })} />;
  if (o.tur === 'karta') return <Karta {...u} m={m} setO={setO} />;
  if (o.tur === 'holat') return <HolatOyna {...u} m={m} />;
  if (m.varaq?.dispetcher) return <ModalOyna sarlavha="Dispetcher reysi" yop={u.yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-dispetcher-reysi">
    <b className="text-[17px] text-text">{[m.nomi, m.varaq.obyekt].filter(Boolean).join(' · ')}</b><OchiqVaraq m={m} />
    <p className="m-0 text-[15px] text-text">{t(mexanikXato('DISPETCHER_REYSI'))}</p></div></ModalOyna>;
  if (m.varaq) return <VaraqYop {...u} m={m} />;
  if (o.tur === 'soat' && m.ijara) return <IjaraSoat {...u} id={m.ijara.id} nomi={m.nomi} obyekt={m.ijara.obyekt} bor={m.ijara.bugunSoat} />;
  return <VaraqYoz {...u} m={m} rejim={o.tur === 'varaq' ? 'och' : 'soat'} />;
}

const SARLAVHA = { soat: 'Mashina soati', holat: 'Buzildi yoki ishga qaytdi', varaq: 'Yo‘l varag‘i', karta: 'Mashina' } as const;
function Tanla({ d, yop, tur, tanla }: Umumiy & { tur: keyof typeof SARLAVHA; tanla: (x: { mId?: number; iId?: number }) => void }) {
  /* Shu ishga keragi birinchi: soat uchun — yozilmaganlar, holat uchun — ta'mirdagilar. */
  const q = d.mashinalar.map((m) => ({ m, x: mashinaXulosasi(m, d) }));
  const kerak = (y: (typeof q)[number]) => (tur === 'soat' ? y.x.holat === 'noma_lum' || (y.m.varaq != null) : tur === 'holat' ? y.m.holat === 'remontda' : y.x.sabab === 'ish_yoq');
  const tartib = [...q.filter(kerak), ...q.filter((y) => !kerak(y))].filter((y) => tur !== 'varaq' || y.m.holat === 'faol');
  const tugma = 'flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-left active:scale-[0.99]';
  const ich = (nom: string, past: string) => <><Truck size={20} className="shrink-0 text-text-mute" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold text-text">{nom}</span><span className="block text-[13px] text-text-dim">{past}</span></span></>;
  return <ModalOyna sarlavha={SARLAVHA[tur]} yop={yop} kenglik={460}><ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t('Qaysi mashina?')}>
    {tur === 'soat' && d.ijaralar.map((i: MxIjara) => <li key={`i${i.id}`}><button type="button" className={tugma} onClick={() => tanla({ iId: i.id })}>{ich([i.nomi, i.raqam].filter(Boolean).join(' · '), i.bugunSoat == null ? t('Ijarada, bugungi soat yozilmagan') : t('Bugun: {n} soat', { n: raqamFormatla(i.bugunSoat) }))}</button></li>)}
    {tartib.map(({ m, x }) => <li key={m.id}><button type="button" className={tugma} onClick={() => tanla({ mId: m.id })}>{ich([m.nomi, m.raqam].filter(Boolean).join(' · '), sababMatni(x))}</button></li>)}
    {!tartib.length && !(tur === 'soat' && d.ijaralar.length) && <li className="text-[15px] text-text-dim">{t('Mos mashina yo‘q.')}</li>}
  </ul></ModalOyna>;
}

function Karta({ d, yop, m, setO }: Umumiy & { m: MxMashina; setO: (o: Oyna) => void }) {
  const x = mashinaXulosasi(m, d); const h = d.muddatlar.filter((y) => y.egasiTuri === 'mashina' && y.egasiId === m.id);
  return <ModalOyna sarlavha={SARLAVHA.karta} yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-karta">
    <div><div className="text-[18px] font-bold text-text">{[m.nomi, m.raqam].filter(Boolean).join(' · ')}</div>
      <div className="text-[14px] text-text-dim">{[sababMatni(x), x.izoh, qachondan(x), x.obyekt].filter(Boolean).join(' · ')}</div>
      <div className="text-[13px] text-text-mute">{[m.haydovchi ?? t('Haydovchi biriktirilmagan'), m.motosoat != null && t('moto-soat {n}', { n: raqamFormatla(m.motosoat) }), m.odometr != null && t('spidometr {n} km', { n: raqamFormatla(m.odometr) })].filter(Boolean).join(' · ')}</div></div>
    {h.length > 0 && <ul className="m-0 list-none p-0 text-[14px] text-text-dim">{h.map((y) => <li key={y.turi}>{muddatNomi(y)}: {sanaMatn(y.muddat)}</li>)}</ul>}
    <Katta asosiy onClick={() => setO({ tur: 'soat', mId: m.id })}><Gauge size={22} aria-hidden="true" />{t('Ish soatini yozish')}</Katta>
    <Katta onClick={() => setO({ tur: 'holat', mId: m.id })}><Wrench size={22} aria-hidden="true" />{m.holat === 'remontda' ? t('Ishga qaytdi') : t('Buzildi')}</Katta>
    {m.holat === 'faol' && !m.varaq && <Katta onClick={() => setO({ tur: 'varaq', mId: m.id })}><ClipboardList size={22} aria-hidden="true" />{t('Yo‘l varag‘ini ochish')}</Katta>}
    {m.varaq && <OchiqVaraq m={m} />}
    <Katta onClick={() => setO({ tur: 'muddat', mId: m.id })}><FileClock size={22} aria-hidden="true" />{t('Hujjat muddatini yozish')}</Katta>
  </div></ModalOyna>;
}
const OchiqVaraq = ({ m }: { m: MxMashina }) => <p className="m-0 text-[14px] text-text-dim">{t('Ochiq yo‘l varag‘i: {r}, {s}', { r: m.varaq!.raqam ?? `№${m.varaq!.id}`, s: sanaMatn(m.varaq!.sana) })}</p>;

function HolatOyna({ kid, d, yop, tayyor, yangila, m }: Umumiy & { m: MxMashina }) {
  const [sabab, setSabab] = useState<TamirSababi | null>(null); const [izoh, setIzoh] = useState(''); const [sana, setSana] = useState(d.bugun);
  const s = useSaqla(yangila); const [qaytdi] = useState(m.holat === 'remontda');
  const saqla = async () => {
    if (!qaytdi && !sabab) { s.setXato(t(mexanikXato('SABAB_KERAK'))); return; }
    if (sabab === 'boshqa' && !izoh.trim()) { s.setXato(t(mexanikXato('IZOH_KERAK'))); return; }
    if (await s.bajar((op) => mexanikYoz('transport_mashina_holat_v1', kid, op, { mashina_id: m.id, holat: qaytdi ? 'faol' : 'remontda', sabab: qaytdi ? null : sabab, izoh: izoh.trim() || null, sana })))
      tayyor(qaytdi ? t('{nom}: ishga qaytdi', { nom: m.nomi }) : t('{nom}: ta’mirda deb yozildi', { nom: m.nomi }));
  };
  return <ModalOyna sarlavha={qaytdi ? 'Ishga qaytdi' : 'Buzildi'} yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-holat">
    <b className="text-[17px] text-text">{[m.nomi, m.raqam].filter(Boolean).join(' · ')}</b>
    {!qaytdi && <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Nima bo‘ldi?')}>{TAMIR_SABABLARI.map((x) => <button key={x.kod} type="button" role="radio" aria-checked={sabab === x.kod} onClick={() => setSabab(x.kod)}
      className={`min-h-12 rounded-[var(--radius-md)] border px-3 text-[15px] font-semibold ${sabab === x.kod ? 'border-accent bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'border-border bg-surface text-text'}`}>{t(x.nom)}</button>)}</div>}
    <Maydon nom={qaytdi ? t('Nima qilindi (ixtiyoriy)') : t('Izoh')}><input className={maydon} value={izoh} maxLength={500} onChange={(e) => setIzoh(e.target.value)} /></Maydon>
    <Maydon nom={qaytdi ? t('Qaysi kundan ishlaydi') : t('Qaysi kundan to‘xtagan')}><input type="date" className={maydon} value={sana} max={d.bugun} onChange={(e) => setSana(e.target.value)} /></Maydon>
    <Xato m={s.xato} /><Katta asosiy disabled={s.band} onClick={() => void saqla()}>{t('Saqlash')}</Katta>
  </div></ModalOyna>;
}

function IjaraSoat({ kid, d, yop, tayyor, yangila, id, nomi, obyekt, bor }: Umumiy & { id: number; nomi: string; obyekt: string | null; bor: number | null }) {
  const [soat, setSoat] = useState(''); const [sana, setSana] = useState(d.bugun); const s = useSaqla(yangila);
  const saqla = async () => {
    const n = sonKirit(soat);
    if (n == null || !(n > 0 && n <= 24)) { s.setXato(t(mexanikXato('SOAT_NOTOGRI'))); return; }
    if (await s.bajar((op) => ijaraKunYoz(kid, { ijaraId: id, sana, soat: n, operationId: op }))) tayyor(t('{nom}: {n} soat yozildi', { nom: nomi, n: raqamFormatla(n) }));
  };
  return <ModalOyna sarlavha={SARLAVHA.soat} yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-ijara-soat">
    <b className="text-[17px] text-text">{[nomi, obyekt].filter(Boolean).join(' · ')}</b>
    <p className="m-0 text-[14px] text-text-dim">{t('Ijara jurnaliga yoziladi, prorab imzolaydi.')}{bor != null && ` ${t('Bugunga yozilgani: {n} soat. Yangisi uning o‘rniga yoziladi.', { n: raqamFormatla(bor) })}`}</p>
    <Maydon nom={t('Necha soat ishladi')}><input autoFocus inputMode="decimal" className={maydon} value={soat} onChange={(e) => setSoat(e.target.value)} /></Maydon>
    <Maydon nom={t('Sana')}><input type="date" className={maydon} value={sana} max={d.bugun} onChange={(e) => setSana(e.target.value)} /></Maydon>
    <Xato m={s.xato} /><Katta asosiy disabled={s.band} onClick={() => void saqla()}>{t('Saqlash')}</Katta>
  </div></ModalOyna>;
}

/** Ochiq varaqni yopish: soat yoki hisoblagichdan bittasi yetadi. Yozilmagan qiymat bo'sh qoladi. */
function VaraqYop({ kid, yop, tayyor, yangila, m }: Umumiy & { m: MxMashina }) {
  const [v] = useState(m.varaq!); const soatli = soatliMashinami(m.turi) || v.motoBoshi != null;
  const [f, setF] = useState({ soat: '', moto: '', km: '', quyildi: '', sarf: '', kutish: '' }); const [bekor, setBekor] = useState(false); const [sabab, setSabab] = useState('');
  const s = useSaqla(yangila); const b = useSaqla(yangila);
  const saqla = async () => {
    const q = { soat: sonKirit(f.soat), moto: sonKirit(f.moto), km: sonKirit(f.km), quyildi: sonKirit(f.quyildi), sarf: sonKirit(f.sarf), kutish: sonKirit(f.kutish) };
    if (Object.values(q).some((x) => x != null && Number.isNaN(x))) { s.setXato(t('Faqat raqam yozing.')); return; }
    if (q.soat == null && q.moto == null && q.km == null) { s.setXato(t(mexanikXato('OLCHOV_KERAK'))); return; }
    if (await s.bajar((op) => mexanikYoz('transport_varaq_v1', kid, op, { harakat: 'yop', id: v.id, versiya: v.versiya, soat: q.soat, moto: q.moto, km: q.km, yoqilgi_quyildi_l: q.quyildi, yoqilgi_sarfi_l: q.sarf, kutish_daqiqa: q.kutish == null ? null : Math.round(q.kutish) })))
      tayyor(t('{nom}: yo‘l varag‘i yopildi', { nom: m.nomi }));
  };
  const S = ({ k, nom, avto }: { k: keyof typeof f; nom: string; avto?: boolean }) => Son(nom, f[k], (x) => setF((y) => ({ ...y, [k]: x })), avto);
  return <ModalOyna sarlavha="Yo‘l varag‘ini yopish" yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-varaq-yop">
    <div><b className="text-[17px] text-text">{[m.nomi, v.obyekt].filter(Boolean).join(' · ')}</b><OchiqVaraq m={{ ...m, varaq: v }} /></div>
    {S({ k: 'soat', nom: t('Necha soat ishladi'), avto: true })}
    {soatli && S({ k: 'moto', nom: v.motoBoshi != null ? t('Moto-soat hozir (chiqishda {n})', { n: raqamFormatla(v.motoBoshi) }) : t('Moto-soat hozir') })}
    {!soatliMashinami(m.turi) && S({ k: 'km', nom: v.kmBoshi != null ? t('Spidometr hozir, km (chiqishda {n})', { n: raqamFormatla(v.kmBoshi) }) : t('Spidometr hozir, km') })}
    <div className="grid grid-cols-2 gap-2">{S({ k: 'quyildi', nom: t('Quyilgan yoqilg‘i, l') })}{S({ k: 'sarf', nom: t('Sarflangan yoqilg‘i, l') })}</div>
    {S({ k: 'kutish', nom: t('Bekor turgan vaqt, daqiqa') })}
    <Xato m={s.xato} /><Katta asosiy disabled={s.band} onClick={() => void saqla()}>{t('Yopish va saqlash')}</Katta>
    {!bekor ? <button type="button" className="fz-btn fz-btn--ghost min-h-11 self-start" onClick={() => setBekor(true)}>{t('Varaq xato ochilgan')}</button> : <div className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-surface-2 p-3">
      <Maydon nom={t('Bekor qilish sababi')}><input className={maydon} value={sabab} onChange={(e) => setSabab(e.target.value)} /></Maydon><Xato m={b.xato} />
      <Katta disabled={b.band || !sabab.trim()} onClick={() => void b.bajar((op) => mexanikYoz('transport_varaq_v1', kid, op, { harakat: 'bekor', id: v.id, versiya: v.versiya, sabab: sabab.trim() })).then((ok) => { if (ok) tayyor(t('Yo‘l varag‘i bekor qilindi')); })}>{t('Varaqni bekor qilish')}</Katta></div>}
  </div></ModalOyna>;
}
const Son = (nom: string, v: string, o: (x: string) => void, avto?: boolean) => <Maydon nom={nom}><input autoFocus={avto} inputMode="decimal" className={maydon} value={v} onChange={(e) => o(e.target.value)} /></Maydon>;

/** Varaq ochish yoki varaqsiz kun soati: haydovchi va obyekt oxirgisidan o'zi to'ladi. */
function VaraqYoz({ kid, d, obyektlar, yop, tayyor, yangila, m, rejim }: Umumiy & { m: MxMashina; rejim: 'och' | 'soat' }) {
  const [hayd, setHayd] = useState(m.haydovchiId != null ? String(m.haydovchiId) : d.haydovchilar.length ? '' : 'yangi'); const [ism, setIsm] = useState(''); const hOp = useRef(yangiOperationId());
  const [ob, setOb] = useState(m.oxirgi?.obyektId != null ? String(m.oxirgi.obyektId) : obyektlar?.length === 1 ? String(obyektlar[0].id) : ''); const [sana, setSana] = useState(d.bugun);
  const [soat, setSoat] = useState(''); const [ish, setIsh] = useState(''); const [km, setKm] = useState(m.odometr != null ? String(m.odometr) : ''); const [moto, setMoto] = useState(m.motosoat != null ? String(m.motosoat) : '');
  const [bor, setBor] = useState<number | null>(null); const s = useSaqla(yangila); const och = rejim === 'och';
  const otgan = mashinaXulosasi(m, d).otgan;
  const saqla = async (qoshimcha: boolean) => {
    const n = sonKirit(soat), k = sonKirit(km), mt = sonKirit(moto);
    if (!och && (n == null || !(n > 0 && n <= 24))) { s.setXato(t(mexanikXato('SOAT_NOTOGRI'))); return; }
    if (och && [k, mt].some((x) => x != null && Number.isNaN(x))) { s.setXato(t('Faqat raqam yozing.')); return; }
    if (hayd === 'yangi' ? !ism.trim() : !hayd) { s.setXato(t(mexanikXato('HAYDOVCHI_YOQ'))); return; }
    if (!ob) { s.setXato(t(mexanikXato('OBYEKT_KERAK'))); return; }
    let j: YozJavob | null = null;
    const ok = await s.bajar(async (op) => {
      let hid = Number(hayd);
      if (hayd === 'yangi') { const h = await mexanikYoz('transport_haydovchi_saqla_v1', kid, hOp.current, { ism: ism.trim() }); if (!h.ok) return h; hid = h.id; }
      j = await mexanikYoz('transport_varaq_v1', kid, op, { harakat: rejim, mashina_id: m.id, haydovchi_id: hid, obyekt_id: Number(ob), sana, ish_turi: ish.trim() || null, ...(och ? { km: k, moto: mt } : { soat: n, qoshimcha: qoshimcha || undefined }) });
      return j;
    });
    if (ok) { tayyor(och ? t('{nom}: yo‘l varag‘i ochildi', { nom: m.nomi }) : t('{nom}: {n} soat yozildi', { nom: m.nomi, n: raqamFormatla(n) })); return; }
    const q = j as YozJavob | null;
    if (q && !q.ok && q.code === 'SOAT_BOR') { setBor(q.bor); s.setXato(''); }
  };
  return <ModalOyna sarlavha={och ? 'Yo‘l varag‘ini ochish' : SARLAVHA.soat} yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid={`mexanik-varaq-${rejim}`}>
    <b className="text-[17px] text-text">{[m.nomi, m.raqam].filter(Boolean).join(' · ')}</b>
    {och && otgan.length > 0 && <p role="status" className="m-0 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{t('Diqqat, muddati o‘tgan: {nom}', { nom: [...new Set(otgan.map(muddatNomi))].join(', ') })}</p>}
    {!och && Son(t('Necha soat ishladi'), soat, (x) => { setSoat(x); setBor(null); }, true)}
    <Maydon nom={t('Obyekt')}><select className={maydon} value={ob} onChange={(e) => setOb(e.target.value)}><option value="">{t('Tanlang')}</option>{(obyektlar ?? []).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Maydon>
    {obyektlar == null && <p className="m-0 text-[14px] text-danger">{t('Obyektlar ro‘yxati o‘qilmadi. Oynani yopib, sahifani yangilang.')}</p>}
    <Maydon nom={t('Haydovchi (mashinist)')}><select className={maydon} value={hayd} onChange={(e) => setHayd(e.target.value)}><option value="">{t('Tanlang')}</option>{d.haydovchilar.map((h) => <option key={h.id} value={h.id}>{h.ism}</option>)}<option value="yangi">{t('Yangi haydovchi')}</option></select></Maydon>
    {hayd === 'yangi' && <Maydon nom={t('Yangi haydovchi ismi')}><input className={maydon} value={ism} maxLength={200} onChange={(e) => setIsm(e.target.value)} /></Maydon>}
    <Maydon nom={t('Ish turi (ixtiyoriy)')}><input className={maydon} value={ish} maxLength={300} onChange={(e) => setIsh(e.target.value)} /></Maydon>
    {och && (soatliMashinami(m.turi) ? Son(t('Moto-soat chiqishda'), moto, setMoto) : Son(t('Spidometr chiqishda, km'), km, setKm))}
    <Maydon nom={t('Sana')}><input type="date" className={maydon} value={sana} max={d.bugun} onChange={(e) => { setSana(e.target.value); setBor(null); }} /></Maydon>
    <Xato m={s.xato} />
    {bor != null ? <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{t('Bu kunga {n} soat yozilgan. Yana qo‘shilsinmi?', { n: raqamFormatla(bor) })}<Katta disabled={s.band} onClick={() => void saqla(true)}>{t('Ha, qo‘shib yozish')}</Katta></div>
      : <Katta asosiy disabled={s.band} onClick={() => void saqla(false)}>{och ? t('Varaqni ochish') : t('Saqlash')}</Katta>}
  </div></ModalOyna>;
}

function Muddat({ kid, d, yop, tayyor, yangila, m }: Umumiy & { m: MxMashina }) {
  const [turi, setTuri] = useState('sugurta'); const [muddat, setMuddat] = useState(''); const [raqam, setRaqam] = useState(''); const s = useSaqla(yangila);
  const haydovchiniki = turi === 'guvohnoma';
  const saqla = async () => {
    if (!muddat) { s.setXato(t(mexanikXato('MUDDAT_REQUIRED'))); return; }
    if (haydovchiniki && m.haydovchiId == null) { s.setXato(t('Mashinaga haydovchi biriktirilmagan: avval yo‘l varag‘ida haydovchini tanlang.')); return; }
    if (await s.bajar((op) => mexanikYoz('transport_hujjat_saqla_v1', kid, op, { egasi_turi: haydovchiniki ? 'haydovchi' : 'mashina', egasi_id: haydovchiniki ? m.haydovchiId : m.id, turi, muddat, raqam: raqam.trim() || null }))) tayyor(t('Muddat yozildi'));
  };
  return <ModalOyna sarlavha="Hujjat muddatini yozish" yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-muddat">
    <b className="text-[17px] text-text">{[m.nomi, haydovchiniki ? m.haydovchi : m.raqam].filter(Boolean).join(' · ')}</b>
    <Maydon nom={t('Qaysi hujjat')}><select className={maydon} value={turi} onChange={(e) => setTuri(e.target.value)}>{Object.entries(MUDDAT_NOMI).map(([k, n]) => <option key={k} value={k}>{t(n)}</option>)}</select></Maydon>
    <Maydon nom={t('Qachongacha amal qiladi')}><input type="date" className={maydon} value={muddat} min={d.bugun.slice(0, 4) + '-01-01'} onChange={(e) => setMuddat(e.target.value)} /></Maydon>
    <Maydon nom={t('Hujjat raqami (ixtiyoriy)')}><input className={maydon} value={raqam} maxLength={100} onChange={(e) => setRaqam(e.target.value)} /></Maydon>
    <Xato m={s.xato} /><Katta asosiy disabled={s.band} onClick={() => void saqla()}>{t('Saqlash')}</Katta>
  </div></ModalOyna>;
}

function YangiMashina({ kid, yop, tayyor, yangila }: Umumiy) {
  const [nomi, setNomi] = useState(''); const [raqam, setRaqam] = useState(''); const [turi, setTuri] = useState('ekskavator'); const [olchov, setOlchov] = useState(''); const [norma, setNorma] = useState(''); const s = useSaqla(yangila);
  const soatli = soatliMashinami(turi);
  const saqla = async () => {
    const o = sonKirit(olchov), n = sonKirit(norma);
    if (!nomi.trim()) { s.setXato(t(mexanikXato('NOMI_REQUIRED'))); return; }
    if ([o, n].some((x) => x != null && Number.isNaN(x))) { s.setXato(t('Faqat raqam yozing.')); return; }
    if (await s.bajar((op) => mexanikYoz('transport_mashina_saqla_v1', kid, op, { nomi: nomi.trim(), davlat_raqami: raqam.trim() || null, turi, ...(soatli ? { motosoat: o, norma_motosoat: n } : { odometr_km: o, norma_100km: n }) }))) tayyor(t('{nom}: ro‘yxatga qo‘shildi', { nom: nomi.trim() }));
  };
  return <ModalOyna sarlavha="Mashina qo‘shish" yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="mexanik-yangi">
    <Maydon nom={t('Mashina nomi')}><input autoFocus className={maydon} value={nomi} maxLength={200} onChange={(e) => setNomi(e.target.value)} /></Maydon>
    <Maydon nom={t('Davlat raqami')}><input className={maydon} value={raqam} maxLength={30} onChange={(e) => setRaqam(e.target.value)} /></Maydon>
    <Maydon nom={t('Turi')}><select className={maydon} value={turi} onChange={(e) => setTuri(e.target.value)}>{SERVER_TURLAR.map((k) => { const x = texnikaTopish(k); return <option key={k} value={k}>{x ? t(x.uz) : k}</option>; })}</select></Maydon>
    {Son(soatli ? t('Moto-soat hozir') : t('Spidometr hozir, km'), olchov, setOlchov)}
    {Son(soatli ? t('Yoqilg‘i me’yori, litr / moto-soat (ixtiyoriy)') : t('Yoqilg‘i me’yori, litr / 100 km (ixtiyoriy)'), norma, setNorma)}
    <Xato m={s.xato} /><Katta asosiy disabled={s.band} onClick={() => void saqla()}>{t('Qo‘shish')}</Katta>
  </div></ModalOyna>;
}
