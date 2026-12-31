/**
 * QurilishMaydoni.tsx — /admin/maydon: quruvchi (bosh pudratchi / subpudratchi) tomonining kundalik maydon ekrani. 8 ko'rinish, hammasi
 * MAVJUD yozuvlardan quriladi (yangi kiritish yo'q — «bir marta kiritish»): Bugun, Brigada, Texnika, Kirish nazorati, Ijro to'liqligi, Sifat rejasi (PPR va nazorat nuqtalari), Geodezist (navbat + akt),
 * Remarklar, Hafta. Har ko'rinish o'z manbasini ko'rsatadi; o'qilmagan manba — «ma'lumot yo'q» (sabab bilan), 0 emas. Pul yo'q.
 * Telefon: 390 px — tablar gorizontal aylanadi, jadval o'rniga kartalar.
 * Kiritish (20270212014100, maydon-yozuv.tsx): Bugun — to'xtalish, master talabnomasi, buyurtmachiga kunlik hisobot; Brigada — obyekt
 * tabeli, brigada tarkibi, naryad imzosi. Server yangilanmagan bo'lsa shakllar o'rniga sabab ko'rinadi, ko'rinishlar avvalgidek.
 */
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { useKorinadiganObyektlar } from '../../qobiq/korinadiganObyektlar';
import { rolNomi } from '../../qobiq/tomon/ulashilgan';
import { FaqatOqishKontekst } from '../../umumiy/kontekst/FaqatOqish';
import { ProrabBugun } from './ProrabBugun';
import { bugunToshkent } from '../../lib/aosr-sana';
import { t } from '../../i18n/til';
import { haftaOraligi, kunQosh } from '../../lib/quruvchi/umumiy';
import { BugunKorinish, BrigadaKorinish, TexnikaKorinish, KirishKorinish, IjroKorinish, EslatmaKorinish, HaftaKorinish } from './korinishlar';
import { BugunYozuvlar, BrigadaYozuvlar } from './maydon-yozuv';
import { GeodezistKorinish } from './sifat-korinish';
import { TopshirishKorinish } from './TopshirishKorinish';

const SifatRejaKorinish = lazy(() => import('./SifatRejaKorinish').then((m) => ({ default: m.SifatRejaKorinish })));
const IshJurnali = lazy(() => import('../zakazchik/IshJurnali').then((m) => ({ default: m.IshJurnali })));

export const MAYDON_TABLAR = [
  { kod: 'bugun', nom: 'Bugun' },
  { kod: 'brigada', nom: 'Brigada hisoboti' },
  { kod: 'texnika', nom: 'Texnika jurnali' },
  { kod: 'kirish', nom: 'Kirish nazorati' },
  { kod: 'ijro', nom: 'Ijro hujjatlari' },
  { kod: 'reja', nom: 'Sifat rejasi' },
  { kod: 'topshirish', nom: 'Ijro reestri va topshirish' },
  { kod: 'jurnal', nom: 'Ish jurnallari' },
  { kod: 'geodezist', nom: 'Geodezist' },
  { kod: 'eslatma', nom: 'Remark va predpisaniya' },
  { kod: 'hafta', nom: 'Haftalik xulosa' },
] as const;
export type MaydonTab = typeof MAYDON_TABLAR[number]['kod'];
const tabMi = (x: string | null): x is MaydonTab => MAYDON_TABLAR.some((m) => m.kod === x);
/** Davr talab qiladigan tablar (kun emas). */
const DAVRLI: ReadonlySet<MaydonTab> = new Set(['texnika', 'kirish']);
const KUNLI: ReadonlySet<MaydonTab> = new Set(['brigada']);

export function Tanlov({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-2">{children}</div>;
}
const inp = 'mt-1 block min-h-[40px] w-full rounded border border-border bg-transparent px-2 text-[14px]';

export default function QurilishMaydoni() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const [qs, setQs] = useSearchParams();
  const tab: MaydonTab = tabMi(qs.get('tab')) ? (qs.get('tab') as MaydonTab) : 'bugun';
  const setTab = (k: MaydonTab) => { const n = new URLSearchParams(qs); n.set('tab', k); setQs(n, { replace: true }); };
  const bugun = bugunToshkent();
  /* Boshqa sahifalar bilan umumiy kesh: ro'yxat qayta so'ralmaydi (ochilishdagi kutish shundan edi). */
  const royxat = useKorinadiganObyektlar(kompaniyaId);
  /* Hook har renderda yangi massiv beradi — ro'yxat faqat mazmuni o'zgarganda yangilanadi. */
  const royxatKaliti = royxat.yuklanmoqda ? null : JSON.stringify(royxat.obyektlar);
  const obyektlar = useMemo(() => (royxatKaliti == null ? null : (JSON.parse(royxatKaliti) as typeof royxat.obyektlar)), [royxatKaliti]);
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [obyektManba, setObyektManba] = useState<'ish_joyi' | 'yagona' | 'tanlandi' | null>(null);
  const [globalId] = useGlobalObyektId();
  const [kun, setKun] = useState(bugun);
  const [dan, setDan] = useState(kunQosh(bugun, -6));
  const [gacha, setGacha] = useState(bugun);
  const [haftaBosh, setHaftaBosh] = useState(haftaOraligi(bugun).dan);

  // «Bir marta kiritish»: obyekt ish joyidan (global tanlov) yoki yagona obyektdan o'zi tanlanadi; faqat «O'zgartirish».
  useEffect(() => {
    if (obyektId != null || !obyektlar?.length) return;
    const havoladan = Number(qs.get('obyekt'));
    if (obyektlar.some((o) => o.id === havoladan)) { setObyektId(havoladan); setObyektManba('tanlandi'); }
    else if (globalId != null && obyektlar.some((o) => o.id === globalId)) { setObyektId(globalId); setObyektManba('ish_joyi'); }
    else if (obyektlar.length === 1) { setObyektId(obyektlar[0].id); setObyektManba('yagona'); }
  }, [globalId, obyektlar, obyektId, qs]);

  const tanlangan = obyektlar?.find((o) => o.id === obyektId) ?? null;
  const obyektNom = tanlangan?.nom ?? null;
  if (!kompaniyaId) return <KompaniyaKerak nima="Qurilish maydoni" />;
  const hafta = { dan: haftaBosh, gacha: kunQosh(haftaBosh, 6) };
  const davrXato = !(dan <= gacha) || (Date.parse(gacha) - Date.parse(dan)) / 86_400_000 > 61;

  return (
    <Sahifa sarlavha="Qurilish maydoni" tavsif="Prorab, master va rahbar uchun: bugungi ishlar, brigada, texnika, kelgan materiallar, ijro hujjatlari va remarklar — tizimdagi yozuvlardan, qayta kiritmasdan.">
      <div className="flex flex-col gap-3 p-3 md:p-4" data-testid="maydon">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t('Qurilish maydoni bo‘limlari')}>
          {MAYDON_TABLAR.map((m) => (
            <button key={m.kod} type="button" role="tab" aria-selected={tab === m.kod} className={`fz-chip min-h-[44px] shrink-0 sm:min-h-0 ${tab === m.kod ? 'fz-chip--accent' : ''}`} onClick={() => setTab(m.kod)} data-testid={`maydon-tab-${m.kod}`}>{t(m.nom)}</button>
          ))}
        </div>
        <Tanlov>
          <label className="min-w-[200px] flex-1 text-[12px] text-text-dim">{t('Obyekt')}
            <select className={inp} value={obyektId ?? ''} onChange={(e) => { setObyektId(e.target.value ? Number(e.target.value) : null); setObyektManba('tanlandi'); }} aria-label={t('Obyekt')}>
              <option value="">{obyektlar == null ? t('Yuklanmoqda…') : t('Obyektni tanlang')}</option>
              {(obyektlar ?? []).map((o) => <option key={o.id} value={o.id}>{o.manba === 'ulashilgan' ? `${o.nom} — ${t(o.rol ? rolNomi(o.rol) : 'Ulashilgan')}` : o.nom}</option>)}
            </select>
            {obyektManba && obyektManba !== 'tanlandi' && <span className="mt-0.5 block text-[11px] text-text-mute" data-testid="obyekt-manba">{obyektManba === 'ish_joyi' ? t('Manba: joriy ish joyingiz (tepada tanlangan obyekt)') : t('Manba: kompaniyada yagona obyekt')}</span>}
          </label>
          {KUNLI.has(tab) && <label className="w-[160px] text-[12px] text-text-dim">{t('Kun')}<input type="date" className={inp} value={kun} max={bugun} onChange={(e) => e.target.value && setKun(e.target.value)} /></label>}
          {DAVRLI.has(tab) && (
            <>
              <label className="w-[150px] text-[12px] text-text-dim">{t('Davr: dan')}<input type="date" className={inp} value={dan} onChange={(e) => e.target.value && setDan(e.target.value)} /></label>
              <label className="w-[150px] text-[12px] text-text-dim">{t('gacha')}<input type="date" className={inp} value={gacha} onChange={(e) => e.target.value && setGacha(e.target.value)} /></label>
            </>
          )}
          {tab === 'hafta' && (
            <div className="flex items-center gap-1 text-[13px]">
              <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" onClick={() => setHaftaBosh(kunQosh(haftaBosh, -7))} aria-label={t('Oldingi hafta')}>‹</button>
              <span className="px-1" data-testid="hafta-oraligi">{hafta.dan} — {hafta.gacha}</span>
              <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" disabled={kunQosh(haftaBosh, 7) > bugun} onClick={() => setHaftaBosh(kunQosh(haftaBosh, 7))} aria-label={t('Keyingi hafta')}>›</button>
            </div>
          )}
        </Tanlov>
        {DAVRLI.has(tab) && davrXato && <div className="text-[13px] text-danger" role="alert">{t('Davr noto‘g‘ri: boshlanish tugashdan oldin va 62 kundan oshmasligi kerak.')}</div>}
        {obyektlar != null && obyektlar.length === 0 && <div className="text-[13px] text-text-mute">{t('Obyekt topilmadi.')} <Link className="underline" to="/admin/obyektlar">{t('Obyektlar')}</Link></div>}
        {(obyektId == null || obyektNom == null) && (obyektlar?.length ?? 0) > 0 && <div className="text-[13px] text-text-mute">{t('Obyektni tanlang')}</div>}
        {obyektId != null && obyektNom != null && (
          <FaqatOqishKontekst.Provider value={!!tanlangan?.faqatOqish}>
          <div role="tabpanel" aria-label={t(MAYDON_TABLAR.find((m) => m.kod === tab)!.nom)}>
            {tab === 'bugun' && <div className="flex flex-col gap-3">{tanlangan?.faqatOqish
              ? <p className="m-0 text-[13px] text-text-dim" role="status">{t('Bu obyekt sizga ulashilgan — faqat ko‘rish.')}</p>
              : <><ProrabBugun kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} bugun={bugun} /><BugunYozuvlar kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} /></>}<BugunKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} /></div>}
            {tanlangan?.faqatOqish && tab !== 'bugun' && <p className="mb-2 mt-0 text-[13px] text-text-dim" role="status">{t('Bu obyekt sizga ulashilgan — faqat ko‘rish.')}</p>}
            {tab === 'brigada' && <div className="flex flex-col gap-3">{!tanlangan?.faqatOqish && <BrigadaYozuvlar kompaniyaId={kompaniyaId} obyektId={obyektId} kun={kun} />}<BrigadaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} kun={kun} /></div>}
            {tab === 'texnika' && !davrXato && <TexnikaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} dan={dan} gacha={gacha} />}
            {tab === 'kirish' && !davrXato && <KirishKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} dan={dan} gacha={gacha} />}
            {tab === 'ijro' && <IjroKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} />}
            {tab === 'reja' && <Suspense fallback={<div className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</div>}><SifatRejaKorinish key={obyektId} kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} tashkilot={joriy?.nom} bugun={bugun} /></Suspense>}
            {tab === 'topshirish' && <TopshirishKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} pudratchi={joriy?.nom} />}
            {tab === 'jurnal' && <Suspense fallback={<div className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</div>}><IshJurnali key={obyektId} kompaniyaId={kompaniyaId} kompaniyaNom={joriy?.nom ?? null} obyekt={obyektId} /></Suspense>}
            {tab === 'geodezist' &&<GeodezistKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} bugun={bugun} />}
            {tab === 'eslatma' && <EslatmaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} />}
            {tab === 'hafta' && <HaftaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} dan={hafta.dan} gacha={hafta.gacha} bugun={bugun} />}
          </div>
          </FaqatOqishKontekst.Provider>
        )}
      </div>
    </Sahifa>
  );
}
