/**
 * QabulQilish — bir ekranli qabul: zayavkadan (yoki qo'lda) → nakladnoy № va kelgan miqdor → farq darhol ko'rinadi → obyekt skladiga kirim,
 * zayavka holati (faqat buyurtma berilgan bo'lsa), kirish nazorati yozuvi (farq izohi, yaroqsiz miqdor, nakladnoy fotosi), M-4 va M-7 ko'rinishi.
 * OCR yo'q: raqam qo'lda (brauzerda shtrix-kod o'qigich bo'lsa — o'shandan).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { sbSkladgaYozish, yangiOperationId } from '../../api/supabase';
import { sbZayavkaHolatYoz, sbZayavkalarOl, type ProcurementRequest } from '../../api/t2-zayavka';
import { obyektKirimlariOl } from '../../api/t2-obyekt-kirim';
import { kirishNazoratYoz } from '../../api/t2-sifat';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { bugunToshkent } from '../../lib/aosr-sana';
import { matKalit } from '../../lib/m29';
import { qabulFarqi, songa } from '../../lib/maydon-bugun/model';
import { m4Varagi, m7Varagi, type QabulKirish } from '../../lib/maydon-bugun/hujjatlar';
import { ObyektTanlov, useObyektTanlov } from './ObyektTanlov';

const inp = 'mt-1 block h-12 w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[16px] text-text';
const katta = 'fz-btn min-h-[48px] justify-center';
const n = (x: number) => raqamFormatla(x, { maximumFractionDigits: 3 });
const KUTILAYOTGAN: ReadonlySet<ProcurementRequest['status']> = new Set(['submitted', 'approved', 'procurement', 'ordered', 'partially_delivered']);

export function QabulQilish({ kompaniyaId, onYozildi }: { kompaniyaId: number; onYozildi: () => void }) {
  const [obyektId, setObyektId] = useState<number | null>(null);
  const tanla = useCallback((id: number) => setObyektId(id), []);
  const ob = useObyektTanlov(kompaniyaId, obyektId, tanla);
  const [zayavkalar, setZayavkalar] = useState<ProcurementRequest[]>([]);
  const [z, setZ] = useState<ProcurementRequest | null>(null);
  const [nom, setNom] = useState(''); const [birlik, setBirlik] = useState(''); const [kutilgan, setKutilgan] = useState('');
  const [keldi, setKeldi] = useState(''); const [yaroqsiz, setYaroqsiz] = useState(''); const [nakladnoy, setNakladnoy] = useState('');
  const [yetkazuvchi, setYetkazuvchi] = useState(''); const [izoh, setIzoh] = useState(''); const [foto, setFoto] = useState<File | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const [natija, setNatija] = useState<{ q: QabulKirish; farq: number | null; bandlar: string[] } | null>(null);
  const [korish, setKorish] = useState<{ bytes: Uint8Array; nom: string } | null>(null);
  const op = useRef(yangiOperationId());

  useEffect(() => {
    let faol = true; setZayavkalar([]); setZ(null);
    if (obyektId != null) void sbZayavkalarOl(kompaniyaId, obyektId).then((r) => { if (faol && r.ok && Array.isArray(r.qatorlar)) setZayavkalar(r.qatorlar.filter((x) => KUTILAYOTGAN.has(x.status))); }, () => undefined);
    return () => { faol = false; };
  }, [kompaniyaId, obyektId]);

  const zayavkaTanla = (x: ProcurementRequest) => {
    setZ(x); setNom(x.itemText); setBirlik(x.unit ?? '');
    const q = x.remainingQty ?? x.requestedQty;
    setKutilgan(q != null ? String(q) : ''); setKeldi(q != null ? String(q) : '');
  };
  const kel = songa(keldi);
  const kut = songa(kutilgan);
  const farq = kel == null ? null : qabulFarqi(kut, kel);
  const brak = songa(yaroqsiz);

  const skaner = async (f: File) => {
    setFoto(f);
    const D = (window as unknown as { BarcodeDetector?: new () => { detect(x: ImageBitmap): Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
    if (!D || nakladnoy) return;
    try { const r = await new D().detect(await createImageBitmap(f)); if (r[0]?.rawValue) setNakladnoy(r[0].rawValue); } catch { /* qo'lda kiritiladi */ }
  };

  const qabul = async () => {
    if (obyektId == null || !ob.nom) { setXato(t('Obyektni tanlang')); return; }
    if (!nom.trim() || !birlik.trim() || kel == null || kel <= 0) { setXato(t('Material, birlik va kelgan miqdorni yozing.')); return; }
    if (brak != null && brak > kel) { setXato(t('Yaroqsiz miqdor kelgandan ko‘p bo‘lmaydi.')); return; }
    setBand(true); setXato(null);
    const sana = bugunToshkent();
    const bandlar: string[] = [];
    const belgi = [nakladnoy.trim() && `Накладная № ${nakladnoy.trim()}`, z && `заявка №${z.id}`].filter(Boolean).join('; ');
    try {
      const r = await sbSkladgaYozish(kompaniyaId, 'prixod', { operatsiya: 'prixod', obyekt_id: obyektId, turi: 'material', sana, nomi: nom.trim(), birligi: birlik.trim(), obyomi: kel, postavshik: yetkazuvchi.trim() || undefined, izoh: belgi || undefined, operation_id: op.current });
      if (!r.ok) { setXato(r.error ?? t('Kirim yozilmadi.')); return; }
      bandlar.push(t('Kirim obyekt skladiga yozildi.'));
      if (z && (z.status === 'ordered' || z.status === 'partially_delivered')) {
        const jami = (z.deliveredQty ?? 0) + kel;
        const toliq = z.requestedQty != null && jami >= z.requestedQty;
        const h = await sbZayavkaHolatYoz(kompaniyaId, z, toliq ? 'delivered' : 'partially_delivered', jami);
        bandlar.push(h.ok ? (toliq ? t('Zayavka «yetkazildi» bo‘ldi.') : t('Zayavka «qisman yetkazildi» bo‘ldi.')) : t('Zayavka holati o‘zgarmadi.'));
      } else if (z) bandlar.push(t('Zayavka hali buyurtma qilinmagan — holati o‘zgarmadi.'));
      let documentId: number | undefined;
      if (foto) {
        const h = await hujjatYukla({ file: foto, kompaniyaId, obyektId, documentType: 'nakladnoy' }).catch(() => null);
        documentId = h && h.ok ? h.data.document_id : undefined;
        bandlar.push(documentId ? t('Nakladnoy fotosi saqlandi.') : t('Nakladnoy fotosi saqlanmadi.'));
      }
      const farqMatni = farq && farq.farq ? `Расхождение с документом: ${farq.farq} ${birlik.trim()}` : '';
      const rad = brak != null && brak > 0;
      const toliqIzoh = [farqMatni, rad ? `Брак: ${brak} ${birlik.trim()}` : '', izoh.trim()].filter(Boolean).join('. ');
      const kirimlar = await obyektKirimlariOl(obyektId, sana, sana);
      const harakat = kirimlar?.filter((x) => matKalit(x.nomi, x.birligi) === matKalit(nom, birlik) && Number(x.obyomi) === kel && (x.izoh ?? '') === belgi).sort((a, b) => b.id - a.id)[0];
      if (harakat) {
        const s = await kirishNazoratYoz({ kompaniyaId, obyektId, harakatId: harakat.id, documentId, forma: { natija: rad ? 'rad' : toliqIzoh ? 'izohli' : 'qabul', izoh: toliqIzoh || undefined, rad_miqdor: rad ? String(brak) : undefined, yetkazuvchi_hujjat: nakladnoy.trim() || undefined, yetkazuvchi_hujjat_sana: nakladnoy.trim() ? sana : undefined, tekshiruv_sana: sana } });
        bandlar.push(s.ok ? t('Kirish nazorati yozuvi ulandi.') : t('Kirish nazorati yozilmadi — «Qurilish maydoni → Kirish nazorati»da yozing.'));
      } else bandlar.push(t('Kirish nazorati yozilmadi — «Qurilish maydoni → Kirish nazorati»da yozing.'));
      setNatija({ farq: farq?.farq ?? null, bandlar, q: { obyekt: ob.nom, sana, nakladnoy: nakladnoy.trim(), yetkazuvchi: yetkazuvchi.trim(), zayavka: z ? `Заявка №${z.id}` : null, nom: nom.trim(), birlik: birlik.trim(), kutilgan: kut, keldi: kel, yaroqsiz: brak, izoh: toliqIzoh } });
      onYozildi();
    } finally { setBand(false); }
  };

  const yangi = () => { op.current = yangiOperationId(); setNatija(null); setZ(null); setNom(''); setBirlik(''); setKutilgan(''); setKeldi(''); setYaroqsiz(''); setNakladnoy(''); setIzoh(''); setFoto(null); };

  if (natija) {
    const farqBor = (natija.farq != null && natija.farq !== 0) || !!natija.q.yaroqsiz;
    return (
      <section className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Qabul natijasi')} data-testid="qabul-natija">
        <ul className="flex flex-col gap-1 text-[14px]">{natija.bandlar.map((b) => <li key={b}>{b}</li>)}</ul>
        <button type="button" className={katta} onClick={() => setKorish({ bytes: m4Varagi(natija.q), nom: 'М-4' })}>{t('M-4 kirim orderini ko‘rish')}</button>
        {farqBor && <button type="button" className={`${katta} fz-btn--primary`} onClick={() => setKorish({ bytes: m7Varagi({ ...natija.q, farq: natija.farq }), nom: 'М-7' })}>{t('M-7 farq dalolatnomasini ko‘rish')}</button>}
        <button type="button" className={katta} onClick={yangi}>{t('Yana qabul qilish')}</button>
        {korish && <BepulKorish bytes={korish.bytes} sarlavha={korish.nom} onClose={() => setKorish(null)} />}
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Qabul qilish')}>
      <ObyektTanlov obyektlar={ob.obyektlar} yuklanmoqda={ob.yuklanmoqda} qiymat={obyektId} tanla={tanla} />
      {zayavkalar.length > 0 && (
        <div className="flex flex-col gap-1" role="radiogroup" aria-label={t('Kutilayotgan zayavkalar')}>
          <span className="text-[12px] text-text-dim">{t('Kutilayotgan zayavkalar — bosing, o‘zi to‘ladi')}</span>
          {zayavkalar.slice(0, 8).map((x) => <button key={x.id} type="button" role="radio" aria-checked={z?.id === x.id} className={`min-h-[48px] rounded-md border px-3 text-left text-[14px] ${z?.id === x.id ? 'border-accent bg-accent/15' : 'border-border'}`} onClick={() => zayavkaTanla(x)}>
            {x.itemText} — {n(x.remainingQty ?? x.requestedQty ?? 0)} {x.unit ?? ''}</button>)}
        </div>
      )}
      <label className="text-[12px] text-text-dim">{t('Material')}<input className={inp} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[12px] text-text-dim">{t('Birlik')}<input className={inp} value={birlik} onChange={(e) => setBirlik(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Hujjatda')}<input className={inp} inputMode="decimal" value={kutilgan} onChange={(e) => setKutilgan(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Keldi')}<input className={inp} inputMode="decimal" value={keldi} onChange={(e) => setKeldi(e.target.value)} /></label>
      </div>
      {farq && farq.holat !== 'noma_lum' && <p role="status" className={`m-0 text-[14px] ${farq.holat === 'teng' ? 'text-ok' : 'text-danger'}`}>{farq.holat === 'teng' ? t('Hujjat bilan teng.') : farq.holat === 'kam' ? t('Kam keldi: {n}', { n: n(-farq.farq!) }) : t('Ortiq keldi: {n}', { n: n(farq.farq!) })}</p>}
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] text-text-dim">{t('Nakladnoy raqami')}<input className={inp} value={nakladnoy} onChange={(e) => setNakladnoy(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Kimdan')}<input className={inp} value={yetkazuvchi} onChange={(e) => setYetkazuvchi(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Yaroqsiz miqdor')}<input className={inp} inputMode="decimal" value={yaroqsiz} onChange={(e) => setYaroqsiz(e.target.value)} /></label>
        <label className={`${katta} cursor-pointer self-end`}><Camera size={18} aria-hidden="true" />{foto ? t('Foto tayyor') : t('Nakladnoy fotosi')}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void skaner(f); }} /></label>
      </div>
      <input className={inp} value={izoh} onChange={(e) => setIzoh(e.target.value)} aria-label={t('Izoh')} placeholder={t('Izoh (ixtiyoriy)')} />
      {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
      <button type="button" className={`${katta} fz-btn--primary`} disabled={band} onClick={() => void qabul()}>{band ? t('Saqlanmoqda…') : t('Qabul qildim')}</button>
    </section>
  );
}
