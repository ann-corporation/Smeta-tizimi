/**
 * «Darvozadan kirdi, hali qabul qilinmagan»: qorovul yozgan mashina omborchi va prorabga tayyor chiqadi (yetkazuvchi, material, miqdor, raqam, vaqt, rasm).
 * Faqat o'qiydi (t2_dv_qabul_v1): kirim mavjud qabul buyruqlari bilan yoziladi. Buyurtma bo'yicha kelgani — buyurtmaning o'z qabuli bilan (zaxira va qarz bitta yo'lda).
 * Obyektlararo ko'chirish bilan kelgani qabul SO'RALMAYDI: hujjat uni zaxiraga allaqachon yozgan. Server hali bilmasa — avvalgidek bugungi mashinalar.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Truck } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { darvozaKirganlarOl, darvozaOl, fotoManzili } from '../../api/t2-darvoza';
import { soat, toshkentKuni } from '../../lib/darvoza/mantiq';
import type { DarvozaKirgan } from '../../lib/darvoza/tur';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';

const BuyurtmaQabul = lazy(() => import('../buyurtma/BuyurtmaQabul').then((m) => ({ default: m.BuyurtmaQabul })));

async function oqi(kompaniyaId: number, obyektId: number | null, zaxiraObyektId: number | null): Promise<DarvozaKirgan[] | null> {
  const r = await (async () => darvozaKirganlarOl(kompaniyaId, obyektId))().catch(() => null);
  if (r?.ok) return r.natija;
  if ((r && r.code !== 'SERVER_YANGILANMAGAN') || zaxiraObyektId == null) return null;
  const e = await darvozaOl(kompaniyaId, zaxiraObyektId);
  if (!e.ok || e.natija.t !== 'obyekt') return null;
  return e.natija.holat.yozuvlar.filter((y) => y.tur === 'mashina_kirdi' && !y.tuzatildi).slice(0, 4).map((y) => ({
    id: y.id ?? 0, operationId: y.operationId, obyektId: zaxiraObyektId, obyekt: '', vaqt: y.vaqt, raqam: y.raqam, matn: y.matn, foto: !!y.foto && y.id != null, kim: y.kim ?? null, manbaTur: null,
    holat: 'kutmoqda', chiqdi: null, qabulSoni: 0, keyingiOp: null, yetkazuvchi: null, buyurtma: null, xarid: null, qatorlar: [] }));
}

/** obyektId null — odam ko'ra oladigan hamma obyekt. O'qib bo'lmasa ro'yxat bo'sh: qo'lda qabul ishlayveradi. `zaxiraObyektId` — server hali bilmasa shu obyektning bugungi mashinalari. */
export function useDarvozaKirganlar(kompaniyaId: number, obyektId: number | null, zaxiraObyektId: number | null = obyektId) {
  const [r, setR] = useState<{ kalit: string; q: DarvozaKirgan[] } | null>(null);
  const kalit = `${kompaniyaId}:${obyektId ?? ''}`; const joriy = useRef(kalit);
  useEffect(() => { joriy.current = kalit; }, [kalit]);
  const yangila = useCallback(async (): Promise<DarvozaKirgan[] | null> => {
    const k = `${kompaniyaId}:${obyektId ?? ''}`;
    const q = await oqi(kompaniyaId, obyektId, zaxiraObyektId).catch(() => null);
    if (q && joriy.current === k) setR({ kalit: k, q });
    return q;
  }, [kompaniyaId, obyektId, zaxiraObyektId]);
  useEffect(() => { void yangila(); }, [yangila]);
  return { kirganlar: r && r.kalit === kalit ? r.q : [], yangila };
}

const KORINADI = 4;
const miqdor = (q: DarvozaKirgan['qatorlar'][number]) => [q.nom, q.miqdor != null ? raqamFormatla(q.miqdor, { maximumFractionDigits: 3 }) : null, q.miqdor != null ? q.birlik : null].filter(Boolean).join(' ');
/** «14:20» yoki boshqa kun bo'lsa «29.12 14:20». */
export const darvozaVaqti = (iso: string, hozir = Date.now()): string => { const k = toshkentKuni(Date.parse(iso)); return k === toshkentKuni(hozir) ? soat(iso) : `${k.slice(8)}.${k.slice(5, 7)} ${soat(iso)}`; };
/** Qabul oynasi hali ochilmaydigan buyurtma: yetkazuvchi «Topshirdim» demagan. */
const erta = (e: DarvozaKirgan) => e.buyurtma != null && e.buyurtma.holat !== 'topshirildi';

export function KirganKartalari({ kompaniyaId, kirganlar, tanlangan, obyektBilan, onTanla, onQabul }: {
  kompaniyaId: number; kirganlar: DarvozaKirgan[]; tanlangan: string | null; obyektBilan?: boolean; onTanla: (e: DarvozaKirgan) => void; onQabul: () => void;
}) {
  const { superadmin, joriy } = useKompaniya();
  /* Shlyuz qoidasi (write-command-policy: buyurtma_qabul_v1 = procurement.write): omborchi buyurtma qabulini yoza olmaydi — bosib rad olmasin, kim yozishi aytilsin. */
  const buyurtmaYoza = superadmin || !!joriy?.permissions?.includes('procurement.write'); const yopiq = (e: DarvozaKirgan) => e.buyurtma != null && (erta(e) || !buyurtmaYoza);
  const [hammasi, setHammasi] = useState(false); const [buyurtma, setBuyurtma] = useState<number | null>(null);
  const ochiq = kirganlar.filter((e) => e.holat === 'kutmoqda' || e.holat === 'chiqib_ketdi'); const kochirish = kirganlar.filter((e) => e.holat === 'kochirish');
  if (!ochiq.length && !kochirish.length) return null;
  return <div className="flex flex-col gap-1" data-testid="darvoza-kartalar">
    {ochiq.length > 0 && <span className="text-[13px] font-semibold text-text">{t('Darvozadan kirdi, hali qabul qilinmagan: {n} ta', { n: ochiq.length })}</span>}
    {(hammasi ? ochiq : ochiq.slice(0, KORINADI)).map((e) => <div key={e.operationId} className={`flex items-stretch gap-2 rounded-md border p-1 ${tanlangan === e.operationId ? 'border-accent bg-accent/15' : e.holat === 'chiqib_ketdi' ? 'border-transparent bg-[var(--warn-soft)]' : 'border-border'}`}>
      <button type="button" aria-pressed={tanlangan === e.operationId} disabled={yopiq(e)} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 px-2 text-left text-[14px] text-text" onClick={() => (e.buyurtma ? setBuyurtma(e.buyurtma.id) : onTanla(e))}>
        <Truck size={22} aria-hidden="true" className="shrink-0 text-[var(--accent-text)]" />
        <span className="min-w-0 flex-1"><span className="block"><b>{e.raqam ?? t('Raqamsiz')}</b> · {darvozaVaqti(e.vaqt)}{obyektBilan && e.obyekt ? ` · ${e.obyekt}` : ''}</span>
          <span className="block">{e.qatorlar.length ? e.qatorlar.slice(0, 3).map(miqdor).join(', ') + (e.qatorlar.length > 3 ? '…' : '') : e.matn ?? t('Yuki noma‘lum')}{e.yetkazuvchi ? ` · ${e.yetkazuvchi}` : ''}</span>
          {e.holat === 'chiqib_ketdi' && e.chiqdi && <span className="block text-warn">{t('{s} da chiqib ketgan, qabul yozilmagan', { s: darvozaVaqti(e.chiqdi) })}</span>}
          {erta(e) && <span className="block text-text-dim">{t('Yetkazuvchi hali «Topshirdim» demagan: qabul shundan keyin ochiladi.')}</span>}
          {e.buyurtma && !erta(e) && !buyurtmaYoza && <span className="block text-text-dim">{t('Buyurtma bo‘yicha keldi: qabulini prorab, PTO yoki ta’minotchi yozadi.')}</span>}</span>
      </button>
      {e.foto && <KorishHavola url={fotoManzili(kompaniyaId, e.id)} nom={`${e.raqam ?? 'mashina'}.jpg`} aria-label={t('Darvozadagi rasm')} className="shrink-0"><img src={fotoManzili(kompaniyaId, e.id)} alt="" loading="lazy" className="h-14 w-16 rounded-md object-cover" /></KorishHavola>}
    </div>)}
    {!hammasi && ochiq.length > KORINADI && <button type="button" className="fz-btn min-h-[44px] justify-center" onClick={() => setHammasi(true)}>{t('Yana {n} ta', { n: ochiq.length - KORINADI })}</button>}
    {kochirish.map((e) => <p key={e.operationId} className="m-0 rounded-md bg-surface-2 p-2 text-[13px] text-text-dim"><b>{e.raqam ?? t('Raqamsiz')}</b> · {darvozaVaqti(e.vaqt)} · {e.qatorlar.slice(0, 3).map(miqdor).join(', ')}. {t('Ko‘chirish hujjati bilan keldi: zaxiraga allaqachon yozilgan, qayta kirim qilmang.')}</p>)}
    {buyurtma != null && <Suspense fallback={null}><BuyurtmaQabul kompaniyaId={kompaniyaId} buyurtma={{ id: buyurtma, versiya: 0 }} onYop={() => setBuyurtma(null)} onTayyor={() => { setBuyurtma(null); onQabul(); }} /></Suspense>}
  </div>;
}

/** Ombor va prorab ekranining tepasida (qabul shakli yopiq paytda ham): bosilsa — to'ldirilgan qabul ochiladi. */
export function DarvozaKutmoqda({ kompaniyaId, obyektId = null, onTanla, onQabul }: { kompaniyaId: number; obyektId?: number | null; onTanla: (e: DarvozaKirgan) => void; onQabul?: () => void }) {
  const { kirganlar, yangila } = useDarvozaKirganlar(kompaniyaId, obyektId);
  return <KirganKartalari kompaniyaId={kompaniyaId} kirganlar={kirganlar} tanlangan={null} obyektBilan={obyektId == null} onTanla={onTanla} onQabul={() => { void yangila(); onQabul?.(); }} />;
}
