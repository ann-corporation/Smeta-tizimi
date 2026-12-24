/**
 * Yetkazib beruvchi fakturalari: bitta savol — «Qaysi fakturaning tovari hali omborga kirmagan?» (docs/VIZUAL.md).
 * Kiritish: fayldan (AI o'qiydi, odam tekshiradi) yoki qo'lda. Omborga qabul: obyekt aniq tanlanadi, qayta bosish kirimni takrorlamaydi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, PackagePlus, Pencil } from 'lucide-react';
import { sbFakturalarOl, sbFakturaYoz, sbSkladgaYozish, sbT2ObyektlarOl, type T2Faktura, type T2Obyekt } from '../api/supabase';
import { useFakturaAiParse } from '../api/hooks';
import { aslFaylSaqla } from '../api/t2-asl-fayl';
import { arxivOperationId } from '../api/t2-hujjat-arxiv';
import { FakturaForma } from '../components/moliya/FakturaForma';
import { Izohlar, Ochilma, UlushTasma } from '../components/vizual/Chizma';
import { DiskdanTanlashTugma } from '../hujjat-maydoni/DiskdanTanlash';
import { bugunToshkent } from '../lib/aosr-sana';
import { FmtN } from '../lib/format';
import { aidanShakl, bosFaktura, fakturaKorinishi, fakturaSummasi, type FakturaShakl } from '../lib/moliya/faktura-korinish';
import { qisqa } from '../lib/vizual/matn';
import { ObyektOptionlari } from '../umumiy/ui/ObyektOptionlari';
import { Sahifa } from '../umumiy/ui/Sahifa';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';
import { useKompaniya } from './KompaniyaTanlov';

const kun = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : s || '—');
const miqdor = (x: { miqdori?: unknown; obyomi?: unknown }) => Number(x.miqdori || x.obyomi);
function oqi(f: File): Promise<string> {
  return new Promise((ok, rad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => rad(new Error(t('Faylni o‘qib bo‘lmadi'))); r.readAsDataURL(f); });
}

/** Omborga kirim. Har tovar kaliti faktura va qatordan hosil bo'ladi: yarmida uzilsa, qayta bosish faqat qolganini yozadi. */
export async function omborgaQabul(f: T2Faktura & { id: number }, obyektId: number, sana: string): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const [i, x] of (f.items ?? []).entries()) {
    const r = await sbSkladgaYozish(f.kompaniya_id, 'prixod', {
      obyekt_id: obyektId, operatsiya: 'prixod', turi: 'mat', sana, nomi: x.nomi, birligi: x.birligi, obyomi: miqdor(x),
      postavshik: f.kontragent || undefined, izoh: `Faktura № ${f.raqam}`, operation_id: await arxivOperationId(f.kompaniya_id, null, 'faktura-kirim', `${f.id}|${i}`),
    } as Parameters<typeof sbSkladgaYozish>[2]);
    if (!r.ok) return { ok: false, error: r.error || t('Omborga yozilmadi') };
  }
  const r = await sbFakturaYoz({ ...f, holat: 'tasdiqlangan', ...(f.versiya == null ? {} : { kutilgan_versiya: f.versiya }) } as T2Faktura);
  return r.ok ? { ok: true } : { ok: false, error: r.error || t('Faktura holati yangilanmadi') };
}

export default function TestFaktura() {
  const { joriy, superadmin } = useKompaniya();
  const kid = joriy?.id ?? 0;
  const bor = (p: string) => !!superadmin || !joriy?.permissions || joriy.permissions.includes(p);
  const yozadi = bor('financial.write');
  const omborga = yozadi && (bor('warehouse.write') || bor('document.write'));
  const [d, setD] = useState<{ kid: number; xs: T2Faktura[] } | null>(null);
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [xato, setXato] = useState<string | null>(null);
  const [forma, setForma] = useState<{ shakl: FakturaShakl; aidan: boolean } | null>(null);
  const [oqilmoqda, setOqilmoqda] = useState<string | null>(null);
  const [aiXato, setAiXato] = useState<string | null>(null);
  const [qidiruv, setQidiruv] = useState('');
  const fayl = useRef<HTMLInputElement>(null);
  const ai = useFakturaAiParse();

  const yukla = useCallback(async () => {
    if (!kid) return;
    const r = await sbFakturalarOl(kid);
    if (!r.ok || !Array.isArray(r.qatorlar)) { if (r.code !== 'ABORTED') setXato(r.error || t('Server javobi to‘liq emas.')); return; }
    setXato(null); setD({ kid, xs: r.qatorlar });
  }, [kid]);
  useEffect(() => {
    if (!kid) return;
    let faol = true;
    void yukla();
    void sbT2ObyektlarOl(kid).then((r) => { if (faol) setObyektlar(r.ok && Array.isArray(r.qatorlar) ? r.qatorlar : []); });
    return () => { faol = false; };
  }, [kid, yukla]);

  const m = d && d.kid === kid ? d.xs : null;
  const korinish = useMemo(() => (m ? fakturaKorinishi(m) : null), [m]);
  const q = qidiruv.trim().toLowerCase();
  const mos = (xs: T2Faktura[]) => (q ? xs.filter((f) => `${f.raqam} ${f.kontragent} ${f.inn}`.toLowerCase().includes(q)) : xs);

  const faylniOqi = async (files: FileList | File[] | null) => {
    const f = files?.[0];
    if (fayl.current) fayl.current.value = '';
    if (!f || !kid) return;
    setAiXato(null); setOqilmoqda(f.name);
    void aslFaylSaqla(f, { kompaniyaId: kid, turi: 'asl_boshqa' }).then((r) => { if (!r.ok) toast(t('Asl fayl saqlanmadi: uni o‘zingizda ham saqlang.'), 'warn'); });
    try {
      const r = await ai.mutateAsync({ base64: await oqi(f), mimeType: f.type || 'application/pdf', nomi: f.name });
      if (!r?.ok || !Array.isArray(r.items) || r.items.length === 0) { setAiXato(r?.xabar || t('Hujjatdan tovarlar topilmadi')); return; }
      setForma({ aidan: true, shakl: aidanShakl(r.items, r.supplier) });
    } catch (e) { setAiXato(e instanceof Error ? e.message : t('Hujjatni o‘qib bo‘lmadi')); } finally { setOqilmoqda(null); }
  };
  const qolda = () => { setAiXato(null); setForma({ aidan: false, shakl: bosFaktura(bugunToshkent()) }); };

  const qator = (f: T2Faktura) => <li key={f.id ?? `${f.inn}:${f.raqam}`}><Ochilma testId={`faktura-${f.id}`} bosh={<span className="flex items-start justify-between gap-3">
    <span className="min-w-0"><span className="block break-words text-[14px] font-medium">{f.kontragent || t('Yetkazib beruvchi yozilmagan')}</span><span className="block text-[12.5px] text-text-dim">№ {f.raqam} · {kun(f.sana)}</span></span>
    <b className="shrink-0 text-[14px] tabular-nums">{fakturaSummasi(f) == null ? t('noma’lum') : qisqa(fakturaSummasi(f))}</b></span>}>
    <p className="text-[13px] text-text-dim">{t('STIR')}: <span className="tabular-nums text-text">{f.inn || '—'}</span> · {t('Summa')}: <span className="tabular-nums text-text">{fakturaSummasi(f) == null ? t('noma’lum') : <FmtN val={fakturaSummasi(f)} />}</span></p>
    {f.items?.length ? <ul className="m-0 list-none divide-y divide-border p-0 text-[13px]">{f.items.map((x: { nomi?: string; birligi?: string; miqdori?: unknown; obyomi?: unknown }, i: number) => (
      <li key={i} className="flex justify-between gap-3 py-1.5"><span className="min-w-0 break-words">{x.nomi}</span><span className="shrink-0 tabular-nums">{miqdor(x) > 0 ? <FmtN val={miqdor(x)} /> : '—'} {x.birligi}</span></li>))}</ul>
      : <p className="text-[13px] text-text-mute">{t('Tovarlar ro‘yxati yozilmagan (xizmat fakturasi bo‘lsa, shunday qolaveradi).')}</p>}
    {f.holat === 'yangi' && f.id != null && !!f.items?.length && <Qabul f={f as T2Faktura & { id: number }} obyektlar={obyektlar} omborga={omborga} tayyor={() => void yukla()} />}
  </Ochilma></li>;
  const royxat = (nom: string, xs: T2Faktura[]) => xs.length > 0 && <section aria-label={nom} className="flex flex-col gap-2"><h2 className="text-[15px] font-semibold">{nom} <span className="font-normal text-text-mute">{xs.length}</span></h2><ul className="m-0 flex list-none flex-col gap-2 p-0">{xs.map(qator)}</ul></section>;

  return (
    <Sahifa sarlavha={t('Fakturalar')} amallar={yozadi ? <>
      <button type="button" className="fz-btn min-h-[44px]" onClick={qolda}><Pencil />{t('Qo‘lda kiritish')}</button>
      <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={oqilmoqda != null} onClick={() => fayl.current?.click()}><FileUp />{t('Fayldan o‘qish')}</button>
      <DiskdanTanlashTugma accept=".pdf,image/png,image/jpeg" disabled={oqilmoqda != null} onFayllar={(f) => void faylniOqi(f)} />
    </> : undefined}>
      <input type="file" accept=".pdf,image/png,image/jpeg" className="hidden" ref={fayl} aria-label={t('Faktura fayli')} onChange={(e) => void faylniOqi(e.target.files)} />
      <div className="flex flex-col gap-4">
        {xato && <div role="alert" className="fz-note fz-note--danger flex-wrap"><span>{t('Fakturalarni o‘qib bo‘lmadi')}: {xato}</span><button type="button" className="fz-btn" onClick={() => void yukla()}>{t('Qayta urinish')}</button></div>}
        {oqilmoqda && <p role="status" className="fz-note fz-note--info"><span>{t('AI o‘qimoqda: {nom}', { nom: oqilmoqda })}</span></p>}
        {aiXato && <div role="alert" className="fz-note fz-note--danger flex-wrap"><span>{t('AI bu hujjatni o‘qiy olmadi')}: {aiXato}</span><button type="button" className="fz-btn fz-btn--primary" onClick={qolda}>{t('Qo‘lda kiritish')}</button></div>}
        {!m && !xato && kid > 0 && <div className="skel h-32 rounded-lg" role="status" aria-label={t('Yuklanmoqda…')} />}

        {m && korinish && <section className="fz-panel" aria-label={korinish.rasm.nom}>
          <p className="text-[20px] font-semibold leading-snug" data-testid="faktura-xulosa">{korinish.bosh}</p>
          {m.length > 0 && <><UlushTasma m={korinish.rasm} /><Izohlar qismlar={korinish.rasm.qismlar} nomalumBor={korinish.rasm.nomalumBor} /></>}
          {m.length === 0 && <p className="text-[13px] text-text-dim">{t('PDF yoki rasmni yuklang: AI o‘qiydi, siz tekshirasiz. Fayl bo‘lmasa qo‘lda kiriting.')}</p>}
        </section>}
        {m && m.length > 5 && <input type="search" className="input h-11 w-full px-3 text-[14px] sm:w-80" value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Yetkazib beruvchi, raqam yoki STIR')} aria-label={t('Faktura qidirish')} />}
        {korinish && royxat(t('Omborga kirmagan'), mos(korinish.kutmoqda))}
        {korinish && royxat(t('Tovarlari yozilmagan'), mos(korinish.tovarsiz))}
        {korinish && royxat(t('Qabul qilingan'), mos(korinish.qabul))}
        {m && m.length > 0 && korinish && q && [korinish.kutmoqda, korinish.tovarsiz, korinish.qabul].every((xs) => mos(xs).length === 0) && <p className="text-[13px] text-text-dim">{t('Bunday faktura topilmadi.')}</p>}
      </div>
      {forma && m && <FakturaForma kompaniyaId={kid} boshlangich={forma.shakl} aidan={forma.aidan} mavjud={m} yop={() => setForma(null)} saqlandi={() => void yukla()} />}
    </Sahifa>
  );
}

/** Tovar qaysi obyektga kelgani so'raladi (birinchi obyekt o'zi tanlanib qolmaydi; obyekt bitta bo'lsa — o'sha). */
function Qabul({ f, obyektlar, omborga, tayyor }: { f: T2Faktura & { id: number }; obyektlar: T2Obyekt[]; omborga: boolean; tayyor: () => void }) {
  const [obyekt, setObyekt] = useState<number | null>(null);
  const [band, setBand] = useState(false);
  /* Kirim yarmida uzilgan bo'lsa obyekt almashmaydi: qolgan tovar ham o'sha obyektga yoziladi. */
  const [qulf, setQulf] = useState(false);
  const tanlangan = obyekt ?? (obyektlar.length === 1 ? obyektlar[0].id : null);
  const chala = (f.items ?? []).some((x: { miqdori?: unknown; obyomi?: unknown; birligi?: string }) => !(miqdor(x) > 0) || !x.birligi);
  if (!omborga) return <p className="text-[13px] text-text-dim">{t('Omborga qabulni omborchi yoki rahbar yozadi: sizda ombor huquqi yo‘q.')}</p>;
  if (chala) return <p className="text-[13px] text-text-dim">{t('Tovar nomi, birligi yoki miqdori yozilmagan: omborga qabul qilib bo‘lmaydi.')}</p>;
  const qabul = async () => {
    if (tanlangan == null || band) return;
    setBand(true);
    const r = await omborgaQabul(f, tanlangan, bugunToshkent());
    setBand(false); if (!r.ok) setQulf(true);
    toast(r.ok ? t('Omborga qabul qilindi') : `${r.error}. ${t('Qayta bossangiz, yozilganlari takrorlanmaydi.')}`, r.ok ? 'ok' : 'danger', undefined, r.ok ? undefined : 8000);
    if (r.ok) tayyor();
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 grow basis-full text-[12.5px] sm:basis-0 text-text-dim">{t('Tovar qaysi obyektga keldi?')}
        <select className="input mt-1 h-11 w-full px-2 text-[14px]" disabled={band || qulf} value={tanlangan ?? ''} onChange={(e) => setObyekt(e.target.value ? Number(e.target.value) : null)}><option value="">{t('— tanlang —')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select></label>
      <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={tanlangan == null || band} onClick={() => void qabul()}><PackagePlus />{band ? t('Yozilmoqda…') : t('Omborga qabul qilish')}</button>
    </div>
  );
}
