/**
 * «Kutilmoqda → Ochish»: aynan BITTA topshiriq — kim va qaysi kompaniyadan, qaysi obyekt, nima, muddat; shu yerning o'zida amal.
 * «Topshiriqni olish» va «ish bo'yicha qaror» alohida: server holatlari o'zgarmaydi (bajarildi + izoh), yangi status yo'q.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { harakatlar, topshiriqlarOl, topshiriqOtish, topshiriqXato, type Topshiriq, type TopshiriqHolat } from '../../api/t2-topshiriq';
import { t } from '../../i18n/til';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { useIxtiyoriyQueryClient } from '../../api/t2-obyektlar-kesh';

const TUR: Record<string, string> = { ish: 'Ish', reys: 'Reys', tamir: 'Ta’mir', tekshiruv: 'Tekshiruv', tuzatish: 'Tuzatish', boshqa: 'Boshqa' };
const HOLAT: Record<TopshiriqHolat, string> = {
  berildi: 'Berildi', qabul_qilindi: 'Olindi', rad: 'Olinmadi', bajarilmoqda: 'Bajarilmoqda', bajarildi: 'Bajarildi', tasdiqlandi: 'Tasdiqlandi', qaytarildi: 'Qaytarildi', bekor: 'Bekor qilingan',
};
const QAROR = [
  { kod: 'qabul', nom: 'Ish qabul qilindi', izohKerak: false },
  { kod: 'remark', nom: 'Remark bilan qabul', izohKerak: true },
  { kod: 'rad', nom: 'Ish rad etildi', izohKerak: true },
] as const;

const tugma = 'min-h-11 rounded-[10px] px-4 text-[15px] font-semibold disabled:opacity-50';
const asosiy = `${tugma} bg-accent text-on-accent hover:opacity-90`;
const ikkinchi = `${tugma} border border-border bg-surface hover:bg-surface-3`;

type Yozuv = { t: Topshiriq; yonalish: 'menga' | 'mendan' };

export function TopshiriqOyna({ id, orqaga }: { id: number; orqaga: ReactNode }) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const qc = useIxtiyoriyQueryClient() ?? null;
  const [y, setY] = useState<Yozuv | null>(null);
  const [holat, setHolat] = useState<'yuklanmoqda' | 'tayyor' | 'yoq' | 'xato'>('yuklanmoqda');
  const [xato, setXato] = useState('');
  const [izoh, setIzoh] = useState('');
  const [band, setBand] = useState(false);

  const yukla = useCallback(async () => {
    if (kid == null) return;
    let xatoMatni = '';
    for (const yonalish of ['menga', 'mendan'] as const) {
      const r = await topshiriqlarOl(kid, yonalish, undefined, undefined, 100);
      if (!r.ok) { xatoMatni = r.error; continue; }
      const topildi = r.qatorlar.find((x) => Number(x.id) === id);
      if (topildi) { setY({ t: topildi, yonalish }); setHolat('tayyor'); return; }
    }
    setY(null); setXato(xatoMatni); setHolat(xatoMatni ? 'xato' : 'yoq');
  }, [kid, id]);
  useEffect(() => { setY(null); setHolat('yuklanmoqda'); setXato(''); setIzoh(''); void yukla(); }, [yukla]);

  const tugadi = async () => { setIzoh(''); void qc?.invalidateQueries({ queryKey: ['qobiq-kutilmoqda'] }); await yukla(); };

  const otkaz = async (yangi: TopshiriqHolat, izohKerak: boolean | undefined) => {
    if (kid == null || !y || band) return;
    if (izohKerak && !izoh.trim()) { setXato(t('Sababini yozing.')); return; }
    setBand(true); setXato('');
    const r = await topshiriqOtish({ kompaniyaId: kid, topshiriq: y.t, holat: yangi, izoh: izoh.trim() || undefined });
    if (!r.ok) setXato(t(topshiriqXato(r))); else await tugadi();
    setBand(false);
  };

  /** Ish bo'yicha qaror: kerak bo'lsa avval «bajarilmoqda», so'ng «bajarildi» + qaror matni. */
  const qaror = async (q: (typeof QAROR)[number]) => {
    if (kid == null || !y || band) return;
    if (q.izohKerak && !izoh.trim()) { setXato(t('Sababini yozing.')); return; }
    setBand(true); setXato('');
    let joriy = y.t;
    if (joriy.holat !== 'bajarilmoqda') {
      const r = await topshiriqOtish({ kompaniyaId: kid, topshiriq: joriy, holat: 'bajarilmoqda' });
      if (!r.ok || typeof r.versiya !== 'number') { setXato(r.ok ? t('Holat yangilandi, qarorni qayta bosing.') : t(topshiriqXato(r))); await yukla(); setBand(false); return; }
      joriy = { ...joriy, holat: 'bajarilmoqda', versiya: r.versiya };
    }
    const r = await topshiriqOtish({ kompaniyaId: kid, topshiriq: joriy, holat: 'bajarildi', izoh: [t(q.nom), izoh.trim()].filter(Boolean).join('. ') });
    if (!r.ok) { setXato(t(topshiriqXato(r))); await yukla(); } else await tugadi();
    setBand(false);
  };

  const x = y?.t;
  const ijrochi = y?.yonalish === 'menga';
  const qarorBosqichi = !!x && ijrochi && x.tur === 'tekshiruv' && ['qabul_qilindi', 'bajarilmoqda', 'qaytarildi'].includes(x.holat);
  const amallar = !x || !y || qarorBosqichi ? [] : harakatlar(x.holat, y.yonalish).filter((h) => h.holat !== 'bekor');
  const olish = !!x && ijrochi && x.holat === 'berildi';
  const izohMaydoni = qarorBosqichi || amallar.some((h) => h.izohKerak);
  const qator = (nom: string, qiymat: ReactNode) => (
    <div className="flex flex-wrap gap-x-2"><dt className="text-text-dim">{t(nom)}:</dt><dd className="min-w-0 break-words font-medium">{qiymat}</dd></div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="topshiriq-oyna">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">{orqaga}<h2 className="text-base font-semibold">{t(x ? (TUR[x.tur] ?? 'Topshiriq') : 'Topshiriq')}</h2></div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[640px] flex-col gap-3 p-4">
          {kid == null && <p className="text-[15px]">{t('Avval yuqoridan ish joyini tanlang.')}</p>}
          {kid != null && holat === 'yuklanmoqda' && <SahifaYuklanmoqda />}
          {holat === 'yoq' && <p className="text-[15px]" data-testid="topshiriq-yoq">{t('Topshiriq topilmadi: u boshqa ish joyiga tegishli yoki bekor qilingan bo‘lishi mumkin.')}</p>}
          {holat === 'xato' && <div role="alert" className="flex flex-col items-start gap-2"><p className="text-[15px]">{t(xato)}</p><button type="button" className={ikkinchi} onClick={() => { setHolat('yuklanmoqda'); void yukla(); }}>{t('Qayta urinish')}</button></div>}
          {x && y && (
            <>
              <h3 className="break-words text-[20px] font-bold leading-snug">{x.sarlavha}</h3>
              <dl className="flex flex-col gap-1 text-[15px]">
                {qator(ijrochi ? 'Kimdan' : 'Kimdan (siz)', x.beruvchi_nom)}
                {x.obyekt_nom && qator('Obyekt', x.obyekt_id != null ? <Link className="text-[var(--accent-text)] underline" to={`/q/bosh?o=${x.obyekt_id}`}>{x.obyekt_nom}</Link> : x.obyekt_nom)}
                {x.muddat && qator('Muddat', x.muddat)}
                {qator('Holat', t(HOLAT[x.holat] ?? x.holat))}
                {x.oxirgi_izoh && qator('Oxirgi izoh', x.oxirgi_izoh)}
              </dl>
              {x.matn && <p className="whitespace-pre-wrap break-words rounded-xl border border-border bg-surface p-3 text-[15px]">{x.matn}</p>}
              <p className="text-[13px] text-text-dim">{t('Joy (o‘q, belgi), chizma va foto uchun topshiriqda alohida maydon yo‘q — matnga yoki obyekt hujjatlariga qarang.')}{' '}
                <Link className="text-[var(--accent-text)] underline" to="/q/a/taqdimlar">{t('Ulashilgan hujjat va chizmalar')}</Link></p>

              {izohMaydoni && (
                <label className="flex flex-col gap-1 text-[13px] text-text-dim">{t('Izoh yoki sabab')}
                  <textarea value={izoh} onChange={(e) => setIzoh(e.target.value)} rows={3} data-testid="topshiriq-izoh" className="rounded-lg border border-border bg-surface px-3 py-2 text-[15px] text-text" />
                </label>
              )}
              {xato && <p role="alert" className="text-[15px] text-danger" data-testid="topshiriq-xato">{xato}</p>}

              {olish && <p className="text-[15px] font-semibold">{t('Topshiriqni olasizmi? (Bu ishni qabul qilish emas.)')}</p>}
              {qarorBosqichi && (
                <div className="flex flex-col gap-2" data-testid="ish-qarori">
                  <p className="text-[15px] font-semibold">{t('Ish bo‘yicha qaroringiz')}</p>
                  <div className="flex flex-wrap gap-2">
                    {QAROR.map((q) => <button key={q.kod} type="button" disabled={band} data-testid={`qaror-${q.kod}`} className={q.kod === 'qabul' ? asosiy : ikkinchi} onClick={() => void qaror(q)}>{t(q.nom)}</button>)}
                  </div>
                  <p className="text-[13px] text-text-dim">{t('Qaror yuboruvchiga izoh bilan boradi; akt yoki jurnalga o‘zi yozilmaydi.')}</p>
                </div>
              )}
              {amallar.length > 0 && (
                <div className="flex flex-wrap gap-2" data-testid="topshiriq-amallar">
                  {amallar.map((h, i) => <button key={h.holat} type="button" disabled={band} data-testid={`amal-${h.holat}`} className={i === 0 ? asosiy : ikkinchi} onClick={() => void otkaz(h.holat, h.izohKerak || h.holat === 'qaytarildi')}>
                    {t(olish ? (h.holat === 'rad' ? 'Olmayman' : 'Topshiriqni olaman') : h.nom)}</button>)}
                </div>
              )}
              {ijrochi && x.tur === 'tekshiruv' && <Link to="/q/a/murojaatlar?yangi=predpisaniya" className="self-start text-[15px] font-semibold text-[var(--accent-text)] underline">{t('Predpisaniya yozish')}</Link>}
              <Link to="/q/a/topshiriqlar" className="self-start text-[13px] text-text-dim underline">{t('Barcha topshiriqlar')}</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
