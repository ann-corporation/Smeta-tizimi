/** Bitta mashinaning TO va ta'mir kartasi: ko'rsatkich, qoidalar, ta'mirlar (ombor chiqimlari bilan), tarix. */
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, FileText, Gauge, Package, Pencil, Plus, Undo2, Wrench } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { matnSora, tasdiqSora } from '../../umumiy/ui/tasdiq-yadro';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { defektVedomosti } from '../../lib/texnika-tamir/hujjat';
import { qismMiqdori, type MashinaKartasi, type ParkMashina, type Tamir, type TamirQism, type ToQoida } from '../../lib/texnika-tamir/model';
import { KorsatkichForm, QismForm, QoidaForm, TamirForm, ToBajarildiForm, TugatishForm, type Nomli } from './TexnikaTamirFormalar';
import { TO_HOLAT, korsatkichMatni, kun, mashinaNomi, mezonMatni, oraliqMatni, son, tamirXatoMatni, tavsifMatni, useTamirYuborish, type TamirServis } from './texnika-tamir-umumiy';

type Oyna = { tur: 'qoida'; q: ToQoida | null } | { tur: 'to'; bosh: number | null } | { tur: 'korsatkich' } | { tur: 'tamir'; x: Tamir | null } | { tur: 'tugat' | 'qism'; x: Tamir };
const T = 'fz-btn min-h-[44px]';
const TAMIR_HOLAT = (h: Tamir['holat']) => (h === 'tugadi' ? { nom: t('tugagan'), rang: 'fz-stamp--ok' } : h === 'bekor' ? { nom: t('bekor qilingan'), rang: '' } : h === 'tamirda' ? { nom: t('ta’mirlanmoqda'), rang: 'fz-stamp--warn' } : { nom: t('xabar berilgan'), rang: 'fz-stamp--danger' });

/** Qism qatori ombor yozuvidan: yopiq, o'chirilgan yoki bekor bo'lsa miqdor o'rniga sababi. */
function QismMatni({ q }: { q: TamirQism }) {
  if (q.yopiq) return <span className="text-text-mute">{t('ombor yozuvi sizga ochiq emas')}</span>;
  if (q.yoq) return <span className="text-danger">{t('ombor yozuvi o‘chirilgan')}</span>;
  return <>{q.nomi} · {q.bekor ? <span className="text-danger">{t('ombor chiqimni bekor qilgan')}</span> : <b className="font-medium">{son(qismMiqdori(q))} {q.birligi}</b>}<span className="text-[12px] text-text-mute"> · {kun(q.sana)}{q.ombor && ` · ${q.ombor}`}</span></>;
}
/** Kartaga o'tmagan qayd «eski → yangi» deb ko'rsatilmaydi. */
const ozgarish = (eski: number | null, yangi: string, otdi: boolean) => (otdi ? `${son(eski)} → ${yangi}` : t('{q} (faqat tarixda)', { q: yangi }));

export function TexnikaTamirKarta({ kompaniyaId, kompaniyaNomi, mashinaId, park, obyektlar, yozishMumkin, servis, onOrqaga, onOzgardi }: {
  kompaniyaId: number; kompaniyaNomi: string | null; mashinaId: number; park: readonly ParkMashina[]; obyektlar: readonly Nomli[]; yozishMumkin: boolean; servis: TamirServis; onOrqaga: () => void; onOzgardi: () => void;
}) {
  const [d, setD] = useState<MashinaKartasi | null>(null); const [xato, setXato] = useState<string | null>(null); const [oyna, setOyna] = useState<Oyna | null>(null); const [hujjat, setHujjat] = useState<Uint8Array | null>(null);
  const { yubor, xato: yozXato, band } = useTamirYuborish(kompaniyaId, servis);
  const [n, setN] = useState(0);
  useEffect(() => {
    let faol = true;
    void servis.mashina(kompaniyaId, mashinaId).then((r) => { if (!faol) return; if (r.ok) { setD(r); setXato(null); } else setXato(tamirXatoMatni(r)); });
    return () => { faol = false; };
  }, [kompaniyaId, mashinaId, servis, n]);
  const yangila = useCallback(() => { setN((x) => x + 1); onOzgardi(); }, [onOzgardi]);
  const yozildi = useCallback(() => { setOyna(null); toast(t('Yozildi'), 'ok'); yangila(); }, [yangila]);
  const bekor = async (amal: 'qoida_bekor' | 'to_bekor' | 'tamir_bekor', data: Record<string, unknown>, sarlavha: string, matn: string) => {
    const sabab = await matnSora({ sarlavha, matn, yorliq: t('Sabab'), majburiy: true, minUzunlik: 3, tasdiqMatni: t('Bekor qilish'), bekorMatni: t('Qaytish'), xavfli: true });
    if (sabab && await yubor(amal, { ...data, sabab })) yozildi();
  };
  const ajrat = async (q: TamirQism) => {
    if (await tasdiqSora({ sarlavha: t('Qismni ajratish'), matn: t('Qism bu ta’mirdan ajratiladi. Ombor yozuvi o‘zgarmaydi.'), tasdiqMatni: t('Ajratish'), bekorMatni: t('Qaytish') }) && await yubor('qism_ajrat', { id: q.id })) yozildi();
  };
  const orqaga = <button type="button" className={`${T} self-start`} onClick={onOrqaga}><ArrowLeft size={16} aria-hidden="true" />{t('Hamma mashinalar')}</button>;
  if (!d) return <div className="flex flex-col gap-3">{orqaga}{xato ? <><p role="alert" className="m-0 text-[13px] text-danger">{xato}</p><button type="button" className={`${T} self-start`} onClick={() => { setXato(null); setN((x) => x + 1); }}>{t('Qayta urinish')}</button></> : <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>}</div>;
  const m = d.mashina; const f = { kompaniyaId, servis, bugun: d.bugun, onYop: () => setOyna(null), onYozildi: yozildi };

  return <section className="flex min-w-0 flex-col gap-3" aria-label={mashinaNomi(m)}>
    {orqaga}
    <div className="rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2"><h2 className="m-0 min-w-0 break-words text-[17px] font-semibold">{mashinaNomi(m)}</h2>
        {m.holat === 'remontda' && <span className="fz-stamp fz-stamp--danger">{t('ta’mirda')}</span>}{m.holat === 'nofaol' && <span className="fz-stamp">{t('ishlatilmaydi')}</span>}{m.egalik === 'ijara' && <span className="fz-chip">{t('ijara')}</span>}</div>
      <p className="mb-0 mt-1 text-[13px] text-text-dim" data-testid="korsatkich">{korsatkichMatni(m)}{(m.km_manba === 'reys' || m.soat_manba === 'reys') && ` · ${t('oxirgi reysdan')}`}</p>
      {yozishMumkin && <div className="mt-2 flex flex-wrap gap-2">
        {m.qoidalar.length > 0 && <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={() => setOyna({ tur: 'to', bosh: null })}><Wrench size={16} aria-hidden="true" />{t('TO bajarildi')}</button>}
        <button type="button" className={T} onClick={() => setOyna({ tur: 'korsatkich' })}><Gauge size={16} aria-hidden="true" />{t('Ko‘rsatkichni yangilash')}</button>
        <button type="button" className={T} onClick={() => setOyna({ tur: 'tamir', x: null })}>{t('Nosozlik yozish')}</button></div>}
    </div>
    {(xato || yozXato) && <p role="alert" className="m-0 text-[13px] text-danger">{xato ?? yozXato}</p>}

    <div className="flex items-center justify-between gap-2"><h3 className="m-0 text-[15px] font-semibold">{t('TO qoidalari')}</h3>{yozishMumkin && <button type="button" className={T} onClick={() => setOyna({ tur: 'qoida', q: null })}><Plus size={16} aria-hidden="true" />{t('Qoida qo‘shish')}</button>}</div>
    {!m.qoidalar.length && <p className="m-0 text-[13px] text-text-dim">{t('TO qoidasi kiritilmagan: bu mashinaning TO muddati noma’lum.')}</p>}
    <ul className="m-0 flex list-none flex-col gap-2 p-0">{m.qoidalar.map((q) => <li key={q.id} className="rounded-lg border border-border bg-surface p-3" data-testid={`qoida-${q.id}`}>
      <div className="flex flex-wrap items-center gap-2"><b className="min-w-0 break-words text-[14px]">{q.nom}</b><span className={`fz-stamp ${TO_HOLAT[q.muddat.holat].rang}`}>{TO_HOLAT[q.muddat.holat].nom()}</span></div>
      <p className="m-0 text-[13px]">{q.muddat.mezonlar.map(mezonMatni).join(' · ')}</p>
      <p className="m-0 text-[12px] text-text-mute">{t('har {o}', { o: oraliqMatni(q) })} · {q.oxirgi ? t('oxirgisi {s}', { s: kun(q.oxirgi.sana) }) : t('oxirgisi yozilmagan')}{q.muddat.holat === 'vaqtida' && q.muddat.mezonlar.some((x) => x.chegara_yoq) && ` · ${t('ogohlantirish chegarasi qo‘yilmagan')}`}{q.izoh && ` · ${q.izoh}`}</p>
      {yozishMumkin && <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={T} onClick={() => setOyna({ tur: 'to', bosh: q.id })}>{t('Bajarildi')}</button>
        <button type="button" className={T} aria-label={t('{nom}: tahrirlash', { nom: q.nom })} onClick={() => setOyna({ tur: 'qoida', q })}><Pencil size={16} aria-hidden="true" /></button>
        <button type="button" className={T} disabled={band} aria-label={t('{nom}: qoidani olib tashlash', { nom: q.nom })} onClick={() => void bekor('qoida_bekor', { id: q.id, versiya: q.versiya }, t('Qoidani olib tashlash'), t('«{nom}» qoidasi olib tashlanadi. Bajarilgan TO tarixi qoladi.', { nom: q.nom }))}><Undo2 size={16} aria-hidden="true" /></button></div>}
    </li>)}</ul>

    <h3 className="m-0 text-[15px] font-semibold">{t('Ta’mirlar')}</h3>
    {!d.tamirlar.length && <p className="m-0 text-[13px] text-text-dim">{t('Ta’mir yozuvi yo‘q.')}</p>}
    <ul className="m-0 flex list-none flex-col gap-2 p-0">{d.tamirlar.map((x) => { const h = TAMIR_HOLAT(x.holat); const ochiq = x.holat === 'xabar' || x.holat === 'tamirda'; return <li key={x.id} className={`rounded-lg border border-border bg-surface p-3 ${x.holat === 'bekor' ? 'opacity-60' : ''}`} data-testid={`tamir-${x.id}`}>
      <div className="flex flex-wrap items-center gap-2"><span className={`fz-stamp ${h.rang}`}>{h.nom}</span><span className="text-[12px] text-text-mute">{kun(x.buzilgan_sana)}{x.tugagan_sana && ` — ${kun(x.tugagan_sana)}`}</span></div>
      <p className="m-0 mt-1 whitespace-pre-line break-words text-[14px]">{tavsifMatni(x)}</p>
      {x.nima_qilindi && <p className="m-0 whitespace-pre-line break-words text-[13px] text-text-dim">{t('Qilindi: {q}', { q: x.nima_qilindi })}</p>}
      <p className="m-0 text-[12px] text-text-mute">{[x.toxtagan_kun != null ? t('ishlamagan: {n} kun', { n: x.toxtagan_kun }) : x.holat !== 'bekor' && t('mashina to‘xtamagan'), x.obyekt, x.xabar_bergan && t('xabar bergan: {k}', { k: x.xabar_bergan }),
        x.bajaruvchi_turi === 'oz' ? t('o‘zimiz') : x.bajaruvchi_turi === 'tashqi' ? t('tashqi usta') : null, x.bajaruvchi, x.prostoy && t('to‘xtalish yozuvi: {s}, {n} soat', { s: kun(x.prostoy.sana), n: son(x.prostoy.soat) }) + (x.prostoy.holat === 'bekor' ? ` (${t('bekor qilingan')})` : ''),
        x.bekor_sabab && t('bekor sababi: {s}', { s: x.bekor_sabab })].filter(Boolean).join(' · ')}</p>
      {x.qismlar.length > 0 && <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0" aria-label={t('Ehtiyot qismlar')}>{x.qismlar.map((q) => <li key={q.id} className="flex min-h-[44px] items-center justify-between gap-2 border-t border-border/60 text-[13px]">
        <span className="min-w-0 break-words"><QismMatni q={q} /></span>
        {yozishMumkin && !q.yopiq && <button type="button" className={`${T} shrink-0`} disabled={band} onClick={() => void ajrat(q)}>{t('Ajratish')}</button>}</li>)}</ul>}
      {!x.yopiq && <div className="mt-2 flex flex-wrap gap-2">
        {yozishMumkin && ochiq && <><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={() => setOyna({ tur: 'tugat', x })}>{t('Ta’mir tugadi')}</button><button type="button" className={T} aria-label={t('Ta’mirni tahrirlash')} onClick={() => setOyna({ tur: 'tamir', x })}><Pencil size={16} aria-hidden="true" /></button></>}
        {yozishMumkin && x.holat !== 'bekor' && <button type="button" className={T} onClick={() => setOyna({ tur: 'qism', x })}><Package size={16} aria-hidden="true" />{t('Ehtiyot qism')}</button>}
        {x.holat !== 'bekor' && <button type="button" className={T} onClick={() => setHujjat(defektVedomosti({ tashkilot: kompaniyaNomi, bugun: d.bugun, mashina: m, tamir: x }))}><FileText size={16} aria-hidden="true" />{t('Nuqsonlar vedomosti')}</button>}
        {yozishMumkin && x.holat !== 'bekor' && <button type="button" className={T} disabled={band} aria-label={t('Ta’mir yozuvini bekor qilish')} onClick={() => void bekor('tamir_bekor', { id: x.id, versiya: x.versiya }, t('Ta’mir yozuvini bekor qilish'), t('Yozuv tarixda qoladi, lekin hisobga kirmaydi. Bog‘langan ombor chiqimlari bo‘shaydi.'))}><Undo2 size={16} aria-hidden="true" /></button>}
      </div>}</li>; })}</ul>
    {d.tamirlar_jami > d.tamirlar.length && <p className="m-0 text-[12px] text-text-mute">{t('Oxirgi {s} tasi ko‘rsatildi, jami {j} ta.', { s: d.tamirlar.length, j: d.tamirlar_jami })}</p>}

    <h3 className="m-0 text-[15px] font-semibold">{t('Bajarilgan TO')}</h3>
    {!d.yozuvlar.length && <p className="m-0 text-[13px] text-text-dim">{t('TO yozuvi yo‘q.')}</p>}
    <ul className="m-0 flex list-none flex-col p-0">{d.yozuvlar.map((y) => <li key={y.id} className={`flex min-h-[44px] items-center justify-between gap-2 border-b border-border/60 py-1 text-[13px] ${y.holat === 'bekor' ? 'opacity-60' : ''}`} data-testid={`to-${y.id}`}>
      <span className="min-w-0 break-words"><b className="font-medium">{y.nom}</b> · {kun(y.sana)}<span className="block text-[12px] text-text-mute">{[y.km != null && t('{n} km', { n: son(y.km) }), y.motosoat != null && t('{n} moto-soat', { n: son(y.motosoat) }), y.km == null && y.motosoat == null && t('ko‘rsatkich yozilmagan'), y.boshlangich && t('tizimdan oldin qilingan'), y.bajaruvchi, y.izoh, y.holat === 'bekor' && t('bekor sababi: {s}', { s: y.bekor_sabab ?? '—' })].filter(Boolean).join(' · ')}</span></span>
      {yozishMumkin && y.holat === 'amalda' && <button type="button" className={`${T} shrink-0`} disabled={band} aria-label={t('{nom}, {s}: bekor qilish', { nom: y.nom, s: kun(y.sana) })} onClick={() => void bekor('to_bekor', { id: y.id }, t('TO yozuvini bekor qilish'), t('Muddat avvalgi TO dan qayta hisoblanadi.'))}><Undo2 size={16} aria-hidden="true" /></button>}</li>)}</ul>
    {d.yozuvlar_jami > d.yozuvlar.length && <p className="m-0 text-[12px] text-text-mute">{t('Oxirgi {s} tasi ko‘rsatildi, jami {j} ta.', { s: d.yozuvlar.length, j: d.yozuvlar_jami })}</p>}
    {d.hisoblagich.length > 0 && <details className="text-[13px]"><summary className="min-h-[44px] cursor-pointer py-2">{t('Ko‘rsatkich qo‘lda o‘zgartirilgan: {n}', { n: d.hisoblagich.length })}</summary><ul className="m-0 flex list-none flex-col gap-1 p-0">{d.hisoblagich.map((h) => <li key={h.id} className="text-[12px] text-text-dim">
      {[kun(h.sana), h.km != null && ozgarish(h.eski_km, t('{n} km', { n: son(h.km) }), h.karta_km == null || h.karta_km === h.km), h.motosoat != null && ozgarish(h.eski_motosoat, t('{n} moto-soat', { n: son(h.motosoat) }), h.karta_motosoat == null || h.karta_motosoat === h.motosoat), h.izoh].filter(Boolean).join(' · ')}</li>)}</ul></details>}

    {oyna?.tur === 'qoida' && <QoidaForm {...f} mashina={m} qoida={oyna.q} />}
    {oyna?.tur === 'to' && <ToBajarildiForm {...f} mashina={m} bosh={oyna.bosh} />}
    {oyna?.tur === 'korsatkich' && <KorsatkichForm {...f} mashina={m} />}
    {oyna?.tur === 'tamir' && <TamirForm {...f} park={park} mashina={m} tamir={oyna.x} obyektlar={obyektlar} />}
    {oyna?.tur === 'tugat' && <TugatishForm {...f} tamir={oyna.x} />}
    {oyna?.tur === 'qism' && <QismForm {...f} tamir={oyna.x} />}
    {hujjat && <BepulKorish bytes={hujjat} sarlavha={t('Ta’mir uchun nuqsonlar vedomosti (namuna)')} onClose={() => setHujjat(null)} />}
  </section>;
}
