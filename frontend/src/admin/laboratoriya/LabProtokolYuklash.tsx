/**
 * LabProtokolYuklash.tsx — laboratoriya protokolni O'ZI yuklaydi: o'z obyekti (o'z laboratoriyasi) yoki taklif etilgan obyekt → (АОСР) → tur, namuna, natija
 * (mos / mos emas / noma'lum), sana, PDF (R2, hujjatYukla) → pudratchiga taqdim. Pul maydonlari yo'q. Noma'lum natija hech qachon «mos» hisoblanmaydi.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { useEffect, useMemo, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { ozProtokolYoz, protokolYukla, sinovTurlariOl, type LabObyekt, type SinovTuri } from '../../api/t2-lab-sorov';
import { protokolFayli } from '../../lib/laboratoriya/protokol-fayl';
import { barchaObyektlarOl, obyektKaliti, obyektNomi } from '../../lib/laboratoriya/lab-obyekt';
import { keshli, useQoralama } from '../../lib/laboratoriya/qoralama';
import { tarmoqXatosi } from '../../lib/laboratoriya/navbat';
import { maydonYuki, natijaMaslahati } from '../../lib/laboratoriya/sinov-maslahat';
import { t } from '../../i18n/til';
import { inp, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { OlchovMaydonlari } from './OlchovMaydonlari';
import { HukmBlok, TalabYordam, useLabSozlama } from './TalabYordam';
import { yoshTalab } from '../../lib/laboratoriya/yosh-talab';
import { oraliqYoz } from '../../api/t2-lab-namuna';
import { PaketOynasi, type PaketMalumot } from './LabPaket';
import { MaydonXato, RoyxatSkeleti, XatoQayta } from './holat';
import { ProtokolFayli, protokolFayllariniYukla, QoralamaBelgisi } from './ProtokolFayli';
import { tizimProtokoliMumkin } from '../../lib/laboratoriya/kub-statistika';
import { protokolTekshir, samaraliQiymat, serverXatosi, sonXatosi } from './protokol-tekshiruv';

type Natija = 'mos' | 'mos_emas' | 'nomalum';
/** Protokol saqlandi, lekin aktga o'zi ulanmadi: nega va endi kim nima qiladi. */
const ULANMADI: Record<string, string> = {
  tasdiqlangan: 'Protokol saqlandi. Aktni PTO tasdiqlagan: protokolni unga PTO ulaydi, u ro‘yxatida ko‘radi',
  yopiq: 'Protokol saqlandi. Akt imzolangan yoki yuborilgan: unga qo‘shilmaydi, PTO ga xabar bering',
  sana_tashqari: 'Protokol saqlandi, aktga ulanmadi: namuna olingan sana akt ishlari davridan tashqarida',
  sana_nomalum: 'Protokol saqlandi. Namuna sanasi yoki akt davri yozilmagan: aktga PTO ulaydi',
  ish_boshqa: 'Protokol saqlandi. Bu akt boshqa ish uchun tuzilgan: aktga PTO ulaydi',
  bir_nechta: 'Protokol saqlandi. Bir nechta akt mos keladi: PTO bittasini tanlaydi',
};
const NATIJA_NOMI: Record<Natija, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum' };

/** Namuna navbatidan ochilganda bor ma'lumot qayta so'ralmaydi. */
export type ProtokolOldindan = { aloqaId: number | null; obyektId: number | null; namuna: string; quymaSana: string; klass: string | null; namunaId: number; kun: 7 | 28; kubSoni?: number };
type Qoralama = { tanlov: string; aosrId: string; turi: string; namuna: string; namunaSoni: string; natija: Natija | ''; raqam: string; sana: string; xulosa: string; qiymat: Record<string, string>; kublar: string[]; yoshQolda: boolean; fayllar: File[] };

export function LabProtokolYuklash({ kompaniyaId, aslSorov, oldindan, labNom, onTayyor, onYopish, uid = null }: { kompaniyaId: number; uid?: number | null; labNom?: string | null; aslSorov?: { id: number; obyektId: number; aosrId: number | null } | null; oldindan?: ProtokolOldindan | null; onTayyor: (n?: { id: number; taqdim_id: number }) => void; onYopish: () => void }) {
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
    const kesh = (x: string) => `lab-${x}:${kompaniyaId}:${uid ?? 0}`;   // internet yo'q bo'lsa forma oxirgi ro'yxat bilan ochiladi
    void Promise.all([keshli(kesh('obyektlar'), () => barchaObyektlarOl(kompaniyaId)), keshli(kesh('turlar'), () => sinovTurlariOl(kompaniyaId))]).then(([o, tr]) => {
      if (!tirik) return;
      if (!o.ok) { setYuklashXato(o.error); return; }
      if (!tr.ok) { setYuklashXato(tr.error); return; }
      const list = o.natija;
      setYuklashXato(''); setObyektlar(list); setTurlar(tr.natija);
      const ushbu = aslSorov ? list.find((x) => x.obyekt_id === aslSorov.obyektId) : oldindan ? list.find((x) => x.obyekt_id === oldindan.obyektId) : list.length === 1 ? list[0] : undefined;
      if (oldindan && tr.natija.some((x) => x.kalit === 'beton_kub')) setTuri('beton_kub');
      if (ushbu) setTanlov(obyektKaliti(ushbu));
      if (aslSorov?.aosrId) setAosrId(String(aslSorov.aosrId));
    });
    return () => { tirik = false; };
  }, [kompaniyaId, aslSorov, tick]); // eslint-disable-line react-hooks/exhaustive-deps -- oldindan faqat birinchi ochilishda

  const joriy = useMemo(() => obyektlar?.find((x) => obyektKaliti(x) === tanlov) ?? null, [obyektlar, tanlov]);
  const tur = turlar.find((x) => x.kalit === turi) ?? null;
  const qayta = aslSorov != null;
  const oz = joriy?.oz === true;
  /* So'rov bo'yicha olingan namunaning 7 kunlik sinovi: xulosa 28 kunlik protokolda (o'sha so'rovda) chiqadi, bu yerda faqat jurnalga yoziladi. */
  const faqatOraliq = !joriy && oldindan?.kun === 7 && !!obyektlar && !obyektlar.some((x) => x.obyekt_id === oldindan.obyektId);
  const qoralama = useQoralama<Qoralama>(`lab-qoralama:${kompaniyaId}:${uid ?? 0}:${aslSorov ? `q${aslSorov.id}` : oldindan ? `n${oldindan.namunaId}-${oldindan.kun}` : 'yangi'}`, !!obyektlar && turlar.length > 0,
    { tanlov, aosrId, turi, namuna, namunaSoni, natija, raqam, sana, xulosa, qiymat, kublar, yoshQolda, fayllar }, (x) => {
      setTanlov(x.tanlov); setAosrId(x.aosrId); setTuri(x.turi); setNamuna(x.namuna); setNamunaSoni(x.namunaSoni); setNatija(x.natija); setRaqam(x.raqam); setSana(x.sana); setXulosa(x.xulosa); setQiymat(x.qiymat); setKublar(x.kublar); setYoshQolda(x.yoshQolda); setFayllar(x.fayllar ?? []);
    });

  const maydonlar = tur?.maydonlar ?? [];
  const xom = samaraliQiymat(maydonlar, qiymat, kublar, sana, yoshQolda);
  const yt = maydonlar.some((m) => m.kalit === 'talab_mpa') ? yoshTalab(xom, xom.yosh_kun, sozlama?.klass_talab) : { erta: false, yosh: null, mpa: '' };
  const oraliqmi = faqatOraliq || (yt.erta && !yt.mpa);
  const amal = yt.erta ? { ...qiymat, talab_mpa: yt.mpa } : qiymat;
  const samarali = yt.erta ? { ...xom, talab_mpa: yt.mpa } : xom;
  const maslahat = tur && natija !== 'nomalum' && !faqatOraliq ? natijaMaslahati(tur.kalit, samarali) : null;
  // Tanlanmagan bo‘lsa natija raqamlardan chiqadi; laboratoriya o‘zgartira oladi.
  const natijaJ: Natija | '' = oraliqmi ? '' : (oz && natija === 'nomalum' ? '' : natija) || maslahat?.natija || '';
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
    void qoralama.tozala();
    onTayyor();
  };
  const yubor = async () => {
    setUrinildi(true); setRad(null);
    const birinchi = forma.obyekt ?? forma.turi ?? forma.natija ?? forma.raqam ?? forma.fayl ?? Object.values(xatolar)[0]?.matn ?? (namunaXato || xulosaXato);
    if (birinchi) { toast(birinchi, 'danger'); return; }
    if (!joriy || !natijaJ) return;
    setBand(true);
    await qoralama.hoziroq();
    const saqlandi = t('Internet yo‘q. Yozganingiz telefonda saqlandi, aloqa kelganda yana yuboring.');
    const yf = await protokolFayllariniYukla(kompaniyaId, fayllar.length ? fayllar : [await protokolFayli(malumot(false))]);
    if (!yf.ok) { setBand(false); toast(yf.tarmoq ? saqlandi : yf.xato, 'danger'); return; }
    if (joriy.oz) {
      if (natijaJ === 'nomalum' || !tur) { setBand(false); return; }
      const z = await ozProtokolYoz(kompaniyaId, { obyektId: joriy.obyekt_id, sinovTuri: tur.kalit, namunaId: oldindan?.namunaId, kun: oldindan?.kun, aosrId: aosrId ? Number(aosrId) : null, natija: natijaJ, protokolRaqam: raqam,
        protokolSana: sana, xulosa, konstruksiya: namuna, maydon: maydonYuki(tur.maydonlar, samarali), documentIds: yf.idlar, operationId: qoralama.operationId() });
      setBand(false);
      if (!z.ok) { if (tarmoqXatosi(z)) { toast(saqlandi, 'danger'); return; } const x = serverXatosi(z.code, z.error, maydonlar); setRad(x); toast(x.matn, 'danger'); return; }
      toast(z.natija.qayta ? t('Bu protokol avval yuborilgan edi') : natijaJ !== 'mos' ? t('Protokol yozildi: natija «mos emas», aktga ilova qilinmadi')
        : z.natija.aosr_id ? t('Protokol yozildi va АОСР № {n} ga ilova qilindi', { n: z.natija.aosr_raqam ?? z.natija.aosr_id }) : t(ULANMADI[z.natija.aosr_sabab ?? ''] ?? 'Protokol yozildi. Akt tuzilganda yoki tanlanganda ilova bo‘ladi'), natijaJ === 'mos' && !z.natija.aosr_sabab ? 'ok' : 'warn');
      void qoralama.tozala();
      onTayyor();
      return;
    }
    const son = namunaMaydoni ? samarali.namuna_soni : namunaSoni;
    const r = await protokolYukla(kompaniyaId, { aloqaId: joriy.aloqa_id, obyektId: joriy.obyekt_id, sinovTuri: qayta ? undefined : turi, aosrId: aosrId ? Number(aosrId) : null, namuna, natija: natijaJ,
      protokolRaqam: raqam, protokolSana: sana, xulosa, maydon: natijaJ !== 'nomalum' && tur ? maydonYuki(tur.maydonlar, samarali) : {}, namunaSoni: son ? Number(son) : null,
      documentIds: yf.idlar, aslSorovId: aslSorov?.id ?? null, operationId: qoralama.operationId() });
    setBand(false);
    if (!r.ok && tarmoqXatosi(r)) { toast(saqlandi, 'danger'); return; }
    if (!r.ok) { const x = serverXatosi(r.code, r.error, maydonlar); setRad(x); toast(x.matn, 'danger'); return; }
    toast(r.natija.qayta ? t('Bu protokol avval yuborilgan edi') : natijaJ === 'mos' ? t('Protokol yuborildi — pudratchiga taqdim qilindi') : t('Protokol yuborildi — pudratchiga predpisaniya ochildi, akt tasdiqlanmaydi'), natijaJ === 'mos' ? 'ok' : 'warn');
    void qoralama.tozala();
    onTayyor(r.natija);
  };

  if (yuklashXato) return <XatoQayta matn={yuklashXato} qayta={() => { setYuklashXato(''); setObyektlar(null); setTick((x) => x + 1); }} />;
  if (!obyektlar) return <RoyxatSkeleti qatorlar={3} />;
  if (!obyektlar.length && !faqatOraliq) return <p className="fz-note fz-note--warn" role="status">{t('Sizni hech bir obyektga taklif qilishmagan. Pudratchi «Tomonlar» sahifasida sizga «Laboratoriya protokolini yuklash» ruxsatini berishi kerak.')}</p>;
  return (
    <div className="space-y-3" data-testid="lab-yuklash" onChangeCapture={qoralama.tegildi}>
      {qoralama.tiklandi && <QoralamaBelgisi tashla={() => { void qoralama.tozala().then(onYopish); }} />}
      {!faqatOraliq && <div className="grid gap-2 md:grid-cols-2">
        <label className="text-xs text-text-dim">{t('Obyekt')} *
          <select className={`${inp} mt-1 block w-full`} value={tanlov} onChange={(e) => { setTanlov(e.target.value); setAosrId(''); }} disabled={qayta}>
            <option value="">—</option>{obyektlar.map((o) => <option key={obyektKaliti(o)} value={obyektKaliti(o)}>{obyektNomi(o)}</option>)}</select>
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
      </div>}
      {tur && natijaJ !== 'nomalum' && (
        <OlchovMaydonlari maydonlar={tur.maydonlar} qiymat={qiymat} setQiymat={(k, v) => { setRad(null); setQiymat((x) => ({ ...x, [k]: v })); }}
          kublar={kublar} setKublar={(v) => { setRad(null); setKublar(v); }} sana={sana} yoshQolda={yoshQolda} setYoshQolda={setYoshQolda} xato={korinadi} yoshli={yt} />)}
      {tur && natijaJ !== 'nomalum' && <>
        <TalabYordam sozlama={sozlama} holat={sozlamaHolat} faol maydonlar={yt.erta ? tur.maydonlar.filter((m) => m.kalit !== 'talab_mpa') : tur.maydonlar} qiymat={qiymat} setQiymat={(k, v) => setQiymat((x) => ({ ...x, [k]: v }))}
          manbalar={[['АОСР ish nomi', joriy?.aosrlar.find((a) => String(a.id) === aosrId)?.ish_nomi], ['namuna belgisi', namuna]]} />
        <HukmBlok kublar={kublar} talab={amal.talab_mpa} maslahat={maslahat} natija={natijaJ} standart={qiymat.standart_tahrir || null} />
      </>}
      {oraliqmi && <div className="fz-note fz-note--warn" role="status" data-testid="oraliq-natija"><div className="space-y-1">
          <p className="m-0 font-semibold">{faqatOraliq ? t('Oraliq natija: xulosa 28 kunlik protokolda chiqadi') : t('Oraliq natija — talab kiritilmagan')}</p>
          {!faqatOraliq && <p className="m-0 text-[12px]">{t('{n} kunlik sinov uchun talab jadvalda yo‘q: xulosa chiqarilmaydi va predpisaniya ochilmaydi. Talabni «Sinov navbati» → «Talab jadvali»da kiriting.', { n: yt.yosh ?? 0 })}</p>}
          {oldindan && <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void oraliqSaqla()}>{t('Oraliq natijani jurnalga yozish')}</button>}
        </div></div>}
      {!oraliqmi && <div className="space-y-1">
        <div className="text-xs font-semibold">{t('Natija')} *</div>
        <div className="flex flex-wrap items-center gap-3">{(oz ? ['mos', 'mos_emas'] as const : ['mos', 'mos_emas', 'nomalum'] as const).map((n) => (
          <label key={n} className="inline-flex items-center gap-1.5 text-sm"><input type="radio" name="lab-yuk-natija" checked={natijaJ === n} onChange={() => { setRad(null); setNatija(n); }} />{t(NATIJA_NOMI[n])}</label>))}
          {maslahat && natijaJ !== maslahat.natija && <button type="button" className="text-[11px] text-accent underline" onClick={() => { setRad(null); setNatija(maslahat.natija); }}>{t('Maslahat')}: {maslahat.natija === 'mos' ? t('mos') : t('mos emas')} ({maslahat.sabab})</button>}</div>
        <MaydonXato kalit="natija" matn={korinadi.natija} />
        {natijaJ === 'nomalum' && <p className="text-[11px] text-warn" data-testid="nomalum-ogoh">{t('Noma‘lum natija «mos» hisoblanmaydi: akt tasdiqlanmaydi, qayta sinov kerak bo‘ladi.')}</p>}
      </div>}
      {!faqatOraliq && <><div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-text-dim">{t('Protokol №')} *<input className={`${inp} mt-1 block w-full`} value={raqam} onChange={(e) => { setRad(null); setRaqam(e.target.value); }} /><MaydonXato kalit="raqam" matn={korinadi.raqam} /></label>
        <label className="text-xs text-text-dim">{t('Protokol sanasi')}<input type="date" max={bugunToshkent()} className={`${inp} mt-1 block w-full`} value={sana} onChange={(e) => { setRad(null); setSana(e.target.value); }} /><MaydonXato kalit="protokol_sana" matn={korinadi.protokol_sana} /></label>
        <label className="text-xs text-text-dim md:col-span-3">{t('Xulosa')}{natijaJ && natijaJ !== 'mos' ? ' *' : ''}<textarea className={`${inp} mt-1 block h-14 w-full`} value={xulosa} onChange={(e) => { setRad(null); setXulosa(e.target.value); }} /><MaydonXato kalit="xulosa" matn={korinadi.xulosa} /></label>
      </div>
      <ProtokolFayli fayllar={fayllar} setFayllar={(f) => { setRad(null); setFayllar(f); }} xato={korinadi.fayl} /></>}
      {rad && <p role="alert" className="text-sm font-semibold text-danger" data-testid="server-rad">{rad.matn}</p>}
      <div className="flex flex-wrap gap-2">{!oraliqmi && <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void yubor()}>{band ? t('Yuborilmoqda…') : oz ? t('Protokolni saqlash') : t('Yuklash va taqdim qilish')}</button>}<button type="button" className="fz-btn" onClick={() => setKorish(malumot(true))}>{t('Oldindan ko‘rish')}</button><button type="button" className={tugma} onClick={onYopish}>{t('Yopish')}</button></div>
      {korish && <PaketOynasi p={korish} yopish={() => setKorish(null)} />}
    </div>
  );
}
