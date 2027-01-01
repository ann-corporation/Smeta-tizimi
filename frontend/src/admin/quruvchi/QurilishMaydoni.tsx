/**
 * QurilishMaydoni.tsx — /admin/maydon: quruvchi (bosh pudratchi / subpudratchi) tomonining kundalik maydon ekrani. 8 ko'rinish, hammasi
 * MAVJUD yozuvlardan quriladi (yangi kiritish yo'q — «bir marta kiritish»): Bugun, Brigada, Texnika, Kirish nazorati, Ijro to'liqligi, Sifat rejasi (PPR va nazorat nuqtalari), Geodezist (navbat + akt),
 * Remarklar, Hafta. Har ko'rinish o'z manbasini ko'rsatadi; o'qilmagan manba — «ma'lumot yo'q» (sabab bilan), 0 emas. Pul yo'q.
 * Telefon: 390 px — tablar gorizontal aylanadi, jadval o'rniga kartalar.
 * Kiritish (20270212014100, maydon-yozuv.tsx): Bugun — to'xtalish, master talabnomasi, buyurtmachiga kunlik hisobot; Brigada — obyekt
 * tabeli, brigada tarkibi, naryad imzosi. Server yangilanmagan bo'lsa shakllar o'rniga sabab ko'rinadi, ko'rinishlar avvalgidek.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { useKorinadiganObyektlar, type KorinadiganObyekt } from '../../qobiq/korinadiganObyektlar';
import { moliyachiRolimi } from '../../api/t2-moliyachi';
import { buyurtmachiRolimi, nazoratRolimi, rolNomi } from '../../qobiq/tomon/ulashilgan';
import { oxirgiObyektOl, oxirgiObyektYoz } from '../../umumiy/kontekst/oxirgiObyekt';
import { keshOqi, keshYoz } from '../../lib/usta/navbat';
import { NavbatHolati } from './NavbatHolati';
import { FaqatOqishKontekst } from '../../umumiy/kontekst/FaqatOqish';
import { ProrabBugun } from './ProrabBugun';
import { bugunToshkent } from '../../lib/aosr-sana';
import { t } from '../../i18n/til';
import { haftaOraligi, kunQosh } from '../../lib/quruvchi/umumiy';
import { BugunKorinish, BrigadaKorinish, TexnikaKorinish, KirishKorinish, IjroKorinish, EslatmaKorinish, HaftaKorinish } from './korinishlar';
import { BugunYozuvlar, BrigadaYozuvlar } from './maydon-yozuv';
import { GeodezistOlchovlari } from './geodezist-ofis';
import { GeodezistKorinish } from './sifat-korinish';
import { TopshirishKorinish } from './TopshirishKorinish';
import { useYolOchiq } from '../../umumiy/kontekst/yolOchiq';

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

/** Buyurtmachi, nazorat, bank va investorda brigada, texnika, tabel va ijro yozuvi bo'lmaydi: bo'limlar ularga «0» yoki ruxsat xatosi ko'rsatardi, ya'ni yolg'on «ish yo'q». */
const KUZATUVCHI_TABLARI: ReadonlySet<MaydonTab> = new Set(['bugun', 'eslatma']);
const kuzatuvchimi = (o: KorinadiganObyekt | null): boolean => { const rol = o?.rol ?? null; return !!o?.faqatOqish && (buyurtmachiRolimi(rol) || nazoratRolimi(rol) || moliyachiRolimi(rol)); };

/** Ulashilgan obyektda «Bugun»: reja, zayavka va tabel pudratchining ichki yozuvi, hamkorga ochilmaydi. Ruxsat xatolari o'rniga nima qila olishi va qayerdan ko'rishi aytiladi. */
function UlashilganMaydon({ o, tabga }: { o: KorinadiganObyekt; tabga: (k: MaydonTab) => void }) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border p-3" data-testid="maydon-ulashilgan">
      <p className="m-0 text-[13px]" role="status">{t('Bu obyekt sizga ulashilgan — faqat ko‘rish.')} {t('Kunlik reja, material va tabel pudratchining ichki yozuvi. Sizga ochilgan ma’lumotlar obyekt sahifasida.')}</p>
      <div className="flex flex-wrap gap-2">
        {o.aloqaId != null && <Link className="fz-btn fz-btn--primary min-h-[44px]" to={`/admin/zakazchik/obyekt/${o.aloqaId}/${o.id}`}>{t('Obyekt sahifasi')}</Link>}
        {nazoratRolimi(o.rol) && o.aloqaId != null && <Link className="fz-btn min-h-[44px]" to={`/admin/nazorat/tekshiruv?aloqa=${o.aloqaId}&obyekt=${o.id}`}>{t('Yangi tekshiruv')}</Link>}
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => tabga('eslatma')}>{t('Remark va predpisaniya')}</button>
      </div>
    </section>
  );
}

export default function QurilishMaydoni() {
  const { joriy, foydalanuvchi, superadmin } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const uid = foydalanuvchi?.id ?? null;
  const [qs, setQs] = useSearchParams();
  const urlTab: MaydonTab = tabMi(qs.get('tab')) ? (qs.get('tab') as MaydonTab) : 'bugun';
  const setTab = (k: MaydonTab) => { const n = new URLSearchParams(qs); n.set('tab', k); setQs(n, { replace: true }); };
  const bugun = bugunToshkent(); const yolOchiq = useYolOchiq();
  /* Boshqa sahifalar bilan umumiy kesh: ro'yxat qayta so'ralmaydi (ochilishdagi kutish shundan edi). */
  const royxat = useKorinadiganObyektlar(kompaniyaId);
  /* Hook har renderda yangi massiv beradi — ro'yxat faqat mazmuni o'zgarganda yangilanadi. */
  const royxatKaliti = royxat.yuklanmoqda ? null : JSON.stringify(royxat.obyektlar);
  const [saqlangan, setSaqlangan] = useState<KorinadiganObyekt[] | null>(null);
  const oqilgan = useMemo(() => (royxatKaliti == null ? null : (JSON.parse(royxatKaliti) as KorinadiganObyekt[])), [royxatKaliti]);
  /* Aloqasiz ochilganda ro'yxat bo'sh keladi: shu odam shu kompaniyada oxirgi ko'rgan obyektlar (faqat nom va belgi) ishlatiladi. */
  const uzildi = !!royxat.ozXato && oqilgan?.length === 0;
  useEffect(() => {
    if (kompaniyaId == null || uid == null) return;
    const kalit = `maydon-obyektlar:${kompaniyaId}:${uid}`;
    if (oqilgan?.length) { void keshYoz(kalit, oqilgan); return; }
    let tirik = true;
    if (uzildi) void keshOqi<KorinadiganObyekt[]>(kalit).then((x) => { if (tirik) setSaqlangan(x); });
    return () => { tirik = false; };
  }, [kompaniyaId, uid, oqilgan, uzildi]);
  const obyektlar = uzildi && saqlangan?.length ? saqlangan : oqilgan;
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [obyektManba, setObyektManba] = useState<'ish_joyi' | 'oxirgi' | 'yagona' | 'tanlandi' | null>(null);
  const [yangilik, setYangilik] = useState(0);
  const [globalId] = useGlobalObyektId();
  const havolaKuni = qs.get('kun');
  const [kun, setKun] = useState(bugun);
  /* Havola aniq kunni ochsin (ishchi «bu kun noto'g'ri» degan tabel). */
  useEffect(() => { if (havolaKuni && /^\d{4}-\d\d-\d\d$/.test(havolaKuni) && havolaKuni <= bugun) setKun(havolaKuni); }, [havolaKuni, bugun]);
  const [dan, setDan] = useState(kunQosh(bugun, -6));
  const [gacha, setGacha] = useState(bugun);
  const [haftaBosh, setHaftaBosh] = useState(haftaOraligi(bugun).dan);

  // «Bir marta kiritish»: havola > tepada tanlangan obyekt > shu odam shu kompaniyada oxirgi ishlagani > yagona. Faqat birinchi marta so'raladi.
  const havolaId = Number(qs.get('obyekt'));
  useEffect(() => { setObyektId(null); setObyektManba(null); }, [kompaniyaId]);
  useEffect(() => {
    if (obyektlar?.some((o) => o.id === havolaId)) { setObyektId(havolaId); setObyektManba('tanlandi'); }
  }, [havolaId, obyektlar]);
  useEffect(() => {
    if (obyektId != null || !obyektlar?.length || obyektlar.some((o) => o.id === havolaId)) return;
    const oxirgi = oxirgiObyektOl(kompaniyaId)?.objectId ?? null;
    if (globalId != null && obyektlar.some((o) => o.id === globalId)) { setObyektId(globalId); setObyektManba('ish_joyi'); }
    else if (oxirgi != null && obyektlar.some((o) => o.id === oxirgi)) { setObyektId(oxirgi); setObyektManba('oxirgi'); }
    else if (obyektlar.length === 1) { setObyektId(obyektlar[0].id); setObyektManba('yagona'); }
  }, [globalId, obyektlar, obyektId, havolaId, kompaniyaId]);
  /* Eslab qolish faqat odamning o'z tanlovidan (yoki havoladan): taklif qilingan obyekt eslanmaydi. */
  useEffect(() => {
    if (kompaniyaId == null || obyektId == null || obyektManba !== 'tanlandi') return;
    const e = oxirgiObyektOl(kompaniyaId);
    if (e?.objectId !== obyektId) oxirgiObyektYoz(kompaniyaId, obyektId, null);
  }, [kompaniyaId, obyektId, obyektManba]);
  const obyektTanla = (id: number | null) => {
    setObyektId(id); setObyektManba(id == null ? null : 'tanlandi');
    const n = new URLSearchParams(qs); if (id == null) n.delete('obyekt'); else n.set('obyekt', String(id)); setQs(n, { replace: true });
  };
  const tanlangan = obyektlar?.find((o) => o.id === obyektId) ?? null;
  const tablar = kuzatuvchimi(tanlangan) ? MAYDON_TABLAR.filter((m) => KUZATUVCHI_TABLARI.has(m.kod)) : MAYDON_TABLAR;
  const tab: MaydonTab = tablar.some((m) => m.kod === urlTab) ? urlTab : 'bugun';
  /* 390 px: havola bilan ochilgan bo'lim tugmasi tasmadan tashqarida qolmasin. */
  const tasma = useRef<HTMLDivElement | null>(null);
  useEffect(() => { tasma.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [tab]);

  const obyektNom = tanlangan?.nom ?? null;
  if (!kompaniyaId) return <KompaniyaKerak nima="Qurilish maydoni" />;
  const hafta = { dan: haftaBosh, gacha: kunQosh(haftaBosh, 6) };
  const davrXato = !(dan <= gacha) || (Date.parse(gacha) - Date.parse(dan)) / 86_400_000 > 61;

  return (
    <Sahifa sarlavha="Qurilish maydoni" tavsif="Prorab, master va rahbar uchun: bugungi ishlar, brigada, texnika, kelgan materiallar, ijro hujjatlari va remarklar — tizimdagi yozuvlardan, qayta kiritmasdan.">
      <div className="flex flex-col gap-3 p-3 md:p-4" data-testid="maydon">
        <div ref={tasma} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t('Qurilish maydoni bo‘limlari')}>
          {tablar.map((m) => (
            <button key={m.kod} type="button" role="tab" aria-selected={tab === m.kod} className={`fz-chip min-h-[44px] shrink-0 sm:min-h-0 ${tab === m.kod ? 'fz-chip--accent' : ''}`} onClick={() => setTab(m.kod)} data-testid={`maydon-tab-${m.kod}`}>{t(m.nom)}</button>
          ))}
        </div>
        <Tanlov>
          <label className="min-w-[200px] flex-1 text-[12px] text-text-dim">{t('Obyekt')}
            <select className={inp} value={obyektId ?? ''} onChange={(e) => obyektTanla(e.target.value ? Number(e.target.value) : null)} aria-label={t('Obyekt')}>
              <option value="">{obyektlar == null ? t('Yuklanmoqda…') : t('Obyektni tanlang')}</option>
              {(obyektlar ?? []).map((o) => <option key={o.id} value={o.id}>{o.manba === 'ulashilgan' ? `${o.nom} — ${t(o.rol ? rolNomi(o.rol) : 'Ulashilgan')}` : o.nom}</option>)}
            </select>
            {obyektManba && obyektManba !== 'tanlandi' && <span className="mt-0.5 block text-[11px] text-text-mute" data-testid="obyekt-manba">{obyektManba === 'ish_joyi' ? t('Manba: joriy ish joyingiz (tepada tanlangan obyekt)') : obyektManba === 'oxirgi' ? t('Oxirgi marta shu obyektda ishlagansiz') : t('Manba: kompaniyada yagona obyekt')}</span>}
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
        {(tab === 'bugun' || tab === 'brigada') && <NavbatHolati kompaniyaId={kompaniyaId} uid={uid} faktYoza={!!superadmin || !!joriy?.permissions?.includes('fakt.write')} ketdi={() => setYangilik((x) => x + 1)} />}
        {DAVRLI.has(tab) && davrXato && <div className="text-[13px] text-danger" role="alert">{t('Davr noto‘g‘ri: boshlanish tugashdan oldin va 62 kundan oshmasligi kerak.')}</div>}
        {obyektlar != null && obyektlar.length === 0 && <div className="text-[13px] text-text-mute">{t('Obyekt topilmadi.')} {yolOchiq('/admin/obyektlar') ? <Link className="underline" to="/admin/obyektlar">{t('Obyektlar')}</Link> : t('Sizni obyektga biriktirishni rahbaringizdan so‘rang.')}</div>}
        {(obyektId == null || obyektNom == null) && (obyektlar?.length ?? 0) > 0 && <div className="text-[13px] text-text-mute">{t('Obyektni tanlang')}</div>}
        {obyektId != null && obyektNom != null && (
          <FaqatOqishKontekst.Provider value={!!tanlangan?.faqatOqish}>
          <div role="tabpanel" aria-label={t(MAYDON_TABLAR.find((m) => m.kod === tab)!.nom)}>
            {tab === 'bugun' && tanlangan?.faqatOqish && <UlashilganMaydon o={tanlangan} tabga={setTab} />}
            {tab === 'bugun' && !tanlangan?.faqatOqish && <div className="flex flex-col gap-3"><ProrabBugun kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} bugun={bugun} yangilik={yangilik} /><BugunYozuvlar kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} yangilik={yangilik} /><BugunKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} /></div>}
            {tanlangan?.faqatOqish && tab !== 'bugun' && <p className="mb-2 mt-0 text-[13px] text-text-dim" role="status">{t('Bu obyekt sizga ulashilgan — faqat ko‘rish.')}</p>}
            {tab === 'brigada' && <div className="flex flex-col gap-3">{!tanlangan?.faqatOqish && <BrigadaYozuvlar kompaniyaId={kompaniyaId} obyektId={obyektId} kun={kun} />}<BrigadaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} kun={kun} /></div>}
            {tab === 'texnika' && !davrXato && <TexnikaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} dan={dan} gacha={gacha} />}
            {tab === 'kirish' && !davrXato && <KirishKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} dan={dan} gacha={gacha} />}
            {tab === 'ijro' && <IjroKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} />}
            {tab === 'reja' && <Suspense fallback={<div className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</div>}><SifatRejaKorinish key={obyektId} kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} tashkilot={joriy?.nom} bugun={bugun} /></Suspense>}
            {tab === 'topshirish' && <TopshirishKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} pudratchi={joriy?.nom} />}
            {tab === 'jurnal' && <Suspense fallback={<div className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</div>}><IshJurnali key={obyektId} kompaniyaId={kompaniyaId} kompaniyaNom={joriy?.nom ?? null} obyekt={obyektId} /></Suspense>}
            {tab === 'geodezist' && <div className="flex flex-col gap-3"><GeodezistKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} bugun={bugun} /><GeodezistOlchovlari kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} /></div>}
            {tab === 'eslatma' && <EslatmaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} />}
            {tab === 'hafta' && <HaftaKorinish kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} dan={hafta.dan} gacha={hafta.gacha} bugun={bugun} />}
          </div>
          </FaqatOqishKontekst.Provider>
        )}
      </div>
    </Sahifa>
  );
}
