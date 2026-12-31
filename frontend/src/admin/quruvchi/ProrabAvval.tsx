/**
 * «Sizni kutmoqda» - prorab kunini nimadan boshlaydi: ustalar yuborgan hajm va bajarilgan naryad, yo'ldagi va darvozadagi mashina, qabul kutayotgan
 * material, muddatli remarklar, ishchining «kunim noto'g'ri» degan xabari. Hammasi MAVJUD manbalar va mavjud qaror yo'llari; yangi hisob yo'q.
 * O'qilmagan manba nomi bilan aytiladi (jim yo'qolmaydi), bo'sh manba ko'rsatilmaydi. Pul yo'q: karta summasi bu yerga chiqarilmaydi.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { darvozaOl, darvozaXato, kunXabarlariOl, kunXabarYop } from '../../api/t2-darvoza';
import { kutilmoqdaOl } from '../../api/t2-kutilmoqda';
import { kuzatuvManbaOl } from '../../api/t2-quruvchi';
import type { KunXabari, DarvozaHolat } from '../../lib/darvoza/tur';
import { davrOqiOmbor, guruhlar as hseGuruhlar } from '../../lib/hse/hisob';
import { kartaHavolasi, type Karta } from '../../lib/kutilmoqda/kutilmoqda';
import { kartaXulosasi } from '../../lib/kutilmoqda/navbat';
import { kuzatuv, KUZATUV_MANBA_NOMI, YAQIN_KUN_7, type KuzatuvQator } from '../../lib/quruvchi/eslatma-kuzatuv';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { UstaKutilmoqda, type UstaQatorNomi } from '../sahifalar/UstaKutilmoqda';

const KOP = 3;
const kunOy = (s: string): string => `${s.slice(8, 10)}.${s.slice(5, 7)}`;
/** null - hali yoki umuman o'qilmadi (0 emas). */
type Holat = { darvoza: Pick<DarvozaHolat, 'kutilayotgan' | 'ichkarida'> | null; kartalar: Karta[]; remark: KuzatuvQator[]; kunlar: KunXabari[]; oqilmadi: string[] };

/** Prorab bu ro'yxatda KO'RADIGAN kartalar: usta hajmi va naryad pastda joyida tasdiqlanadi, shuning uchun bu yerda takrorlanmaydi. */
export const avvalKartalari = (l: readonly Karta[]): Karta[] => l.filter((k) => k.navbat?.ish !== 'usta_hajm' && k.navbat?.ish !== 'naryad').sort((a, b) => Number(b.kechikkan) - Number(a.kechikkan));
/** Muddati o'tgan yoki 7 kun ichida tugaydigan, bizning tomon tuzatadigan remarklar. */
export const avvalRemarklari = (l: readonly KuzatuvQator[]): KuzatuvQator[] => l.filter((q) => q.menga !== false && !q.tekshiruvda && (q.kechikkan || (q.qolganKun != null && q.qolganKun <= YAQIN_KUN_7)));

async function avvalOl(kompaniyaId: number, obyektId: number, bugun: string, tabelYoza: boolean): Promise<Holat> {
  const [d, k, r, x] = await Promise.all([
    darvozaOl(kompaniyaId, obyektId), kutilmoqdaOl(kompaniyaId, { obyektId, limit: 30 }),
    kuzatuvManbaOl({ kompaniyaId, obyektId }).catch(() => null), tabelYoza ? kunXabarlariOl(kompaniyaId, obyektId) : Promise.resolve(null),
  ]);
  const oqilmadi: string[] = [];
  /* Server hali yangilanmagan yoki huquq yo'q - bu odamga bu manba tegishli emas; aloqa yoki server xatosi - aytiladi. */
  const kutilgan = (c: string) => c === 'SERVER_YANGILANMAGAN' || c === 'PERMISSION_DENIED';
  if (!d.ok && !kutilgan(d.code)) oqilmadi.push('Darvoza');
  if (!k.ok) oqilmadi.push('Kutilayotgan ishlar');
  if (!r || !r.kamchilik.ok) oqilmadi.push('Remarklar');
  if (x && !x.ok && !kutilgan(x.code)) oqilmadi.push('Ishchilar xabari');
  const davr = davrOqiOmbor(globalThis.localStorage, kompaniyaId);
  return {
    darvoza: d.ok && d.natija.t === 'obyekt' ? d.natija.holat : null,
    kartalar: k.ok ? avvalKartalari(k.natija.qatorlar) : [],
    remark: r ? avvalRemarklari(kuzatuv({ bugun, kamchiliklar: r.kamchilik.ok ? r.kamchilik.royxat : [], hse: r.hse.ok ? hseGuruhlar(r.hse.odamlar, r.hse.yozuvlar, bugun, davr).qatorlar : null, hseDavrOy: davr }).qatorlar) : [],
    kunlar: x?.ok ? x.natija : [], oqilmadi,
  };
}

const Qator = ({ matn, izoh, xavf, children, testId }: { matn: ReactNode; izoh?: ReactNode; xavf?: boolean; children: ReactNode; testId: string }) => (
  <li data-testid={testId} className={`flex flex-wrap items-center gap-2 rounded-md border p-2.5 ${xavf ? 'border-transparent bg-[var(--danger-soft)]' : 'border-border bg-surface'}`}>
    <div className="min-w-[180px] flex-1"><div className="text-[15px] font-semibold leading-snug">{matn}</div>{izoh && <div className="text-[13px] text-text-dim">{izoh}</div>}</div>{children}
  </li>
);
const Och = ({ to }: { to: string }) => <Link to={to} className="fz-btn min-h-[48px] justify-center">{t('Ochish')}</Link>;
const Yana = ({ n, to }: { n: number; to: string }) => (n > 0 ? <li><Link to={to} className="fz-btn min-h-[44px] w-full justify-center">{t('Yana {n} ta', { n })}</Link></li> : null);

export function ProrabAvval({ kompaniyaId, obyektId, bugun, ishlar, faktYoza, tabelYoza, yangilik, onFakt }: {
  kompaniyaId: number; obyektId: number; bugun: string; ishlar: ReadonlyArray<{ qator_id: number; nom: string; birlik: string | null }>; faktYoza: boolean; tabelYoza: boolean; yangilik: number; onFakt: () => void;
}) {
  const [h, setH] = useState<Holat | null>(null);
  const [usta, setUsta] = useState(0);
  const [band, setBand] = useState(false);
  const [v, setV] = useState(0);
  const ol = useCallback(() => avvalOl(kompaniyaId, obyektId, bugun, tabelYoza), [kompaniyaId, obyektId, bugun, tabelYoza]);
  useEffect(() => { let faol = true; void ol().then((x) => { if (faol) setH(x); }, () => undefined); return () => { faol = false; }; }, [ol, v, yangilik]);
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') setV((x) => x + 1); };
    document.addEventListener('visibilitychange', f); window.addEventListener('online', f);
    return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('online', f); };
  }, []);
  const nomlar = useMemo<UstaQatorNomi[]>(() => ishlar.map((x) => ({ id: x.qator_id, nom: x.nom, birlik: x.birlik })), [ishlar]);

  const kunYop = async (x: KunXabari, holat: 'tuzatildi' | 'togri') => {
    let javob: string | null = null;
    if (holat === 'togri') {
      javob = await matnSora({ matn: t('Nega to‘g‘ri? Ishchi shu javobni ko‘radi.'), tasdiqMatni: t('Javob berish'), majburiy: true, minUzunlik: 3 });
      if (javob == null) return;
    }
    setBand(true);
    const r = await kunXabarYop(kompaniyaId, x.id, holat, javob?.trim() || null);
    setBand(false);
    toast(r.ok ? t('Javob ishchiga ko‘rinadi') : t(darvozaXato(r.code)), r.ok ? 'ok' : 'danger');
    setV((n) => n + 1);
  };

  const maydon = (tab: string) => `/admin/maydon?tab=${tab}&obyekt=${obyektId}`;
  const mashina = (h?.darvoza?.kutilayotgan ?? []).filter((x) => x.tur === 'mashina' && (x.yolda || x.sana == null || x.sana <= bugun));
  const ichkarida = (h?.darvoza?.ichkarida ?? []).filter((x) => x.tur === 'mashina_kirdi');
  const soni = usta + mashina.length + ichkarida.length + (h?.kartalar.length ?? 0) + (h?.remark.length ?? 0) + (h?.kunlar.length ?? 0);
  return (
    <section className="flex flex-col gap-2" aria-label={t('Sizni kutmoqda')} data-testid="prorab-avval">
      <h3 className="m-0 flex items-baseline justify-between text-[18px] font-semibold">{t('Sizni kutmoqda')}{soni > 0 && <b className="text-[18px]" data-testid="avval-soni">{soni}</b>}</h3>
      {!h && <div className="skel h-14 rounded-md" role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} />}
      {!!h?.oqilmadi.length && <p role="alert" className="m-0 flex flex-wrap items-center justify-between gap-2 rounded-md bg-[var(--warn-soft)] p-2.5 text-[13px]"><span>{t('O‘qilmadi: {r}. U yerda kutayotgan ish bo‘lishi mumkin.', { r: h.oqilmadi.map((x) => t(x)).join(', ') })}</span>
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => setV((x) => x + 1)}>{t('Qayta urinish')}</button></p>}
      {faktYoza && <UstaKutilmoqda kompaniyaId={kompaniyaId} obyektId={obyektId} qatorlar={nomlar} ochiq onSoni={setUsta} onTasdiqlandi={onFakt} />}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {ichkarida.slice(0, KOP).map((x) => <Qator key={x.operationId} testId="avval-darvozada" matn={<>{t('Mashina obyektda')}{x.raqam ? `: ${x.raqam}` : ''}</>} izoh={x.matn}><Och to={`/admin/darvoza?obyekt=${obyektId}`} /></Qator>)}
        <Yana n={ichkarida.length - KOP} to={`/admin/darvoza?obyekt=${obyektId}`} />
        {mashina.slice(0, KOP).map((x) => <Qator key={`${x.manbaTur}-${x.manbaId}`} testId="avval-yolda" matn={<>{x.yolda ? t('Yo‘lda') : t('Bugun kelishi kerak')}: {x.nom ?? t('yuk')}</>} izoh={[x.qayerdan, x.raqam].filter(Boolean).join(' · ')}><Och to={`/admin/darvoza?obyekt=${obyektId}`} /></Qator>)}
        <Yana n={mashina.length - KOP} to={`/admin/darvoza?obyekt=${obyektId}`} />
        {h?.kartalar.slice(0, KOP).map((k) => { const g = kartaXulosasi(k); return <Qator key={`${k.manba_jadval}-${k.manba_id}`} testId="avval-karta" xavf={k.kechikkan} matn={k.sarlavha} izoh={[g ? t(g.matn, g.params) : null, k.muddat ? t('Muddat: {sana}', { sana: kunOy(k.muddat) }) : null].filter(Boolean).join(' · ')}><Och to={kartaHavolasi(k)} /></Qator>; })}
        <Yana n={(h?.kartalar.length ?? 0) - KOP} to="/admin/kutilmoqda" />
        {h?.kunlar.slice(0, KOP).map((x) => (
          <Qator key={x.id} testId="avval-kun" matn={<>{x.ism ?? t('Ishchi')}: {kunOy(x.sana)}, {x.matn}</>} izoh={x.soat != null ? t('Tabelda: {n} soat', { n: x.soat }) : t('Tabelda bu kun yozilmagan')}>
            <div className="grid w-full grid-cols-3 gap-2">
              <Link to={`${maydon('brigada')}&kun=${x.sana}`} className="fz-btn min-h-[48px] justify-center px-2">{t('Tabel')}</Link>
              <button type="button" disabled={band} className="fz-btn min-h-[48px] justify-center px-2" onClick={() => void kunYop(x, 'tuzatildi')}>{t('Tuzatdim')}</button>
              <button type="button" disabled={band} className="fz-btn min-h-[48px] justify-center px-2" onClick={() => void kunYop(x, 'togri')}>{t('To‘g‘ri yozilgan')}</button>
            </div>
          </Qator>))}
        {(h?.kunlar.length ?? 0) > KOP && <li className="text-[13px] text-text-dim">{t('Yana {n} ta', { n: h!.kunlar.length - KOP })}</li>}
        {h?.remark.slice(0, KOP).map((q) => <Qator key={q.kalit} testId="avval-remark" xavf={q.kechikkan} matn={q.sarlavha} izoh={[t(q.manba === 'hse' ? 'Takroriy instruktaj' : KUZATUV_MANBA_NOMI[q.manba]), q.joy, q.kechikkan ? t('{n} kun o‘tdi', { n: Math.abs(q.qolganKun ?? 0) }) : t('{n} kun qoldi', { n: q.qolganKun ?? 0 })].filter(Boolean).join(' · ')}><Och to={q.havola} /></Qator>)}
        <Yana n={(h?.remark.length ?? 0) - KOP} to={maydon('eslatma')} />
      </ul>
      {h && !soni && !h.oqilmadi.length && <p className="m-0 flex items-center gap-2 text-[14px] text-text-dim"><CheckCircle2 size={18} className="text-ok" aria-hidden="true" />{t('Kutayotgan ish yo‘q.')}</p>}
    </section>
  );
}
