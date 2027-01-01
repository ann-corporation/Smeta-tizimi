/**
 * ChizmaRuxsat.tsx — «Buyurtmachi tasdig'i bilan ishga ruxsat»: zanjir rasmi (uch qadam), chiqarish paneli (loyihachi),
 * belgi (pudratchi) va taqdim kartasi (Tomonlar hujjatlari: buyurtmachi ikki tugma bilan hal qiladi). Ruxsat serverda.
 */
import { useCallback, useEffect, useState } from 'react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { chizmalarOl } from '../../api/t2-loyihachi';
import { amalToplam } from '../../lib/loyihachi/chizma-ruxsat';
import { almashtirganRevizya } from '../../lib/loyihachi/chizma-davom';
import { Check, Download } from 'lucide-react';
import { t } from '../../i18n/til';
import { chizmaBuyurtmachilariOl, revizyaBekor, revizyaChiqar, revizyaChiqarBuyurtmachiga, revizyaChiqarTogridan, type Buyurtmachi, type IshgaRuxsat, type RevizyaKorinishi, type ToplamKorinishi, type BajarFn } from '../../api/t2-loyihachi';
import type { Aloqa } from '../../api/t2-tomon';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishTugma } from '../../umumiy/koruvchi/useKoruvchi';
import { ichidaOchiladimi } from '../../umumiy/koruvchi/turlar';
import { ZANJIR_QADAMLARI, buyurtmachiSukut, yetkaziladiganlar, zanjirHolati, type ZanjirHolati } from '../../lib/loyihachi/chizma-ruxsat';
import { inp, sana, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';

const faqatSana = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString('ru-RU') : '—');

/** «Ishga ruxsat: <buyurtmachi>, <sana>» — ro'yxatda va ko'ruvchi sarlavhasida bir xil matn. */
export const ruxsatMatni = (x: IshgaRuxsat) => t('Ishga ruxsat: {kim}, {sana}', { kim: x.kompaniya_nom ?? '—', sana: faqatSana(x.vaqt) });

/** Uch qadamli zanjir: hozirgi qadam ajratilgan. */
export function ZanjirRasm({ holat }: { holat: ZanjirHolati }) {
  const xato = holat.tur === 'qaytarildi';
  return (
    <ol className="flex w-full max-w-md items-stretch gap-1" aria-label={t('Tasdiq zanjiri')} data-testid="chizma-zanjir">
      {ZANJIR_QADAMLARI.map((nom, i) => {
        const tugadi = i < holat.qadam;
        const joriy = i === holat.qadam;
        const rang = joriy ? (xato ? 'border-danger bg-danger/10 text-danger font-semibold' : holat.tur === 'almashtirildi' ? 'border-border text-text-mute' : 'border-accent bg-accent/15 text-accent font-semibold')
          : tugadi ? 'border-ok/50 bg-ok/10 text-ok' : 'border-border text-text-mute';
        return (
          <li key={nom} aria-current={joriy ? 'step' : undefined} className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded border px-1 py-1.5 text-center text-[11px] leading-tight ${rang}`}>
            {tugadi && <Check size={12} aria-hidden="true" className="shrink-0" />}<span>{t(nom)}</span>
          </li>);
      })}
    </ol>
  );
}

/** Zanjir ostidagi bir jumla: kim, qachon, keyin nima. */
export function ZanjirIzoh({ z }: { z: NonNullable<RevizyaKorinishi['zanjir']> }) {
  const h = zanjirHolati(z);
  const bm = z.buyurtmachi_nom ?? '—';
  const nomlar = (Array.isArray(z.pudratchilar) ? z.pudratchilar : []).map((x) => x.nom ?? '—').join(', ');
  return (
    <div className="space-y-1">
      <ZanjirRasm holat={h} />
      <p className={h.tur === 'qaytarildi' ? 'text-danger' : 'text-text-dim'}>
        {h.tur === 'kutilmoqda' && (z.holat === 'ko_rilmoqda' ? t('{bm} ko‘rib chiqmoqda. Pudratchi faylni hali ocholmaydi: {kim}', { bm, kim: nomlar }) : t('{bm} javobi kutilmoqda. Pudratchi faylni hali ocholmaydi: {kim}', { bm, kim: nomlar }))}
        {h.tur === 'qaytarildi' && t('{bm} qaytardi: {izoh}. Pudratchiga yetmadi — yangi revizya chiqaring.', { bm, izoh: z.izoh ?? '—' })}
        {h.tur === 'almashtirildi' && t('So‘rov qaytarib olingan — pudratchiga yetmadi.')}
        {(h.tur === 'ruxsat' || h.tur === 'yetdi' || h.tur === 'korildi') && <>
          {t('Ishga ruxsat berildi: {kim}, {sana}', { kim: [bm, z.kim].filter(Boolean).join(' · '), sana: sana(z.vaqt) })}{' · '}
          {h.tur === 'korildi' ? t('Pudratchi ko‘rdi: {kim}', { kim: nomlar }) : h.tur === 'yetdi' ? t('Pudratchiga yetdi: {kim}', { kim: nomlar }) : t('Pudratchiga yetmadi (aloqa faol emas): {kim}', { kim: nomlar })}
        </>}
      </p>
    </div>
  );
}

const TOMON_ROLI: Record<string, string> = { buyurtmachi: 'Buyurtmachi', bosh_pudratchi: 'Bosh pudratchi', pudratchi: 'Pudratchi', subpudratchi: 'Subpudratchi', loyihachi: 'Loyihachi', texnadzor: 'Texnik nazorat', yetkazuvchi: 'Yetkazib beruvchi', laboratoriya: 'Laboratoriya', investor: 'Investor' };

type BmHolat = { tur: 'yuklanmoqda' } | { tur: 'yoq'; boglanmagan?: boolean } | { tur: 'xato'; matn: string } | { tur: 'bor'; royxat: Buyurtmachi[] };

/** Loyihachi: qoralama revizyani chiqarish. Buyurtmachi bo'lmasa (yoki server hali bilmasa) — avvalgi ko'rinish. */
export function ChiqarishPaneli({ kompaniyaId, toplam, r, aloqalar, matn, setMatn, band, bajar }: {
  kompaniyaId: number; toplam: ToplamKorinishi; r: RevizyaKorinishi; aloqalar: Aloqa[]; matn: string; setMatn: (v: string) => void; band: boolean;
  bajar: BajarFn;
}) {
  const [bm, setBm] = useState<BmHolat>({ tur: 'yuklanmoqda' });
  const [yoniq, setYoniq] = useState(false);
  const [tasdiqsiz, setTasdiqsiz] = useState(false);
  const [buyurtmachi, setBuyurtmachi] = useState<number | null>(null);
  const [tanlangan, setTanlangan] = useState<number[]>([toplam.aloqa_id]);
  // Obyekt ishtirokchilari (server); eski serverda yo‘q — null: ro‘yxat avvalgidek.
  const [ishtirokchi, setIshtirokchi] = useState<number[] | null>(null);
  const faol = aloqalar.filter((a) => a.holat === 'faol' && (ishtirokchi == null || ishtirokchi.includes(a.id)));
  const ol = useCallback(async () => {
    setBm({ tur: 'yuklanmoqda' });
    const x = await chizmaBuyurtmachilariOl(kompaniyaId, toplam.id);
    // Faqat «funksiya yo'q» — eski xulq. Boshqa xatoda chiqarish yopiq: aks holda tasdiq jim chetlab o'tiladi.
    if (!x.ok) { setBm(x.code === 'FUNKSIYA_YOQ' ? { tur: 'yoq' } : { tur: 'xato', matn: x.error }); return; }
    setIshtirokchi(x.natija.ishtirokchilar?.map(Number) ?? null);
    const royxat = x.natija.buyurtmachilar;
    if (!royxat.length) { setBm({ tur: 'yoq', boglanmagan: true }); return; }
    const s = buyurtmachiSukut(royxat);
    setYoniq(s.yoniq); setBuyurtmachi(s.aloqaId); setBm({ tur: 'bor', royxat });
  }, [kompaniyaId, toplam.id]);
  useEffect(() => { void ol(); }, [ol]);

  const orqali = bm.tur === 'bor' && yoniq && buyurtmachi != null;
  const buyurtmachilar = bm.tur === 'bor' ? bm.royxat : [];
  const qabulQiluvchilar = yetkaziladiganlar(tanlangan, buyurtmachilar, orqali);
  const nomzodlar = orqali ? faol.filter((a) => !buyurtmachilar.some((x) => x.aloqa_id === a.id)) : faol;
  // Buyurtmachi bog'lanmagan: bitta bosishda pudratchiga ketmaydi — loyihachi ongli tasdiqlaydi.
  const boglanmagan = bm.tur === 'yoq' && bm.boglanmagan === true;
  const tayyor = (bm.tur === 'yoq' && (!boglanmagan || tasdiqsiz)) || bm.tur === 'bor';
  const qabulNomlari = faol.filter((a) => qabulQiluvchilar.includes(a.id)).map((a) => a.qarshi_nom).join(', ');
  // Buyurtmachi bor va tugma o'chiq - ongli «to'g'ridan»: bayroqsiz chaqiruvni server o'zi buyurtmachiga buradi.
  const chiqar = () => bajar(
    orqali ? () => revizyaChiqarBuyurtmachiga(kompaniyaId, r.id, buyurtmachi!, qabulQiluvchilar, matn)
      : () => (bm.tur === 'bor' && !yoniq ? revizyaChiqarTogridan : revizyaChiqar)(kompaniyaId, r.id, qabulQiluvchilar, matn),
    orqali ? t('Buyurtmachiga yuborildi — ruxsatdan keyin pudratchiga yetadi') : t('Revizya chiqarildi — pudratchi va texnadzor xabar oladi'));

  return (
    <div className="space-y-2 rounded border border-dashed border-border p-2">
      {bm.tur === 'xato' && <p role="alert" className="text-danger">{t('Buyurtmachi ro‘yxati olinmadi')}: {bm.matn} <button type="button" className="underline" onClick={() => void ol()}>{t('Qayta urinish')}</button></p>}
      {boglanmagan && (
        <div role="alert" className="space-y-1 rounded border border-warn px-2 py-1 text-warn">
          <p className="font-semibold">{t('Bu obyektga buyurtmachi bog‘lanmagan — chizma tasdiqsiz to‘g‘ridan pudratchiga boradi.')}</p>
          <a className="underline" href="/admin/aloqalar">{t('Buyurtmachini bog‘lash')}</a>
          <label className="flex cursor-pointer items-center gap-2 py-1 text-text"><input type="checkbox" className="h-4 w-4" checked={tasdiqsiz} onChange={(e) => setTasdiqsiz(e.target.checked)} />{t('Buyurtmachi tasdig‘isiz chiqarishga roziman')}</label>
        </div>)}
      {bm.tur === 'bor' && (
        <div className="space-y-1">
          <label className="inline-flex cursor-pointer items-center gap-2 py-1 font-semibold">
            <input type="checkbox" role="switch" className="h-4 w-4" checked={yoniq} onChange={(e) => setYoniq(e.target.checked)} />{t('Buyurtmachi tasdig‘i bilan')}</label>
          {orqali && (buyurtmachilar.length > 1
            ? <select aria-label={t('Buyurtmachi')} className={`${inp} block`} value={buyurtmachi ?? ''} onChange={(e) => setBuyurtmachi(Number(e.target.value))}>
                {buyurtmachilar.map((x) => <option key={x.aloqa_id} value={x.aloqa_id}>{x.nom}</option>)}</select>
            : <p className="text-text-dim">{t('Buyurtmachi')}: <b>{buyurtmachilar[0]?.nom}</b></p>)}
          {orqali && <ZanjirRasm holat={{ qadam: 0, tur: 'kutilmoqda' }} />}
          {!yoniq && <p role="status" className="text-warn">{t('Diqqat: chizma buyurtmachi tasdig‘isiz pudratchiga boradi (kim yuborgani yoziladi).')}</p>}
        </div>)}
      <div className="font-semibold">{orqali ? t('Ruxsatdan keyin kimga yetkaziladi') : t('Kimga chiqariladi')}</div>
      <div className="flex flex-wrap gap-3">{nomzodlar.map((a) => (
        <label key={a.id} className="inline-flex items-center gap-1"><input type="checkbox" checked={tanlangan.includes(a.id)}
          onChange={(e) => setTanlangan((s) => e.target.checked ? [...new Set([...s, a.id])] : s.filter((x) => x !== a.id))} />{a.qarshi_nom} ({t(TOMON_ROLI[a.qarshi_rol] ?? a.qarshi_rol)})</label>))}</div>
      {qabulNomlari && <p data-testid="chiqarish-xulosa">{orqali ? t('rev. {n}: avval buyurtmachi tasdiqlaydi, keyin boradi: {kim}', { n: r.revizya, kim: qabulNomlari }) : t('rev. {n} darhol boradi: {kim}', { n: r.revizya, kim: qabulNomlari })}</p>}
      <textarea className={`${inp} block h-12 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Yuboruvchi izohi (ixtiyoriy)')} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={tugmaAsosiy} disabled={band || !tayyor || r.document_id == null || qabulQiluvchilar.length === 0}
          title={r.document_id == null ? t('Avval chizma faylini yuklang') : undefined}
          onClick={() => void chiqar()}>{orqali ? t('Buyurtmachiga yuborish') : t('Ishga chiqarish')}</button>
        <button type="button" className={tugma} disabled={band || matn.trim().length < 3} onClick={() => void bajar(() => revizyaBekor(kompaniyaId, r.id, matn), t('Revizya bekor qilindi'))}>{t('Bekor qilish (sabab yozing)')}</button>
      </div>
    </div>
  );
}

type Nusxa = {
  document_id?: unknown; fayl?: unknown; marka?: unknown; varaq?: unknown; revizya?: unknown; ozgarish_izohi?: unknown; taasir_izoh?: unknown;
  ruxsat_kerak?: unknown; ishga_ruxsat?: IshgaRuxsat | null;
};

/** Shu fayl keyingi revizya bilan almashtirilganmi (amaldagi raqam). Reyestr o'qilmasa — belgi yo'q (taxmin qilinmaydi). */
function useAlmashtirgan(docId: number | null): number | null {
  const kompaniyaId = useKompaniya().joriy?.id ?? null;
  const [rev, setRev] = useState<number | null>(null);
  useEffect(() => {
    let bekor = false;
    setRev(null);
    if (kompaniyaId == null || docId == null) return;
    void (async () => {
      try {
        const x = await chizmalarOl(kompaniyaId, null);
        if (bekor || !x.ok) return;
        for (const toplam of x.natija.toplamlar) {
          const r = toplam.revizyalar.find((q) => q.document_id === docId);
          if (r) { setRev(almashtirganRevizya(amalToplam(toplam)).get(r.id) ?? null); return; }
        }
      } catch { /* belgi shunchaki chiqmaydi */ }
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, docId]);
  return rev;
}

/** «Tomonlar hujjatlari» dagi chizma taqdimi: fayl ichida ochiladi; ruxsat so'ralgan bo'lsa — ikki katta tugma. */
export function ChizmaTaqdimKorinish({ snapshot, holat, qarorMumkin, band, izoh, setIzoh, onQaror }: {
  snapshot: Record<string, unknown>; holat: string; qarorMumkin: boolean; band: boolean; izoh: string; setIzoh: (v: string) => void;
  onQaror: (q: 'qabul' | 'tuzatish') => void;
}) {
  const s = (snapshot ?? {}) as Nusxa;
  const docId = Number(s.document_id) > 0 ? Number(s.document_id) : null;
  const fayl = typeof s.fayl === 'string' ? s.fayl : '';
  const kerak = s.ruxsat_kerak === true;
  const ruxsat = s.ishga_ruxsat ?? null;
  const url = docId != null ? hujjatYuklabOlishUrl(docId) : null;
  const amaldagi = useAlmashtirgan(docId);
  const eskirgan = amaldagi != null ? t('ESKIRGAN — amaldagisi rev. {rev}', { rev: amaldagi }) : null;
  return (
    <section className="space-y-2 rounded-lg border border-border p-3 text-sm" data-testid="chizma-taqdim">
      <div className="font-semibold">{[s.marka, s.varaq].filter(Boolean).join('-')} · rev. {String(s.revizya ?? '')}</div>
      {kerak && <ZanjirRasm holat={{ qadam: holat === 'qabul' ? 2 : 0, tur: holat === 'tuzatish' || holat === 'rad' ? 'qaytarildi' : holat === 'qaytarilgan' ? 'almashtirildi' : holat === 'qabul' ? 'yetdi' : 'kutilmoqda' }} />}
      {eskirgan && <p role="status" className="rounded border border-danger bg-danger/10 px-2 py-1 font-semibold text-danger">{eskirgan}</p>}
      {ruxsat && <p className="font-semibold text-ok">✓ {ruxsatMatni(ruxsat)}</p>}
      {typeof s.ozgarish_izohi === 'string' && s.ozgarish_izohi && <p className="whitespace-pre-wrap"><b>{t('Nima o‘zgardi')}:</b> {s.ozgarish_izohi}</p>}
      {typeof s.taasir_izoh === 'string' && s.taasir_izoh && <p className="whitespace-pre-wrap"><b>{t('Smetaga ta’siri')}:</b> {s.taasir_izoh}</p>}
      {url && <div className="flex flex-wrap items-center gap-2">
        <KorishTugma url={url} nom={fayl} kalit={`doc:${docId}`} belgi={eskirgan ?? (ruxsat ? ruxsatMatni(ruxsat) : null)} className="fz-btn fz-btn--primary" matnli />
        <a className="fz-btn" href={url} download={fayl || undefined}><Download size={14} /> {ichidaOchiladimi(fayl) ? t('Yuklab olish') : fayl || t('Yuklab olish')}</a>
      </div>}
      {kerak && qarorMumkin && (
        <div className="space-y-2">
          <textarea className={`${inp} block h-16 w-full`} value={izoh} onChange={(e) => setIzoh(e.target.value)} placeholder={t('Izoh (tuzatishga qaytarish uchun majburiy)')} />
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className="fz-btn fz-btn--primary min-h-12 justify-center text-base" disabled={band} onClick={() => onQaror('qabul')}>{t('Ishga ruxsat')}</button>
            <button type="button" className="fz-btn min-h-12 justify-center text-base" disabled={band} onClick={() => onQaror('tuzatish')}>{t('Tuzatishga qaytarish')}</button>
          </div>
        </div>)}
    </section>
  );
}
