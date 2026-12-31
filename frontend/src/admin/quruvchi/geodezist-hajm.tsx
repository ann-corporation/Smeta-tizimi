/**
 * SYOMKADAN HAJM (20270304120000): otmetkadan qazish, to'kish va qatlam hajmi, smeta ishi bilan solishtirish va prorabga fakt taklifi.
 * Telefonda (GeodezistUyi) ham, «Qurilish maydoni → Geodezist» da ham shu bo'lim. Ekrandagi son oldindan ko'rish; yozuvdagi hajm serverniki.
 * Fakt bu yerdan yozilmaydi — prorab tasdiqlaydi. Noma'lum otmetka 0 emas: hisob to'xtaydi va joyi aytiladi. Zichlik taxmin qilinmaydi. Pul yo'q.
 */
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Copy, Layers, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { toast } from '../../umumiy/ui/Toast';
import { hajmHolat, hajmKiritmaOl, hajmlarOl, type HajmRoyxat, type HajmYuki } from '../../api/t2-geodezist';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hajmHujjat } from '../../lib/quruvchi/geodezist-hujjat';
import {
  boshKiritma, davomKiritma, hajmHisobla, hajmRoyxatOqi, ishHajmi, ishMosmi, kiritmaImport, OLCHOV_NOMI, piketMatni, piketOqi, setkaOlchami, sonOqi, tugunNomi, USUL_IZOHI, USUL_NOMI,
  type HajmBog, type HajmIsh, type HajmUsul, type HajmYozuv, type Kiritma, type Olchov,
} from '../../lib/quruvchi/geodezist-hajm';
import { Katta } from '../darvoza/qismlar';
import { belgiAlmash } from './geodezist-qator';
import { AsbobQismi, asbobXatosi, asbobYuki, Belgi, BOSH_ASBOB, EskiOgoh, inp, JadvalOqish, kunMatn, lbl, Maydon, SababliAmal, son } from './geodezist-umumiy';
import { useGeoMalumot, useQoralama } from './useGeoMalumot';
import { almashtir as alm, type Amal, type BolimProps } from './geodezist-turlar';
import { RasmiyKorinish, type AsbobMalumot } from './sifat-korinish';

export type HajmShakli = { raqam: string; sana: string; oldingi: string; joy: string; reja: boolean; izoh: string; asbob: AsbobMalumot; bajardi: string; kiritma: Kiritma };
const birlikM = (o: Olchov) => (o === 'maydon' ? 'm²' : 'm³');
/** Navbatdagi rad etilgan yozuvni shaklga qaytarish. */
export const hajmShakliga = (f: HajmYuki): HajmShakli => ({ raqam: f.raqam, sana: f.sana, oldingi: f.oldingi_sana ?? '', joy: f.joy, reja: f.sirt_2 === 'loyiha', izoh: f.izoh ?? '', kiritma: f.kiritma, bajardi: f.bajardi_fio,
  asbob: { nom: f.asbob_nom, raqam: f.asbob_raqam ?? '', tekshiruv: f.asbob_tekshiruv_sana, amal: f.asbob_amal_gacha } });
const keyingiRaqam = (y: readonly { raqam: string }[]) => `H-${y.reduce((m, x) => Math.max(m, Number(/(\d+)\s*$/.exec(x.raqam)?.[1] ?? 0)), 0) + 1}`;

export function HajmBolimi({ boshlangich, onShakl, ...p }: BolimProps & { boshlangich?: HajmShakli | null; onShakl?: (ochiq: boolean) => void }) {
  const { kompaniyaId: kid, obyektId: oid } = p; const kalit = `geo-hajm:${kid}:${p.uid ?? 0}:${oid}`;
  const d = useGeoMalumot<HajmRoyxat>(kalit, () => hajmlarOl(kid, oid), hajmRoyxatOqi, p.yangilik ?? 0);
  const q = useQoralama<HajmShakli>(`${kalit}:qoralama`);
  const [shakl, setShakl] = useState<HajmShakli | null>(boshlangich ?? null); const [band, setBand] = useState(false); const [hammasi, setHammasi] = useState(false);
  useEffect(() => { onShakl?.(!!shakl); }, [shakl, onShakl]);
  const yozuvlar = d.data?.yozuvlar ?? []; const oxirgi = yozuvlar.find((y) => !y.bekor);
  const tayyor = { bajardi: p.men ?? oxirgi?.bajardi ?? '', asbob: p.asboblar[0] ?? (oxirgi ? { nom: oxirgi.asbobNom, raqam: oxirgi.asbobRaqam ?? '', tekshiruv: oxirgi.asbobTekshiruv, amal: oxirgi.asbobAmal } : BOSH_ASBOB) };
  const yangi = (usul: HajmUsul) => setShakl({ raqam: keyingiRaqam(yozuvlar), sana: bugunToshkent(), oldingi: '', joy: '', reja: false, izoh: '', kiritma: boshKiritma(usul), ...tayyor });
  const davom = async (y: HajmYozuv) => {
    setBand(true); const r = await hajmKiritmaOl(kid, oid, y); setBand(false);
    if (!r.ok) { toast(t(r.xato), 'danger'); return; }
    setShakl({ raqam: keyingiRaqam(yozuvlar), sana: bugunToshkent(), oldingi: y.sana, joy: y.joy, reja: false, izoh: '', kiritma: davomKiritma(r.data), bajardi: p.men ?? y.bajardi, asbob: p.asboblar[0] ?? { nom: y.asbobNom, raqam: y.asbobRaqam ?? '', tekshiruv: y.asbobTekshiruv, amal: y.asbobAmal } });
  };
  if (shakl) return <HajmForma key={shakl.raqam + shakl.kiritma.usul} bosh={shakl} asboblar={p.asboblar} onHolat={q.yoz} onYop={() => { setShakl(null); }} onSaqla={async (f, fayl) => {
    const r = await p.yubor({ shakl: 'hajm', forma: f }, fayl);
    if (r.t === 'rad') { toast(t(r.xato), 'danger'); return; }
    q.yoz(null); setShakl(null); d.yangila(); toast(r.t === 'ketdi' ? t('Hajm hisoblandi va saqlandi') : t('Telefonga yozildi, internet kelganda o‘zi ketadi'), r.t === 'ketdi' ? 'ok' : 'warn');
  }} />;
  return (
    <div className="flex flex-col gap-3" data-testid="hajm-bolimi">
      <EskiOgoh xato={d.xato} eski={d.eski} onQayta={d.yangila} />
      {q.qoralama && p.yozadi && <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="hajm-qoralama"><b className="text-[15px]">{t('Tugallanmagan')}: {q.qoralama.joy || t(USUL_NOMI[q.qoralama.kiritma.usul])}</b>
        <span className="flex gap-2"><button type="button" className="fz-btn fz-btn--primary min-h-12 flex-1" onClick={() => setShakl(q.qoralama!)}>{t('Davom ettirish')}</button><button type="button" className="fz-btn fz-btn--ghost min-h-12" onClick={() => q.yoz(null)}>{t('Olib tashlash')}</button></span></div>}
      {p.yozadi && <section aria-label={t('Yangi hajm hisobi')} className="flex flex-col gap-2"><h3 className="m-0 text-[15px] font-bold text-text">{t('Yangi hajm hisobi')}</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{(['setka', 'kesim', 'qatlam', 'dastur'] as const).map((u) => (
          <button key={u} type="button" onClick={() => yangi(u)} className="flex min-h-14 flex-col items-start rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-left text-text"><b className="text-[15px]">{t(USUL_NOMI[u])}</b><span className="text-[13px] text-text-dim">{t(USUL_IZOHI[u])}</span></button>))}</div></section>}
      {!d.data && !d.xato && <div className="skel h-24 rounded-[var(--radius-md)]" role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} />}
      {d.data && <section aria-label={t('Hajm hisoblari')} className="flex flex-col gap-2"><h3 className="m-0 text-[15px] font-bold text-text">{t('Hajm hisoblari')} <span className="font-normal text-text-dim">({yozuvlar.filter((y) => !y.bekor).length})</span></h3>
        {yozuvlar.length === 0 ? <p className="m-0 text-[14px] text-text-dim">{t('Hali hajm hisobi yo‘q. Usulni tanlab birinchisini yozing.')}</p>
          : <ul className="m-0 flex list-none flex-col gap-2 p-0">{(hammasi ? yozuvlar : yozuvlar.slice(0, 10)).map((y) => <HajmKarta key={y.id} y={y} ishlar={d.data!.ishlar} {...p} band={band} onDavom={() => void davom(y)} onOzgardi={d.yangila} />)}</ul>}
        {yozuvlar.length > 10 && <button type="button" className="fz-btn min-h-12" onClick={() => setHammasi((x) => !x)}>{hammasi ? t('Kamroq ko‘rsatish') : t('Yana {n} ta', { n: yozuvlar.length - 10 })}</button>}
      </section>}
    </div>
  );
}

/* ───── Shakl ───── */
function HajmForma({ bosh, asboblar, onHolat, onYop, onSaqla }: { bosh: HajmShakli; asboblar: readonly AsbobMalumot[]; onHolat: (h: HajmShakli) => void; onYop: () => void; onSaqla: Amal<[HajmYuki, File | null]> }) {
  const [h, setH] = useState(bosh); const [fayl, setFayl] = useState<File | null>(null); const [band, setBand] = useState(false); const [ogoh, setOgoh] = useState<string[]>([]); const [importXato, setImportXato] = useState<string | null>(null);
  const oz = (x: Partial<HajmShakli>) => { const y = { ...h, ...x }; setH(y); onHolat(y); };
  const k = h.kiritma; const hisob = useMemo(() => hajmHisobla(k), [k]); const bugun = bugunToshkent();
  const xato = !hisob.ok ? hisob.xato : h.joy.trim().length < 2 ? 'Joy nomini yozing (masalan: kotlovan, PK 0–PK 5)' : !h.raqam.trim() ? 'Hujjat raqamini yozing' : h.oldingi && h.oldingi >= h.sana ? 'Oldingi syomka sanasi hozirgisidan oldin bo‘lsin' : k.usul === 'dastur' && !fayl ? 'Boshqa dastur natijasi uchun hisob faylini biriktiring.' : asbobXatosi(h.asbob, h.bajardi, h.sana);
  const saqla = async () => {
    if (xato || band) return; setBand(true);
    try { await onSaqla({ raqam: h.raqam.trim(), sana: h.sana, ...(h.oldingi ? { oldingi_sana: h.oldingi } : {}), joy: h.joy.trim(), sirt_1: 'haqiqiy', sirt_2: h.reja ? 'loyiha' : 'haqiqiy', ...(h.izoh.trim() ? { izoh: h.izoh.trim() } : {}), ...asbobYuki(h.asbob, h.bajardi), kiritma: k }, fayl); } finally { setBand(false); }
  };
  const oqi = (matn: string) => {
    if (k.usul === 'dastur') return; const r = kiritmaImport(k.usul, matn, k.usul === 'setka' ? k : undefined); setOgoh([]); setImportXato(null);
    if (!r.ok) { setImportXato(r.xato); return; }
    const y = r.kiritma; oz({ kiritma: y.usul === 'qatlam' && k.usul === 'qatlam' ? { ...y, uzunlik: k.uzunlik, eni: k.eni, maydon: k.maydon, loyiha_mm: k.loyiha_mm } : y }); setOgoh([`n:${r.n}`, ...r.ogoh]);
  };
  const ogohMatni = (o: string) => { const [tur, q] = o.split(':'); return tur === 'n' ? t('{n} ta nuqta o‘qildi.', { n: q }) : tur === 'siljish' ? t('Nuqta setka tugunidan eng ko‘pi {n} m siljigan, hisob tugun bo‘yicha.', { n: q.replace('.', ',') }) : t('{n} ta tugun jadvalda yo‘q: otmetkasini yozing yoki «tashqarida» deb belgilang.', { n: q }); };
  return (
    <section aria-label={t(USUL_NOMI[k.usul])} className="flex flex-col gap-3" data-testid="hajm-forma">
      <h3 className="m-0 text-[17px] font-bold text-text">{t(USUL_NOMI[k.usul])}<span className="block text-[13px] font-normal text-text-dim">{t(USUL_IZOHI[k.usul])}</span></h3>
      <Maydon nom={t('Joyi')} placeholder={t('masalan: kotlovan, PK 0–PK 5')} value={h.joy} maxLength={500} onChange={(e) => oz({ joy: e.target.value })} />
      <div role="group" aria-label={t('Nimani hisoblaysiz?')} className="grid grid-cols-2 gap-2">{([false, true] as const).map((r) => <button key={String(r)} type="button" aria-pressed={h.reja === r} onClick={() => oz({ reja: r })} className={`fz-btn min-h-12 text-[14px] ${h.reja === r ? 'fz-btn--primary' : ''}`}>{r ? t('Reja: loyiha sirtigacha') : t('Bajarilgan hajm')}</button>)}</div>
      {k.usul !== 'dastur' && <JadvalOqish namuna={k.usul === 'setka' ? 'X; Y; H1; H2' : k.usul === 'kesim' ? 'ПК 0+20; 3,5; H1; H2' : '1; H1; H2'} onMatn={oqi} />}
      {importXato && <p role="alert" className="m-0 text-[14px] text-danger">{/^Qator \d+$/.test(importXato) ? t('Jadvalning {n}-qatori o‘qilmadi. Tuzatib qayta qo‘ying.', { n: importXato.slice(6) }) : t(importXato)}</p>}
      {ogoh.length > 0 && <div role="status" className="rounded-[var(--radius-md)] bg-surface-2 p-3 text-[14px] text-text">{ogoh.map((o) => <div key={o}>{ogohMatni(o)}</div>)}</div>}
      <p className="m-0 text-[13px] text-text-dim">{t('H1 — oldingi otmetka, H2 — hozirgi (yoki loyiha) otmetka, metrda.')}</p>
      <KiritmaMaydoni k={k} onOzgar={(y) => oz({ kiritma: y })} />
      <div role="status" aria-live="polite" data-testid="hajm-korinish" className={`rounded-[var(--radius-md)] p-3 text-text ${hisob.ok ? 'bg-[var(--ok-soft)]' : 'bg-surface-2'}`}>
        {hisob.ok ? <><div className="grid grid-cols-2 gap-2">{(['kesish', 'tokish', 'maydon'] as const).filter((o) => hisob.n[o] != null).map((o) => <div key={o}><span className="block text-[13px] text-text-dim">{t(OLCHOV_NOMI[o])}</span><b className="text-[22px] leading-tight">{son(hisob.n[o])} <span className="text-[15px]">{birlikM(o)}</span></b></div>)}
          {hisob.n.ortachaMm != null && <div><span className="block text-[13px] text-text-dim">{t('O‘rtacha qalinlik')}</span><b className="text-[22px] leading-tight">{son(hisob.n.ortachaMm)} <span className="text-[15px]">{t('mm')}</span></b><span className="block text-[12px] text-text-dim">{son(hisob.n.minMm)} – {son(hisob.n.maxMm)}</span></div>}</div>
          {!!hisob.n.chegaraKatak && <p className="m-0 mt-2 text-[13px] text-text-dim">{t('Chegaradagi {n} ta katak uchburchak bo‘lib hisoblandi.', { n: hisob.n.chegaraKatak })}</p>}</>
          : <span className="text-[14px]">{t(hisob.xato)}{hisob.joy ? `: ${hisob.joy}` : ''}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Maydon nom={t('Syomka sanasi')} type="date" max={bugun} value={h.sana} onChange={(e) => e.target.value && oz({ sana: e.target.value })} /><Maydon nom={t('Raqami')} value={h.raqam} maxLength={100} onChange={(e) => oz({ raqam: e.target.value })} />
        {!h.reja && <Maydon className="col-span-2" nom={t('Oldingi syomka sanasi')} type="date" max={h.sana} value={h.oldingi} onChange={(e) => oz({ oldingi: e.target.value })} izoh={t('Bo‘sh qolsa hajm ish boshidan beri deb olinadi. Shu davrda faktga yozilgani taklifdan ayiriladi.')} />}
      </div>
      <AsbobQismi asbob={h.asbob} bajardi={h.bajardi} sana={h.sana} asboblar={asboblar} onAsbob={(asbob) => oz({ asbob })} onBajardi={(bajardi) => oz({ bajardi })} />
      <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface px-3 text-center text-[15px] font-semibold text-text focus-within:outline focus-within:outline-2 focus-within:outline-accent">{fayl ? fayl.name : t('Sxema fayli yoki surati (DWG, DXF, PDF, rasm)')}<input type="file" accept="image/*,application/pdf,.dwg,.dxf" className="sr-only" data-testid="hajm-fayl" onChange={(e) => { setFayl(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
      <Maydon nom={t('Izoh')} value={h.izoh} maxLength={1000} onChange={(e) => oz({ izoh: e.target.value })} />
      {hisob.ok && xato && <p role="status" className="m-0 text-[14px] text-text-dim">{t(xato)}</p>}
      <div className="flex gap-2"><Katta asosiy disabled={!!xato || band} onClick={() => void saqla()} data-testid="hajm-saqla">{band ? t('Saqlanmoqda…') : t('Saqlash')}</Katta><button type="button" className="fz-btn min-h-14" onClick={onYop}>{t('Yopish')}</button></div>
    </section>
  );
}

const Son = ({ nom, qiymat, onQiymat, belgi }: { nom: string; qiymat: string; onQiymat: (v: string) => void; belgi?: boolean }) => (
  <span className="flex min-w-0 gap-1"><input className="input h-11 w-full min-w-[72px] px-2 text-[16px] text-text" inputMode="decimal" autoComplete="off" aria-label={nom} placeholder={nom.split(' ').at(-1)} value={qiymat} onChange={(e) => onQiymat(e.target.value)} />
    {belgi && <button type="button" tabIndex={-1} aria-label={t('{nom}: ishorani almashtirish', { nom })} className="grid h-11 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-border bg-surface text-[16px]" onClick={() => onQiymat(belgiAlmash(qiymat))}>±</button>}</span>);
const Och = ({ nom, onClick }: { nom: string; onClick: () => void }) => <button type="button" aria-label={nom} onClick={onClick} className="grid h-11 w-11 shrink-0 place-items-center text-text-mute"><X size={18} aria-hidden="true" /></button>;

function KiritmaMaydoni({ k, onOzgar }: { k: Kiritma; onOzgar: (k: Kiritma) => void }) {
  if (k.usul === 'setka') {
    const olcham = (u: number, q: number) => { if (u >= 2 && q >= 2 && u * q <= 2000) onOzgar(setkaOlchami(k, u, q)); };
    const sanoq = (nom: string, v: number, f: (n: number) => void) => <span className={lbl}>{nom}<span className="flex items-center gap-1"><button type="button" className="fz-btn h-12 w-12" aria-label={`${nom} −1`} onClick={() => f(v - 1)}>−</button><b className="min-w-8 text-center text-[18px] text-text">{v}</b><button type="button" className="fz-btn h-12 w-12" aria-label={`${nom} +1`} onClick={() => f(v + 1)}>+</button></span></span>;
    return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2"><Maydon nom={t('Qadam X, m')} inputMode="decimal" value={k.a} onChange={(e) => onOzgar({ ...k, a: e.target.value })} /><Maydon nom={t('Qadam Y, m')} inputMode="decimal" value={k.b} onChange={(e) => onOzgar({ ...k, b: e.target.value })} />
          {sanoq(t('Ustun'), k.ustun, (n) => olcham(n, k.qator))}{sanoq(t('Qator'), k.qator, (n) => olcham(k.ustun, n))}</div>
        <div className="max-h-[60vh] overflow-auto rounded-[var(--radius-md)] border border-border"><table className="border-collapse text-[13px]"><tbody>{Array.from({ length: k.qator }, (_, j) => <tr key={j}>{Array.from({ length: k.ustun }, (_x, i) => { const m = j * k.ustun + i; const x = k.tugunlar[m]; const nom = tugunNomi(m, k.ustun); return (
          <td key={i} className={`border border-border p-1.5 align-top ${x.tashqi ? 'bg-surface-2' : ''}`}><div className="flex min-w-[112px] flex-col gap-1"><button type="button" aria-pressed={!!x.tashqi} aria-label={t('{n}-tugun tashqarida', { n: nom })} onClick={() => onOzgar({ ...k, tugunlar: alm(k.tugunlar, m, { tashqi: !x.tashqi }) })} className="flex min-h-9 items-center justify-between gap-1 text-left text-text-dim"><b>{nom}</b><span className="text-[12px]">{x.tashqi ? t('tashqarida') : t('ichida')}</span></button>
            {!x.tashqi && <><Son nom={`${nom} H1`} qiymat={x.z1} onQiymat={(v) => onOzgar({ ...k, tugunlar: alm(k.tugunlar, m, { z1: v }) })} belgi /><Son nom={`${nom} H2`} qiymat={x.z2} onQiymat={(v) => onOzgar({ ...k, tugunlar: alm(k.tugunlar, m, { z2: v }) })} belgi /></>}</div></td>); })}</tr>)}</tbody></table></div>
      </div>
    );
  }
  if (k.usul === 'kesim') return (
    <div className="flex flex-col gap-2">{k.kesimlar.map((x, i) => { const m = piketOqi(x.pk); const oz = (y: Partial<typeof x>) => onOzgar({ ...k, kesimlar: alm(k.kesimlar, i, y) }); return (
      <div key={i} className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="kesim">
        <div className="flex items-end gap-1"><Maydon className="flex-1" nom={t('{n}-kesim: boshidan masofa, m', { n: i + 1 })} inputMode="text" value={x.pk} onChange={(e) => oz({ pk: e.target.value })} onBlur={() => { if (m != null) oz({ pk: String(m) }); }} izoh={m != null ? piketMatni(m) : undefined} />{k.kesimlar.length > 2 && <Och nom={t('{n}-kesimni olib tashlash', { n: i + 1 })} onClick={() => onOzgar({ ...k, kesimlar: k.kesimlar.filter((_, j) => j !== i) })} />}</div>
        {x.nuqtalar.length === 0 ? <div className="grid grid-cols-2 gap-2"><Maydon nom={t('Qazish yuzasi, m²')} inputMode="decimal" value={x.f_kesish} onChange={(e) => oz({ f_kesish: e.target.value })} /><Maydon nom={t('To‘kish yuzasi, m²')} inputMode="decimal" value={x.f_tokish} onChange={(e) => oz({ f_tokish: e.target.value })} /></div>
          : x.nuqtalar.map((n, j) => <div key={j} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1"><Son nom={t('{n}-nuqta masofa', { n: j + 1 })} qiymat={n.o} onQiymat={(v) => oz({ nuqtalar: alm(x.nuqtalar, j, { o: v }) })} /><Son nom={`${j + 1} H1`} qiymat={n.z1} onQiymat={(v) => oz({ nuqtalar: alm(x.nuqtalar, j, { z1: v }) })} /><Son nom={`${j + 1} H2`} qiymat={n.z2} onQiymat={(v) => oz({ nuqtalar: alm(x.nuqtalar, j, { z2: v }) })} /><Och nom={t('{n}-nuqtani olib tashlash', { n: j + 1 })} onClick={() => oz({ nuqtalar: x.nuqtalar.filter((_, z) => z !== j) })} /></div>)}
        <button type="button" className="fz-btn min-h-11 text-[14px]" onClick={() => oz({ nuqtalar: [...x.nuqtalar, ...(x.nuqtalar.length ? [0] : [0, 1]).map(() => ({ o: '', z1: '', z2: '' }))] })}>{x.nuqtalar.length ? t('+ Nuqta') : t('Otmetkalar bo‘yicha hisoblash')}</button>
      </div>); })}
      <button type="button" className="fz-btn min-h-12" onClick={() => onOzgar({ ...k, kesimlar: [...k.kesimlar, { pk: '', f_kesish: '', f_tokish: '', nuqtalar: (k.kesimlar.at(-1)?.nuqtalar ?? []).map((n) => ({ o: n.o, z1: '', z2: '' })) }] })}>{t('+ Kesim')}</button></div>);
  if (k.usul === 'qatlam') return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2"><Maydon nom={t('Uzunligi, m')} inputMode="decimal" value={k.uzunlik} onChange={(e) => onOzgar({ ...k, uzunlik: e.target.value })} /><Maydon nom={t('Eni, m')} inputMode="decimal" value={k.eni} onChange={(e) => onOzgar({ ...k, eni: e.target.value })} />
        <Maydon nom={t('yoki maydoni, m²')} inputMode="decimal" value={k.maydon} onChange={(e) => onOzgar({ ...k, maydon: e.target.value })} /><Maydon nom={t('Loyiha qalinligi, mm')} inputMode="decimal" value={k.loyiha_mm} onChange={(e) => onOzgar({ ...k, loyiha_mm: e.target.value })} /></div>
      {k.nuqtalar.map((x, i) => { const oz = (y: Partial<typeof x>) => onOzgar({ ...k, nuqtalar: alm(k.nuqtalar, i, y) }); return <div key={i} className="grid grid-cols-[56px_1fr_1fr_1fr_auto] gap-1" data-testid="qatlam-nuqta"><input className="input h-11 min-w-0 px-2 text-[15px]" aria-label={t('{n}-nuqta nomi', { n: i + 1 })} value={x.nom} maxLength={50} onChange={(e) => oz({ nom: e.target.value })} />
        <Son nom={`${i + 1} H1`} qiymat={x.z1} onQiymat={(v) => oz({ z1: v })} /><Son nom={`${i + 1} H2`} qiymat={x.z2} onQiymat={(v) => oz({ z2: v })} /><Son nom={t('{n}-nuqta qalinlik, mm', { n: i + 1 })} qiymat={x.h_mm} onQiymat={(v) => oz({ h_mm: v })} />
        {k.nuqtalar.length > 1 ? <Och nom={t('{n}-nuqtani olib tashlash', { n: i + 1 })} onClick={() => onOzgar({ ...k, nuqtalar: k.nuqtalar.filter((_, j) => j !== i) })} /> : <span />}</div>; })}
      <p className="m-0 text-[13px] text-text-dim">{t('Otmetkalar o‘rniga shurf yoki kerndan o‘lchangan qalinlikni (mm) yozsangiz ham bo‘ladi.')}</p>
      <button type="button" className="fz-btn min-h-12" onClick={() => onOzgar({ ...k, nuqtalar: [...k.nuqtalar, { nom: String(k.nuqtalar.length + 1), z1: '', z2: '', h_mm: '' }] })}>{t('+ Nuqta')}</button></div>);
  return <div className="grid grid-cols-2 gap-2"><Maydon className="col-span-2" nom={t('Dastur nomi')} value={k.dastur} maxLength={100} onChange={(e) => onOzgar({ ...k, dastur: e.target.value })} /><Maydon nom={t('Qazish, m³')} inputMode="decimal" value={k.kesish} onChange={(e) => onOzgar({ ...k, kesish: e.target.value })} />
    <Maydon nom={t('To‘kish, m³')} inputMode="decimal" value={k.tokish} onChange={(e) => onOzgar({ ...k, tokish: e.target.value })} /><Maydon nom={t('Maydon, m²')} inputMode="decimal" value={k.maydon} onChange={(e) => onOzgar({ ...k, maydon: e.target.value })} /></div>;
}

/* ───── Karta ───── */
const BOG_HOLATI: Record<'qoralama' | 'tasdiqlangan' | 'rad', [string, 'warn' | 'ok' | 'danger']> = { qoralama: ['Prorab tasdig‘ini kutmoqda', 'warn'], tasdiqlangan: ['Faktga yozildi', 'ok'], rad: ['Prorab rad etdi', 'danger'] };
function BogQatori({ b }: { b: HajmBog }) {
  const kop = !b.holat && b.taklifHajm == null && b.faktHajm >= b.olchovHajm;
  return <li className="flex flex-col gap-0.5 border-t border-border pt-2 text-[14px]" data-testid="hajm-bog"><span className="font-semibold text-text">{b.kod ? `${b.kod} · ` : ''}{b.nom}</span>
    <span className="text-text-dim">{t(OLCHOV_NOMI[b.olchov])}: {son(b.qism)} {birlikM(b.olchov)} = <b className="text-text">{son(b.olchovHajm)} × {b.birlik}</b>{b.faktHajm !== 0 && ` · ${t('faktda bor edi')}: ${son(b.faktHajm)}`}{b.taklifHajm != null && ` · ${t('taklif')}: ${son(b.taklifHajm)}`}</span>
    <span className="flex flex-wrap items-center gap-1">{b.holat ? <Belgi rang={BOG_HOLATI[b.holat][1]}>{b.holat === 'tasdiqlangan' ? <CheckCircle2 size={14} className="mr-1" aria-hidden="true" /> : b.holat === 'qoralama' ? <Clock size={14} className="mr-1" aria-hidden="true" /> : null}{t(BOG_HOLATI[b.holat][0])}</Belgi> : <Belgi rang={kop ? 'warn' : 'dim'}>{kop ? t('Faktda o‘lchangandan kam emas: prorab bilan solishtiring') : t('Faqat solishtirilgan')}</Belgi>}{b.qarorIzoh && <span className="text-text-dim">{b.qarorIzoh}</span>}</span></li>;
}
function HajmKarta({ y, ishlar, kompaniyaId, obyektId, obyektNom, yozadi, band: tashqiBand, onDavom, onOzgardi }: BolimProps & { y: HajmYozuv; ishlar: readonly HajmIsh[]; band: boolean; onDavom: () => void; onOzgardi: () => void }) {
  const [och, setOch] = useState<'bog' | 'hujjat' | null>(null); const [kir, setKir] = useState<Kiritma | null>(null); const [band, setBand] = useState(false); const reja = y.sirt2 === 'loyiha' || y.sirt1 === 'loyiha';
  const hujjat = async () => { if (och === 'hujjat') { setOch(null); return; } if (!kir) { setBand(true); const r = await hajmKiritmaOl(kompaniyaId, obyektId, y); setBand(false); if (!r.ok) { toast(t(r.xato), 'danger'); return; } setKir(r.data); } setOch('hujjat'); };
  const bekor = async (sabab: string) => { setBand(true); const r = await hajmHolat({ kompaniyaId, hajmId: y.id, amal: 'bekor', malumot: { sabab } }); setBand(false); toast(r.ok ? t('Bekor qilindi.') : t(r.xato), r.ok ? 'ok' : 'danger'); if (r.ok) onOzgardi(); };
  return (
    <li className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="hajm-karta">
      <div className="flex items-start justify-between gap-2"><span className="text-[15px] font-semibold text-text">{y.joy}<span className="block text-[13px] font-normal text-text-dim">№ {y.raqam} · {kunMatn(y.oldingiSana)} → {kunMatn(y.sana)} · {t(USUL_NOMI[y.usul])}</span></span>{y.bekor && <Belgi rang="danger">{t('bekor qilingan')}</Belgi>}{!y.bekor && reja && <Belgi rang="dim">{t('Reja')}</Belgi>}</div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">{(['kesish', 'tokish', 'maydon'] as const).filter((o) => y[o] != null).map((o) => <span key={o} className="text-[14px] text-text-dim">{t(OLCHOV_NOMI[o])}: <b className="text-[17px] text-text">{son(y[o])} {birlikM(o)}</b></span>)}</div>
      {y.bekor ? <p className="m-0 text-[14px] text-text-dim">{y.bekor}</p> : <>
        {y.boglar.length > 0 && <ul className="m-0 flex list-none flex-col gap-2 p-0">{y.boglar.map((b) => <BogQatori key={b.id} b={b} />)}</ul>}
        <div className="flex flex-wrap gap-2">
          {yozadi && <button type="button" className="fz-btn fz-btn--primary min-h-11" aria-expanded={och === 'bog'} onClick={() => setOch(och === 'bog' ? null : 'bog')}><Layers size={16} aria-hidden="true" />{reja ? t('Smeta bilan solishtirish') : t('Smeta ishiga bog‘lash')}</button>}
          {yozadi && y.usul !== 'dastur' && !reja && <button type="button" className="fz-btn min-h-11" disabled={tashqiBand} onClick={onDavom}><Copy size={16} aria-hidden="true" />{t('Keyingi syomka')}</button>}
          <button type="button" className="fz-btn min-h-11" aria-expanded={och === 'hujjat'} disabled={band} onClick={() => void hujjat()}>{t('Rasmiy ko‘rinish')}</button>
          {yozadi && <SababliAmal nom={t('Bekor qilish')} savol={t('Bekor qilish sababi')} band={band} onTasdiq={(s) => void bekor(s)} />}
        </div>
        {och === 'bog' && <IshgaBoglash y={y} ishlar={ishlar} kompaniyaId={kompaniyaId} reja={reja} onTayyor={() => { setOch(null); onOzgardi(); }} />}
        {och === 'hujjat' && kir && <RasmiyKorinish tur="geodezik_akt" jadval={hajmHujjat({ obyekt: obyektNom, h: y, kiritma: kir })} />}
      </>}
    </li>
  );
}

function IshgaBoglash({ y, ishlar, kompaniyaId, reja, onTayyor }: { y: HajmYozuv; ishlar: readonly HajmIsh[]; kompaniyaId: number; reja: boolean; onTayyor: () => void }) {
  const olchovlar = (['kesish', 'tokish', 'maydon'] as const).filter((o) => (y[o] ?? 0) > 0);
  const [olchov, setOlchov] = useState<Olchov>(olchovlar[0] ?? 'kesish'); const [ish, setIsh] = useState<HajmIsh | null>(null); const [qidir, setQidir] = useState(''); const [qism, setQism] = useState(''); const [z, setZ] = useState(''); const [zm, setZm] = useState(''); const [band, setBand] = useState(false);
  const mos = useMemo(() => ishlar.filter((i) => ishMosmi(i, olchov) && (!qidir.trim() || qidiruvdaBor(`${i.kod ?? ''} ${i.nom} ${i.bolim ?? ''}`, qidir))), [ishlar, olchov, qidir]);
  const jami = y[olchov] ?? 0; const q = sonOqi(qism) ?? jami; const zich = sonOqi(z); const hajm = ish && q > 0 ? ishHajmi(ish, q, zich) : null;
  const xato = !ish ? null : Number.isNaN(q) || q <= 0 || q > jami ? 'Qism umumiy hajmdan katta bo‘lmasin.' : ish.asos === 't' && (!zich || zm.trim().length < 3) ? 'Tonnaga o‘tkazish uchun zichlikni va uning manbasini yozing.' : null;
  const yubor = async (amal: 'bogla' | 'taklif') => {
    if (!ish || xato) return; setBand(true);
    const r = await hajmHolat({ kompaniyaId, hajmId: y.id, amal, malumot: { qator_id: ish.qatorId, olchov, ...(qism.trim() ? { qism } : {}), ...(ish.asos === 't' ? { zichlik: z, zichlik_manba: zm.trim() } : {}) } }); setBand(false);
    if (!r.ok) { toast(t(r.xato), 'danger'); return; }
    const kop = r.xom?.code === 'FAKT_KOP';
    toast(kop ? t('Faktda o‘lchangandan kam emas: taklif yuborilmadi, farq kartada.') : amal === 'taklif' ? t('Prorabga yuborildi. U tasdiqlagach faktga o‘tadi.') : t('Solishtirildi'), kop ? 'warn' : 'ok'); onTayyor();
  };
  if (!olchovlar.length) return <p className="m-0 text-[14px] text-text-dim">{t('Bu hisobda hajm 0: bog‘lash uchun narsa yo‘q.')}</p>;
  return (
    <div className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-surface-2 p-3" data-testid="ishga-boglash">
      {olchovlar.length > 1 && <div role="group" aria-label={t('Qaysi hajm?')} className="flex flex-wrap gap-2">{olchovlar.map((o) => <button key={o} type="button" aria-pressed={o === olchov} className={`fz-chip min-h-11 ${o === olchov ? 'fz-chip--accent' : ''}`} onClick={() => { setOlchov(o); setIsh(null); setQism(''); }}>{t(OLCHOV_NOMI[o])}: {son(y[o])} {birlikM(o)}</button>)}</div>}
      {!ish ? <>
        <label className={lbl}>{t('Qaysi smeta ishi?')}<input type="search" className={inp} placeholder={t('Ish nomi yoki shifri')} value={qidir} onChange={(e) => setQidir(e.target.value)} /></label>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">{mos.slice(0, 20).map((i) => <li key={i.qatorId}><button type="button" onClick={() => setIsh(i)} className="min-h-12 w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-left text-[14px] text-text">{i.kod ? `${i.kod} · ` : ''}{i.nom}<span className="block text-[12px] text-text-dim">{[i.bolim, i.birlik, `${t('smetada')} ${son(i.smetaHajm)}`, `${t('faktda')} ${son(i.faktHajm)}`].filter(Boolean).join(' · ')}</span></button></li>)}</ul>
        {mos.length > 20 && <p className="m-0 text-[13px] text-text-dim">{t('Yana {n} ta ish bor, qidiring', { n: mos.length - 20 })}</p>}
        {mos.length === 0 && <p className="m-0 text-[14px] text-text-dim">{t('Birligi mos ish topilmadi (hajm: m³ yoki t, maydon: m²).')}</p>}
      </> : <>
        <div className="flex items-start justify-between gap-2 text-[14px]"><b className="text-text">{ish.kod ? `${ish.kod} · ` : ''}{ish.nom}</b><button type="button" className="min-h-11 shrink-0 font-semibold text-[var(--accent-text)]" onClick={() => setIsh(null)}>{t('O‘zgartirish')}</button></div>
        <Maydon nom={t('Shu ishga tegishli qismi, {b}', { b: birlikM(olchov) })} inputMode="decimal" placeholder={son(jami)} value={qism} onChange={(e) => setQism(e.target.value)} izoh={t('Bo‘sh qolsa hammasi: {n}', { n: `${son(jami)} ${birlikM(olchov)}` })} />
        {ish.asos === 't' && <div className="grid grid-cols-2 gap-2"><Maydon nom={t('Zichlik, t/m³')} inputMode="decimal" value={z} onChange={(e) => setZ(e.target.value)} /><Maydon nom={t('Zichlik manbasi')} placeholder={t('laboratoriya bayonnomasi №')} maxLength={300} value={zm} onChange={(e) => setZm(e.target.value)} /></div>}
        <dl className="m-0 grid grid-cols-3 gap-2 text-[13px]" data-testid="solishtirish">{([['Syomkada', hajm], ['Smetada', ish.smetaHajm], ['Faktda (jami)', ish.faktHajm]] as const).map(([nom, v]) => <div key={nom}><dt className="text-text-dim">{t(nom)}</dt><dd className="m-0 text-[17px] font-bold text-text">{son(v)}</dd></div>)}</dl>
        <p className="m-0 text-[13px] text-text-dim">{t('Birlik')}: {ish.birlik}</p>
        {xato && <p role="status" className="m-0 text-[14px] text-text-dim">{t(xato)}</p>}
        <div className="flex flex-wrap gap-2">{!reja && <button type="button" className="fz-btn fz-btn--primary min-h-12 flex-1" disabled={band || !!xato} onClick={() => void yubor('taklif')}>{t('Prorabga fakt deb taklif qilish')}</button>}
          <button type="button" className="fz-btn min-h-12" disabled={band || !!xato} onClick={() => void yubor('bogla')}>{t('Faqat solishtirish')}</button></div>
      </>}
    </div>
  );
}
