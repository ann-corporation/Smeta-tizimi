/**
 * Murojaatlar.tsx — /admin/murojaatlar. Tomonlar orasidagi remark / predpisaniya / ekspertiza izohi / mualliflik remarki /
 * savol / sinov so'rovi / yetkazish talabi: yozildi → ijrochi BAJARDI (dalil bilan) → yozgan tomon YOPDI yoki QAYTA OCHDI
 * (raund oshadi). Asl murojaat va jurnal o'zgarmaydi. Dalil fayllari R2 reyestridan (nusxalanmaydi). Ruxsat serverda.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import { murojaatOzgardi, useMurojaatSignali } from './murojaat-signal';
import { YuklashXatosi } from './YuklashXatosi';
import { Paperclip } from 'lucide-react';import { kechikkanKun } from '../../lib/nazorat/predpisaniya';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { murojaatDalilYukla } from './murojaat-dalil';
import {
  aloqalarOl, murojaatBekor, murojaatHujjat, murojaatJavob, murojaatQarori, murojaatTafsilotOl, murojaatTurlariOl, murojaatYarat, murojaatlarOl, zakazchikObyektlarOl,
  type Aloqa, type Muhimlik, type MurojaatQisqa, type MurojaatTafsilot, type MurojaatTuri, type ZakazchikObyekt,
} from '../../api/t2-tomon';
import { CHAQIRUV_TURI } from '../../api/t2-korik-chaqiruv';
import { t, tilOl } from '../../i18n/til';
import { Bolim } from './tomon-ui';
import { HODISA_NOMI, inp, rolMatni, sana, tugma, tugmaAsosiy } from './tomon-yordam';
import { DiskdanTanlashTugma } from '../../hujjat-maydoni/DiskdanTanlash';
import { QatorTanlagich, type TanlanganQator } from '../loyihachi/QatorTanlagich';
import { eslatmaYoz } from '../../api/t2-nazorat';
import { davlatAloqami } from '../../lib/nazorat/davlat-nazorat';
import { PredpisaniyaBlank } from '../nazorat/PredpisaniyaBlank';
import { JavobMatni, VaraqTanlagich } from '../loyihachi/VaraqHavolasi';
import { Planyorka } from './Planyorka';

const MUHIMLIK: Muhimlik[] = ['past', 'oddiy', 'yuqori', 'kritik'];
const MUHIMLIK_NOMI: Record<Muhimlik, string> = { past: 'Past', oddiy: 'Oddiy', yuqori: 'Yuqori', kritik: 'Kritik' };
const HOLAT_NOMI: Record<string, string> = { qoralama: 'Qoralama — tasdiq kutilmoqda', ochiq: 'Ochiq', bajarildi: 'Bajarildi — tekshiruv kutilmoqda', yopildi: 'Yopildi', bekor: 'Bekor qilingan' };
const MUR_HODISA: Record<string, string> = { murojaat: 'Murojaat yozildi', murojaat_javob: 'Bajarildi (javob)', murojaat_dalil: 'Dalil biriktirildi', murojaat_yopildi: 'Yopildi', murojaat_qayta: 'Qayta ochildi', murojaat_bekor: 'Bekor qilindi' };
const turNomi = (k: string, turlar: readonly MurojaatTuri[]) => { const x = turlar.find((q) => q.kalit === k); return !x ? k : (tilOl() === 'ru' && x.nom_ru) ? x.nom_ru : x.nom; };

function Yaratish({ kompaniyaId, aloqalar, turlar, onYaratildi }: { kompaniyaId: number; aloqalar: Aloqa[]; turlar: MurojaatTuri[]; onYaratildi: (id: number | null) => void }) {
  const faol = aloqalar.filter((a) => a.holat === 'faol');
  // Inspektor pasportidan chuqur havola: ?aloqa=&obyekt= oldindan tanlanadi (qiymat faqat son; tekshiruv serverda).
  const [aloqaId, setAloqaId] = useState<number | ''>(() => { const v = Number(typeof window === 'undefined' ? 0 : new URLSearchParams(window.location.search).get('aloqa')); return Number.isSafeInteger(v) && v > 0 ? v : ''; });
  // ?yangi=predpisaniya|savol — «Bugun» yoki chizma sahifasidan kelganda tur (va sarlavha) oldindan tanlangan (Router talab qilinmaydi).
  const [turi, setTuri] = useState(() => { const y = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('yangi'); return y === 'predpisaniya' || y === 'savol' ? y : 'remark'; });
  const [foto, setFoto] = useState<File[]>([]);
  const [sarlavha, setSarlavha] = useState(() => (typeof window === 'undefined' ? '' : (new URLSearchParams(window.location.search).get('sarlavha') ?? '').slice(0, 200)));
  const [matn, setMatn] = useState('');
  const [muhimlik, setMuhimlik] = useState<Muhimlik>('oddiy');
  const [muddat, setMuddat] = useState('');
  const [joy, setJoy] = useState('');
  const [obyektId, setObyektId] = useState<number | ''>(() => { const v = Number(typeof window === 'undefined' ? 0 : new URLSearchParams(window.location.search).get('obyekt')); return Number.isSafeInteger(v) && v > 0 ? v : ''; });
  const [oz, setOz] = useState<T2Obyekt[]>([]);
  const [ochilgan, setOchilgan] = useState<ZakazchikObyekt[]>([]);
  const [band, setBand] = useState(false);
  const [qator, setQator] = useState<TanlanganQator | null>(null);
  useEffect(() => { setQator(null); }, [obyektId]);
  useEffect(() => {
    void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => setOz((r.ok ? r.qatorlar ?? [] : []) as T2Obyekt[]));
    void zakazchikObyektlarOl(kompaniyaId).then((r) => setOchilgan(r.ok ? r.natija : []));
  }, [kompaniyaId]);
  useEffect(() => { if (aloqaId === '' && faol.length === 1) setAloqaId(faol[0].id); }, [faol, aloqaId]);
  const obyektlar = useMemo(() => [
    ...oz.map((o) => ({ id: o.id, nom: o.nom })),
    ...ochilgan.filter((o) => aloqaId === '' || o.aloqa_id === aloqaId).map((o) => ({ id: o.obyekt_id, nom: `${o.obyekt_nom} (${o.qarshi_nom})` })),
  ], [oz, ochilgan, aloqaId]);
  // Davlat inspeksiyasi predpisaniyasi: muddat va kamida bitta foto majburiy (muddatsiz predpisaniya huquqiy kuchga ega emas).
  const vakilObyekt = turi === 'remark' || turi === 'predpisaniya' ? ochilgan.find((o) => o.vakil && o.aloqa_id === aloqaId && o.obyekt_id === obyektId) : undefined;
  const davlatPred = turi === 'predpisaniya' && davlatAloqami(aloqalar.find((a) => a.id === aloqaId)?.men_rol);
  // Sababsiz murojaat yuborilmaydi (qator izohi bilan bir xil qoida): saqlashdan oldin nima yetmayotgani aytiladi.
  const yetmaydi = [aloqaId === '' ? t('Kimga') : '', sarlavha.trim().length < 3 ? t('Sarlavha') : '', matn.trim().length < 3 ? t('Tavsif (sabab)') : ''].filter(Boolean);
  const yubor = async () => {
    if (aloqaId === '' || yetmaydi.length) return;
    if (davlatPred && (!muddat || foto.length === 0)) { toast(t('Davlat predpisaniyasi uchun muddat va kamida bitta foto kerak'), 'danger'); return; }
    setBand(true);
    // Foto-dalil avval yuklanadi (xato bo'lsa murojaat yaratilmaydi); keyin murojaatga biriktiriladi.
    const y = await murojaatDalilYukla(kompaniyaId, foto);
    if (!y.ok) { setBand(false); toast(t(y.xato), 'danger'); return; }
    // Remark/predpisaniya: eslatma + smeta qatori + foto BIR tranzaksiyada (xato bo'lsa hech narsa saqlanmaydi).
    if ((turi === 'remark' || turi === 'predpisaniya') && (obyektId !== '' || qator)) {
      const e = await eslatmaYoz(kompaniyaId, { aloqaId, turi, sarlavha, matn, muhimlik, muddat, joy, obyektId: obyektId === '' ? null : obyektId, qatorId: qator?.id ?? null, documentIds: y.idlar });
      setBand(false);
      if (!e.ok) { toast(e.error, 'danger'); return; }
      toast(t('Eslatma yuborildi'), 'ok');
      setSarlavha(''); setMatn(''); setJoy(''); setMuddat(''); setFoto([]); setQator(null); onYaratildi(e.natija?.id ?? null);
      return;
    }
    const r = await murojaatYarat(kompaniyaId, { aloqaId, turi, sarlavha, matn, muhimlik, muddat, joy, obyektId: obyektId === '' ? null : obyektId });
    if (!r.ok) { setBand(false); toast(r.error, 'danger'); return; }
    let biriktirilmadi = 0;
    for (const id of y.idlar) { const h = await murojaatHujjat(kompaniyaId, r.natija.id, id); if (!h.ok) biriktirilmadi++; }
    setBand(false);
    toast(biriktirilmadi ? t('Murojaat yuborildi, lekin {n} ta foto biriktirilmadi — murojaatni ochib qayta qo‘shing', { n: biriktirilmadi }) : t('Murojaat yuborildi'), biriktirilmadi ? 'warn' : 'ok');
    setSarlavha(''); setMatn(''); setJoy(''); setMuddat(''); setFoto([]); onYaratildi(r.natija?.id ?? null);
  };
  if (!faol.length) return <p className="text-sm text-text-dim">{t('Murojaat yozish uchun avval faol aloqa kerak (Tomonlar aloqasi).')}</p>;
  return (
    <div className="grid gap-2 md:grid-cols-4">
      <label className="text-xs text-text-dim">{t('Kimga / kim bilan')}
        <select className={`${inp} mt-1 block w-full`} value={aloqaId} onChange={(e) => setAloqaId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">{t('— tanlang —')}</option>{faol.map((a) => <option key={a.id} value={a.id}>{a.qarshi_nom} ({rolMatni(a.qarshi_rol)})</option>)}</select></label>
      <label className="text-xs text-text-dim">{t('Turi')}
        <select className={`${inp} mt-1 block w-full`} value={turi} onChange={(e) => setTuri(e.target.value)}>{turlar.filter((x) => x.kalit !== CHAQIRUV_TURI).map((x) => <option key={x.kalit} value={x.kalit}>{turNomi(x.kalit, turlar)}</option>)}</select></label>
      <label className="text-xs text-text-dim">{t('Muhimlik')}
        <select className={`${inp} mt-1 block w-full`} value={muhimlik} onChange={(e) => setMuhimlik(e.target.value as Muhimlik)}>{MUHIMLIK.map((m) => <option key={m} value={m}>{t(MUHIMLIK_NOMI[m])}</option>)}</select></label>
      <label className="text-xs text-text-dim">{t('Muddat')}{davlatPred ? ' *' : ''}<input type="date" required={davlatPred} className={`${inp} mt-1 block w-full`} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></label>
      <label className="text-xs text-text-dim md:col-span-2">{t('Sarlavha')}<input className={`${inp} mt-1 block w-full`} value={sarlavha} onChange={(e) => setSarlavha(e.target.value)} placeholder={t('masalan: Poydevor betoni sinfi mos emas')} /></label>
      <label className="text-xs text-text-dim">{t('Obyekt')}
        <select className={`${inp} mt-1 block w-full`} value={obyektId} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">{t('— obyektsiz —')}</option><ObyektOptionlari obyektlar={obyektlar} /></select></label>
      {(turi === 'remark' || turi === 'predpisaniya') && obyektId !== '' && oz.some((o) => o.id === obyektId) && (
        <div className="text-xs text-text-dim md:col-span-2">{t('Smeta qatori (ixtiyoriy)')}<QatorTanlagich obyektId={obyektId} tanlangan={qator} onTanla={setQator} /></div>)}
      <label className="text-xs text-text-dim">{t('Joy (qavat, o‘q, uchastka)')}<input className={`${inp} mt-1 block w-full`} value={joy} onChange={(e) => setJoy(e.target.value)} /></label>
      <label className="text-xs text-text-dim md:col-span-3">{t('Tavsif')}<textarea className={`${inp} mt-1 block h-16 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)} /></label>
      <label className="text-xs text-text-dim md:col-span-3">{t('Foto / fayl dalil (ixtiyoriy)')}
        <input type="file" multiple accept="image/*,application/pdf" capture="environment" className="mt-1 block text-xs" onChange={(e) => setFoto(Array.from(e.target.files ?? []))} aria-label={t('Foto dalil')} /></label><DiskdanTanlashTugma kopmi accept="image/*,application/pdf" onFayllar={(f) => setFoto(f)} />
      <div className="flex items-end"><button type="button" className={tugmaAsosiy} disabled={band || yetmaydi.length > 0} onClick={() => void yubor()}>{t('Murojaat yuborish')}</button></div>
      {vakilObyekt?.nomidan_nom && <p className="text-xs text-text-dim md:col-span-4" data-testid="murojaat-nomidan">{t('{nom} nomidan yozasiz. Uni pudratchi oladi: {pudratchi}.', { nom: vakilObyekt.nomidan_nom, pudratchi: vakilObyekt.qarshi_nom ?? '—' })}</p>}
      {yetmaydi.length > 0 && <p className="text-xs text-text-dim md:col-span-4" data-testid="murojaat-yetmaydi">{t('Yuborish uchun to‘ldiring')}: {yetmaydi.join(', ')}</p>}
    </div>
  );
}

function Tafsilot({ kompaniyaId, id, turlar, yangila, onOchildi }: { kompaniyaId: number; id: number; turlar: MurojaatTuri[]; yangila: () => void; onOchildi: (m: MurojaatTafsilot['murojaat']) => void }) {
  const [d, setD] = useState<MurojaatTafsilot | null>(null);
  const [matn, setMatn] = useState('');
  const [fayllar, setFayllar] = useState<File[]>([]);
  const [varaq, setVaraq] = useState('');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const soralgan = useRef(id);
  soralgan.current = id;
  const ol = useCallback(async () => {
    setXato('');
    const r = await murojaatTafsilotOl(kompaniyaId, id);
    if (soralgan.current !== id) return; // boshqa yozuv tanlangan: eski javob tashlanadi
    if (r.ok) { setD(r.natija); onOchildi(r.natija.murojaat); } else setXato(r.error);
  }, [kompaniyaId, id, onOchildi]);
  useEffect(() => { setD(null); setMatn(''); setFayllar([]); setVaraq(''); void ol(); }, [ol]);
  if (xato) return <YuklashXatosi xato={xato} qayta={() => void ol()} />;
  if (!d) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  const m = d.murojaat;
  const chaqiruv = m.turi === CHAQIRUV_TURI; // javob - «boraman» yoki boshqa kun, «nima qilindi» emas

  /** Fayllarni R2 ga yuklaydi (kompaniyaning birinchi loyihasi ostida) va hujjat ID larini qaytaradi. */
  async function yukla(): Promise<number[] | null> {
    const r = await murojaatDalilYukla(kompaniyaId, fayllar);
    if (!r.ok) { toast(t(r.xato), 'danger'); return null; }
    return r.idlar;
  }
  const javob = async () => {
    setBand(true);
    const idlar = await yukla();
    if (idlar == null) { setBand(false); return; }
    const r = await murojaatJavob(kompaniyaId, m.id, varaq + matn, idlar); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(chaqiruv ? t('Javob yuborildi') : t('Bajarildi deb belgilandi'), 'ok'); setMatn(''); setFayllar([]); murojaatOzgardi(); yangila(); void ol();
  };
  const dalilQosh = async () => {
    setBand(true); const idlar = await yukla();
    if (idlar == null) { setBand(false); return; }
    for (const x of idlar) { const r = await murojaatHujjat(kompaniyaId, m.id, x); if (!r.ok) { toast(r.error, 'danger'); break; } }
    setBand(false); setFayllar([]); void ol();
  };
  const qaror = async (q: 'tasdiqlash' | 'yopish' | 'qayta_ochish') => {
    if (q === 'qayta_ochish' && matn.trim().length < 3) { toast(t('Qayta ochish sababini yozing'), 'danger'); return; }
    setBand(true); const r = await murojaatQarori(kompaniyaId, m.id, q, matn); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    setMatn(''); murojaatOzgardi(); yangila(); void ol();
  };
  const bekor = async () => { setBand(true); const r = await murojaatBekor(kompaniyaId, m.id, matn); setBand(false); if (!r.ok) toast(r.error, 'danger'); else { murojaatOzgardi(); yangila(); void ol(); } };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm"><b>{m.sarlavha}</b>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px]">{turNomi(m.turi, turlar)}</span>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px]">{t(chaqiruv && m.holat === 'bajarildi' ? 'Javob berildi' : HOLAT_NOMI[m.holat] ?? m.holat)}{m.raund > 1 ? ` · ${t('raund')} ${m.raund}` : ''}</span></div>
      <div className="text-xs text-text-dim">{m.beruvchi_nom} → {m.ijrochi_nom}{m.obyekt_nom ? ` · ${m.obyekt_nom}` : ''}{m.joy ? ` · ${m.joy}` : ''}{m.muddat ? ` · ${t('muddat')}: ${m.muddat}` : ''} · {t(MUHIMLIK_NOMI[m.muhimlik])}</div>
      {m.matn && <p className="whitespace-pre-wrap rounded border border-border px-2 py-1.5 text-sm">{m.matn}</p>}
      {m.turi === 'predpisaniya' && <PredpisaniyaBlank malumot={{ raqam: String(m.id), sana: m.yaratildi ?? null, obyekt: m.obyekt_nom ?? null, joy: m.joy ?? null, beruvchi: m.beruvchi_nom ?? null, ijrochi: m.ijrochi_nom ?? null, mazmun: [m.sarlavha, m.matn].filter(Boolean).join('. '), muddat: m.muddat ?? null, qoralama: m.holat === 'qoralama' }} />}
      {m.javob_matn && <p className="whitespace-pre-wrap rounded border border-ok/40 bg-ok/5 px-2 py-1.5 text-sm"><b>{t('Javob')}:</b> <JavobMatni matn={m.javob_matn} /></p>}
      {m.yopish_izoh && <p className="text-xs text-text-dim">{t('Yopish izohi')}: {m.yopish_izoh}</p>}

      <div>
        <div className="text-xs font-semibold">{t('Dalil fayllari')} ({d.hujjatlar.length})</div>
        <ul className="mt-1 space-y-0.5">{d.hujjatlar.map((h) => (
          <li key={h.document_id} className="text-xs"><KorishHavola className="text-accent underline" url={hujjatYuklabOlishUrl(h.document_id)} nom={h.fayl} kalit={`doc:${h.document_id}`}><Paperclip size={11} className="mr-1 inline" />{h.fayl ?? `#${h.document_id}`}</KorishHavola>
            <span className="text-text-dim"> · {h.kompaniya_nom} · {t('raund')} {h.raund}</span></li>))}</ul>
      </div>

      <div>
        <div className="text-xs font-semibold">{t('Tarix')}</div>
        <ul className="mt-1 max-h-44 space-y-0.5 overflow-auto">{d.hodisalar.map((h) => (
          <li key={h.id} className={`text-xs ${h.meni ? 'text-text' : 'text-text-dim'}`}><span className="tabular-nums">{sana(h.vaqt)}</span> · {h.kompaniya_nom ?? '—'} · <b>{t(MUR_HODISA[h.tur] ?? HODISA_NOMI[h.tur] ?? h.tur)}</b>{h.matn ? ` — ${h.matn}` : ''}</li>))}</ul>
      </div>

      {m.holat === 'qoralama' && m.men_beruvchiman && (
        <div className="space-y-2 rounded border border-warn/40 p-2">
          <p className="text-xs text-warn">{t('Laboratoriya natijasidan tuzilgan qoralama: tasdiqlamaguningizcha pudratchiga yuborilmaydi.')}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void qaror('tasdiqlash')}>{t('Tasdiqlab yuborish')}</button>
            <button type="button" className={tugma} disabled={band} onClick={() => void bekor()}>{t('Bekor qilish')}</button>
          </div>
        </div>
      )}

      {(m.holat === 'ochiq' || m.holat === 'bajarildi') && (
        <div className="space-y-2 rounded border border-border p-2">
          {m.menga && m.holat === 'ochiq' && m.turi === 'savol' && <VaraqTanlagich kompaniyaId={kompaniyaId} obyektNom={m.obyekt_nom} savol={m.sarlavha} qiymat={varaq} onTanla={setVaraq} />}
          <textarea className={`${inp} block h-16 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)}
            placeholder={m.menga && m.holat === 'ochiq' ? (chaqiruv ? t('Borasizmi? Boshqa kun qulay bo‘lsa, yozing (majburiy)') : t('Nima qilindi? (majburiy)')) : t('Izoh / sabab')} />
          {m.menga && m.holat === 'ochiq' && m.turi === 'predpisaniya' && <p className="text-[11px] text-warn">{t('Predpisaniyani bajarganingizni foto bilan tasdiqlang (majburiy).')}</p>}
          <input type="file" multiple accept={m.turi === 'predpisaniya' ? 'image/*' : undefined} capture={m.turi === 'predpisaniya' ? 'environment' : undefined} className="block text-xs" onChange={(e) => setFayllar(Array.from(e.target.files ?? []))} aria-label={t('Dalil fayllari')} /><DiskdanTanlashTugma kopmi accept={m.turi === 'predpisaniya' ? 'image/*' : undefined} onFayllar={(f) => setFayllar(f)} />
          <div className="flex flex-wrap gap-2">
            {m.menga && m.holat === 'ochiq' && <button type="button" className={tugmaAsosiy} disabled={band || matn.trim().length < 3 || (m.turi === 'predpisaniya' && fayllar.length === 0 && !d.hujjatlar.some((h) => h.men_biriktirdim && h.raund === m.raund))} onClick={() => void javob()}>{chaqiruv ? t('Javob berish') : t('Bajarildi')}</button>}
            {fayllar.length > 0 && <button type="button" className={tugma} disabled={band} onClick={() => void dalilQosh()}>{t('Faqat dalil qo‘shish')}</button>}
            {m.men_beruvchiman && m.holat === 'bajarildi' && <>
              <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void qaror('yopish')}>{t('Qabul qilish va yopish')}</button>
              <button type="button" className={tugma} disabled={band} onClick={() => void qaror('qayta_ochish')}>{t('Qayta ochish')}</button></>}
            {m.men_beruvchiman && m.holat === 'ochiq' && <button type="button" className={tugma} disabled={band} onClick={() => void bekor()}>{t('Bekor qilish')}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Manzil o'zgarsa (`?id=`, `?yonalish=` …) ochiq turgan sahifa ham unga ergashadi — holat faqat birinchi chizishda o'qilmaydi. */
function ManzilKuzatuv({ ozgardi }: { ozgardi: (search: string) => void }) {
  const { search } = useLocation();
  useEffect(() => { ozgardi(search); }, [search, ozgardi]);
  return null;
}

const planyorkaManzil = (p: URLSearchParams): { id: number | null } | null => {
  if (p.get('bolim') !== 'planyorka') return null;
  const id = Number(p.get('id'));
  return { id: Number.isSafeInteger(id) && id > 0 ? id : null };
};

export default function Murojaatlar() {
  const routerda = useInRouterContext();
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  /* Rol uyidan («Bugun») chuqur havola: ?turi=savol|mualliflik_remark&yonalish=menga|mendan. */
  const qidiruv = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  /* ?bolim=planyorka&id= - obyekt yig'ilishi bayonlari shu sahifaning ikkinchi bo'limi. */
  const [planyorka, setPlanyorka] = useState<{ id: number | null } | null>(() => planyorkaManzil(qidiruv));
  const [yonalish, setYonalish] = useState<'menga' | 'mendan'>(qidiruv.get('yonalish') === 'mendan' ? 'mendan' : 'menga');
  const [holat, setHolat] = useState('');
  const [royxat, setRoyxat] = useState<MurojaatQisqa[]>([]);
  const [aloqalar, setAloqalar] = useState<Aloqa[]>([]);
  const [turlar, setTurlar] = useState<MurojaatTuri[]>([]);
  const [tanlangan, setTanlangan] = useState<number | null>(() => { const v = Number(planyorkaManzil(qidiruv) ? 0 : qidiruv.get('id')); return Number.isFinite(v) && v > 0 ? v : null; });
  const [xato, setXato] = useState('');
  const [faqatKechikkan, setFaqatKechikkan] = useState(false);
  const [turFiltr, setTurFiltr] = useState(/^[a-z][a-z0-9_]{1,40}$/.test(qidiruv.get('turi') ?? '') ? (qidiruv.get('turi') as string) : '');
  const [obyektFiltr, setObyektFiltr] = useState(qidiruv.get('obyekt_nom') ?? '');
  const [yuklandi, setYuklandi] = useState(false);
  const [formaKaliti, setFormaKaliti] = useState('');
  const havolaId = useRef<number | null>(tanlangan);
  const sorov = useRef(0);
  const ildiz = useRef<HTMLDivElement>(null);
  const manzilOzgardi = useCallback((search: string) => {
    const p = new URLSearchParams(search);
    const pl = planyorkaManzil(p);
    setPlanyorka(pl);
    if (pl) return;
    const id = Number(p.get('id'));
    const y = p.get('yonalish');
    const tur = p.get('turi') ?? '';
    if (y === 'menga' || y === 'mendan') setYonalish(y);
    setTurFiltr(/^[a-z][a-z0-9_]{1,40}$/.test(tur) ? tur : '');
    setObyektFiltr(p.get('obyekt_nom') ?? '');
    if (Number.isSafeInteger(id) && id > 0) { havolaId.current = id; setTanlangan(id); setHolat(''); setFaqatKechikkan(false); }
    if (p.has('yangi') || p.has('obyekt') || p.has('aloqa')) setFormaKaliti(search);
  }, []);
  /* Havola bilan ochilgan yozuv qaysi tomonda bo'lsa, ro'yxat ham o'sha tabga o'tadi (bir marta). */
  const ochildi = useCallback((m: MurojaatTafsilot['murojaat']) => {
    if (havolaId.current !== m.id) return;
    havolaId.current = null;
    if (m.men_beruvchiman) setYonalish('mendan'); else if (m.menga) setYonalish('menga');
  }, []);
  const korinadi = useMemo(() => royxat.filter((x) => (!turFiltr || x.turi === turFiltr) && (!obyektFiltr || x.obyekt_nom === obyektFiltr)), [royxat, turFiltr, obyektFiltr]);
  const bugun = bugunToshkent();
  const korinadigan = useMemo(() => faqatKechikkan
    ? korinadi.filter((x) => x.kechikkan).sort((a, b) => kechikkanKun(b, bugun) - kechikkanKun(a, bugun) || a.id - b.id)
    : korinadi, [korinadi, faqatKechikkan, bugun]);
  const kechikkanSoni = useMemo(() => royxat.filter((x) => x.kechikkan).length, [royxat]);

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const tartib = ++sorov.current;
    const r = await murojaatlarOl(kompaniyaId, { yonalish, holat: holat || undefined });
    if (tartib !== sorov.current) return; // eskirgan javob yangisini bosib ketmasin
    setYuklandi(true);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setRoyxat(r.natija);
  }, [kompaniyaId, yonalish, holat]);
  useEffect(() => { void yukla(); }, [yukla]);
  useEffect(() => {
    if (!kompaniyaId) return;
    void aloqalarOl(kompaniyaId).then((r) => { if (r.ok) setAloqalar(r.natija); });
    void murojaatTurlariOl(kompaniyaId).then((r) => { if (r.ok) setTurlar(r.natija); });
  }, [kompaniyaId]);

  useMurojaatSignali(() => void yukla(), ildiz, !!kompaniyaId);
  const yaratildi = (id: number | null) => {
    murojaatOzgardi();
    setTurFiltr(''); setObyektFiltr(''); setFaqatKechikkan(false); setHolat('');
    if (id != null) setTanlangan(id);
    if (yonalish === 'mendan' && !holat) void yukla(); else setYonalish('mendan');
  };

  if (!kompaniyaId) return <KompaniyaKerak nima="Murojaatlar" />;
  return (
    <Sahifa sarlavha="Murojaatlar" tavsif="Remark, predpisaniya, savol va sinov so‘rovlari: yozing → ijrochi bajaradi va dalil qo‘yadi → siz yopasiz yoki qayta ochasiz">
      <div className="space-y-3" ref={ildiz}>
        {routerda && <ManzilKuzatuv ozgardi={manzilOzgardi} />}
        <div className="inline-flex overflow-hidden rounded border text-sm" role="group" aria-label={t('Bo‘lim')}>
          {[false, true].map((pl) => (
            <button key={String(pl)} type="button" aria-pressed={!!planyorka === pl} onClick={() => { setPlanyorka(pl ? { id: null } : null); if (!pl) void yukla(); }}
              className={'min-h-[44px] px-4 ' + (!!planyorka === pl ? 'bg-accent/15 text-accent' : '')}>{pl ? t('Planyorka bayonlari') : t('Murojaatlar')}</button>))}
        </div>
        {planyorka ? <Planyorka kompaniyaId={kompaniyaId} kompaniyaNom={joriy?.nom ?? ''} boshId={planyorka.id} /> : <>
        <Bolim sarlavha="Yangi murojaat"><Yaratish key={formaKaliti} kompaniyaId={kompaniyaId} aloqalar={aloqalar} turlar={turlar} onYaratildi={yaratildi} /></Bolim>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded border text-xs">
            {(['menga', 'mendan'] as const).map((y) => (
              <button key={y} type="button" onClick={() => { setYonalish(y); setTanlangan(null); }} className={'px-3 py-1.5 ' + (yonalish === y ? 'bg-accent/15 text-accent' : '')}>{y === 'menga' ? t('Menga') : t('Mendan')}</button>))}
          </div>
          <select aria-label={t('Holat')} className={inp} value={holat} onChange={(e) => setHolat(e.target.value)}>
            <option value="">{t('Barcha holatlar')}</option>{Object.keys(HOLAT_NOMI).map((h) => <option key={h} value={h}>{t(HOLAT_NOMI[h])}</option>)}</select>
          <select aria-label={t('Turi')} className={inp} value={turFiltr} onChange={(e) => setTurFiltr(e.target.value)}>
            <option value="">{t('Barcha turlar')}</option>{turlar.map((x) => <option key={x.kalit} value={x.kalit}>{turNomi(x.kalit, turlar)}</option>)}</select>
          <label className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={faqatKechikkan} onChange={(e) => setFaqatKechikkan(e.target.checked)} />{t('Faqat muddati o‘tganlar')} ({kechikkanSoni})</label>
        </div>
        {obyektFiltr && <button type="button" className={tugma} data-testid="obyekt-filtr" onClick={() => setObyektFiltr('')}>{t('Obyekt')}: {obyektFiltr} ×</button>}
        {xato && <YuklashXatosi xato={xato} qayta={() => void yukla()} />}
        <div className="grid gap-3 lg:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
          <Bolim sarlavha="Ro‘yxat">
            {korinadigan.length === 0 ? (xato ? null : <p className="text-sm text-text-dim">{t(yuklandi ? 'Murojaat yo‘q' : 'Yuklanmoqda…')}</p>) : (
              <ul className="max-h-[65vh] space-y-1 overflow-auto">{korinadigan.map((x) => (
                <li key={x.id}><button type="button" onClick={() => setTanlangan(x.id)} className={`w-full rounded border px-2 py-1.5 text-left text-xs hover:border-accent ${tanlangan === x.id ? 'border-accent bg-accent/5' : 'border-border'}`}>
                  <div className="flex items-center justify-between gap-2"><b>{x.sarlavha}</b>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] ${x.kechikkan ? 'bg-danger/15 text-danger' : x.holat === 'yopildi' ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn'}`}>{x.kechikkan ? t('Kechikkan') : t(HOLAT_NOMI[x.holat] ?? x.holat)}</span>
                    {x.kechikkan && kechikkanKun(x, bugun) > 0 && <span className="text-[10px] text-danger">{kechikkanKun(x, bugun)} {t('kun')}</span>}</div>
                  <div className="text-text-dim">{x.qarshi_nom} · {turNomi(x.turi, turlar)} · {t(MUHIMLIK_NOMI[x.muhimlik])}{x.muddat ? ` · ${x.muddat}` : ''}{x.raund > 1 ? ` · ${t('raund')} ${x.raund}` : ''}</div></button></li>))}</ul>)}
          </Bolim>
          <Bolim sarlavha="Murojaat">
            {tanlangan == null ? <p className="text-sm text-text-dim">{t('Ro‘yxatdan murojaatni tanlang')}</p> : <Tafsilot kompaniyaId={kompaniyaId} id={tanlangan} turlar={turlar} yangila={() => void yukla()} onOchildi={ochildi} />}
          </Bolim>
        </div>
        </>}
      </div>
    </Sahifa>
  );
}
