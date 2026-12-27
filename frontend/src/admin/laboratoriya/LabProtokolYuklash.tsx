/**
 * LabProtokolYuklash.tsx — laboratoriya kompaniyasi protokolni O'ZI yuklaydi: taklif etilgan obyekt → (АОСР) → tur, namuna, natija
 * (mos / mos emas / noma'lum), sana, PDF (R2, hujjatYukla) → pudratchiga taqdim. Pul maydonlari yo'q. Noma'lum natija hech qachon «mos» hisoblanmaydi.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { useEffect, useMemo, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { labObyektlarOl, protokolYukla, sinovTurlariOl, type LabObyekt, type SinovTuri } from '../../api/t2-lab-sorov';
import { protokolFayli } from '../../lib/laboratoriya/protokol-fayl';
import { maydonYuki, natijaMaslahati } from '../../lib/laboratoriya/sinov-maslahat';
import { t } from '../../i18n/til';
import { inp, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { OlchovMaydonlari } from './OlchovMaydonlari';
import { HukmBlok, TalabYordam, useLabSozlama } from './TalabYordam';
import { yoshTalab } from '../../lib/laboratoriya/yosh-talab';
import { oraliqYoz } from '../../api/t2-lab-namuna';
import { PaketOynasi, type PaketMalumot } from './LabPaket';
import { MaydonXato, RoyxatSkeleti, XatoQayta } from './holat';
import { tizimProtokoliMumkin } from '../../lib/laboratoriya/kub-statistika';
import { protokolTekshir, samaraliQiymat, serverXatosi, sonXatosi } from './protokol-tekshiruv';

type Natija = 'mos' | 'mos_emas' | 'nomalum';
const NATIJA_NOMI: Record<Natija, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum' };

/** Namuna navbatidan ochilganda bor ma'lumot qayta so'ralmaydi. */
export type ProtokolOldindan = { aloqaId: number | null; obyektId: number | null; namuna: string; quymaSana: string; klass: string | null; namunaId: number; kun: 7 | 28; kubSoni?: number };

export function LabProtokolYuklash({ kompaniyaId, aslSorov, oldindan, labNom, onTayyor, onYopish }: { kompaniyaId: number; labNom?: string | null; aslSorov?: { id: number; obyektId: number; aosrId: number | null } | null; oldindan?: ProtokolOldindan | null; onTayyor: (n?: { id: number; taqdim_id: number }) => void; onYopish: () => void }) {
  const [obyektlar, setObyektlar] = useState<LabObyekt[] | null>(null);
  const [turlar, setTurlar] = useState<SinovTuri[]>([]);
  const [tanlov, setTanlov] = useState('');           // "aloqa:obyekt"
  const [aosrId, setAosrId] = useState('');
  const [turi, setTuri] = useState('');
  const [namuna, setNamuna] = useState(oldindan?.namuna ?? '');
  const [namunaSoni, setNamunaSoni] = useState(oldindan?.kubSoni ? String(oldindan.kubSoni) : '');
  const { sozlama, holat: sozlamaHolat } = useLabSozlama(kompaniyaId);
  const [natija, setNatija] = useState<Natija | ''>('');
  const [raqam, setRaqam] = useState('');
  const [sana, setSana] = useState(bugunToshkent());
  const [xulosa, setXulosa] = useState('');
  const [qiymat, setQiymat] = useState<Record<string, string>>(() => (oldindan ? { quyma_sana: oldindan.quymaSana, ...(oldindan.kubSoni ? { namuna_soni: String(oldindan.kubSoni) } : {}), ...(oldindan.klass ? { marka_sinf: oldindan.klass } : {}) } : {}));
  const [korish, setKorish] = useState<PaketMalumot | null>(null);
  const [kublar, setKublar] = useState<string[]>(['', '', '']);
  const [yoshQolda, setYoshQolda] = useState(false);
  const [fayllar, setFayllar] = useState<File[]>([]);
  const [band, setBand] = useState(false);
  const [urinildi, setUrinildi] = useState(false);
  const [rad, setRad] = useState<{ maydon: string | null; matn: string } | null>(null);
  const [yuklashXato, setYuklashXato] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let tirik = true;
    void Promise.all([labObyektlarOl(kompaniyaId), sinovTurlariOl(kompaniyaId)]).then(([o, tr]) => {
      if (!tirik) return;
      if (!o.ok) { setYuklashXato(o.error); return; }
      if (!tr.ok) { setYuklashXato(tr.error); return; }
      const list = o.natija;
      setYuklashXato(''); setObyektlar(list); setTurlar(tr.natija);
      const ushbu = aslSorov ? list.find((x) => x.obyekt_id === aslSorov.obyektId) : oldindan ? list.find((x) => x.obyekt_id === oldindan.obyektId) : list.length === 1 ? list[0] : undefined;
      if (oldindan && tr.natija.some((x) => x.kalit === 'beton_kub')) setTuri('beton_kub');
      if (ushbu) setTanlov(`${ushbu.aloqa_id}:${ushbu.obyekt_id}`);
      if (aslSorov?.aosrId) setAosrId(String(aslSorov.aosrId));
    });
    return () => { tirik = false; };
  }, [kompaniyaId, aslSorov, tick]); // eslint-disable-line react-hooks/exhaustive-deps -- oldindan faqat birinchi ochilishda

  const joriy = useMemo(() => obyektlar?.find((x) => `${x.aloqa_id}:${x.obyekt_id}` === tanlov) ?? null, [obyektlar, tanlov]);
  const tur = turlar.find((x) => x.kalit === turi) ?? null;
  const qayta = aslSorov != null;

  const maydonlar = tur?.maydonlar ?? [];
  const xom = samaraliQiymat(maydonlar, qiymat, kublar, sana, yoshQolda);
  const yt = maydonlar.some((m) => m.kalit === 'talab_mpa') ? yoshTalab(xom, xom.yosh_kun, sozlama?.klass_talab) : { erta: false, yosh: null, mpa: '' };
  const oraliqmi = yt.erta && !yt.mpa;
  const amal = yt.erta ? { ...qiymat, talab_mpa: yt.mpa } : qiymat;
  const samarali = yt.erta ? { ...xom, talab_mpa: yt.mpa } : xom;
  const maslahat = tur && natija !== 'nomalum' ? natijaMaslahati(tur.kalit, samarali) : null;
  // Tanlanmagan bo‘lsa natija raqamlardan chiqadi; laboratoriya o‘zgartira oladi.
  const natijaJ: Natija | '' = oraliqmi ? '' : natija || maslahat?.natija || '';
  const xatolar = protokolTekshir({ sinovTuri: tur?.kalit ?? '', maydonlar, qiymat: amal, kublar, natija: natijaJ, sana, bugun: bugunToshkent() });
  const namunaMaydoni = maydonlar.some((m) => m.kalit === 'namuna_soni') && natija !== 'nomalum';
  const namunaXato = namunaMaydoni ? '' : sonXatosi('namuna_soni', namunaSoni) ?? '';
  const forma: Record<string, string> = {};
  if (!joriy) forma.obyekt = t('Obyektni tanlang');
  if (!qayta && !tur) forma.turi = t('Sinov turini tanlang');
  if (!natijaJ) forma.natija = t('Natijani tanlang');
  if (!raqam.trim()) forma.raqam = t('Protokol raqamini kiriting');
  const xulosaXato = natijaJ !== 'mos' && xulosa.trim().length < 3 ? t('«Mos emas» yoki «noma‘lum» uchun xulosa yozing') : '';
  const korinadi: Record<string, string> = {};
  if (urinildi) { Object.assign(korinadi, forma); if (natijaJ && xulosaXato) korinadi.xulosa = xulosaXato; }
  for (const [k, v] of Object.entries(xatolar)) if (urinildi || !v.bosh) korinadi[k] = v.matn;
  if (namunaXato) korinadi.namuna_soni = namunaXato;
  if (rad?.maydon && !korinadi[rad.maydon]) korinadi[rad.maydon] = rad.matn;
  const malumot = (qoralama: boolean): PaketMalumot => ({ qoralama, raqam, sana, sinov: tur?.nom ?? '—', obyekt: joriy?.obyekt_nom ?? null, pudratchi: joriy?.pudratchi_nom ?? null, laboratoriya: labNom ?? null,
    konstruksiya: namuna || null, aosr: joriy?.aosrlar.find((a) => String(a.id) === aosrId)?.raqam ?? null, maydon: samarali, kublar: kublar.filter((x) => x.trim()), standart: qiymat.standart_tahrir || null, natija: natijaJ, xulosa, oraliq: oraliqmi });
  const tizimYaratadi = !fayllar.length && tizimProtokoliMumkin(kublar, natijaJ);
  if (!fayllar.length && !tizimYaratadi) forma.fayl = t('Protokol faylini (PDF / skan) biriktiring');
  if (urinildi && forma.fayl) korinadi.fayl = forma.fayl;
  const oraliqSaqla = async () => {
    if (!oldindan) return;
    if (!kublar.some((x) => x.trim()) || xatolar.olchangan_mpa) { toast(xatolar.olchangan_mpa?.matn ?? t('Kub natijasini kiriting'), 'danger'); return; }
    setBand(true);
    const r = await oraliqYoz(kompaniyaId, oldindan.namunaId, oldindan.kun === 7 ? 7 : (yt.yosh ?? 7), kublar.filter((x) => x.trim()), sana);
    setBand(false);
    if (!r.ok) { toast(r.code === 'KONSTRUKSIYA' ? t('Oraliq natijani jurnalga yozish server yangilangandan keyin ishlaydi.') : r.error, 'danger'); return; }
    toast(t('Oraliq natija jurnalga yozildi — xulosa va predpisaniya yo‘q'), 'ok');
    onTayyor();
  };
  const yubor = async () => {
    setUrinildi(true); setRad(null);
    const birinchi = forma.obyekt ?? forma.turi ?? forma.natija ?? forma.raqam ?? forma.fayl ?? Object.values(xatolar)[0]?.matn ?? (namunaXato || xulosaXato);
    if (birinchi) { toast(birinchi, 'danger'); return; }
    if (!joriy || !natijaJ) return;
    setBand(true);
    const yuklanadigan = fayllar.length ? fayllar : [await protokolFayli(malumot(false))];
    const lr = await sbLoyihaUmumiy(kompaniyaId);
    if (!lr.ok || !lr.id) { setBand(false); toast(lr.error || t('Fayl uchun loyiha topilmadi'), 'danger'); return; }
    const idlar: number[] = [];
    for (const file of yuklanadigan) {
      if (!file) { setBand(false); toast(t('Protokol fayli yaratilmadi — faylni (PDF / skan) biriktiring'), 'danger'); return; }
      const u = await hujjatYukla({ file, kompaniyaId, loyihaId: lr.id, documentType: 'lab_protokol' });
      if (!u.ok) { setBand(false); toast(u.xato || t('Fayl yuklanmadi'), 'danger'); return; }
      idlar.push(u.data.document_id);
    }
    const son = namunaMaydoni ? samarali.namuna_soni : namunaSoni;
    const r = await protokolYukla(kompaniyaId, { aloqaId: joriy.aloqa_id, obyektId: joriy.obyekt_id, sinovTuri: qayta ? undefined : turi, aosrId: aosrId ? Number(aosrId) : null, namuna, natija: natijaJ,
      protokolRaqam: raqam, protokolSana: sana, xulosa, maydon: natijaJ !== 'nomalum' && tur ? maydonYuki(tur.maydonlar, samarali) : {}, namunaSoni: son ? Number(son) : null,
      documentIds: idlar, aslSorovId: aslSorov?.id ?? null });
    setBand(false);
    if (!r.ok) { const x = serverXatosi(r.code, r.error, maydonlar); setRad(x); toast(x.matn, 'danger'); return; }
    toast(natijaJ === 'mos' ? t('Protokol yuborildi — pudratchiga taqdim qilindi') : t('Protokol yuborildi — pudratchiga predpisaniya ochildi, akt tasdiqlanmaydi'), natijaJ === 'mos' ? 'ok' : 'warn');
    onTayyor(r.natija);
  };

  if (yuklashXato) return <XatoQayta matn={yuklashXato} qayta={() => { setYuklashXato(''); setObyektlar(null); setTick((x) => x + 1); }} />;
  if (!obyektlar) return <RoyxatSkeleti qatorlar={3} />;
  if (!obyektlar.length) return <p className="fz-note fz-note--warn" role="status">{t('Sizni hech bir obyektga taklif qilishmagan. Pudratchi «Tomonlar» sahifasida sizga «Laboratoriya protokolini yuklash» ruxsatini berishi kerak.')}</p>;
  return (
    <div className="space-y-3" data-testid="lab-yuklash">
      <div className="grid gap-2 md:grid-cols-2">
        <label className="text-xs text-text-dim">{t('Obyekt')} *
          <select className={`${inp} mt-1 block w-full`} value={tanlov} onChange={(e) => { setTanlov(e.target.value); setAosrId(''); }} disabled={qayta}>
            <option value="">—</option>{obyektlar.map((o) => <option key={`${o.aloqa_id}:${o.obyekt_id}`} value={`${o.aloqa_id}:${o.obyekt_id}`}>{o.obyekt_nom} · {o.pudratchi_nom}</option>)}</select>
          <MaydonXato kalit="obyekt" matn={korinadi.obyekt} /></label>
        <label className="text-xs text-text-dim">{t('АОСР (ixtiyoriy)')}
          <select className={`${inp} mt-1 block w-full`} value={aosrId} onChange={(e) => setAosrId(e.target.value)}>
            <option value="">—</option>{joriy?.aosrlar.map((a) => <option key={a.id} value={a.id}>{`№ ${a.raqam ?? a.id}${a.ish_nomi ? ` — ${a.ish_nomi}` : ''}`}</option>)}</select></label>
        {!qayta && <label className="text-xs text-text-dim">{t('Sinov turi')} *
          <select className={`${inp} mt-1 block w-full`} value={turi} onChange={(e) => { setRad(null); setTuri(e.target.value); setQiymat({}); setKublar(['', '', '']); setYoshQolda(false); }}>
            <option value="">—</option>{turlar.map((x) => <option key={x.kalit} value={x.kalit}>{x.nom}</option>)}</select>
          <MaydonXato kalit="turi" matn={korinadi.turi} /></label>}
        <label className="text-xs text-text-dim">{t('Namuna (belgisi)')}<input className={`${inp} mt-1 block w-full`} value={namuna} maxLength={300} onChange={(e) => setNamuna(e.target.value)} /></label>
        {!namunaMaydoni && <label className="text-xs text-text-dim">{t('Namuna soni')}<input inputMode="numeric" className={`${inp} mt-1 block w-full`} value={namunaSoni} onChange={(e) => setNamunaSoni(e.target.value)} /><MaydonXato kalit="namuna_soni" matn={korinadi.namuna_soni} /></label>}
      </div>
      {tur && natijaJ !== 'nomalum' && (
        <OlchovMaydonlari maydonlar={tur.maydonlar} qiymat={qiymat} setQiymat={(k, v) => { setRad(null); setQiymat((x) => ({ ...x, [k]: v })); }}
          kublar={kublar} setKublar={(v) => { setRad(null); setKublar(v); }} sana={sana} yoshQolda={yoshQolda} setYoshQolda={setYoshQolda} xato={korinadi} yoshli={yt} />)}
      {tur && natijaJ !== 'nomalum' && <>
        <TalabYordam sozlama={sozlama} holat={sozlamaHolat} faol maydonlar={yt.erta ? tur.maydonlar.filter((m) => m.kalit !== 'talab_mpa') : tur.maydonlar} qiymat={qiymat} setQiymat={(k, v) => setQiymat((x) => ({ ...x, [k]: v }))}
          manbalar={[['АОСР ish nomi', joriy?.aosrlar.find((a) => String(a.id) === aosrId)?.ish_nomi], ['namuna belgisi', namuna]]} />
        <HukmBlok kublar={kublar} talab={amal.talab_mpa} maslahat={maslahat} natija={natijaJ} standart={qiymat.standart_tahrir || null} />
      </>}
      {oraliqmi && <div className="fz-note fz-note--warn" role="status" data-testid="oraliq-natija"><div className="space-y-1">
          <p className="m-0 font-semibold">{t('Oraliq natija — talab kiritilmagan')}</p>
          <p className="m-0 text-[12px]">{t('{n} kunlik sinov uchun talab jadvalda yo‘q: xulosa chiqarilmaydi va predpisaniya ochilmaydi. Talabni «Sinov navbati» → «Talab jadvali»da kiriting.', { n: yt.yosh ?? 0 })}</p>
          {oldindan && <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void oraliqSaqla()}>{t('Oraliq natijani jurnalga yozish')}</button>}
        </div></div>}
      {!oraliqmi && <div className="space-y-1">
        <div className="text-xs font-semibold">{t('Natija')} *</div>
        <div className="flex flex-wrap items-center gap-3">{(['mos', 'mos_emas', 'nomalum'] as const).map((n) => (
          <label key={n} className="inline-flex items-center gap-1.5 text-sm"><input type="radio" name="lab-yuk-natija" checked={natijaJ === n} onChange={() => { setRad(null); setNatija(n); }} />{t(NATIJA_NOMI[n])}</label>))}
          {maslahat && natijaJ !== maslahat.natija && <button type="button" className="text-[11px] text-accent underline" onClick={() => { setRad(null); setNatija(maslahat.natija); }}>{t('Maslahat')}: {maslahat.natija === 'mos' ? t('mos') : t('mos emas')} ({maslahat.sabab})</button>}</div>
        <MaydonXato kalit="natija" matn={korinadi.natija} />
        {natijaJ === 'nomalum' && <p className="text-[11px] text-warn" data-testid="nomalum-ogoh">{t('Noma‘lum natija «mos» hisoblanmaydi: akt tasdiqlanmaydi, qayta sinov kerak bo‘ladi.')}</p>}
      </div>}
      <div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-text-dim">{t('Protokol №')} *<input className={`${inp} mt-1 block w-full`} value={raqam} onChange={(e) => { setRad(null); setRaqam(e.target.value); }} /><MaydonXato kalit="raqam" matn={korinadi.raqam} /></label>
        <label className="text-xs text-text-dim">{t('Protokol sanasi')}<input type="date" max={bugunToshkent()} className={`${inp} mt-1 block w-full`} value={sana} onChange={(e) => { setRad(null); setSana(e.target.value); }} /><MaydonXato kalit="protokol_sana" matn={korinadi.protokol_sana} /></label>
        <label className="text-xs text-text-dim md:col-span-3">{t('Xulosa')}{natijaJ && natijaJ !== 'mos' ? ' *' : ''}<textarea className={`${inp} mt-1 block h-14 w-full`} value={xulosa} onChange={(e) => { setRad(null); setXulosa(e.target.value); }} /><MaydonXato kalit="xulosa" matn={korinadi.xulosa} /></label>
      </div>
      <div className="space-y-1">
        <div className="text-xs font-semibold">{t('Protokol fayli (PDF / skan)')}</div>
        <p className="m-0 text-[11px] text-text-dim">{t('Kub natijalari kiritilgan bo‘lsa fayl ixtiyoriy: protokol shu ma’lumotdan PDF qilib yaratiladi.')}</p>
        <input type="file" multiple accept=".pdf,image/*" className="block text-xs" aria-label={t('Protokol fayli')} onChange={(e) => { setRad(null); setFayllar(Array.from(e.target.files ?? [])); }} />
        <MaydonXato kalit="fayl" matn={korinadi.fayl} />
      </div>
      {rad && <p role="alert" className="text-sm font-semibold text-danger" data-testid="server-rad">{rad.matn}</p>}
      <div className="flex flex-wrap gap-2">{!oraliqmi && <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void yubor()}>{band ? t('Yuborilmoqda…') : t('Yuklash va taqdim qilish')}</button>}<button type="button" className="fz-btn" onClick={() => setKorish(malumot(true))}>{t('Oldindan ko‘rish')}</button><button type="button" className={tugma} onClick={onYopish}>{t('Yopish')}</button></div>
      {korish && <PaketOynasi p={korish} yopish={() => setKorish(null)} />}
    </div>
  );
}
