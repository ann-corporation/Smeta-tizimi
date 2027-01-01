/**
 * «Tasdiqlash kutilmoqda» — usta/brigadir telefondan kiritgan QORALAMA faktlar (prorab/PTO, fakt.write).
 * Tasdiq → mavjud fakt_yoz_v2 yo'li (obyekt+sana bo'yicha bitta hujjat); rad → sabab bilan qaytadi. Pul ko'rsatilmaydi.
 */
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { useCallback, useEffect, useState } from 'react';
import { sbOqi, yangiOperationId } from '../../api/supabase';
import { sbUstaQaror, sbUstaQoralamalarOl, ustaXatoMatni, type UstaQoralama } from '../../api/t2-usta';
import { hajmMatni } from '../../lib/usta/birlik';
import { naryadOl, naryadlarOl } from '../../api/t2-naryad';
import { kompaniyaAzolariOl } from '../../api/t2-men';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import type { NaryadQator, NaryadQisqa } from '../../lib/naryad';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { Link } from 'react-router-dom';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';

/** Tasdiqlanmagan qoralama shuncha kundan keyin ajratib ko'rsatiladi (muddat yo'q — faqat belgi; lead 2026-11-12). */
export const ESKIRGAN_KUN = 3;
export const qoralamaYoshi = (createdAt: string, hozir = Date.now()): number => { const t0 = Date.parse(createdAt); return Number.isFinite(t0) ? Math.floor((hozir - t0) / 86_400_000) : 0; };

export type UstaQatorNomi = { id: number; nom: string | null; birlik?: string | null };

export function UstaKutilmoqda({ kompaniyaId, obyektId, qatorlar, onTasdiqlandi, ochiq, onSoni }: {
  kompaniyaId: number; obyektId: number; qatorlar: readonly UstaQatorNomi[]; onTasdiqlandi?: () => void;
  /** Prorabning «Bugun»ida ro'yxat darhol ochiq; fakt jadvali ustida yopiq turadi. */
  ochiq?: boolean; onSoni?: (n: number) => void;
}) {
  const [royxat, setRoyxat] = useState<UstaQoralama[]>([]);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState(false);
  const [ismlar, setIsmlar] = useState<ReadonlyMap<number, string>>(new Map());
  /** Usta «Bajardim» deb yuborgan naryadlar — qabul MAVJUD naryad sahifasida (yangi qabul mantig'i yo'q). */
  const [naryadlar, setNaryadlar] = useState<NaryadQisqa[]>([]);
  const yukla = useCallback(async () => {
    const [r, nar] = await Promise.all([sbUstaQoralamalarOl(kompaniyaId, 'qoralama', obyektId), naryadlarOl(kompaniyaId, { obyektId, holat: 'bajarildi', limit: 20 }).catch(() => null)]);
    /* O'qilmadi - «yuborilgan hajm yo'q» EMAS: prorab buni bilishi kerak (avval jim yo'qolardi). */
    setXato(!r.ok || nar == null);
    if (r.ok) setRoyxat(r.qatorlar ?? []);
    if (nar) setNaryadlar(nar);
  }, [kompaniyaId, obyektId]);
  useEffect(() => { void yukla(); }, [yukla]);
  /** «Qabul» dan OLDIN hajm ko'rinsin: har naryadning bajarilgan ishlari (dastlabki 5 tasi). O'qilmasa — belgi qoladi, nol emas. */
  const [hajmlar, setHajmlar] = useState<ReadonlyMap<number, NaryadQator[] | null>>(new Map());
  useEffect(() => {
    if (!naryadlar.length) return;
    let faol = true;
    void Promise.all(naryadlar.slice(0, 5).map(async (n) => {
      try { return [n.id, (await naryadOl(kompaniyaId, n.id))?.qatorlar ?? null] as const; } catch { return [n.id, null] as const; }
    })).then((x) => { if (faol) setHajmlar(new Map(x)); });
    return () => { faol = false; };
  }, [naryadlar, kompaniyaId]);
  /** Kim yubordi: hajmni tekshirish uchun prorab ustani bilishi kerak. O'qilmasa ro'yxat ismsiz ko'rinadi. */
  const yozuvBor = royxat.length > 0;
  useEffect(() => {
    if (!yozuvBor) return;
    let faol = true;
    void kompaniyaAzolariOl(kompaniyaId).then((a) => { if (faol) setIsmlar(new Map(a.map((x) => [Number(x.foydalanuvchi_id), x.ism || x.login]))); }).catch(() => undefined);
    return () => { faol = false; };
  }, [yozuvBor, kompaniyaId]);

  /** Chaqiruvchi ro'yxatida yo'q ish (qoldig'i tugagan, boshqa sahifa) nomi serverdan olinadi: prorab nomsiz hajmni tasdiqlamasin. */
  const [topilgan, setTopilgan] = useState<readonly UstaQatorNomi[]>([]);
  const nomsiz = royxat.map((x) => x.qator_id).filter((id, i, a) => a.indexOf(id) === i && !qatorlar.some((q) => q.id === id)).sort((a, b) => a - b).slice(0, 100).join(',');
  useEffect(() => {
    if (!nomsiz) return;
    let faol = true;
    void sbOqi<{ qator_id: number; nom: string | null; birlik: string | null }>({ jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&qator_id=in.(${nomsiz})`, ustunlar: 'qator_id,nom,birlik', limit: 100 })
      .then((r) => { if (faol && r.ok) setTopilgan((r.qatorlar ?? []).map((x) => ({ id: Number(x.qator_id), nom: x.nom, birlik: x.birlik }))); }, () => undefined);
    return () => { faol = false; };
  }, [nomsiz, obyektId]);
  const jami = royxat.length + naryadlar.length;
  useEffect(() => { onSoni?.(jami); }, [jami, onSoni]);

  const qaror = async (idlar: number[], q: 'tasdiqlangan' | 'rad') => {
    if (!idlar.length || band) return;
    let sabab: string | null = null;
    if (q === 'rad') { sabab = await matnSora({ matn: 'Nima uchun rad etasiz? (yuborgan odam ko‘radi)', tasdiqMatni: 'Rad etish', xavfli: true, majburiy: true, minUzunlik: 3 }); if (sabab == null) return; }
    setBand(true);
    const r = await sbUstaQaror({ kompaniyaId, idlar, qaror: q, izoh: sabab, operationId: yangiOperationId() });
    setBand(false);
    if (!r.ok) { toast(t(ustaXatoMatni(r)), 'danger'); return; }
    toast(q === 'tasdiqlangan' ? t('Tasdiqlandi — faktga yozildi') : t('Rad etildi'), 'ok');
    setRoyxat((l) => l.filter((x) => !idlar.includes(x.id)));
    if (q === 'tasdiqlangan') onTasdiqlandi?.();
    void yukla();
  };

  const xatoQatori = xato && (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-border bg-warn-soft px-3 py-2 text-[13px] text-text">
      <span>{t('Ustalar yuborgan hajmlarni ochib bo‘lmadi. Kutayotgan ish bo‘lishi mumkin.')}</span>
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => void yukla()}>{t('Qayta urinish')}</button>
    </div>);
  if (!royxat.length && !naryadlar.length) return xatoQatori || null;
  const nom = (id: number) => qatorlar.find((x) => x.id === id) ?? topilgan.find((x) => x.id === id);
  return (
    <section className="fz-card flex flex-col px-3 py-1.5" aria-label={t('Tasdiqlash kutilmoqda')} data-testid="usta-tasdiq-kutilmoqda">
      {xatoQatori}
      {/* Yopiq turadi: ro'yxat fakt jadvalini ekrandan surib yubormasin. */}
      <details open={ochiq || undefined}>
      <summary className="cursor-pointer py-0.5 text-[13px] font-semibold text-warn">{t('Tasdiqlash kutilmoqda')} ({royxat.length + naryadlar.length})</summary>
      {royxat.length > 0 && <button type="button" disabled={band} onClick={() => void qaror(royxat.map((x) => x.id), 'tasdiqlangan')} className="fz-btn fz-btn--primary fz-btn--sm my-1">{t('Hammasini tasdiqlash')}</button>}
      <p className="m-0 mb-1 text-[12px] text-text-mute">{t('Usta, brigadir va geodezist yuborgan hajmlar. Tasdiqlagach faktga o‘tadi.')}</p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {naryadlar.map((n) => (
          <li key={`naryad-${n.id}`} data-testid="usta-naryad-kutilmoqda" className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-border bg-surface-2 px-2.5 py-1.5 text-[13px]">
            <span className="min-w-0 flex-1"><b className="text-text">{t('Naryad')} {n.raqam}</b><span className="ml-2 text-text-dim">{n.usta_nom} · {t('{n} ta ish bajarildi', { n: n.qator_soni })}</span>
              {hajmlar.get(n.id) === null && <span className="block text-warn">{t('Hajm o‘qilmadi — «Qabul» ichida tekshiring')}</span>}
              {hajmlar.get(n.id)?.slice(0, 3).map((h) => (
                <span key={h.id} className="block text-text-dim" data-testid="usta-naryad-hajm">{h.nom} — {h.bajarilgan_hajm == null ? t('hajm kiritilmagan') : hajmMatni(Number(h.bajarilgan_hajm), h.birlik)}</span>))}
              {(hajmlar.get(n.id)?.length ?? 0) > 3 && <span className="block text-text-mute">{t('yana {n} ta', { n: (hajmlar.get(n.id)?.length ?? 0) - 3 })}</span>}
            </span>
            <Link to={`/admin/naryad?id=${n.id}`} className="fz-btn fz-btn--primary fz-btn--sm">{t('Qabul')}</Link>
          </li>))}
        {royxat.map((x) => { const q = nom(x.qator_id); const yosh = qoralamaYoshi(x.created_at); const eski = yosh >= ESKIRGAN_KUN; return (
          <li key={x.id} data-eskirgan={eski ? 'ha' : undefined} className={`flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-[13px] ${eski ? 'border-warn bg-warn-soft' : 'border-border bg-surface-2'}`}>
            <span className="min-w-0 flex-1"><b className="text-text">{q?.nom || t('Ish nomi topilmadi')}</b>
              <span className="ml-2 text-text-dim">{hajmMatni(Number(x.hajm), q?.birlik)} · {x.sana}{ismlar.has(Number(x.yozgan_actor_id)) ? ` · ${ismlar.get(Number(x.yozgan_actor_id))}` : ''}</span>
              {eski && <span className="block font-semibold text-warn">{t('Eskirgan: {n} kundan beri kutmoqda', { n: yosh })}</span>}
              {x.izoh && <span className="block text-text-mute">{x.izoh}</span>}
              {x.foto_hujjat_id != null && <KorishHavola url={hujjatYuklabOlishUrl(x.foto_hujjat_id) + '&korish=1'} kalit={`doc:${x.foto_hujjat_id}`} target="_blank" rel="noreferrer" className="mt-1 block w-fit"><img src={hujjatYuklabOlishUrl(x.foto_hujjat_id) + '&korish=1'} alt={t('Ish surati')} loading="lazy" className="h-20 w-28 rounded-[var(--radius-sm)] border border-border object-cover" /></KorishHavola>}</span>
            <button type="button" disabled={band} onClick={() => void qaror([x.id], 'tasdiqlangan')} className="fz-btn fz-btn--sm">{t('Tasdiqlash')}</button>
            <button type="button" disabled={band} onClick={() => void qaror([x.id], 'rad')} className="fz-btn fz-btn--ghost fz-btn--sm">{t('Rad etish')}</button>
          </li>); })}
      </ul>
      </details>
    </section>
  );
}
