/**
 * HujjatAylanish.tsx — /admin/hujjat-aylanish. Tomonlar orasidagi hujjat aylanishi bir joyda:
 *   Kiruvchi quti (menga kelgan: tasdiq kutayotgan hujjat, xat, ochiq murojaat/predpisaniya) · Tasdiq zanjirlari (tartib, holat, izoh, qayta yuborish)
 *   · Xatlar reestri (kiruvchi/chiquvchi, raqamli) · Shablonlar (laboratoriya protokoli, osvidetelstvovaniya akti, predpisaniya, soprovod xat).
 * Dizayn: docs/architecture/HUJJAT_AYLANISH_LOGISTIKA_V1.md. Ruxsat, tartib va raqamlash serverda; fayllar — R2 (hujjat reyestri).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Paperclip } from 'lucide-react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { DiskdanTanlashTugma } from '../../hujjat-maydoni/DiskdanTanlash';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { hujjatYukla, hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { aloqalarOl, type Aloqa } from '../../api/t2-tomon';
import {
  XAT_TURLARI, kiruvchiOl, xatQabul, xatTafsilotOl, xatYubor, xatlarOl, zanjirBekor, zanjirQarori, zanjirQayta, zanjirTafsilotOl, zanjirYarat, zanjirlarOl,
  type Kiruvchi, type XatQisqa, type XatTafsilot, type XatTuri, type ZanjirQisqa, type ZanjirTafsilot,
} from '../../api/t2-hujjat-aylanish';
import { STANDART_ZANJIRLAR, egasiAmallari, menQarorChiqaraman, type ZanjirModel } from '../../lib/hujjat-aylanish/zanjir';
import { SHABLON_TOKEN_KODI, SHABLON_TURLARI, type ShablonTuri } from '../../lib/hujjat-aylanish/toliqlik';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { bugunToshkent } from '../../lib/aosr-sana';
import { defektQatorlari, xotiraYoz } from '../../lib/hujjat-aylanish/defekt';
import { DEFEKT_BOSH, DefektAkt, type DefektHolat } from './DefektAkt';
import { IshJurnali } from './IshJurnali';
import { TEXNIKA_NOMI, TEXNIKA_TURLARI, TexnikaHujjat, texnikaTurimi, type TexnikaTuri } from './TexnikaHujjat';
import { SvodniyRaschet } from './SvodniyRaschet';
import { DavalcheskiyAkt } from './DavalcheskiyAkt';
import type { DavTur } from '../../lib/hujjat-aylanish/davalcheskiy';
import { t } from '../../i18n/til';
import { PretenziyaMuddat } from '../../components/pretenziya/PretenziyaMuddat';
import { usePretenziyaOqiy } from '../../components/pretenziya/umumiy';
import { Bolim } from './tomon-ui';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';
import { DataTable, DateText, EmptyState, ErrorState, LoadingState, StatusBadge, sanaMatn, type Column, type HolatTusi } from '../../umumiy/ui/tizim';
import { BirMartaMaydon, BirMartaQoshimcha, BirMartaYuqori, useBirMarta } from './BirMartaMaydon';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';

type Tab = 'kiruvchi' | 'zanjir' | 'xat' | 'shablon' | 'jurnal' | 'ssr';
const ZANJIR_HOLAT: Record<string, string> = { jarayonda: 'Jarayonda', tasdiqlandi: 'Tasdiqlandi', rad: 'Rad etildi', qaytarildi: 'Qaytarildi — tuzatish kerak', bekor: 'Bekor qilingan' };
const QADAM_HOLAT: Record<string, string> = { kutilmoqda: 'Kutilmoqda', navbat: 'Navbatda', tasdiqlandi: 'Tasdiqlandi', rad: 'Rad etildi', qaytarildi: 'Qaytarildi' };
const XAT_TUR_NOMI: Record<XatTuri, string> = { xat: 'Xat', soprovod: 'Soprovod xat', talabnoma: 'Talabnoma', ogohlantirish: 'Ogohlantirish', javob_xati: 'Javob xati', boshqa: 'Boshqa' };
const XAT_HOLAT_NOMI: Record<string, string> = { yuborilgan: 'Yuborilgan', olindi: 'Qabul qilindi', javob_berildi: 'Javob berilgan' };
const HUJJAT_TURI_NOMI: Record<string, string> = {
  aosr: 'АОСР (yashirin ishlar akti)', lab_protokol: 'Laboratoriya protokoli', akt_osvidetelstvovaniya: 'Osvidetelstvovaniya akti',
  yakuniy_qabul: 'Yakuniy qabul dalolatnomasi (obyektni topshirish)',
  nuqson_dalolatnoma: 'Nuqson dalolatnomasi', namuna_akti: 'Beton namunalarini olish akti', taklif_solishtirma: 'Takliflar solishtirma jadvali (tender)', loyiha_ozgarish: 'Loyiha o‘zgarishi', ekspertiza_javob: 'Ekspertiza izohiga javob',
};
/** Давальческие materiallar hujjatlari: alohida forma (DavalcheskiyAkt), shablon ro'yxatida qo'shimcha bandlar. */
const DAV_NOMI: Record<DavTur, string> = { qabul: 'Buyurtmachi materiallarini qabul qilish akti (давальческие)', hisobot: 'Buyurtmachi materiallari sarfi hisoboti (давальческие)' };
const DAV_TURLARI: readonly DavTur[] = ['qabul', 'hisobot'];
const SHABLON_NOMI: Record<ShablonTuri, string> = {
  lab_protokol: 'Laboratoriya sinov protokoli', akt_osvidetelstvovaniya: 'Osvidetelstvovaniya akti', predpisaniya: 'Texnik nazorat predpisaniyasi', soprovod_xat: 'Soprovod xat', yakuniy_qabul: 'Yakuniy qabul dalolatnomasi',
  nuqson_dalolatnoma: 'Nuqson dalolatnomasi', namuna_akti: 'Beton namunalarini olish akti', taklif_solishtirma: 'Takliflar solishtirma jadvali (tender)',
};

const ZANJIR_TUSI: Record<string, HolatTusi> = { jarayonda: 'progress', tasdiqlandi: 'done', rad: 'late', qaytarildi: 'late', bekor: 'draft' };
const XAT_TUSI: Record<string, HolatTusi> = { yuborilgan: 'progress', olindi: 'progress', javob_berildi: 'done' };
/** Murojaat turi kodi -> odam tilidagi nom (t2_tomon_murojaat_turi urug'i + so'rov turlari); noma'lum kod ko'rsatilmaydi. */
const MUROJAAT_TURI_NOMI: Record<string, string> = {
  remark: 'Remark', predpisaniya: 'Predpisaniya', ekspertiza_izoh: 'Ekspertiza izohi', mualliflik_remark: 'Mualliflik remarki', savol: 'Savol (RFI)',
  sinov_sorovi: 'Sinov so‘rovi', yetkazish_talabi: 'Yetkazib berish talabi', ozgartirish_sorovi: 'O‘zgartirish so‘rovi', hujjat_sorovi: 'Hujjat so‘rovi', boshqa: 'Boshqa',
};
const ROL_NOMI: Record<string, string> = { texnadzor: 'Texnik nazorat', zakazchik: 'Buyurtmachi', pudratchi: 'Pudratchi', loyihachi: 'Loyihachi', laboratoriya: 'Laboratoriya', investor: 'Investor' };
const rolMatni = (r: string) => (ROL_NOMI[r] ? t(ROL_NOMI[r]) : r);
const TARIX_NOMI: Record<string, string> = { yaratildi: 'Yaratildi', yuborildi: 'Yuborildi', tasdiqlash: 'Tasdiqlandi', tasdiqlandi: 'Tasdiqlandi', rad: 'Rad etildi', qaytarish: 'Qaytarildi', qaytarildi: 'Qaytarildi', qayta: 'Qayta yuborildi', qayta_yuborildi: 'Qayta yuborildi', bekor: 'Bekor qilindi' };

/** Ro'yxat qatorining umumiy shakli: Mavzu | Kimdan | Turi | Muddat | Holat. */
type Kirim = { id: number; mavzu: string; kimdan: string | null; turi: string; muddat: string | null; kechikkan: boolean; holat: string; tus: HolatTusi };
type Muddatli = { muddat: string | null; kechikkan?: boolean };
function muddatUstuni<T extends Muddatli>() {
  const ustun: Column<T> = {
    key: 'muddat', header: t('Muddat'), value: (r) => r.muddat,
    render: (r) => {
      if (!r.muddat) return '—';
      return <DateText value={r.muddat} className={r.kechikkan ? 'text-danger' : ''} />;
    },
  };
  return ustun;
}
const kirimUstunlari = (): Column<Kirim>[] => [
  { key: 'mavzu', header: t('Mavzu'), primary: true, minWidth: 260, value: (r) => r.mavzu },
  { key: 'kimdan', header: t('Kimdan'), truncate: 220, value: (r) => r.kimdan },
  { key: 'turi', header: t('Turi'), truncate: 220, value: (r) => r.turi },
  muddatUstuni<Kirim>(),
  { key: 'holat', header: t('Holat'), type: 'status', render: (r) => { if (r.kechikkan) return <StatusBadge tone="late">{t('muddat o‘tgan')}</StatusBadge>; return <StatusBadge tone={r.tus}>{r.holat}</StatusBadge>; } },
];

/** Bitta faylni R2 ga yuklaydi (kompaniyaning umumiy loyihasi ostida); hujjat ID qaytaradi. */
async function faylYukla(kompaniyaId: number, file: File | null, turi: string): Promise<number | null | 'xato'> {
  if (!file) return null;
  const lr = await sbLoyihaUmumiy(kompaniyaId);
  if (!lr.ok || !lr.id) { toast(lr.error || t('Fayl uchun loyiha topilmadi'), 'danger'); return 'xato'; }
  const r = await hujjatYukla({ file, kompaniyaId, loyihaId: lr.id, documentType: turi });
  if (!r.ok) { toast(r.xato || t('Fayl yuklanmadi'), 'danger'); return 'xato'; }
  return r.data.document_id;
}

/* ───────────── Kiruvchi quti ───────────── */
function KiruvchiQuti({ kompaniyaId, ochish }: { kompaniyaId: number; ochish: (tab: Tab, id: number) => void }) {
  const [d, setD] = useState<Kiruvchi | null>(null);
  const [xato, setXato] = useState('');
  const yukla = useCallback(() => { setXato(''); void kiruvchiOl(kompaniyaId).then((r) => { if (r.ok) setD(r.natija); else setXato(r.error); }); }, [kompaniyaId]);
  useEffect(() => { yukla(); }, [yukla]);
  if (xato) return <ErrorState reason={xato} onRetry={yukla} />;
  if (!d) return <LoadingState rows={6} columns={5} />;
  const bosh = !d.zanjirlar.length && !d.xatlar.length && !d.murojaatlar.length;
  const ustun = kirimUstunlari();
  return (
    <div className="space-y-4">
      {bosh && <EmptyState title={t('Hozircha sizdan hech narsa kutilmayapti.')} />}
      {d.zanjirlar.length > 0 && <Bolim sarlavha={`${t('Tasdiqingiz kutilmoqda')} (${d.sanoq.zanjir})`}>
        <DataTable<Kirim> label={t('Tasdiqingiz kutilmoqda')} columns={ustun} rowKey={(r) => r.id} onRowClick={(r) => ochish('zanjir', r.id)}
          rows={d.zanjirlar.map((z) => ({ id: z.id, mavzu: z.sarlavha, kimdan: z.egasi_nom, kechikkan: z.kechikkan, muddat: z.muddat, tus: 'progress', holat: t('Tasdiq kutilmoqda'),
            turi: `${rolMatni(z.rol)}${z.raund > 1 ? ` · ${t('raund')} ${z.raund}` : ''}` }))} />
      </Bolim>}
      {d.xatlar.length > 0 && <Bolim sarlavha={`${t('Kiruvchi xatlar')} (${d.sanoq.xat})`}>
        <DataTable<Kirim> label={t('Kiruvchi xatlar')} columns={ustun} rowKey={(r) => r.id} onRowClick={(r) => ochish('xat', r.id)}
          rows={d.xatlar.map((x) => ({ id: x.id, mavzu: `${x.raqam} — ${x.mavzu}`, kimdan: x.qarshi_nom, kechikkan: x.kechikkan, muddat: x.javob_muddati,
            turi: t(XAT_TUR_NOMI[x.turi] ?? 'Boshqa'), tus: XAT_TUSI[x.holat] ?? 'progress', holat: t(XAT_HOLAT_NOMI[x.holat] ?? 'Yuborilgan') }))} />
      </Bolim>}
      {d.murojaatlar.length > 0 && <Bolim sarlavha={`${t('Ochiq murojaat va predpisaniyalar')} (${d.sanoq.murojaat})`} amal={<Link to="/admin/murojaatlar" className="text-xs text-accent underline">{t('Hammasi')}</Link>}>
        <DataTable<Kirim> label={t('Ochiq murojaat va predpisaniyalar')} columns={ustun} rowKey={(r) => r.id}
          rows={d.murojaatlar.map((m) => ({ id: m.id, mavzu: m.sarlavha, kimdan: m.beruvchi_nom, kechikkan: m.kechikkan, muddat: m.muddat, tus: 'progress', holat: t('Ochiq'),
            turi: t(MUROJAAT_TURI_NOMI[m.turi] ?? 'Murojaat') }))} />
      </Bolim>}
    </div>
  );
}

/* ───────────── Tasdiq zanjiri ───────────── */
function ZanjirTafsilotPaneli({ kompaniyaId, id, yangila }: { kompaniyaId: number; id: number; yangila: () => void }) {
  const [d, setD] = useState<ZanjirTafsilot | null>(null);
  const [izoh, setIzoh] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const r = await zanjirTafsilotOl(kompaniyaId, id); if (r.ok) setD(r.natija); else toast(r.error, 'danger'); }, [kompaniyaId, id]);
  useEffect(() => { setD(null); setIzoh(''); setFile(null); void ol(); }, [ol]);
  if (!d) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  const z = d.zanjir;
  const model: ZanjirModel = { holat: z.holat, meniki: z.meniki, qadamlar: d.qadamlar.map((q) => ({ tartib: q.tartib, holat: q.holat, men: q.men, muddat: q.muddat })) };
  const ega = egasiAmallari(model);
  const qaror = async (q: 'tasdiqlash' | 'rad' | 'qaytarish') => {
    if (q !== 'tasdiqlash' && izoh.trim().length < 3) { toast(t('Sababni yozing'), 'danger'); return; }
    setBand(true); const r = await zanjirQarori(kompaniyaId, id, q, izoh); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    setIzoh(''); yangila(); void ol();
  };
  const qayta = async () => {
    setBand(true);
    const doc = await faylYukla(kompaniyaId, file, 'zanjir_hujjat');
    if (doc === 'xato') { setBand(false); return; }
    const r = await zanjirQayta(kompaniyaId, id, izoh, doc); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Qayta yuborildi'), 'ok'); setIzoh(''); setFile(null); yangila(); void ol();
  };
  const bekor = async () => { setBand(true); const r = await zanjirBekor(kompaniyaId, id, izoh); setBand(false); if (!r.ok) toast(r.error, 'danger'); else { yangila(); void ol(); } };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm"><b>{z.sarlavha}</b>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px]">{t(HUJJAT_TURI_NOMI[z.hujjat_turi] ?? z.hujjat_turi)}</span>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px]">{t(ZANJIR_HOLAT[z.holat] ?? z.holat)}{z.raund > 1 ? ` · ${t('raund')} ${z.raund}` : ''}</span>
        {z.document_id != null && <KorishHavola className="text-xs text-accent underline" url={hujjatYuklabOlishUrl(z.document_id)} kalit={`doc:${z.document_id}`}><Paperclip size={11} className="mr-1 inline" />{t('Hujjat fayli')}</KorishHavola>}</div>
      <ol className="space-y-1">{d.qadamlar.map((q) => (
        <li key={q.tartib} className={`text-sm ${q.holat === 'navbat' ? 'font-semibold' : ''}`}>{q.tartib}. {rolMatni(q.rol)} — {q.kompaniya_nom ?? '—'} · {t(QADAM_HOLAT[q.holat] ?? q.holat)}
          {q.muddat ? <span className="text-text-dim"> · {t('muddat')}: {sanaMatn(q.muddat)}</span> : null}{q.izoh ? <span className="text-text-dim"> · {q.izoh}</span> : null}</li>))}</ol>
      <div>
        <div className="text-xs font-semibold">{t('Tarix')}</div>
        <ul className="mt-1 max-h-44 space-y-0.5 overflow-auto">{d.tarix.map((h, i) => (
          <li key={i} className={`text-xs ${h.men ? 'text-text' : 'text-text-dim'}`}><DateText value={h.vaqt} time /> · {h.kompaniya_nom ?? '—'} · <b>{TARIX_NOMI[h.harakat] ? t(TARIX_NOMI[h.harakat]) : h.harakat}</b>{h.izoh ? ` — ${h.izoh}` : ''}</li>))}</ul>
      </div>
      {(menQarorChiqaraman(model) || ega.qayta || ega.bekor) && (
        <div className="space-y-2 rounded border border-border p-2">
          <textarea className={`${inp} block h-16 w-full`} value={izoh} onChange={(e) => setIzoh(e.target.value)} placeholder={t('Izoh (rad etish va qaytarishda majburiy)')} />
          {ega.qayta && <><input type="file" className="block text-xs" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label={t('Tuzatilgan hujjat fayli')} />
        <DiskdanTanlashTugma onFayllar={(fl) => setFile(fl[0] ?? null)} onXato={(m) => toast(m, 'danger')} />
        {file && <span className="text-xs text-text-dim" data-testid="tanlangan-fayl">{file.name}</span>}</>}
          <div className="flex flex-wrap gap-2">
            {menQarorChiqaraman(model) && <>
              <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void qaror('tasdiqlash')}>{t('Tasdiqlash')}</button>
              <button type="button" className={tugma} disabled={band} onClick={() => void qaror('qaytarish')}>{t('Tuzatishga qaytarish')}</button>
              <button type="button" className={tugma} disabled={band} onClick={() => void qaror('rad')}>{t('Rad etish')}</button></>}
            {ega.qayta && <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void qayta()}>{t('Tuzatib qayta yuborish')}</button>}
            {ega.bekor && <button type="button" className={tugma} disabled={band} onClick={() => void bekor()}>{t('Bekor qilish')}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function ZanjirYaratish({ kompaniyaId, aloqalar, onYaratildi }: { kompaniyaId: number; aloqalar: Aloqa[]; onYaratildi: () => void }) {
  const { joriy } = useKompaniya();
  const faol = aloqalar.filter((a) => a.holat === 'faol' && a.qarshi_kompaniya_id != null);
  const [turi, setTuri] = useState('aosr');
  const [sarlavha, setSarlavha] = useState('');
  const [qadamlar, setQadamlar] = useState<Array<{ kompaniyaId: number | ''; rol: string; muddat: string }>>([{ kompaniyaId: '', rol: 'texnadzor', muddat: '' }]);
  const [file, setFile] = useState<File | null>(null);
  const [band, setBand] = useState(false);
  const shablonQadamlar = (tur: string) => setQadamlar((STANDART_ZANJIRLAR[tur] ?? ['texnadzor']).map((rol) => ({
    kompaniyaId: faol.find((a) => a.qarshi_rol.toLowerCase().includes(rol.slice(0, 5)))?.qarshi_kompaniya_id ?? '', rol, muddat: '',
  })));
  const tayyor = sarlavha.trim().length >= 3 && qadamlar.length > 0 && qadamlar.every((q) => q.kompaniyaId !== '' && q.rol.trim().length >= 2);
  const yubor = async () => {
    setBand(true);
    const doc = await faylYukla(kompaniyaId, file, 'zanjir_hujjat');
    if (doc === 'xato') { setBand(false); return; }
    const r = await zanjirYarat(kompaniyaId, { hujjatTuri: turi, sarlavha, documentId: doc, qadamlar: qadamlar.map((q) => ({ kompaniyaId: Number(q.kompaniyaId), rol: q.rol.trim(), muddat: q.muddat })) });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Tasdiqqa yuborildi'), 'ok'); setSarlavha(''); setFile(null); onYaratildi();
  };
  return (
    <div className="space-y-2">
      <div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-text-dim">{t('Hujjat turi')}
          <select className={`${inp} mt-1 block w-full`} value={turi} onChange={(e) => { setTuri(e.target.value); shablonQadamlar(e.target.value); }}>
            {Object.keys(HUJJAT_TURI_NOMI).map((k) => <option key={k} value={k}>{t(HUJJAT_TURI_NOMI[k])}</option>)}</select></label>
        <label className="text-xs text-text-dim md:col-span-2">{t('Sarlavha')}<input className={`${inp} mt-1 block w-full`} value={sarlavha} onChange={(e) => setSarlavha(e.target.value)} /></label>
      </div>
      <div className="text-xs font-semibold">{t('Tasdiq tartibi')}</div>
      {qadamlar.map((q, i) => (
        <div key={i} className="grid gap-2 md:grid-cols-4">
          <select className={inp} value={q.kompaniyaId} onChange={(e) => setQadamlar(qadamlar.map((x, j) => (j === i ? { ...x, kompaniyaId: e.target.value ? Number(e.target.value) : '' } : x)))} aria-label={t('Kompaniya')}>
            <option value="">{t('— kompaniya —')}</option>
            {joriy && <option value={kompaniyaId}>{joriy.nom} ({t('o‘zimiz')})</option>}
            {faol.map((a) => <option key={a.id} value={a.qarshi_kompaniya_id ?? ''}>{a.qarshi_nom} ({a.qarshi_rol})</option>)}</select>
          <input className={inp} value={q.rol} onChange={(e) => setQadamlar(qadamlar.map((x, j) => (j === i ? { ...x, rol: e.target.value } : x)))} aria-label={t('Qadam roli')} />
          <input type="date" className={inp} value={q.muddat} onChange={(e) => setQadamlar(qadamlar.map((x, j) => (j === i ? { ...x, muddat: e.target.value } : x)))} aria-label={t('Muddat')} />
          <button type="button" className={tugma} disabled={qadamlar.length < 2} onClick={() => setQadamlar(qadamlar.filter((_, j) => j !== i))}>{t('Olib tashlash')}</button>
        </div>))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tugma} disabled={qadamlar.length >= 8} onClick={() => setQadamlar([...qadamlar, { kompaniyaId: '', rol: 'texnadzor', muddat: '' }])}>{t('Qadam qo‘shish')}</button>
        <input type="file" className="text-xs" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label={t('Hujjat fayli')} />
        <DiskdanTanlashTugma onFayllar={(fl) => setFile(fl[0] ?? null)} onXato={(m) => toast(m, 'danger')} />
        {file && <span className="text-xs text-text-dim" data-testid="tanlangan-fayl">{file.name}</span>}
        <button type="button" className={tugmaAsosiy} disabled={band || !tayyor} onClick={() => void yubor()}>{t('Tasdiqqa yuborish')}</button>
      </div>
    </div>
  );
}

function Zanjirlar({ kompaniyaId, aloqalar, tanlash, tanlangan }: { kompaniyaId: number; aloqalar: Aloqa[]; tanlash: (id: number | null) => void; tanlangan: number | null }) {
  const [yonalish, setYonalish] = useState<'menga' | 'mendan'>('menga');
  const [royxat, setRoyxat] = useState<ZanjirQisqa[] | null>(null);
  const [xato, setXato] = useState('');
  const yukla = useCallback(async () => { const r = await zanjirlarOl(kompaniyaId, { yonalish }); if (r.ok) { setRoyxat(r.natija); setXato(''); } else setXato(r.error); }, [kompaniyaId, yonalish]);
  useEffect(() => { void yukla(); }, [yukla]);
  return (
    <div className="space-y-4">
      <Bolim sarlavha={t('Yangi hujjatni tasdiqqa yuborish')}><ZanjirYaratish kompaniyaId={kompaniyaId} aloqalar={aloqalar} onYaratildi={() => void yukla()} /></Bolim>
      <Bolim sarlavha={t('Tasdiq zanjirlari')} amal={
        <select className={inp} value={yonalish} onChange={(e) => setYonalish(e.target.value as 'menga' | 'mendan')} aria-label={t('Yo‘nalish')}>
          <option value="menga">{t('Menga tasdiqqa kelgan')}</option><option value="mendan">{t('Men yuborgan')}</option></select>}>
        <DataTable<ZanjirQisqa> label={t('Tasdiq zanjirlari')} rows={royxat ?? []} rowKey={(z) => z.id} loading={royxat == null && !xato}
          error={xato || undefined} onRetry={() => void yukla()} empty={{ title: t('Zanjirlar yo‘q.') }}
          onRowClick={(z) => tanlash(tanlangan === z.id ? null : z.id)} selected={(z) => tanlangan === z.id}
          columns={[
            { key: 'mavzu', header: t('Mavzu'), primary: true, minWidth: 240, value: (z) => z.sarlavha },
            { key: 'turi', header: t('Turi'), truncate: 260, value: (z) => t(HUJJAT_TURI_NOMI[z.hujjat_turi] ?? 'Boshqa') },
            { key: 'holat', header: t('Holat'), type: 'status', render: (z) => <StatusBadge tone={ZANJIR_TUSI[z.holat] ?? 'draft'}>{t(ZANJIR_HOLAT[z.holat] ?? 'Boshqa')}</StatusBadge> },
            { key: 'navbat', header: t('Navbat'), render: (z) => (z.navbat_menda ? <StatusBadge tone="progress">{t('sizning navbatingiz')}</StatusBadge> : z.navbat_rol && z.holat === 'jarayonda' ? rolMatni(z.navbat_rol) : '—') },
          ]} />
        {tanlangan != null && <div className="mt-3 border-t border-border pt-3"><ZanjirTafsilotPaneli kompaniyaId={kompaniyaId} id={tanlangan} yangila={() => void yukla()} /></div>}
      </Bolim>
    </div>
  );
}

/* ───────────── Xatlar ───────────── */
function XatYozish({ kompaniyaId, aloqalar, otaXat, onYuborildi }: { kompaniyaId: number; aloqalar: Aloqa[]; otaXat: XatTafsilot['xat'] | null; onYuborildi: () => void }) {
  const faol = aloqalar.filter((a) => a.holat === 'faol' && a.qarshi_kompaniya_id != null);
  const [qabul, setQabul] = useState<number | ''>('');
  const [turi, setTuri] = useState<XatTuri>('xat');
  const [mavzu, setMavzu] = useState('');
  const [matn, setMatn] = useState('');
  const [muddat, setMuddat] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [band, setBand] = useState(false);
  useEffect(() => { if (otaXat) { setQabul(otaXat.qarshi_kompaniya_id); setTuri('javob_xati'); setMavzu(`Re: ${otaXat.mavzu}`); } }, [otaXat]);
  useEffect(() => { if (qabul === '' && faol.length === 1) setQabul(faol[0].qarshi_kompaniya_id ?? ''); }, [faol, qabul]);
  if (!faol.length) return <p className="text-sm text-text-dim">{t('Xat yuborish uchun avval faol aloqa kerak (Tomonlar aloqasi).')}</p>;
  const yubor = async () => {
    if (qabul === '') return;
    setBand(true);
    const doc = await faylYukla(kompaniyaId, file, 'xat');
    if (doc === 'xato') { setBand(false); return; }
    const r = await xatYubor(kompaniyaId, { qabulKompaniyaId: qabul, turi, mavzu, matn, javobMuddati: muddat, documentId: doc, otaXatId: otaXat?.id ?? null });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(`${t('Xat yuborildi')}: ${r.natija.raqam}`, 'ok'); setMavzu(''); setMatn(''); setMuddat(''); setFile(null); onYuborildi();
  };
  return (
    <div className="grid gap-2 md:grid-cols-4">
      <label className="text-xs text-text-dim">{t('Kimga')}
        <select className={`${inp} mt-1 block w-full`} value={qabul} onChange={(e) => setQabul(e.target.value ? Number(e.target.value) : '')}>
          <option value="">{t('— tanlang —')}</option>{faol.map((a) => <option key={a.id} value={a.qarshi_kompaniya_id ?? ''}>{a.qarshi_nom} ({a.qarshi_rol})</option>)}</select></label>
      <label className="text-xs text-text-dim">{t('Turi')}
        <select className={`${inp} mt-1 block w-full`} value={turi} onChange={(e) => setTuri(e.target.value as XatTuri)}>{XAT_TURLARI.map((x) => <option key={x} value={x}>{t(XAT_TUR_NOMI[x])}</option>)}</select></label>
      <label className="text-xs text-text-dim md:col-span-2">{t('Mavzu')}<input className={`${inp} mt-1 block w-full`} value={mavzu} onChange={(e) => setMavzu(e.target.value)} /></label>
      <label className="text-xs text-text-dim md:col-span-3">{t('Matn')}<textarea className={`${inp} mt-1 block h-20 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)} /></label>
      <label className="text-xs text-text-dim">{t('Javob muddati')}<input type="date" className={`${inp} mt-1 block w-full`} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></label>
      <div className="flex flex-wrap items-end gap-2 md:col-span-4">
        <input type="file" className="text-xs" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label={t('Ilova fayli')} />
        <DiskdanTanlashTugma onFayllar={(fl) => setFile(fl[0] ?? null)} onXato={(m) => toast(m, 'danger')} />
        {file && <span className="text-xs text-text-dim" data-testid="tanlangan-fayl">{file.name}</span>}
        <button type="button" className={tugmaAsosiy} disabled={band || qabul === '' || mavzu.trim().length < 3} onClick={() => void yubor()}>{t('Xat yuborish')}</button>
      </div>
    </div>
  );
}

function Xatlar({ kompaniyaId, aloqalar, tanlangan, tanlash }: { kompaniyaId: number; aloqalar: Aloqa[]; tanlangan: number | null; tanlash: (id: number | null) => void }) {
  const [yonalish, setYonalish] = useState<'kiruvchi' | 'chiquvchi'>('kiruvchi');
  const [royxat, setRoyxat] = useState<XatQisqa[] | null>(null);
  const [d, setD] = useState<XatTafsilot | null>(null);
  const [javob, setJavob] = useState(false);
  const [xato, setXato] = useState('');
  const yukla = useCallback(async () => { const r = await xatlarOl(kompaniyaId, { yonalish }); if (r.ok) { setRoyxat(r.natija); setXato(''); } else setXato(r.error); }, [kompaniyaId, yonalish]);
  useEffect(() => { void yukla(); }, [yukla]);
  useEffect(() => { setD(null); setJavob(false); if (tanlangan != null) void xatTafsilotOl(kompaniyaId, tanlangan).then((r) => { if (r.ok) setD(r.natija); else toast(r.error, 'danger'); }); }, [kompaniyaId, tanlangan]);
  const qabulQil = async (id: number) => { const r = await xatQabul(kompaniyaId, id); if (!r.ok) { toast(r.error, 'danger'); return; } toast(`${t('Kiruvchi raqam')}: ${r.natija.kiruvchi_raqam}`, 'ok'); void yukla(); tanlash(id); };
  return (
    <div className="space-y-4">
      <Bolim sarlavha={javob && d ? `${t('Javob xati')}: ${d.xat.chiquvchi_raqam}` : t('Yangi xat')}><XatYozish kompaniyaId={kompaniyaId} aloqalar={aloqalar} otaXat={javob && d ? d.xat : null} onYuborildi={() => { setJavob(false); void yukla(); }} /></Bolim>
      <Bolim sarlavha={t('Xatlar reestri')} amal={
        <select className={inp} value={yonalish} onChange={(e) => { setYonalish(e.target.value as 'kiruvchi' | 'chiquvchi'); tanlash(null); }} aria-label={t('Yo‘nalish')}>
          <option value="kiruvchi">{t('Kiruvchi')}</option><option value="chiquvchi">{t('Chiquvchi')}</option></select>}>
        <DataTable<XatQisqa> label={t('Xatlar reestri')} rows={royxat ?? []} rowKey={(x) => x.id} loading={royxat == null && !xato}
          error={xato || undefined} onRetry={() => void yukla()} empty={{ title: t('Xatlar yo‘q.') }}
          onRowClick={(x) => tanlash(tanlangan === x.id ? null : x.id)} selected={(x) => tanlangan === x.id}
          columns={[
            { key: 'raqam', header: t('Raqam'), value: (x) => (x.kiruvchi ? (x.kiruvchi_raqam ?? x.chiquvchi_raqam) : x.chiquvchi_raqam) },
            { key: 'mavzu', header: t('Mavzu'), primary: true, minWidth: 220, value: (x) => x.mavzu },
            { key: 'tomon', header: t('Qarshi tomon'), truncate: 200, value: (x) => x.qarshi_nom },
            { key: 'turi', header: t('Turi'), value: (x) => t(XAT_TUR_NOMI[x.turi] ?? 'Boshqa') },
            { key: 'sana', header: t('Sana'), type: 'date', value: (x) => x.sana },
            { key: 'muddat', header: t('Javob muddati'), render: (x) => (x.javob_muddati ? <DateText value={x.javob_muddati} className={x.kechikkan ? 'text-danger' : ''} /> : '—') },
            { key: 'holat', header: t('Holat'), type: 'status', render: (x) => (x.kechikkan ? <StatusBadge tone="late">{t('muddat o‘tgan')}</StatusBadge> : <StatusBadge tone={XAT_TUSI[x.holat] ?? 'progress'}>{t(XAT_HOLAT_NOMI[x.holat] ?? 'Yuborilgan')}</StatusBadge>) },
          ]} />
        {d && <div className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
          <div><b>{d.xat.mavzu}</b> <span className="text-text-dim">· {d.xat.yuboruvchi_nom} → {d.xat.qabul_nom} · {d.xat.chiquvchi_raqam}{d.xat.kiruvchi_raqam ? ` / ${d.xat.kiruvchi_raqam}` : ''}</span></div>
          {d.xat.matn && <p className="whitespace-pre-wrap rounded border border-border px-2 py-1.5">{d.xat.matn}</p>}
          {d.xat.document_id != null && <KorishHavola className="text-xs text-accent underline" url={hujjatYuklabOlishUrl(d.xat.document_id)} kalit={`doc:${d.xat.document_id}`}><Paperclip size={11} className="mr-1 inline" />{t('Ilova fayli')}</KorishHavola>}
          {d.xat.kiruvchi && <div className="flex gap-2">
            {!d.xat.kiruvchi_raqam && <button type="button" className={tugmaAsosiy} onClick={() => void qabulQil(d.xat.id)}>{t('Qabul qilish (kiruvchi raqam berish)')}</button>}
            {d.xat.holat !== 'javob_berildi' && <button type="button" className={tugma} onClick={() => setJavob(true)}>{t('Javob yozish')}</button>}</div>}
        </div>}
      </Bolim>
    </div>
  );
}

/* ───────────── Shablonlar ───────────── */
const MAYDONLAR: Record<ShablonTuri, ReadonlyArray<{ k: string; nom: string; katta?: boolean; tanlov?: ReadonlyArray<readonly [string, string]> }>> = {
  lab_protokol: [{ k: 'laboratoriya', nom: 'Laboratoriya' }, { k: 'sinovTuri', nom: 'Sinov turi' }, { k: 'konstruksiya', nom: 'Konstruksiya / namuna olingan joy' }, { k: 'marka', nom: 'Marka / sinf' },
    { k: 'normativ', nom: 'Normativ hujjat (ShNK/GOST)' }, { k: 'xulosa', nom: 'Xulosa (mos / mos emas)', katta: true }],
  akt_osvidetelstvovaniya: [{ k: 'ishNomi', nom: 'Nima ko‘rsatilmoqda' }, { k: 'loyiha', nom: 'Loyiha shifri / chizmalar' }, { k: 'ishTavsifi', nom: 'Bajarilgan ishlar tavsifi', katta: true },
    { k: 'materiallar', nom: 'Materiallar (sertifikatlar)', katta: true }, { k: 'chetlanishlar', nom: 'Loyihadan chetlanishlar', katta: true }, { k: 'xulosa', nom: 'Komissiya qarori', katta: true }],
  predpisaniya: [{ k: 'muddat', nom: 'Bartaraf etish muddati' }, { k: 'normativ', nom: 'Asos (norma, band)' }, { k: 'nuqsonlar', nom: 'Nuqsonlar (har qator — bitta nuqson)', katta: true }],
  yakuniy_qabul: [{ k: 'zakazchik', nom: 'Buyurtmachi' }, { k: 'texnadzor', nom: 'Texnik nazorat' }, { k: 'loyihachi', nom: 'Loyihalovchi tashkilot' }, { k: 'ekspluatatsiya', nom: 'Ekspluatatsiya qiluvchi tashkilot' },
    { k: 'shartnoma', nom: 'Pudrat shartnomasi (raqam, sana)' }, { k: 'ishBoshlanishi', nom: 'Ishlar boshlangan sana' }, { k: 'ishTugashi', nom: 'Ishlar tugagan sana' }, { k: 'loyiha', nom: 'Loyiha shifri' },
    { k: 'komissiya', nom: 'Komissiya a’zolari (har qator: F.I.O., lavozim, tashkilot)', katta: true },
    { k: 'qabulQarori', nom: 'Komissiya qarori', tanlov: [['', '— tanlang —'], ['qabul', 'Obyekt foydalanishga qabul qilindi'], ['qabul_emas', 'Obyekt qabul qilinmadi']] },
    { k: 'nuqsonlar', nom: 'Qolgan nuqsonlar (har qator — bitta nuqson)', katta: true }, { k: 'xulosa', nom: 'Qo‘shimcha xulosa', katta: true }],
  soprovod_xat: [{ k: 'qabulQiluvchi', nom: 'Kimga' }, { k: 'mavzu', nom: 'Mavzu' }, { k: 'muddat', nom: 'Javob muddati' }, { k: 'matn', nom: 'Matn', katta: true }, { k: 'ilovalar', nom: 'Ilovalar (har qator — bitta hujjat)', katta: true }],
  nuqson_dalolatnoma: [{ k: 'pudratchi', nom: 'Pudratchi' }, { k: 'zakazchik', nom: 'Buyurtmachi' }, { k: 'muddat', nom: 'Bartaraf etish muddati' }, { k: 'normativ', nom: 'Asos (norma, band)' },
    { k: 'nuqsonlar', nom: 'Nuqsonlar (har qator: nuqson; joyi)', katta: true }, { k: 'xulosa', nom: 'Xulosa (kim hisobidan bartaraf etiladi)', katta: true }],
  namuna_akti: [{ k: 'laboratoriya', nom: 'Laboratoriya' }, { k: 'texnadzor', nom: 'Texnik nazorat' }, { k: 'konstruksiya', nom: 'Konstruksiya (o‘qlar, belgi)' }, { k: 'marka', nom: 'Beton sinfi (loyiha bo‘yicha)' },
    { k: 'yetkazuvchi', nom: 'Beton yetkazuvchi' }, { k: 'betonHajmi', nom: 'Yotqizilgan hajm, m³' }, { k: 'normativ', nom: 'Normativ hujjat (GOST/O‘z DSt)' },
    { k: 'namunalar', nom: 'Namunalar (har qator: seriya; soni; joyi; izoh)', katta: true }],
  taklif_solishtirma: [{ k: 'mavzu', nom: 'Xarid predmeti' }, { k: 'takliflar', nom: 'Takliflar (har qator: ishtirokchi; summa QQS siz; muddat; kafolat; izoh)', katta: true },
    { k: 'golib', nom: 'G‘olib (ishtirokchi nomi)' }, { k: 'xulosa', nom: 'Tanlov asosi', katta: true }],
};

/** Hujjatni kim tayyorlaydi — joriy kompaniya nomi shu maydonga tushadi (qolganlari formadan). Ko'rsatilmagan tur — pudratchi (avvalgi xulq). */
const TAYYORLOVCHI: Partial<Record<ShablonTuri, 'pudratchi' | 'texnadzor' | 'zakazchik'>> = { nuqson_dalolatnoma: 'texnadzor', taklif_solishtirma: 'zakazchik' };

function Shablonlar() {
  const { joriy } = useKompaniya();
  const [tur, setTur] = useState<ShablonTuri>('lab_protokol');
  const [texnika, setTexnika] = useState<TexnikaTuri | null>(null);
  const [q, setQ] = useState<Record<string, string>>({});
  const [yetishmaydi, setYetishmaydi] = useState<Array<{ nom: string; sabab: string }>>([]);
  // Nuqson dalolatnomasi: ta'mirlash defekt akti (smeta ishlaridan) — standart; o'chirilsa avvalgi texnik nazorat shakli.
  const [defektRejim, setDefektRejim] = useState(true);
  const [defekt, setDefekt] = useState<DefektHolat>(DEFEKT_BOSH);
  // Давальческие materiallar hujjatlari (qabul akti / sarf hisoboti): null — oddiy shablon.
  const [dav, setDav] = useState<DavTur | null>(null);
  const ol = useCallback((k: string, v: string) => setQ((x) => ({ ...x, [k]: v })), []);
  const tamir = !dav && tur === 'nuqson_dalolatnoma' && defektRejim;
  // «Bir marta kiritish»: tizim biladigan maydonlar o'zi to'ladi (ta'mirlash defekt akti va давальческие o'z to'ldirishiga ega).
  const pf = useBirMarta({ kompaniyaId: joriy?.id ?? null, kompaniyaNom: joriy?.nom ?? null, tur, ozRol: TAYYORLOVCHI[tur] ?? 'pudratchi', faol: !dav && !tamir, q, ol });
  useEffect(() => { if (tamir) setQ((x) => (x.sana ? x : { ...x, sana: bugunToshkent() })); }, [tamir]);
  const maydonBoshqaruvi = (m: (typeof MAYDONLAR)[ShablonTuri][number]) => {
    const qiymat = q[m.k] ?? '';
    if (m.tanlov) return <select className={`${inp} mt-1 block w-full`} value={qiymat} onChange={(e) => ol(m.k, e.target.value)}>{m.tanlov.map(([v, nom]) => <option key={v} value={v}>{t(nom)}</option>)}</select>;
    if (m.katta) return <textarea className={`${inp} mt-1 block h-16 w-full`} value={qiymat} onChange={(e) => ol(m.k, e.target.value)} />;
    return <input className={`${inp} mt-1 block w-full`} value={qiymat} onChange={(e) => ol(m.k, e.target.value)} />;
  };
  const qatorlar = (s: string) => (q[s] ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  const yukla = async () => {
    const { shablonYoz } = await import('../../lib/hujjat-aylanish/shablon');
    const { downloadBlob } = await import('../../lib/construction-document-control/export/download-helper');
    const qaror = q.qabulQarori;
    const qabulQarori: 'qabul' | 'qabul_emas' | undefined = tur === 'yakuniy_qabul' && (qaror === 'qabul' || qaror === 'qabul_emas') ? qaror : undefined;
    const { namunaQatori, nuqsonQatori, taklifQatori } = await import('../../lib/hujjat-aylanish/kiritma');
    const meniki = tamir ? 'pudratchi' : TAYYORLOVCHI[tur] ?? 'pudratchi';
    const kirish = {
      ...q, obyekt: q.obyekt, raqam: q.raqam, sana: q.sana, yuboruvchi: joriy?.nom ?? q.yuboruvchi,
      // Ta'mirlash aktida qo'lda yozilgan yoki reestrdan to'lgan qiymat kompaniya nomidan ustun (bir marta kiritish).
      // Ustunlik: shu hujjatda yozilgan/tizimdan to'lgan qiymat > hujjatni tayyorlovchi kompaniya nomi.
      pudratchi: q.pudratchi?.trim() || (meniki === 'pudratchi' ? joriy?.nom : undefined),
      texnadzor: q.texnadzor?.trim() || (meniki === 'texnadzor' ? joriy?.nom : undefined),
      zakazchik: q.zakazchik?.trim() || (meniki === 'zakazchik' ? joriy?.nom : undefined),
      nuqsonlar: tamir ? undefined : tur === 'predpisaniya' || tur === 'yakuniy_qabul' ? qatorlar('nuqsonlar').map((matn) => ({ matn }))
        : tur === 'nuqson_dalolatnoma' ? qatorlar('nuqsonlar').map(nuqsonQatori) : undefined,
      defektQatorlar: tamir ? defektQatorlari(defekt.qatorlar) : undefined,
      muddat: tamir ? undefined : q.muddat, normativ: tamir ? undefined : q.normativ,
      namunalar: tur === 'namuna_akti' ? qatorlar('namunalar').map(namunaQatori) : undefined,
      takliflar: tur === 'taklif_solishtirma' ? qatorlar('takliflar').map(taklifQatori) : undefined,
      ilovalar: tur === 'soprovod_xat' ? qatorlar('ilovalar').map((nom) => ({ nom })) : undefined,
      korsatkichlar: undefined,
      komissiya: tamir ? defekt.komissiya.map((a) => ({ nom: a.nom.trim(), lavozim: a.lavozim.trim() || null, tashkilot: a.tashkilot.trim() || null })).filter((a) => a.nom) : tur === 'yakuniy_qabul' ? qatorlar('komissiya').map((x) => { const [nom, lavozim, tashkilot] = x.split(',').map((y) => y.trim()); return { nom, lavozim: lavozim || null, tashkilot: tashkilot || null }; }) : undefined,
      qabulQarori,
    };
    const r = shablonYoz(tur, kirish);
    if (!joriy) return;
    if (tamir && defekt.obyektId != null) xotiraYoz(globalThis.localStorage, joriy.id, defekt.obyektId, defekt.qatorlar);
    const tk = await hujjatTokenBilan({ kompaniyaId: joriy.id, bytes: r.bytes, hujjat: SHABLON_TOKEN_KODI[tur], disk: diskJoy({ tur: 'hujjat_aylanish', kompaniyaId: joriy.id, qism: `-`, qismNom: ` `.trim(), faylNomi: r.faylNomi }), sabab: `${tur} · ${q.obyekt ?? ''} · ${q.raqam ?? ''}` }, () => downloadBlob(r.bytes, r.faylNomi));
    if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
    if (tk.xabar) toast(tk.xabar, 'ok');
    pf.saqla();
    setYetishmaydi((await import('../../lib/hujjat-aylanish/toliqlik')).shablonToliqligi(tur, kirish));
  };
  const shablonTanlov = (
    <label className="text-xs text-text-dim">{t('Shablon')}
      <select className={`${inp} mt-1 block w-full`} value={texnika ?? (dav ? `dav:${dav}` : tur)} onChange={(e) => {
        const v = e.target.value; setYetishmaydi([]);
        if (texnikaTurimi(v)) { setTexnika(v); return; }
        setTexnika(null);
        if (v.startsWith('dav:')) { setDav(v.slice(4) as DavTur); if (!q.sana) ol('sana', bugunToshkent()); } else { setDav(null); setTur(v as ShablonTuri); }
      }}>
        {SHABLON_TURLARI.map((x) => <option key={x} value={x}>{t(SHABLON_NOMI[x])}</option>)}
        {DAV_TURLARI.map((x) => <option key={x} value={`dav:${x}`}>{t(DAV_NOMI[x])}</option>)}
        {TEXNIKA_TURLARI.map((x) => <option key={x} value={x}>{t(TEXNIKA_NOMI[x])}</option>)}</select></label>);
  if (texnika && joriy) return <TexnikaHujjat kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} tur={texnika} tanlov={shablonTanlov} />;
  return (
    <Bolim sarlavha={t('Hujjat shablonlari')}>
      <p className="mb-2 text-xs text-text-dim">{t('Yetishmagan maydonlar hujjat ichida «e’tibor talab qiladigan o‘rinlar» bo‘lib chiqadi; hech narsa o‘ylab topilmaydi.')}</p>
      <BirMartaYuqori pf={pf} />
      <div className="grid gap-2 md:grid-cols-4">
        {shablonTanlov}
        <label className="text-xs text-text-dim">{t('Raqam')}<input className={`${inp} mt-1 block w-full`} value={q.raqam ?? ''} onChange={(e) => ol('raqam', e.target.value)} /></label>
        <BirMartaMaydon pf={pf} k="sana"><input type="date" className={`${inp} mt-1 block w-full`} value={q.sana ?? ''} onChange={(e) => ol('sana', e.target.value)} /></BirMartaMaydon>
        {dav && joriy && <div className="md:col-span-4"><DavalcheskiyAkt kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} tur={dav} q={q} ol={ol} /></div>}
        {!dav && !tamir &&<BirMartaMaydon pf={pf} k="obyekt"><input className={`${inp} mt-1 block w-full`} value={q.obyekt ?? ''} onChange={(e) => ol('obyekt', e.target.value)} /></BirMartaMaydon>}
        {!dav && tur === 'nuqson_dalolatnoma' && <label className="flex items-center gap-2 text-xs md:col-span-4"><input type="checkbox" checked={defektRejim} onChange={(e) => setDefektRejim(e.target.checked)} />
          {t('Ta’mirlash defekt akti (smeta ishlaridan)')}</label>}
        {tamir && joriy && <div className="md:col-span-4"><DefektAkt kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} holat={defekt} ozgar={setDefekt} q={q} ol={ol} /></div>}
        {!dav && (tamir ? MAYDONLAR[tur].filter((m) => m.k === 'xulosa') : MAYDONLAR[tur]).map((m) => (
          <BirMartaMaydon key={m.k} pf={pf} k={m.k} nom={m.nom} katta={m.katta}>{maydonBoshqaruvi(m)}</BirMartaMaydon>))}
        {!dav && !tamir && <BirMartaQoshimcha pf={pf} forma={['obyekt', 'sana', 'raqam', ...MAYDONLAR[tur].map((m) => m.k)]} />}
      </div>
      {!dav && <div className="mt-3"><button type="button" className={tugmaAsosiy} onClick={() => void yukla()}>{t('Hujjatni yuklab olish (.xlsx)')}</button></div>}
      {!dav && yetishmaydi.length > 0 &&<ul className="mt-2 list-disc pl-5 text-xs text-danger">{yetishmaydi.map((y) => <li key={y.nom}>{y.nom}: {y.sabab}</li>)}</ul>}
    </Bolim>
  );
}

/** Pretenziyalar shartnoma kartasida yuritiladi. Yurist menyusida shartnomalar sahifasi yo'q (ochish huquqi bor) — shu yerdan kiradi. O'qiy olmaydigan odamga bo'lim yo'q. */
export function Pretenziyalar({ kompaniyaId }: { kompaniyaId: number }) {
  const yur = useNavigate();
  if (!usePretenziyaOqiy()) return null;
  return (
    <Bolim sarlavha={t('Pretenziyalar (da‘volar)')} amal={<Link to="/admin/shartnoma-liniya" className="inline-flex min-h-[44px] items-center text-xs text-accent underline">{t('Shartnomalarni ochish')}</Link>}>
      <p className="mb-2 mt-0 text-xs text-text-dim">{t('Pretenziya shartnoma kartasidagi «Pretenziyalar (da‘volar)» bo‘limida yoziladi.')}</p>
      <PretenziyaMuddat kompaniyaId={kompaniyaId} hammasi onOch={(p) => yur(`/admin/shartnoma-liniya?shartnoma=${p.shartnomaId}&pretenziya=${p.id}`)} />
    </Bolim>
  );
}

/* ───────────── Sahifa ───────────── */
export default function HujjatAylanish() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const [tab, setTab] = useState<Tab>('kiruvchi');
  const [zanjirId, setZanjirId] = useState<number | null>(null);
  const [xatId, setXatId] = useState<number | null>(null);
  const [aloqalar, setAloqalar] = useState<Aloqa[]>([]);
  useEffect(() => { if (kompaniyaId) void aloqalarOl(kompaniyaId).then((r) => { if (r.ok) setAloqalar(r.natija); }); }, [kompaniyaId]);
  const ochish = (yangi: Tab, id: number) => { setTab(yangi); if (yangi === 'zanjir') setZanjirId(id); else setXatId(id); };
  // Qo'ng'iroqcha/Telegram havolasi: ?xat=ID yoki ?zanjir=ID — kerakli bo'lim va hujjat darhol ochiladi.
  const [sp] = useSearchParams();
  useEffect(() => {
    const id = (k: string) => { const v = sp.get(k); return v && /^\d{1,15}$/.test(v) && Number(v) > 0 ? Number(v) : null; };
    const x = id('xat'); const z = id('zanjir');
    if (x) { setTab('xat'); setXatId(x); } else if (z) { setTab('zanjir'); setZanjirId(z); }
  }, [sp]);
  const tablar = useMemo((): [Tab, string][] => [['kiruvchi', 'Kiruvchi hujjatlar'], ['zanjir', 'Tasdiq zanjirlari'], ['xat', 'Xatlar reestri'], ['shablon', 'Shablonlar'], ['jurnal', 'Ish jurnali'], ['ssr', 'Svodniy hisob (ССР)']], []);
  if (!kompaniyaId) return <KompaniyaKerak nima={t('Hujjat aylanishi')} />;
  return (
    <Sahifa sarlavha={t('Hujjat aylanishi')} tavsif={t('Tomonlar orasida hujjat, xat va tasdiq — raqamli, muddatli, izohli.')}>
      <div className="mb-3 flex flex-wrap gap-2" role="tablist">
        {tablar.map(([k, nom]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? tugmaAsosiy : tugma} onClick={() => setTab(k)}>{t(nom)}</button>)}
      </div>
      {tab === 'kiruvchi' && <KiruvchiQuti kompaniyaId={kompaniyaId} ochish={ochish} />}
      {tab === 'zanjir' && <Zanjirlar kompaniyaId={kompaniyaId} aloqalar={aloqalar} tanlangan={zanjirId} tanlash={setZanjirId} />}
      {tab === 'xat' && <div className="space-y-4"><Xatlar kompaniyaId={kompaniyaId} aloqalar={aloqalar} tanlangan={xatId} tanlash={setXatId} /><Pretenziyalar kompaniyaId={kompaniyaId} /></div>}
      {tab === 'shablon' && <Shablonlar />}
      {tab === 'jurnal' && <IshJurnali kompaniyaId={kompaniyaId} kompaniyaNom={joriy?.nom ?? null} />}
      {tab === 'ssr' && <SvodniyRaschet kompaniyaId={kompaniyaId} />}
    </Sahifa>
  );
}
