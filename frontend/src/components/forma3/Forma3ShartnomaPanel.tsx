/**
 * Forma 3 — SHARTNOMA rejimi paneli (Nakopitelniy sahifasining o'z bo'limi; yangi sahifa/menyu emas).
 * Oqim: shartnoma + oy → shartnomaning barcha obyektlari tasdiqlangan F2 aktlari (band emaslari oldindan belgilangan) →
 * bitta tugma «Forma 3 yaratish»: manbalar yig'iladi, Excel quriladi, server yozuvi (t2_forma3, obyekt NULL) yaratiladi,
 * hujjat token bilan beriladi. Hisob — forma3-export.ts (har obyekt O'Z nakrutkasi bilan).
 */
import { imzoMatniRu } from '../../lib/imzo/imzo-belgi';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { t } from '../../i18n/til';
import { sbT2ShartnomalarOl, zakazchikRekvizit, type Shartnoma } from '../../api/t2-shartnoma';
import { yangiOperationId, type T2Kompaniya } from '../../api/supabase';
import { forma3DastlabkiOl, forma3QaytaHisobla, forma3ShartnomaAktlarOl, forma3ShartnomaRoyxatOl, forma3Yarat, type Forma3Dastlabki, type Forma3ShartnomaAktlar, type Forma3ShartnomaRoyxatQator } from '../../api/t2-document-control';
import { forma3ShartnomaHujjat, type Forma3Rekvizit, type F3ShartnomaYigindi } from '../../lib/forma3-export';
import { Forma3EsfBolim } from './Forma3EsfBolim';
import { pulMatni } from '../../umumiy/ui/ustamaIzohi';
import { f2Nomlari, f2Tasdiqlanmagan, f3AktTanlov, f3OldingiSana, f3OyChegarasi, f3ShartnomadanOshdi, f3TasdiqlanmaganF2, f3TasdiqlanmaganOgoh, f3YuboriladiganAktlar } from '../../lib/forma3-shartnoma';
import { bugungiOy, f3BoshOy, oyOldin } from '../../lib/pto-markazi/oy';
import { forma3ShartnomaManbalari } from '../../lib/oylik-hujjat/forma3-shartnoma';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { forma3Manba, forma3QoralamaManba } from '../../lib/disk-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { toast } from '../../umumiy/ui/Toast';
import { nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { forma3Tayyorgarlik } from '../../lib/pto-markazi/forma3-tayyorgarlik';
import type { ImzoNomlar } from '../../lib/hujjat-yozuvchi';
import { raqamTozala } from '../../lib/raqam-belgi';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { f3Tasdiqlaydi, f3Yaratadi } from '../../lib/pto-markazi/forma3-topshirish';
import { Forma3Topshirish, useForma3Topshiruv } from './Forma3Topshirish';

const dastlabkiPul = (n: number | null) => n == null ? '—' : new Intl.NumberFormat('uz-UZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

export type F3Rejim = 'obyekt' | 'shartnoma';

/** «Obyekt | Shartnoma» almashtirgich. */
export function Forma3RejimTanlagich({ qiymat, onChange, disabled }: { qiymat: F3Rejim; onChange: (x: F3Rejim) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={t('Forma 3 rejimi')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span className="fz-kpi__label">{t('Forma 3')}</span>
      <div style={{ display: 'inline-flex', gap: 4 }}>
        {(['obyekt', 'shartnoma'] as const).map((x) => (
          <button key={x} type="button" disabled={disabled} aria-pressed={qiymat === x} onClick={() => onChange(x)}
            className={`fz-btn fz-btn--sm ${qiymat === x ? 'fz-btn--primary' : 'fz-btn--ghost'}`}>
            {x === 'obyekt' ? t('Obyekt') : t('Shartnoma')}
          </button>
        ))}
      </div>
    </div>
  );
}


/** Topshiriqdagi havola (`f3Havola`): shartnoma va oy aynan shu yerdan — oluvchi qayta tanlamaydi. */
function havoladan(): { shartnomaId: number; oy: string } | null {
  if (typeof window === 'undefined') return null;
  const p = new URLSearchParams(window.location.search);
  const id = Number(p.get('shartnoma')); const oy = (p.get('davr') ?? '').slice(0, 7);
  return Number.isSafeInteger(id) && id > 0 && /^\d{4}-\d{2}$/.test(oy) ? { shartnomaId: id, oy } : null;
}

export function Forma3ShartnomaPanel({ companyId, pudratchi, kompaniyalar, imzo, boshShartnomaId }: {
  companyId: number;
  pudratchi: Forma3Rekvizit | null;
  kompaniyalar: ReadonlyArray<T2Kompaniya>;
  imzo?: ImzoNomlar;
  /** Sahifada tanlangan obyektning shartnomasi (bo'lsa — dastlabki tanlov). */
  boshShartnomaId?: number | null;
}) {
  const [shartnomalar, setShartnomalar] = useState<Shartnoma[]>([]);
  const { joriy, superadmin } = useKompaniya();
  const [havola] = useState(havoladan);
  /** Server rol sababli rad etdi (bazadagi qoida hali eski) — tugma o‘rniga topshirish yo‘li chiqadi. */
  const [radEtildi, setRadEtildi] = useState(false);
  /** Ikki qavat birga: darvoza ruxsati (`document.write|financial.write`) va bazadagi rol ro‘yxati. */
  const hujjatYozadi = useRuxsat('document.write'); const pulYozadi = useRuxsat('financial.write');
  const darvoza = hujjatYozadi || pulYozadi;
  const yaratadi = darvoza && f3Yaratadi(joriy?.rol, superadmin) && !radEtildi;
  const tasdiqlaydi = darvoza && f3Tasdiqlaydi(joriy?.rol, superadmin);
  /** Topshiriq berish `fakt.write` so‘raydi; ruxsati yo‘q odamga faqat izoh. */
  const topshiradi = useRuxsat('fakt.write') && !tasdiqlaydi;
  const topshiruv = useForma3Topshiruv(companyId, topshiradi);
  const [shartnomaId, setShartnomaId] = useState<number | null>(havola?.shartnomaId ?? boshShartnomaId ?? null);
  const [oy, setOyQiymat] = useState(havola?.oy ?? bugungiOy());
  /** Foydalanuvchi oyni o'zi tanlagan bo'lsa — avtomatik oy uni bosmaydi. */
  const oyQoyil = useRef(!!havola);
  const setOy = (v: string) => { oyQoyil.current = true; setOyQiymat(v); };
  const [oyTaklif, setOyTaklif] = useState<string | null>(null);
  const [royxat, setRoyxat] = useState<Forma3ShartnomaAktlar | null>(null);
  const [belgilangan, setBelgilangan] = useState<Set<number>>(new Set());
  /** Etalon shakli: har obyekt alohida varaqda + oxirida jamlama (sukut); o'chiq — hamma obyekt bitta varaqda. */
  const [alohidaVaraq, setAlohidaVaraq] = useState(false);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [ishlayapti, setIshlayapti] = useState('');
  const [xato, setXato] = useState('');
  const [diqqat, setDiqqat] = useState<Array<{ nom: string; sabab: string }>>([]);
  /** Bir tanlov — bir operation_id: tarmoq uzilsa qayta bosish ikkinchi F3 yaratmaydi (server `takror`). */
  const opId = useRef<{ kalit: string; id: string } | null>(null);
  /** ESF tayyorlash (P4): oxirgi yaratilgan F3 ning yig'indisi — ESF qatorlari shundan AYNAN ko'chiriladi. */
  const esfManba = useRef<{ yigindi: F3ShartnomaYigindi; zakazchik: Forma3Rekvizit } | null>(null);
  const [esf, setEsf] = useState<{ yigindi: F3ShartnomaYigindi; zakazchik: Forma3Rekvizit; forma3Id: number | null; raqam?: string | null; holat?: Forma3ShartnomaRoyxatQator['esf_holat']; tashqiId?: string | null; shartnomaId: number; oy: string } | null>(null);
  const [f3lar, setF3lar] = useState<Forma3ShartnomaRoyxatQator[]>([]);
  const [dastlabki, setDastlabki] = useState<Record<number, Forma3Dastlabki>>({});

  useEffect(() => {
    let active = true;
    void sbT2ShartnomalarOl(companyId, false).then((r) => { if (active && r.ok) setShartnomalar((r.qatorlar ?? []).filter((s) => s.holat !== 'bekor')); }).catch(() => undefined);
    return () => { active = false; };
  }, [companyId]);
  useEffect(() => { if (boshShartnomaId != null) setShartnomaId((x) => x ?? boshShartnomaId); }, [boshShartnomaId]);

  /* Boshlang'ich oy (audit 33): shartnomaning oxirgi tasdiqlangan F2 oyi (Forma 3 ga kirmagani ustun) — joriy oy emas. */
  useEffect(() => {
    if (shartnomaId == null) return;
    let active = true;
    const bugun = bugungiOy();
    const boshi = f3OyChegarasi(oyOldin(bugun, 36))?.boshi; const oxiri = f3OyChegarasi(bugun)?.oxiri;
    if (!boshi || !oxiri) return;
    void forma3ShartnomaAktlarOl({ shartnomaId, davrBoshi: boshi, davrOxiri: oxiri }).then((r) => {
      if (!active) return;
      const k = f3BoshOy(r.aktlar);
      setOyTaklif(k);
      if (k && !oyQoyil.current) setOyQiymat(k);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [shartnomaId]);
  const chegara = useMemo(() => f3OyChegarasi(oy), [oy]);
  /** `xatoQolsin`: xatodan keyin ro'yxat yangilanadi, lekin sababi ekrandan o'chmaydi. */
  const yukla = async (xatoQolsin = false) => {
    if (!xatoQolsin) setXato(''); setDiqqat([]); setRoyxat(null); setBelgilangan(new Set());
    if (shartnomaId == null || !chegara) return;
    setYuklanmoqda(true);
    try {
      const r = await forma3ShartnomaAktlarOl({ shartnomaId, davrBoshi: chegara.boshi, davrOxiri: chegara.oxiri });
      setRoyxat(r);
      setBelgilangan(new Set(f3AktTanlov(r.aktlar).tanlangan));
    } catch (e) {
      setXato(t('F2 aktlar ro‘yxati o‘qilmadi: {s}', { s: e instanceof Error ? e.message : '—' }));
    } finally { setYuklanmoqda(false); }
  };
  useEffect(() => { void yukla(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [shartnomaId, oy]);
  const f3Royxat = async () => {
    if (shartnomaId == null) { setF3lar([]); return; }
    try {
      const r = await forma3ShartnomaRoyxatOl(shartnomaId);
      const l = r.forma3lar ?? [];
      setF3lar(l);
      /* Tasdiqlanmagan F-2 li qoralama: jami saqlanmaydi, har ochilganda bazada yangidan hisoblanadi — eskirgan raqam ko'rinmaydi. */
      setDastlabki({});
      for (const f of l.filter((x) => x.tasdiqlanmagan?.length)) {
        const d = await forma3DastlabkiOl(f.id).catch(() => null);
        if (d) setDastlabki((o) => ({ ...o, [f.id]: d }));
      }
    } catch { setF3lar([]); }
  };
  useEffect(() => { setEsf(null); void f3Royxat(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [shartnomaId]);

  const qaytaHisobla = async (f: Forma3ShartnomaRoyxatQator) => {
    setXato('');
    setIshlayapti(t('Forma 3 qayta hisoblanmoqda…'));
    try {
      const p = { forma3Id: f.id, kompaniyaId: companyId };
      const j = await forma3QaytaHisobla(p);
      const pul = (n: number | null) => n == null ? '—' : new Intl.NumberFormat('uz-UZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
      const tasdiq = await tasdiqSora({ sarlavha: t('Forma 3 ni qayta hisoblash'), tasdiqMatni: t('Qayta hisoblash'),
        matn: t('{n} ta F‑2. Ustamasiz {a} → {b}. Ustamali {c}. QQS {d}. QQS bilan {e}.', {
          n: j.aktlar, a: pul(j.oldingi_ustamasiz), b: pul(j.yadro.ustamasiz), c: pul(j.yadro.ustamali), d: pul(j.yadro.qqs), e: pul(j.yadro.qqs_bilan),
        }) });
      if (!tasdiq) return;
      await forma3QaytaHisobla({ ...p, tasdiq: { versiya: j.versiya, manbaXesh: j.manba_xesh } });
      setEsf(null);
      await f3Royxat();
      toast(t('Forma 3 qoralamasi qayta hisoblandi'), 'ok');
    } catch (e) {
      setXato(`${t('Forma 3 ni qayta hisoblab bo‘lmadi')}. ${e instanceof Error ? e.message : ''}`.trim());
      await f3Royxat();
    } finally { setIshlayapti(''); }
  };

  /** Dastlabki jami (qoralama F-2 bilan) — faqat ko'rsatiladi, saqlanmaydi. */
  const dastlabkiOl = async (f: Forma3ShartnomaRoyxatQator) => {
    setXato('');
    setIshlayapti(t('Dastlabki jami hisoblanmoqda…'));
    try { const r = await forma3DastlabkiOl(f.id); setDastlabki((o) => ({ ...o, [f.id]: r })); }
    catch (e) { setXato(`${t('Dastlabki jamini hisoblab bo‘lmadi')}. ${e instanceof Error ? e.message : ''}`.trim()); }
    finally { setIshlayapti(''); }
  };

  /**
   * Mavjud Forma 3: o'z aktlari va davri bo'yicha manbalar qayta yig'iladi (summa yangidan o'ylab topilmaydi).
   * `esf` — ESF bo'limini ochadi; `fayl` — hozirgi F-2 lar bo'yicha Excel (qoralama tasdiqlangach belgisiz chiqadi).
   */
  const f3Och = async (f: Forma3ShartnomaRoyxatQator, nima: 'esf' | 'fayl') => {
    setXato('');
    if (!shartnomaId) return;
    const shartnoma = shartnomalar.find((x) => x.id === shartnomaId);
    if (!shartnoma) return;
    const fOy = f.davr_boshi.slice(0, 7);
    setIshlayapti(t('Manbalar yig‘ilmoqda…'));
    try {
      const r = await forma3ShartnomaAktlarOl({ shartnomaId, davrBoshi: f.davr_boshi, davrOxiri: f.davr_oxiri });
      const m = await forma3ShartnomaManbalari({
        kompaniyaId: companyId,
        ...(f.holat === 'qoralama' && f.esf_holat !== 'yuborildi' && f.esf_holat !== 'qabul' ? { shartnomaId } : {}),
        obyektlar: r.obyektlar.map((o) => ({ id: o.obyekt_id, nom: o.nom ?? `#${o.obyekt_id}` })),
        oy: fOy, tanlangan: new Set(f.aktlar),
        onProgress: (n, jami, nom) => setIshlayapti(t('Obyektlar o‘qilmoqda: {n} / {jami} {nom}', { n, jami, nom })),
      });
      if (!m.ok) { setXato(m.xato); return; }
      const zakazchik = zakazchikRekvizit(shartnoma, (id) => kompaniyalar.find((x) => x.id === id)) as Forma3Rekvizit;
      const h = forma3ShartnomaHujjat(m.obyektlar, { davr: fOy, shartnomaRaqam: shartnoma.raqam, shartnomaImzo: imzoMatniRu(shartnoma), shartnomaNom: shartnoma.nom, shartnomaSana: shartnoma.sana, shartnomaSumma: shartnoma.jami_nds_bilan ?? shartnoma.summa_bez_nds, oldingiF3Sana: f3OldingiSana(f3lar, f.davr_boshi), imzo, pudratchi, zakazchik,
        varaqRejim: alohidaVaraq ? 'alohida' : 'bitta', raqam: f.raqam, qoralamaF2: f2Nomlari(f3TasdiqlanmaganF2(f, r.aktlar)), ogohlantirishlar: f3TasdiqlanmaganOgoh(r.aktlar, new Set(f.aktlar)) });
      if (nima === 'fayl') {
        const tk = await hujjatTokenBilan(
          { kompaniyaId: companyId, bytes: h.bytes, hujjat: 'F3', sabab: `Форма №3 (договор) · № ${raqamTozala(shartnoma.raqam)} · ${fOy}`, disk: { turi: 'f3', loyihaId: shartnoma.loyiha_id ?? null, faylNomi: h.faylNomi, davr: fOy,
            manba: forma3Manba({ forma3Id: f.id, shartnomaId, raqam: f.raqam, shartnomaRaqam: shartnoma.raqam, davr: f.davr_oxiri }) } },
          () => downloadBlob(h.bytes, h.faylNomi, undefined, { turi: 'forma3', manba: { jadval: 't2_forma3', id: f.id } }),
        );
        if (!tk.ok || tk.xabar) toast(tk.xabar, tk.ok ? 'ok' : 'danger');
        return;
      }
      setEsf({ yigindi: h.yigindi, zakazchik, forma3Id: f.id, raqam: f.raqam, holat: f.esf_holat, tashqiId: f.esf_tashqi_id, shartnomaId, oy: fOy });
    } catch {
      setXato(t('Forma 3 fayli tuzilmadi. Hujjat manbalari va bog‘lanishlarini tekshiring.'));
    } finally { setIshlayapti(''); }
  };

  const tanlov = useMemo(() => (royxat ? f3AktTanlov(royxat.aktlar) : null), [royxat]);
  const yuboriladi = useMemo(() => (royxat ? f3YuboriladiganAktlar(royxat.aktlar, belgilangan) : []), [royxat, belgilangan]);
  /** Tanlanganlar ichidagi tasdiqlanmagan F-2 lar: bo'lsa Forma 3 faqat qoralama. */
  const xomF2 = useMemo(() => (royxat?.aktlar ?? []).filter((a) => yuboriladi.includes(a.akt_id) && f2Tasdiqlanmagan(a)), [royxat, yuboriladi]);
  const sh = shartnomalar.find((x) => x.id === shartnomaId) ?? null;
  /** Topshiriq obyekti: shartnomada bitta obyekt bo‘lsa — o‘sha, aks holda shartnoma darajasida. */
  const ishObyekti = royxat?.obyektlar.length === 1 ? royxat.obyektlar[0].obyekt_id : null;

  const { bog, menyu } = useKontekstMenyu();
  /** Qatordagi tugmalarning o‘zi: shartlar ham, o‘chirilgan holat ham bir xil. */
  const f3Bandlari = (f: Forma3ShartnomaRoyxatQator, xom: boolean): Band[] => [
    nusxaBandi(t('Raqamni nusxalash'), String(f.raqam ?? f.id)),
    ...(ishlayapti ? [] : [
      ...(tasdiqlaydi && f.f2_eskirgan ? [{ nom: t('Forma 3 ni qayta hisoblash'), bos: () => void qaytaHisobla(f) }] : []),
      ...(tasdiqlaydi && f.holat === 'qoralama' && !xom ? [{ nom: t('Dastlabki (qoralama F-2 bilan)'), bos: () => void dastlabkiOl(f) }] : []),
      ...(tasdiqlaydi && !xom && f.f2_eskirgan !== true ? [{ nom: t('ESF tayyorlash'), bos: () => void f3Och(f, 'esf') }] : []),
      ...(yaratadi && f.holat === 'qoralama' && f.esf_holat !== 'yuborildi' && f.esf_holat !== 'qabul' ? [{ nom: t('Faylni olish'), belgi: <Download size={16} />, bos: () => void f3Och(f, 'fayl') }] : []),
    ]),
  ];

  const yarat = async () => {
    setXato(''); setDiqqat([]);
    if (!sh || !royxat || !chegara) return;
    if (!yuboriladi.length) { setXato(t('Hech bo‘lmasa bitta tasdiqlangan F2 akt belgilang.')); return; }
    setIshlayapti(t('Manbalar yig‘ilmoqda…'));
    try {
      const m = await forma3ShartnomaManbalari({
        kompaniyaId: companyId,
        shartnomaId: sh.id,
        obyektlar: royxat.obyektlar.map((o) => ({ id: o.obyekt_id, nom: o.nom ?? `#${o.obyekt_id}` })),
        oy, tanlangan: new Set(yuboriladi),
        onProgress: (n, jami, nom) => setIshlayapti(t('Obyektlar o‘qilmoqda: {n} / {jami} {nom}', { n, jami, nom })),
      });
      if (!m.ok) { setXato(m.xato); return; }
      const zakazchik0 = zakazchikRekvizit(sh, (id) => kompaniyalar.find((x) => x.id === id)) as Forma3Rekvizit;
      /* Avtomatik: hujjat raqami (kompaniya bo'yicha yil ketma-ketligi), Заказчик kontragentdan; yetishmaganlar eksportdan OLDIN. */
      const tay = await forma3Tayyorgarlik({ kompaniyaId: companyId, yil: Number(oy.slice(0, 4)), pudratchi, zakazchik: zakazchik0, imzo });
      if (tay.yetishmaydi.length && !(await tasdiqSora({ sarlavha: t('Forma 3: ma‘lumotlar to‘liq emas'), matn: t('To‘ldirilmagan: {r}. Bu qatorlar bo‘sh qoladi. Davom etasizmi?', { r: tay.yetishmaydi.join('; ') }), tasdiqMatni: t('Baribir yaratish') }))) return;
      const zakazchik = tay.zakazchik ?? zakazchik0;
      const h = forma3ShartnomaHujjat(m.obyektlar, {
        davr: oy, shartnomaRaqam: sh.raqam, shartnomaImzo: imzoMatniRu(sh), shartnomaNom: sh.nom, shartnomaSana: sh.sana, shartnomaSumma: sh.jami_nds_bilan ?? sh.summa_bez_nds,
        // Real hujjat: «Отчетный период: с» = shartnomaning oldingi Forma 3 sanasi (oy boshi emas).
        oldingiF3Sana: f3OldingiSana(f3lar, chegara.boshi), varaqRejim: alohidaVaraq ? 'alohida' : 'bitta',
        imzo, pudratchi, zakazchik, raqam: tay.raqam,
        // Egasi 2026-11-22: tasdiqlanmagan F-2 zanjirni uzmaydi — F-3 tuziladi, xizmat varag'ida alohida ogohlantiriladi.
        ogohlantirishlar: f3TasdiqlanmaganOgoh(royxat.aktlar, new Set(yuboriladi)), qoralamaF2: f2Nomlari(xomF2),
      });
      setDiqqat(h.diqqat);
      // M-04: «с начала строительства» (shu oy bilan) shartnoma summasidan oshsa — jim o'tmaydi, egasi tasdiqlaydi. QQS bilan QQS bilan solishtiriladi.
      const oshdi = f3ShartnomadanOshdi(h.yigindi.jami.H.vsego, sh.jami_nds_bilan);
      if (oshdi != null && !(await tasdiqSora({ sarlavha: t('Shartnoma summasidan oshyapti'), tasdiqMatni: t('Baribir yaratish'),
        matn: t('Qurilish boshidan bajarilgan ish (QQS bilan) shartnoma summasidan {s} so‘mga ko‘p. Qo‘shimcha kelishuv kerak bo‘lishi mumkin. Davom etasizmi?', { s: pulMatni(oshdi) }) }))) return;
      esfManba.current = { yigindi: h.yigindi, zakazchik };
      // Server yozuvi (bitta F3: shartnoma_id, obyekt NULL, barcha tanlangan aktlar) — hujjat berilishidan OLDIN: band/begona akt bo'lsa fayl chiqmaydi.
      const kalit = `${shartnomaId}|${oy}|${yuboriladi.join(',')}`;
      if (opId.current?.kalit !== kalit) opId.current = { kalit, id: yangiOperationId() };
      setIshlayapti(t('Forma 3 yozuvi yaratilmoqda…'));
      let f3Id: number | null = null;
      try {
        const j = await forma3Yarat({ shartnomaId: sh.id, loyihaId: sh.loyiha_id, aktIds: yuboriladi, davrBoshi: chegara.boshi, davrOxiri: chegara.oxiri, raqam: tay.raqam ?? undefined, operationId: opId.current.id });
        f3Id = Number(j.forma3_id) || null;
      } catch (e) {
        const kod = `${(e as { code?: string })?.code ?? ''} ${e instanceof Error ? e.message : ''}`;
        setXato(/FORMA3_F2_TAKROR/.test(kod) ? t('Bu obyekt/oy uchun bir nechta F-2 bor (obyekt x oy = bitta F-2). Ortiqcha F-2 ni bekor qiling.') : /FORMA3_AKT_BAND/.test(kod) ? t('Tanlangan F2 aktlardan biri allaqachon boshqa Forma 3 ga kiritilgan — ro‘yxatni yangilang.')
          : /FORMA3_RAQAM_TAKROR/.test(kod) ? t('Shu shartnomada bunday raqamli F-3 bor — boshqa raqam kiriting.')
          : /FORMA3_AKT_INVALID/.test(kod) ? t('Tanlangan aktlar shartnoma/davrga mos kelmadi — ro‘yxatni yangilang.')
          : /DENIED|403/.test(kod) ? t('Forma 3 yaratish uchun ruxsat yo‘q (rahbar/buxgalter kerak).')
          : t('Forma 3 yozuvi yaratilmadi. Qayta urinib ko‘ring.'));
        if (!tasdiqlaydi && /DENIED|403/.test(kod)) { setXato(''); setRadEtildi(true); }
        void yukla(true);
        return;
      }
      const tk = await hujjatTokenBilan(
        { kompaniyaId: companyId, bytes: h.bytes, hujjat: 'F3', sabab: `Форма №3 (договор) · № ${raqamTozala(sh.raqam)} · ${oy}`, disk: { turi: 'f3', loyihaId: sh.loyiha_id ?? null, faylNomi: h.faylNomi, davr: oy, manba: f3Id ? forma3Manba({ forma3Id: f3Id, shartnomaId: sh.id, raqam: tay.raqam ?? null, shartnomaRaqam: sh.raqam, davr: chegara.oxiri }) : forma3QoralamaManba({ shartnomaId: sh.id, raqam: tay.raqam ?? null, shartnomaRaqam: sh.raqam, davr: chegara.oxiri }) } },
        () => downloadBlob(h.bytes, h.faylNomi, undefined, { turi: 'forma3', manba: f3Id ? { jadval: 't2_forma3', id: f3Id } : null }),
      );
      if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
      if (tk.xabar) toast(tk.xabar, 'ok');
      toast(xomF2.length ? t('Forma 3 qoralamasi yaratildi') : f3Id ? t('Forma 3 yaratildi (№ {id}): {n} ta F2 akt', { id: f3Id, n: yuboriladi.length }) : t('Forma 3 yaratildi'), 'ok');
      if (esfManba.current && tasdiqlaydi && !xomF2.length) setEsf({ ...esfManba.current, forma3Id: f3Id, shartnomaId: sh.id, oy });
      void yukla(); void f3Royxat();
    } catch (e) {
      setXato(e instanceof Error && e.message === 'MISSING_CERTIFIED_AMOUNT'
        ? t('Tasdiqlangan F2 manba summasi yetishmaydi. Manba hujjatni tekshiring; qiymat taxminan hisoblanmaydi.')
        : t('Forma 3 fayli tuzilmadi. Hujjat manbalari va bog‘lanishlarini tekshiring.'));
    } finally { setIshlayapti(''); }
  };

  return (
    <section className="fz-card p-4" aria-label={t('Forma 3 — shartnoma bo‘yicha')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <div>
        <h2 className="fz-card__title">{t('Forma 3 — shartnoma bo‘yicha')}</h2>
        <p className="fz-card__sub">{t('Bitta Forma 3: shartnomaning barcha obyektlari, har obyekt o‘z nakrutkasi bilan.')}</p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--space-4)' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 260 }}>
          <span className="fz-kpi__label">{t('Shartnoma')}</span>
          <select className="input" aria-label={t('Shartnoma')} value={shartnomaId ?? ''} disabled={!!ishlayapti}
            onChange={(e) => setShartnomaId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— tanlang —')}</option>
            {shartnomalar.map((s) => <option key={s.id} value={s.id}>№ {raqamTozala(s.raqam)}{s.nom ? ` — ${s.nom}` : ''}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="fz-kpi__label">{t('Oy')}</span>
          <input className="input" type="month" aria-label={t('Oy')} value={oy} disabled={!!ishlayapti} onChange={(e) => setOy(e.target.value)} />
          {oyTaklif && <span className="fz-kpi__label" data-testid="f3-oy-taklif">{oy === oyTaklif ? t('Oxirgi tasdiqlangan F2 oyi') : <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setOy(oyTaklif)}>{t('Oxirgi F2 oyi: {oy}', { oy: oyTaklif })}</button>}</span>}
        </label>
        <button type="button" className="fz-btn fz-btn--ghost" disabled={shartnomaId == null || yuklanmoqda || !!ishlayapti} onClick={() => { void yukla(); void f3Royxat(); }}>
          <RefreshCw className={yuklanmoqda ? 'animate-spin' : ''} /> {t('Yangilash')}
        </button>
      </div>

      {tanlov && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <p style={{ margin: 0, fontSize: 13 }}>
            {t('Obyektlar: {o}; tasdiqlangan F2 aktlar: {a}, shulardan boshqa Forma 3 da: {b}', { o: royxat?.obyektlar.length ?? 0, a: royxat?.aktlar.filter((a) => !f2Tasdiqlanmagan(a)).length ?? 0, b: tanlov.band.filter((a) => !f2Tasdiqlanmagan(a)).length })}
          </p>
          {tanlov.guruhlar.length === 0 && <p style={{ margin: 0 }}>{t('Bu oyda shartnoma obyektlarida tasdiqlangan F2 akt yo‘q.')}</p>}
          {tanlov.guruhlar.map((g) => (
            <fieldset key={g.obyekt_id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px' }}>
              <legend style={{ fontSize: 12, padding: '0 4px' }}>{g.nom}</legend>
              {g.aktlar.map((a) => (
                <label key={a.akt_id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, opacity: a.band ? 0.6 : 1 }}>
                  <input type="checkbox" disabled={a.band || !!ishlayapti} checked={!a.band && belgilangan.has(a.akt_id)}
                    onChange={(e) => setBelgilangan((s) => { const n = new Set(s); if (e.target.checked) n.add(a.akt_id); else n.delete(a.akt_id); return n; })} />
                  <span>{t('Ф-2 № {r}', { r: a.raqam ?? a.akt_id })} · {a.oy.slice(0, 7)}</span>
                  {f2Tasdiqlanmagan(a) && <span className="fz-chip fz-chip--warn">{t('tasdiqlanmagan')}</span>}
                  {a.band && <span className="fz-kpi__label">{t('boshqa Forma 3 da (№ {id})', { id: a.forma3_id ?? '—' })}</span>}
                </label>
              ))}
            </fieldset>
          ))}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={alohidaVaraq} disabled={!!ishlayapti} onChange={(e) => setAlohidaVaraq(e.target.checked)} />
            {t('Qo‘shimcha: har obyekt alohida varaqda (sukut — bitta varaqda hamma obyekt va jamlanma)')}
          </label>
          {yaratadi && xomF2.length > 0 && (
            <div className="fz-note fz-note--warn" data-testid="f3-qoralama-ogoh"><AlertTriangle /><span><b>{t('Qoralama: tasdiqlanmagan F‑2 asosida')}</b><br />{t('Tasdiqlanmagan: {r}. Topshirish va ESF ular tasdiqlangach ochiladi.', { r: f2Nomlari(xomF2) })}</span></div>
          )}
          {yaratadi ? <div>
            <button type="button" className="fz-btn fz-btn--primary min-h-[52px] w-full sm:w-auto" disabled={!yuboriladi.length || !!ishlayapti || sh == null} onClick={() => void yarat()}>
              <FileSpreadsheet /> {xomF2.length ? t('Forma 3 qoralamasini yaratish') : t('Forma 3 yaratish')}
            </button>
            {!yuboriladi.length && tanlov.guruhlar.length > 0 && <p className="dz-izoh mt-2" data-testid="f3-yaratish-sabab">{tanlov.tanlangan.length === 0 ? t('Bu oydagi hamma F‑2 Forma 3 ga kirgan.') : t('Kamida bitta F‑2 ni belgilang.')}</p>}
          </div> : tanlov.tanlangan.length > 0 && sh && (
            <div className="flex flex-col gap-2" data-testid="f3-yaratolmaydi">
              <p className="m-0 text-[14px]">{topshiradi ? t('Forma 3 ni buxgalter yoki direktor yaratadi. F‑2 lar tayyor, ishni unga topshiring.') : t('Forma 3 ni buxgalter yoki direktor yaratadi.')}</p>
              {topshiradi && <Forma3Topshirish key={`${sh.id}:${oy}`} asosiy kompaniyaId={companyId} d={topshiruv} shartnomaRaqam={raqamTozala(sh.raqam)} ish={{ shartnomaId: sh.id, oy, obyektId: ishObyekti, forma3Id: null }} />}
            </div>)}
        </div>
      )}
      {(yuklanmoqda || ishlayapti) && <p role="status" style={{ margin: 0 }}>{ishlayapti || t('Yuklanmoqda…')}</p>}
      {f3lar.length > 0 && (
        <div role="group" aria-label={t('Shartnomaning Forma 3 lari')} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {menyu}
          <span className="fz-kpi__label">{tasdiqlaydi ? t('Mavjud Forma 3 lar (ESF tayyorlash uchun tanlang)') : t('Shartnomaning Forma 3 lari')}</span>
          {f3lar.map((f) => { const xom = f3TasdiqlanmaganF2(f, royxat?.aktlar ?? []); return (
            <div key={f.id} {...bog(() => f3Bandlari(f, xom.length > 0), { nom: t('Forma 3 № {id}', { id: f.raqam ?? f.id }) })} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <span>{t('Forma 3 № {id}', { id: f.raqam ?? f.id })} · {f.davr_boshi.slice(0, 7)}{f.esf_holat ? ` · ESF: ${f.esf_holat}` : ''}</span>
              {xom.length > 0 && (
                <div className="fz-note fz-note--warn w-full" data-testid="f3-qoralama-belgi"><AlertTriangle /><span><b>{t('Qoralama: tasdiqlanmagan F‑2 asosida')}</b><br />{t('Tasdiqlanmagan: {r}. Topshirish va ESF ular tasdiqlangach ochiladi.', { r: f2Nomlari(xom) })}
                  {dastlabki[f.id] && <><br /><span data-testid="f3-qoralama-jami">{t('Hozirgi F‑2 lar bo‘yicha, ustamasiz: {a}. Shundan tasdiqlangani: {b}.', { a: dastlabkiPul(dastlabki[f.id].dastlabki.ustamasiz), b: dastlabkiPul(dastlabki[f.id].rasmiy.ustamasiz) })}</span></>}</span></div>
              )}
              {tasdiqlaydi && f.f2_eskirgan && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={!!ishlayapti} onClick={() => void qaytaHisobla(f)}>{t('Forma 3 ni qayta hisoblash')}</button>}
              {tasdiqlaydi && f.holat === 'qoralama' && !xom.length && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={!!ishlayapti} onClick={() => void dastlabkiOl(f)}>{t('Dastlabki (qoralama F-2 bilan)')}</button>}
              {tasdiqlaydi && !xom.length && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={!!ishlayapti || f.f2_eskirgan === true} onClick={() => void f3Och(f, 'esf')}>{t('ESF tayyorlash')}</button>}
              {yaratadi && f.holat === 'qoralama' && f.esf_holat !== 'yuborildi' && f.esf_holat !== 'qabul' && <button type="button" className="fz-btn fz-btn--ghost min-h-[44px]" disabled={!!ishlayapti} onClick={() => void f3Och(f, 'fayl')}><Download /> {t('Faylni olish')}</button>}
              {!tasdiqlaydi && f.f2_eskirgan && !xom.length && <span className="fz-chip fz-chip--warn">{t('F‑2 o‘zgargan, buxgalter qayta hisoblaydi')}</span>}
              {topshiradi && sh && f.holat === 'qoralama' && !f.esf_holat && !xom.length && (
                <Forma3Topshirish asosiy={f.davr_boshi.slice(0, 7) === oy && !yuboriladi.length} kompaniyaId={companyId} d={topshiruv} shartnomaRaqam={raqamTozala(sh.raqam)} f3Raqam={f.raqam}
                  ish={{ shartnomaId: sh.id, oy: f.davr_boshi.slice(0, 7), obyektId: ishObyekti, forma3Id: f.id }} />)}
              {dastlabki[f.id] && !xom.length && (
                <span role="status" style={{ display: 'flex', flexDirection: 'column', fontSize: 12 }}>
                  <span>{t('Rasmiy (tasdiqlangan F-2, {n} ta)', { n: dastlabki[f.id].rasmiy.soni })}: {dastlabkiPul(dastlabki[f.id].rasmiy.ustamasiz)}</span>
                  <span>{t('Dastlabki (qoralama F-2 bilan, {n} ta qoralama)', { n: dastlabki[f.id].dastlabki.qoralama_soni })}: {dastlabkiPul(dastlabki[f.id].dastlabki.ustamasiz)} · {t('saqlanmaydi')}</span>
                </span>
              )}
            </div>
          ); })}
        </div>
      )}
      {esf && sh && esf.shartnomaId === sh.id && (
        <Forma3EsfBolim key={esf.forma3Id ?? 'yangi'} kompaniyaId={companyId} boshHolat={esf.holat ?? null} boshTashqiId={esf.tashqiId ?? ''} forma3Id={esf.forma3Id} forma3Raqam={esf.raqam} oy={esf.oy} shartnoma={sh} yigindi={esf.yigindi} pudratchi={pudratchi} zakazchik={esf.zakazchik}
          qqsFoiz={esf.yigindi.obyektlar.find((o) => o.ndsFoiz != null)?.ndsFoiz ?? null} />
      )}
      {xato && <div role="alert" className="fz-note fz-note--danger"><AlertTriangle /><span>{xato}</span></div>}
      {diqqat.length > 0 && (
        <details className="fz-note fz-note--warn" style={{ display: 'block' }}>
          <summary style={{ cursor: 'pointer' }}>{t('Форма № 3 diqqatlar: {n} ta (hujjatda ham yozilgan)', { n: diqqat.length })}</summary>
          <ul style={{ margin: '6px 0 0', paddingLeft: 20, listStyle: 'disc' }}>
            {diqqat.slice(0, 12).map((d, i) => <li key={i}><b>{d.nom}</b> — {d.sabab}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
