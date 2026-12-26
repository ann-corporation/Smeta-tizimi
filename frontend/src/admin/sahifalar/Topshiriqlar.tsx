/** Topshiriqlar (P1) - minimal ekran: "Menga" / "Mendan" ro'yxati, berish, holat o'tkazish. Katta tugmalar, mobil uchun. */
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { useCallback, useEffect, useState } from 'react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useBolimlar } from '../../api/t2-bolim';
import { harakatlar, topshiriqBer, topshiriqlarOl, type BolimFiltr, topshiriqOtish, topshiriqXato, type Topshiriq, type TopshiriqHolat } from '../../api/t2-topshiriq';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { Link, useInRouterContext } from 'react-router-dom';
import { matnVaHavola } from '../../lib/pto-markazi/forma3-topshirish';
import { kompaniyaAzolariOl, type KompaniyaAzo } from '../../api/t2-men';
import { TopshiriqIjrochi, azoNomi } from './TopshiriqIjrochi';

export const HOLAT_NOMI: Record<TopshiriqHolat, string> = {
  berildi: 'Berildi', qabul_qilindi: 'Qabul qilindi', rad: 'Rad etildi', bajarilmoqda: 'Bajarilmoqda',
  bajarildi: 'Bajarildi (tasdiq kutilmoqda)', tasdiqlandi: 'Tasdiqlandi', qaytarildi: 'Qaytarildi', bekor: 'Bekor qilindi',
};

/** Holat muhri — so'z bilan, rang yordamchi. */
const HOLAT_MUHR: Record<TopshiriqHolat, string> = {
  berildi: 'fz-stamp--info', qabul_qilindi: 'fz-stamp--info', rad: 'fz-stamp--danger', bajarilmoqda: 'fz-stamp--warn',
  bajarildi: 'fz-stamp--warn', tasdiqlandi: 'fz-stamp--ok', qaytarildi: 'fz-stamp--danger', bekor: 'fz-stamp--draft',
};
const YOPIQ_HOLAT: readonly TopshiriqHolat[] = ['tasdiqlandi', 'bekor', 'rad'];
function muddatOtganmi(q: Topshiriq): boolean {
  const bugun = bugunToshkent();
  return !!q.muddat && bugun > q.muddat && !YOPIQ_HOLAT.includes(q.holat);
}

/** Topshiriq matni; oxirida ichki sahifa bo‘lsa — o‘sha ishni ochadigan tugma (oluvchi joyini qidirib yurmaydi). */
function TopshiriqMatni({ matn }: { matn: string | null }) {
  const routerda = useInRouterContext();
  const x = matnVaHavola(matn);
  if (!x.matn && !x.havola) return null;
  return (
    <>
      {x.matn && <p className="m-0 whitespace-pre-line text-sm text-text">{x.matn}</p>}
      {x.havola && routerda && <Link to={x.havola} className="fz-btn fz-btn--primary min-h-12 no-underline" data-testid="topshiriq-ochish">{t('Ishni ochish')}</Link>}
    </>
  );
}

export default function Topshiriqlar() {
  const { joriyId, foydalanuvchi } = useKompaniya();
  const menId = foydalanuvchi?.id ?? null;
  const [azolar, setAzolar] = useState<KompaniyaAzo[]>([]);
  const [azoXato, setAzoXato] = useState(false);
  const [ijrochi, setIjrochi] = useState<number | null>(null);   // null = «Men»
  const ijrochiId = ijrochi ?? menId;
  useEffect(() => {
    if (!joriyId) return;
    let faol = true;
    setIjrochi(null);
    void Promise.resolve().then(() => kompaniyaAzolariOl(joriyId))
      .then((a) => { if (faol) { setAzolar(a ?? []); setAzoXato(false); } })
      .catch(() => { if (faol) { setAzolar([]); setAzoXato(true); } });
    return () => { faol = false; };
  }, [joriyId]);
  const ijrochiNomi = (id: number | null) => {
    if (id == null) return null;
    if (id === menId) return t('Men');
    const a = azolar.find((x) => x.foydalanuvchi_id === id);
    return a ? azoNomi(a) : null;
  };
  const [yonalish, setYonalish] = useState<'menga' | 'mendan'>('menga');
  const [qatorlar, setQatorlar] = useState<Topshiriq[]>([]);
  const [xato, setXato] = useState(''); const [band, setBand] = useState(false);
  const [sarlavha, setSarlavha] = useState(''); const [muddat, setMuddat] = useState('');
  const bolimlar = useBolimlar(joriyId).data?.bolimlar ?? [];
  const [filtr, setFiltr] = useState<string>('');   // '' = hammasi, 'mening', yoki bo'lim id
  const [bolimId, setBolimId] = useState<string>(''); // yangi topshiriq manzili
  const bolimFiltr: BolimFiltr = !bolimlar.length ? undefined : filtr === '' ? 'hammasi' : filtr === 'mening' ? 'mening' : Number(filtr);

  const yukla = useCallback(async () => {
    if (!joriyId) return;
    setBand(true);
    const r = await topshiriqlarOl(joriyId, yonalish, undefined, bolimFiltr);
    if (r.ok) { setQatorlar(r.qatorlar); setXato(''); } else setXato(r.error);
    setBand(false);
  }, [joriyId, yonalish, bolimFiltr]);
  useEffect(() => { void yukla(); }, [yukla]);

  async function otkaz(q: Topshiriq, holat: TopshiriqHolat, izohKerak?: boolean) {
    if (!joriyId) return;
    const izoh = izohKerak ? ((await matnSora({ matn: 'Sababini yozing', majburiy: true })) ?? '').trim() : undefined;
    if (izohKerak && !izoh) return;
    const r = await topshiriqOtish({ kompaniyaId: joriyId, topshiriq: q, holat, izoh });
    if (!r.ok) setXato(topshiriqXato(r)); else await yukla();
  }
  async function ber() {
    if (!joriyId || !sarlavha.trim()) return;
    /* Bo'limga berilganda aniq ijrochi qo'yilmaydi (server ikkisini birga olmaydi). */
    const kimga = !bolimId && ijrochiId != null ? { ijrochiKompaniyaId: joriyId, ijrochiFoydalanuvchiId: ijrochiId } : {};
    const r = await topshiriqBer({ kompaniyaId: joriyId, sarlavha: sarlavha.trim(), muddat: muddat || undefined, bolimId: bolimId ? Number(bolimId) : undefined, ...kimga });
    if (!r.ok) setXato(topshiriqXato(r)); else { setSarlavha(''); setMuddat(''); setBolimId(''); if (yonalish === 'mendan') await yukla(); else setYonalish('mendan'); }
  }

  if (!joriyId) return <div className="p-6 text-text-dim">{t('Avval ish joyini tanlang')}</div>;
  return (
    <div className="mx-auto max-w-2xl p-4">
      <h1 className="fz-pagehead__title mb-3">{t('Topshiriqlar')}</h1>
      <div className="mb-3 flex gap-2">
        {(['menga', 'mendan'] as const).map((y) => (
          <button key={y} type="button" onClick={() => setYonalish(y)}
            aria-pressed={yonalish === y} className={`fz-btn fz-btn--lg min-h-12 flex-1 text-base ${yonalish === y ? 'border-accent bg-accent/15 text-text' : ''}`}>
            {y === 'menga' ? t('Menga berilgan') : t('Men bergan')}
          </button>
        ))}
      </div>
      <div className="fz-panel mb-4">
        <input value={sarlavha} onChange={(e) => setSarlavha(e.target.value)} maxLength={200} placeholder={t('Topshiriq sarlavhasi')} className="min-h-12 px-3" />
        {!bolimId && <TopshiriqIjrochi azolar={azolar} menId={menId} qiymat={ijrochiId} onTanla={setIjrochi} xato={azoXato} />}
        {bolimlar.length > 0 && (
          <select value={bolimId} onChange={(e) => setBolimId(e.target.value)} aria-label={t('Bo‘limga')} className="min-h-12 px-3">
            <option value="">{t('Bo‘limsiz (umumiy)')}</option>
            {bolimlar.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
          </select>
        )}
        <input type="date" value={muddat} onChange={(e) => setMuddat(e.target.value)} className="min-h-12 px-3" />
        <button type="button" onClick={() => void ber()} disabled={!sarlavha.trim()} className="fz-btn fz-btn--primary fz-btn--lg min-h-12">{t('Topshiriq berish')}</button>
      </div>
      {bolimlar.length > 0 && (
        <select value={filtr} onChange={(e) => setFiltr(e.target.value)} aria-label={t('Bo‘lim bo‘yicha filtr')} className="mb-3 min-h-12 w-full px-3">
          <option value="">{t('Barcha bo‘limlar')}</option>
          <option value="mening">{t('Mening bo‘limlarim')}</option>
          {bolimlar.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
        </select>
      )}
      {xato && <div role="alert" className="fz-note fz-note--danger mb-3">{xato}</div>}
      {band && <div className="text-text-dim">{t('yuklanmoqda…')}</div>}
      {!band && qatorlar.length === 0 && <div className="text-text-dim">{t('Topshiriq yo‘q')}</div>}
      <ul className="flex flex-col gap-2">
        {qatorlar.map((q) => (
          <li key={q.id} className="fz-panel gap-1.5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 font-medium text-text">{q.sarlavha}</div>
              <span className={`fz-stamp ${HOLAT_MUHR[q.holat] ?? ''}`}>{t(HOLAT_NOMI[q.holat])}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-sm text-text-dim">{[q.bolim_nom, q.obyekt_nom, q.beruvchi_nom, q.muddat].filter(Boolean).join(' · ')}{ijrochiNomi(q.ijrochi_foydalanuvchi_id) && <span className="fz-chip" data-testid="topshiriq-kimga">{t('Kimga')}: {ijrochiNomi(q.ijrochi_foydalanuvchi_id)}</span>}{muddatOtganmi(q) && <span className="fz-chip fz-chip--danger">{t('Muddat o‘tgan')}</span>}</div>
            <TopshiriqMatni matn={q.matn} />
            {q.oxirgi_izoh && <div className="text-sm text-text-dim">{q.oxirgi_izoh}</div>}
            <div className="mt-2 flex flex-wrap gap-2">
              {harakatlar(q.holat, yonalish).map((h) => (
                <button key={h.holat} type="button" data-sorovli={h.izohKerak ? '' : undefined} onClick={() => void otkaz(q, h.holat, h.izohKerak)} className="fz-btn fz-btn--lg min-h-12 flex-1 font-semibold">{t(h.nom)}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
