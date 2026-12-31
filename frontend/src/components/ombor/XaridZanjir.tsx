/**
 * So'rov zanjiri: smeta qatori → xarid / buyurtma → ombor kirimi → M-29. Faqat bazada YOZILGAN bog'lar; yo'q bo'g'in «bog‘lanmagan» (nomdan taxmin yo'q).
 * Bosilganda o'qiladi. Smeta qatorini tanlash ixtiyoriy: qatorlar «Material kerak» formasi bilan bir manbadan (t2_qator_holat, faqat hajm),
 * qidiruv — umumiy qidiruvTayyorla; tekshiruv (obyekt, faol versiya, resurs) serverda.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Link2 } from 'lucide-react';
import { t, raqamFormatla, sanaFormatla } from '../../i18n/til';
import { sbOqi } from '../../api/supabase';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';
import { xaridZanjirOl, zayavkaQatorBogla, type ZanjirJavob, type ZanjirKirim } from '../../api/t2-xarid-storno';
import { boglashRadMatni, oqishRadMatni } from '../../lib/xarid-storno';
import { qidiruvTayyorla } from '../../lib/qidiruv-normalizatsiya';
import { BUYURTMA_HOLAT_NOMI, type BuyurtmaHolat } from '../../lib/yetkazuvchi/buyurtma-holat';

const n = (v: number | null) => (v == null ? '—' : raqamFormatla(v, { maximumFractionDigits: 3 }));
const XARID_HOLAT: Readonly<Record<string, string>> = { olindi: 'Kelishi kutilmoqda', keldi: 'Keldi', bekor: 'Bekor qilindi' };
const SMETA_MANBA: Readonly<Record<string, string>> = { zayavka: 'qo‘lda bog‘langan', maydon: 'maydon talabnomasidan', tender: 'tender qatoridan' };

export function XaridZanjir({ kompaniyaId, zayavkaId, boglash }: { kompaniyaId: number; zayavkaId: number; boglash: boolean }) {
  const [ochiq, setOchiq] = useState(false);
  const [data, setData] = useState<ZanjirJavob | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const yukla = useCallback(async () => {
    const r = await xaridZanjirOl(kompaniyaId, { zayavkaId });
    if (r.ok) { setData(r.natija); setXato(null); } else { setData(null); setXato(oqishRadMatni(r)); }
  }, [kompaniyaId, zayavkaId]);
  useEffect(() => { if (ochiq) void yukla(); }, [ochiq, yukla]);
  return (
    <div data-testid="xarid-zanjir">
      <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{ochiq ? <ChevronDown /> : <ChevronRight />}{t('Zanjir: smeta → xarid → ombor → M-29')}</button>
      {ochiq && xato && <p className="m-0 mt-1 text-[12px] text-text-dim" role="status">{xato}</p>}
      {ochiq && !xato && !data && <p className="m-0 mt-1 text-[12px] text-text-dim">{t('Yuklanmoqda…')}</p>}
      {ochiq && data?.zanjirlar[0] && <Bogin kompaniyaId={kompaniyaId} javob={data} boglash={boglash} yangila={yukla} />}
    </div>
  );
}

function Qadam({ nom, children }: { nom: string; children: ReactNode }) {
  return <li className="grid grid-cols-[84px_1fr] gap-2 py-1"><span className="text-text-mute">{nom}</span><div className="min-w-0 space-y-0.5">{children}</div></li>;
}
const Yoq = () => <span className="text-text-mute">{t('bog‘lanmagan')}</span>;

function Kirim({ k, izoh }: { k: ZanjirKirim; izoh?: string }) {
  return <div className={k.bekor ? 'text-text-mute' : ''}>
    <span className={k.bekor ? 'line-through' : ''}>{k.sana ? sanaFormatla(k.sana) + ' · ' : ''}{n(k.miqdor)}{izoh ? ` · ${izoh}` : ''}</span>
    {k.bekor && <span className="fz-stamp fz-stamp--danger ml-2">{t('bekor qilingan')}</span>}{k.bekor && k.sabab ? <span> {k.sabab}</span> : null}
  </div>;
}

function Bogin({ kompaniyaId, javob, boglash, yangila }: { kompaniyaId: number; javob: ZanjirJavob; boglash: boolean; yangila(): Promise<void> }) {
  const z = javob.zanjirlar[0];
  const [tanlov, setTanlov] = useState(false);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const bogla = async (qatorId: number | null) => {
    setBand(true); setXato(null);
    const r = await zayavkaQatorBogla({ kompaniyaId, zayavkaId: z.zayavka.id, qatorId });
    if (r.ok) { setTanlov(false); await yangila(); } else setXato(boglashRadMatni(r));
    setBand(false);
  };
  const narx = (v: number | null, ochiq: boolean) => (!ochiq ? '' : v == null ? ' · ' + t('narx yozilmagan') : ' · ' + t('narxi {n}, QQS siz', { n: n(v) }));
  const kirimlar = [
    ...(z.xaridlar ?? []).flatMap((x) => (x.kirimlar ?? []).map((k) => ({ k, izoh: t('xarid №{n}', { n: x.id }) }))),
    ...(z.buyurtmalar ?? []).flatMap((b) => (b.kirimlar ?? []).map((k) => ({ k, izoh: t('buyurtma №{n}', { n: b.buyurtma_id }) }))),
    ...(z.omborKirimlari ?? []).map((k) => ({ k, izoh: t('markaziy ombor') })),
  ];
  const obyektId = z.zayavka.obyekt_id;
  return (
    <ol className="m-0 mt-1 list-none divide-y divide-border rounded-md border border-border px-2 py-1 text-[12px]" aria-label={t('So‘rov zanjiri')}>
      <Qadam nom={t('Smeta')}>
        {z.smeta ? <div>{z.smeta.kod ? <b>{z.smeta.kod} </b> : null}{z.smeta.nomi} · {n(z.smeta.hajm)} {z.smeta.birligi ?? ''} <span className="text-text-mute">({t(SMETA_MANBA[z.smeta.manba])})</span>
          {z.smeta.eski && <span className="fz-stamp fz-stamp--warn ml-2">{t('eski smeta versiyasi')}</span>}</div>
          : z.smetaNoaniq > 1 ? <span className="text-warn">{t('{n} ta turli smeta qatori topildi, bittasini tanlang.', { n: z.smetaNoaniq })}</span> : <Yoq />}
        {boglash && obyektId != null && !tanlov && <div className="flex flex-wrap gap-2">
          <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => setTanlov(true)}><Link2 />{z.smeta ? t('Boshqa qatorni tanlash') : t('Smeta qatorini tanlash')}</button>
          {z.smeta?.manba === 'zayavka' && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void bogla(null)}>{t('Bog‘ni olib tashlash')}</button>}
        </div>}
        {tanlov && obyektId != null && <SmetaQatorTanlov obyektId={obyektId} band={band} onTanla={(id) => void bogla(id)} onYop={() => setTanlov(false)} />}
        {xato && <p className="m-0 text-danger" role="alert">{xato}</p>}
      </Qadam>
      <Qadam nom={t('Xarid')}>
        {z.xaridlar?.map((x) => <div key={x.id}>№{x.id} · {x.yetkazuvchi} · {n(x.miqdor)} {x.birligi} · {t(XARID_HOLAT[x.holat] ?? x.holat)}{narx(x.narx, javob.narxOchiq.xarid)}
          {x.tolovBekorlar?.map((b, i) => <div key={i} className="text-warn">{t('To‘lov belgisi qaytarilgan')}{b.vaqt ? ' · ' + sanaFormatla(b.vaqt) : ''} · {b.sabab ?? '—'}</div>)}</div>)}
        {z.buyurtmalar?.map((b) => <div key={'b' + b.qator_id}>{t('buyurtma №{n}', { n: b.buyurtma_id })} · {b.yetkazuvchi ?? '—'} · {n(b.miqdor)} {b.birligi} · {t(BUYURTMA_HOLAT_NOMI[b.holat as BuyurtmaHolat] ?? b.holat)}{narx(b.narx, javob.narxOchiq.buyurtma)}</div>)}
        {!z.xaridlar && !z.buyurtmalar && <Yoq />}
      </Qadam>
      <Qadam nom={t('Ombor kirimi')}>{kirimlar.length ? kirimlar.map(({ k, izoh }) => <Kirim key={k.harakat_id} k={k} izoh={izoh} />) : <Yoq />}</Qadam>
      <Qadam nom="M-29">
        {z.m29 ? <>{z.m29.map((m) => <div key={m.harakat_id} className={m.bekor ? 'text-text-mute line-through' : ''}>{m.davr ?? '—'} · {m.miqdor == null ? t('miqdori taqsimlanmagan') : `${n(m.miqdor)} ${m.birligi ?? ''}`}</div>)}
          <div className="text-text-mute">{t('Shu smeta qatoriga yozilgan sarf. Qaysi kirimdan ketgani yozilmagan.')}</div></> : <Yoq />}
      </Qadam>
    </ol>
  );
}

type HolatQator = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; smeta_hajm: number | null };
/** Mehnat va mashina resurslari xarid qilinmaydi; eski versiya qatorida smeta hajmi 0 bo'lib keladi. NULL hajm — noma'lum, ko'rsatiladi. */
const xaridResursi = (q: HolatQator) => !/^(ЧЕЛ|МАШ|CHEL|MASH)$/i.test((q.kat ?? '').trim()) && q.smeta_hajm !== 0;

function SmetaQatorTanlov({ obyektId, band, onTanla, onYop }: { obyektId: number; band: boolean; onTanla: (id: number) => void; onYop: () => void }) {
  const [rows, setRows] = useState<HolatQator[] | null>(null);
  const [xato, setXato] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    let tirik = true;
    void Promise.resolve(t2ToliqOqi<HolatQator>(sbOqi, { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&tur=in.(mat,rs)`, ustunlar: 'qator_id,kod,nom,birlik,kat,smeta_hajm', limit: 50000 }, 'qator_id'))
      .then((r) => { if (!tirik) return; if (r?.ok && r.toliq !== false) setRows((r.qatorlar ?? []).filter(xaridResursi)); else setXato(true); })
      .catch(() => { if (tirik) setXato(true); });
    return () => { tirik = false; };
  }, [obyektId]);
  const topildi = useMemo(() => {
    if (!rows) return [];
    if (q.trim().length < 2) return rows.slice(0, 20);
    const mos = qidiruvTayyorla(q);
    return rows.filter((r) => mos(`${r.kod ?? ''} ${r.nom ?? ''}`)).slice(0, 20);
  }, [rows, q]);
  return (
    <div className="space-y-1" data-testid="smeta-qator-tanlov">
      <div className="flex gap-2">
        <input className="fz-input w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Smeta qatorini qidiring (shifr yoki nom)')} aria-label={t('Smeta qatorini qidiring (shifr yoki nom)')} />
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={onYop}>{t('Yopish')}</button>
      </div>
      {xato && <p className="m-0 text-danger">{t('Smeta qatorlari o‘qilmadi')}</p>}
      {!xato && !rows && <p className="m-0 text-text-dim">{t('Yuklanmoqda…')}</p>}
      {rows && topildi.length === 0 && <p className="m-0 text-text-dim">{t('Mos smeta qatori topilmadi.')}</p>}
      {topildi.length > 0 && <ul className="m-0 max-h-48 list-none overflow-auto rounded border border-border p-0">{topildi.map((r) => (
            <li key={r.qator_id}><button type="button" disabled={band} className="block min-h-[36px] w-full px-2 py-1 text-left hover:bg-surface-2" onClick={() => onTanla(r.qator_id)}>
              {r.kod ? <b>{r.kod} </b> : null}{r.nom} <span className="text-text-dim">· {n(r.smeta_hajm)} {r.birlik ?? ''}</span></button></li>))}</ul>}
    </div>
  );
}
