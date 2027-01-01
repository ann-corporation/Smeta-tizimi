/**
 * Pretenziya dalillari: mavjud yozuvlarga havola (to'xtalish, tasdiqlangan akt, remark, foto, shartnoma hujjati) — nusxa emas.
 * Akt to'lovi — mavjud to'lov zanjiridan, faqat o'qish va faqat moliya huquqi bilan. Aktga bog'lanmagan to'lov bor bo'lsa «to'lanmagan» deyilmaydi.
 */
import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { pulMatni } from '../../lib/format-yagona';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { shartnomaFaylYukla } from '../../api/t2-shartnoma-hujjat';
import { aktTolovlariOl, pretenziyaManbaOl, type DalilKalit, type DalilOzgarish, type PretenziyaNatija, type Saqlagich } from '../../api/t2-pretenziya';
import { DALIL_NOMI, DALIL_TURLARI, type AktTolov, type AktTolovlar, type Dalil, type PretenziyaManba, type PretenziyaTafsil } from '../../lib/pretenziya/model';
import { dalilMatni, kirish, tugma, xatoMatni } from './umumiy';

function TolovBelgi({ x, bogsiz }: { x: AktTolov | undefined; bogsiz: number }) {
  if (!x) return null;
  const pul = (v: number | null) => (v == null ? t('noma‘lum') : pulMatni(v));
  return (
    <span className="block text-[11.5px] text-text-mute" data-testid="akt-tolov" data-holat={x.holat}>
      {x.holat === 'tolov_yoq' ? t('Aktga bog‘langan to‘lov yozilmagan') : x.holat === 'toliq' ? t('To‘langan: {s} (QQS bilan)', { s: pul(x.tolangan) })
        : t('To‘langan {a}, sotuv summasi {b} (QQS bilan)', { a: pul(x.tolangan), b: pul(x.f3) })}
      {x.holat === 'tolov_yoq' && bogsiz > 0 && <> · {t('shartnomada aktga bog‘lanmagan {n} ta to‘lov bor, akt to‘langan bo‘lishi mumkin', { n: bogsiz })}</>}
    </span>
  );
}

export function PretenziyaDalillar({ kompaniyaId, tafsil, ochiqTahrir, band, onOzgar }: {
  kompaniyaId: number; tafsil: PretenziyaTafsil; ochiqTahrir: boolean; band: boolean;
  onOzgar: Saqlagich<DalilOzgarish>;
}) {
  const { p, dalillar } = tafsil;
  const [tanlash, setTanlash] = useState(false);
  const [manba, setManba] = useState<PretenziyaNatija<PretenziyaManba> | null>(null);
  const [tolov, setTolov] = useState<AktTolovlar | null>(null);
  const [belgi, setBelgi] = useState<ReadonlySet<string>>(new Set());
  const [olish, setOlish] = useState<Dalil | null>(null);
  const [sabab, setSabab] = useState('');
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const aktBor = dalillar.some((d) => d.tur === 'akt' || d.tur === 'sub_akt');

  useEffect(() => {
    if (!tanlash) return undefined;
    let tirik = true; setManba(null); setBelgi(new Set());
    void pretenziyaManbaOl(kompaniyaId, { shartnomaId: p.shartnomaId, obyektId: p.obyektId }).then((r) => { if (tirik) setManba(r); });
    return () => { tirik = false; };
  }, [tanlash, kompaniyaId, p.shartnomaId, p.obyektId]);
  useEffect(() => {
    if (!tafsil.summaKorinadi || !(aktBor || tanlash)) return undefined;
    let tirik = true;
    void aktTolovlariOl(kompaniyaId, p.shartnomaId).then((r) => { if (tirik) setTolov(r.ok ? r.data : null); });
    return () => { tirik = false; };
  }, [tafsil.summaKorinadi, aktBor, tanlash, kompaniyaId, p.shartnomaId]);

  const bor = useMemo(() => new Set(dalillar.map((d) => `${d.tur}|${d.manbaId}`)), [dalillar]);
  const tolovi = (tur: string, id: number) => (tur === 'akt' ? tolov?.akt.get(id) : tur === 'sub_akt' ? tolov?.subAkt.get(id) : undefined);
  const biriktir = async () => {
    const qosh = [...belgi].map((k) => { const [tur, id] = k.split('|'); return { tur: tur as DalilKalit['tur'], id: Number(id) }; });
    if (await onOzgar({ qosh })) setTanlash(false);
  };
  const olib = async () => {
    if (!olish) return;
    if (p.holat !== 'qoralama' && sabab.trim().length < 3) { toast(xatoMatni({ code: 'SABAB_KERAK' }), 'danger'); return; }
    if (await onOzgar({ olish: [olish.id], sabab: sabab.trim() || null })) { setOlish(null); setSabab(''); }
  };
  const faylYukla = async (file: File | undefined) => {
    if (!file || yuklanmoqda) return;
    setYuklanmoqda(true);
    let r: Awaited<ReturnType<typeof shartnomaFaylYukla>>;
    try { r = await shartnomaFaylYukla({ file, kompaniyaId, shartnomaId: p.shartnomaId, tur: 'ilova', hujjatTuri: 'pretenziya' }); }
    catch (e) { r = { ok: false, xato: e instanceof Error ? e.message : 'Saqlab bo‘lmadi.' }; }
    finally { setYuklanmoqda(false); }
    if (!r.ok) { toast(`${file.name}: ${t(r.xato)}`, 'danger'); return; }
    if (!await onOzgar({ qosh: [{ tur: 'hujjat', id: r.documentId }] })) toast(t('Fayl shartnoma hujjatlariga saqlandi, lekin dalilga biriktirilmadi: «Dalil qo‘shish» orqali tanlang, qayta yuklamang.'), 'warn');
  };

  return (
    <section aria-label={t('Dalillar')} data-testid="pretenziya-dalillar">
      <h5 className="m-0 mb-1 text-[12.5px] font-semibold">{t('Dalillar')} ({dalillar.length})</h5>
      {dalillar.length === 0 && <p className="m-0 text-text-mute">{t('Dalil biriktirilmagan.')}</p>}
      {DALIL_TURLARI.filter((k) => dalillar.some((d) => d.tur === k)).map((k) => (
        <div key={k} className="mt-1"><span className="text-[11.5px] text-text-mute">{t(DALIL_NOMI[k])}</span>
          <ul className="m-0 list-none p-0">{dalillar.filter((d) => d.tur === k).map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 border-t border-border/40 py-1" data-testid="dalil">
              <span className="min-w-0 break-words">{d.malumot?.documentId != null ? <a className="text-accent hover:underline" href={hujjatYuklabOlishUrl(d.malumot.documentId)} download>{dalilMatni(d.tur, d.malumot)}</a> : dalilMatni(d.tur, d.malumot)}
                {d.malumot && !d.malumot.amalda && <b className="ml-1 text-warn">{t('yozuv keyin bekor qilingan')}</b>}
                {!d.malumot?.yopiq && <TolovBelgi x={tolovi(d.tur, d.manbaId)} bogsiz={tolov?.bogsiz ?? 0} />}</span>
              {ochiqTahrir && !d.malumot?.yopiq && <button type="button" className={`${tugma} fz-btn--ghost shrink-0`} disabled={band} onClick={() => { setOlish(d); setSabab(''); }}>{t('Olish')}</button>}
            </li>))}</ul></div>))}
      {ochiqTahrir && olish && (
        <div className="mt-2 rounded-md border border-border p-2">
          <p className="m-0">{t('Dalil pretenziyadan olinadi, yozuvning o‘zi o‘chmaydi')}: {dalilMatni(olish.tur, olish.malumot)}</p>
          {p.holat !== 'qoralama' && <input className={`${kirish} mt-1`} aria-label={t('Olish sababi')} placeholder={t('Olish sababi')} maxLength={500} value={sabab} onChange={(e) => setSabab(e.target.value)} />}
          <div className="mt-2 flex gap-2"><button type="button" className={`${tugma} fz-btn--primary`} disabled={band} onClick={() => void olib()}>{t('Dalilni olish')}</button><button type="button" className={tugma} onClick={() => setOlish(null)}>{t('Yopish')}</button></div>
        </div>)}
      {ochiqTahrir && !tanlash && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={tugma} onClick={() => setTanlash(true)}>{t('Dalil qo‘shish')}</button>
          <label className={`${tugma} inline-flex cursor-pointer items-center`}>{yuklanmoqda ? t('Yuklanmoqda…') : t('Fayl yuklash')}<input type="file" className="sr-only" disabled={yuklanmoqda || band} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; void faylYukla(x); }} /></label>
        </div>)}
      {ochiqTahrir && tanlash && (
        <div className="mt-2 rounded-md border border-border p-2" data-testid="dalil-tanlash">
          {!manba && <div className="skel h-16 rounded-md" aria-busy="true" />}
          {manba && !manba.ok && <p role="alert" className="m-0 text-danger">{xatoMatni(manba)}</p>}
          {manba?.ok && DALIL_TURLARI.map((k) => {
            const q = manba.data.dalillar[k]?.filter((x) => !bor.has(`${k}|${x.id}`)) ?? null;
            return (
              <details key={k} className="border-b border-border/40" data-testid={`nomzod-${k}`}>
                <summary className="min-h-[44px] cursor-pointer py-3">{t(DALIL_NOMI[k])} · {q ? q.length : t('ko‘rishga ruxsat yo‘q')}</summary>
                {q?.length === 0 && <p className="m-0 pb-2 text-text-mute">{t('Biriktiriladigan yozuv yo‘q.')}</p>}
                <ul className="m-0 max-h-72 list-none overflow-auto p-0">{q?.map((x) => { const kalit = `${k}|${x.id}`; return (
                  <li key={x.id}><label className="flex min-h-[44px] cursor-pointer items-center gap-2 py-1">
                    <input type="checkbox" checked={belgi.has(kalit)} onChange={(e) => setBelgi((b) => { const y = new Set(b); if (e.target.checked) y.add(kalit); else y.delete(kalit); return y; })} />
                    <span className="min-w-0 break-words">{dalilMatni(k, x.malumot)}<TolovBelgi x={tolovi(k, x.id)} bogsiz={tolov?.bogsiz ?? 0} /></span></label></li>); })}</ul>
              </details>);
          })}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={`${tugma} fz-btn--primary`} disabled={band || belgi.size === 0} onClick={() => void biriktir()}>{t('Biriktirish')} ({belgi.size})</button>
            <button type="button" className={tugma} onClick={() => setTanlash(false)}>{t('Yopish')}</button>
          </div>
        </div>)}
    </section>
  );
}
