/**
 * QabulQilish — bir ekranli qabul. Maydonlar o'zi to'ladi: xarid (ta'minotchi yozgani) / zayavka / darvozadan kirgan mashina / nakladnoy rasmi
 * (mavjud hujjat o'quvchi, natija — qoralama, odam tasdiqlaydi). Xarid tanlansa kirim xarid yo'li bilan (zanjir ulanadi, ikki marta kirim bo'lmaydi),
 * aks holda OMBOR KIRIMI (/api/ombor-buyruq «yoz»), zayavka holati, kirish nazorati, M-4/M-7 to'plami va sabab bilan storno.
 * Saqlashdan oldin: takror hujjat raqami, birlik farqi, narx sakrashi, ortiqcha miqdor (OmborOgohlar).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { yangiOperationId } from '../../api/supabase';
import { omborTuzat, omborYoz, omborZayavkaKeldi, omborZayavkaQaytar } from '../../api/t2-ombor';
import { sbZayavkalarOl, type ProcurementRequest, type ProcurementStatus } from '../../api/t2-zayavka';
import { xaridKeldi, type XaridQator } from '../../api/t2-xarid';
import { kirishNazoratYop, kirishNazoratYoz } from '../../api/t2-sifat';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { bugunToshkent } from '../../lib/aosr-sana';
import { qabulFarqi, songa } from '../../lib/maydon-bugun/model';
import { m4Varagi, m7Varagi, qabulToplami, type QabulKirish } from '../../lib/maydon-bugun/hujjatlar';
import type { DarvozaKirgan } from '../../lib/darvoza/tur';
import { xatoMaydoniga } from '../../lib/xato-fokus';
import { ObyektTanlov, useObyektTanlov } from './ObyektTanlov';
import { omborXatoMatni } from './ombor-xato';
import { HujjatdanToldirish, type QabulQoralama } from './HujjatdanToldirish';
import { OmborOgohlar, useOmborOgohlar } from './OmborOgohlar';
import { XaridKartalari, useKelayotganXaridlar, useOxirgiNarx } from './QabulManbalar';
import { KirganKartalari, darvozaVaqti, useDarvozaKirganlar } from './DarvozaKutmoqda';
import { XaridKirimStorno } from './XaridKirimStorno';
import { stornoTayyorGaplari } from '../../lib/xarid-storno';

const inp = 'mt-1 block h-12 w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[16px] text-text';
const katta = 'fz-btn min-h-[48px] justify-center';
const n = (x: number) => raqamFormatla(x, { maximumFractionDigits: 3 });
/* Tasdiqlanmagan (qoralama/yuborilgan) zayavka bo'yicha mol qabul qilinmaydi. */
const KUTILAYOTGAN: ReadonlySet<ProcurementStatus> = new Set(['approved', 'procurement', 'ordered', 'partially_delivered']);
type Maydon = 'obyekt' | 'nom' | 'birlik' | 'keldi' | 'yaroqsiz';
type Natija = { q: QabulKirish; farq: number | null; bandlar: string[]; harakatId: number | null; nazoratId: number | null; zayavkaId: number | null; xaridId: number | null };

export function QabulQilish({ kompaniyaId, skladId, skladNomi, boshObyektId, boshMashina, onYozildi }: { kompaniyaId: number; skladId: number; skladNomi: string; boshObyektId?: number; boshMashina?: DarvozaKirgan | null; onYozildi: () => void }) {
  const [obyektId, setObyektId] = useState<number | null>(boshMashina?.obyektId ?? boshObyektId ?? null);
  const tanla = useCallback((id: number) => setObyektId(id), []);
  const ob = useObyektTanlov(kompaniyaId, obyektId, tanla);
  const [zayavkalar, setZayavkalar] = useState<ProcurementRequest[]>([]);
  const [tasdiqsiz, setTasdiqsiz] = useState(0);
  const [z, setZ] = useState<ProcurementRequest | null>(null);
  const [xarid, setXarid] = useState<XaridQator | null>(null);
  const [mashina, setMashina] = useState<DarvozaKirgan | null>(null);
  const [nom, setNom] = useState(''); const [birlik, setBirlik] = useState(''); const [kutilgan, setKutilgan] = useState('');
  const [keldi, setKeldi] = useState(''); const [yaroqsiz, setYaroqsiz] = useState(''); const [nakladnoy, setNakladnoy] = useState('');
  const [yetkazuvchi, setYetkazuvchi] = useState(''); const [izoh, setIzoh] = useState(''); const [foto, setFoto] = useState<File | null>(null);
  const [narx, setNarx] = useState(''); const [manba, setManba] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<{ matn: string; maydon?: Maydon } | null>(null);
  const [natija, setNatija] = useState<Natija | null>(null);
  const [korish, setKorish] = useState<{ bytes: Uint8Array; nom: string } | null>(null);
  /* Xarid kirimi obyekt omborida: markaziy ombor stornosi emas, xaridning o'z qaytarishi (xarid, so'rov va nazorat bitta amalda qaytadi). */
  const [xaridStorno, setXaridStorno] = useState<{ ochiq: boolean; tamom: string[] | null }>({ ochiq: false, tamom: null });
  const [storno, setStorno] = useState<{ sabab: string; xato: string | null; tamom: string[] | null; op: string } | null>(null);
  const op = useRef(yangiOperationId());
  const shakl = useRef<HTMLElement | null>(null);
  /* Kirimning operation_id si darvoza yozuvidan (keyingiOp): ikki odam yoki qayta bosish ikkinchi kirim yozmaydi. Ishlatilgani boshqa kirimga berilmaydi. */
  const darvozadan = useDarvozaKirganlar(kompaniyaId, boshObyektId ?? null, obyektId);
  const ishlatilgan = useRef(new Set<string>());
  const keyin = useRef<DarvozaKirgan | null>(boshMashina ?? null);
  const { xaridlar, yangila: xaridYangila } = useKelayotganXaridlar(kompaniyaId, obyektId);

  const oqishRaqam = useRef(0);
  const zayavkaOqi = useCallback((id: number) => {
    const raqam = ++oqishRaqam.current;
    return sbZayavkalarOl(kompaniyaId, id).then((r) => {
      if (raqam !== oqishRaqam.current || !r.ok || !Array.isArray(r.qatorlar)) return;
      setZayavkalar(r.qatorlar.filter((x) => KUTILAYOTGAN.has(x.status)));
      setTasdiqsiz(r.qatorlar.filter((x) => x.status === 'submitted').length);
    }, () => undefined);
  }, [kompaniyaId]);
  useEffect(() => {
    oqishRaqam.current++; setZayavkalar([]); setZ(null); setXarid(null); setMashina(null); setTasdiqsiz(0);
    if (obyektId != null) void zayavkaOqi(obyektId);
  }, [obyektId, zayavkaOqi]);

  const xaridTanla = (x: XaridQator) => {
    setXarid(x); setZ(zayavkalar.find((y) => y.id === x.zayavka_id) ?? null);
    setNom(x.nomi); setBirlik(x.birligi); setKutilgan(String(x.miqdor)); setKeldi(String(x.miqdor));
    setYetkazuvchi(x.yetkazuvchi); setNarx(x.narx != null ? String(x.narx) : ''); setManba(t('Ta’minotchi yozgan xariddan'));
  };
  const zayavkaTanla = (x: ProcurementRequest) => {
    const bor = xaridlar.find((y) => y.zayavka_id === x.id);
    if (bor) { xaridTanla(bor); setZ(x); return; }
    if (xarid) { setXarid(null); setYetkazuvchi(''); setNarx(''); }
    setZ(x); setNom(x.itemText); setBirlik(x.unit ?? '');
    const q = x.remainingQty ?? x.requestedQty;
    setKutilgan(q != null ? String(q) : ''); setKeldi(q != null ? String(q) : ''); setManba(t('Zayavkadan'));
  };
  const mashinaTanla = (y: DarvozaKirgan, royxatsiz = false) => {
    const boshqasi = mashina != null && mashina.operationId !== y.operationId;
    if (boshqasi) { setXarid(null); setZ(null); setNom(''); setBirlik(''); setKutilgan(''); setKeldi(''); setYetkazuvchi(''); setNarx(''); setManba(null); }
    setMashina(y);
    if (y.xarid) return xaridTanla({ id: y.xarid.id, zayavka_id: y.xarid.zayavkaId, obyekt_id: y.obyektId, obyekt: y.obyekt, nomi: y.xarid.nomi, birligi: y.xarid.birligi, miqdor: y.xarid.miqdor, yetkazuvchi: y.xarid.yetkazuvchi,
      narx: null, qqs_foiz: null, holat: 'olindi', keldi_miqdor: null, olindi: '', keldi_vaqt: null, summa: null });
    const q = y.qatorlar[0];
    if (q) {
      setXarid(null); setNom(q.nom); setBirlik(q.birlik ?? ''); setManba(t('Darvoza yozuvidan')); if (y.yetkazuvchi) setYetkazuvchi(y.yetkazuvchi);
      setKutilgan(q.miqdor != null ? String(q.miqdor) : ''); setKeldi(q.miqdor != null ? String(q.miqdor) : ''); return;
    }
    if (!y.matn || (nom.trim() && !boshqasi)) return;
    if (royxatsiz) { setNom(y.matn); setManba(t('Darvoza yozuvidan')); return; }
    const s = y.matn.toLowerCase();
    const x = xaridlar.find((q) => s.includes(q.nomi.toLowerCase()));
    if (x) return xaridTanla(x);
    const k = zayavkalar.find((q) => s.includes(q.itemText.toLowerCase()));
    if (k) return zayavkaTanla(k);
    setNom(y.matn); setManba(t('Darvoza yozuvidan'));
  };
  /* Boshqa obyektdagi mashina: avval obyekt almashadi (maydonlar tozalanadi), keyin shu mashina to'ldiriladi. */
  const kirganTanla = (y: DarvozaKirgan) => { if (y.obyektId === obyektId) return mashinaTanla(y); keyin.current = y; setObyektId(y.obyektId); };
  const toldir = useRef(mashinaTanla);
  useEffect(() => { toldir.current = mashinaTanla; });
  useEffect(() => { const y = keyin.current; if (y && y.obyektId === obyektId) { keyin.current = null; toldir.current(y, true); } }, [obyektId]);
  const qoralama = (q: QabulQoralama) => {
    if (xarid) setXarid(null);
    setNom(q.nomi); setBirlik(q.birligi ?? '');
    if (q.miqdor != null) { setKeldi(String(q.miqdor)); setKutilgan(String(q.miqdor)); }
    setNarx(q.narxSiz != null ? String(q.narxSiz) : '');
    if (q.raqam) setNakladnoy(q.raqam);
    if (q.yetkazuvchi) setYetkazuvchi(q.yetkazuvchi);
    setManba(q.qatorSoni > 1 ? t('Hujjatdan (qoralama). Hujjatda {n} qator: qolganlarini ham shu yerdan bittalab yoki «Kirim»da birdan yozing.', { n: q.qatorSoni }) : t('Hujjatdan (qoralama) — tekshirib tasdiqlang.'));
  };
  const kel = songa(keldi);
  const kut = songa(kutilgan);
  const farq = kel == null ? null : qabulFarqi(kut, kel);
  const brak = songa(yaroqsiz);
  const nx = songa(narx);
  const narxSon = nx != null && nx > 0 ? nx : null;
  const oxirgiNarx = useOxirgiNarx(kompaniyaId, skladId, nom, birlik, narxSon != null);
  const ogoh = useOmborOgohlar(natija ? null : { kompaniyaId, skladId, tur: 'prixod', nomi: nom, birligi: birlik, miqdor: kel, sana: bugunToshkent(),
    narx: narxSon, oxirgiNarx, hujjat: nakladnoy, yetkazuvchi, kutilgan: kut });

  const skaner = async (f: File) => {
    setFoto(f);
    const D = (window as unknown as { BarcodeDetector?: new () => { detect(x: ImageBitmap): Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
    if (!D || nakladnoy) return;
    try { const r = await new D().detect(await createImageBitmap(f)); if (r[0]?.rawValue) setNakladnoy(r[0].rawValue); } catch { /* qo'lda kiritiladi */ }
  };

  const rad = (matn: string, maydon?: Maydon) => {
    setXato({ matn, maydon });
    if (maydon) xatoMaydoniga(() => shakl.current, `[data-maydon="${maydon}"] input, [data-maydon="${maydon}"] select`);
  };

  const qabul = async () => {
    if (obyektId == null || !ob.nom) return rad(t('Obyektni tanlang'), 'obyekt');
    if (!nom.trim()) return rad(t('Material, birlik va kelgan miqdorni yozing.'), 'nom');
    if (!birlik.trim()) return rad(t('Material, birlik va kelgan miqdorni yozing.'), 'birlik');
    if (kel == null || kel <= 0) return rad(t('Material, birlik va kelgan miqdorni yozing.'), 'keldi');
    if (brak != null && brak > kel) return rad(t('Yaroqsiz miqdor kelgandan ko‘p bo‘lmaydi.'), 'yaroqsiz');
    setBand(true); setXato(null);
    const sana = bugunToshkent();
    const bandlar: string[] = [];
    const darvoza = mashina ? `Машина ${mashina.raqam ?? 'без номера'}, въезд ${darvozaVaqti(mashina.vaqt)}` : '';
    const belgi = [nakladnoy.trim() && `Накладная № ${nakladnoy.trim()}`, z && `заявка №${z.id}`, darvoza].filter(Boolean).join('; ');
    const amalId = mashina?.keyingiOp && !ishlatilgan.current.has(mashina.keyingiOp) ? mashina.keyingiOp : op.current;
    const qabulQilingan = () => { setMashina(null); void darvozadan.yangila(); rad(t('Bu mashina yuki allaqachon qabul qilingan. Yana material bo‘lsa — mashinani ro‘yxatdan qaytadan tanlang.')); };
    try {
      if (mashina && amalId === mashina.keyingiOp) {
        /* Boshqa odam qabul qilgan yoki qorovul tuzatgan bo'lishi mumkin. O'qib bo'lmasa — buyruqning o'zi takrorni to'xtatadi. */
        const hozirgi = await darvozadan.yangila(); const e = hozirgi?.find((x) => x.operationId === mashina.operationId);
        if (e && e.keyingiOp !== mashina.keyingiOp) return qabulQilingan();
        if (hozirgi && !e) { setMashina(null); return rad(t('Qorovul bu yozuvni tuzatgan. Mashinani ro‘yxatdan qaytadan tanlang yoki mashinasiz qabul qiling.')); }
      }
      let harakatId: number | null = null;
      let zayavkaId: number | null = null;
      if (xarid) {
        const r = await xaridKeldi({ kompaniyaId, xaridId: xarid.id, miqdor: kel, izoh: belgi || null, operationId: amalId });
        if (amalId === mashina?.keyingiOp && (r.ok ? r.takror && r.javob.xarid_id != null && Number(r.javob.xarid_id) !== xarid.id : r.code === 'OPERATION_ID_CONFLICT')) return qabulQilingan();
        if (!r.ok) return rad(t(r.xato));
        harakatId = Number(r.javob.harakat_id) > 0 ? Number(r.javob.harakat_id) : null;
        bandlar.push(t('Kirim «{obyekt}» obyekt omboriga yozildi va xarid bilan bog‘landi.', { obyekt: ob.nom }));
        xaridYangila();
      } else {
        const r = await omborYoz(kompaniyaId, skladId, { operatsiya: 'prixod', nomi: nom.trim(), birligi: birlik.trim(), miqdor: String(kel), sana,
          ...(narxSon != null ? { narx: String(narxSon), nds_holati: 'nds_siz' as const } : {}),
          kontragent: yetkazuvchi.trim() || undefined, sf: nakladnoy.trim() || undefined, izoh: belgi || undefined, operation_id: amalId });
        if (!r.ok && r.code === 'OPERATION_ID_CONFLICT' && amalId === mashina?.keyingiOp) return qabulQilingan();
        if (!r.ok) return rad(omborXatoMatni(r.code, r.xabar));
        harakatId = Number(r.harakat_id) > 0 ? Number(r.harakat_id) : null;
        bandlar.push(t('Kirim «{ombor}» omboriga yozildi: qoldiq, harakatlar tarixi va sanoqda ko‘rinadi.', { ombor: skladNomi }));
        if (z) {
          // Zayavkani server kirim yozuvining o'zidan suradi (omborchi ruxsati bilan): miqdor bu yerdan yuborilmaydi.
          const h = harakatId != null ? await omborZayavkaKeldi(kompaniyaId, skladId, harakatId, z.id).catch(() => null) : null;
          if (h?.ok) zayavkaId = z.id;
          bandlar.push(h?.ok ? (h.status === 'delivered' ? t('Zayavka «yetkazildi» bo‘ldi.') : t('Zayavka «qisman yetkazildi» bo‘ldi.'))
            : h?.code === 'BIRLIK_FARQ' ? t('Zayavka holati o‘zgarmadi: zayavka «{a}» da, kirim «{b}» da yozilgan.', { a: z.unit ?? '—', b: birlik.trim() })
            : h?.code === 'MIGRATSIYA_YOQ' ? t('Zayavka holati o‘zgarmadi: bu amal serverda hali yoqilmagan.') : t('Zayavka holati o‘zgarmadi.'));
        }
      }
      ishlatilgan.current.add(amalId); void darvozadan.yangila();
      let documentId: number | undefined;
      if (foto) {
        const h = await hujjatYukla({ file: foto, kompaniyaId, obyektId, documentType: 'nakladnoy' }).catch(() => null);
        documentId = h && h.ok ? h.data.document_id : undefined;
        bandlar.push(documentId ? t('Nakladnoy fotosi saqlandi.') : t('Nakladnoy fotosi saqlanmadi.'));
      }
      const farqMatni = farq && farq.farq ? `Расхождение с документом: ${farq.farq} ${birlik.trim()}` : '';
      const yomon = brak != null && brak > 0;
      const toliqIzoh = [farqMatni, yomon ? `Брак: ${brak} ${birlik.trim()}` : '', darvoza, izoh.trim()].filter(Boolean).join('. ');
      let nazoratId: number | null = null;
      const nazoratYoq = t('Kirish nazorati yozilmadi — «Qurilish maydoni → Kirish nazorati»da yozing.');
      if (harakatId != null) {
        const s = await kirishNazoratYoz({ kompaniyaId, obyektId, harakatId, documentId, forma: { natija: yomon ? 'rad' : toliqIzoh ? 'izohli' : 'qabul', izoh: toliqIzoh || undefined, rad_miqdor: yomon ? String(brak) : undefined, yetkazuvchi_hujjat: nakladnoy.trim() || undefined, yetkazuvchi_hujjat_sana: nakladnoy.trim() ? sana : undefined, tekshiruv_sana: sana } });
        if (s.ok) { nazoratId = s.id; bandlar.push(t('Kirish nazorati yozuvi ulandi.')); } else bandlar.push(s.xato ? `${nazoratYoq} (${s.xato})` : nazoratYoq);
      } else bandlar.push(nazoratYoq);
      setNatija({ farq: farq?.farq ?? null, bandlar, harakatId, nazoratId, zayavkaId, xaridId: xarid?.id ?? null,
        q: { obyekt: ob.nom, sana, nakladnoy: nakladnoy.trim(), yetkazuvchi: yetkazuvchi.trim(), zayavka: z ? `Заявка №${z.id}` : xarid ? `Заявка №${xarid.zayavka_id}` : null, nom: nom.trim(), birlik: birlik.trim(), kutilgan: kut, keldi: kel, yaroqsiz: brak, izoh: toliqIzoh } });
      onYozildi();
    } finally { setBand(false); }
  };

  const stornoQil = async () => {
    if (!storno || !natija?.harakatId) return;
    const sabab = storno.sabab.trim();
    if (!sabab) { setStorno({ ...storno, xato: t('Bekor qilish sababini yozing.') }); xatoMaydoniga(() => shakl.current, '[data-maydon="sabab"] input'); return; }
    setBand(true);
    try {
      const r = await omborTuzat(kompaniyaId, skladId, { harakat_id: natija.harakatId, yangi: null, sabab, operation_id: storno.op });
      if (!r.ok) { setStorno({ ...storno, xato: omborXatoMatni(r.code, r.xabar) }); return; }
      const tamom = [t('Kirim bekor qilindi (storno): qoldiq qaytdi. Ikkala yozuv «Qoldiq» → material tarixida ko‘rinadi.')];
      if (natija.nazoratId != null) {
        const y = await kirishNazoratYop({ kompaniyaId, nazoratId: natija.nazoratId, amal: 'bekor', sabab });
        tamom.push(y.ok ? t('Kirish nazorati yozuvi ham bekor qilindi.') : t('Kirish nazorati yozuvi bekor bo‘lmadi — uni «Kirish nazorati»da bekor qiling.'));
      }
      if (natija.zayavkaId != null) {
        const q = await omborZayavkaQaytar(kompaniyaId, skladId, natija.harakatId, natija.zayavkaId).catch(() => null);
        tamom.push(q?.ok ? t('Zayavka holati qaytdi — u yana kutilayotganlar ro‘yxatida.') : t('Zayavka holati qaytmadi (server hali yangilanmagan yoki holat o‘zgargan) — Ta’minotda tekshiring.'));
        if (q?.ok && obyektId != null) void zayavkaOqi(obyektId);
      }
      setStorno({ ...storno, xato: null, tamom });
      onYozildi();
    } finally { setBand(false); }
  };

  const yangi = () => { op.current = yangiOperationId(); setNatija(null); setStorno(null); setXaridStorno({ ochiq: false, tamom: null }); setZ(null); setXarid(null); setMashina(null); setNom(''); setBirlik(''); setKutilgan(''); setKeldi(''); setYaroqsiz(''); setNakladnoy(''); setIzoh(''); setFoto(null); setNarx(''); setManba(null); };

  if (natija) {
    const yanaShu = mashina && darvozadan.kirganlar.find((x) => x.operationId === mashina.operationId && x.keyingiOp != null && !ishlatilgan.current.has(x.keyingiOp));
    const farqBor = (natija.farq != null && natija.farq !== 0) || !!natija.q.yaroqsiz;
    return (
      <section ref={shakl} className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Qabul natijasi')} data-testid="qabul-natija">
        <ul className="flex flex-col gap-1 text-[14px]">{natija.bandlar.map((b) => <li key={b}>{b}</li>)}</ul>
        {storno?.tamom ?? xaridStorno.tamom ? <ul role="status" className="flex flex-col gap-1 text-[14px] text-warn">{(storno?.tamom ?? xaridStorno.tamom)!.map((b) => <li key={b}>{b}</li>)}</ul> : <>
          {farqBor && <button type="button" className={`${katta} fz-btn--primary`} onClick={() => setKorish({ bytes: qabulToplami({ ...natija.q, farq: natija.farq }), nom: 'М-4 + М-7' })}>{t('Hujjatlar to‘plami (M-4 va M-7)')}</button>}
          <button type="button" className={katta} onClick={() => setKorish({ bytes: m4Varagi(natija.q), nom: 'М-4' })}>{t('M-4 kirim orderini ko‘rish')}</button>
          {farqBor && <button type="button" className={katta} onClick={() => setKorish({ bytes: m7Varagi({ ...natija.q, farq: natija.farq }), nom: 'М-7' })}>{t('M-7 farq dalolatnomasini ko‘rish')}</button>}
          {natija.xaridId != null && <button type="button" className={`${katta} text-danger`} onClick={() => setXaridStorno({ ochiq: true, tamom: null })}>{t('Kirimni bekor qilish')}</button>}
          {natija.xaridId == null && natija.harakatId != null && !storno && <button type="button" className={`${katta} text-danger`} onClick={() => setStorno({ sabab: '', xato: null, tamom: null, op: yangiOperationId() })}>{t('Kirimni bekor qilish (storno)')}</button>}
          {storno && <div className="flex flex-col gap-2 rounded-md border border-danger p-2">
            <label className="text-[12px] text-text-dim" data-maydon="sabab">{t('Sabab (majburiy)')}<input className={inp} value={storno.sabab} onChange={(e) => setStorno({ ...storno, sabab: e.target.value, xato: null })} /></label>
            {storno.xato && <p role="alert" className="m-0 text-[13px] text-danger">{storno.xato}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={`${katta} fz-btn--primary`} disabled={band} onClick={() => void stornoQil()}>{t('Storno qilish')}</button>
              <button type="button" className={katta} disabled={band} onClick={() => setStorno(null)}>{t('Yopish')}</button>
            </div>
          </div>}
        </>}
        {yanaShu && <button type="button" className={katta} onClick={() => { yangi(); setMashina(yanaShu); }}>{t('Shu mashinadan yana material')}</button>}
        <button type="button" className={katta} onClick={yangi}>{t('Yana qabul qilish')}</button>
        {korish && <BepulKorish bytes={korish.bytes} sarlavha={korish.nom} onClose={() => setKorish(null)} />}
        {xaridStorno.ochiq && natija.xaridId != null && <XaridKirimStorno kompaniyaId={kompaniyaId} xarid={{ id: natija.xaridId, nomi: natija.q.nom, birligi: natija.q.birlik, miqdor: natija.q.keldi, obyekt: natija.q.obyekt }}
          onYop={() => setXaridStorno({ ochiq: false, tamom: null })} onTayyor={(r) => { setXaridStorno({ ochiq: false, tamom: stornoTayyorGaplari(r, natija.q.nom) }); xaridYangila(); onYozildi(); }} />}
      </section>
    );
  }
  const x = (m: Maydon) => xato?.maydon === m || undefined;
  const qulf = !!xarid;
  return (
    <section ref={shakl} className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Qabul qilish')}>
      <KirganKartalari kompaniyaId={kompaniyaId} kirganlar={darvozadan.kirganlar} tanlangan={mashina?.operationId ?? null} obyektBilan={boshObyektId == null} onTanla={kirganTanla} onQabul={() => { void darvozadan.yangila(); onYozildi(); }} />
      <p className="m-0 text-[14px]">{t('Qaysi omborga')}: <b data-testid="qabul-ombor">{xarid ? ob.nom : skladNomi}</b></p>
      <div data-maydon="obyekt"><ObyektTanlov obyektlar={ob.obyektlar} yuklanmoqda={ob.yuklanmoqda} qiymat={obyektId} tanla={tanla} /></div>
      <XaridKartalari xaridlar={xaridlar} tanlangan={xarid?.id ?? null} onTanla={xaridTanla} />
      {zayavkalar.length > 0 && (
        <div className="flex flex-col gap-1" role="radiogroup" aria-label={t('Kutilayotgan zayavkalar')}>
          <span className="text-[12px] text-text-dim">{t('Kutilayotgan zayavkalar — bosing, o‘zi to‘ladi')}</span>
          {zayavkalar.slice(0, 8).map((y) => <button key={y.id} type="button" role="radio" aria-checked={z?.id === y.id} className={`min-h-[48px] rounded-md border px-3 text-left text-[14px] ${z?.id === y.id ? 'border-accent bg-accent/15' : 'border-border'}`} onClick={() => zayavkaTanla(y)}>
            {y.itemText} — {n(y.remainingQty ?? y.requestedQty ?? 0)} {y.unit ?? ''}</button>)}
        </div>
      )}
      {tasdiqsiz > 0 && <p className="m-0 text-[12px] text-text-mute">{t('{n} ta zayavka hali tasdiqlanmagan — ular bo‘yicha qabul tasdiqdan keyin.', { n: tasdiqsiz })}</p>}
      {!xarid && <HujjatdanToldirish kompaniyaId={kompaniyaId} skladId={skladId} rejim="qabul" onQoralama={qoralama} />}
      {manba && <p className="m-0 flex flex-wrap items-center gap-2 text-[12px] text-accent" data-testid="qabul-manba">{manba}
        {xarid && <button type="button" className="fz-btn min-h-[40px]" onClick={() => { setXarid(null); setZ(null); setManba(null); setYetkazuvchi(''); setNarx(''); }}>{t('O‘zgartirish')}</button>}</p>}
      <label className="text-[12px] text-text-dim" data-maydon="nom">{t('Material')}<input className={inp} aria-invalid={x('nom')} value={nom} readOnly={qulf} onChange={(e) => setNom(e.target.value)} /></label>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[12px] text-text-dim" data-maydon="birlik">{t('Birlik')}<input className={inp} aria-invalid={x('birlik')} value={birlik} readOnly={qulf} onChange={(e) => setBirlik(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Hujjatda')}<input className={inp} inputMode="decimal" value={kutilgan} onChange={(e) => setKutilgan(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim" data-maydon="keldi">{t('Keldi')}<input className={inp} aria-invalid={x('keldi')} inputMode="decimal" value={keldi} onChange={(e) => setKeldi(e.target.value)} /></label>
      </div>
      {farq && farq.holat !== 'noma_lum' && <p role="status" className={`m-0 text-[14px] ${farq.holat === 'teng' ? 'text-ok' : 'text-danger'}`}>{farq.holat === 'teng' ? t('Hujjat bilan teng.') : farq.holat === 'kam' ? t('Kam keldi: {n}', { n: n(-farq.farq!) }) : t('Ortiq keldi: {n}', { n: n(farq.farq!) })}</p>}
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] text-text-dim">{t('Nakladnoy raqami')}<input className={inp} value={nakladnoy} onChange={(e) => setNakladnoy(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Kimdan')}<input className={inp} value={yetkazuvchi} readOnly={qulf} onChange={(e) => setYetkazuvchi(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Narxi (QQS siz, 1 birlik)')}<MoneyInput className={inp} inputMode="decimal" value={narx} readOnly={qulf} onValueChange={setNarx} placeholder={t('ixtiyoriy')} /></label>
        <label className="text-[12px] text-text-dim" data-maydon="yaroqsiz">{t('Yaroqsiz miqdor')}<input className={inp} aria-invalid={x('yaroqsiz')} inputMode="decimal" value={yaroqsiz} onChange={(e) => setYaroqsiz(e.target.value)} /></label>
        <label className={`${katta} col-span-2 cursor-pointer`}><Camera size={18} aria-hidden="true" />{foto ? t('Foto tayyor') : t('Nakladnoy fotosi')}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void skaner(f); }} /></label>
      </div>
      <input className={inp} value={izoh} onChange={(e) => setIzoh(e.target.value)} aria-label={t('Izoh')} placeholder={t('Izoh (ixtiyoriy)')} />
      <OmborOgohlar kompaniyaId={kompaniyaId} ogohlar={ogoh.ogohlar} tekshirilmadi={ogoh.tekshirilmadi} />
      {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato.matn}</p>}
      <button type="button" className={`${katta} fz-btn--primary`} disabled={band || ogoh.tosildi} onClick={() => void qabul()}>{band ? t('Saqlanmoqda…') : t('Qabul qildim')}</button>
    </section>
  );
}
