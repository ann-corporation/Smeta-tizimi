import { bugunToshkent } from '../lib/aosr-sana';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { sorovHavolasi } from '../lib/bozor/havola';
import { ClipboardList, Plus, Building2, Calendar, Send, RefreshCw, AlertTriangle } from 'lucide-react';
import { useKompaniya } from './KompaniyaTanlov';
import { toast } from '../umumiy/ui/Toast';
import { nusxaBandi, useKontekstMenyu, type Band } from '../umumiy/ui/KontekstMenyu';
import { materialSora, xaridNavbatOl } from '../api/t2-xarid';
import { sbZayavkalarOl, sbZayavkaYoz, sbZayavkaHolatYoz, type T2Zayavka, type ZayavkaHolat } from '../api/t2-zayavka';
import { sbOqi, sbT2ObyektlarOlKomp, type T2Obyekt } from '../api/supabase';
import { usePTOWorkspace } from '../umumiy/kontekst/PTOWorkspaceContext';
import { materialTakliflari, materialTopish, smetaMaterialFiltri, type SmetaMaterial } from '../lib/zayavka-material';
import { Sahifa } from '../umumiy/ui/Sahifa';
import { FmtN } from '../lib/format';
import { t } from '../i18n/til';
import { kunYoshi, taqsimot, ZAYAVKA_TARTIB, zayavkaXulosa, zayavkaYetkazish } from '../lib/kompaniya-ops-korinish';
import { OpsBoshQator, OpsChiziq, OpsKpi, OpsKpiQator, OpsMaydon, OpsOyna, OpsQidiruv, OpsTaqsimot } from '../components/kompaniya-ops/OpsUi';
import { BuyurtmaBerish } from '../components/buyurtma/BuyurtmaBerish';
import { BuyurtmaRoyxati } from '../components/buyurtma/BuyurtmaRoyxati';
import { useFaolAloqalar } from '../components/buyurtma/aloqalar';
import { useSahifaKontekst } from '../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../lib/jarvis/sahifa-kontekst';
import { ObyektOptionlari } from '../umumiy/ui/ObyektOptionlari';
import { GuruhliTbody } from '../umumiy/ui/GuruhliTbody';
import { tasdiqSora } from '../umumiy/ui/Tasdiq';
import { SubZayavkaIzohi } from '../qobiq/subpudratchi/SubEslatma';

/**
 * Zayavkalar — obyektdan ta'minotga talabnoma (egasi 2026-10-25: Firuza ko'rinishi).
 * Yo'l: qoralama → yuborildi → tasdiqlandi → ta'minotda → buyurtma → (qisman) yetkazildi → yopildi; bekor — alohida.
 * Tepada: ochiq / muddati o'tgan / yetkazilgan soni va holatlar bo'yicha segmentli chiziq (bosilsa — filtr).
 */
const HOLAT: Record<ZayavkaHolat, { nom: string; stamp: string; rang: string }> = {
  draft: { nom: 'Qoralama', stamp: 'fz-stamp--draft', rang: 'var(--border-strong)' },
  submitted: { nom: 'Yuborildi', stamp: 'fz-stamp--warn', rang: 'var(--warn)' },
  approved: { nom: 'Tasdiqlandi', stamp: 'fz-stamp--info', rang: 'var(--info)' },
  procurement: { nom: 'Ta’minotda', stamp: 'fz-stamp--info', rang: 'var(--kat-ob)' },
  ordered: { nom: 'Buyurtma berildi', stamp: 'fz-stamp--info', rang: 'var(--kat-chel)' },
  partially_delivered: { nom: 'Qisman yetkazildi', stamp: 'fz-stamp--warn', rang: 'var(--accent)' },
  delivered: { nom: 'Yetkazildi', stamp: 'fz-stamp--ok', rang: 'var(--ok)' },
  closed: { nom: 'Yopildi', stamp: '', rang: 'var(--text-mute)' },
  cancelled: { nom: 'Bekor qilindi', stamp: 'fz-stamp--danger', rang: 'var(--danger)' },
};
const holatNom = (h: ZayavkaHolat) => t(HOLAT[h]?.nom ?? h);

/** Keyingi qadam tugmalari — holatlar mashinasi o'zgarmagan. */
const QADAMLAR: { dan: ZayavkaHolat[]; ga: ZayavkaHolat; nom: string; title: string; cls: string }[] = [
  { dan: ['draft'], ga: 'submitted', nom: 'Yuborish', title: 'Yuborish', cls: 'fz-btn--primary' },
  { dan: ['submitted'], ga: 'approved', nom: 'Tasdiqlash', title: 'Tasdiqlash', cls: 'fz-btn--primary' },
  { dan: ['approved'], ga: 'procurement', nom: 'Ta’minotga', title: 'Ta’minotga berish', cls: 'fz-btn--primary' },
  { dan: ['procurement'], ga: 'ordered', nom: 'Buyurtma', title: 'Buyurtma berish', cls: 'fz-btn--primary' },
  { dan: ['ordered', 'partially_delivered'], ga: 'delivered', nom: 'Yetkazildi', title: 'Yetkazildi deb belgilash', cls: 'fz-btn--primary' },
  { dan: ['delivered'], ga: 'closed', nom: 'Yopish', title: 'Yopish', cls: '' },
  { dan: ['draft', 'submitted'], ga: 'cancelled', nom: 'Bekor qilish', title: 'Bekor qilish', cls: 'fz-btn--ghost' },
];

/** Zayavka qatoridan «Yuk chaqirish» formasiga bir bosishda: yuk nomi, (tonna bo'lsa) og'irlik, (m³ bo'lsa) hajm va zayavka raqami.
 *  Obyekt manzili (B nuqta) server tomonda zayavka orqali topiladi — URL ga qo'yilmaydi. */
function yukHavola(z: T2Zayavka): string {
  const p = new URLSearchParams({ nom: String(z.itemText ?? ''), zayavka: String(z.id) });
  const birlik = String(z.unit ?? '').trim().toLowerCase();
  if (['t', 'т', 'tn', 'tonna', 'тонна'].includes(birlik) && Number(z.requestedQty) > 0) p.set('tonna', String(z.requestedQty));
  if (['m3', 'm³', 'м3', 'м³', 'kub', 'куб'].includes(birlik) && Number(z.requestedQty) > 0) p.set('hajm', String(z.requestedQty));
  return '/admin/yuk-chaqirish?' + p.toString();
}

export default function TestZayavka() {
  const { joriy } = useKompaniya();
  /** Holatni qo'lda surish (erp_amal) faqat kompaniya boshqaruvchisiga ochiq; boshqalar uchun tugmalar ko'rsatilmaydi —
   *  ular o'z qadamini «Xarid» bo'limida bajaradi (egasi 2026-12-13: har kim faqat o'z ishini ko'rsin). */
  const zPerm = (joriy as { permissions?: string[] } | null | undefined)?.permissions;
  const holatBoshqaradi = !zPerm || zPerm.includes('control.company.write');
  /** Boshqaruvchi bo'lmagan so'rovchi (prorab, ta'minotchi) zayavkani «Material kerak» yo'li bilan beradi: darhol ta'minot tasdig'iga tushadi.
   *  Avval forma to'ldirilib, «Yuborish»da rad etilardi. */
  const soraydi = holatBoshqaradi || !!zPerm?.includes('procurement.write');
  /** To'g'ridan-to'g'ri buyurtma: ta'minotdagi so'rovga; ta'minotchi tasdiqlangan so'rovga ham beradi (so'rovni «Ta’minotga» suradigan boshqaruvchini kutmaydi). */
  const buyurtmaBeradi = (z: T2Zayavka) => z.status === 'procurement' ? soraydi : z.status === 'approved' ? !holatBoshqaradi && soraydi : soraydi && (qoldiq[z.id] ?? 0) > 0;
  const smetaOqiydi = !zPerm || zPerm.includes('smeta.read');
  const [params] = useSearchParams();
  const ws = usePTOWorkspace();
  /* Obyekt: URL, bo'lmasa joriy ish konteksti (qayta tanlatmaslik). */
  const initialObyekt = params.get('obyekt') || (ws.scope?.objectId ? String(ws.scope.objectId) : '');
  const initYarat = params.get('yarat') === '1';

  const [zayavkalar, setZayavkalar] = useState<T2Zayavka[]>([]);
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  /** Ro'yxat hech bo'lmasa bir marta o'qildimi (kompaniya id): o'qilmaguncha «0 ta» deyilmaydi. */
  const [oqilganKomp, setOqilganKomp] = useState<number | null>(null);
  const tayyor = !!joriy && oqilganKomp === joriy.id;
  /** Forma yuborilyapti — ro'yxat o'qilishidan alohida (ochilishda tugma «Yuborilmoqda» demaydi). */
  const [yuborilmoqda, setYuborilmoqda] = useState(false);
  const [filtr, setFiltr] = useState<ZayavkaHolat | null>(null);
  const [qidiruv, setQidiruv] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(initYarat && soraydi);
  /* Fakt qatoridan kelgan obyekt darhol tanlangan turadi (nomi URL'da): ro'yxat yuklanishini kutib, qayta so'ralmaydi. */
  const [formObyektId, setFormObyektId] = useState(() => (/^\d+$/.test(initialObyekt) ? initialObyekt : ''));
  const [smetaKutilmoqda, setSmetaKutilmoqda] = useState(false);
  /* Fakt qatoridan kelgan material/birlik/qoldiq qayta yozilmaydi (URL'dan tayyor). */
  const [formMaxsulot, setFormMaxsulot] = useState(() => params.get('material') ?? '');
  const [formMiqdor, setFormMiqdor] = useState(() => params.get('miqdor') ?? '');
  const [formBirlik, setFormBirlik] = useState(() => params.get('birlik') ?? '');
  const birlikRef = useRef<HTMLInputElement>(null);
  const [formSana, setFormSana] = useState('');
  const [formMuhimlik, setFormMuhimlik] = useState('orta');
  const [formIzoh, setFormIzoh] = useState('');

  const [amalId, setAmalId] = useState<number | null>(null);
  const navigate = useNavigate();
  const { bog, menyu } = useKontekstMenyu();
  /* Buyurtma berish (ta'minotdagi zayavka -> yetkazuvchi): faqat tizimga ulangan (faol aloqali) kompaniyalar. */
  const yetkazuvchilar = useFaolAloqalar(joriy?.id);
  const [buyurtmaZ, setBuyurtmaZ] = useState<T2Zayavka | null>(null);
  const [buyurtmaKalit, setBuyurtmaKalit] = useState(0);
  /** Buyurtmasi rad etilgan, kam kelgan yoki qaytarilgan so'rovning hali hech kimga buyurtma qilinmagan qismi (xarid navbati hisobi). Qatori yo'q - qolmagan yoki noma'lum. */
  const [qoldiq, setQoldiq] = useState<Record<number, number>>({});

  /** Buyurtma yuborildi: zayavka «Buyurtma berildi» holatiga o'tadi (mavjud holat mashinasi), ro'yxatlar yangilanadi. */
  const buyurtmaBerildi = async (z: T2Zayavka) => {
    setBuyurtmaZ(null);
    setBuyurtmaKalit((k) => k + 1);
    if (!joriy) return;
    /* Holatni qo'lda surish - faqat boshqaruvchida; ta'minotchiga «qo'lda o'zgartiring» deyish foydasiz edi. */
    if (!holatBoshqaradi) { toast(t('Buyurtma yetkazuvchiga yuborildi. Javobi shu sahifadagi buyurtmalar ro‘yxatida ko‘rinadi.'), 'ok'); void yukla(); return; }
    try {
      /* Baza buyurtma bilan birga so'rovni o'zi suradi (20270304100100): faqat hali ta'minotda tursa qo'lda suriladi, aks holda versiya to'qnashardi. */
      const yangi = (await sbZayavkalarOl(joriy.id)).qatorlar?.find((x) => x.id === z.id) ?? z;
      if (yangi.status !== 'procurement') { void yukla(); return; }
      const natija = await sbZayavkaHolatYoz(joriy.id, yangi, 'ordered');
      if (!natija.ok) toast(t('Buyurtma yuborildi, lekin zayavka holatini yangilab bo‘lmadi. Holatni qo‘lda o‘zgartiring.'), 'warn');
    } catch {
      toast(t('Buyurtma yuborildi, lekin zayavka holatini yangilab bo‘lmadi. Holatni qo‘lda o‘zgartiring.'), 'warn');
    }
    void yukla();
  };

  /** Eskirgan javob (parallel qayta o'qish) yangiroq ro'yxatni bosib ketmasin. */
  const yuklashRaqami = useRef(0);
  /** Server yozgan holat: eskirgan o'qish (versiya oshmagan) uni eski holatga qaytarmasin. */
  const yozilganHolat = useRef(new Map<number, { holat: ZayavkaHolat; versiya: number }>());
  const yukla = async () => {
    if (!joriy) return;
    const raqam = ++yuklashRaqami.current;
    setYuklanmoqda(true);
    try {
      const [zRes, oRes] = await Promise.all([sbZayavkalarOl(joriy.id), sbT2ObyektlarOlKomp(joriy.id)]);
      if (raqam !== yuklashRaqami.current) return;
      if (zRes.error) throw new Error(zRes.error);
      if (oRes.error) throw new Error(oRes.error);
      setZayavkalar((zRes.qatorlar || []).map((z) => { const y = yozilganHolat.current.get(z.id); return y && z.version <= y.versiya ? { ...z, status: y.holat } : z; }));
      setObyektlar(oRes.qatorlar || []);
      setOqilganKomp(joriy.id);
    } catch (err: any) {
      if (raqam === yuklashRaqami.current) toast(err.message, 'danger');
    } finally {
      if (raqam === yuklashRaqami.current) setYuklanmoqda(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [joriy]);

  const kid = joriy?.id;
  useEffect(() => {
    if (!kid || !soraydi || !zayavkalar.some((z) => z.status === 'ordered' || z.status === 'partially_delivered')) { setQoldiq({}); return; }
    let bekor = false;
    void (async () => xaridNavbatOl(kid))().then((r) => { if (!bekor) setQoldiq(r.ok ? Object.fromEntries(r.natija.sotib_olish.map((q) => [q.id, q.qolgan])) : {}); }, () => { if (!bekor) setQoldiq({}); });
    return () => { bekor = true; };
  }, [kid, soraydi, zayavkalar]);

  useEffect(() => {
    if (!initialObyekt) { setFormObyektId(''); return; }
    if (!tayyor && /^\d+$/.test(initialObyekt)) { setFormObyektId(initialObyekt); return; }
    const obyekt = obyektlar.find((o) => String(o.id) === initialObyekt || o.nom === initialObyekt);
    setFormObyektId(obyekt ? String(obyekt.id) : '');
  }, [initialObyekt, obyektlar, tayyor]);

  /* Smeta materiallari (tanlangan obyekt): birlik va qoldiq shundan olinadi. */
  const [smetaMat, setSmetaMat] = useState<SmetaMaterial[]>([]);
  useEffect(() => {
    setSmetaMat([]);
    setSmetaKutilmoqda(false);
    const id = Number(formObyektId);
    if (!joriy || !Number.isSafeInteger(id) || id <= 0) return;
    let faol = true;
    setSmetaKutilmoqda(true);
    /* smeta.read yo'q (ta'minotchi) - o'sha materiallar hajm o'qishidan (pulsiz). */
    const manba: Promise<{ ok: boolean; qatorlar?: SmetaMaterial[] }> = smetaOqiydi
      ? sbOqi<SmetaMaterial>({ jadval: 't2_qator', filtr: smetaMaterialFiltri(id), ustunlar: 'nom,birlik,hajm', limit: 20000 })
      : sbOqi<{ nom: string | null; birlik: string | null; smeta_hajm: number | null }>({ jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${id}&tur=in.(mat,rs)`, ustunlar: 'nom,birlik,smeta_hajm', limit: 20000 })
        .then((r) => ({ ok: r.ok, qatorlar: (r.qatorlar ?? []).map((x) => ({ nom: x.nom, birlik: x.birlik, hajm: x.smeta_hajm })) }));
    void manba.then((r) => { if (faol && r.ok) setSmetaMat(r.qatorlar ?? []); }).catch(() => undefined).finally(() => { if (faol) setSmetaKutilmoqda(false); });
    return () => { faol = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- joriy?.id: obyekt identifikatori barqaror (joriy obyekti har renderda yangi bo'lishi mumkin)
  }, [formObyektId, joriy?.id]);
  const materiallar = useMemo(() => materialTakliflari(smetaMat, zayavkalar.filter((z) => String(z.obyektId) === formObyektId)), [smetaMat, zayavkalar, formObyektId]);
  const tanlanganMat = useMemo(() => materialTopish(materiallar, formMaxsulot), [materiallar, formMaxsulot]);
  const maxsulotOzgardi = (v: string) => {
    setFormMaxsulot(v);
    const m = materialTopish(materiallar, v);
    if (m?.birlik) setFormBirlik(m.birlik);
  };

  const handleYuborish = async () => {
    if (!joriy) return;
    if (!formObyektId || !formMaxsulot || !formMiqdor) {
      toast(t('Obyekt, maxsulot va miqdorni kiriting'), 'warn');
      return;
    }
    if (!(parseFloat(formMiqdor) > 0)) {
      toast(t('Miqdor 0 dan katta son bo‘lishi kerak'), 'warn');
      return;
    }
    if (!formBirlik.trim()) {
      toast(t('Birlikni kiriting (masalan: t, m3, dona): birliksiz zayavka saqlanmaydi.'), 'warn');
      birlikRef.current?.focus();
      return;
    }
    setYuborilmoqda(true);
    try {
      const natija = !holatBoshqaradi ? await materialSora({ kompaniyaId: joriy.id, obyektId: parseInt(formObyektId), nomi: formMaxsulot.trim(), miqdor: parseFloat(formMiqdor),
        birligi: formBirlik.trim() || null, kerakSana: formSana || null, izoh: formIzoh.trim() || null }).then((r) => ({ ok: r.ok, error: r.ok ? undefined : t(r.xato) }))
        : await sbZayavkaYoz(joriy.id, {
        obyektId: parseInt(formObyektId),
        itemText: formMaxsulot,
        requestedQty: parseFloat(formMiqdor),
        unit: formBirlik,
        requiredDate: formSana,
        priority: formMuhimlik,
        note: formIzoh,
      });
      if (!natija.ok) throw new Error(natija.error || t('Xato yuz berdi'));
      toast(holatBoshqaradi ? t('Qoralama saqlandi. Ta’minotga yuborish uchun ro‘yxatdagi «Yuborish» tugmasini bosing.') : t('So‘rov yuborildi. Ta’minot tasdiqlashini kutmoqda.'), 'ok');
      setIsModalOpen(false);
      setFormMaxsulot(''); setFormMiqdor(''); setFormSana(''); setFormIzoh('');
      void yukla();
    } catch (err: any) {
      toast(err.message, 'danger');
    } finally {
      setYuborilmoqda(false);
    }
  };

  const holatOzgartir = async (id: number, yHolat: ZayavkaHolat) => {
    if (!joriy) return;
    setAmalId(id);
    try {
      const request = zayavkalar.find((item) => item.id === id);
      if (!request) throw new Error(t('Zayavka topilmadi'));
      const natija = await sbZayavkaHolatYoz(joriy.id, request, yHolat);
      if (!natija.ok) throw new Error(natija.error || t('Xato yuz berdi'));
      toast(yHolat === 'submitted' ? t('Zayavka yuborildi. Keyingi qadam: tasdiqlovchi shu ro‘yxatda yoki «Xarid» bo‘limida «Tasdiqlash» tugmasini bosadi.') : t('Holat o‘zgardi: {h}', { h: holatNom(yHolat) }), 'ok');
      /* Server yozdi — qator darhol yangi holatda; keyin server ro'yxati (versiya) o'qiladi, shu paytgacha tugma band. */
      yuklashRaqami.current++;
      yozilganHolat.current.set(id, { holat: yHolat, versiya: request.version });
      setZayavkalar((royxat) => royxat.map((z) => (z.id === id ? { ...z, status: yHolat } : z)));
      await yukla();
    } catch (err: any) {
      toast(err.message, 'danger');
      /* Rad (masalan versiya ziddiyati): qayta urinilmaydi, yozuv yangidan o'qiladi. */
      await yukla();
    } finally {
      setAmalId(null);
    }
  };

  const holatSavoli = (id: number, amal: string) => t('#{n} zayavka: «{amal}» bajarilsinmi?', { n: id, amal });

  const bugun = bugunToshkent();
  const xulosa = useMemo(() => zayavkaXulosa(zayavkalar, bugun), [zayavkalar, bugun]);
  const quvur = useMemo(() => taqsimot(zayavkalar, (z) => z.status, ZAYAVKA_TARTIB), [zayavkalar]);
  const obyektNomi = (id: number) => obyektlar.find((o) => o.id === id)?.nom || t('Noma’lum obyekt');
  /** O'qilmagan son 0 emas: yuklanayotganda «…», o'qib bo'lmasa «—». */
  const son = (n: number) => (tayyor ? n : yuklanmoqda ? '…' : '—');
  const korinadi = zayavkalar.filter((z) => (!filtr || z.status === filtr)
    && (!qidiruv || `${z.itemText} ${obyektNomi(z.obyektId)} ${z.note ?? ''}`.toLowerCase().includes(qidiruv.toLowerCase())));
  /* AI sahifa konteksti (Ta'minot va sklad -> zayavka): holat filtri, qidiruv, ochiq buyurtma oynasidagi zayavka; «muddati o'tgan bor» belgisi. */
  useSahifaKontekst(sahifaHolati({ kalit: 'logistika', kompaniyaId: joriy?.id,
    hujjat: { tur: 'zayavka', id: buyurtmaZ?.id ?? null },
    filtr: { bolim: 'zayavka', holat: filtr, qidiruv },
    belgilar: { zayavka_kechikkan: xulosa.muddatiOtgan > 0 } }));

  return (
    <Sahifa
      sarlavha="Zayavkalar (ta’minot talabnomasi)"
      tavsif="Obyektdan kelgan talab → tasdiq → ta’minot → buyurtma → yetkazish. Har qatorda yetkazilgan ulush."
      amallar={<>
        <button type="button" onClick={() => void yukla()} disabled={yuklanmoqda} className="fz-btn fz-btn--ghost"><RefreshCw className={yuklanmoqda ? 'animate-spin' : ''} /> {t('Yangilash')}</button>
        {soraydi && <button type="button" onClick={() => setIsModalOpen(true)} className="fz-btn fz-btn--primary"><Plus /> {t('Yangi zayavka')}</button>}
      </>}
    >
      <div className="flex flex-col gap-3">
        {!holatBoshqaradi && (
          <p role="note" className="rounded-md border border-border bg-surface-2 px-3 py-2 text-[12.5px] text-text-mute">
            {t('Bu yerda hamma zayavkalar ro‘yxati. Tasdiqlash, sotib olish, qabul va to‘lov — «Xarid» bo‘limida.')}{' '}
            <Link to="/admin/xarid" className="font-semibold text-accent">{t('Xaridga o‘tish')}</Link>
          </p>
        )}
        <OpsKpiQator yorliq={t('Zayavka ko‘rsatkichlari')}>
          <OpsKpi nom={t('Jami zayavka')} qiymat={son(xulosa.jami)} />
          <OpsKpi nom={t('Ochiq (jarayonda)')} qiymat={son(xulosa.ochiq)} rang="var(--info)" ost={t('yetkazilmagan va bekor qilinmagan')} />
          <OpsKpi nom={t('Muddati o‘tgan')} qiymat={<span className={xulosa.muddatiOtgan ? 'text-danger' : ''}>{son(xulosa.muddatiOtgan)}</span>} rang="var(--danger)" ost={t('kerakli sana o‘tgan, hali ochiq')} />
          <OpsKpi nom={t('Yetkazilgan / yopilgan')} qiymat={son(xulosa.yetkazilgan)} rang="var(--ok)" />
        </OpsKpiQator>

        {tayyor && <OpsTaqsimot sarlavha={t('Zayavkalar yo‘li — holatlar bo‘yicha')} tanlangan={filtr}
          onTanla={(k) => setFiltr((f) => (f === k ? null : k as ZayavkaHolat))}
          ong={filtr ? <button type="button" className="fz-chip fz-chip--accent" onClick={() => setFiltr(null)}>{t('filtrni olib tashlash')}</button> : t('bosing — filtr')}
          segmentlar={quvur.map((q) => ({ kalit: q.kalit, nom: holatNom(q.kalit), soni: q.soni, rang: HOLAT[q.kalit]?.rang ?? 'var(--border-strong)' }))} />}

        <div className="flex items-center gap-2">
          <OpsQidiruv qiymat={qidiruv} onChange={setQidiruv} placeholder={t('Material, obyekt yoki izoh bo‘yicha…')} />
          <span className="text-[12px] text-text-mute">{tayyor ? t('{n} ta ko‘rsatilmoqda', { n: korinadi.length }) : yuklanmoqda ? t('Yuklanmoqda…') : ''}</span>
        </div>

        <div className="fz-table-wrap">
          <table className="fz-table">
            <thead>
              <tr>
                <th>{t('№ / yoshi')}</th>
                <th>{t('Obyekt / kerakli sana')}</th>
                <th>{t('Material')}</th>
                <th className="fz-c-num">{t('So‘ralgan')}</th>
                <th className="fz-c-num">{t('Yetkazilgan')}</th>
                <th className="fz-c-num">{t('Qolgan')}</th>
                <th>{t('Yetkazish')}</th>
                <th>{t('Holat')}</th>
                <th style={{ textAlign: 'right' }}>{t('Keyingi qadam')}</th>
              </tr>
            </thead>
            <tbody>
              {!tayyor && korinadi.length === 0 ? (
                <OpsBoshQator ustun={9} matn={yuklanmoqda ? t('Zayavkalar yuklanmoqda…') : t('Zayavkalar ro‘yxati yuklanmadi.')} izoh={yuklanmoqda ? undefined : t('«Yangilash» tugmasini bosing.')} />
              ) : korinadi.length === 0 ? (
                <OpsBoshQator ustun={9} matn={zayavkalar.length ? t('Filtrga mos zayavka yo‘q.') : t('Hozircha zayavkalar yo‘q.')}
                  izoh={zayavkalar.length ? undefined : !soraydi ? t('Material so‘rovini prorab yoki ta’minotchi beradi. Kelgan materialni «Sklad» bo‘limida qabul qilasiz.') : t('«Yangi zayavka» tugmasi bilan obyekt uchun material so‘rang.')} />
              ) : <GuruhliTbody joy="zayavka" kutish ustun={9} qatorlar={korinadi} obyektId={(z) => z.obyektId} qator={(z) => {
                const yetkazildi = z.deliveredQty || 0;
                const { ulush, qolgan } = zayavkaYetkazish(z);
                const yosh = kunYoshi(z.createdAt);
                const kechikdi = !!z.requiredDate && z.requiredDate.slice(0, 10) < bugun && !['delivered', 'closed', 'cancelled'].includes(z.status);
                const h = HOLAT[z.status];
                /* «Keyingi qadam» ustunidagi tugmalarning o‘zi va shartlari. */
                const tenderYol = `/admin/tender-ochiq?yarat=1&nom=${encodeURIComponent(z.itemText)}&birlik=${encodeURIComponent(z.unit ?? '')}&hajm=${qolgan != null && qolgan > 0 ? qolgan : z.requestedQty}&zayavka_id=${z.id}&obyekt_id=${z.obyektId}`;
                const bandlar = (): Band[] => {
                  const amal: Band[] = amalId === z.id ? [] : [
                    ...(buyurtmaBeradi(z) ? [{ nom: t('Buyurtma berish'), bos: () => setBuyurtmaZ(z) }] : []),
                    ...(['approved', 'procurement', 'ordered'].includes(z.status) ? [{ nom: t('Mashina top'), bos: () => navigate(yukHavola(z)) }] : []),
                    ...(z.status === 'approved' || z.status === 'procurement' ? [
                      { nom: t('Bozordan narx so‘rash'), bos: () => navigate(sorovHavolasi({ nom: z.itemText, birlik: z.unit ?? '', hajm: qolgan != null && qolgan > 0 ? qolgan : z.requestedQty, zayavka_id: z.id, obyekt_id: z.obyektId })) },
                      { nom: t('Tenderga chiqarish'), bos: () => navigate(tenderYol) }] : []),
                    ...(holatBoshqaradi ? QADAMLAR.filter((q) => q.dan.includes(z.status) && q.ga !== 'ordered').map((q) => ({ nom: t(q.nom), xavfli: q.ga === 'cancelled', tasdiq: holatSavoli(z.id, t(q.nom)), bos: () => void holatOzgartir(z.id, q.ga) })) : []),
                  ];
                  return [...amal, nusxaBandi(t('Nomni nusxalash'), z.itemText), nusxaBandi(t('Raqamni nusxalash'), String(z.id))];
                };
                return (
                  <tr key={z.id} {...bog(bandlar, { nom: z.itemText })}>
                    <td>
                      <span className="fz-c-shifr">{'#' + z.id}</span>
                      <span className="block text-[11px] text-text-mute">{yosh == null ? '—' : yosh < 1 ? t('bugun') : t('{n} kun', { n: yosh })}</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1 font-medium"><Building2 size={12} className="text-text-mute" />{obyektNomi(z.obyektId)}</span>
                      <span className={`mt-0.5 flex items-center gap-1 text-[11.5px] ${kechikdi ? 'font-semibold text-danger' : 'text-text-mute'}`}>
                        {kechikdi ? <AlertTriangle size={11} /> : <Calendar size={11} />}{z.requiredDate || '—'}
                      </span>
                    </td>
                    <td>
                      <span className="font-medium text-text">{z.itemText}</span>
                      {z.note && <span className="mt-0.5 block line-clamp-1 text-[11.5px] text-text-mute">{z.note}</span>}
                    </td>
                    <td className="fz-c-num"><FmtN val={z.requestedQty} /> <span className="text-[11px] text-text-mute">{z.unit}</span></td>
                    <td className="fz-c-num"><FmtN val={yetkazildi} /> <span className="text-[11px] text-text-mute">{z.unit}</span></td>
                    <td className={`fz-c-num ${qolgan && qolgan > 0 ? 'text-warn' : ''}`}><FmtN val={qolgan == null ? null : Math.max(qolgan, 0)} /> <span className="text-[11px] text-text-mute">{z.unit}</span></td>
                    <td style={{ minWidth: 110 }}>
                      <span className="flex items-center gap-2">
                        <OpsChiziq ulush={ulush} rang={ulush === 1 ? 'var(--ok)' : 'var(--accent)'} />
                        <span className="w-9 text-right text-[11.5px] tabular-nums text-text-mute">{ulush == null ? '—' : `${Math.round(ulush * 100)}%`}</span>
                      </span>
                    </td>
                    <td><span className={`fz-stamp ${h?.stamp ?? ''}`}>{holatNom(z.status)}</span>
                      {z.status === 'submitted' && <span className="mt-0.5 block max-w-[220px] text-[11.5px] leading-4 text-text-mute" data-testid="zayavka-keyingi-qadam">{t('Tasdiq kutilmoqda: tasdiqlovchi shu yerda yoki')} <Link to="/admin/xarid" className="font-semibold text-accent">{t('«Xarid» bo‘limida')}</Link> {t('tasdiqlaydi.')}</span>}
                    </td>
                    <td className="text-right">
                      {amalId === z.id ? (
                        <span className="animate-pulse text-[12px] text-text-mute">{t('Kuting…')}</span>
                      ) : (
                        <span className="inline-flex flex-wrap items-center justify-end gap-1">
                          {buyurtmaBeradi(z) && (
                            <button type="button" onClick={() => setBuyurtmaZ(z)} className="fz-btn fz-btn--sm fz-btn--primary" title={t('Yetkazuvchiga buyurtma berish')}>{t('Buyurtma berish')}</button>
                          )}
                          {['approved', 'procurement', 'ordered'].includes(z.status) && (
                            <Link to={yukHavola(z)} className="fz-btn fz-btn--sm" title={t('Yuk mashinasi chaqirish (forma to‘ldirilgan)')}>{t('Mashina top')}</Link>
                          )}
                          {(z.status === 'approved' || z.status === 'procurement') && (
                            <Link to={sorovHavolasi({ nom: z.itemText, birlik: z.unit ?? '', hajm: qolgan != null && qolgan > 0 ? qolgan : z.requestedQty, zayavka_id: z.id, obyekt_id: z.obyektId })}
                              className="fz-btn fz-btn--sm" title={t('Bozorda ochiq so‘rov: sotuvchilar narx beradi')}>{t('Bozordan narx so‘rash')}</Link>
                          )}
                          {(z.status === 'approved' || z.status === 'procurement') && (
                            <Link to={tenderYol}
                              className="fz-btn fz-btn--sm" title={t('Ochiq tender: takliflar muhrlangan keladi')}>{t('Tenderga chiqarish')}</Link>
                          )}
                          {holatBoshqaradi && QADAMLAR.filter((q) => q.dan.includes(z.status) && q.ga !== 'ordered').map((q) => (
                            <button key={q.ga} type="button" onClick={() => void tasdiqSora({ sarlavha: t(q.nom), matn: holatSavoli(z.id, t(q.nom)), xavfli: q.ga === 'cancelled', ...(q.ga === 'cancelled' ? { tasdiqMatni: 'Ha, zayavkani bekor qilish', bekorMatni: 'Yo‘q, qoldirilsin' } : {}) }).then((ha) => { if (ha) void holatOzgartir(z.id, q.ga); })} className={`fz-btn fz-btn--sm ${q.cls}`} title={t(q.title)}>{t(q.nom)}</button>
                          ))}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              }} />}
            </tbody>
          </table>
        </div>

        {joriy && <BuyurtmaRoyxati kompaniyaId={joriy.id} yetkazuvchilar={yetkazuvchilar} yangilash={buyurtmaKalit} xaridQiladi={soraydi} onOzgardi={() => void yukla()} />}
      </div>

      {menyu}
      {joriy && buyurtmaZ && (
        <BuyurtmaBerish kompaniyaId={joriy.id} zayavka={buyurtmaZ} qolgan={qoldiq[buyurtmaZ.id]} yetkazuvchilar={yetkazuvchilar}
          onYop={() => setBuyurtmaZ(null)} onBerildi={() => void buyurtmaBerildi(buyurtmaZ)} />
      )}

      <OpsOyna ochiq={isModalOpen} onYop={() => setIsModalOpen(false)} band={yuborilmoqda} ikon={<ClipboardList />} sarlavha={t('Yangi zayavka')}
        amallar={<>
          <button type="button" onClick={() => setIsModalOpen(false)} className="fz-btn fz-btn--ghost">{t('Bekor qilish')}</button>
          <button type="button" onClick={() => void handleYuborish()} disabled={yuborilmoqda} className="fz-btn fz-btn--primary">
            {yuborilmoqda ? t('Yuborilmoqda…') : <><Send /> {t('Yuborish')}</>}
          </button>
        </>}>
        {params.get('material') && formMaxsulot === params.get('material') && <p className="m-0 text-[12px] text-text-mute" data-testid="zayavka-faktdan">{t('Material va birlik Fakt qatoridan olindi (miqdor: qolgan hajm). Kerak bo‘lsa o‘zgartiring.')}</p>}
        {holatBoshqaradi && <p className="m-0 text-[12.5px] leading-5 text-text-dim">{t('Zayavka avval «Qoralama» bo‘lib saqlanadi. Ta’minotga ketishi uchun ro‘yxatdagi «Yuborish» tugmasini bosing.')}</p>}
        <OpsMaydon nom={t('Obyekt')} majburiy>
          <select value={formObyektId} onChange={(e) => setFormObyektId(e.target.value)}>
            <option value="">{t('— tanlang —')}</option>
            {!tayyor && formObyektId !== '' && <option value={formObyektId}>{(formObyektId === initialObyekt && params.get('obyektNom')) || t('Yuklanmoqda…')}</option>}
            <ObyektOptionlari yordamchi obyektlar={obyektlar} />
          </select>
        </OpsMaydon>
        <SubZayavkaIzohi />
        {((!tayyor && yuklanmoqda) || smetaKutilmoqda) && <p role="status" className="m-0 text-[12px] text-text-mute" data-testid="zayavka-yuklanmoqda">{t('Obyektlar ro‘yxati va smeta ma’lumoti yuklanmoqda…')}</p>}
        <OpsMaydon nom={t('Material / xizmat nomi')} majburiy>
          <input type="text" list="zayavka-materiallar" value={formMaxsulot} onChange={(e) => maxsulotOzgardi(e.target.value)} placeholder={t('M400 beton')} />
          <datalist id="zayavka-materiallar">{materiallar.map((m) => <option key={m.nom + '|' + (m.birlik ?? '')} value={m.nom}>{m.birlik ?? ''}</option>)}</datalist>
        </OpsMaydon>
        {tanlanganMat && tanlanganMat.smetaHajm != null && tanlanganMat.qoldiq != null && (
          <p className="m-0 text-[12px] text-text-dim" data-testid="zayavka-qoldiq">{t('Smetada: {s} {b} · oldin so‘ralgan: {o} · qoldiq: {q}', { s: tanlanganMat.smetaHajm, b: tanlanganMat.birlik ?? '', o: tanlanganMat.soralgan, q: tanlanganMat.qoldiq })}
            {formMiqdor.trim() === '' && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm ml-2" onClick={() => setFormMiqdor(String(tanlanganMat.qoldiq))}>{t('Qoldiqni qo‘yish')}</button>}</p>
        )}
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <OpsMaydon nom={t('Miqdor')} majburiy>
            <input type="number" min="0" step="any" value={formMiqdor} onChange={(e) => setFormMiqdor(e.target.value)} onFocus={(e) => e.target.select()} placeholder="0.00" className="text-right tabular-nums" />
          </OpsMaydon>
          <OpsMaydon nom={t('Birlik')} majburiy>
            <input ref={birlikRef} type="text" value={formBirlik} onChange={(e) => setFormBirlik(e.target.value)} placeholder={t('tonna, m3')} />
          </OpsMaydon>
        </div>
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <OpsMaydon nom={t('Qachonga kerak?')}>
            <input type="date" value={formSana} onChange={(e) => setFormSana(e.target.value)} />
          </OpsMaydon>
          {holatBoshqaradi && <OpsMaydon nom={t('Muhimlik')}>
            <select value={formMuhimlik} onChange={(e) => setFormMuhimlik(e.target.value)}>
              <option value="past">{t('Past')}</option>
              <option value="orta">{t('O‘rta')}</option>
              <option value="yuqori">{t('Yuqori')}</option>
            </select>
          </OpsMaydon>}
        </div>
        <OpsMaydon nom={t('Izoh')}>
          <textarea value={formIzoh} onChange={(e) => setFormIzoh(e.target.value)} rows={2} placeholder={t('Qo‘shimcha ma’lumotlar…')} />
        </OpsMaydon>
      </OpsOyna>
    </Sahifa>
  );
}
