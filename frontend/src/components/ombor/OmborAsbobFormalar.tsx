/** Asboblar bo'limining oynalari: berish, qaytarish/topshirish, karta, bitta asbob harakati. Bir xil ma'lumot = bir xil operation_id (qayta bosish ikkinchi yozuv yaratmaydi). */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Camera, ShieldAlert, X } from 'lucide-react';
import { t, tilOl } from '../../i18n/til';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import { OmborTanlov } from './OmborTanlov';
import { asbobNomi, asbobXatoMatni, kun, useYuborish, type AsbobServis } from './ombor-asbob-umumiy';
import { bugunToshkent } from '../../lib/aosr-sana';
import {
  asbobKategoriyalari, butunSon, lotKaliti, mumkinHarakatlar, olchovmi, qaytarishQatorlari, sababKerak,
  type Asbob, type AsbobQolda, type AsbobXodim, type OmborHarakati, type QaytarishHolati, type QaytarishTanlovi,
} from '../../lib/ombor-asbob/model';

export type Nomli = { id: number; nom: string };
type Asos = { kompaniyaId: number; skladId: number; servis: AsbobServis; onYop: () => void; onYozildi: (operatsiyaId: number, akt: boolean) => void };

const KIRIT = 'min-h-[48px] w-full';
const Maydon = ({ nom, children }: { nom: string; children: ReactNode }) => <label className="flex min-w-0 flex-col gap-1 text-[12px] text-text-dim">{nom}{children}</label>;
const Tanlash = ({ nom, qiymat, variantlar, onChange }: { nom: string; qiymat: string; variantlar: readonly { value: string; label: string }[]; onChange: (v: string) => void }) =>
  <div className="min-w-0 text-[12px] text-text-dim">{nom}<OmborTanlov label={nom} value={qiymat} options={variantlar} onChange={onChange} /></div>;
function Xato({ matn }: { matn: string | null }) {
  if (!matn) return null;
  return <div className="fz-note fz-note--danger" role="alert"><ShieldAlert size={16} aria-hidden="true" />{matn}</div>;
}
const Tugmalar = ({ onYop, band, taqiq, nom, bajar }: { onYop: () => void; band: boolean; taqiq: boolean; nom: string; bajar: () => void }) => <>
  <button type="button" className="fz-btn min-h-[48px] px-4" onClick={onYop} disabled={band}>{t('Bekor qilish')}</button>
  <button type="button" className="fz-btn fz-btn--primary min-h-[48px] px-4" disabled={taqiq || band} onClick={bajar}>{band ? t('Yozilmoqda…') : nom}</button>
</>;
/** Asbob holati fotosi: telefonda kamera ochiladi, ixtiyoriy. */
function Foto({ fayl, band, onFayl }: { fayl: File | null; band: boolean; onFayl: (f: File | null) => void }) {
  return <div className="flex min-w-0 items-center gap-2 text-[13px]">
    <label className="fz-btn min-h-[48px] cursor-pointer"><Camera size={16} aria-hidden="true" />{fayl ? t('Boshqa foto') : t('Foto olish (ixtiyoriy)')}
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={band} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFayl(f); e.target.value = ''; }} /></label>
    {fayl && <><span className="min-w-0 flex-1 truncate" data-testid="asbob-foto">{fayl.name}</span>
      <button type="button" className="fz-btn fz-btn--icon min-h-[44px] min-w-[44px]" aria-label={t('Fotoni olib tashlash')} disabled={band} onClick={() => onFayl(null)}><X size={16} /></button></>}
  </div>;
}
const xodimVariant = (l: readonly AsbobXodim[]) => l.map((x) => ({ value: String(x.kadr_id), label: x.lavozim ? `${x.ism} — ${x.lavozim}` : x.ism }));
const obyektVariant = (l: readonly Nomli[]) => [{ value: '', label: t('Obyekt ko‘rsatilmasin') }, ...l.map((o) => ({ value: String(o.id), label: o.nom }))];
const SANA = /^\d{4}-\d{2}-\d{2}$/;

/** BERISH: asbob(lar) -> odam -> obyekt -> qaytarish kuni. */
export function AsbobBerishForm({ xodimlar, obyektlar, bosh, ...a }: Asos & { xodimlar: readonly AsbobXodim[]; obyektlar: readonly Nomli[]; bosh?: Asbob | null }) {
  const { band, xato, fotoBilan } = useYuborish(a); const bugun = bugunToshkent(); const [foto, setFoto] = useState<File | null>(null);
  const [tanlov, setTanlov] = useState<Record<number, { a: Asbob; soni: string }>>(bosh ? { [bosh.id]: { a: bosh, soni: bosh.hisob_turi === 'dona' ? '1' : '' } } : {});
  const [qidir, setQidir] = useState(''); const [royxat, setRoyxat] = useState<Asbob[] | null>(null); const [jami, setJami] = useState(0); const [yuklash, setYuklash] = useState<string | null>(null);
  const [kadr, setKadr] = useState(''); const [obyekt, setObyekt] = useState(''); const [muddat, setMuddat] = useState(''); const [sana, setSana] = useState(bugun);
  const { kompaniyaId, skladId, servis } = a;
  useEffect(() => {
    let faol = true;
    const id = setTimeout(() => { void servis.royxat(kompaniyaId, skladId, { joy: 'ombor', ...(qidir.trim() ? { qidir: qidir.trim() } : {}) }, 50, 0).then((r) => {
      if (!faol) return;
      if (r.ok) { setRoyxat(r.qatorlar); setJami(r.jami); setYuklash(null); } else { setRoyxat([]); setYuklash(asbobXatoMatni(r)); }
    }); }, qidir ? 300 : 0);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, skladId, servis, qidir]);
  const olingan = Object.values(tanlov);
  const korinadi = [...olingan.map((x) => x.a), ...(royxat ?? []).filter((x) => !tanlov[x.id])];
  const notogri = (x: { a: Asbob; soni: string }) => { const s = butunSon(x.soni); return s == null || s > x.a.soni.ombor; };
  const tayyor = !!olingan.length && !olingan.some(notogri) && !!kadr && SANA.test(sana) && sana <= bugun && (!muddat || muddat >= sana);
  const bajar = async () => {
    const id = await fotoBilan('berish', { kadr_id: Number(kadr), ...(obyekt ? { obyekt_id: Number(obyekt) } : {}), sana, ...(muddat ? { qaytarish_muddati: muddat } : {}), qatorlar: olingan.map((x) => ({ asbob_id: x.a.id, soni: butunSon(x.soni) })) }, foto, obyekt ? Number(obyekt) : null);
    if (id != null) a.onYozildi(id, true);
  };
  return (
    <OpsOyna ochiq onYop={a.onYop} band={band} kenglik={560} sarlavha={t('Asbob berish')} amallar={<Tugmalar onYop={a.onYop} band={band} taqiq={!tayyor} nom={t('Berish')} bajar={() => void bajar()} />}>
      <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Asbob nomi yoki raqami…')} aria-label={t('Asbob nomi yoki raqami…')} className={KIRIT} />
      <ul className="m-0 flex max-h-[240px] list-none flex-col gap-1 overflow-y-auto p-0" aria-label={t('Ombordagi asboblar')}>
        {korinadi.map((x) => {
          const y = tanlov[x.id]; const otgan = x.qiyoslash_otgan === true;
          return <li key={x.id} className="flex items-center gap-2 rounded-lg border border-border bg-bg px-3 py-1 text-[13px]">
            <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" checked={!!y} disabled={band || (otgan && !y)} aria-label={asbobNomi(x)}
              onChange={() => setTanlov((s) => { const n = { ...s }; if (n[x.id]) delete n[x.id]; else n[x.id] = { a: x, soni: x.hisob_turi === 'dona' ? '1' : '' }; return n; })} />
              <span className="min-w-0 break-words">{asbobNomi(x)}
                {x.hisob_turi === 'soni' && <span className="block text-[12px] text-text-mute">{t('omborda')}: {x.soni.ombor} {x.birlik}</span>}
                {otgan && <span className="block text-[12px] text-danger">{t('Qiyoslash muddati o‘tgan: {s}', { s: kun(x.qiyoslash_muddat) })}</span>}</span></label>
            {y && x.hisob_turi === 'soni' && <input inputMode="numeric" value={y.soni} aria-label={t('{nom}: nechta', { nom: x.nom })} aria-invalid={y.soni !== '' && notogri(y)} placeholder={x.birlik}
              onChange={(e) => setTanlov((s) => ({ ...s, [x.id]: { a: x, soni: e.target.value } }))} className={`h-[44px] w-[84px] shrink-0 text-right ${y.soni !== '' && notogri(y) ? 'border-danger' : ''}`} />}
          </li>;
        })}
        {royxat === null && <li className="p-2 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</li>}
        {royxat && !korinadi.length && !yuklash && <li className="p-2 text-[13px] text-text-dim">{t('Omborda beriladigan asbob topilmadi.')}</li>}
      </ul>
      {royxat && jami > royxat.length && <p className="m-0 text-[12px] text-text-mute">{t('{j} tadan {s} tasi ko‘rsatildi. Qolganini nomi yoki raqami bilan qidiring.', { j: jami, s: royxat.length })}</p>}
      <Xato matn={yuklash} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Tanlash nom={t('Kimga')} qiymat={kadr} variantlar={xodimVariant(xodimlar)} onChange={setKadr} />
        <Tanlash nom={t('Obyekt')} qiymat={obyekt} variantlar={obyektVariant(obyektlar)} onChange={setObyekt} />
        <Maydon nom={t('Berilgan kun')}><input type="date" value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} className={KIRIT} /></Maydon>
        <Maydon nom={t('Qaytarish kuni (ixtiyoriy)')}><input type="date" value={muddat} min={sana} onChange={(e) => setMuddat(e.target.value)} className={KIRIT} /></Maydon>
      </div>
      <Foto fayl={foto} band={band} onFayl={setFoto} />
      {!xodimlar.length && <p className="m-0 text-[12px] text-warn">{t('Ishlayotgan xodim yo‘q. Xodimni avval «Kadrlar» bo‘limida qo‘shing.')}</p>}
      <Xato matn={xato} />
    </OpsOyna>
  );
}

const HOLATLAR = (): readonly [QaytarishHolati, string][] => [['yaroqli', t('Yaroqli')], ['shikastlangan', t('Shikastlangan')], ['yoqolgan', t('Yo‘qolgan')]];

/** QAYTARISH (bir nechtasi birga, har biri o'z holati bilan) yoki boshqa odamga TOPSHIRISH. */
export function AsbobQaytarishForm({ rejim, lotlar, xodimlar, obyektlar, ...a }: Asos & { rejim: 'qaytarish' | 'topshirish'; lotlar: readonly AsbobQolda[]; xodimlar: readonly AsbobXodim[]; obyektlar: readonly Nomli[] }) {
  const { band, xato, fotoBilan } = useYuborish(a); const [foto, setFoto] = useState<File | null>(null); const bugun = bugunToshkent(); const top = rejim === 'topshirish';
  const boshi = (q: AsbobQolda, olindi: boolean): QaytarishTanlovi => ({ olindi, soni: String(q.soni), holat: 'yaroqli', sabab: '' });
  const [tanlov, setTanlov] = useState<Record<string, QaytarishTanlovi>>(() => Object.fromEntries(lotlar.map((q) => [lotKaliti(q), boshi(q, lotlar.length === 1)])));
  const [sana, setSana] = useState(bugun); const [kadr, setKadr] = useState(''); const [obyekt, setObyekt] = useState(''); const [muddat, setMuddat] = useState('');
  const qatorlar = useMemo(() => qaytarishQatorlari(lotlar, tanlov), [lotlar, tanlov]);
  const oz = (q: AsbobQolda, p: Partial<QaytarishTanlovi>) => setTanlov((s) => ({ ...s, [lotKaliti(q)]: { ...s[lotKaliti(q)], ...p } }));
  const tayyor = !!qatorlar && SANA.test(sana) && sana <= bugun && (!top || (!!kadr && (!muddat || muddat >= sana)));
  const odam = lotlar[0];
  const bajar = async () => {
    if (!qatorlar || !odam) return;
    const q = qatorlar.map(({ holat, sabab, obyekt_id, ...x }) => ({ ...x, ...(obyekt_id != null ? { obyekt_id } : {}), ...(top ? {} : { holat, ...(sabab ? { sabab } : {}) }) }));
    const id = await fotoBilan(rejim, { kadr_id: odam.kadr_id, sana, ...(top ? { ga_kadr_id: Number(kadr), ...(obyekt ? { ga_obyekt_id: Number(obyekt) } : {}), ...(muddat ? { qaytarish_muddati: muddat } : {}) } : {}), qatorlar: q }, foto, qatorlar.find((x) => x.obyekt_id != null)?.obyekt_id ?? null);
    if (id != null) a.onYozildi(id, true);
  };
  if (!odam) return null;
  return (
    <OpsOyna ochiq onYop={a.onYop} band={band} kenglik={560} sarlavha={top ? t('{ism}: boshqaga topshirish', { ism: odam.ism }) : t('{ism}: asbob qaytarish', { ism: odam.ism })}
      amallar={<Tugmalar onYop={a.onYop} band={band} taqiq={!tayyor} nom={top ? t('Topshirish') : t('Qabul qilish')} bajar={() => void bajar()} />}>
      {lotlar.length > 1 && <button type="button" className="fz-btn min-h-[44px]" onClick={() => setTanlov((s) => Object.fromEntries(lotlar.map((q) => [lotKaliti(q), { ...s[lotKaliti(q)], olindi: true }])))}>{t('Hammasini belgilash')}</button>}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">{lotlar.map((q) => {
        const x = tanlov[lotKaliti(q)]; const son = butunSon(x.soni); const yomon = son == null || son > q.soni;
        return <li key={lotKaliti(q)} className="flex flex-col gap-1 rounded-lg border border-border bg-bg px-3 py-1 text-[13px]">
          <div className="flex items-center gap-2">
            <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" checked={x.olindi} disabled={band} aria-label={asbobNomi(q)} onChange={(e) => oz(q, { olindi: e.target.checked })} />
              <span className="min-w-0 break-words">{asbobNomi(q)}<span className="block text-[12px] text-text-mute">{q.obyekt ?? t('obyektsiz')} · {q.soni} {q.birlik}</span></span></label>
            {x.olindi && q.soni > 1 && <input inputMode="numeric" value={x.soni} aria-label={t('{nom}: nechta', { nom: q.nom })} aria-invalid={yomon} onChange={(e) => oz(q, { soni: e.target.value })} className={`h-[44px] w-[84px] shrink-0 text-right ${yomon ? 'border-danger' : ''}`} />}
          </div>
          {x.olindi && !top && <div className="flex flex-col gap-1 pb-1">
            <select aria-label={t('{nom}: holati', { nom: q.nom })} value={x.holat} onChange={(e) => oz(q, { holat: e.target.value as QaytarishHolati })} className={KIRIT}>{HOLATLAR().map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            {x.holat !== 'yaroqli' && <input value={x.sabab} maxLength={500} onChange={(e) => oz(q, { sabab: e.target.value })} aria-label={t('{nom}: nima bo‘ldi', { nom: q.nom })} placeholder={t('Nima bo‘ldi? (majburiy)')} className={KIRIT} />}
          </div>}
        </li>;
      })}</ul>
      {top && <div className="grid gap-2 sm:grid-cols-2">
        <Tanlash nom={t('Kimga')} qiymat={kadr} variantlar={xodimVariant(xodimlar)} onChange={setKadr} />
        <Tanlash nom={t('Obyekt')} qiymat={obyekt} variantlar={obyektVariant(obyektlar)} onChange={setObyekt} />
        <Maydon nom={t('Qaytarish kuni (ixtiyoriy)')}><input type="date" value={muddat} min={sana} onChange={(e) => setMuddat(e.target.value)} className={KIRIT} /></Maydon>
      </div>}
      <Maydon nom={t('Sana')}><input type="date" value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} className={KIRIT} /></Maydon>
      <Foto fayl={foto} band={band} onFayl={setFoto} />
      <Xato matn={xato} />
    </OpsOyna>
  );
}

/** Yangi asbob yoki kartani tahrirlash. Soni va holati tahrir bilan o'zgarmaydi — faqat harakat bilan. */
export function AsbobKartaForm({ asbob, skladlar, ...a }: Asos & { asbob: Asbob | null; skladlar: readonly Nomli[] }) {
  const { band, xato, yubor } = useYuborish(a); const bugun = bugunToshkent();
  const [f, setF] = useState({ nom: asbob?.nom ?? '', kategoriya: asbob?.kategoriya ?? 'asbob_sarf.elektr_asbob', inv_raqam: asbob?.inv_raqam ?? '', zavod_raqam: asbob?.zavod_raqam ?? '', birlik: asbob?.birlik ?? 'шт',
    qiyoslash_muddat: asbob?.qiyoslash_muddat ?? '', qiyoslash_hujjat: asbob?.qiyoslash_hujjat ?? '', os_inv_raqam: asbob?.os_inv_raqam ?? '', izoh: asbob?.izoh ?? '' });
  const [tur, setTur] = useState<'dona' | 'soni'>(asbob?.hisob_turi ?? 'dona'); const [soni, setSoni] = useState(''); const [sana, setSana] = useState(bugun); const [sklad, setSklad] = useState(String(a.skladId));
  const oz = (p: Partial<typeof f>) => setF((s) => ({ ...s, ...p }));
  const tl = tilOl(); const til = tl === 'ru' || tl === 'en' ? tl : 'uz';
  const qiyoslash = olchovmi(f.kategoriya) || !!f.qiyoslash_muddat || !!f.qiyoslash_hujjat;
  const tayyor = f.nom.trim().length >= 2 && !!f.birlik.trim() && (asbob ? true : (tur === 'dona' || butunSon(soni) != null) && SANA.test(sana) && sana <= bugun);
  const bajar = async () => {
    const matn = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]));
    const id = asbob ? await yubor('tahrir', { asbob_id: asbob.id, versiya: asbob.versiya, ...matn, ...(Number(sklad) !== a.skladId ? { yangi_sklad_id: Number(sklad) } : {}) })
      : await yubor('qosh', { ...Object.fromEntries(Object.entries(matn).filter(([, v]) => v)), hisob_turi: tur, ...(tur === 'soni' ? { soni: butunSon(soni) } : {}), sana });
    if (id != null) a.onYozildi(id, false);
  };
  const matnKirit = (k: keyof typeof f, nom: string, uzun: number) => <Maydon nom={nom}><input value={f[k]} maxLength={uzun} onChange={(e) => oz({ [k]: e.target.value })} className={KIRIT} /></Maydon>;
  return (
    <OpsOyna ochiq onYop={a.onYop} band={band} kenglik={560} sarlavha={asbob ? t('Asbob kartasi') : t('Yangi asbob')} amallar={<Tugmalar onYop={a.onYop} band={band} taqiq={!tayyor} nom={t('Saqlash')} bajar={() => void bajar()} />}>
      {matnKirit('nom', t('Asbob nomi'), 200)}
      <div className="grid gap-2 sm:grid-cols-2">
        <Maydon nom={t('Turi')}><select value={f.kategoriya} onChange={(e) => oz({ kategoriya: e.target.value })} className={KIRIT}>{asbobKategoriyalari(til).map((k) => <option key={k.kod} value={k.kod}>{k.nom}</option>)}</select></Maydon>
        {!asbob && <Maydon nom={t('Qanday hisoblanadi')}><select value={tur} onChange={(e) => setTur(e.target.value === 'soni' ? 'soni' : 'dona')} className={KIRIT}><option value="dona">{t('Bittalab (har biri alohida)')}</option><option value="soni">{t('Soni bilan (masalan 200 ta xomut)')}</option></select></Maydon>}
        {!asbob && tur === 'soni' && <Maydon nom={t('Nechta')}><input inputMode="numeric" value={soni} onChange={(e) => setSoni(e.target.value)} className={KIRIT} /></Maydon>}
        {tur === 'soni' && matnKirit('birlik', t('Birlik'), 30)}
        {matnKirit('inv_raqam', t('Inventar raqami'), 60)}
        {matnKirit('zavod_raqam', t('Zavod raqami'), 80)}
        {qiyoslash && <Maydon nom={t('Qiyoslash (poverka) shu kungacha')}><input type="date" value={f.qiyoslash_muddat} onChange={(e) => oz({ qiyoslash_muddat: e.target.value })} className={KIRIT} /></Maydon>}
        {qiyoslash && matnKirit('qiyoslash_hujjat', t('Qiyoslash hujjati raqami'), 120)}
        {matnKirit('os_inv_raqam', t('Buxgalteriyadagi inventar raqami (bo‘lsa)'), 60)}
        {!asbob && <Maydon nom={t('Omborga kelgan kun')}><input type="date" value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} className={KIRIT} /></Maydon>}
        {asbob && skladlar.length > 1 && <Tanlash nom={t('Qaysi omborda turadi')} qiymat={sklad} variantlar={skladlar.map((s) => ({ value: String(s.id), label: s.nom }))} onChange={setSklad} />}
      </div>
      {qiyoslash && !f.qiyoslash_muddat && <p className="m-0 text-[12px] text-warn">{t('Muddat yozilmasa, tizim o‘tgan-o‘tmaganini bila olmaydi.')}</p>}
      {matnKirit('izoh', t('Izoh'), 500)}
      <Xato matn={xato} />
    </OpsOyna>
  );
}

const TANLOV_NOMI = (amal: OmborHarakati, dan: string | null): string => {
  switch (amal) {
    case 'kirim': return t('Omborga kirim qilish'); case 'shikast': return t('Shikastlangan deb yozish'); case 'tamirga': return dan === 'yaroqsiz' ? t('Shikastlanganini ta’mirga yuborish') : t('Ombordan ta’mirga yuborish');
    case 'tamirdan': return t('Ta’mirdan qabul qilish'); case 'yoqotish': return t('Yo‘qolgan deb yozish'); case 'topildi': return t('Topildi — omborga qaytarish');
    case 'chiqarish': return dan === 'yaroqsiz' ? t('Hisobdan chiqarish (shikastlangan)') : dan === 'yoqolgan' ? t('Hisobdan chiqarish (yo‘qolgan)') : t('Hisobdan chiqarish (ombordagi)');
    default: return t('Berish');
  }
};

/** Bitta asbob bilan ombordagi harakat: ta'mir, shikast, yo'qolish, topilish, kirim, hisobdan chiqarish. */
export function AsbobHarakatForm({ asbob, ...a }: Asos & { asbob: Asbob }) {
  const { band, xato, fotoBilan } = useYuborish(a); const [foto, setFoto] = useState<File | null>(null); const bugun = bugunToshkent();
  const l = mumkinHarakatlar(asbob).filter((x) => x.amal !== 'berish');
  const [i, setI] = useState(''); const [soni, setSoni] = useState(asbob.hisob_turi === 'dona' ? '1' : ''); const [sabab, setSabab] = useState(''); const [sana, setSana] = useState(bugun); const [tuzaldi, setTuzaldi] = useState(true);
  const x = i === '' ? null : l[Number(i)]; const son = butunSon(soni);
  const tayyor = !!x && son != null && (x.chegara == null || son <= x.chegara) && (!sababKerak(x.amal) || sabab.trim().length >= 3) && SANA.test(sana) && sana <= bugun;
  const bajar = async () => {
    if (!x) return;
    const id = await fotoBilan(x.amal, { sana, ...(sabab.trim() ? { sabab: sabab.trim() } : {}), qatorlar: [{ asbob_id: asbob.id, soni: son, ...(x.amal === 'tamirga' || x.amal === 'chiqarish' ? { dan: x.dan } : {}), ...(x.amal === 'tamirdan' ? { ga: tuzaldi ? 'ombor' : 'yaroqsiz' } : {}) }] }, foto, null);
    if (id != null) a.onYozildi(id, false);
  };
  return (
    <OpsOyna ochiq onYop={a.onYop} band={band} sarlavha={asbobNomi(asbob)} amallar={<Tugmalar onYop={a.onYop} band={band} taqiq={!tayyor} nom={t('Saqlash')} bajar={() => void bajar()} />}>
      {!l.length && <p className="m-0 text-[13px] text-text-dim">{t('Bu asbob hozir odamda yoki hisobdan chiqqan: ombordan turib harakat yo‘q.')}</p>}
      {l.length > 0 && <Maydon nom={t('Nima bo‘ldi')}><select value={i} onChange={(e) => setI(e.target.value)} className={KIRIT}><option value="">{t('Tanlang')}</option>{l.map((y, n) => <option key={y.amal + y.dan} value={n}>{TANLOV_NOMI(y.amal, y.dan)}{asbob.hisob_turi === 'soni' && y.chegara != null ? ` · ${y.chegara}` : ''}</option>)}</select></Maydon>}
      {x && asbob.hisob_turi === 'soni' && <Maydon nom={x.chegara != null ? t('Nechta (ko‘pi bilan {n})', { n: x.chegara }) : t('Nechta')}><input inputMode="numeric" value={soni} onChange={(e) => setSoni(e.target.value)} className={KIRIT} /></Maydon>}
      {x?.amal === 'tamirdan' && <Maydon nom={t('Natija')}><select value={tuzaldi ? '1' : '0'} onChange={(e) => setTuzaldi(e.target.value === '1')} className={KIRIT}><option value="1">{t('Tuzaldi — ishlatsa bo‘ladi')}</option><option value="0">{t('Tuzalmadi — yaroqsiz')}</option></select></Maydon>}
      {x && <Maydon nom={sababKerak(x.amal) ? t('Sababi') : t('Izoh (ixtiyoriy)')}><input value={sabab} maxLength={500} onChange={(e) => setSabab(e.target.value)} className={KIRIT} /></Maydon>}
      {x && <Maydon nom={t('Sana')}><input type="date" value={sana} max={bugun} onChange={(e) => setSana(e.target.value)} className={KIRIT} /></Maydon>}
      {x && <Foto fayl={foto} band={band} onFayl={setFoto} />}
      {x?.amal === 'chiqarish' && <p className="m-0 text-[12px] text-text-dim">{t('Bu faqat ombor hisobi: buxgalteriyaga hech narsa yozilmaydi.')}</p>}
      <Xato matn={xato} />
    </OpsOyna>
  );
}
