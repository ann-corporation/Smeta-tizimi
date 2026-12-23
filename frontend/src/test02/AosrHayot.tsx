/**
 * AOSR akt hayoti (20270214021000): avtomatik qoralamalarni tasdiqlash, obyektlar svodi, boshqa obyektga o'tkazish,
 * namunadan nusxa va akt tarixi. Hech narsa o'chirilmaydi; server yangilanmagan bo'lsa amal sababi bilan yopiq.
 */
import { Fragment, useEffect, useState } from 'react';
import { daraxtQur } from '../lib/obyekt-ierarxiya';
import { ObyektOptionlari } from '../umumiy/ui/ObyektOptionlari';
import { useJadvalGuruhlari } from '../umumiy/ui/iyerarxiya-holat';
import { GuruhQatori } from '../umumiy/ui/IyerarxiyaRoyxat';
import { useIyerarxiya } from '../umumiy/ui/useIyerarxiya';
import { sbAosrV2Ol, type AosrV2 } from '../api/t2-ijro';
import { aosrHodisalar, aosrKochir, aosrNusxa, aosrTasdiqla, type AktHodisa, type Nusxa } from '../api/t2-aosr-hayot';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import { keyingiAosrRaqam } from '../lib/aosr-zanjir';
import { IMZO_HOLAT_NOM, QORALAMA_SABAB_NOM, aktSvodi, aktZanjiri, imzoHolati, qoralamaSababi } from '../lib/aosr-hayot';

type Obyekt = { id: number; nom: string };
const xatoMatn = (e: unknown) => (e instanceof Error ? t(e.message) : t('Xato'));
const nom = (a: Pick<AosrV2, 'raqam' | 'ish_nomi'>) => `№ ${a.raqam || '—'} · ${a.ish_nomi || '—'}`;
/** Server yangi ustunlarni bermasa (eski ko'rinish) — yozuv amallari yopiq. */
const serverTayyor = (aktlar: readonly AosrV2[]) => aktlar.every((a) => a.skan_bor !== undefined);
const YANGILANMAGAN = () => <p className="text-[11.5px] text-warn" data-testid="aosr-hayot-yoq">{t('Bu amal server yangilangach ishlaydi.')}</p>;

export function ImzoChip({ akt }: { akt: Pick<AosrV2, 'holat' | 'skan_bor'> }) {
  const i = imzoHolati(akt);
  if (i === 'belgisiz') return null;
  return <span className={`fz-chip ${i === 'imzolangan' ? 'fz-chip--accent' : 'fz-chip--warn'}`} data-testid="aosr-imzo-holat">{t(IMZO_HOLAT_NOM[i])}</span>;
}

/** Avtomatik qoralamalar: och → hammasini belgila → tasdiqla. */
export function AosrQoralamaPanel({ kompaniyaId, aktlar, onOch, onYangila }: { kompaniyaId: number; aktlar: AosrV2[]; onOch: (a: AosrV2) => void; onYangila: () => void }) {
  const [ochiq, setOchiq] = useState(false);
  const [tanlov, setTanlov] = useState<Set<number>>(new Set());
  const [band, setBand] = useState(false);
  const q = aktlar.filter((a) => a.holat !== 'bekor' && qoralamaSababi(a));
  const tayyor = serverTayyor(aktlar);
  const tanlangan = q.filter((a) => tanlov.has(a.id)).map((a) => a.id);
  if (!q.length) return null;

  const tasdiqla = async () => {
    if (band || !tanlangan.length) return;
    setBand(true);
    try {
      const r = await aosrTasdiqla(kompaniyaId, tanlangan.slice(0, 500));
      toast(t('Tasdiqlandi: {n} ta akt', { n: r.soni }), r.soni ? 'ok' : 'warn');
      if (r.otkazildi.length) toast(t('{n} tasi o‘tkazib yuborildi', { n: r.otkazildi.length }), 'warn');
      setTanlov(new Set()); onYangila();
    } catch (e) { toast(xatoMatn(e), 'danger'); }
    setBand(false);
  };

  return (
    <section className="fz-card p-3 text-[13px]" aria-label={t('Avtomatik qoralamalar')} data-testid="aosr-qoralama">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="fz-card__title">{t('Avtomatik qoralamalar')}</h2>
        <span className="fz-chip fz-chip--warn" data-testid="aosr-qoralama-soni">{q.length}</span>
        <span className="text-[11.5px] text-text-mute">{t('Haqiqiy akt soniga kirmaydi')}</span>
        <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)} data-testid="aosr-qoralama-och">{ochiq ? t('Yopish') : t('Ko‘rib tasdiqlash')}</button>
      </div>
      {ochiq && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-8 items-center gap-1.5"><input type="checkbox" className="h-4 w-4" data-testid="aosr-qoralama-hammasi" checked={tanlangan.length === q.length}
              onChange={(e) => setTanlov(e.target.checked ? new Set(q.map((a) => a.id)) : new Set())} />{t('Hammasini belgilash ({n})', { n: q.length })}</label>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || !tayyor || !tanlangan.length} onClick={() => void tasdiqla()} data-testid="aosr-qoralama-tasdiqla">
              {t('Haqiqiy akt deb tasdiqlash ({n})', { n: tanlangan.length })}</button>
          </div>
          {!tayyor && <YANGILANMAGAN />}
          <ul className="max-h-[50vh] divide-y divide-border overflow-y-auto">
            {q.map((a) => (
              <li key={a.id} className="flex items-start gap-2 py-2">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" aria-label={nom(a)} checked={tanlov.has(a.id)}
                  onChange={() => setTanlov((s) => { const n = new Set(s); if (n.has(a.id)) n.delete(a.id); else n.add(a.id); return n; })} />
                <div className="min-w-0">
                  <button type="button" className="break-words text-left font-medium underline-offset-2 hover:underline" onClick={() => onOch(a)}>{nom(a)}</button>
                  <div><span className="fz-chip">{t(QORALAMA_SABAB_NOM[qoralamaSababi(a)!])}</span></div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Kompaniya bo'yicha svod: haqiqiy aktlar va qoralamalar alohida; faqat ochilganda o'qiladi. */
export function AosrSvodPanel({ kompaniyaId }: { kompaniyaId: number }) {
  const [ochiq, setOchiq] = useState(false);
  const [holat, setHolat] = useState<{ aktlar?: AosrV2[]; xato?: string }>({});
  useEffect(() => { setHolat({}); setOchiq(false); }, [kompaniyaId]);
  const och = () => {
    setOchiq(!ochiq);
    if (ochiq || holat.aktlar) return;
    void sbAosrV2Ol(kompaniyaId).then((r) => setHolat(r.ok && Array.isArray(r.qatorlar) ? { aktlar: r.qatorlar } : { xato: r.error || t('Aktlar o‘qilmadi') }));
  };
  const s = holat.aktlar ? aktSvodi(holat.aktlar) : null;
  const iyerarxiya = useIyerarxiya(ochiq ? kompaniyaId : null);
  const guruhlar = useJadvalGuruhlari(daraxtQur((s?.obyektlar ?? []).map((o) => ({ id: o.obyektId, nom: o.obyekt })), iyerarxiya), s?.obyektlar ?? [], (o) => o.obyektId, `aosr-svod:${kompaniyaId}`);
  const USTUN = [t('Haqiqiy akt'), t('Imzolangan (skan bor)'), t('Belgi bor, skan yo‘q'), t('Sanasiz'), t('Matnsiz'), t('Avto qoralama')];
  const sonlar = (o: NonNullable<typeof s>['jami']) => [o.haqiqiy, o.imzolangan, o.skanYoq, o.sanasiz, o.matnsiz, o.qoralama];
  return (
    <section className="fz-card p-3 text-[13px]" aria-label={t('Barcha obyektlar bo‘yicha aktlar')} data-testid="aosr-svod">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="fz-card__title">{t('Barcha obyektlar bo‘yicha aktlar')}</h2>
        <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-expanded={ochiq} onClick={och} data-testid="aosr-svod-och">{ochiq ? t('Yopish') : t('Ko‘rsatish')}</button>
      </div>
      {ochiq && !s && <p className="mt-2 text-text-mute">{holat.xato ?? t('O‘qilmoqda…')}</p>}
      {ochiq && s && (
        <div className="mt-2 overflow-x-auto">
          {holat.aktlar!.length >= 2000 && <p className="mb-1 text-[11.5px] text-warn">{t('Faqat oxirgi 2000 ta akt hisobga olindi.')}</p>}
          {!serverTayyor(holat.aktlar!) && <p className="mb-1 text-[11.5px] text-warn">{t('Skan holati server yangilangach hisoblanadi.')}</p>}
          <table className="w-full text-[12px]" data-testid="aosr-svod-jadval">
            <thead><tr><th className="py-1 pr-2 text-left">{t('Obyekt')}</th>{USTUN.map((u) => <th key={u} className="px-2 py-1 text-right">{u}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">
              {guruhlar.map((g) => <Fragment key={g.kalit}><GuruhQatori guruh={g} ustun={USTUN.length + 1} />{g.ochiq && g.qatorlar.map((o) => <tr key={o.obyektId}><td className="min-w-[8rem] py-1 pr-2">{o.obyekt}</td>{sonlar(o).map((n, i) => <td key={i} className="px-2 py-1 text-right tabular-nums">{n}</td>)}</tr>)}</Fragment>)}
              <tr className="font-semibold"><td className="py-1 pr-2">{t('Jami')}</td>{sonlar(s.jami).map((n, i) => <td key={i} className="px-2 py-1 text-right tabular-nums">{n}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const HODISA_NOM: Record<AktHodisa['tur'], string> = { tasdiq: 'Haqiqiy akt deb tasdiqlandi', qoralama: 'Qoralama deb belgilandi', kochirish: 'Boshqa obyektga o‘tkazildi', nusxa: 'Namunadan yaratildi' };

/** Yozuv amali (tugma bosilganda). */
type Ish = { (): Promise<void> };
type NusxaForma = { raqam: string; tavsif: string; soni: string[] };

type Props = {
  kompaniyaId: number; akt: AosrV2; obyektlar: Obyekt[];
  /** Akt ro'yxatdan ketdi yoki o'zgardi — ro'yxatni qayta o'qish va formani yopish. */
  onTayyor: () => void;
};

/** Ochilgan akt ostidagi blok: holat zanjiri, manba, o'tkazish, nusxa, tarix. */
export function AosrHayotBlok({ kompaniyaId, akt, obyektlar, onTayyor }: Props) {
  const [rejim, setRejim] = useState<'kochir' | 'nusxa' | 'tarix' | null>(null);
  const [band, setBand] = useState(false);
  const [maqsad, setMaqsad] = useState('');
  const [sabab, setSabab] = useState('');
  const [yangiRaqam, setYangiRaqam] = useState('');
  const [nusxalar, setNusxalar] = useState<Map<number, NusxaForma>>(new Map());
  const [hammasi, setHammasi] = useState<AosrV2[] | null>(null);
  const [tarix, setTarix] = useState<{ q?: AktHodisa[]; xato?: string }>({});
  const tayyor = akt.skan_bor !== undefined;
  const boshqa = obyektlar.filter((o) => o.id !== akt.obyekt_id);
  const z = aktZanjiri(akt);
  const obNom = (id: number) => obyektlar.find((o) => o.id === id)?.nom ?? String(id);

  const bajar = async (fn: Ish) => {
    if (band) return;
    setBand(true);
    try { await fn(); } catch (e) { toast(xatoMatn(e), 'danger'); }
    setBand(false);
  };
  const kochir = (obyektId: number, s: string, raqam?: string) => bajar(async () => {
    const r = await aosrKochir({ kompaniyaId, aosrId: akt.id, obyektId, sabab: s, versiya: akt.versiya, yangiRaqam: raqam });
    toast(t('Akt «{o}» obyektiga o‘tkazildi', { o: obNom(obyektId) }), 'ok');
    if (r.uzildiIsh) toast(t('{n} ta smeta bog‘lanishi uzildi — tarixda saqlandi', { n: r.uzildiIsh }), 'warn');
    if (r.tiklandiIsh) toast(t('{n} ta smeta bog‘lanishi tiklandi', { n: r.tiklandiIsh }), 'ok');
    if (r.tiklanmadiIsh) toast(t('{n} ta bog‘lanish tiklanmadi — qo‘lda bog‘lang', { n: r.tiklanmadiIsh }), 'warn');
    onTayyor();
  });
  const belgila = () => bajar(async () => {
    const r = await aosrTasdiqla(kompaniyaId, [akt.id], true);
    if (!r.soni) throw new Error('Belgilab bo‘lmadi: skan bor yoki akt yuborilgan');
    onTayyor();
  });
  const tarixOch = () => {
    setRejim(rejim === 'tarix' ? null : 'tarix'); setTarix({});
    void aosrHodisalar(kompaniyaId, akt.id).then((q) => setTarix({ q })).catch((e) => setTarix({ xato: xatoMatn(e) }));
  };
  const nusxaOch = () => {
    setRejim(rejim === 'nusxa' ? null : 'nusxa'); setNusxalar(new Map());
    void sbAosrV2Ol(kompaniyaId).then((r) => setHammasi(r.ok && Array.isArray(r.qatorlar) ? r.qatorlar : []));
  };
  const materiallar = akt.materiallar_json ?? [];
  const obyektTanla = (id: number, ha: boolean) => setNusxalar((m) => {
    const n = new Map(m);
    if (!ha) n.delete(id);
    else n.set(id, { raqam: String(keyingiAosrRaqam((hammasi ?? []).filter((a) => a.obyekt_id === id))), tavsif: akt.ish_tavsifi ?? '', soni: materiallar.map((x) => (x.soni == null ? '' : String(x.soni))) });
    return n;
  });
  const nusxaOzgar = (id: number, p: Partial<NusxaForma>) => setNusxalar((m) => new Map(m).set(id, { ...m.get(id)!, ...p }));
  const sonOl = (s: string) => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) && n >= 0 ? n : undefined; };
  const nusxaSaqla = () => bajar(async () => {
    const yuk: Nusxa[] = [...nusxalar.entries()].map(([obyekt_id, f]) => ({
      obyekt_id, raqam: f.raqam.trim() || undefined, ish_tavsifi: f.tavsif,
      ...(materiallar.length ? { materiallar: materiallar.map((x, i) => ({ ...x, soni: sonOl(f.soni[i] ?? '') })) } : {}),
    }));
    const r = await aosrNusxa(kompaniyaId, akt.id, yuk);
    toast(t('{n} ta akt yaratildi (qoralama)', { n: r.yaratildi.length }), r.yaratildi.length ? 'ok' : 'warn');
    for (const x of r.otkazildi) toast(`${obNom(x.obyekt_id)}: ${x.sabab === 'RAQAM_BAND' ? t('raqam band') : x.sabab}`, 'warn');
    setRejim(null); onTayyor();
  });

  const oxirgiKochirish = tarix.q?.find((h) => h.tur === 'kochirish');
  const zanjir: [string, boolean | null][] = [[t('Matn'), z.matn], [t('Sana'), z.sana], [t('Imzo belgisi'), z.belgi], [t('Skan'), z.skan]];

  return (
    <div className="fz-panel" data-testid="aosr-hayot">
      <div className="fz-panel__h"><span>{t('Akt holati va tarixi')}</span></div>
      <div className="flex flex-col gap-2 p-2 text-[12.5px]">
        <ol className="flex flex-wrap items-center gap-1" data-testid="aosr-zanjir-holat">
          {zanjir.map(([n, ha], i) => <li key={n} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden className="text-text-mute">→</span>}
            <span className={`fz-chip ${ha ? 'fz-chip--accent' : ''}`}>{n}: {ha === null ? t('noma’lum') : ha ? t('bor') : t('yo‘q')}</span></li>)}
          <li><ImzoChip akt={akt} /></li>
          {qoralamaSababi(akt) && <li><span className="fz-chip fz-chip--warn">{t('Avtomatik qoralama')}: {t(QORALAMA_SABAB_NOM[qoralamaSababi(akt)!])}</span></li>}
        </ol>
        {akt.manba_aosr_id ? <p className="text-text-dim" data-testid="aosr-manba">{t('Namuna akt: № {r} ({o})', { r: akt.manba_raqam ?? '—', o: akt.manba_obyekt ?? '—' })}</p> : null}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="fz-btn fz-btn--sm" disabled={!tayyor || !boshqa.length} aria-expanded={rejim === 'kochir'} onClick={() => setRejim(rejim === 'kochir' ? null : 'kochir')} data-testid="aosr-kochir-och">{t('Boshqa obyektga o‘tkazish')}</button>
          <button type="button" className="fz-btn fz-btn--sm" disabled={!tayyor || !boshqa.length || akt.tur === 'sinov'} aria-expanded={rejim === 'nusxa'} onClick={nusxaOch} data-testid="aosr-nusxa-och">{t('Boshqa obyektlarga nusxa')}</button>
          {akt.holat === 'yangi' && !qoralamaSababi(akt) && <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" disabled={!tayyor || band} onClick={() => void belgila()} data-testid="aosr-qoralama-belgila">{t('Qoralama deb belgilash')}</button>}
          <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" disabled={!tayyor} aria-expanded={rejim === 'tarix'} onClick={tarixOch} data-testid="aosr-tarix-och">{t('Tarix')}</button>
        </div>
        {!tayyor && <YANGILANMAGAN />}

        {rejim === 'kochir' && (
          <div className="flex flex-col gap-1.5" data-testid="aosr-kochir">
            <select aria-label={t('Qaysi obyektga')} className="h-8 w-full px-2" value={maqsad} onChange={(e) => setMaqsad(e.target.value)} data-testid="aosr-kochir-obyekt">
              <option value="">{t('Qaysi obyektga')}</option><ObyektOptionlari yordamchi obyektlar={boshqa} kompaniyaId={kompaniyaId} />
            </select>
            <input aria-label={t('Sabab')} className="h-8 w-full px-2" placeholder={t('Sabab (majburiy)')} value={sabab} onChange={(e) => setSabab(e.target.value)} data-testid="aosr-kochir-sabab" />
            <input aria-label={t('Yangi raqam')} className="h-8 w-full px-2" placeholder={t('Yangi raqam (bo‘sh — {r} saqlanadi)', { r: akt.raqam ?? '—' })} value={yangiRaqam} onChange={(e) => setYangiRaqam(e.target.value)} />
            <span className="text-[11px] text-text-mute">{t('Raqam va tarix saqlanadi. Smeta bog‘lanishlari uziladi; orqaga qaytarilsa tiklanadi.')}</span>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary self-start" disabled={band || !maqsad || !sabab.trim()} onClick={() => void kochir(Number(maqsad), sabab.trim(), yangiRaqam.trim())} data-testid="aosr-kochir-saqla">{t('O‘tkazish')}</button>
          </div>
        )}

        {rejim === 'nusxa' && (
          <div className="flex flex-col gap-2" data-testid="aosr-nusxa">
            <span className="text-[11px] text-text-mute">{t('Sana, imzochilar va skan nusxalanmaydi. Yangi aktlar qoralama bo‘lib yaratiladi.')}</span>
            {!hammasi ? <p className="text-text-mute">{t('O‘qilmoqda…')}</p> : boshqa.map((o) => {
              const f = nusxalar.get(o.id);
              return (
                <div key={o.id} className="flex flex-col gap-1">
                  <label className="inline-flex min-h-8 items-center gap-1.5"><input type="checkbox" className="h-4 w-4" checked={!!f} onChange={(e) => obyektTanla(o.id, e.target.checked)} data-testid={'aosr-nusxa-obyekt-' + o.id} />{o.nom}</label>
                  {f && (
                    <div className="flex flex-col gap-1 pl-6">
                      <label className="flex items-center gap-1.5">{t('Raqam')}<input className="h-8 w-28 px-2" value={f.raqam} onChange={(e) => nusxaOzgar(o.id, { raqam: e.target.value })} /></label>
                      <textarea rows={2} aria-label={t('Ish tavsifi')} className="w-full px-2 py-1.5" value={f.tavsif} onChange={(e) => nusxaOzgar(o.id, { tavsif: e.target.value })} />
                      {materiallar.map((x, i) => (
                        <label key={i} className="flex items-center gap-1.5"><span className="min-w-0 flex-1 break-words">{x.nomi}</span>
                          <input inputMode="decimal" className="h-8 w-24 px-2 text-right" aria-label={t('{n}: miqdor', { n: x.nomi })} value={f.soni[i] ?? ''}
                            onChange={(e) => nusxaOzgar(o.id, { soni: f.soni.map((s, j) => (j === i ? e.target.value : s)) })} />
                          <span className="w-10 text-text-mute">{x.birlik ?? ''}</span></label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary self-start" disabled={band || !nusxalar.size} onClick={() => void nusxaSaqla()} data-testid="aosr-nusxa-saqla">{t('Yaratish ({n})', { n: nusxalar.size })}</button>
          </div>
        )}

        {rejim === 'tarix' && (
          <ul className="divide-y divide-border" data-testid="aosr-tarix">
            {!tarix.q && <li className="py-1 text-text-mute">{tarix.xato ?? t('O‘qilmoqda…')}</li>}
            {tarix.q?.length === 0 && <li className="py-1 text-text-mute">{t('Yozuv yo‘q')}</li>}
            {tarix.q?.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5">
                <span className="font-medium">{t(HODISA_NOM[h.tur])}</span>
                {h.tur === 'kochirish' && <span>{h.eski_obyekt ?? '—'} → {h.yangi_obyekt ?? '—'}</span>}
                {h.tur === 'kochirish' && h.tafsilot?.eski_raqam !== h.tafsilot?.yangi_raqam && <span>№ {h.tafsilot?.eski_raqam ?? '—'} → № {h.tafsilot?.yangi_raqam ?? '—'}</span>}
                <span className="text-text-mute">{h.kim ?? '—'} · {new Date(h.vaqt).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })}</span>
                {h.sabab && <span className="basis-full text-text-dim">{t('Sabab')}: {h.sabab}</span>}
                {h.id === oxirgiKochirish?.id && h.tafsilot?.eski_obyekt_id && h.tafsilot.eski_obyekt_id !== akt.obyekt_id
                  ? <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void kochir(h.tafsilot!.eski_obyekt_id!, t('Oldingi o‘tkazishni qaytarish'), h.tafsilot?.eski_raqam ?? undefined)} data-testid="aosr-qaytar">{t('Qaytarish')}</button> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
