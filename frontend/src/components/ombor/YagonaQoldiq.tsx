/**
 * YAGONA «QOLDIQ» — omborchi va prorab bitta jadvalni ko'radi: material, joy (markaziy ombor / obyekt), qoldiq va harakat izi
 * (kirim → obyektga berildi → ishga sarflandi). Faqat KO'RSATISH: markaziy qoldiq — ombor shlyuzidan (serverda hisoblangan),
 * obyekt qoldig'i — M-29 o'qiydigan o'sha yozuvlardan mavjud `skladQoldiqlari` bilan. Ikkisi qo'shilmaydi; o'qilmagan — noma'lum (0 emas).
 */
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { omborEksport, omborKontekst, omborQoldiq, omborQoldiqSana, omborRoyxat, omborTarix, type OmborFiltr, type OmborGuruh, type OmborQoldiq } from '../../api/t2-ombor';
import { toast } from '../../umumiy/ui/Toast';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { omborXatoMatni } from './ombor-xato';
import { MaterialKartasi } from './MaterialKartasi';
import { sbOqi } from '../../api/supabase';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { skladQoldiqlari } from '../../lib/maydon-bugun/model';
import { matKalit, type M29SkladQator } from '../../lib/m29';
import { t, raqamFormatla } from '../../i18n/til';

type ObyektYozuv = M29SkladQator & { id: number; manba: string | null };
type Qator = { kalit: string; nom: string; birlik: string; joy: string; qoldiq: number } & ({ skladId: number; guruh: OmborGuruh } | { skladId: null; obyektKalit: string });
type Iz = { kalit: string; sana: string; matn: string; miqdor: number | null; birlik: string };
type Holat = { kalit: string; qatorlar: Qator[]; yozuvlar: ObyektYozuv[]; markazXato: boolean; obyektXato: boolean; qisman: boolean };

const n = (v: number | null) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 4 }));
const OBYEKT_LIMIT = 100000;
const MARKAZ_LIMIT = 500;
const SAHIFA = 50;
const bugun = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/** Ombor ish joyidagi tanlangan ombor: server qidiruvi/sahifalash, o'tgan sana, filtrlar, Excel, material kartasi (tarix, tuzatish, storno). */
export type YagonaSklad = { id: number; nom: string; yozishMumkin: boolean; yangilash: number; onOzgardi: () => void };

function IzRoyxati({ iz, xato }: { iz: Iz[] | null; xato: boolean }) {
  if (xato) return <span role="alert" className="text-danger">{t('Harakat izi o‘qilmadi.')}</span>;
  if (!iz) return <span>{t('Yuklanmoqda…')}</span>;
  if (!iz.length) return <span>{t('Harakat yo‘q.')}</span>;
  return <ol className="m-0 list-none p-0">{iz.map((h) => <li key={h.kalit} className="py-0.5">{h.sana.slice(0, 10)} · {h.matn} · {n(h.miqdor)} {h.birlik}</li>)}</ol>;
}

export function YagonaQoldiq({ kompaniyaId, obyektlar, obyektId: boshObyekt, sklad }: {
  kompaniyaId: number; obyektlar: readonly { id: number; nom: string }[]; obyektId?: number | null; sklad?: YagonaSklad;
}) {
  const [obyektId, setObyektId] = useState<number | null>(boshObyekt ?? null);
  useEffect(() => { setObyektId(boshObyekt ?? null); }, [boshObyekt]);
  const [holat, setHolat] = useState<Holat | null>(null);
  const [qidir, setQidir] = useState('');
  const [ochiq, setOchiq] = useState<{ q: Qator; iz: Iz[] | null; xato: boolean } | null>(null);
  const skladId = sklad?.id ?? null;
  const yangilash = sklad?.yangilash ?? 0;
  const kalit = `${kompaniyaId}:${obyektId}:${skladId}`;
  const [tur, setTur] = useState(''); const [musbat, setMusbat] = useState<'1' | '0'>('1'); const [sana, setSana] = useState('');
  const [offset, setOffset] = useState(0); const [sahifa, setSahifa] = useState<OmborQoldiq | null>(null); const [sahifaXato, setSahifaXato] = useState<string | null>(null);
  const [karta, setKarta] = useState<OmborGuruh | null>(null); const [eks, setEks] = useState(false); const avlod = useRef(0);
  const otgan = !!sana && sana < bugun();
  const { bog, menyu } = useKontekstMenyu();
  const sahifaYukla = useCallback(async () => {
    if (skladId == null) return;
    const g = ++avlod.current; setSahifaXato(null);
    const f: OmborFiltr = { qidir: qidir.trim() || undefined, tur: tur || undefined, musbat, tartib: 'nom' };
    const r = otgan ? await omborQoldiqSana(kompaniyaId, skladId, sana, f, SAHIFA, offset) : await omborQoldiq(kompaniyaId, skladId, f, SAHIFA, offset);
    if (g !== avlod.current) return;
    if (r.ok && Array.isArray(r.qatorlar)) setSahifa(r); else { setSahifa(null); setSahifaXato(omborXatoMatni(r.ok ? undefined : r.code)); }
  }, [kompaniyaId, skladId, sana, otgan, qidir, tur, musbat, offset]);
  useEffect(() => { const id = setTimeout(() => void sahifaYukla(), qidir ? 250 : 0); return () => clearTimeout(id); }, [sahifaYukla, yangilash, qidir]);
  useEffect(() => { setOffset(0); }, [qidir, tur, musbat, sana, kompaniyaId, skladId]);
  const eksport = async () => {
    if (skladId == null) return;
    setEks(true); const r = await omborEksport(kompaniyaId, skladId, { qidir: qidir.trim() || undefined, tur: tur || undefined, musbat } as Record<string, string>, 'qoldiq', otgan ? sana : undefined); setEks(false);
    if (!r.ok) { toast(omborXatoMatni(r.code, r.xabar), 'danger'); return; }
    // Yagona yuklab berish yo'li: tizim imzosi + manba QR (token serverda yechilgan).
    downloadBlob(new Uint8Array(await r.blob.arrayBuffer()), r.faylNomi);
  };
  /* Ro'yxat har renderda yangi massiv bo'lishi mumkin — faqat mazmuni o'zgarganda qayta o'qiladi. */
  const nomKaliti = obyektlar.map((o) => `${o.id}:${o.nom}`).join('|');
  const obyektNomi = (id: number) => obyektlar.find((o) => o.id === id)?.nom ?? `#${id}`;

  useEffect(() => {
    let faol = true;
    setOchiq(null);
    void (async () => {
      const qatorlar: Qator[] = [];
      let yozuvlar: ObyektYozuv[] = [];
      let markazXato = false, obyektXato = false, qisman = false;
      try {
        const k = await omborKontekst();
        const omborlar = k.ok && Array.isArray(k.omborlar) ? k.omborlar.filter((o) => o.kompaniya_id === kompaniyaId) : [];
        if (!omborlar.length && skladId == null) markazXato = true;
        for (const o of omborlar.filter((x) => x.id !== skladId)) {
          const r = await omborQoldiq(kompaniyaId, o.id, {}, MARKAZ_LIMIT, 0);
          if (!r.ok || !Array.isArray(r.qatorlar)) { markazXato = true; continue; }
          if (r.jami > r.qatorlar.length) qisman = true;
          for (const g of r.qatorlar) qatorlar.push({ kalit: matKalit(g.nomi, g.birligi), nom: g.nomi, birlik: g.birligi, joy: `${t('Markaziy ombor')}: ${o.nomi}`, qoldiq: g.qoldiq, skladId: o.id, guruh: g });
        }
      } catch { if (skladId == null) markazXato = true; }
      if (obyektId != null) {
        try {
          const s = await sbOqi<ObyektYozuv>({ jadval: 't2_sklad_harakat', filtr: `obyekt_id=eq.${obyektId}&holat=eq.faol`, ustunlar: 'id,operatsiya,sana,nomi,birligi,obyomi,manba', limit: OBYEKT_LIMIT });
          if (!s.ok || !Array.isArray(s.qatorlar)) obyektXato = true;
          else {
            yozuvlar = s.qatorlar;
            const nomlar = new Map(yozuvlar.map((y) => [matKalit(y.nomi, y.birligi), y]));
            const joy = `${t('Obyekt')}: ${obyektNomi(obyektId)}`;
            for (const [key, v] of skladQoldiqlari(yozuvlar)) {
              const y = nomlar.get(key);
              qatorlar.push({ kalit: key, nom: y?.nomi ?? key, birlik: y?.birligi ?? '', joy, qoldiq: v, skladId: null, obyektKalit: key });
            }
          }
        } catch { obyektXato = true; }
      }
      qatorlar.sort((a, b) => a.nom.localeCompare(b.nom) || a.joy.localeCompare(b.joy));
      if (faol) setHolat({ kalit, qatorlar, yozuvlar, markazXato, obyektXato, qisman });
    })();
    return () => { faol = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId, obyektId, kalit, nomKaliti, yangilash]);

  const joriy = holat?.kalit === kalit ? holat : null;

  const izOch = async (q: Qator) => {
    setOchiq({ q, iz: null, xato: false });
    let iz: Iz[] | null = null;
    try {
      if (q.skladId == null) {
        iz = (joriy?.yozuvlar ?? []).filter((y) => matKalit(y.nomi, y.birligi) === q.obyektKalit).map((y) => ({
          kalit: `o${y.id}`, sana: y.sana, miqdor: y.obyomi == null ? null : Number(y.obyomi), birlik: y.birligi ?? '',
          matn: y.operatsiya === 'rasxod' ? t('Ishga sarflandi') : y.manba === 'c11_berdim_obyekt_v1' ? t('Markaziy ombordan keldi') : t('Obyektga keldi'),
        }));
      } else {
        /* Tarix — aynan shu material guruhi; ro'yxat — har chiqim qaysi obyektga berilgani. */
        const [tarix, royxat] = await Promise.all([
          omborTarix(kompaniyaId, q.skladId, q.guruh.kalit, q.guruh.birligi, 100),
          omborRoyxat(kompaniyaId, q.skladId, { qidir: q.nom }, 500, 0),
        ]);
        if (tarix.ok && Array.isArray(tarix.qatorlar)) {
          const obyekt = new Map<number, number | null>(royxat.ok && Array.isArray(royxat.qatorlar) ? royxat.qatorlar.map((h) => [h.id, (h as { obyekt_id?: number | null }).obyekt_id ?? null] as const) : []);
          iz = tarix.qatorlar.filter((h) => !h.teskari).map((h) => {
            const ob = obyekt.get(h.id);
            return {
              kalit: `m${h.id}`, sana: h.sana, miqdor: h.obyomi, birlik: h.birligi,
              matn: h.operatsiya === 'prixod' ? t('Omborga keldi') : ob != null ? `${t('Obyektga berildi')}: ${obyektNomi(ob)}` : t('Ombordan chiqim'),
            };
          });
        }
      }
    } catch { iz = null; }
    iz?.sort((a, b) => a.sana.localeCompare(b.sana));
    setOchiq((x) => (x?.q === q ? { q, iz, xato: iz == null } : x));
  };

  const qidiruv = qidir.trim().toLowerCase();
  /* O'tgan sana faqat tanlangan ombor uchun hisoblanadi — boshqa joylarning bugungi qoldig'i aralashtirilmaydi. */
  const korinadi = otgan ? [] : (joriy?.qatorlar ?? []).filter((q) => !qidiruv || q.nom.toLowerCase().includes(qidiruv));
  const ustun = sklad ? 5 : 3;
  const sahifaQatorlari = sahifa?.qatorlar ?? [];
  const jami = sahifa?.jami ?? 0;
  const inp = 'mt-1 block min-h-[44px] w-full rounded border border-border bg-transparent px-2 text-[14px]';

  return (
    <div className="flex flex-col gap-2" data-testid="yagona-qoldiq">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[12px] text-text-dim">{t('Obyekt')}
          <select aria-label={t('Obyekt')} className={inp} value={obyektId ?? ''} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('Faqat markaziy ombor')}</option>
            {obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
          </select>
        </label>
        <label className="text-[12px] text-text-dim">{t('Material qidirish')}
          <input aria-label={t('Material qidirish')} className={inp} value={qidir} onChange={(e) => setQidir(e.target.value)} />
        </label>
      </div>
      {sklad && <>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-[12px] text-text-dim">{t('Sana')}
            <input type="date" aria-label={t('Ostatka sanasi')} value={sana} max={bugun()} onChange={(e) => setSana(e.target.value)} className={inp} /></label>
          <button type="button" className="fz-btn min-h-[44px] justify-center self-end" onClick={() => void eksport()} disabled={eks}>
            {eks ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}{t('Excel')}</button>
        </div>
        <details className="text-[13px]"><summary className="min-h-[40px] cursor-pointer py-2 text-text-dim">{t('Ko‘proq')}</summary>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {!otgan && <select aria-label={t('Material turi')} value={tur} onChange={(e) => setTur(e.target.value)} className={`${inp} sm:w-56`}>
              <option value="">{t('Hamma turlar')}</option>{(sahifa?.turlar ?? []).map((x) => <option key={x} value={x}>{x}</option>)}</select>}
            <label className="flex min-h-[40px] items-center gap-2"><input type="checkbox" checked={musbat === '1'} onChange={(e) => setMusbat(e.target.checked ? '1' : '0')} />{t('Faqat ostatkasi bor')}</label>
          </div></details>
        {otgan && <p className="m-0 text-[12px] text-text-dim">{t('Ostatka')}: {sana}</p>}
        {sahifaXato && <p role="alert" className="m-0 text-[13px] text-danger">{sahifaXato}</p>}
      </>}
      <p className="m-0 text-[12px] text-text-dim">{t('Har joy alohida hisoblanadi, qo‘shilmaydi. Ombordan «Obyektga berish» bilan berilgan mol obyekt qoldig‘iga ham qo‘shiladi; avval yozilgan oddiy chiqimlar o‘zgartirilmagan.')}</p>
      {!joriy && <div className="skel h-24 rounded-xl" aria-label={t('Yuklanmoqda…')} />}
      {joriy?.markazXato && <p role="status" className="m-0 text-[13px] text-warn">{t('Markaziy ombor qoldig‘i o‘qilmadi yoki sizga ko‘rinmaydi.')}</p>}
      {joriy?.obyektXato && <p role="alert" className="m-0 text-[13px] text-danger">{t('Obyekt qoldig‘i o‘qilmadi.')}</p>}
      {joriy?.qisman && <p className="m-0 text-[12px] text-warn">{t('Markaziy omborda material ko‘p: ro‘yxat to‘liq emas, qidirish uchun «Qoldiq» jadvalidan foydalaning.')}</p>}
      {joriy && (
        <div className="overflow-x-auto"><table className="w-full border-collapse text-[13px]">
          <thead><tr className="text-left text-text-mute"><th className="p-2">{t('Material')}</th><th className="p-2">{t('Joy')}</th>{sklad && <><th className="p-2 text-right">{t('Kirim')}</th><th className="p-2 text-right">{t('Chiqim')}</th></>}<th className="p-2 text-right">{t('Qoldiq')}</th></tr></thead>
          <tbody>
            {sklad && sahifaQatorlari.map((g) => (
              <tr key={`s:${g.kalit}:${g.birligi}`} className="border-t border-border" {...bog(() => [{ nom: t('Harakatlar tarixi va tuzatish'), bos: () => setKarta(g) }, nusxaBandi(t('Nomni nusxalash'), g.nomi)], { nom: g.nomi })}>
                <td className="break-words p-2"><button type="button" className="min-h-[40px] text-left underline" onClick={() => setKarta(g)}>{g.nomi}</button>{g.variantlar_soni > 1 && <span className="ml-1 text-[11px] text-text-mute">({g.variantlar_soni} {t('yozuv')})</span>}</td>
                <td className="break-words p-2">{`${t('Markaziy ombor')}: ${sklad.nom}`}</td>
                <td className="p-2 text-right">{n(g.kirim)}</td><td className="p-2 text-right">{n(g.chiqim)}</td>
                <td className={`whitespace-nowrap p-2 text-right font-semibold ${g.qoldiq < 0 ? 'text-danger' : ''}`}>{n(g.qoldiq)} {g.birligi}</td>
              </tr>
            ))}
            {korinadi.map((q) => {
              const kk = `${q.skladId ?? 'o'}:${q.kalit}`;
              const tanlangan = ochiq?.q === q;
              return (
                <Fragment key={kk}>
                  <tr className="border-t border-border">
                    <td className="break-words p-2"><button type="button" className="min-h-[40px] text-left underline" aria-expanded={tanlangan} onClick={() => (tanlangan ? setOchiq(null) : void izOch(q))}>{q.nom}</button></td>
                    <td className="break-words p-2">{q.joy}</td>
                    {sklad && <><td className="p-2 text-right">{q.skladId == null ? '—' : n(q.guruh.kirim)}</td><td className="p-2 text-right">{q.skladId == null ? '—' : n(q.guruh.chiqim)}</td></>}
                    <td className={`whitespace-nowrap p-2 text-right font-semibold ${q.qoldiq < 0 ? 'text-danger' : ''}`}>{n(q.qoldiq)} {q.birlik}</td>
                  </tr>
                  {tanlangan && <tr><td colSpan={ustun} className="bg-bg-alt p-2" data-testid="qoldiq-iz"><IzRoyxati iz={ochiq.iz} xato={ochiq.xato} /></td></tr>}
                </Fragment>
              );
            })}
            {!korinadi.length && !sahifaQatorlari.length && (!sklad || sahifa) && <tr><td colSpan={ustun} className="p-4 text-center text-text-mute">{t('Hech narsa topilmadi.')}</td></tr>}
          </tbody>
        </table></div>
      )}
      {sklad && jami > SAHIFA && <div className="flex items-center justify-between text-[13px]">
        <span>{offset + 1}-{Math.min(offset + SAHIFA, jami)} / {jami}</span>
        <span className="flex gap-2"><button type="button" className="fz-btn min-h-[44px]" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - SAHIFA))}>{t('Oldingi')}</button>
          <button type="button" className="fz-btn min-h-[44px]" disabled={offset + SAHIFA >= jami} onClick={() => setOffset(offset + SAHIFA)}>{t('Keyingi')}</button></span></div>}
      {sklad && menyu}
      {sklad && karta && <MaterialKartasi kompaniyaId={kompaniyaId} skladId={sklad.id} guruh={karta} yozishMumkin={sklad.yozishMumkin} obyektNomi={obyektNomi} onYop={() => setKarta(null)} onO_zgardi={() => { sklad.onOzgardi(); void sahifaYukla(); }} />}
    </div>
  );
}

function ObyektlarBilan({ kompaniyaId, sklad }: { kompaniyaId: number; sklad?: YagonaSklad }) {
  const { obyektlar } = useT2ObyektlarRoyxati(kompaniyaId);
  return <YagonaQoldiq kompaniyaId={kompaniyaId} obyektlar={obyektlar} sklad={sklad} />;
}

/** Bo'lim yopiq turganda hech narsa o'qilmaydi; `boshOchiq` — ombor «Qoldiq» tabining asosiy ko'rinishi. */
export function YagonaQoldiqBolimi({ kompaniyaId, obyektlar, obyektId, boshOchiq = false, sklad }: { kompaniyaId: number; obyektlar?: readonly { id: number; nom: string }[]; obyektId?: number | null; boshOchiq?: boolean; sklad?: YagonaSklad }) {
  const [ochildi, setOchildi] = useState(boshOchiq);
  return (
    <details open={ochildi} className="rounded-md border border-border p-2" onToggle={(e) => setOchildi((e.target as HTMLDetailsElement).open)}>
      <summary className="min-h-[40px] cursor-pointer py-2 text-[14px] font-medium">{t('Qoldiq: ombor va obyekt, harakat izi')}</summary>
      {ochildi && (obyektlar
        ? <YagonaQoldiq kompaniyaId={kompaniyaId} obyektlar={obyektlar} obyektId={obyektId} sklad={sklad} />
        : <ObyektlarBilan kompaniyaId={kompaniyaId} sklad={sklad} />)}
    </details>
  );
}
