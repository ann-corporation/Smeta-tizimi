/**
 * ProtokolForma.tsx — laboratoriya protokolni to'ldiradi: tur bo'yicha tuzilgan maydonlar, natija (mos / mos emas), fayl (R2), hisob-faktura.
 * Natija maslahati taklif; qiymatga zid «Mos» yuborilmaydi (protokol-tekshiruv). Yuborilgach protokol АОSR va ish qatoriga avtomat ilova bo'ladi.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { Kiritma } from '../../umumiy/ui/Sahifa';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { natijaYubor, sorovTafsilotOl, type SorovTafsilot } from '../../api/t2-lab-sorov';
import { protokolFayli, TIZIM_FAYL_BOSHI } from '../../lib/laboratoriya/protokol-fayl';
import { protokolFayllariniYukla } from '../../lib/laboratoriya/fayl-yukla';
import { keshli, useQoralama } from '../../lib/laboratoriya/qoralama';
import { tarmoqXatosi } from '../../lib/laboratoriya/navbat';
import { maydonYuki, natijaMaslahati } from '../../lib/laboratoriya/sinov-maslahat';
import { t } from '../../i18n/til';
import { inp, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { DiskdanTanlashTugma } from '../../hujjat-maydoni/DiskdanTanlash';
import { OlchovMaydonlari } from './OlchovMaydonlari';
import { HukmBlok, TalabYordam, useLabSozlama } from './TalabYordam';
import { yoshTalab } from '../../lib/laboratoriya/yosh-talab';
import { PaketOynasi, type PaketMalumot } from './LabPaket';
import { ProtokolKarta } from './ProtokolKarta';
import { ProtokolFayli, QoralamaBelgisi } from './ProtokolFayli';
import { MaydonXato, RoyxatSkeleti, XatoQayta } from './holat';
import { tizimProtokoliMumkin } from '../../lib/laboratoriya/kub-statistika';
import { KUB_KALIT, protokolTekshir, samaraliQiymat, serverXatosi, sonOqi, yoshKun } from './protokol-tekshiruv';

const pulsiz = (x: SorovTafsilot): SorovTafsilot => ({ ...x, sorov: { ...x.sorov, summa: null, invoys_raqam: null, invoys_sana: null } });

const QARZ_MATNI: Record<string, string> = {
  yozildi: 'Hisob pudratchining qarzdorligiga yozildi',
  shartnoma_yoq: 'Pudratchida laboratoriya shartnomasi yo‘q — qarzga yozilmadi',
  shartnoma_noaniq: 'Pudratchida bir nechta laboratoriya shartnomasi — qarzga yozilmadi',
  summa_yoq: '',
};

/** Namuna navbatidan ochilganda: quyish sanasi, klass va kub soni qayta so'ralmaydi. */
export type NamunaMalumoti = { quymaSana: string; klass: string | null; kubSoni: number };
type Qoralama = { qiymat: Record<string, string>; kublar: string[]; yoshQolda: boolean; natija: 'mos' | 'mos_emas' | 'nomalum' | ''; raqam: string; sana: string; xulosa: string; muddat: string; fayllar: File[] };

export function ProtokolForma({ kompaniyaId, id, onTayyor, namuna, uid = null }: { kompaniyaId: number; id: number; onTayyor: () => void; namuna?: NamunaMalumoti | null; uid?: number | null }) {
  const [d, setD] = useState<SorovTafsilot | null>(null);
  const [qiymat, setQiymat] = useState<Record<string, string>>({});
  const [kublar, setKublar] = useState<string[]>(['', '', '']);
  const [yoshQolda, setYoshQolda] = useState(false);
  const [natija, setNatija] = useState<'mos' | 'mos_emas' | 'nomalum' | ''>('');
  const [raqam, setRaqam] = useState('');
  const [sana, setSana] = useState(bugunToshkent());
  const [xulosa, setXulosa] = useState('');
  const [summa, setSumma] = useState('');
  const [invRaqam, setInvRaqam] = useState('');
  const [invSana, setInvSana] = useState('');
  const [muddat, setMuddat] = useState(() => bugunToshkent(new Date(Date.now() + 7 * 86400000)));
  const [fayllar, setFayllar] = useState<File[]>([]);
  const [band, setBand] = useState(false);
  const [urinildi, setUrinildi] = useState(false);
  const [rad, setRad] = useState<{ maydon: string | null; matn: string } | null>(null);
  const [yuklashXato, setYuklashXato] = useState('');
  const [korish, setKorish] = useState<PaketMalumot | null>(null);

  const { sozlama, holat: sozlamaHolat } = useLabSozlama(kompaniyaId);
  const namunaRef = useRef(namuna); namunaRef.current = namuna;
  /* Faqat birinchi yozuv qoralama bo'ladi: yuborilgan protokolni tahrirlashda server holati asos. */
  const birinchi = !!d && d.sorov.id === id && d.sorov.men_laboratoriyaman && d.sorov.natija === 'kutilmoqda' && d.sorov.holat === 'ochiq';
  const qoralama = useQoralama<Qoralama>(birinchi ? `lab-qoralama:${kompaniyaId}:${uid ?? 0}:s${id}` : null, birinchi, { qiymat, kublar, yoshQolda, natija, raqam, sana, xulosa, muddat, fayllar }, (x) => {
    setQiymat(x.qiymat); setKublar(x.kublar); setYoshQolda(x.yoshQolda); setNatija(x.natija); setRaqam(x.raqam); setSana(x.sana); setXulosa(x.xulosa); setMuddat(x.muddat); setFayllar(x.fayllar ?? []);
  });

  const ol = useCallback(async () => {
    /* Internet yo'q bo'lsa oxirgi ko'rinish ochiladi. Pul telefonda saqlanmaydi. */
    const r = await keshli(`lab-sorov:${kompaniyaId}:${uid ?? 0}:${id}`, () => sorovTafsilotOl(kompaniyaId, id), pulsiz);
    if (!r.ok) { setYuklashXato(r.error); return; }
    const s = r.natija?.sorov;
    if (!s || !Array.isArray(s.maydonlar) || !Array.isArray(r.natija.hujjatlar)) { setYuklashXato(t('Server noto‘g‘ri javob qaytardi')); return; }
    setYuklashXato('');
    setD(r.natija);
    const bilamiz: Record<string, string> = s.natija !== 'kutilmoqda' ? {} : { ...(namunaRef.current ? { quyma_sana: namunaRef.current.quymaSana, namuna_soni: String(namunaRef.current.kubSoni), ...(namunaRef.current.klass ? { marka_sinf: namunaRef.current.klass } : {}) } : s.namuna_soni ? { namuna_soni: String(s.namuna_soni) } : {}) };
    const q = { ...Object.fromEntries(Object.entries(bilamiz).filter(([k]) => s.maydonlar.some((m) => m.kalit === k))), ...Object.fromEntries(Object.entries(s.natija_maydon ?? {}).map(([k, v]) => [k, String(v)])) };
    setQiymat(q);
    setKublar(q.kub1_mpa || q.kub2_mpa || q.kub3_mpa ? [q.kub1_mpa ?? '', q.kub2_mpa ?? '', q.kub3_mpa ?? ''] : [q[KUB_KALIT] ?? '', '', '']);
    const hisob = yoshKun(q.quyma_sana, s.protokol_sana);
    setYoshQolda(!!q.yosh_kun && hisob != null && sonOqi(q.yosh_kun) !== hisob);
    setNatija(s.natija === 'kutilmoqda' ? '' : s.natija);
    setRaqam(s.protokol_raqam ?? ''); setXulosa(s.xulosa ?? ''); setSumma(s.summa == null ? '' : String(s.summa));
    setInvRaqam(s.invoys_raqam ?? ''); setInvSana(s.invoys_sana ?? ''); setFayllar([]);
    setUrinildi(false); setRad(null);
    if (s.protokol_sana) setSana(s.protokol_sana);
  }, [kompaniyaId, id, uid]);
  useEffect(() => { setD(null); setYuklashXato(''); void ol(); }, [ol]);

  const xom = useMemo<Record<string, string>>(() => (d ? samaraliQiymat(d.sorov.maydonlar, qiymat, kublar, sana, yoshQolda) : {}), [d, qiymat, kublar, sana, yoshQolda]);
  const yt = d && d.sorov.natija === 'kutilmoqda' && d.sorov.maydonlar.some((m) => m.kalit === 'talab_mpa') ? yoshTalab(xom, xom.yosh_kun, sozlama?.klass_talab) : { erta: false, yosh: null, mpa: '' };
  const oraliqmi = yt.erta && !yt.mpa;
  const amal = yt.erta ? { ...qiymat, talab_mpa: yt.mpa } : qiymat;
  const samarali = useMemo<Record<string, string>>(() => (yt.erta ? { ...xom, talab_mpa: yt.mpa } : xom), [xom, yt.erta, yt.mpa]);
  const maslahat = useMemo(() => (d ? natijaMaslahati(d.sorov.sinov_turi, samarali) : null), [d, samarali]);
  if (yuklashXato) return <XatoQayta matn={yuklashXato} qayta={() => { setYuklashXato(''); void ol(); }} />;
  if (!d) return <RoyxatSkeleti qatorlar={3} />;
  const s = d.sorov;
  const yopiq = s.holat !== 'ochiq' && s.holat !== 'bajarildi';

  // Tanlanmagan bo‘lsa natija raqamlardan chiqadi; laboratoriya o‘zgartira oladi (zid «Mos» baribir yuborilmaydi).
  const natijaJ = oraliqmi ? '' : natija || maslahat?.natija || '';
  const xatolar = protokolTekshir({ sinovTuri: s.sinov_turi, maydonlar: s.maydonlar, qiymat: amal, kublar, natija: natijaJ, sana, bugun: bugunToshkent() });
  const forma: Record<string, string> = {};
  if (!natijaJ) forma.natija = t('Natijani tanlang: mos yoki mos emas');
  if (!raqam.trim()) forma.raqam = t('Protokol raqamini kiriting');
  /* Kub natijasi bor bo'lsa fayl ixtiyoriy: fayl yo'q yoki oldingisini tizim yaratgan — protokol hozirgi ma'lumotdan yaratiladi. */
  const eskiTizim = d.hujjatlar.some((h) => h.document_id === s.fayl_document_id && !!h.fayl?.startsWith(TIZIM_FAYL_BOSHI));
  const tizimYaratadi = !fayllar.length && (!s.fayl_document_id || eskiTizim) && tizimProtokoliMumkin(kublar, natijaJ);
  if (!fayllar.length && !s.fayl_document_id && !tizimYaratadi) forma.fayl = t('Protokol faylini (PDF / skan) biriktiring');
  const malumot = (qoralama: boolean): PaketMalumot => ({ qoralama, raqam, sana, sinov: s.sinov_nom, obyekt: s.obyekt_nom, pudratchi: s.beruvchi_nom, laboratoriya: s.lab_nom,
    konstruksiya: [s.konstruksiya ?? s.namuna, s.joy].filter(Boolean).join(' · ') || null, aosr: s.aosr_raqam, maydon: samarali, kublar: kublar.filter((x) => x.trim()), standart: qiymat.standart_tahrir || null, natija: natijaJ, xulosa, oraliq: oraliqmi });
  if ((natijaJ === 'mos_emas' || natijaJ === 'nomalum') && xulosa.trim().length < 3) forma.xulosa = t('«Mos emas» yoki «noma‘lum» uchun xulosa yozing');
  const summaSon = sonOqi(summa);
  const summaXato = !summa.trim() ? '' : summaSon == null ? t('Son kerak') : summaSon < 0 || summaSon > 1e12 ? t('Summa manfiy yoki juda katta bo‘lmasligi kerak') : '';
  const korinadi: Record<string, string> = {};
  if (urinildi) Object.assign(korinadi, forma);
  for (const [k, v] of Object.entries(xatolar)) if (urinildi || !v.bosh) korinadi[k] = v.matn;
  if (summaXato) korinadi.summa = summaXato;
  if (rad?.maydon && !korinadi[rad.maydon]) korinadi[rad.maydon] = rad.matn;

  const yubor = async () => {
    setUrinildi(true); setRad(null);
    const kamchilik = forma.natija ?? forma.raqam ?? forma.fayl ?? Object.values(xatolar)[0]?.matn ?? (forma.xulosa || summaXato);
    if (kamchilik) { toast(kamchilik, 'danger'); return; }
    if (!natijaJ) return;
    setBand(true);
    if (birinchi) await qoralama.hoziroq();
    const yf = await protokolFayllariniYukla(kompaniyaId, tizimYaratadi ? [await protokolFayli(malumot(false))] : fayllar);
    if (!yf.ok) { setBand(false); toast(yf.tarmoq && birinchi ? t('Internet yo‘q. Yozganingiz telefonda saqlandi, aloqa kelganda yana yuboring.') : yf.xato, 'danger'); return; }
    const r = await natijaYubor(kompaniyaId, { murojaatId: s.id, versiya: s.versiya, natija: natijaJ, protokolRaqam: raqam, protokolSana: sana, maydon: natijaJ === 'nomalum' ? {} : maydonYuki(s.maydonlar, samarali),
      xulosa, summa, invoysRaqam: invRaqam, invoysSana: invSana, bartarafMuddati: muddat, documentIds: yf.idlar });
    setBand(false);
    if (!r.ok && tarmoqXatosi(r) && birinchi) { toast(t('Internet yo‘q. Yozganingiz telefonda saqlandi, aloqa kelganda yana yuboring.'), 'danger'); return; }
    if (!r.ok) { const x = serverXatosi(r.code, r.error, s.maydonlar); setRad(x); toast(x.matn, 'danger'); return; }
    toast(natijaJ !== 'mos' ? t('Protokol yuborildi — pudratchiga predpisaniya ochildi') : s.aosr_raqam ? t('Protokol yuborildi va АОСР ga ilova qilindi') : t('Protokol yuborildi'), 'ok');
    void qoralama.tozala();
    const q = QARZ_MATNI[r.natija.qarz];
    if (q) toast(t(q), r.natija.qarz === 'yozildi' ? 'ok' : 'warn');
    onTayyor(); void ol();
  };

  return (
    <div className="space-y-3" data-testid="protokol-forma" onChangeCapture={qoralama.tegildi}>
      <div className="space-y-0.5">
        <div className="text-sm font-semibold">{s.sinov_nom}{s.konstruksiya ? ` — ${s.konstruksiya}` : ''}</div>
        <div className="text-xs text-text-dim">{s.beruvchi_nom} · {s.obyekt_nom ?? '—'}{s.ish_nomi && s.ish_nomi !== s.konstruksiya ? ` · ${s.ish_nomi}` : ''}{s.aosr_raqam ? ` · АОСР № ${s.aosr_raqam}` : ''}{s.joy ? ` · ${s.joy}` : ''}{s.namuna_soni ? ` · ${t('namuna')}: ${s.namuna_soni}` : ''}{s.muddat ? ` · ${t('muddat')}: ${s.muddat}` : ''}</div>
        {s.matn && <p className="whitespace-pre-wrap rounded border border-border px-2 py-1 text-xs">{s.matn}</p>}
      </div>
      {!s.men_laboratoriyaman && (
        <div className="space-y-1 text-sm" data-testid="protokol-korish">
          {s.natija === 'kutilmoqda' ? <div>{t('Natija')}: <b>{t('Kutilmoqda')}</b></div> : <ProtokolKarta d={d} />}
          {s.predpisaniya_id != null && <p className="text-xs text-danger">{t('Predpisaniya ochilgan — «Murojaatlar» sahifasida; tuzatgach qayta sinov so‘rang.')}</p>}
        </div>
      )}
      {s.men_laboratoriyaman && s.natija !== 'kutilmoqda' && <ProtokolKarta d={d} />}
      {s.men_laboratoriyaman && yopiq && (
        <p className="text-sm text-text-dim">{t('So‘rov yopilgan — tahrirlab bo‘lmaydi.')}</p>
      )}
      {s.men_laboratoriyaman && !yopiq && (
        <>
          {qoralama.tiklandi && <QoralamaBelgisi tashla={() => { void qoralama.tozala().then(ol).then(qoralama.qaytaOch); }} />}
          <OlchovMaydonlari maydonlar={s.maydonlar} qiymat={qiymat} setQiymat={(k, v) => { setRad(null); setQiymat((x) => ({ ...x, [k]: v })); }}
            kublar={kublar} setKublar={(v) => { setRad(null); setKublar(v); }} sana={sana} yoshQolda={yoshQolda} setYoshQolda={setYoshQolda} xato={korinadi} yoshli={yt} />
          <TalabYordam key={s.id} sozlama={sozlama} holat={sozlamaHolat} faol={s.natija === 'kutilmoqda'} maydonlar={yt.erta ? s.maydonlar.filter((m) => m.kalit !== 'talab_mpa') : s.maydonlar} qiymat={qiymat} setQiymat={(k, v) => setQiymat((x) => ({ ...x, [k]: v }))}
            manbalar={[['konstruksiya nomi', s.konstruksiya], ['so‘rov matni', s.matn], ['ish joyi', s.joy]]} />
          <HukmBlok kublar={kublar} talab={amal.talab_mpa} maslahat={maslahat} natija={natijaJ} standart={qiymat.standart_tahrir || null} />
          {oraliqmi && <div className="fz-note fz-note--warn" role="status" data-testid="oraliq-natija"><div className="space-y-1">
          <p className="m-0 font-semibold">{t('Oraliq natija — talab kiritilmagan')}</p>
          <p className="m-0 text-[12px]">{t('{n} kunlik sinov uchun talab jadvalda yo‘q: xulosa chiqarilmaydi va predpisaniya ochilmaydi. Talabni «Sinov navbati» → «Talab jadvali»da kiriting.', { n: yt.yosh ?? 0 })}</p>
        </div></div>}
          {!oraliqmi && <div className="space-y-1">
            <div className="text-xs font-semibold">{t('Natija')} *</div>
            <div className="flex flex-wrap items-center gap-3">
              {(['mos', 'mos_emas', 'nomalum'] as const).map((n) => (
                <label key={n} className="inline-flex items-center gap-1.5 text-sm"><input type="radio" name="lab-natija" checked={natijaJ === n} onChange={() => { setRad(null); setNatija(n); }} />{n === 'mos' ? t('Mos') : n === 'mos_emas' ? t('Mos emas') : t('Noma‘lum')}</label>))}
              {maslahat && natijaJ !== maslahat.natija && (
                <button type="button" className="text-[11px] text-accent underline" onClick={() => { setRad(null); setNatija(maslahat.natija); }}>
                  {t('Maslahat')}: {maslahat.natija === 'mos' ? t('mos') : t('mos emas')} ({maslahat.sabab})</button>)}
            </div>
            <MaydonXato kalit="natija" matn={korinadi.natija} />
          </div>}
          <div className="grid gap-2 md:grid-cols-3">
            <label className="text-xs text-text-dim">{t('Protokol №')} *<input className={`${inp} mt-1 block w-full`} value={raqam} onChange={(e) => { setRad(null); setRaqam(e.target.value); }} /><MaydonXato kalit="raqam" matn={korinadi.raqam} /></label>
            <label className="text-xs text-text-dim">{t('Protokol sanasi')}<input type="date" max={bugunToshkent()} className={`${inp} mt-1 block w-full`} value={sana} onChange={(e) => { setRad(null); setSana(e.target.value); }} /><MaydonXato kalit="protokol_sana" matn={korinadi.protokol_sana} /></label>
            {natijaJ !== 'mos' && natijaJ !== '' && <label className="text-xs text-text-dim">{t('Bartaraf etish muddati')}<input type="date" className={`${inp} mt-1 block w-full`} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></label>}
            <label className="text-xs text-text-dim md:col-span-3">{t('Xulosa')}{natijaJ === 'mos_emas' || natijaJ === 'nomalum' ? ' *' : ''}<textarea className={`${inp} mt-1 block h-14 w-full`} value={xulosa} onChange={(e) => { setRad(null); setXulosa(e.target.value); }} /><MaydonXato kalit="xulosa" matn={korinadi.xulosa} /></label>
            {s.pul_korinadi !== false && <>
            <label className="text-xs text-text-dim">{t('Hisob summasi (QQS bilan)')}<span className="mt-1 block"><Kiritma tur="money" qiymat={summa} ozgardi={(v) => { setRad(null); setSumma(v); }} /></span><MaydonXato kalit="summa" matn={korinadi.summa} /></label>
            <label className="text-xs text-text-dim">{t('Hisob-faktura №')}<input className={`${inp} mt-1 block w-full`} value={invRaqam} onChange={(e) => setInvRaqam(e.target.value)} /></label>
            <label className="text-xs text-text-dim">{t('Hisob-faktura sanasi')}<input type="date" className={`${inp} mt-1 block w-full`} value={invSana} onChange={(e) => setInvSana(e.target.value)} /></label></>}
          </div>
          <ProtokolFayli fayllar={fayllar} setFayllar={(f) => { setRad(null); setFayllar(f); }} xato={korinadi.fayl} yon={<DiskdanTanlashTugma kopmi accept=".pdf,image/*" onFayllar={(f) => { qoralama.tegildi(); setFayllar(f); }} />}
            mavjud={d.hujjatlar.length > 0 && <ul>{d.hujjatlar.map((h) => (
              <li key={h.document_id} className="text-xs"><KorishHavola className="text-accent underline" url={hujjatYuklabOlishUrl(h.document_id)} nom={h.fayl} kalit={`doc:${h.document_id}`}><Paperclip size={11} className="mr-1 inline" />{h.fayl ?? `#${h.document_id}`}</KorishHavola></li>))}</ul>} />
          {rad && <p role="alert" className="text-sm font-semibold text-danger" data-testid="server-rad">{rad.matn}</p>}
          <div className="flex flex-wrap gap-2">
            {!oraliqmi && <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void yubor()}>{band ? t('Yuborilmoqda…') : s.natija === 'kutilmoqda' ? t('Protokolni yuborish') : t('Protokolni yangilash')}</button>}
            <button type="button" className="fz-btn" onClick={() => setKorish(malumot(true))}>{t('Oldindan ko‘rish')}</button>
          </div>
          {korish && <PaketOynasi p={korish} yopish={() => setKorish(null)} />}
        </>
      )}
    </div>
  );
}
