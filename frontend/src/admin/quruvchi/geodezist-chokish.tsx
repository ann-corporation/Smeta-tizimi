/**
 * CHO'KISH KUZATUVI (20270304120100): markalar, o'lchov sikllari, birinchi o'lchovdan farq, loyihadagi chegara. Telefonda ham, ofis tabida ham shu bo'lim.
 * Farqlarni server hisoblaydi. Chegara faqat loyihadan, manbasi bilan; yozilmagan — «chegara yozilmagan», «joyida» emas. O'lchanmagan marka 0 emas. Pul yo'q.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { chokishOl, type MarkaYuki, type SiklYuki } from '../../api/t2-geodezist';
import { bugunToshkent } from '../../lib/aosr-sana';
import { chokishOqi, chokishXulosa, otmetkaImport, yozishFarqi, type Chokish, type Marka } from '../../lib/quruvchi/geodezist-chokish';
import { sonOqi } from '../../lib/quruvchi/geodezist-hajm';
import { chokishHujjat } from '../../lib/quruvchi/geodezist-hujjat';
import { Katta } from '../darvoza/qismlar';
import { AsbobQismi, asbobXatosi, asbobYuki, Belgi, BOSH_ASBOB, EskiOgoh, inp, JadvalOqish, kunMatn, Maydon, SababliAmal, son } from './geodezist-umumiy';
import { useGeoMalumot, useQoralama } from './useGeoMalumot';
import type { Amal, BolimProps, GeoYuk, HaYoq } from './geodezist-turlar';
import { RasmiyKorinish, type AsbobMalumot } from './sifat-korinish';

export type SiklShakli = { sana: string; reper: string; yuklama: string; izoh: string; asbob: AsbobMalumot; bajardi: string; otmetka: Record<string, string> };
export const siklShakliga = (f: SiklYuki): SiklShakli => ({ sana: f.sana, reper: f.reper, yuklama: f.yuklama ?? '', izoh: f.izoh ?? '', bajardi: f.bajardi_fio, asbob: { nom: f.asbob_nom, raqam: f.asbob_raqam ?? '', tekshiruv: f.asbob_tekshiruv_sana, amal: f.asbob_amal_gacha },
  otmetka: Object.fromEntries(f.olchovlar.map((x) => [String(x.marka_id), x.h])) });
/** Musbat — cho'kdi, manfiy — ko'tarildi: ishoraga emas, so'zga tayanamiz. */
const mmMatni = (x: number | null) => (x == null ? t('noma’lum') : x < 0 ? t('{n} mm ko‘tarildi', { n: son(-x) }) : t('{n} mm cho‘kdi', { n: son(x) }));

export function ChokishBolimi({ boshlangich, onShakl, ...kir }: BolimProps & { boshlangich?: SiklShakli | null; onShakl?: (ochiq: boolean) => void }) {
  const { kompaniyaId: kid, obyektId: oid } = kir; const kalit = `geo-chokish:${kid}:${kir.uid ?? 0}:${oid}`;
  const d = useGeoMalumot<Chokish>(kalit, () => chokishOl(kid, oid), chokishOqi, kir.yangilik ?? 0); const p = { ...kir, yozadi: kir.yozadi && d.data?.yozadi !== false }; const q = useQoralama<SiklShakli>(`${kalit}:qoralama`);
  const [shakl, setShakl] = useState<SiklShakli | null>(boshlangich ?? null); const [och, setOch] = useState<'marka' | 'hujjat' | null>(null); const [tahrir, setTahrir] = useState<number | null>(null); const [band, setBand] = useState(false);
  useEffect(() => { onShakl?.(!!shakl); }, [shakl, onShakl]);
  const yubor = async (y: GeoYuk, ok: string, fayl: File | null = null): HaYoq => {
    setBand(true); const r = await p.yubor(y, fayl); setBand(false);
    if (r.t === 'rad') { toast(t(r.xato), 'danger'); return false; }
    d.yangila(); toast(r.t === 'telefonda' ? t('Telefonga yozildi, internet kelganda o‘zi ketadi') : r.oshgan ? t('Saqlandi. {n} ta markada cho‘kish loyihadagi chegaradan oshgan.', { n: r.oshgan }) : t(ok), r.t === 'telefonda' || r.oshgan ? 'warn' : 'ok'); return true;
  };
  const c = d.data; const x = useMemo(() => (c ? chokishXulosa(c) : null), [c]); const faol = c?.markalar.filter((m) => m.holat === 'faol') ?? []; const oxirgi = c?.sikllar.filter((s) => !s.bekor).at(-1);
  const yangiSikl = () => setShakl({ sana: bugunToshkent(), reper: oxirgi?.reper ?? '', yuklama: '', izoh: '', bajardi: p.men ?? oxirgi?.bajardi ?? '', otmetka: {},
    asbob: p.asboblar[0] ?? (oxirgi ? { nom: oxirgi.asbobNom, raqam: oxirgi.asbobRaqam ?? '', tekshiruv: oxirgi.asbobTekshiruv, amal: oxirgi.asbobAmal } : BOSH_ASBOB) });
  if (shakl && c) return <SiklForma bosh={shakl} markalar={faol} asboblar={p.asboblar} band={band} onHolat={q.yoz} onYop={() => setShakl(null)} onSaqla={async (f, jadval) => { if (await yubor({ shakl: 'chokish', forma: { amal: 'olchov', malumot: f } }, 'O‘lchov saqlandi', jadval)) { q.yoz(null); setShakl(null); } }} />;
  return (
    <div className="flex flex-col gap-3" data-testid="chokish-bolimi">
      <EskiOgoh xato={d.xato} eski={d.eski} onQayta={d.yangila} />
      {!c && !d.xato && <div className="skel h-24 rounded-[var(--radius-md)]" role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} />}
      {c && x && <>
        {x.oshgan.length > 0 && <div role="alert" className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--danger-soft)] p-3 text-[15px] text-text" data-testid="chokish-oshgan"><AlertTriangle size={22} className="shrink-0 text-danger" aria-hidden="true" /><span><b>{t('Cho‘kish loyihadagi chegaradan oshgan')}: {x.oshgan.map((m) => m.nom).join(', ')}</b><span className="block text-[13px]">{t('PTO va loyihachiga darhol xabar bering.')}</span></span></div>}
        {x.sikl > 0 && <dl className="m-0 grid grid-cols-2 gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3 sm:grid-cols-4">{([
          ['Sikllar', String(x.sikl), oxirgi ? kunMatn(oxirgi.sana) : ''], ['Eng ko‘p cho‘kish', x.engKop ? `${son(x.engKop.chokishMm)} mm` : '—', x.engKop?.nom ?? ''], ['O‘rtacha', x.ortacha == null ? '—' : `${son(x.ortacha)} mm`, t('{n} ta marka', { n: x.olchangan })], ['Markalar farqi', x.notekis == null ? '—' : `${son(x.notekis)} mm`, x.engKam && x.engKop && x.notekis != null ? `${x.engKop.nom} – ${x.engKam.nom}` : '']] as const).map(([nom, v, iz]) => <div key={nom}><dt className="text-[13px] text-text-dim">{t(nom)}</dt><dd className="m-0 text-[20px] font-bold leading-tight text-text">{v}</dd><dd className="m-0 text-[12px] text-text-dim">{iz}</dd></div>)}</dl>}
        {p.yozadi && <div className="grid grid-cols-2 gap-2">
          {q.qoralama && faol.length > 0 ? <><Katta asosiy onClick={() => setShakl(q.qoralama!)}>{t('Tugallanmagan o‘lchov')}</Katta><Katta onClick={() => { q.yoz(null); yangiSikl(); }}>{t('Yangidan')}</Katta></> : faol.length > 0 ? <Katta asosiy className="col-span-2" onClick={yangiSikl}>{t('Yangi o‘lchov')}</Katta> : null}
          <Katta asosiy={faol.length === 0} className={x.sikl > 0 ? '' : 'col-span-2'} aria-expanded={och === 'marka'} onClick={() => setOch(och === 'marka' ? null : 'marka')}>{t('Marka qo‘shish')}</Katta>
          {x.sikl > 0 && <Katta aria-expanded={och === 'hujjat'} onClick={() => setOch(och === 'hujjat' ? null : 'hujjat')}>{t('Rasmiy ko‘rinish')}</Katta>}
        </div>}
        {!p.yozadi && x.sikl > 0 && <button type="button" className="fz-btn min-h-11" aria-expanded={och === 'hujjat'} onClick={() => setOch(och === 'hujjat' ? null : 'hujjat')}>{t('Rasmiy ko‘rinish')}</button>}
        {och === 'marka' && <MarkaForma band={band} onSaqla={async (markalar) => { if (await yubor({ shakl: 'chokish', forma: { amal: 'markalar', malumot: { markalar } } }, 'Markalar saqlandi')) setOch(null); }} />}
        {och === 'hujjat' && <RasmiyKorinish tur="geodezik_akt" jadval={chokishHujjat({ obyekt: p.obyektNom, c })} />}
        {c.markalar.length === 0 ? <p className="m-0 text-[14px] text-text-dim">{t('Hali marka yo‘q. Avval kuzatuv markalarini qo‘shing, keyin birinchi o‘lchovni yozing.')}</p> : <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2" aria-label={t('Markalar')}>{c.markalar.map((m) => (
          <li key={m.id} className={`flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 ${m.oshdi ? 'border-transparent bg-[var(--danger-soft)]' : 'border-border bg-surface'}`} data-testid="marka">
            <div className="flex items-start justify-between gap-2"><span className="text-[16px] font-bold text-text">{m.nom}<span className="block text-[13px] font-normal text-text-dim">{m.joy ?? t('joyi yozilmagan')}</span></span>
              {m.holat === 'yoqolgan' ? <Belgi rang="dim">{t('Yo‘qolgan')} {kunMatn(m.holatSana)}</Belgi> : m.oshdi === true ? <Belgi rang="danger">{t('Chegaradan oshgan')}</Belgi> : m.oshdi === false ? <Belgi rang="ok">{t('Chegara ichida')}</Belgi> : <Belgi rang="dim">{m.chegaraMm == null ? t('Chegara yozilmagan') : t('Ikkinchi o‘lchov kerak')}</Belgi>}</div>
            {m.soni === 0 ? <span className="text-[14px] text-text-dim">{t('Hali o‘lchanmagan')}</span> : <>
              <span className="text-[14px] text-text">{m.soni === 1 ? t('Birinchi o‘lchov: {h} m, {s}', { h: son(m.birinchiH), s: kunMatn(m.birinchiSana) }) : <><b className="text-[17px]">{mmMatni(m.chokishMm)}</b> <span className="text-text-dim">{t('{s} dan beri', { s: kunMatn(m.birinchiSana) })}</span><span className="block text-[13px] text-text-dim">{t('Oxirgi siklda ({s})', { s: kunMatn(m.oxirgiSana) })}: {mmMatni(m.oxirgiFarqMm)}{m.chegaraMm != null && ` · ${t('chegara {n} mm', { n: son(m.chegaraMm) })} (${m.chegaraManba})`}</span></>}</span>
              {m.nuqtalar.length > 1 && <ChokishChizigi m={m} />}</>}
            {p.yozadi && m.holat === 'faol' && (tahrir === m.id ? <MarkaForma marka={m} band={band} onYop={() => setTahrir(null)} onSaqla={async (markalar) => { if (await yubor({ shakl: 'chokish', forma: { amal: 'markalar', malumot: { markalar } } }, 'Marka saqlandi')) setTahrir(null); }}
              onHolat={async (sabab) => { if (await yubor({ shakl: 'chokish', forma: { amal: 'marka_holat', malumot: { marka_id: m.id, holat: m.soni ? 'yoqolgan' : 'bekor', sabab } } }, 'Saqlandi')) setTahrir(null); }} /> : <button type="button" className="min-h-11 self-start text-[14px] font-semibold text-[var(--accent-text)]" onClick={() => setTahrir(m.id)}>{t('O‘zgartirish')}</button>)}
          </li>))}</ul>}
        {c.sikllar.length > 0 && <section aria-label={t('O‘lchov sikllari')} className="flex flex-col gap-2"><h3 className="m-0 text-[15px] font-bold text-text">{t('O‘lchov sikllari')}</h3><ul className="m-0 flex list-none flex-col gap-2 p-0">{[...c.sikllar].reverse().map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3 text-[14px]" data-testid="sikl"><span className="min-w-0 text-text"><b>{kunMatn(s.sana)}</b> · {t('{n} ta marka', { n: s.olchovlar.filter((o) => o.h != null).length })}{s.yuklama && ` · ${s.yuklama}`}<span className="block text-[13px] text-text-dim">{t('Reper')}: {s.reper} · {s.asbobNom} · {s.bajardi}{s.izoh && ` · ${s.izoh}`}</span></span>
            {s.bekor && <Belgi rang="danger">{t('bekor qilingan')}: {s.bekor}</Belgi>}{!s.bekor && p.yozadi && <SababliAmal nom={t('Bekor qilish')} savol={t('Bekor qilish sababi')} band={band} onTasdiq={(sabab) => void yubor({ shakl: 'chokish', forma: { amal: 'bekor', malumot: { yozuv_id: s.id, sabab } } }, 'Bekor qilindi.')} />}</li>))}</ul></section>}
      </>}
    </div>
  );
}

/** Bitta markaning cho'kishi vaqt bo'yicha: past tomonga — cho'kish. Punktir — loyihadagi chegara. Aniq qiymatlar rasmiy vedomostda jadval bo'lib turadi. */
function ChokishChizigi({ m }: { m: Marka }) {
  const W = 280, H = 72, P = 8; const kun = m.nuqtalar.map((x) => Date.parse(x.sana)); const t0 = kun[0], t1 = kun.at(-1)!; const v = m.nuqtalar.map((x) => x.mm);
  const past = Math.max(...v, m.chegaraMm ?? 0, 1), tepa = Math.min(...v, 0); const X = (k: number) => P + ((k - t0) / (t1 - t0 || 1)) * (W - 2 * P), Y = (mm: number) => P + ((mm - tepa) / (past - tepa)) * (H - 2 * P);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full max-w-[420px]" role="img" aria-label={t('{nom}: cho‘kish vaqt bo‘yicha, oxirgisi {n} mm', { nom: m.nom, n: son(m.chokishMm) })}>
      <line x1={P} x2={W - P} y1={Y(0)} y2={Y(0)} stroke="var(--border)" strokeWidth="1" />
      {m.chegaraMm != null && <line x1={P} x2={W - P} y1={Y(m.chegaraMm)} y2={Y(m.chegaraMm)} stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="5 4"><title>{t('chegara {n} mm', { n: son(m.chegaraMm) })}</title></line>}
      <polyline fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={m.nuqtalar.map((x, i) => `${X(kun[i])},${Y(x.mm)}`).join(' ')} />
      {m.nuqtalar.map((x, i) => <g key={x.sana}><circle cx={X(kun[i])} cy={Y(x.mm)} r="4" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" /><circle cx={X(kun[i])} cy={Y(x.mm)} r="14" fill="transparent"><title>{`${kunMatn(x.sana)}: ${son(x.mm)} mm`}</title></circle></g>)}
    </svg>
  );
}

function MarkaForma({ marka, band, onSaqla, onYop, onHolat }: { marka?: Marka; band: boolean; onSaqla: Amal<[MarkaYuki[]]>; onYop?: () => void; onHolat?: Amal<[string]> }) {
  const [nom, setNom] = useState(marka?.nom ?? ''); const [joy, setJoy] = useState(marka?.joy ?? ''); const [ch, setCh] = useState(marka?.chegaraMm != null ? String(marka.chegaraMm) : ''); const [manba, setManba] = useState(marka?.chegaraManba ?? '');
  /* Bir nechta marka birdan: «M1, M2, M3». Joyi keyin har birida yoziladi. */
  const nomlar = marka ? [nom.trim()].filter(Boolean) : [...new Set(nom.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))]; const c = sonOqi(ch);
  const xato = !nomlar.length ? 'Marka nomini yozing.' : c != null && (Number.isNaN(c) || c <= 0) ? 'Raqam noto‘g‘ri' : c != null && manba.trim().length < 3 ? 'Chegara loyihadan olinadi: qaysi varaq yoki hujjatdan ekanini yozing.' : null;
  const saqla = () => onSaqla(nomlar.map((n) => ({ ...(marka ? { id: marka.id } : {}), nom: n, ...(joy.trim() ? { joy: joy.trim() } : {}), ...(c != null ? { chegara_mm: ch, chegara_manba: manba.trim() } : {}) })));
  return (
    <div className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-surface-2 p-3" data-testid="marka-forma">
      <Maydon nom={marka ? t('Marka nomi') : t('Marka nomlari (vergul bilan)')} placeholder="M1, M2, M3" value={nom} maxLength={marka ? 50 : 2000} onChange={(e) => setNom(e.target.value)} />
      <Maydon nom={t('Joyi (o‘qlar, qavat)')} value={joy} maxLength={300} onChange={(e) => setJoy(e.target.value)} />
      <div className="grid grid-cols-2 gap-2"><Maydon nom={t('Loyihadagi chegara, mm')} inputMode="decimal" value={ch} onChange={(e) => setCh(e.target.value)} /><Maydon nom={t('Qaysi varaqdan')} value={manba} maxLength={300} onChange={(e) => setManba(e.target.value)} /></div>
      <p className="m-0 text-[13px] text-text-dim">{t('Chegarani bilmasangiz bo‘sh qoldiring: tizim o‘zidan qo‘ymaydi.')}</p>
      {xato && nom && <p role="status" className="m-0 text-[14px] text-text-dim">{t(xato)}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className="fz-btn fz-btn--primary min-h-12 flex-1" disabled={band || !!xato} onClick={() => void saqla()}>{t('Saqlash')}</button>{onYop && <button type="button" className="fz-btn min-h-12" onClick={onYop}>{t('Yopish')}</button>}
        {marka && onHolat && <SababliAmal nom={marka.soni ? t('Marka yo‘qolgan') : t('Ortiqcha marka')} savol={t('Sababi')} band={band} onTasdiq={(s) => void onHolat(s)} />}</div>
    </div>
  );
}

function SiklForma({ bosh, markalar, asboblar, band, onHolat, onYop, onSaqla }: { bosh: SiklShakli; markalar: readonly Marka[]; asboblar: readonly AsbobMalumot[]; band: boolean; onHolat: (h: SiklShakli) => void; onYop: () => void; onSaqla: Amal<[SiklYuki, File | null]> }) {
  const [h, setH] = useState(bosh); const [jadval, setJadval] = useState<File | null>(null); const [xabar, setXabar] = useState<string[]>([]); const oz = (x: Partial<SiklShakli>) => { const y = { ...h, ...x }; setH(y); onHolat(y); };
  const yozilgan = markalar.filter((m) => (h.otmetka[m.id] ?? '').trim()); const buzuq = yozilgan.find((m) => Number.isNaN(sonOqi(h.otmetka[m.id]) ?? NaN));
  const xato = buzuq ? 'Raqam noto‘g‘ri' : !yozilgan.length ? 'Kamida bitta markaning otmetkasini yozing.' : !h.reper.trim() ? 'Qaysi reperdan o‘lchanganini yozing.' : asbobXatosi(h.asbob, h.bajardi, h.sana);
  const oqi = (matn: string) => { const r = otmetkaImport(matn, markalar); oz({ otmetka: { ...h.otmetka, ...Object.fromEntries([...r.olchov].map(([k, v]) => [String(k), v])) } });
    setXabar([t('{n} ta marka o‘qildi.', { n: r.olchov.size }), ...(r.topilmadi.length ? [t('Ro‘yxatda yo‘q: {r}', { r: r.topilmadi.slice(0, 10).join(', ') })] : []), ...(r.buzuq ? [t('{n} ta qator o‘qilmadi.', { n: r.buzuq })] : [])]); };
  const saqla = () => onSaqla({ sana: h.sana, reper: h.reper.trim(), ...(h.yuklama.trim() ? { yuklama: h.yuklama.trim() } : {}), ...(h.izoh.trim() ? { izoh: h.izoh.trim() } : {}), ...asbobYuki(h.asbob, h.bajardi), olchovlar: markalar.map((m) => ({ marka_id: m.id, h: (h.otmetka[m.id] ?? '').trim() })) }, jadval);
  return (
    <section aria-label={t('Yangi o‘lchov')} className="flex flex-col gap-3" data-testid="sikl-forma">
      <h3 className="m-0 text-[17px] font-bold text-text">{t('Yangi o‘lchov')}</h3>
      <div className="grid grid-cols-2 gap-2"><Maydon nom={t('Sana')} type="date" max={bugunToshkent()} value={h.sana} onChange={(e) => e.target.value && oz({ sana: e.target.value })} /><Maydon nom={t('Qaysi reperdan')} value={h.reper} maxLength={200} onChange={(e) => oz({ reper: e.target.value })} />
        <Maydon className="col-span-2" nom={t('Shu kungacha qurilgani (yuklama)')} placeholder={t('masalan: 3-qavat plitasi quyilgan')} value={h.yuklama} maxLength={300} onChange={(e) => oz({ yuklama: e.target.value })} /></div>
      <JadvalOqish namuna="M1; 100,1234" fayl={jadval} onMatn={oqi} onFayl={setJadval} />{xabar.length > 0 && <div role="status" className="rounded-[var(--radius-md)] bg-surface-2 p-3 text-[14px]">{xabar.map((x) => <div key={x}>{x}</div>)}</div>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">{markalar.map((m) => { const f = yozishFarqi(m, h.otmetka[m.id] ?? '', h.sana); const oshdi = f && m.chegaraMm != null && f.birinchi > m.chegaraMm; return (
        <li key={m.id} className="grid grid-cols-[1fr_1.2fr] items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="marka-olchov"><span className="min-w-0 text-[15px] font-semibold text-text">{m.nom}<span className="block text-[12px] font-normal text-text-dim">{m.joy}{m.oxirgiH != null && ` · ${t('oldin')} ${m.oxirgiH.toLocaleString('ru-RU', { maximumFractionDigits: 4 })}`}</span></span>
          <input className={`${inp} h-14 text-[20px] font-semibold`} inputMode="decimal" autoComplete="off" aria-label={t('{nom} otmetkasi, m', { nom: m.nom })} value={h.otmetka[m.id] ?? ''} onChange={(e) => oz({ otmetka: { ...h.otmetka, [m.id]: e.target.value } })} />
          {f && <span role="status" className={`col-span-2 rounded-[var(--radius-sm)] px-2 py-1 text-[14px] text-text ${oshdi ? 'bg-[var(--danger-soft)] font-semibold' : 'bg-surface-2'}`}>{t('Birinchisidan')}: {mmMatni(f.birinchi)} · {t('oldingisidan')}: {mmMatni(f.oldingi)}{oshdi && ` · ${t('chegaradan oshdi')}`}</span>}</li>); })}</ul>
      <p className="m-0 text-[13px] text-text-dim">{t('O‘lchanmagan markani bo‘sh qoldiring: «o‘lchanmagan» bo‘lib yoziladi.')}</p>
      <AsbobQismi asbob={h.asbob} bajardi={h.bajardi} sana={h.sana} asboblar={asboblar} onAsbob={(asbob) => oz({ asbob })} onBajardi={(bajardi) => oz({ bajardi })} /><Maydon nom={t('Izoh')} value={h.izoh} maxLength={1000} onChange={(e) => oz({ izoh: e.target.value })} />
      {xato && <p role="status" className="m-0 text-[14px] text-text-dim">{t(xato)}</p>}
      <div className="flex gap-2"><Katta asosiy disabled={!!xato || band} onClick={() => void saqla()} data-testid="sikl-saqla">{band ? t('Saqlanmoqda…') : t('Saqlash')}</Katta><button type="button" className="fz-btn min-h-14" onClick={onYop}>{t('Yopish')}</button></div>
    </section>
  );
}
