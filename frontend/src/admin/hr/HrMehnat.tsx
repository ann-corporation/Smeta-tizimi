/**
 * HrMehnat.tsx — «Mehnat muhofazasi» (охрана труда): HR sahifasining bo'limi. Obyekt va davr tanlanadi; odamlar shu obyektga biriktirilgan
 * xodimlardan o'zi to'ladi (manbasi ko'rinadi); takroriy instruktaj muddati SAQLANGAN yozuvlardan hisoblanadi — yozuv yo'q bo'lsa «ma'lumot yo'q»
 * (taxmin qilinmaydi); guruhga bir bosishda «instruktaj o'tkazildi»; jurnal / ruxsatnoma / buyruq / СИЗ vedomosti Excel (mavjud hujjat dvigateli).
 * Baza (migratsiya 20270212011100) qo'llanmaguncha: HR ro'yxati va hujjatlar ishlaydi, instruktajni saqlash o'chirilgan va sababi aytiladi.
 */
import { Yozadi } from '../../umumiy/ui/FaqatKorish';
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { useHrYukla } from './yukla';
import { toast } from '../../umumiy/ui/Toast';
import { Tanlov } from '../../umumiy/ui/Tanlov';
import { KASB_MANBA } from '../../lib/tanlov/manba';
import { yangiOperationId } from '../../api/supabase';
import type { HrXodimlarJavob } from '../../api/t2-hr';
import { hseInstruktajBekor, hseInstruktajYoz, hseKengaytmaOl, hseOk, hseQollanmagan, hseRoyxatOl, hseSozlamaYoz, hseXato, type HseObyekt } from '../../api/t2-hse';
import { HSE_BOLIMLAR, HseKengaytma, type HseBolim } from './HseKengaytma';
import type { HseKengaytma as HseKengData } from '../../lib/hse/kengaytma';
import {
  INSTRUKTAJ_NOMI, INSTRUKTAJ_TURLARI, davrOqiOmbor, davrOyOqi, davrYozOmbor, davrdaMi, guruhlar, type Holat, type InstruktajTuri, type Odam, type Yozuv,
} from '../../lib/hse/hisob';
import { hseJurnalManbasi } from '../../lib/imzo/nashr';
import { HSE_TOKEN_KODI, HSE_TURLARI, hseToliqligi, hseYoz, type HseKirish, type HseTuri } from '../../lib/hse/hujjat';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { bugunToshkent } from '../../lib/aosr-sana';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { oxirgiObyektOl, oxirgiObyektYoz } from '../../umumiy/kontekst/oxirgiObyekt';
import { useMobilEkran } from '../../lib/mobil/useMobilEkran';

const HUJJAT_NOMI: Record<HseTuri, string> = {
  vvodniy_jurnal: 'Kirish instruktaji jurnali', ish_joyi_jurnal: 'Ish joyidagi instruktaj jurnali', naryad_dopusk: 'Xavfli ishlar uchun naryad-ruxsatnoma',
  akt_dopusk: 'Amaldagi obyektda ishlash akti-ruxsatnomasi', buyruq: 'Mehnat muhofazasi mas’ullarini tayinlash buyrug‘i', siz_vedomost: 'Shaxsiy himoya vositalari (СИЗ) vedomosti',
};
const HOLAT_NOMI: Record<Holat, string> = {
  yoq: 'Ma’lumot yo‘q', davr_yoq: 'Muddat hisoblanmaydi: davr kiritilmagan', otgan: 'Muddati o‘tgan', yaqin: 'Yaqinda tugaydi', joyida: 'Muddati bor',
};
const sanaKorinish = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');

type MehnatBolim = 'instruktaj' | HseBolim;
/** Havoladan: qaysi obyekt ('hammasi' — ataylab hammasi), qaysi xodim, yangi shakl ochiqmi, qaysi xavf xabari bo'yicha hodisa. */
export type MehnatHavola = { obyekt: number | 'hammasi' | null; kadr: number | null; yangi: boolean; xabar: number | null };
type Props = { kid: number; kompaniyaNom: string; hr: HrXodimlarJavob | null; bolim?: MehnatBolim | null; havola?: MehnatHavola | null; /** Kirgan odam: instruktaj o'tkazuvchi sifatida oldindan yoziladi (o'zgartirsa bo'ladi). */ menIsm?: string | null };
const raqamOqi = (v: string | null): number | null => { const n = Number(v); return v && Number.isSafeInteger(n) && n > 0 ? n : null; };
export const mehnatHavolaOqi = (q: URLSearchParams): MehnatHavola => ({ obyekt: q.get('obyekt') === 'hammasi' ? 'hammasi' : raqamOqi(q.get('obyekt')), kadr: raqamOqi(q.get('kadr')), yangi: q.get('yangi') === '1', xabar: raqamOqi(q.get('xabar')) });
export const MEHNAT_BOLIMLAR: readonly MehnatBolim[] = ['bugun', 'instruktaj', 'naryad', 'siz', 'guvohnoma', 'hodisa'];
export const mehnatBolimOqi = (v: string | null | undefined): MehnatBolim | null => (MEHNAT_BOLIMLAR as readonly string[]).includes(v ?? '') ? (v as MehnatBolim) : null;

/** HR javobidan obyektdagi odamlar (zaxira yo'l: HSE baza qo'llanmagan yoki HSE o'qish ruxsati yo'q). Javob noto'g'ri bo'lsa — bo'sh ro'yxat. */
export function hrdanOdamlar(hr: HrXodimlarJavob | null, obyektId: number | null): Odam[] {
  if (!hr || obyektId == null || !Array.isArray(hr.xodimlar)) return [];
  const out: Odam[] = [];
  for (const x of hr.xodimlar) {
    const bog = Array.isArray(x?.obyektlar) ? x.obyektlar.find((b) => b.obyekt_id === obyektId) : undefined;
    if (bog && x.ism) out.push({ kadrId: x.kadr_id, ism: x.ism, lavozim: x.lavozim ?? null, dan: bog.dan ?? null, gacha: bog.gacha ?? null });
  }
  return out;
}
export function hrdanObyektlar(hr: HrXodimlarJavob | null): HseObyekt[] {
  return hr && Array.isArray(hr.obyektlar) ? hr.obyektlar.filter((o) => o && Number.isSafeInteger(o.id) && o.nom) : [];
}

export type OdamlarJadvaliProps = {
  qatorlar: ReturnType<typeof guruhlar>['qatorlar']; tanlangan: ReadonlySet<number>; belgila: (kadrId: number, bor: boolean) => void;
};
/** Odamlar ro'yxati: tanlash (klaviatura bilan), oxirgi instruktaj, keyingi muddat va holat. Holat faqat matn bilan ham ko'rinadi (rangga bog'liq emas). */
export function OdamlarJadvali({ qatorlar, tanlangan, belgila }: OdamlarJadvaliProps) {
  if (!qatorlar.length) return <p className="text-[13px] text-text-mute" data-testid="odam-yoq">{t('Bu obyektga biriktirilgan xodim topilmadi. Xodimni «Xodimlar» bo‘limida obyektga biriktiring.')}</p>;
  return (
    <ul className="flex flex-col gap-2" aria-label={t('Obyektdagi xodimlar')}>
      {qatorlar.map(({ odam, h }) => (
        <li key={odam.kadrId} className="rounded-md border border-border p-2" data-testid="odam-qator" data-holat={h.holat}>
          <label className="flex min-h-[44px] items-start gap-2">
            <input type="checkbox" className="mt-1" checked={tanlangan.has(odam.kadrId)} onChange={(e) => belgila(odam.kadrId, e.target.checked)} />
            <span className="flex flex-col text-[13px]">
              <span className="font-medium">{odam.ism}</span>
              <span className="text-text-mute">{odam.lavozim ?? t('lavozim kiritilmagan')}</span>
              <span data-testid="oxirgi">{h.oxirgi ? `${t(INSTRUKTAJ_NOMI[h.oxirgi.tur])}: ${sanaKorinish(h.oxirgi.sana)}` : t('Instruktaj yozuvi yo‘q')}</span>
              <span data-testid="holat" className={h.holat === 'otgan' ? 'text-danger' : h.holat === 'yaqin' ? 'text-warn' : 'text-text-mute'}>
                {t(HOLAT_NOMI[h.holat])}{h.keyingi && (h.holat === 'otgan' || h.holat === 'yaqin' || h.holat === 'joyida') ? ` · ${sanaKorinish(h.keyingi)}` : ''}
                {!h.kirishBor ? ` · ${t('kirish instruktaji yozuvi yo‘q')}` : ''}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

const bosh = '';
type Forma = {
  raqam: string; sana: string; tashkilot: string; ishNomi: string; ishJoyi: string; xavf: string; muddatDan: string; muddatGacha: string; chora: string;
  beruvchi: string; rahbar: string; ishlabChiqaruvchi: string; zakazchik: string; uchastka: string; ishlar: string; xavfZona: string; zakazchikVakili: string; pudratchiVakili: string;
  rahbarIsm: string; berilganSana: string; manzil: string;
};
const BOSH_FORMA = (nom: string, bugun: string): Forma => ({ raqam: bosh, sana: bugun, tashkilot: nom, ishNomi: bosh, ishJoyi: bosh, xavf: bosh, muddatDan: bosh, muddatGacha: bosh, chora: bosh, beruvchi: bosh, rahbar: bosh, ishlabChiqaruvchi: bosh,
  zakazchik: bosh, uchastka: bosh, ishlar: bosh, xavfZona: bosh, zakazchikVakili: bosh, pudratchiVakili: bosh, rahbarIsm: bosh, berilganSana: bugun, manzil: bosh });

export function HrMehnat({ kid, kompaniyaNom, hr, bolim: bolimBosh, havola, menIsm }: Props) {
  const bugun = bugunToshkent(); const mobil = useMobilEkran();
  const [obyektId, setObyektId] = useState<number | null>(typeof havola?.obyekt === 'number' ? havola.obyekt : null);
  const [dan, setDan] = useState(`${bugun.slice(0, 7)}-01`);
  const [gacha, setGacha] = useState(bugun);
  const [davr, setDavr] = useState<number | null>(() => davrOqiOmbor(globalThis.localStorage, kid));
  const [tanlangan, setTanlangan] = useState<ReadonlySet<number>>(() => new Set(havola?.kadr != null && bolimBosh === 'instruktaj' ? [havola.kadr] : []));
  const [tur, setTur] = useState<InstruktajTuri>('takroriy');
  const [sana, setSana] = useState(bugun);
  const [instruktor, setInstruktor] = useState(menIsm?.trim() ?? '');
  const [mavzu, setMavzu] = useState('');
  const [band, setBand] = useState(false);
  const [hujjat, setHujjat] = useState<HseTuri>('ish_joyi_jurnal');
  const [f, setF] = useState<Forma>(() => BOSH_FORMA(kompaniyaNom, bugun));
  const [masullar, setMasullar] = useState<Array<{ ism: string; lavozim: string; soha: string }>>([{ ism: '', lavozim: '', soha: '' }, { ism: '', lavozim: '', soha: '' }, { ism: '', lavozim: '', soha: '' }]);
  const [sizlar, setSizlar] = useState<Array<{ nom: string; soni: string; muddat: string }>>([{ nom: '', soni: '', muddat: '' }, { nom: '', soni: '', muddat: '' }, { nom: '', soni: '', muddat: '' }]);

  const hse = useHrYukla(() => hseRoyxatOl(kid, obyektId), [kid, obyektId]);
  const qollanmagan = hseQollanmagan(hse.xato);
  const hseData = hse.data as { obyektlar: HseObyekt[]; odamlar: Odam[] | null; yozuvlar: Yozuv[] | null } | null;
  const obyektlar = hseData?.obyektlar ?? (qollanmagan ? hrdanObyektlar(hr) : []);
  const odamlarXom: Odam[] = hseData?.odamlar ?? (qollanmagan ? hrdanOdamlar(hr, obyektId) : []);
  const yozuvlar: Yozuv[] = hseData?.yozuvlar ?? [];
  const odamlarManba = hseData?.odamlar ? t('HR xodimlari ro‘yxatidan (obyektga biriktirilganlar)') : qollanmagan ? t('HR xodimlari ro‘yxatidan (zaxira yo‘l)') : '';
  const odamlar = useMemo(() => odamlarXom.filter((o) => davrdaMi(o, dan, gacha)), [odamlarXom, dan, gacha]);
  const g = useMemo(() => guruhlar(odamlar, yozuvlar, bugun, davr), [odamlar, yozuvlar, bugun, davr]);
  const obyektNomi = obyektlar.find((o) => o.id === obyektId)?.nom ?? '';
  /* Obyekt har kirganda qayta so'ralmaydi: yagona obyekt yoki shu odam oxirgi ishlagani o'zi tanlanadi. Havola aniq aytgan bo'lsa — o'sha. */
  const obyektHal = useRef(havola?.obyekt != null);
  useEffect(() => {
    if (obyektHal.current || !hseData?.obyektlar.length) return;
    obyektHal.current = true;
    const o = hseData.obyektlar.length === 1 ? hseData.obyektlar[0].id : oxirgiObyektOl(kid)?.objectId;
    if (o != null && hseData.obyektlar.some((x) => x.id === o)) setObyektId((e) => e ?? o);
  }, [hseData, kid]);
  const obyektTanla = (v: string) => {
    const id = v ? Number(v) : null; obyektHal.current = true;
    setObyektId(id); setTanlangan(new Set());
    if (id != null) { const e = oxirgiObyektOl(kid); oxirgiObyektYoz(kid, id, e?.objectId === id ? e.periodId : null); }
  };
  const faqatXato = !!hse.xato && !qollanmagan;

  const belgila = (id: number, bor: boolean) => setTanlangan((s) => { const n = new Set(s); if (bor) n.add(id); else n.delete(id); return n; });
  const kerakniTanla = () => setTanlangan(new Set(g.kerak.map((q) => q.odam.kadrId)));
  const hammasi = () => setTanlangan(new Set(odamlar.map((o) => o.kadrId)));
  const davrOzgar = (v: string) => { const oy = davrOyOqi(v); setDavr(oy); davrYozOmbor(globalThis.localStorage, kid, oy); };
  /* Kengaytma (naryad, СИЗ, guvohnoma, hodisa, bugun). Qo'llanmagan bo'lsa — bo'limlar sababini aytadi, instruktaj bo'limi avvalgidek ishlaydi. */
  const [bolim, setBolim] = useState<MehnatBolim>(bolimBosh ?? 'instruktaj');
  /* Havola faqat birinchi ochilishga tegishli: bo'lim almashgach shakl qayta o'zi ochilmaydi. */
  const [bolimOzgardi, setBolimOzgardi] = useState(false);
  const keng = useHrYukla(() => hseKengaytmaOl(kid, obyektId), [kid, obyektId]);
  const kengData = keng.data as HseKengData | null;
  const kengYoq = hseQollanmagan(keng.xato);
  const serverDavr = kengData?.takroriyDavrOy ?? null;
  /* Takroriy instruktaj davri — kompaniya sozlamasi (bir marta kiritiladi): serverda bo'lsa o'sha ko'rinadi, o'zgartirilsa serverga yoziladi. */
  useEffect(() => { if (serverDavr != null) { setDavr(serverDavr); davrYozOmbor(globalThis.localStorage, kid, serverDavr); } }, [serverDavr, kid]);
  const davrSaqla = async () => {
    if (!kengData || kengYoq || davr === serverDavr) return;
    const r = await hseSozlamaYoz(kid, davr, yangiOperationId());
    if (hseOk(r)) { toast(t('Takroriy instruktaj davri kompaniya sozlamasiga yozildi'), 'ok'); await keng.qayta(); } else toast(t(hseXato(r)), 'danger', undefined, 8000);
  };
  const sabab = (): string | null => {
    if (qollanmagan) return t('Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan): instruktajni hozircha saqlab bo‘lmaydi. Hujjatlar ishlaydi.');
    if (obyektId == null) return t('Avval obyektni tanlang.');
    if (!tanlangan.size) return t('Kamida bitta xodimni belgilang.');
    if (instruktor.trim().length < 2) return t('Instruktaj o‘tkazgan odamning ismini yozing.');
    if (sana > bugun) return t('Instruktaj sanasi kelajakda bo‘lishi mumkin emas.');
    return null;
  };
  const saqla = async () => {
    if (sabab() || obyektId == null) return;
    setBand(true);
    const r = await hseInstruktajYoz({ kompaniyaId: kid, obyektId, tur, sana, instruktor: instruktor.trim(), mavzu: mavzu.trim() || null, kadrIds: [...tanlangan], operationId: yangiOperationId() });
    setBand(false);
    if (r.ok && r.code == null) { toast(t('Instruktaj yozildi'), 'ok'); setTanlangan(new Set()); await hse.qayta(); } else toast(t(hseXato(r)), 'danger', undefined, 8000);
  };
  const bekor = async (y: Yozuv) => {
    const s = await matnSora({ matn: t('Bekor qilish sababi'), tasdiqMatni: t('Bekor qilish'), xavfli: true, majburiy: true, minUzunlik: 3 }) ?? '';
    if (s.trim().length < 3) return;
    const r = await hseInstruktajBekor({ kompaniyaId: kid, id: y.id, sabab: s.trim(), operationId: yangiOperationId() });
    if (r.ok && r.code == null) { toast(t('Yozuv bekor qilindi'), 'ok'); await hse.qayta(); } else toast(t(hseXato(r)), 'danger', undefined, 8000);
  };

  const kirish = (): HseKirish => ({
    obyekt: obyektNomi || null, manzil: f.manzil || null, raqam: f.raqam || null, sana: f.sana || null, tashkilot: f.tashkilot || null, zakazchik: f.zakazchik || null,
    dan, gacha, odamlar, yozuvlar, ishNomi: f.ishNomi, ishJoyi: f.ishJoyi, xavf: f.xavf, muddatDan: f.muddatDan || null, muddatGacha: f.muddatGacha || null,
    chora: f.chora.split('\n'), brigada: [...tanlangan], beruvchi: f.beruvchi, rahbar: f.rahbar, ishlabChiqaruvchi: f.ishlabChiqaruvchi,
    uchastka: f.uchastka, ishlar: f.ishlar, xavfZona: f.xavfZona, zakazchikVakili: f.zakazchikVakili, pudratchiVakili: f.pudratchiVakili,
    masullar, rahbarIsm: f.rahbarIsm, sizlar: sizlar.map((s) => ({ nom: s.nom, soni: s.soni.trim() === '' ? null : Number(s.soni), muddat: s.muddat })), berilganSana: f.berilganSana || null, tanlangan: [...tanlangan],
  });
  const yetishmaydi = hseToliqligi(hujjat, kirish());
  const yuklash = async () => {
    const x = hseYoz(hujjat, kirish());
    const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes: x.bytes, hujjat: HSE_TOKEN_KODI, obyekt: obyektId, sabab: `Охрана труда · ${HUJJAT_NOMI[hujjat]} · ${obyektNomi}` }, () => downloadBlob(x.bytes, x.faylNomi, undefined, { turi: hseJurnalManbasi(hujjat, obyektId, dan, gacha, bugun) ? 'hse_jurnal' : undefined, obyektId, manba: hseJurnalManbasi(hujjat, obyektId, dan, gacha, bugun) }));
    if (!r.ok) { toast(r.xabar, 'danger'); return; }
    if (r.xabar) toast(r.xabar, 'ok');
  };
  const ol = (k: keyof Forma, v: string) => setF((p) => ({ ...p, [k]: v }));
  const maydon = (k: keyof Forma, nom: string, o?: { katta?: boolean; tur?: string; manba?: string }) => (
    <label className={`text-xs text-text-dim ${o?.katta ? 'md:col-span-2' : ''}`}>{t(nom)}
      {o?.katta ? <textarea className="input mt-1 block min-h-[64px] w-full" value={f[k]} onChange={(e) => ol(k, e.target.value)} />
        : <input type={o?.tur ?? 'text'} className="input mt-1 block h-10 w-full" value={f[k]} onChange={(e) => ol(k, e.target.value)} />}
      {o?.manba && f[k] ? <span className="block text-[11px] text-text-mute" data-testid={`manba-${k}`}>{o.manba}</span> : null}
    </label>
  );

  const sozlamalar = (
    <>
        <label className="text-xs text-text-dim">{t('Davr: dan')}<input type="date" className="input mt-1 block h-10 w-full" value={dan} onChange={(e) => setDan(e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Davr: gacha')}<input type="date" className="input mt-1 block h-10 w-full" value={gacha} onChange={(e) => setGacha(e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Takroriy instruktaj davri (oy)')}
          <input inputMode="numeric" className="input mt-1 block h-10 w-full" value={davr ?? ''} placeholder={t('kiritilmagan')} onChange={(e) => davrOzgar(e.target.value)} onBlur={() => void davrSaqla()} />
          <span className="block text-[11px] text-text-mute" data-testid="manba-davr">{serverDavr != null && davr === serverDavr ? `← ${t('kompaniya sozlamasi')}` : t('Korxona qoidangiz bo‘yicha kiriting; tizim o‘zi taxmin qilmaydi.')}</span></label>
    </>
  );

  return (
    <section className="flex flex-col gap-4" aria-label={t('Mehnat muhofazasi')} data-testid="hr-mehnat">
      <p className="rounded-md border border-border p-2 text-[12px] text-text-mute">
        {t('Hujjatlar rus tilida, rasmiy shaklda tayyorlanadi. Ishlatishdan oldin yurist yoki mehnat muhofazasi mutaxassisi tekshirishi shart: tizim qonun talabini o‘zi tasdiqlamaydi.')}
      </p>
      {qollanmagan && <div role="status" className="rounded-md border border-warn bg-[var(--warn-soft)] p-3 text-[13px]" data-testid="qollanmagan">
        {t('Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan). Xodimlar HR ro‘yxatidan olinmoqda va hujjatlarni yuklab olish mumkin, lekin instruktajni saqlab bo‘lmaydi, shuning uchun muddatlar ko‘rsatilmaydi.')}</div>}
      {faqatXato && <div role="alert" className="rounded-md border border-danger bg-[var(--danger-soft)] p-3 text-[13px] text-danger">{t(hseXato({ error: hse.xato ?? '' }))}</div>}

      <div className="grid gap-2 md:grid-cols-4">
        <label className="text-xs text-text-dim">{t('Obyekt')}
          <select className="input mt-1 block h-10 w-full" value={obyektId ?? ''} onChange={(e) => obyektTanla(e.target.value)}>
            <option value="">{t('Obyektni tanlang')}</option>
            <ObyektOptionlari yordamchi obyektlar={obyektlar} />
          </select></label>
        {/* Telefonda kunlik ish tepada tursin: jurnal davri va takroriy muddat yig'iq, kerak bo'lsa ochiladi. */}
        {mobil ? <details data-testid="mehnat-sozlama"><summary className="min-h-[44px] cursor-pointer py-2 text-[13px] text-text-dim">{t('Jurnal davri va takroriy instruktaj muddati')}</summary><div className="flex flex-col gap-2">{sozlamalar}</div></details> : sozlamalar}
      </div>

      <nav className="flex flex-wrap gap-1" aria-label={t('Mehnat muhofazasi bo‘limlari')} data-testid="mehnat-nav">
        {MEHNAT_BOLIMLAR.map((b) => (
          <button key={b} type="button" aria-pressed={bolim === b} className={`fz-btn min-h-[40px] ${bolim === b ? 'fz-btn--primary' : 'fz-btn--ghost'}`} onClick={() => { setBolim(b); setBolimOzgardi(true); }}>
            {t(b === 'instruktaj' ? 'Instruktaj' : HSE_BOLIMLAR.find((x) => x[0] === b)![1])}</button>))}
      </nav>

      {bolim !== 'instruktaj' ? <HseKengaytma kid={kid} kompaniyaNom={kompaniyaNom} bolim={bolim} obyektId={obyektId} obyektNomi={obyektNomi || kengData?.obyektlar.find((o) => o.id === obyektId)?.nom || ''}
          data={kengData} qollanmagan={kengYoq} xato={keng.xato} qayta={keng.qayta} havola={bolimOzgardi ? null : havola} />
        : obyektId == null ?<p className="text-[13px] text-text-mute">{t('Obyektni tanlang: xodimlar va instruktaj muddatlari shu yerda chiqadi.')}</p> : <>
        <div className="flex flex-wrap items-center gap-2 text-[13px]" data-testid="xulosa">
          <span>{t('Xodimlar')}: {odamlar.length}</span>
          {!qollanmagan && <span>{t('Instruktaj kerak')}: {g.kerak.length}</span>}
          {!qollanmagan && <span>{t('Ma’lumot yo‘q')}: {g.malumotYoq.length}</span>}
          {odamlarManba && <span className="text-[11px] text-text-mute" data-testid="manba-odamlar">← {odamlarManba}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="fz-btn" disabled={!g.kerak.length} onClick={kerakniTanla}>{t('Muddati kelganlarni belgilash')}</button>
          <button type="button" className="fz-btn" disabled={!odamlar.length} onClick={hammasi}>{t('Hammasini belgilash')}</button>
          <button type="button" className="fz-btn fz-btn--ghost" disabled={!tanlangan.size} onClick={() => setTanlangan(new Set())}>{t('Belgini olib tashlash')}</button>
        </div>
        <OdamlarJadvali qatorlar={g.qatorlar} tanlangan={tanlangan} belgila={belgila} />
        {/* Telefon: odamlar ro'yxati uzun — belgilangach saqlash tugmasi har doim qo'l ostida. */}
        {mobil && tanlangan.size > 0 && <Yozadi kod="document.write"><div className="sticky bottom-0 z-20 -mx-1 rounded-md border border-border bg-surface p-2 shadow-lg" data-testid="instruktaj-panel">
          <button type="button" className="fz-btn fz-btn--primary min-h-[52px] w-full justify-center text-[15px]" disabled={band || !!sabab()} onClick={() => void saqla()}>{t('{tur}: {n} kishi — o‘tkazildi', { tur: t(INSTRUKTAJ_NOMI[tur]), n: tanlangan.size })}</button>
          {sabab() && <p className="m-0 mt-1 text-center text-[12px] text-text-dim">{sabab()}</p>}</div></Yozadi>}

        <div className="rounded-md border border-border p-3" data-testid="instruktaj-forma">
          <h3 className="mb-2 text-[14px] font-semibold">{t('Instruktaj o‘tkazildi')}</h3>
          <div className="grid gap-2 md:grid-cols-4">
            <label className="text-xs text-text-dim">{t('Turi')}
              <select className="input mt-1 block h-10 w-full" value={tur} onChange={(e) => setTur(e.target.value as InstruktajTuri)}>
                {INSTRUKTAJ_TURLARI.map((x) => <option key={x} value={x}>{t(INSTRUKTAJ_NOMI[x])}</option>)}</select></label>
            <label className="text-xs text-text-dim">{t('Sana')}<input type="date" className="input mt-1 block h-10 w-full" value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} /></label>
            <label className="text-xs text-text-dim">{t('Instruktaj o‘tkazgan (F.I.Sh.)')}<input className="input mt-1 block h-10 w-full" value={instruktor} onChange={(e) => setInstruktor(e.target.value)} /></label>
            <label className="text-xs text-text-dim">{t('Mavzu / instruksiya (ixtiyoriy)')}<input className="input mt-1 block h-10 w-full" value={mavzu} onChange={(e) => setMavzu(e.target.value)} /></label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || !!sabab()} onClick={() => void saqla()}>
              {t('Instruktaj o‘tkazildi')} ({tanlangan.size})</button></Yozadi>
            {sabab() && <span className="text-[12px] text-text-mute" data-testid="saqla-sabab">{sabab()}</span>}
          </div>
          {yozuvlar.length > 0 && <details className="mt-3 text-[12px]"><summary className="cursor-pointer">{t('Yozuvlarni ko‘rish / bekor qilish')}</summary>
            <ul className="mt-2 flex flex-col gap-1">{yozuvlar.slice(0, 50).map((y) => (
              <li key={y.id} className={y.bekor ? 'text-text-mute line-through' : ''}>{sanaKorinish(y.sana)} · {odamlar.find((o) => o.kadrId === y.kadrId)?.ism ?? `#${y.kadrId}`} · {t(INSTRUKTAJ_NOMI[y.tur])}
                {!y.bekor && <Yozadi kod="document.write"><button data-sorovli="" type="button" className="fz-btn fz-btn--ghost ml-2" onClick={() => void bekor(y)}>{t('Bekor qilish')}</button></Yozadi>}</li>))}</ul></details>}
        </div>

        <div className="rounded-md border border-border p-3" data-testid="hujjat-forma">
          <h3 className="mb-2 text-[14px] font-semibold">{t('Hujjat (Excel)')}</h3>
          <div className="grid gap-2 md:grid-cols-4">
            <label className="text-xs text-text-dim md:col-span-2">{t('Hujjat')}
              <select className="input mt-1 block h-10 w-full" value={hujjat} onChange={(e) => setHujjat(e.target.value as HseTuri)}>{HSE_TURLARI.map((x) => <option key={x} value={x}>{t(HUJJAT_NOMI[x])}</option>)}</select></label>
            {maydon('raqam', 'Raqam')}{maydon('sana', 'Sana', { tur: 'date' })}
            {maydon('tashkilot', 'Tashkilot', { manba: t('← kompaniya nomi') })}
            <div className="text-[11px] text-text-mute md:col-span-3" data-testid="manba-obyekt">{t('Obyekt')}: {obyektNomi} ← {t('tanlangan obyekt')}</div>
            {hujjat === 'naryad_dopusk' && <>
              {maydon('ishNomi', 'Xavfli ish nomi')}{maydon('ishJoyi', 'Ish joyi')}{maydon('xavf', 'Xavfli omillar')}
              {maydon('muddatDan', 'Amal qilish: dan', { tur: 'date' })}{maydon('muddatGacha', 'Amal qilish: gacha', { tur: 'date' })}
              {maydon('beruvchi', 'Naryadni bergan (F.I.Sh.)')}{maydon('rahbar', 'Mas’ul rahbar (F.I.Sh.)')}{maydon('ishlabChiqaruvchi', 'Ish ishlab chiqaruvchi (F.I.Sh.)')}
              {maydon('chora', 'Xavfsizlik choralari (har qator — bitta chora)', { katta: true })}
              <p className="text-[11px] text-text-mute md:col-span-4">{t('Brigada — yuqorida belgilangan xodimlar; ularning oxirgi instruktaji tizimdan olinadi.')}</p></>}
            {hujjat === 'akt_dopusk' && <>
              {maydon('zakazchik', 'Amaldagi obyekt egasi (buyurtmachi)')}{maydon('manzil', 'Obyekt manzili')}{maydon('uchastka', 'Ish uchun beriladigan uchastka')}
              {maydon('ishlar', 'Ishlar ro‘yxati', { katta: true })}{maydon('xavfZona', 'Amaldagi kommunikatsiyalar va xavfli zonalar', { katta: true })}
              {maydon('zakazchikVakili', 'Buyurtmachi vakili (F.I.Sh.)')}{maydon('pudratchiVakili', 'Pudratchi vakili (F.I.Sh.)')}
              <p className="text-[11px] text-text-mute md:col-span-4">{t('Ish muddati — yuqoridagi «Davr» maydonlaridan.')}</p></>}
            {hujjat === 'buyruq' && <>
              {maydon('rahbarIsm', 'Rahbar (buyruqni chiqargan, F.I.Sh.)')}
              <div className="md:col-span-4">
                <button type="button" className="fz-btn" disabled={!tanlangan.size} onClick={() => setMasullar(odamlar.filter((o) => tanlangan.has(o.kadrId)).slice(0, 8).map((o) => ({ ism: o.ism, lavozim: o.lavozim ?? '', soha: '' })))}>{t('Belgilangan xodimlardan to‘ldirish')}</button>
                {masullar.map((m, i) => (
                  <div key={i} className="mt-1 grid gap-1 md:grid-cols-3">
                    <input aria-label={t('F.I.Sh.')} placeholder={t('F.I.Sh.')} className="input h-10" value={m.ism} onChange={(e) => setMasullar((a) => a.map((x, j) => (j === i ? { ...x, ism: e.target.value } : x)))} />
                    <Tanlov manba={KASB_MANBA} qiymat={m.lavozim} xotira="kasb" yorliq={`${t('Lavozim')} ${i + 1}`} placeholder={t('Lavozim')} boshqaRuxsat
                      onTanla={(kod, b) => setMasullar((a) => a.map((x, j) => (j === i ? { ...x, lavozim: b ? b.uz : kod } : x)))} />
                    <input aria-label={t('Mas’uliyat sohasi')} placeholder={t('Mas’uliyat sohasi')} className="input h-10" value={m.soha} onChange={(e) => setMasullar((a) => a.map((x, j) => (j === i ? { ...x, soha: e.target.value } : x)))} />
                  </div>))}
              </div></>}
            {hujjat === 'siz_vedomost' && <>
              {maydon('berilganSana', 'Berilgan sana', { tur: 'date' })}
              <div className="md:col-span-4">
                {sizlar.map((s, i) => (
                  <div key={i} className="mt-1 grid gap-1 md:grid-cols-3">
                    <input aria-label={t('СИЗ nomi')} placeholder={t('СИЗ nomi')} className="input h-10" value={s.nom} onChange={(e) => setSizlar((a) => a.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)))} />
                    <input aria-label={t('Soni')} placeholder={t('Soni')} inputMode="numeric" className="input h-10" value={s.soni} onChange={(e) => setSizlar((a) => a.map((x, j) => (j === i ? { ...x, soni: e.target.value } : x)))} />
                    <input aria-label={t('Kiyish muddati')} placeholder={t('Kiyish muddati')} className="input h-10" value={s.muddat} onChange={(e) => setSizlar((a) => a.map((x, j) => (j === i ? { ...x, muddat: e.target.value } : x)))} />
                  </div>))}
                <p className="mt-1 text-[11px] text-text-mute">{t('Qabul qiluvchilar — yuqorida belgilangan xodimlar.')}</p>
              </div></>}
          </div>
          {yetishmaydi.length > 0 && <ul className="mt-2 list-disc pl-5 text-[12px] text-text-mute" data-testid="yetishmaydi">{yetishmaydi.map((y) => <li key={y.nom}>{y.nom}: {y.sabab}</li>)}</ul>}
          <div className="mt-3"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={() => void yuklash()}>{t('Excelga yuklab olish')}</button>
            <span className="ml-2 text-[11px] text-text-mute">{t('Yetishmagan joylar hujjatda «e’tibor talab qiladigan o‘rinlar» bo‘lib chiqadi.')}</span></div>
        </div>
      </>}
      {hse.yuk && <div className="text-[12px] text-text-mute" aria-live="polite">{t('Yuklanmoqda…')}</div>}
    </section>
  );
}
