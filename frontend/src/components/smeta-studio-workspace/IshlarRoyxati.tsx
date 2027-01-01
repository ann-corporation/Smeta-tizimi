/**
 * Ishlar ro‘yxati → smeta, AI’siz: fayl (Excel / Word / matnli PDF) yoki qo‘yilgan matn shu brauzerda o‘qiladi, har satrga norma
 * taklif qilinadi, foydalanuvchi tuzatadi va TAYYOR qatorlarni bitta (undo qilinadigan) buyruq bilan smetaga qo‘shadi.
 * Pullik model chaqirilmaydi: o‘qish va moslash — lib/smeta-royxat, moslash worker’i — Smetachi AI bilan umumiy.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { smetaTajribaYoz } from '../../api/smeta-ai';
import { DiskdanTanlashTugma } from '../../hujjat-maydoni/DiskdanTanlash';
import type { StudioCommand } from '../../lib/smeta-studio/commands';
import type { EstimateDoc } from '../../lib/smeta-studio/model';
import { includedWorkReviews } from '../../lib/smeta-ai/included-work';
import { xotiraOl, xotiraSaqla, xotiraYoz } from '../../lib/smeta-ai/norm-xotira';
import { StudioMoslashFonda } from '../../lib/smeta-ai/studio-moslash-fonda';
import { bepulNarxTaklif } from '../../lib/smeta-studio/narx-rejim';
import { xotiraMatni, type AiKatalog } from '../../lib/smeta-ai/worker';
import { hajmTasdiqla, hajmYakkaTasdiq, ichidaJavobi, izohJavobi, normaJavobi, normaTasdiqla, savollar, ustunJavobi } from '../../lib/smeta-royxat/savollar';
import { hajmQoy, izohKutadi, normaTanla, royxatMosla, royxatQoshish } from '../../lib/smeta-royxat/moslash';
import { royxatFayldan, royxatMatndan } from '../../lib/smeta-royxat/oqish';
import type { OtkazilganSatr, RoyxatNatija, RoyxatQatori, RoyxatXatosi } from '../../lib/smeta-royxat/turlar';
import { bekorQilingan, HOLAT_NOMI, HOLATLAR, holatEslab, holatOl, holatYoz, korinishHolati, manbaMatni, nusxalar, qatorlarniQoy, royxatKaliti, satrdanIsh, yangiHolat, type KorinishHolati, type QoshilganGuruh, type RoyxatHolati } from './IshlarRoyxatiHolat';
import { IshlarRoyxatiQator, type QatorAmallari } from './IshlarRoyxatiQator';
import { IshlarRoyxatiSavollar, type SavolAmallari } from './IshlarRoyxatiSavollar';

const FAYLLAR = '.xlsx,.xls,.xlsm,.docx,.pdf,.dxf', OQILADI = /\.(xlsx|xls|xlsm|docx|pdf|dxf)$/i;
/** Birdan ko‘rsatiladigan qatorlar: katta ro‘yxatda ham yozish sekinlashmaydi, qolgani tugma bilan ochiladi. */
const QADAM = 150;
const XATO: Record<RoyxatXatosi, () => string> = {
  FAYL_TURI: () => t('Bu turdagi fayl o‘qilmaydi. Excel (.xlsx, .xls), Word (.docx), PDF yoki DXF tanlang. Eski .doc faylni Word’da .docx, .dwg chizmani AutoCAD’da .dxf qilib saqlang.'),
  DXF_IKKILIK: () => t('Bu DXF ikkilik (binary) ko‘rinishda saqlangan. AutoCAD’da «Save as» orqali oddiy matnli DXF qilib saqlang va qayta yuklang.'),
  FAYL_KATTA: () => t('Fayl juda katta. Ishlar ro‘yxati turgan varaqni alohida faylga saqlab yuklang yoki jadvalni nusxalab pastdagi maydonga qo‘ying.'),
  FAYL_BUZUQ: () => t('Fayl ochilmadi: u buzilgan yoki parol bilan yopilgan. Uni o‘z dasturida ochib, qayta saqlang va yana yuklang.'),
  MATN_QATLAMI_YOQ: () => t('Bu fayl rasm (skaner qilingan): ichidagi yozuvni AI’siz o‘qib bo‘lmaydi. Ro‘yxatning Excel yoki Word faylini so‘rab oling.'),
  JADVAL_TOPILMADI: () => t('Faylda ishlar ro‘yxati topilmadi. Ish nomi, birligi va miqdori ustunlari bor jadvalni yuklang yoki uni nusxalab pastdagi maydonga qo‘ying.'),
};
const SATR_SABABI: Record<OtkazilganSatr['sabab'], () => string> = { SARLAVHA: () => t('sarlavha'), JAMI: () => t('jami qatori'), RESURS: () => t('resurs, ish emas'),
  IZOH: () => t('izoh'), TANILMADI: () => t('tanilmadi'), YASHIRIN: () => t('Excel’da yashirilgan'), NUSXA: () => t('chizmaning eski tahriri yoki takrori') };

type Props = {
  doc: EstimateDoc; katalog: AiKatalog | null; kompaniyaId: number | null;
  command: (c: StudioCommand) => boolean; newId: () => string; onClose: () => void;
  /** Suhbatdan «AI’siz ro‘yxat qilib o‘qish» bilan kelgan fayl (asl nusxasi u yerda saqlangan). */
  fayl?: File | null;
};

export default function IshlarRoyxati(props: Props) {
  const { doc, katalog, kompaniyaId, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [band, setBand] = useState(false);
  useEffect(() => {
    const oldingi = document.activeElement, d = dialog.current;
    if (d && !d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
    return () => { if (oldingi instanceof HTMLElement) oldingi.focus(); };
  }, []);
  const kalit = katalog && kompaniyaId != null ? royxatKaliti(kompaniyaId, doc.draftId, katalog.manifest.revision) : null;
  return <dialog ref={dialog} className="studio-royxat" aria-label={t('Ishlar ro‘yxatini smetaga aylantirish')} onCancel={e => { e.preventDefault(); if (!band) onClose(); }}>
    <header className="studio-royxat__bosh">
      <div><h2>{t('Ishlar ro‘yxatini smetaga aylantirish')}</h2><p>{t('AI’siz: token sarflanmaydi. Tizim normani taklif qiladi, qarorni siz tasdiqlaysiz.')}</p></div>
      <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={onClose}>{t('Yopish')}</button>
    </header>
    {kompaniyaId == null && <p role="alert" className="fz-note fz-note--warn">{t('Avval yuqorida kompaniyani tanlang.')}</p>}
    {kompaniyaId != null && !katalog && <p role="status" className="fz-note fz-note--info">{t('Normativ katalog yuklanmoqda...')}</p>}
    {kompaniyaId != null && katalog && kalit && <Oyna key={kalit} {...props} katalog={katalog} kompaniyaId={kompaniyaId} kalit={kalit} band={band} setBand={setBand}/>}
  </dialog>;
}

function Oyna({ doc, katalog, kompaniyaId, command, newId, fayl, kalit, band, setBand }: Props & { katalog: AiKatalog; kompaniyaId: number; kalit: string; band: boolean; setBand: (b: boolean) => void }) {
  const [holat, setHolat] = useState<RoyxatHolati | null>(() => holatOl(kalit));
  // Suhbatdan kelgan fayl tuzatilgan ro‘yxat ustiga jim yozilmaydi: ro‘yxat bor bo‘lsa, avval so‘raladi.
  const [kutgan, setKutgan] = useState<File | null>(() => (fayl && holat ? fayl : null));
  const [tanlash, setTanlash] = useState(!holat || !!kutgan);
  const [oqilmoqda, setOqilmoqda] = useState('');
  const [xato, setXato] = useState('');
  const [progress, setProgress] = useState<{ tayyor: number; jami: number } | null>(null);
  const [urinish, setUrinish] = useState(0);
  const [moslashXato, setMoslashXato] = useState(false);
  const [filtr, setFiltr] = useState<{ tur: KorinishHolati | null; idlar: Set<string> } | null>(null);
  const [chegara, setChegara] = useState(QADAM);
  const [hisobot, setHisobot] = useState<{ qoshildi: number; qolmadi: number; xato?: string } | null>(null);
  const tirik = useRef(true);
  const matcher = useRef<StudioMoslashFonda | null>(null);
  const hozir = useRef({ doc, command, newId }); hozir.current = { doc, command, newId };

  useEffect(() => { tirik.current = true; return () => { tirik.current = false; matcher.current?.yop(); matcher.current = null; }; }, []);
  useEffect(() => {
    holatEslab(kalit, holat);
    const timer = setTimeout(() => holatYoz(kalit), 500);
    return () => clearTimeout(timer);
  }, [holat, kalit]);
  useEffect(() => () => holatYoz(kalit), [kalit]);

  const qabul = useCallback((nom: string, n: RoyxatNatija) => {
    setXato(n.xato ? XATO[n.xato]() : !n.ishlar.length ? t('Ish topilmadi. Har satrda ish nomi, birligi va miqdori bo‘lsin.') : '');
    if (!n.ishlar.length && !n.otkazilgan.length) return;
    setHolat(yangiHolat(nom, n)); setTanlash(false); setKutgan(null); setFiltr(null); setChegara(QADAM); setHisobot(null); setMoslashXato(false);
  }, []);
  const faylOqi = useCallback(async (f: File, saqlansin: boolean) => {
    setXato(''); setOqilmoqda(f.name);
    if (saqlansin && OQILADI.test(f.name)) void aslFaylSaqla(f, { kompaniyaId, turi: 'asl_boshqa' });
    try { const n = await royxatFayldan(f); if (tirik.current) qabul(f.name, n); }
    catch { if (tirik.current) setXato(XATO.FAYL_BUZUQ()); }
    finally { if (tirik.current) setOqilmoqda(''); }
  }, [kompaniyaId, qabul]);
  const boshlandi = useRef(false);
  useEffect(() => { if (fayl && !holat && !boshlandi.current) { boshlandi.current = true; void faylOqi(fayl, false); } }, [fayl, holat, faylOqi]);
  function matnOqi(matn: string) {
    setXato('');
    try { qabul(t('Qo‘yilgan matn'), royxatMatndan(matn, t('Qo‘yilgan matn'))); } catch { setXato(XATO.JADVAL_TOPILMADI()); }
  }

  // Yagona moslash yo‘li: yangi ro‘yxat, satrdan olingan ish va birligi almashgan qator — hammasi `kutmoqda` orqali.
  const kutmoqda = holat?.kutmoqda;
  useEffect(() => {
    if (!kutmoqda?.length) return undefined;
    let faol = true;
    setMoslashXato(false); setProgress({ tayyor: 0, jami: kutmoqda.length });
    matcher.current ??= new StudioMoslashFonda(katalog, kompaniyaId);
    void (async () => {
      try {
        const yangi = await royxatMosla(kutmoqda, katalog, matcher.current!, xotiraOl(kompaniyaId), (tayyor, jami) => { if (faol) setProgress({ tayyor, jami }); });
        if (!faol) return;
        setHolat(h => h && { ...h, kutmoqda: [], qatorlar: qatorlarniQoy(h.qatorlar, yangi.map(q => (h.formulalar[q.ish.id] == null ? q : hajmQoy(q, h.formulalar[q.ish.id], katalog)))) });
      } catch { if (faol) setMoslashXato(true); }
      finally { if (faol) setProgress(null); }
    })();
    return () => { faol = false; };
  }, [kutmoqda, katalog, kompaniyaId, urinish]);

  const amallar = useMemo<QatorAmallari>(() => {
    const yangila = (id: string, f: (q: RoyxatQatori) => RoyxatQatori) => setHolat(h => {
      if (!h) return h;
      const { [id]: _eski, ...sabablar } = h.sabablar;
      return { ...h, sabablar, qatorlar: h.qatorlar.map(q => (q.ish.id === id ? f(q) : q)) };
    });
    return {
      norma: (id, workId) => yangila(id, q => normaTanla(q, workId, katalog)),
      qolda: (id, n) => yangila(id, q => normaTanla({ ...q, niyat: { ...q.niyat, nomzodlar: [...q.niyat.nomzodlar.filter(x => x.id !== n.id), n] } }, n.id, katalog)),
      // O‘zi yozgan hajm — uning qarori, qayta so‘ralmaydi.
      hajm: (id, ifoda) => { yangila(id, q => hajmYakkaTasdiq(hajmQoy(q, ifoda, katalog))); setHolat(h => h && { ...h, formulalar: { ...h.formulalar, [id]: ifoda } }); },
      birlik: (id, birlik) => setHolat(h => {
        const q = h?.qatorlar.find(x => x.ish.id === id);
        if (!h || !q) return h;
        const ish = { ...q.ish, birlikTanlangan: birlik, ogoh: q.ish.ogoh.filter(o => o !== 'BIRLIK_YOQ' && o !== 'BIRLIK_NOMALUM') };
        return { ...h, kutmoqda: [...h.kutmoqda.filter(x => x.id !== id), ish] };
      }),
      tasdiqla: id => yangila(id, q => normaTasdiqla(q, true)),
      hajmTogri: id => yangila(id, hajmYakkaTasdiq),
      takrorRuxsat: id => yangila(id, q => ({ ...q, takrorRuxsat: true })),
      alohida: id => yangila(id, q => ({ ...q, niyat: { ...q.niyat, takrorTasdiq: true } })),
      chiqar: (id, chiqarilgan) => yangila(id, q => ({ ...q, chiqarilgan })),
    };
  }, [katalog]);

  const savolAmallari = useMemo<SavolAmallari>(() => {
    const yangila = (idlar: readonly string[], f: (q: RoyxatQatori) => RoyxatQatori) => { const s = new Set(idlar); setHolat(h => h && { ...h, qatorlar: h.qatorlar.map(q => (s.has(q.ish.id) ? f(q) : q)) }); };
    return {
      hajm: idlar => yangila(idlar, hajmTasdiqla),
      ustun: (idlar, javob) => { const s = new Set(idlar); setHolat(h => { if (!h) return h; const qatorlar = h.qatorlar.map(q => (s.has(q.ish.id) ? ustunJavobi(q, javob, katalog) : q)); return { ...h, qatorlar, formulalar: { ...h.formulalar, ...Object.fromEntries(qatorlar.flatMap(q => (s.has(q.ish.id) && q.niyat.hajmIfoda != null ? [[q.ish.id, q.niyat.hajmIfoda]] : []))) } }; }); },
      ichida: (idlar, olinadi) => yangila(idlar, q => ichidaJavobi(q, olinadi.has(q.ish.id))),
      izoh: (korilgan, ozgartiradi) => setHolat(h => h && { ...h, qatorlar: izohJavobi(h.qatorlar, korilgan, ozgartiradi) }),
      norma: (idlar, birXilNom) => yangila(idlar, q => normaTasdiqla(q, birXilNom)),
      birga: (togri, alohida) => { yangila(togri, q => normaTasdiqla(q, false)); yangila(alohida, q => ({ ...q, yakka: true })); },
      boshqaNorma: (idlar, n) => yangila(idlar, q => normaJavobi(q, n, katalog)),
      korsat: idlar => { setChegara(QADAM); setFiltr({ tur: null, idlar: new Set(idlar) }); },
    };
  }, [katalog]);

  const qatorlar = holat?.qatorlar;
  const takrorlar = useMemo(() => includedWorkReviews((qatorlar ?? []).filter(q => !q.chiqarilgan).map(q => q.niyat), doc), [qatorlar, doc]);
  const nusxa = useMemo(() => nusxalar(qatorlar ?? [], doc), [qatorlar, doc]);
  const holatlar = useMemo(() => new Map((qatorlar ?? []).map(q => [q.ish.id, korinishHolati(q, takrorlar.get(q.niyat.id), nusxa.get(q.ish.id))])), [qatorlar, takrorlar, nusxa]);
  const soni = (h: KorinishHolati) => [...holatlar.values()].filter(x => x === h).length;
  // Qayta moslanayotgan qator (birligi almashgan) eski norma bilan qo‘shilmaydi.
  const kutilmoqda = new Set((kutmoqda ?? []).map(x => x.id));
  const hammaTayyor = (qatorlar ?? []).filter(q => holatlar.get(q.ish.id) === 'TAYYOR' && !kutilmoqda.has(q.ish.id));
  // Hajmi hujjat bilan solishtirilmagan qator smetaga o‘tmaydi (yuqoridagi bitta savol yopadi).
  const tayyor = hammaTayyor.filter(q => q.hajmTasdiq && !izohKutadi(q));
  const guruhSavollari = useMemo(() => savollar(qatorlar ?? []), [qatorlar]);
  // Filtr tanlangan paytdagi qatorlar turadi: tuzatilgan qator yozish o‘rtasida ko‘zdan yo‘qolmaydi.
  const saralangan = (qatorlar ?? []).filter(q => !filtr || filtr.idlar.has(q.ish.id));
  const korinadigan = saralangan.slice(0, chegara);
  const bekor = holat ? bekorQilingan(holat, doc) : [];

  function filtrla(tur: KorinishHolati | null) {
    setChegara(QADAM);
    setFiltr(tur && { tur, idlar: new Set([...holatlar].filter(([, h]) => h === tur).map(([id]) => id)) });
  }
  function satrniOl(s: OtkazilganSatr) {
    setFiltr(null);
    setHolat(h => h && { ...h, otkazilgan: h.otkazilgan.filter(x => x !== s), kutmoqda: [...h.kutmoqda, satrdanIsh(s, h.qatorlar, m => royxatMatndan(m, s.manba.fayl))] });
  }
  /** «Ish emas»: satr ro'yxatda sababi bilan qoladi, faqat ochiq savol yopiladi. */
  const ishEmas = (s: OtkazilganSatr) => setHolat(h => h && { ...h, otkazilgan: h.otkazilgan.map(x => { if (x !== s) return x; const { oxshash: _, ...y } = x; return y; }) });
  function qaytar(guruhlar: QoshilganGuruh[]) {
    setHisobot(null); setFiltr(null);
    setHolat(h => h && { ...h, qoshilgan: h.qoshilgan.filter(g => !guruhlar.includes(g)), qatorlar: qatorlarniQoy(h.qatorlar, guruhlar.flatMap(g => g.qatorlar)) });
  }
  async function qosh() {
    if (band || !tayyor.length) return;
    setBand(true); setHisobot(null);
    try {
      const r = await royxatQoshish(hozir.current.doc, tayyor, katalog, hozir.current.newId);
      if (!tirik.current) return;
      const kirdi = new Set(r.qoshildi);
      const qoshilgan = tayyor.filter(q => kirdi.has(q.niyat.id) || kirdi.has(q.ish.id));
      const sabablar = Object.fromEntries(r.otkazildi.flatMap(o => {
        const q = tayyor.find(x => x.ish.id === o.id || x.niyat.id === o.id || x.qoshimchalar.some(y => y.id === o.id));
        return q ? [[q.ish.id, o.sabab]] : [];
      }));
      // «token sarflanmaydi» va'dasi narxlash bosqichida ham amal qiladi; bosqich ochiq turgan bo'lishi mumkin, shuning uchun qatorlardan oldin.
      const rejimBekor = bepulNarxTaklif(hozir.current.doc.draftId);
      const yozildi = r.commands.length > 0 && hozir.current.command({ type: 'BATCH', label: t('Ishlar ro‘yxatidan qo‘shish'), commands: r.commands });
      if (!yozildi) {
        rejimBekor();
        setHolat(h => h && { ...h, sabablar });
        setHisobot({ qoshildi: 0, qolmadi: tayyor.length, ...(r.commands.length ? { xato: t('Studio qo‘shishni qabul qilmadi. Oynani yopib, yuqoridagi xabarni ko‘ring.') } : {}) });
        return;
      }
      const ketdi = new Set(qoshilgan.map(q => q.ish.id));
      const idlar = r.commands.flatMap(c => (c.type === 'ADD_OCCURRENCE' ? [c.occurrenceId] : []));
      setHolat(h => h && { ...h, sabablar, kutmoqda: h.kutmoqda.some(x => ketdi.has(x.id)) ? h.kutmoqda.filter(x => !ketdi.has(x.id)) : h.kutmoqda, qatorlar: h.qatorlar.filter(q => !ketdi.has(q.ish.id)), qoshilgan: [...h.qoshilgan, { idlar, qatorlar: qoshilgan }] });
      setHisobot({ qoshildi: qoshilgan.length, qolmadi: tayyor.length - qoshilgan.length });
      orgat(kompaniyaId, qoshilgan);
    } catch { if (tirik.current) setHisobot({ qoshildi: 0, qolmadi: tayyor.length, xato: t('Normalar tarkibi yuklanmadi. Internetni tekshirib, qayta bosing: hech narsa qo‘shilmadi.') }); }
    finally { if (tirik.current) setBand(false); }
  }

  if (tanlash || !holat) return <ManbaTanlash oqilmoqda={oqilmoqda} xato={xato} kutgan={kutgan} eskiSoni={holat ? holat.qatorlar.length + holat.kutmoqda.length : 0}
    onFayl={f => void faylOqi(f, f !== fayl)} onMatn={matnOqi} onXato={setXato} onOrqaga={holat ? () => { setTanlash(false); setKutgan(null); setXato(''); } : null}/>;

  const moslanmoqda = !!holat.kutmoqda.length && !moslashXato;
  return <>
    <div className="studio-royxat__boshqaruv">
      <p><strong>{holat.fayl}</strong> <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" disabled={band} onClick={() => setTanlash(true)}>{t('Boshqa ro‘yxat')}</button></p>
      <div className="studio-royxat__chiplar" role="group" aria-label={t('Holat bo‘yicha saralash')}>
        <button type="button" aria-pressed={!filtr} onClick={() => filtrla(null)}>{t('Jami')} <b>{holat.qatorlar.length}</b></button>
        {HOLATLAR.map(h => <button key={h} type="button" data-holat={h} aria-pressed={filtr?.tur === h} disabled={!soni(h) && filtr?.tur !== h} onClick={() => filtrla(h)}>{HOLAT_NOMI[h]()} <b>{soni(h)}</b></button>)}
      </div>
      <div className="studio-royxat__tugmalar">
        <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={!tayyor.length || band || moslanmoqda} onClick={() => void qosh()}>
          {band ? t('Qo‘shilmoqda…') : t('Smetaga qo‘shish ({n})', { n: tayyor.length })}</button>
      </div>
    </div>
    <div className="studio-royxat__ichi" aria-busy={band || moslanmoqda}>
      {moslanmoqda && <div role="status" className="studio-royxat__jarayon"><span>{t('Normalar moslanmoqda: {a} / {b}', { a: progress?.tayyor ?? 0, b: progress?.jami ?? holat.kutmoqda.length })}</span>
        <progress max={progress?.jami || 1} value={progress?.tayyor ?? 0}/></div>}
      {moslashXato && <p role="alert" className="fz-note fz-note--danger"><span>{t('Normalarni moslash to‘xtab qoldi. O‘qilgan ishlar saqlanib turibdi.')} <button type="button" className="fz-btn fz-btn--sm" onClick={() => setUrinish(n => n + 1)}>{t('Qayta urinish')}</button></span></p>}
      {xato && <p role="alert" className="fz-note fz-note--warn">{xato}</p>}
      {holat.skanSahifalar.length > 0 && <p role="status" className="fz-note fz-note--warn">{t('Bu sahifalar rasm, ulardagi yozuv o‘qilmadi: {s}. Shu sahifalardagi ishlarni qo‘lda qo‘shing yoki Excel / Word faylini so‘rang.', { s: holat.skanSahifalar.join(', ') })}</p>}
      {bekor.length > 0 && <p role="status" className="fz-note fz-note--info"><span>{t('Qo‘shilgan {n} ta ish smetada yo‘q (bekor qilingan).', { n: bekor.reduce((s, g) => s + g.qatorlar.length, 0) })}{' '}
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => qaytar(bekor)}>{t('Ro‘yxatga qaytarish')}</button></span></p>}
      {hisobot && !(hisobot.qoshildi && bekor.length) && <div role="status" className={`fz-note ${hisobot.xato || !hisobot.qoshildi ? 'fz-note--danger' : 'fz-note--info'}`}><span>
        {hisobot.xato ?? (hisobot.qoshildi ? t('{n} ta ish smetaga qo‘shildi. Studio’dagi bitta «Bekor qilish» hammasini qaytaradi.', { n: hisobot.qoshildi }) : t('Hech bir ish qo‘shilmadi.'))}
        {!hisobot.xato && hisobot.qolmadi > 0 && <> {t('{n} ta ish o‘tmadi, sababi qatorida yozilgan.', { n: hisobot.qolmadi })}</>}
        {!hisobot.xato && hisobot.qoshildi > 0 && holat.qatorlar.length > 0 && <> {t('Ro‘yxatda qoldi')}: {HOLATLAR.filter(h => soni(h)).map(h => `${HOLAT_NOMI[h]().toLocaleLowerCase()} ${soni(h)}`).join(', ')}.</>}
      </span></div>}
      <OxshashSatrlar satrlar={holat.otkazilgan.filter(s => s.oxshash)} onIsh={satrniOl} onEmas={ishEmas}/>
      {!moslanmoqda && <IshlarRoyxatiSavollar s={guruhSavollari} amallar={savolAmallari} qulf={band}/>}
      {filtr && filtr.tur === null && <p role="status" className="fz-note fz-note--info"><span>{t('Faqat shu savolga tegishli {n} ta qator ko‘rsatilyapti.', { n: saralangan.length })} <button type="button" className="fz-btn fz-btn--sm" onClick={() => filtrla(null)}>{t('Hammasini ko‘rsatish')}</button></span></p>}
      {korinadigan.length > 0 && <ul className="studio-royxat__jadval" aria-label={t('Ko‘rib chiqiladigan ishlar')}>
        {korinadigan.map((q, i) => [
          q.ish.bolim && q.ish.bolim !== korinadigan[i - 1]?.ish.bolim && <li key={`b:${q.ish.id}`} className="studio-royxat__bolim">{q.ish.bolim}</li>,
          <IshlarRoyxatiQator key={q.ish.id} q={q} holat={holatlar.get(q.ish.id)!} takror={takrorlar.get(q.niyat.id)} nusxa={nusxa.get(q.ish.id)} sabab={holat.sabablar[q.ish.id]} katalog={katalog} amallar={amallar} qulf={band || kutilmoqda.has(q.ish.id)}/>,
        ])}
      </ul>}
      {!korinadigan.length && !holat.kutmoqda.length && <p className="studio-empty">{holat.qoshilgan.length && !bekor.length ? t('Ro‘yxatdagi hamma ish smetaga o‘tdi.') : t('Bu holatda ish yo‘q.')}</p>}
      {saralangan.length > chegara && <button type="button" className="fz-btn fz-btn--sm" onClick={() => setChegara(c => c + QADAM)}>{t('Yana ko‘rsatish ({n} ta qoldi)', { n: saralangan.length - chegara })}</button>}
      {holat.otkazilgan.some(s => !s.oxshash) && <Otkazilganlar satrlar={holat.otkazilgan.filter(s => !s.oxshash)} onIsh={satrniOl}/>}
    </div>
  </>;
}

/**
 * SmetaAiChat.qosh bilan bir xil o‘rganish: tanlov tajribasi (server, modelsiz va tokensiz) + kompaniya xotirasi (brauzer hisoblagichi).
 * Qalinlik qo‘shimchasi o‘rgatilmaydi: uning matni asosiy ishniki, xotira keyingi safar asosiy norma o‘rniga qo‘shimchani taklif qilib qo‘yardi.
 */
/** Faqat foydalanuvchi o'zi tanlagan yoki alohida tasdiqlagan juftlar: tizimning o'z taxmini va umumiy tasdiq o'rgatilsa, xato o'zini kuchaytiradi. Chizma elementi («Бетон кл. В20») umumiy nom: konstruksiyasiz o'rgatilsa boshqa smetalarda noto'g'ri normaga boshlaydi. */
function orgat(kompaniyaId: number, qatorlar: readonly RoyxatQatori[]) {
  const ishlar = qatorlar.flatMap(({ ish, niyat: i, yakkaTasdiq }) => (i.tanlangan && !ish.ibora && (i.tanlangan.qolda || yakkaTasdiq) ? [{ i, n: i.tanlangan }] : []));
  // Server bir so‘rovda 60 tagacha tanlovni oladi.
  for (let b = 0; b < ishlar.length; b += 60)
    void smetaTajribaYoz(kompaniyaId, ishlar.slice(b, b + 60).map(({ i, n }) => ({ kod: n.kod, tavsif: i.tavsif.slice(0, 400), birlik: i.birlik, manba: n.qolda ? 'qolda' as const : 'ai' as const })));
  const xotira = xotiraOl(kompaniyaId);
  for (const { i, n } of ishlar) xotiraYoz(xotira, xotiraMatni(i), n.kod);
  xotiraSaqla(kompaniyaId, xotira);
}

function ManbaTanlash({ oqilmoqda, xato, kutgan, eskiSoni, onFayl, onMatn, onXato, onOrqaga }: {
  oqilmoqda: string; xato: string; kutgan: File | null; eskiSoni: number;
  onFayl: (f: File) => void; onMatn: (m: string) => void; onXato: (x: string) => void; onOrqaga: (() => void) | null;
}) {
  const [matn, setMatn] = useState('');
  const [ustida, setUstida] = useState(false);
  return <div className="studio-royxat__ichi studio-royxat__manba" aria-busy={!!oqilmoqda}>
    {onOrqaga && <p role="status" className="fz-note fz-note--info"><span>{t('Yangi ro‘yxat ochilsa, hozirgisi ({n} ta ish, tuzatishlari bilan) almashadi.', { n: eskiSoni })}{' '}
      <button type="button" className="fz-btn fz-btn--sm" onClick={onOrqaga}>{t('Hozirgi ro‘yxatga qaytish')}</button></span></p>}
    {kutgan && !oqilmoqda && <p><button type="button" className="fz-btn fz-btn--primary" onClick={() => onFayl(kutgan)}>{t('«{f}» faylini o‘qish', { f: kutgan.name })}</button></p>}
    <div className="studio-royxat__tashlash" data-ustida={ustida} onDragOver={e => { e.preventDefault(); setUstida(true); }} onDragLeave={() => setUstida(false)}
      onDrop={e => { e.preventDefault(); setUstida(false); const f = e.dataTransfer.files[0]; if (f && !oqilmoqda) onFayl(f); }}>
      {oqilmoqda ? <p role="status">{t('«{f}» o‘qilmoqda…', { f: oqilmoqda })}</p> : <>
        <strong>{t('Ishlar ro‘yxati faylini shu yerga tashlang')}</strong>
        <p>{t('Excel, Word, matnli PDF yoki DXF. Bitta satrda ish nomi, birligi va miqdori bo‘lsa yetarli; loyihaning spetsifikatsiya, pardoz va pol jadvallari ham o‘qiladi.')}</p>
        <div className="studio-royxat__tugmalar">
          <label className="fz-btn fz-btn--primary">{t('Fayl tanlash')}
            <input type="file" className="sr-only" accept={FAYLLAR} aria-label={t('Ishlar ro‘yxati fayli')} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFayl(f); }}/></label>
          <DiskdanTanlashTugma className="fz-btn" accept={FAYLLAR} onFayllar={fl => { if (fl[0]) onFayl(fl[0]); }} onXato={onXato}/>
        </div></>}
    </div>
    {xato && <p role="alert" className="fz-note fz-note--danger">{xato}</p>}
    <label className="studio-royxat__matn">{t('Yoki jadvaldan nusxa olib, shu yerga qo‘ying')}
      <textarea rows={7} value={matn} disabled={!!oqilmoqda} placeholder={t('G‘isht devor terish   m3   12,5')} onChange={e => setMatn(e.target.value)}/></label>
    <div><button type="button" className="fz-btn" disabled={!matn.trim() || !!oqilmoqda} onClick={() => onMatn(matn)}>{t('Matnni o‘qish')}</button></div>
  </div>;
}

/** Ishga o'xshaydi, lekin ish bo'lib o'qilmadi: yig'ilgan ro'yxatda ko'zdan qochmasin. */
function OxshashSatrlar({ satrlar, onIsh, onEmas }: { satrlar: OtkazilganSatr[]; onIsh: (s: OtkazilganSatr) => void; onEmas: (s: OtkazilganSatr) => void }) {
  const [chegara, setChegara] = useState(QADAM);
  if (!satrlar.length) return null;
  return <section className="studio-royxat__otkazilgan" aria-label={t('Tekshirilmagan satrlar')}>
    <p role="status" className="fz-note fz-note--warn">{t('{n} ta satr ishga o‘xshaydi, lekin o‘qilmadi. Har birini tekshiring, aks holda smeta to‘liq bo‘lmaydi.', { n: satrlar.length })}</p>
    <ul>{satrlar.slice(0, chegara).map((s, i) => <li key={`${s.manba.varaq ?? s.manba.sahifa ?? ''}:${s.manba.qator}:${i}`}>
      <span>{s.matn}<small>{manbaMatni(s.manba)} · {SATR_SABABI[s.sabab]()}</small></span>
      <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Bu ish: {i}', { i: s.matn })} onClick={() => onIsh(s)}>{t('Bu ish')}</button>
      <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Ish emas: {i}', { i: s.matn })} onClick={() => onEmas(s)}>{t('Ish emas')}</button>
    </li>)}</ul>
    {satrlar.length > chegara && <button type="button" className="fz-btn fz-btn--sm" onClick={() => setChegara(c => c + QADAM)}>{t('Yana ko‘rsatish ({n} ta qoldi)', { n: satrlar.length - chegara })}</button>}
  </section>;
}

function Otkazilganlar({ satrlar, onIsh }: { satrlar: OtkazilganSatr[]; onIsh: (s: OtkazilganSatr) => void }) {
  const [ochiq, setOchiq] = useState(false);
  const [chegara, setChegara] = useState(QADAM);
  return <details className="studio-royxat__otkazilgan" onToggle={e => setOchiq(e.currentTarget.open)}>
    <summary>{t('Ish deb olinmagan satrlar ({n})', { n: satrlar.length })}</summary>
    {ochiq && <><ul>{satrlar.slice(0, chegara).map((s, i) => <li key={`${s.manba.varaq ?? s.manba.sahifa ?? ''}:${s.manba.qator}:${i}`}>
      <span>{s.matn}<small>{manbaMatni(s.manba)} · {SATR_SABABI[s.sabab]()}</small></span>
      <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Bu ish: {i}', { i: s.matn })} onClick={() => onIsh(s)}>{t('Bu ish')}</button>
    </li>)}</ul>
    {satrlar.length > chegara && <button type="button" className="fz-btn fz-btn--sm" onClick={() => setChegara(c => c + QADAM)}>{t('Yana ko‘rsatish ({n} ta qoldi)', { n: satrlar.length - chegara })}</button>}</>}
  </details>;
}
