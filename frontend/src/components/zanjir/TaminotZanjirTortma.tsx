import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Link2, Unlink, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN, formatSum } from '../../lib/format';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import {
  fakturalarRoyxati, qatorZanjiri, raqamsizNavbat, yukHolati, zanjirXatoMatni, zanjirYoz,
  type ZanjirYozTur, type ZanjirYuk,
} from '../../api/zanjir-api';
import {
  bogHajmi, narxFarqi, tolovJami, yetishmaydi,
  type Fakturalar, type FakturaYozuv, type Navbat, type QatorZanjir, type Yetishmovchilik, type ZanjirKirim,
} from '../../lib/zanjir/taminot';
import { kirimTegKalit } from '../../lib/zanjir/kalit';

/**
 * F-2 qatori → ta'minot zanjiri tortmasi (WP-09). Bitta bosish: kirim ↔ faktura ↔ shartnoma ↔ to'lov, har biri hajm, summa va manba bilan;
 * tizim «nima yetishmaydi» ro'yxatini o'zi chiqaradi; raqamsiz kirim navbati summasi; fakturalar (bitta faktura = bitta yozuv, belgisizi alohida).
 * Server funksiyasi yo'q bo'lsa (ZANJIR_RPC_YOQ) — tortma sababini ko'rsatadi, hech narsa yozilmaydi.
 */
type Tab = 'qator' | 'navbat' | 'faktura';
type Yuk<T> = ZanjirYuk<T>;
const natija = yukHolati;

const MANBA: Record<string, string> = {
  kirim: 'kirimda yozilgan', toldirilgan: 'keyin to‘ldirilgan', qolda: 'qo‘lda bog‘langan', raqam: 'raqam va kontragent bo‘yicha',
  qarz_asos: 'qarz asosidan', taraf_nomi: 'shartnoma tarafi nomidan', shartnoma: 'shartnoma bo‘yicha',
  qator_teg: 'qator tegi', faktura_teg: 'faktura tegi', ombor: 'ombor obyektidan', teg: 'belgilangan', belgisiz: 'obyekt belgilanmagan',
  aralash: 'bir necha obyekt', tegishli_emas: 'tegishli emas deb belgilangan',
};
const manbaMatni = (m: string | null | undefined) => (m ? t(MANBA[m] ?? m) : t('noma’lum'));

/** Narx ko'rish ruxsati yo'q odamda «noma'lum» emas, «ko'rinmaydi» yoziladi: noma'lum narx va yopiq narx har xil narsa. */
const NarxKorinadi = createContext(true);
function Pul({ v, xarid = false }: { v: number | null | undefined; xarid?: boolean }) {
  const korinadi = useContext(NarxKorinadi);
  if (xarid && !korinadi) return <span className="text-text-mute">{t('ko‘rinmaydi')}</span>;
  return v == null ? <span className="text-text-mute">{t('noma’lum')}</span> : <FmtN val={v} />;
}
function Hajm({ v, b }: { v: number | null | undefined; b?: string | null }) {
  return v == null ? <span className="text-text-mute">{t('noma’lum')}</span> : <><FmtN val={v} kasr={3} />{b ? <> {b}</> : null}</>;
}
function Manba({ m }: { m: string | null | undefined }) {
  return <small className="block text-[11px] text-text-mute">{t('Manba')}: {manbaMatni(m)}</small>;
}
function Qadam({ n, nom, holat, children }: { n: number; nom: string; holat: 'bor' | 'yoq' | 'yashirin'; children: ReactNode }) {
  const cls = holat === 'bor' ? 'border-accent/50' : holat === 'yoq' ? 'border-warn/60' : 'border-border';
  return (
    <li className={`rounded-lg border ${cls} p-3`}>
      <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-surface-2 text-[11px]" aria-hidden="true">{n}</span>
        <span>{t(nom)}</span>
        {holat === 'bor' ? <CheckCircle2 className="h-4 w-4 text-accent" aria-label={t('bor')} /> : holat === 'yoq' ? <AlertTriangle className="h-4 w-4 text-warn" aria-label={t('yetishmaydi')} /> : null}
      </div>
      <div className="text-[12px]">{children}</div>
    </li>
  );
}

function yetishmovchilikMatni(y: Yetishmovchilik): string {
  switch (y.tur) {
    case 'kirim_yoq': return y.nomzod > 0 ? t('Ombor kirimi bog‘lanmagan: {n} ta mos kirim topildi — pastda bog‘lang', { n: y.nomzod }) : t('Ombor kirimi yo‘q: bu material omborga kirmagan yoki boshqa nom bilan kiritilgan');
    case 'hajm_kam': return t('Hajm yetmaydi: F-2 da {a}, kirimlarda {b}', { a: y.f2Hajm, b: y.kirimHajm });
    case 'kirim_bekor': return t('Kirim #{id} bekor qilingan yoki to‘liq qaytarilgan: bog‘ni oling', { id: y.kirimId });
    case 'raqam_yoq': return t('Kirim #{id}: faktura raqami yo‘q', { id: y.kirimId });
    case 'narx_yoq': return t('Kirim #{id}: narx yo‘q (QQS siz narx kiritilmagan)', { id: y.kirimId });
    case 'faktura_yoq': return t('Kirim #{id}: «{r}» raqamli faktura hujjati tizimda yo‘q', { id: y.kirimId, r: y.raqam });
    case 'faktura_takror': return t('Kirim #{id}: shu faktura {n} marta ortiqcha yozilgan', { id: y.kirimId, n: y.soni });
    case 'obyekt_belgisiz': return t('Kirim #{id}: faktura qaysi obyektga tegishli belgilanmagan — obyekt jamiga kirmaydi', { id: y.kirimId });
    case 'tegishli_emas': return t('Kirim #{id}: faktura bu loyihaga tegishli emas deb belgilangan', { id: y.kirimId });
    case 'shartnoma_yoq': return t('Kirim #{id}: yetkazuvchi shartnomasi topilmadi (kimdan: {k})', { id: y.kirimId, k: y.kimdan ?? t('noma’lum') });
    case 'tolov_yoq': return t('Shartnoma #{id}: to‘lov yo‘q', { id: y.shartnomaId });
    case 'narx_yuqori': return t('Kirim #{id}: F-2 narxi xarid narxidan birlikda {f} so‘m yuqori', { id: y.kirimId, f: formatSum(y.birlikFarq) });
    case 'korinmaydi': return y.bolim === 'narx' ? t('Xarid narxini ko‘rish ruxsati yo‘q') : y.bolim === 'ombor' ? t('Ombor ma’lumotini ko‘rish ruxsati yo‘q') : t('Shartnoma va to‘lovni ko‘rish ruxsati yo‘q');
  }
}

export function TaminotZanjirTortma(p: { kompaniyaId: number; aktQatorId: number; obyektId: number; obyektNom: string; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('qator');
  const [z, setZ] = useState<Yuk<QatorZanjir>>({ holat: 'yuklanmoqda' });
  const [nav, setNav] = useState<Yuk<Navbat> | null>(null);
  const [fak, setFak] = useState<Yuk<Fakturalar> | null>(null);
  const [band, setBand] = useState(false);
  const yopRef = useRef<HTMLButtonElement>(null);
  const { kompaniyaId, aktQatorId, obyektId, onClose } = p;

  const yukla = useCallback(async () => { setZ({ holat: 'yuklanmoqda' }); setZ(natija(await qatorZanjiri(kompaniyaId, aktQatorId))); }, [kompaniyaId, aktQatorId]);
  const navYukla = useCallback(async () => { setNav({ holat: 'yuklanmoqda' }); setNav(natija(await raqamsizNavbat(kompaniyaId, obyektId))); }, [kompaniyaId, obyektId]);
  const fakYukla = useCallback(async () => { setFak({ holat: 'yuklanmoqda' }); setFak(natija(await fakturalarRoyxati(kompaniyaId, obyektId))); }, [kompaniyaId, obyektId]);

  useEffect(() => { void yukla(); }, [yukla]);
  useEffect(() => { if (tab === 'navbat' && nav == null) void navYukla(); if (tab === 'faktura' && fak == null) void fakYukla(); }, [tab, nav, fak, navYukla, fakYukla]);
  useEffect(() => {
    yopRef.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const yoz = async (tur: ZanjirYozTur, yuk: Record<string, unknown>, muvaffaq: string) => {
    if (band) return;
    setBand(true);
    try {
      const r = await zanjirYoz(kompaniyaId, yangiOperationId(), tur, yuk);
      if (!r.ok) { toast(t(zanjirXatoMatni(r.code)), 'danger'); return; }
      toast(t(muvaffaq), 'ok');
      await yukla();
      if (nav) void navYukla();
      if (fak) void fakYukla();
    } finally { setBand(false); }
  };
  const bogla = (k: ZanjirKirim) => yoz('bog', { chap_tur: 'akt_qator', chap_id: aktQatorId, ong_tur: 'kirim', ong_id: k.kirim_id }, 'Kirim F-2 qatoriga bog‘landi');
  const bogBekor = (bogId: number) => yoz('bog_bekor', { bog_id: bogId }, 'Bog‘ olib tashlandi');
  const raqamYoz = (kirimId: number, raqam: string) => yoz('raqam', { kirim_id: kirimId, raqam }, 'Faktura raqami saqlandi');
  const teg = (kalit: string, tegishli: boolean) => yoz('teg', tegishli ? { kalit, obyekt_id: obyektId, tegishli: true } : { kalit, tegishli: false }, tegishli ? 'Faktura shu obyektga belgilandi' : 'Faktura bu loyihaga tegishli emas deb belgilandi');

  return (
    <div className="fixed inset-0 z-50 print:hidden" data-testid="zanjir-tortma">
      <button type="button" aria-label={t('Yopish')} tabIndex={-1} className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={t('Ta’minot zanjiri')} className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-border bg-surface shadow-2xl">
        <header className="flex items-start justify-between gap-2 border-b border-border p-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide text-text-dim">{t('Ta’minot zanjiri: F-2 qatori, kirim, faktura, to‘lov')}</p>
            <h2 className="truncate text-[15px] font-semibold">
              {z.holat === 'ok' ? <>{z.data.qator.kod && <span className="mr-1.5 text-text-dim">{z.data.qator.kod}</span>}{z.data.qator.nom || t('Nomsiz qator')}</> : t('F-2 qatori')}
            </h2>
            <p className="text-[12px] text-text-dim">{p.obyektNom}</p>
          </div>
          <button ref={yopRef} type="button" className="fz-btn" aria-label={t('Yopish')} onClick={onClose}><X /></button>
        </header>
        <div role="tablist" aria-label={t('Bo‘limlar')} className="flex gap-1 border-b border-border px-3 pt-2 text-[13px]">
          {([['qator', 'Shu qator'], ['navbat', 'Raqamsiz kirimlar'], ['faktura', 'Fakturalar']] as const).map(([k, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`rounded-t-md px-3 py-2 ${tab === k ? 'border-b-2 border-accent font-semibold' : 'text-text-dim'}`}>{t(n)}</button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4" role="tabpanel">
          {tab === 'qator' && <QatorBolim z={z} band={band} bogla={bogla} bogBekor={bogBekor} raqamYoz={raqamYoz} teg={teg} qaytaYukla={yukla} />}
          {tab === 'navbat' && <NavbatBolim nav={nav} band={band} raqamYoz={raqamYoz} />}
          {tab === 'faktura' && <FakturaBolim fak={fak} band={band} teg={teg} obyektNom={p.obyektNom} />}
        </div>
      </aside>
    </div>
  );
}

function XatoYoki<T>({ y, children }: { y: Yuk<T> | null; children: (d: T) => ReactNode }) {
  if (y == null || y.holat === 'yuklanmoqda') return <p className="text-[13px] text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (y.holat === 'xato') return <p className="rounded-lg border border-warn/50 p-3 text-[13px]" role="status" data-testid="zanjir-xato">{t(zanjirXatoMatni(y.code))}</p>;
  return <>{children(y.data)}</>;
}

function RaqamKirit({ kirimId, band, saqla }: { kirimId: number; band: boolean; saqla: (id: number, r: string) => void }) {
  const [r, setR] = useState('');
  return (
    <form className="mt-1 flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (r.trim()) saqla(kirimId, r.trim()); }}>
      <label className="sr-only" htmlFor={`zr-${kirimId}`}>{t('Faktura raqami')}</label>
      <input id={`zr-${kirimId}`} value={r} onChange={(e) => setR(e.target.value)} maxLength={64} placeholder={t('Faktura raqami')}
        className="w-36 rounded border border-border bg-surface px-2 py-1 text-[12px]" />
      <button type="submit" className="fz-btn" disabled={band || !r.trim()}>{t('Saqlash')}</button>
    </form>
  );
}

function KirimKarta({ k, z, band, bogBekor, raqamYoz, teg }: {
  k: ZanjirKirim; z: QatorZanjir; band: boolean; bogBekor?: (id: number) => void; raqamYoz: (id: number, r: string) => void; teg: (kalit: string, tegishli: boolean) => void;
}) {
  const f = narxFarqi(z.qator.narx, z.qator.hajm, z.qator.birlik, k);
  return (
    <div className="border-t border-border py-2 first:border-t-0" data-testid={`zanjir-kirim-${k.kirim_id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span>#{k.kirim_id} · {k.sana ?? t('sana yo‘q')} · {k.nomi}</span>
        {k.bog_id != null && bogBekor && <button type="button" className="fz-btn" disabled={band} onClick={() => bogBekor(k.bog_id!)}><Unlink />{t('Bog‘ni olib tashlash')}</button>}
      </div>
      <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
        <span>{t('Hajm')}: <Hajm v={bogHajmi(k)} b={k.birligi} /></span>
        <span>{t('Narx (QQS siz)')}: <Pul xarid v={k.narx} /></span>
        <span>{t('Summa (QQS siz)')}: <Pul xarid v={k.summa} /></span>
        <span>{t('Kimdan')}: {k.postavshik ?? t('noma’lum')}</span>
      </div>
      {k.qaytarilgan != null && k.qaytarilgan > 0 && <p className="text-text-dim">{t('Yetkazuvchiga qaytarildi')}: <Hajm v={k.qaytarilgan} b={k.birligi} />. {t('Hajm va summa qolgani bo‘yicha')}</p>}
      {!k.faol && <p className="text-warn">{t('Bu kirim bekor qilingan yoki to‘liq qaytarilgan')}</p>}
      <Manba m={k.bog_id != null ? 'qolda' : k.manba} />
      {f.holat === 'farq' && (
        <p className={f.birlikFarq > 0 ? 'text-warn' : 'text-text-dim'} data-testid="zanjir-narx-farq">
          {t('Narx farqi (F-2 − xarid, birlikda)')}: <FmtN val={f.birlikFarq} />{f.jamiFarq != null && <> · {t('F-2 hajmiga')}: <FmtN val={f.jamiFarq} /></>}
        </p>
      )}
      {f.holat === 'nomalum' && f.sabab === 'birlik_farq' && <p className="text-text-dim">{t('Birlik har xil — narx solishtirilmadi')}</p>}
      {k.faol && k.raqam == null && <RaqamKirit kirimId={k.kirim_id} band={band} saqla={raqamYoz} />}
      {k.faol && k.obyekt_id == null && k.obyekt_manba !== 'tegishli_emas' && (
        <div className="mt-1 flex flex-wrap gap-1">
          <button type="button" className="fz-btn" disabled={band} onClick={() => teg(k.faktura_kalit ?? kirimTegKalit(k.kirim_id), true)}>{t('Shu obyektga belgilash')}</button>
          <button type="button" className="fz-btn" disabled={band} onClick={() => teg(k.faktura_kalit ?? kirimTegKalit(k.kirim_id), false)}>{t('Tegishli emas')}</button>
        </div>
      )}
    </div>
  );
}

function QatorBolim({ z, band, bogla, bogBekor, raqamYoz, teg, qaytaYukla }: {
  z: Yuk<QatorZanjir>; band: boolean; bogla: (k: ZanjirKirim) => void; bogBekor: (id: number) => void; raqamYoz: (id: number, r: string) => void;
  teg: (kalit: string, tegishli: boolean) => void; qaytaYukla: () => void;
}) {
  return (
    <XatoYoki y={z}>
      {(d) => {
        const ys = yetishmaydi(d);
        const kir = d.kirimlar ?? [];
        const fakturali = kir.filter((k) => k.faktura != null || k.raqam != null);
        const tj = tolovJami(d.tolovlar);
        return (
          <NarxKorinadi.Provider value={d.ruxsat.narx}><div className="space-y-3">
            <section aria-label={t('Nima yetishmaydi')} className={`rounded-lg border p-3 text-[12px] ${ys.length ? 'border-warn/60' : 'border-accent/50'}`} data-testid="zanjir-yetishmaydi">
              <h3 className="mb-1 text-[13px] font-semibold">{ys.length ? t('Nima yetishmaydi: {n} ta', { n: ys.length }) : t('Zanjir to‘liq')}</h3>
              {ys.length > 0 && <ul className="list-disc space-y-0.5 pl-4">{ys.map((y, i) => <li key={i}>{yetishmovchilikMatni(y)}</li>)}</ul>}
            </section>
            <ol className="space-y-2">
              <Qadam n={1} nom="F-2 qatori" holat="bor">
                <div className="grid grid-cols-3 gap-x-3">
                  <span>{t('Hajm')}: <Hajm v={d.qator.hajm} b={d.qator.birlik} /></span>
                  <span>{t('Narx (ustamasiz)')}: {d.ruxsat.f2_narx ? <Pul v={d.qator.narx} /> : <span className="text-text-mute">{t('ko‘rinmaydi')}</span>}</span>
                  <span>{t('Summa (ustamasiz)')}: {d.ruxsat.f2_narx ? <Pul v={d.qator.summa} /> : <span className="text-text-mute">{t('ko‘rinmaydi')}</span>}</span>
                </div>
                <small className="block text-[11px] text-text-mute">{t('Manba')}: {t('F-2 №')} {d.qator.akt_raqam || '—'}{d.qator.oy ? ` · ${d.qator.oy.slice(0, 7)}` : ''}</small>
              </Qadam>
              <Qadam n={2} nom="Ombor kirimi" holat={d.kirimlar == null ? 'yashirin' : kir.length ? 'bor' : 'yoq'}>
                {d.kirimlar == null ? <p className="text-text-mute">{t('Ko‘rish ruxsati yo‘q')}</p>
                  : kir.length === 0 ? <p className="text-text-dim">{t('Bog‘langan kirim yo‘q')}</p>
                  : kir.map((k) => <KirimKarta key={k.kirim_id} k={k} z={d} band={band} bogBekor={bogBekor} raqamYoz={raqamYoz} teg={teg} />)}
                {(d.nomzodlar?.length ?? 0) > 0 && (
                  <div className="mt-2 rounded border border-dashed border-border p-2" data-testid="zanjir-nomzodlar">
                    <p className="mb-1 text-text-dim">{t('Mos kirimlar (nomi va obyekti bir xil) — tasdiqlab bog‘lang')}</p>
                    {d.nomzodlar!.map((k) => (
                      <div key={k.kirim_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-1 first:border-t-0">
                        <span>#{k.kirim_id} · {k.sana ?? '—'} · <Hajm v={k.obyomi} b={k.birligi} /> · <Pul xarid v={k.summa} /> · {k.postavshik ?? t('noma’lum')}</span>
                        <button type="button" className="fz-btn" disabled={band} onClick={() => bogla(k)}><Link2 />{t('Bog‘lash')}</button>
                      </div>
                    ))}
                  </div>
                )}
              </Qadam>
              <Qadam n={3} nom="Yetkazuvchi fakturasi" holat={d.kirimlar == null ? 'yashirin' : fakturali.length && fakturali.length === kir.length ? 'bor' : 'yoq'}>
                {kir.length === 0 ? <p className="text-text-dim">{t('Kirim bog‘langach ko‘rinadi')}</p> : kir.map((k) => (
                  <div key={k.kirim_id} className="border-t border-border py-1 first:border-t-0">
                    <span>#{k.kirim_id}: </span>
                    {k.raqam == null ? <span className="text-warn">{t('raqam yo‘q')}</span> : <>
                      <b>№ {k.raqam}</b>
                      {k.faktura ? <> · {k.faktura.sana ?? '—'} · {k.faktura.kontragent ?? '—'} · {t('Hujjat summasi')}: <Pul xarid v={k.faktura.summa} /></> : <span className="text-text-dim"> · {t('faktura hujjati tizimda yo‘q')}</span>}
                    </>}
                    <Manba m={k.faktura ? k.faktura.manba : k.raqam_manba} />
                    <small className="block text-[11px] text-text-mute">{t('Obyekt')}: {manbaMatni(k.obyekt_manba)}</small>
                  </div>
                ))}
              </Qadam>
              <Qadam n={4} nom="Shartnoma" holat={d.shartnomalar == null ? 'yashirin' : d.shartnomalar.length ? 'bor' : 'yoq'}>
                {d.shartnomalar == null ? <p className="text-text-mute">{t('Ko‘rish ruxsati yo‘q')}</p>
                  : d.shartnomalar.length === 0 ? <p className="text-text-dim">{t('Shartnoma topilmadi')}</p>
                  : d.shartnomalar.map((s) => {
                    const m = kir.find((k) => k.shartnoma_id === s.id)?.shartnoma_manba ?? 'qolda';
                    return (
                      <div key={s.id} className="border-t border-border py-1 first:border-t-0">
                        <b>№ {s.raqam || '—'}</b> · {s.taraf ?? '—'} · {t('Summa (QQS siz)')}: <Pul v={s.summa_bez_nds} />
                        <Manba m={m} />
                      </div>
                    );
                  })}
              </Qadam>
              <Qadam n={5} nom="To‘lov" holat={d.tolovlar == null ? 'yashirin' : d.tolovlar.length ? 'bor' : 'yoq'}>
                {d.tolovlar == null ? <p className="text-text-mute">{t('Ko‘rish ruxsati yo‘q')}</p>
                  : d.tolovlar.length === 0 ? <p className="text-text-dim">{t('To‘lov yo‘q')}</p>
                  : <>
                    {d.tolovlar.map((x) => (
                      <div key={x.id} className="flex flex-wrap justify-between gap-2 border-t border-border py-1 first:border-t-0">
                        <span>{x.sana ?? '—'} · {t('Shartnoma')} #{x.shartnoma_id ?? '—'}</span><span><Pul v={x.summa} /></span>
                        <Manba m={x.manba} />
                      </div>
                    ))}
                    <p className="mt-1 text-[11px] text-text-dim">{t('Jami (shartnoma bo‘yicha, faqat shu qator uchun emas)')}: <Pul v={tj} /></p>
                  </>}
              </Qadam>
            </ol>
            <button type="button" className="fz-btn" onClick={() => qaytaYukla()} disabled={band}>{t('Yangilash')}</button>
          </div></NarxKorinadi.Provider>
        );
      }}
    </XatoYoki>
  );
}

function NavbatBolim({ nav, band, raqamYoz }: { nav: Yuk<Navbat> | null; band: boolean; raqamYoz: (id: number, r: string) => void }) {
  return (
    <XatoYoki y={nav}>
      {(n) => (
        <NarxKorinadi.Provider value={n.narxKorinadi}><div className="space-y-3 text-[12px]">
          <section className="rounded-lg border border-warn/60 p-3" data-testid="zanjir-navbat-jami">
            <h3 className="text-[13px] font-semibold">{t('Faktura raqamisiz kirimlar: {n} ta', { n: n.jami.soni })}</h3>
            <p>{t('Summa (QQS siz)')}: <b><Pul xarid v={n.jami.summa} /></b>{n.narxKorinadi && n.jami.narxsiz_soni > 0 && <> · {t('{n} tasida narx yo‘q (summaga kirmagan)', { n: n.jami.narxsiz_soni })}</>}</p>
            {n.manbalar.length > 1 && <ul className="mt-1">{n.manbalar.map((m) => <li key={m.manba}>{m.manba}: {m.soni} · <Pul xarid v={m.summa} /></li>)}</ul>}
          </section>
          {n.qatorlar.map((q) => (
            <div key={q.kirim_id} className="border-t border-border py-2">
              <div>#{q.kirim_id} · {q.sana ?? '—'} · {q.nomi} · <Hajm v={q.obyomi} b={q.birligi} /> · <Pul xarid v={q.summa} /></div>
              <small className="text-text-mute">{t('Kimdan')}: {q.postavshik ?? t('noma’lum')} · {t('Manba')}: {q.manba ?? '—'}</small>
              <RaqamKirit kirimId={q.kirim_id} band={band} saqla={raqamYoz} />
            </div>
          ))}
          {n.qatorlar.length < n.jami.soni && <p className="text-text-dim">{t('Birinchi {a} tasi ko‘rsatildi ({b} dan)', { a: n.qatorlar.length, b: n.jami.soni })}</p>}
        </div></NarxKorinadi.Provider>
      )}
    </XatoYoki>
  );
}

function FakturaQator({ f, band, teg }: { f: FakturaYozuv; band: boolean; teg: (kalit: string, tegishli: boolean) => void }) {
  const belgisiz = f.obyekt_manba === 'belgisiz' || f.obyekt_manba === 'aralash';
  return (
    <div className="border-t border-border py-2" data-testid="zanjir-faktura">
      <div className="flex flex-wrap justify-between gap-2">
        <span><b>№ {f.raqam ?? '—'}</b> · {f.kontragent ?? '—'} · {f.sana ?? '—'}</span>
        <span><Pul xarid v={f.kirim_summa} /></span>
      </div>
      <small className="block text-text-mute">
        {t('{n} ta kirim qatori', { n: f.kirim_soni })} · {t('Obyekt')}: {manbaMatni(f.obyekt_manba)}
        {f.variantlar.length > 1 && <> · {t('raqam variantlari')}: {f.variantlar.join(', ')}</>}
      </small>
      {f.yozuv_soni > 1 && <small className="block text-warn">{t('Shu faktura {n} marta yozilgan — bitta deb hisoblandi', { n: f.yozuv_soni })}</small>}
      {f.takror_qator > 0 && <small className="block text-warn">{t('{n} ta kirim qatori ikki marta kiritilgan bo‘lishi mumkin', { n: f.takror_qator })}</small>}
      {belgisiz && (
        <div className="mt-1 flex flex-wrap gap-1">
          <button type="button" className="fz-btn" disabled={band} onClick={() => teg(f.kalit, true)}>{t('Shu obyektga belgilash')}</button>
          <button type="button" className="fz-btn" disabled={band} onClick={() => teg(f.kalit, false)}>{t('Tegishli emas')}</button>
        </div>
      )}
    </div>
  );
}

function FakturaBolim({ fak, band, teg, obyektNom }: { fak: Yuk<Fakturalar> | null; band: boolean; teg: (kalit: string, tegishli: boolean) => void; obyektNom: string }) {
  return (
    <XatoYoki y={fak}>
      {(f) => {
        const belgisiz = f.fakturalar.filter((x) => x.obyekt_manba === 'belgisiz' || x.obyekt_manba === 'aralash');
        const belgili = f.fakturalar.filter((x) => x.obyekt_id != null);
        return (
          <NarxKorinadi.Provider value={f.narxKorinadi}><div className="space-y-3 text-[12px]">
            <section className="rounded-lg border border-border p-3" data-testid="zanjir-faktura-jami">
              <p>{t('{o}: {n} ta faktura, summa (QQS siz)', { o: obyektNom, n: f.jami.soni })}: <b><Pul xarid v={f.jami.summa} /></b></p>
              <p className={f.jami.belgisiz_soni ? 'text-warn' : 'text-text-dim'}>{t('Obyekti belgilanmagan: {n} ta', { n: f.jami.belgisiz_soni })} · <Pul xarid v={f.jami.belgisiz_summa} /> — {t('jamiga kirmaydi')}</p>
              {f.jami.takror_yozuv_soni > 0 && <p className="text-warn">{t('Ortiqcha faktura yozuvlari: {n} ta (bitta faktura bitta deb hisoblandi)', { n: f.jami.takror_yozuv_soni })}</p>}
            </section>
            {belgisiz.length > 0 && <section aria-label={t('Belgilanmagan fakturalar')}><h3 className="text-[13px] font-semibold">{t('Belgilanmagan fakturalar')}</h3>{belgisiz.map((x) => <FakturaQator key={x.kalit} f={x} band={band} teg={teg} />)}</section>}
            {belgili.length > 0 && <section aria-label={t('Shu obyekt fakturalari')}><h3 className="text-[13px] font-semibold">{t('Shu obyekt fakturalari')}</h3>{belgili.map((x) => <FakturaQator key={x.kalit} f={x} band={band} teg={teg} />)}</section>}
          </div></NarxKorinadi.Provider>
        );
      }}
    </XatoYoki>
  );
}
