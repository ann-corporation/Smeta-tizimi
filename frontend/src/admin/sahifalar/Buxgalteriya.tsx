import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, ChevronDown, ChevronUp, RefreshCw, ShoppingCart } from 'lucide-react';
import { Link, useInRouterContext, useSearchParams } from 'react-router-dom';
import { t } from '../../i18n/til';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { yangiOperationId } from '../../api/supabase';
import { xaridNavbatOl } from '../../api/t2-xarid';
import { buxAvto, buxBoshlash, buxHolatOl, buxXato, type AvtoNatija, type BuxHolat } from '../../api/t2-bux-hisob';
import { HisobKitob } from '../buxgalteriya/HisobKitob';
import { Bank } from '../buxgalteriya/Bank';
import { Osv } from '../buxgalteriya/Osv';
import { Nds } from '../buxgalteriya/Nds';
import { Jurnal } from '../buxgalteriya/Jurnal';
import { Sozlama } from '../buxgalteriya/Sozlama';
import { Kartochka } from '../buxgalteriya/Kartochka';
import { Hisobot } from '../buxgalteriya/Hisobot';
import { Saldo } from '../buxgalteriya/Saldo';
import { Tannarx } from '../buxgalteriya/Tannarx';
import { AsosiyVositalar } from '../buxgalteriya/AsosiyVositalar';
import { SverkaTomon } from '../buxgalteriya/SverkaTomon';
import { MatSverka } from '../buxgalteriya/MatSverka';
import { UstamaTaqsimot } from '../buxgalteriya/UstamaTaqsimot';
import { ObyektFoyda } from '../buxgalteriya/ObyektFoyda';
import { KompaniyaFoyda } from '../buxgalteriya/KompaniyaFoyda';
import { BankAniq } from '../buxgalteriya/BankAniq';
import { Eksport } from '../buxgalteriya/Eksport';
import { Kassa } from '../buxgalteriya/Kassa';
import { Hisobdorlar } from '../buxgalteriya/Hisobdorlar';
import { IshHaqi } from '../buxgalteriya/IshHaqi';
import { TekshiruvOldi } from '../buxgalteriya/TekshiruvOldi';
import { BankOgoh } from '../buxgalteriya/BankMosligi';
import { OyYopish } from '../buxgalteriya/OyYopish';
import { useYordamchiSahifaAmallari } from '../../lib/yordamchi/sahifa-amal-store';
import { Izoh, XatoQator } from '../buxgalteriya/umumiy';
import MijozSverkaHavolasi from '../zakazchik/MijozSverkaHavolasi';
import { bugun, bugunOyBoshi, chorakBoshi, kirit, yilBoshi, type Davr } from '../buxgalteriya/yordamchi';

type Tab = 'tekshiruv' | 'hisobkitob' | 'bank' | 'osv' | 'kartochka' | 'nds' | 'jurnal' | 'reja' | 'qoida' | 'davr' | 'hisobot' | 'saldo' | 'tannarx' | 'sverka' | 'bankaniq' | 'kassa' | 'hisobdor' | 'os' | 'matsverka' | 'ustama' | 'ishhaqi' | 'obyektfoyda' | 'kompaniyafoyda' | 'eksport' | 'oyyopish';
const TABLAR: Array<[Tab, () => string, () => string]> = [
  ['hisobkitob', () => t('Kontragent bilan hisob-kitob'), () => t('Kim bizga qarz, biz kimga qarz — hujjatlargacha, akt-sverka bilan.')],
  ['bank', () => t('Bank va kassa'), () => t('To‘lovlar va bank ko‘chirmasini yuklash.')],
  ['tekshiruv', () => t('Tekshiruv oldi'), () => t('Soliq tekshiruvidan oldin: manfiy qoldiq, teskari hisoblar, QQSsiz xarid, ish haqi, kontragentsiz yozuvlar.')],
  ['osv', () => t('Oborot-saldo'), () => t('Davr uchun hamma hisoblar: boshlang‘ich saldo, oborot, oxirgi saldo.')],
  ['nds', () => t('QQS reyestri'), () => t('Sotuv va xarid bo‘yicha QQS.')],
  ['kartochka', () => t('Hisob kartochkasi'), () => t('Bitta hisob bo‘yicha hamma provodka va yuruvchi saldo (карточка счёта).')],
  ['jurnal', () => t('Provodkalar jurnali'), () => t('Barcha provodkalar (журнал проводок). Hujjatga o‘tish, qo‘lda provodka va storno.')],
  ['reja', () => t('Hisoblar rejasi'), () => t('Hisoblar ro‘yxati (план счетов) va buxgalter tasdig‘i holati.')],
  ['qoida', () => t('Qoidalar'), () => t('Qaysi hujjat qaysi hisoblarga yoziladi (правила проводок); tomon shabloni.')],
  ['bankaniq', () => t('Bank: aniqlash'), () => t('Bank ko‘chirmasi qatorlari: taklif, bir bosishda qabul, aniqlanmaganlar navbati (выписка банка).')],
  ['ishhaqi', () => t('Ish haqi'), () => t('Ish haqi to‘lovi, avans va zachet, ushlab qolish, obyektlarga taqsimlash (зарплата).')],
  ['kassa', () => t('Kassa'), () => t('Kassa orderlari (ПКО/РКО), kunlik kassa kitobi, chop etish (касса).')],
  ['hisobdor', () => t('Xodimdagi naqd pul'), () => t('Xodimga berilgan naqd pul, chek bilan avans hisoboti, qaytim va kimda qancha qolgani (подотчёт).')],
  ['sverka', () => t('Akt sverki (tomonlar)'), () => t('Ikki kompaniya o‘rtasida akt sverki: ikkala daftardan, qator-ma‘qator farq (акт сверки).')],
  ['hisobot', () => t('Forma № 1 / № 2'), () => t('Forma № 1 (balans) va Forma № 2 (moliyaviy natijalar) jurnaldan; Excel.')],
  ['tannarx', () => t('Tannarx'), () => t('Obyekt xarajatini sotilgan tannarxga o‘tkazish: ko‘rik, yozish, bekor (себестоимость).')],
  ['os', () => t('Asosiy vositalar'), () => t('Asosiy vositalar reestri (0100/0200) va oylik amortizatsiya: ko‘rik, yozish (основные средства, амортизация).')],
  ['matsverka', () => t('MAT sverka'), () => t('Material tannarxi ikki manbadan: buxgalteriya (A) va ombor prixodi (B), farq bilan; obyekt → material → hujjat.')],
  ['ustama', () => t('Ustama taqsimoti'), () => t('Ustama (накладные, 2510) xarajatini obyektlarga taqsimlash va tannarxni (9110) ulushli yopish: avval ko‘rik, keyin tasdiqlash.')],
  ['kompaniyafoyda', () => t('Kompaniya foydasi'), () => t('Butun kompaniya foyda/zarari obyektlar bo‘yicha va jami (daftardan), F-3/F-2 bilan tiyinigacha tenglik; natija bir marta hisoblanib saqlanadi.')],
  ['obyektfoyda', () => t('Obyekt foydasi'), () => t('Obyekt foyda/zarari daftardan: daromad, xarajat elementlari, MAT ikki manbadan (A va B) — foyda A va foyda B yonma-yon.')],
  ['eksport', () => t('Eksport'), () => t('Bank to‘lov topshiriqlari, 1C va QQS reestrlari uchun fayllar: davr, ko‘rik, sverka (выгрузка).')],
  ['saldo', () => t('Boshlang‘ich qoldiq'), () => t('1C dan o‘tish: ОСВ eksportini yuklash, ko‘rik, bitta partiya bilan yozish (начальные остатки).')],
  ['oyyopish', () => t('Oyni yopish'), () => t('Oy yopish ustasi: nima yetishmaydi, tizim nima qila oladi, tayyor hisobotlar.')],
  ['davr', () => t('Davrni yopish'), () => t('Oyni yopish va yopiq oyga yozishni bloklash (закрытие периода).')],
];
/** Har kungi ish (egasi 2026-12-13: «sodda va aniq»): qolgan bo'limlar «Yana» ichida, kerak bo'lganda ochiladi. */
const HAR_KUNGI: ReadonlySet<Tab> = new Set<Tab>(['hisobkitob', 'bank', 'kassa', 'hisobdor', 'ishhaqi', 'nds', 'osv', 'tekshiruv', 'oyyopish']);

/** Bo'lim, davr va hisob filtri manzil satrida turadi: «Orqaga» aynan o'sha ko'rinishga qaytaradi. */
type ManzilProps = { sp: URLSearchParams; yozManzil: (o: Record<string, string>, almashtir: boolean) => void };
function ManzilliSahifa() {
  const [sp, setSp] = useSearchParams();
  return <Sahifasi sp={sp} yozManzil={(o, almashtir) => setSp((old) => qoshib(old, o), { replace: almashtir })} />;
}
function ManzilsizSahifa() {
  const [sp, setSp] = useState(() => new URLSearchParams());
  return <Sahifasi sp={sp} yozManzil={(o) => setSp((old) => qoshib(old, o))} />;
}
function qoshib(old: URLSearchParams, o: Record<string, string>) {
  const n = new URLSearchParams(old);
  for (const [k, v] of Object.entries(o)) if (v) n.set(k, v); else n.delete(k);
  return n;
}
const SANA = /^\d{4}-\d{2}-\d{2}$/;

export function Buxgalteriya() {
  return useInRouterContext() ? <ManzilliSahifa /> : <ManzilsizSahifa />;
}

function Sahifasi({ sp, yozManzil }: ManzilProps) {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const perm = (joriy as { permissions?: string[] } | null | undefined)?.permissions;
  const yozadi = perm ? perm.includes('accounting.write') || perm.includes('financial.write') : true;
  const tasdiqlaydi = perm ? perm.includes('accounting.approve') : true;

  const [holat, setHolat] = useState<BuxHolat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  /* «Asboblar» → «Akt-sverka» havolasi: ?bolim=sverka. */
  const tabParam = sp.get('tab') ?? (sp.get('bolim') === 'sverka' ? 'sverka' : null);
  const tab: Tab = TABLAR.find(([k]) => k === tabParam)?.[0] ?? 'hisobkitob';
  const sana = (k: string, sukut: string) => { const v = sp.get(k); return v && SANA.test(v) ? v : sukut; };
  const davr: Davr = { dan: sana('dan', bugunOyBoshi()), gacha: sana('gacha', bugun()) };
  const jurnalHisob = sp.get('hisob') ?? '';
  /* Bo'lim almashishi — tarixga yangi qadam; davr va filtr o'zgarishi — joriy qadam ichida. */
  const otish = (k: Tab, hisob?: string) => yozManzil({ tab: k, ...(hisob === undefined ? {} : { hisob }) }, false);
  const setTab = (k: Tab) => otish(k);
  const setJurnalHisob = (h: string) => yozManzil({ hisob: h }, true);
  const setDavr = (d: Davr) => yozManzil({ dan: d.dan, gacha: d.gacha }, true);
  const [versiya, setVersiya] = useState(0);
  const [kutmoqda, setKutmoqda] = useState<AvtoNatija | null>(null);
  const [band, setBand] = useState(false);
  const boshOp = useRef(yangiOperationId());
  const [yana, setYana] = useState(false);
  const [tolashSoni, setTolashSoni] = useState(0);

  /** Xarid navbatidagi «to'lash kerak» soni — buxgalterning birinchi qadami (xarid sahifasida bajariladi). */
  useEffect(() => {
    if (!kid || !yozadi) { setTolashSoni(0); return; }
    let tirik = true;
    void xaridNavbatOl(kid).then((r) => { if (tirik) setTolashSoni(r.ok && r.natija.imkon.tolov ? r.natija.jami.tolash : 0); }).catch(() => { if (tirik) setTolashSoni(0); });
    return () => { tirik = false; };
  }, [kid, yozadi, versiya]);

  const yukla = useCallback(async () => {
    if (!kid) return;
    const r = await buxHolatOl(kid);
    if (r.ok) { setHolat(r.natija); setXato(null); } else setXato(r.error);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);

  /** Hujjatlardan nechta yangi provodka chiqishini oldindan ko'rsatadi (hech narsa yozilmaydi). */
  const oldindan = useCallback(async () => {
    if (!kid || !holat?.boshlangan) return;
    const r = await buxAvto(kid, true, yangiOperationId());
    if (r.ok) setKutmoqda(r); else setKutmoqda(null);
  }, [kid, holat?.boshlangan]);
  useEffect(() => { void oldindan(); }, [oldindan, versiya]);

  const ozgardi = useCallback(() => { setVersiya((v) => v + 1); void yukla(); }, [yukla]);

  /** Jarvis (yagona yordamchi): «oborotka», «60 schyot kartochkasi», «provodkalar» — kerakli bo'limni ochadi. */
  useYordamchiSahifaAmallari(holat?.boshlangan ? [
    { id: 'bux_osv', nom: t('Oborot-saldo vedomostni ochish'), kalitlar: ['oborotka', 'oborot saldo', 'оборотка', 'осв', 'trial balance'], run: () => setTab('osv') },
    { id: 'bux_kartochka_60', nom: t('60-hisob (6010) kartochkasi'), kalitlar: ['60 schyot kartochkasi', '60 hisob kartochkasi', 'карточка 60', 'карточка счета 60', 'account card 60'], run: () => otish('kartochka', '6010') },
    { id: 'bux_kartochka', nom: t('Hisob kartochkasini ochish'), kalitlar: ['schyot kartochkasi', 'hisob kartochkasi', 'карточка счета', 'account card'], run: () => setTab('kartochka') },
    { id: 'bux_jurnal', nom: t('Provodkalar jurnalini ochish'), kalitlar: ['provodkalar', 'provodka jurnali', 'проводки', 'журнал проводок', 'journal entries'], run: () => setTab('jurnal') },
    { id: 'bux_reja', nom: t('Hisoblar rejasini ochish'), kalitlar: ['hisoblar rejasi', 'план счетов', 'chart of accounts'], run: () => setTab('reja') },
    { id: 'bux_bankaniq', nom: t('Bank ko‘chirmasini aniqlashni ochish'), kalitlar: ['bank kochirmasi', 'банковская выписка', 'bank statement'], run: () => setTab('bankaniq') },
    { id: 'bux_kassa', nom: t('Kassani ochish'), kalitlar: ['kassa', 'касса', 'cash desk'], run: () => setTab('kassa') },
    { id: 'bux_sverka', nom: t('Akt sverkini ochish'), kalitlar: ['akt sverki', 'акт сверки', 'reconciliation act'], run: () => setTab('sverka') },
    { id: 'bux_balans', nom: t('Forma № 1 (balans) ni ochish'), kalitlar: ['balans', 'баланс', 'balance sheet'], run: () => setTab('hisobot') },
    { id: 'bux_foyda_zarar', nom: t('Forma № 2 (moliyaviy natijalar) ni ochish'), kalitlar: ['foyda zarar hisoboti', 'отчет о прибылях и убытках', 'profit and loss'], run: () => setTab('hisobot') },
    { id: 'bux_saldo', nom: t('Boshlang‘ich qoldiq importini ochish'), kalitlar: ['boshlangich qoldiq', 'начальные остатки', 'opening balances'], run: () => setTab('saldo') },
    { id: 'bux_matsverka', nom: t('MAT sverkani ochish'), kalitlar: ['mat sverka', 'material sverka', 'material tannarxi', 'сверка материалов'], run: () => setTab('matsverka') },
    { id: 'bux_ustama', nom: t('Ustama taqsimotini ochish'), kalitlar: ['ustama', 'ustama taqsimoti', 'накладные расходы', 'overhead allocation'], run: () => setTab('ustama') },
    { id: 'bux_kompaniyafoyda', nom: t('Kompaniya foydasini ochish'), kalitlar: ['kompaniya foydasi', 'kompaniya foyda zarar', 'foyda zarar kompaniya', 'прибыль компании', 'company profit'], run: () => setTab('kompaniyafoyda') },
    { id: 'bux_obyektfoyda', nom: t('Obyekt foydasini ochish'), kalitlar: ['obyekt foydasi', 'obyekt foyda zarar', 'foyda zarar obyekt', 'прибыль объекта', 'object profit'], run: () => setTab('obyektfoyda') },
    { id: 'bux_tannarx', nom: t('Tannarx qadamini ochish'), kalitlar: ['tannarx', 'себестоимость', 'cost of sales'], run: () => setTab('tannarx') },
    { id: 'bux_oyyopish', nom: t('Oy yopish ustasini ochish'), kalitlar: ['oyni yopish', 'oy yopish', 'закрытие месяца', 'month close'], run: () => setTab('oyyopish') },
    { id: 'bux_davr', nom: t('Davrni yopish bo‘limini ochish'), kalitlar: ['davrni yopish', 'закрытие периода', 'close period'], run: () => setTab('davr') },
  ] : []);

  const boshlash = async () => {
    if (!kid) return;
    setBand(true);
    const r = await buxBoshlash(kid, boshOp.current);
    setBand(false);
    if (!r.ok) { setXato(buxXato(r)); boshOp.current = yangiOperationId(); return; }
    toast(t('Hisoblar rejasi yaratildi'), 'ok'); void yukla();
  };

  const yangila = async () => {
    if (!kid) return;
    setBand(true);
    const r = await buxAvto(kid, false, yangiOperationId());
    setBand(false);
    if (!r.ok) { setXato(buxXato(r)); return; }
    toast(t('{yangi} ta provodka yozildi, {storno} ta storno', { yangi: r.yangi ?? 0, storno: r.storno ?? 0 }), 'ok');
    if ((r.yopiq_davr_otkazildi ?? 0) > 0) toast(t('{n} ta o‘zgarish yopiq oyga tegishli — yozilmadi (davrni qayta oching)', { n: r.yopiq_davr_otkazildi ?? 0 }), 'danger');
    if ((r.yopiq_davr_ogohlantirish ?? 0) > 0) toast(t('Diqqat: {n} ta provodka yopilgan oyga tushdi', { n: r.yopiq_davr_ogohlantirish ?? 0 }), 'danger');
    ozgardi();
  };

  const tayyor = (kutmoqda?.yangi ?? 0) + (kutmoqda?.storno ?? 0);
  const davrTugma = (nom: string, dan: string) => (
    <button type="button" className="fz-btn" onClick={() => setDavr({ dan, gacha: bugun() })}>{nom}</button>
  );

  return (
    <Sahifa
      sarlavha={t('Buxgalteriya')}
      tavsif={t('Hujjatlardan avtomatik provodka, kontragent hisob-kitobi, bank va QQS. Summalar QQS bilan; Debet — Kredit.')}
      onYangila={() => ozgardi()}
      amallar={(
        <div className="flex gap-2">
          {holat?.boshlangan && yozadi && (
            <button type="button" className="fz-btn" disabled={band || !kid} title={t('Forma-3, to‘lov, ombor kirimi va subpudrat aktlaridan provodka yaratadi. Takror bosish zarar qilmaydi.')} onClick={() => void yangila()}>
              <BookOpen size={14} /> {t('Hujjatlardan yangilash')}{tayyor > 0 ? ` (${tayyor})` : ''}
            </button>
          )}
          <button type="button" className="fz-btn" aria-label={t('Yangilash')} onClick={() => ozgardi()}><RefreshCw size={14} /></button>
        </div>
      )}
    >
      <div className="space-y-3">
        <XatoQator xato={xato} qayta={() => { setXato(null); void yukla(); }} />
        {kid && tolashSoni > 0 && (
          <div role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-warn/40 bg-warn/5 px-3 py-2 text-[12.5px]">
            <ShoppingCart size={14} />
            {t('{n} ta xarid to‘lovni kutmoqda.', { n: tolashSoni })}
            <Link to="/admin/xarid" className="fz-btn">{t('Xaridlarni ochish')}</Link>
          </div>
        )}
        {!kid && <p className="text-[13px] text-text-mute">{t('Kompaniya tanlanmagan')}</p>}
        {kid && holat && !holat.boshlangan && (
          <div className="fz-panel space-y-2">
            <p className="text-[13px]">{t('Buxgalteriya hali yoqilmagan. «Boshlash» hisoblar rejasi (NSBU № 21 asosida namuna) va provodka qoidalarini yaratadi; keyin ularni tahrirlash mumkin.')}</p>
            {yozadi
              ? <button type="button" className="fz-btn" disabled={band} onClick={() => void boshlash()}>{t('Boshlash')}</button>
              : <p className="text-[12px] text-text-mute">{t('Boshlash uchun buxgalteriyani yozish ruxsati kerak.')}</p>}
            <MijozSverkaHavolasi kompaniyaId={kid} />
          </div>
        )}
        {kid && holat?.boshlangan && (
          <>
            {tayyor > 0 && yozadi && (
              <div role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-accent/40 bg-accent/5 px-3 py-2 text-[12.5px]">
                {t('Hujjatlardan {n} ta yangi provodka tayyor (hali jurnalga yozilmagan).', { n: tayyor })}
                <button type="button" className="fz-btn" disabled={band} onClick={() => void yangila()}>{t('Yozish')}</button>
              </div>
            )}
            {((kutmoqda?.f3_summasiz ?? 0) > 0 || (kutmoqda?.asos_summasiz ?? 0) > 0) && (
              <p className="flex items-center gap-1 text-[12px] text-warn"><AlertTriangle size={13} />
                {t('Summasi kiritilmagan hujjatlar provodka bermaydi (Forma-3: {f3}, qarz asoslari: {asos}).', { f3: kutmoqda?.f3_summasiz ?? 0, asos: kutmoqda?.asos_summasiz ?? 0 })}
                <Izoh matn={t('Summa noma‘lum bo‘lsa, 0 deb yozilmaydi. Hujjatga summa kiriting.')} />
              </p>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Davr: dan')}</span><input type="date" aria-label={t('Davr boshi')} className={`${kirit} w-36`} value={davr.dan} onChange={(e) => e.target.value && setDavr({ ...davr, dan: e.target.value })} /></div>
              <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('gacha')}</span><input type="date" aria-label={t('Davr oxiri')} className={`${kirit} w-36`} value={davr.gacha} onChange={(e) => e.target.value && setDavr({ ...davr, gacha: e.target.value })} /></div>
              {davrTugma(t('Bu oy'), bugunOyBoshi())}{davrTugma(t('Chorak'), chorakBoshi())}{davrTugma(t('Yil'), yilBoshi())}
            </div>
            <div role="tablist" aria-label={t('Buxgalteriya bo‘limlari')} className="flex flex-wrap gap-1 border-b border-border">
              {TABLAR.filter(([k]) => yana || HAR_KUNGI.has(k) || tab === k).map(([k, nom, izoh]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} title={izoh()} onClick={() => setTab(k)}
                  className={`px-3 py-1.5 text-[12.5px] ${tab === k ? 'border-b-2 border-accent font-semibold text-text' : 'text-text-mute hover:text-text'}`}>{nom()}</button>
              ))}
              <button type="button" aria-expanded={yana} onClick={() => setYana((v) => !v)}
                className="ml-auto flex items-center gap-1 px-3 py-1.5 text-[12.5px] text-text-mute hover:text-text">
                {yana ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                {yana ? t('Kamroq') : t('Yana {n} bo‘lim', { n: TABLAR.length - HAR_KUNGI.size })}
              </button>
            </div>
            <div role="tabpanel">
              {tab === 'oyyopish' && <OyYopish kid={kid} davrlar={holat.davrlar} versiya={versiya} yozadi={yozadi} tayyor={tayyor} band={band} onYozish={() => void yangila()} />}
              {tab === 'hisobkitob' && <HisobKitob kid={kid} davr={davr} versiya={versiya} />}
              {tab === 'bank' && <Bank kid={kid} davr={davr} versiya={versiya} onOzgardi={ozgardi} davrlar={holat.davrlar} />}
              {(tab === 'osv' || tab === 'hisobot' || tab === 'bank') && <BankOgoh kid={kid} davr={davr} versiya={versiya} />}
              {tab === 'osv' && <Osv kid={kid} davr={davr} versiya={versiya} onHisob={(k) => otish('kartochka', k)} />}
              {tab === 'kartochka' && <Kartochka kid={kid} davr={davr} versiya={versiya} hisoblar={holat.hisoblar} hisob={jurnalHisob} onHisob={setJurnalHisob} />}
              {tab === 'bankaniq' && <BankAniq kid={kid} versiya={versiya} yozadi={yozadi} onOzgardi={ozgardi} />}
              {tab === 'ishhaqi' && <IshHaqi kid={kid} versiya={versiya} yozadi={yozadi} tasdiqlaydi={tasdiqlaydi} onOzgardi={ozgardi} />}
              {tab === 'kassa' && <Kassa kid={kid} davr={davr} versiya={versiya} hisoblar={holat.hisoblar} yozadi={yozadi} onOzgardi={ozgardi} davrlar={holat.davrlar} />}
              {tab === 'hisobdor' && <Hisobdorlar kid={kid} versiya={versiya} hisoblar={holat.hisoblar} yozadi={yozadi} onOzgardi={ozgardi} />}
              {tab === 'sverka' && <><Link className="fz-btn fz-btn--ghost mb-2" to="/admin/solishtiruv">{t('Modullar orasidagi farqlar (Solishtiruv)')}</Link><SverkaTomon kid={kid} davr={davr} versiya={versiya} /></>}
              {tab === 'hisobot' && <Hisobot kid={kid} davr={davr} versiya={versiya} onTekshiruv={() => setTab('tekshiruv')} />}
              {tab === 'tekshiruv' && <TekshiruvOldi kid={kid} davr={davr} versiya={versiya} onOch={(m) => otish(m.tab, m.hisob ?? undefined)} />}
              {tab === 'matsverka' && <MatSverka kid={kid} davr={davr} versiya={versiya} tasdiqlaydi={tasdiqlaydi} />}
              {tab === 'ustama' && <UstamaTaqsimot kid={kid} versiya={versiya} onOzgardi={ozgardi} tasdiqlaydi={tasdiqlaydi} />}
              {tab === 'kompaniyafoyda' && <KompaniyaFoyda kid={kid} davr={davr} versiya={versiya} onObyektOch={() => setTab('obyektfoyda')} />}
              {tab === 'obyektfoyda' && <ObyektFoyda kid={kid} davr={davr} versiya={versiya} onMatOch={() => setTab('matsverka')} />}
              {tab === 'tannarx' && <Tannarx kid={kid} onOzgardi={ozgardi} tasdiqlaydi={tasdiqlaydi} />}
              {tab === 'os' && <AsosiyVositalar kid={kid} versiya={versiya} yozadi={yozadi} tasdiqlaydi={tasdiqlaydi} onOzgardi={ozgardi} />}
              {tab === 'saldo' && <Saldo kid={kid} onOzgardi={ozgardi} tasdiqlaydi={tasdiqlaydi} />}
              {tab === 'eksport' && <Eksport kid={kid} davr={davr} versiya={versiya} perm={perm} />}
              {tab === 'nds' && <Nds kid={kid} davr={davr} versiya={versiya} yozadi={yozadi} onOzgardi={ozgardi} />}
              {tab === 'jurnal' && <Jurnal kid={kid} kompaniyaNomi={(joriy as { nom?: string } | null | undefined)?.nom ?? null} davr={davr} versiya={versiya} hisoblar={holat.hisoblar} hisob={jurnalHisob} onHisob={setJurnalHisob} onOzgardi={ozgardi} yozadi={yozadi} />}
              {(tab === 'reja' || tab === 'qoida' || tab === 'davr') && <Sozlama kid={kid} holat={holat} onOzgardi={ozgardi} yozadi={yozadi} tasdiqlaydi={tasdiqlaydi} bolim={tab} versiya={versiya} onTekshiruvOch={(m, d) => { setDavr(d); otish(m.tab, m.hisob ?? undefined); }} />}
            </div>
          </>
        )}
      </div>
    </Sahifa>
  );
}

export default Buxgalteriya;
