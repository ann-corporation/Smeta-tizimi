/**
 * MeyorChiqim — bajarilgan faktga smeta normasi bo'yicha material vs skladdan berilgani; perasxod ajratiladi, izoh maydoni va tushuntirish xati.
 * Sabablar telefonda qoralama, «Sabablarni saqlash» — serverda (obyekt bo'yicha). Rasmiy M-29 (tasdiqlangan F-2 asosida) — /admin/m29.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t, raqamFormatla } from '../../i18n/til';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { m29HajmKirishOl, m29KirishOl } from '../../lib/oylik-hujjat/m29';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { sbOqi, yangiOperationId } from '../../api/supabase';
import { omborQaydOxirgi, omborQaydYoz } from '../../api/t2-ombor';
import { omborXatoMatni } from './ombor-xato';
import { bugunToshkent } from '../../lib/aosr-sana';
import { meyorChiqim, meyorHajmdan, type IshQoldiq, type MeyorQator } from '../../lib/maydon-bugun/model';
import { tushuntirishVaragi } from '../../lib/maydon-bugun/hujjatlar';
import { ObyektTanlov, useObyektTanlov } from './ObyektTanlov';

const n = (x: number | null) => (x == null ? '—' : raqamFormatla(x, { maximumFractionDigits: 3 }));

/* Fakti bor HAMMA ishlar (tugaganlari ham). */
async function faktliIshlar(obyektId: number): Promise<IshQoldiq[]> {
  const r = await sbOqi<IshQoldiq>({ jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&tur=eq.bl&fakt_hajm=gt.0`, ustunlar: 'qator_id,kod,nom,birlik,smeta_hajm,fakt_hajm,qoldiq_hajm', tartib: 'qator_id.asc', limit: 20000 });
  if (!r.ok || !Array.isArray(r.qatorlar)) throw new Error(t('Fakt hajmlari o‘qilmadi.'));
  return r.qatorlar.map((x) => ({ ...x, qator_id: Number(x.qator_id), fakt_hajm: x.fakt_hajm == null ? null : Number(x.fakt_hajm) }));
}

export function MeyorChiqim({ kompaniyaId, skladId }: { kompaniyaId: number; skladId: number }) {
  const smetaKor = useRuxsat('smeta.read');
  const smetaOqiydi = useRuxsat('f2.read') && smetaKor;
  const [holat, setHolat] = useState<{ tur: 'ok' | 'xato'; matn: string } | null>(null);
  const [band, setBand] = useState(false);
  const [obyektId, setObyektId] = useState<number | null>(null);
  const tanla = useCallback((id: number) => setObyektId(id), []);
  const ob = useObyektTanlov(kompaniyaId, obyektId, tanla);
  const [qatorlar, setQatorlar] = useState<MeyorQator[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [ogoh, setOgoh] = useState('');
  const kalit = `qurai:perasxod:${kompaniyaId}:${obyektId}`;
  const [izoh, setIzoh] = useState<Record<string, string>>({});
  const [korish, setKorish] = useState<Uint8Array | null>(null);
  const [ochilgan, setOchilgan] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let faol = true; setQatorlar(null); setXato(null); setHolat(null);
    if (obyektId == null) return;
    void Promise.resolve().then(() => omborQaydOxirgi(kompaniyaId, skladId, 'perasxod', obyektId)).then((r) => {
      const s = r?.ok ? r.qayd?.malumot?.izoh : null;
      if (faol && s && typeof s === 'object') setIzoh((x) => ({ ...(s as Record<string, string>), ...x }));
    }, () => undefined);
    try { setIzoh(JSON.parse(localStorage.getItem(kalit) ?? '{}') as Record<string, string>); } catch { setIzoh({}); }
    const davr = bugunToshkent().slice(0, 7);
    /* Omborchiga smeta va F-2 ochiq emas: me'yor hajm ko'rinishidan (pulsiz) olinadi. */
    const oqish = smetaOqiydi
      ? Promise.all([m29KirishOl(obyektId, { yengil: true }), faktliIshlar(obyektId)]).then(([r, ishlar]) => ({ ogoh: r.ogoh, q: meyorChiqim({ smeta: r.kirish.smeta, sklad: r.kirish.sklad, ishlar, davr }) }))
      : m29HajmKirishOl(obyektId, davr).then((r) => ({ ogoh: r.ogoh, q: meyorHajmdan(r.kirish, davr) }));
    oqish.then((r) => { if (faol) { setOgoh(r.ogoh); setQatorlar(r.q); } }, (e: unknown) => { if (faol) setXato(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); });
    return () => { faol = false; };
  }, [obyektId, kalit, kompaniyaId, skladId, smetaOqiydi]);

  const saqla = async () => {
    setBand(true); setHolat(null);
    try {
      const r = await omborQaydYoz(kompaniyaId, skladId, { tur: 'perasxod', obyekt_id: obyektId, sana: bugunToshkent(), operation_id: yangiOperationId(),
        malumot: { izoh, qatorlar: izohli.map((q) => ({ nom: q.nom, birlik: q.birlik, norma: q.norma, chiqim: q.chiqim, farq: q.farq, izoh: izoh[q.kalit] ?? '' })) } });
      if (r.ok && Number(r.id) > 0) { setHolat({ tur: 'ok', matn: t('Sabablar serverda saqlandi.') }); return; }
      const kod = r.ok ? undefined : r.code;
      setHolat({ tur: 'xato', matn: kod === 'MIGRATSIYA_YOQ' ? t('Server hali yangilanmagan — sabablar faqat shu telefonda saqlanmoqda.') : omborXatoMatni(kod) });
    } finally { setBand(false); }
  };
  const yoz = (k: string, v: string) => setIzoh((x) => { const y = { ...x, [k]: v }; try { localStorage.setItem(kalit, JSON.stringify(y)); } catch { /* xotirada */ } return y; });
  const ortiqcha = useMemo(() => (qatorlar ?? []).filter((q) => q.ortiqcha), [qatorlar]);
  /* Saqlanadigan va xatga kiradigan qatorlar: perasxodlar + sabab yozilgan boshqa qatorlar. */
  const izohli = useMemo(() => (qatorlar ?? []).filter((q) => q.ortiqcha || (izoh[q.kalit] ?? '').trim()), [qatorlar, izoh]);

  return (
    <section className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Me’yor va chiqim')}>
      <ObyektTanlov obyektlar={ob.obyektlar} yuklanmoqda={ob.yuklanmoqda} qiymat={obyektId} tanla={tanla} />
      <p className="m-0 text-[12px] text-text-mute">{t('Asos: bajarilgan fakt × smeta normasi; berilgani — obyekt skladidan chiqim.')} <Link className="underline" to="/admin/m29">{t('Rasmiy M-29')}</Link></p>
      {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
      {ogoh && <p className="m-0 text-[12px] text-warn">{ogoh}</p>}
      {obyektId != null && !qatorlar && !xato && <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>}
      {qatorlar && !qatorlar.length && <p className="m-0 text-[13px] text-text-mute">{t('Bajarilgan ish yoki material yozuvi yo‘q.')}</p>}
      {qatorlar && qatorlar.length > 0 && <p className="m-0 text-[14px]" role="status">{t('Perasxod: {n} ta material', { n: ortiqcha.length })}</p>}
      <ul className="flex flex-col gap-1">
        {qatorlar?.map((q) => (
          <li key={q.kalit} className={`rounded-md border p-2 text-[13px] ${q.ortiqcha ? 'border-danger' : 'border-border'}`} data-testid="meyor-qator">
            <div className="font-medium">{q.nom}</div>
            <div className="text-text-mute">{t('norma')}: {n(q.norma)} · {t('berilgan')}: {n(q.chiqim)} {q.birlik ?? ''}</div>
            {q.ortiqcha && <div className="text-danger">{t('ortiqcha')}: +{n(q.farq)} {q.birlik ?? ''}</div>}
            {q.ortiqcha || ochilgan.has(q.kalit) || izoh[q.kalit]
              ? <input className="mt-1 h-12 w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[16px]" value={izoh[q.kalit] ?? ''} aria-label={t('{nom}: perasxod sababi', { nom: q.nom })} placeholder={t('Sababi (masalan: chiqindi, qayta ishlash)')} onChange={(e) => yoz(q.kalit, e.target.value)} />
              : <button type="button" className="fz-btn mt-1 min-h-[44px]" onClick={() => setOchilgan((x) => new Set(x).add(q.kalit))}>{t('Farq sababini yozish')}</button>}
            {q.chiqim == null && <div className="text-warn">{t('Skladdan chiqim yozilmagan — noma’lum.')}</div>}
          </li>
        ))}
      </ul>
      {holat && <p role={holat.tur === 'ok' ? 'status' : 'alert'} className={`m-0 text-[13px] ${holat.tur === 'ok' ? 'text-ok' : 'text-danger'}`}>{holat.matn}</p>}
      {izohli.length > 0 && <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center" disabled={band || !izohli.some((q) => (izoh[q.kalit] ?? '').trim())} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Sabablarni saqlash')}</button>}
      {izohli.length > 0 && <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => setKorish(tushuntirishVaragi({ obyekt: ob.nom ?? '', sana: bugunToshkent(), qatorlar: izohli.map((q) => ({ ...q, izoh: izoh[q.kalit] ?? '' })) }))}>{t('Tushuntirish xatini ko‘rish')}</button>}
      {korish && <BepulKorish bytes={korish} sarlavha={t('Perasxod tushuntirishi')} onClose={() => setKorish(null)} />}
    </section>
  );
}
