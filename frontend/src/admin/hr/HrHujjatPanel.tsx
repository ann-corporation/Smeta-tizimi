/**
 * HrHujjatPanel.tsx — kadr hujjatlari (buyruqlar, mehnat shartnomasi, shaxsiy karta) xodim kartasi ichida + tabel chop etish tugmasi.
 * Mavjud HR ma'lumotidan to'ladi (xodim kartasi, kompaniya profili, HR sozlamasi); har maydonning manbasi ko'rinadi va o'zgartirish mumkin.
 * Yetishmagan maydon «to‘ldirilmagan» deb belgilanadi, hujjat bo'sh chiziqlar bilan baribir chiqadi. Matn rus tilida; yurist tekshiruvi kerak.
 * Maosh raqami faqat HR da maosh ko'rish ruxsati bo'lganda (maosh_yopiq emas) hujjatga kiradi; PII — pii_yopiq emas bo'lganda.
 */
import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileText } from 'lucide-react';
import { HrKorish } from './HrKorish';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { Tanlov } from '../../umumiy/ui/Tanlov';
import { KASB_MANBA } from '../../lib/tanlov/manba';
import { hrOyOl, type HrOy, type HrTatil, type HrXodim, type HrXodimlarJavob } from '../../api/t2-hr';
import { imzoProfilOl } from '../../api/hujjat-imzo-manba';
import type { KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { davrManbasi, type NashrManba } from '../../lib/imzo/nashr';
import { oyKaliti } from '../../lib/hr/hisob';
import {
  HR_BUYRUQ_TURLARI, HR_HUJJAT_NOMI, HR_HUJJAT_TOKEN, MANBA_NOMI, kirishYasa, yetishmaydi,
  type HrHujjatTuri, type KadrKirish, type KadrQolda, type QKalit,
} from '../../lib/hr/hujjat/kirish';
import { oxirgiRaqam, qoldaOl, qoldaYoz, raqamniEslab } from '../../lib/hr/hujjat/xotira';

type MaydonTuri = 'matn' | 'sana';
type MaydonSoz = { k: QKalit; nom: string; tur?: MaydonTuri };
export type BuyruqTuri = Exclude<HrHujjatTuri, 'tabel'>;

const BUYRUQ_UMUMIY: MaydonSoz[] = [{ k: 'raqam', nom: 'Hujjat raqami' }, { k: 'sana', nom: 'Hujjat sanasi', tur: 'sana' }];
const IMZO: MaydonSoz[] = [{ k: 'rahbar', nom: 'Rahbar (F.I.O.)' }, { k: 'rahbarLavozim', nom: 'Rahbar lavozimi' }];
const MAYDONLAR: Record<BuyruqTuri, MaydonSoz[]> = {
  qabul_buyruq: [...BUYRUQ_UMUMIY, { k: 'lavozim', nom: 'Lavozim' }, { k: 'bolim', nom: 'Bo‘linma' }, { k: 'obyekt', nom: 'Ish joyi (obyekt)' }, { k: 'qabulSana', nom: 'Qabul sanasi', tur: 'sana' }, { k: 'asos', nom: 'Asos: mehnat shartnomasi (raqam, sana)' }, ...IMZO],
  bosh_buyruq: [...BUYRUQ_UMUMIY, { k: 'lavozim', nom: 'Lavozim' }, { k: 'boshSana', nom: 'Ishdan bo‘shash sanasi', tur: 'sana' }, { k: 'asos', nom: 'Asos (bo‘shatish sababi)' }, ...IMZO],
  tatil_buyruq: [...BUYRUQ_UMUMIY, { k: 'lavozim', nom: 'Lavozim' }, { k: 'tatilTuri', nom: 'Ta’til turi' }, { k: 'tatilDan', nom: 'Ta’til boshlanishi', tur: 'sana' }, { k: 'tatilGacha', nom: 'Ta’til tugashi', tur: 'sana' }, { k: 'asos', nom: 'Asos (masalan, xodim arizasi)' }, ...IMZO],
  mehnat_shartnoma: [{ k: 'lavozim', nom: 'Lavozim' }, { k: 'bolim', nom: 'Bo‘linma' }, { k: 'obyekt', nom: 'Ish joyi (obyekt)' }, { k: 'qabulSana', nom: 'Ish boshlanish sanasi', tur: 'sana' }, { k: 'muddat', nom: 'Shartnoma muddati' }, { k: 'sinov', nom: 'Sinov muddati (ixtiyoriy)' }, ...IMZO],
  shaxsiy_karta: [{ k: 'lavozim', nom: 'Lavozim' }, { k: 'bolim', nom: 'Bo‘linma' }, { k: 'obyekt', nom: 'Ish joyi (obyekt)' }, { k: 'qabulSana', nom: 'Qabul sanasi', tur: 'sana' }, { k: 'boshSana', nom: 'Ishdan bo‘shash sanasi', tur: 'sana' }],
};
/** Buyruqning QR kuzatadigan yozuvi. Ta'til buyrug'i alohida: tatil rejasidan tanlangan yozuv sanalari o'zgarmagan bo'lsagina bog'lanadi (qo'lda yozilgan sana - QR «holati noma'lum»). */
const KADR_MANBA: Partial<Record<HrHujjatTuri, 'hr_qabul' | 'hr_boshash' | 'hr_shartnoma' | 'hr_karta'>> = { qabul_buyruq: 'hr_qabul', bosh_buyruq: 'hr_boshash', mehnat_shartnoma: 'hr_shartnoma', shaxsiy_karta: 'hr_karta' };
const TATIL_NOMI: Record<HrTatil['tur'], string> = { otpusk: 'отпуск', otgul: 'отгул', kasal: 'больничный' };
const ombor = () => (typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage);

const Yetmaydi = () => <span className="ml-1 rounded bg-danger/15 px-1 text-[11px] font-normal text-danger" data-testid="toldirilmagan">{t('to‘ldirilmagan')}</span>;

/** Hujjat berish: token kaliti belgilangan bo'lsa — token bilan; belgilanmagan bo'lsa — yuklab berilmaydi (yangi kalit o'ylab topilmaydi). */
export async function hujjatBer(p: { kid: number; tur: HrHujjatTuri; bytes: Uint8Array; faylNomi: string; sabab: string; /** QR qaysi yozuvga bog'lanadi; xodim ismi nashr nomiga yozilmaydi. */ manba?: NashrManba | null }): Promise<boolean> {
  const kalit = HR_HUJJAT_TOKEN[p.tur];
  if (!kalit) { toast(t('Bu hujjat narxi hali belgilanmagan: yuklab olish yopiq, bepul ko‘rish ochiq.'), 'warn'); return false; }
  const r = await hujjatTokenBilan({ kompaniyaId: p.kid, bytes: p.bytes, hujjat: kalit, sabab: p.sabab }, () => downloadBlob(p.bytes, p.faylNomi, undefined, p.tur === 'tabel' ? { turi: 'tabel', manba: p.manba } : { turi: 'kadr_hujjati', atama: HR_HUJJAT_NOMI[p.tur], manba: p.manba }));
  toast(r.ok ? (r.xabar || t('Hujjat tayyor')) : r.xabar, r.ok ? 'ok' : 'danger');
  return r.ok;
}

/** `boshTur` — birinchi ekrandagi eslatmadan kelganda panel shu hujjat bilan ochiq turadi. */
export function HrHujjatPanel({ kid, xodim, d, boshTur }: { kid: number; xodim: HrXodim; d: HrXodimlarJavob; boshTur?: BuyruqTuri }) {
  const [ochiq, setOchiq] = useState(!!boshTur);
  const [tur, setTur] = useState<BuyruqTuri>(boshTur ?? 'qabul_buyruq');
  const [profil, setProfil] = useState<KompaniyaProfil | null>(null);
  const [ozgar, setOzgar] = useState<KadrQolda>({});
  const [band, setBand] = useState(false);
  const [tatil, setTatil] = useState<HrTatil | null>(null);
  const bugun = useMemo(() => bugunToshkent(), []);

  useEffect(() => { if (!ochiq) return; let bekor = false; void imzoProfilOl(kid).then((p) => { if (!bekor) setProfil(p); }); return () => { bekor = true; }; }, [kid, ochiq]);
  useEffect(() => { setOzgar(qoldaOl(ombor(), kid, xodim.kadr_id, tur)); setTatil(null); }, [kid, xodim.kadr_id, tur]);

  const kirish: KadrKirish = useMemo(() => kirishYasa({
    xodim, kompaniya: profil, kunSoat: d.sozlama?.kun_soat ?? null, bugun, qolda: ozgar,
    ruxsat: { maosh: !d.maosh_yopiq, pii: !d.pii_yopiq },
  }), [xodim, profil, d.sozlama, d.maosh_yopiq, d.pii_yopiq, bugun, ozgar]);
  const yet = useMemo(() => yetishmaydi(tur, kirish), [tur, kirish]);
  const yetKalit = new Set(yet.map((y) => y.kalit));
  const taklifRaqam = tur !== 'mehnat_shartnoma' && tur !== 'shaxsiy_karta' ? oxirgiRaqam(ombor(), kid, tur) : null;

  const ozgart = (k: QKalit, qiymat: string) => setOzgar((o) => { const n = { ...o, [k]: qiymat }; qoldaYoz(ombor(), kid, xodim.kadr_id, tur, n); return n; });
  const yuklash = async () => {
    setBand(true);
    try {
      const { hujjatYoz } = await import('../../lib/hr/hujjat/yoz');
      const r = hujjatYoz(tur, kirish);
      const ok = await hujjatBer({ kid, tur, bytes: r.bytes, faylNomi: r.faylNomi, sabab: `${HR_HUJJAT_NOMI[tur]} · ${xodim.ism}`, manba: KADR_MANBA[tur] ? { jadval: KADR_MANBA[tur], id: xodim.kadr_id }
        : tur === 'tatil_buyruq' && tatil && kirish.tatilDan.v === tatil.dan && kirish.tatilGacha.v === tatil.gacha && kirish.tatilTuri.v === TATIL_NOMI[tatil.tur] ? { jadval: 't2_hr_tatil', id: tatil.id } : null });
      if (ok) raqamniEslab(ombor(), kid, tur, kirish.raqam.v);
    } catch { toast(t('Excel fayli tuzilmadi. Qayta urinib ko‘ring.'), 'danger'); } finally { setBand(false); }
  };
  const tokenYopiq = HR_HUJJAT_TOKEN[tur] == null;
  /* Bepul ko'rinish (namuna). To'plamda: umumiy maydonlar (rahbar, lavozim, sanalar) bir marta kiritiladi, har hujjatning o'z yozuvi ustun. */
  const [korinish, setKorinish] = useState<{ tur: BuyruqTuri; bytes: Uint8Array } | null>(null);
  const korish = async (k: BuyruqTuri) => {
    try {
      const { hujjatYoz } = await import('../../lib/hr/hujjat/yoz');
      const umumiy: KadrQolda = { ...ozgar };
      if (k !== tur) { delete umumiy.raqam; delete umumiy.asos; }
      const x = k === tur ? kirish : kirishYasa({ xodim, kompaniya: profil, kunSoat: d.sozlama?.kun_soat ?? null, bugun, qolda: { ...umumiy, ...qoldaOl(ombor(), kid, xodim.kadr_id, k) }, ruxsat: { maosh: !d.maosh_yopiq, pii: !d.pii_yopiq } });
      setKorinish({ tur: k, bytes: hujjatYoz(k, x).bytes });
    } catch { toast(t('Hujjatni ko‘rsatib bo‘lmadi.'), 'danger'); }
  };

  return (
    <section className="mt-3 rounded-md border border-border bg-surface p-3" aria-label={t('Kadr hujjatlari')} data-testid="hr-hujjat-panel">
      <button type="button" className="fz-btn" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}><FileText size={14} /> {t('Kadr hujjatlari')}</button>
      {ochiq && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-[12px] text-text-mute">{t('Hujjat xodimning SAQLANGAN ma’lumotidan tuziladi (formadagi saqlanmagan o‘zgarishlar kirmaydi). Matn rus tilida; ishlatishdan oldin yurist tekshirsin.')}</p>
          <label className="flex max-w-sm flex-col gap-1 text-[12px] text-text-mute">{t('Hujjat turi')}
            <select className="input h-8 px-2 text-[13px]" value={tur} onChange={(e) => setTur(e.target.value as BuyruqTuri)}>
              {HR_BUYRUQ_TURLARI.map((k) => <option key={k} value={k}>{t(HR_HUJJAT_NOMI[k])}</option>)}</select></label>
          {tokenYopiq && <p className="fz-note fz-note--warn m-0 text-[13px]" role="status" data-testid="hr-narx-yoq">{t('Bu hujjat narxi hali belgilanmagan, shuning uchun faylini yuklab olish yopiq. To‘ldirish va «Bepul ko‘rish» hozir ham ishlaydi; narx belgilangach yuklash o‘zi ochiladi.')}</p>}
          {tur === 'tatil_buyruq' && <TatilTanlov kid={kid} kadrId={xodim.kadr_id} qollash={(x) => { setTatil(x); ozgart('tatilTuri', TATIL_NOMI[x.tur]); ozgart('tatilDan', x.dan); ozgart('tatilGacha', x.gacha); }} />}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MAYDONLAR[tur].map((m) => {
              const q = kirish[m.k as keyof KadrKirish] as { v: string | null; m: keyof typeof MANBA_NOMI | null };
              const qiymat = ozgar[m.k] ?? q.v ?? '';
              if (m.k === 'rahbarLavozim') {
                // Rahbar lavozimi: to'liq ro'yxat (qidiruvli) yoki erkin matn; rasmiy hujjat uchun ruscha nom saqlanadi. Xodim lavozimi (xodim kartasidan to'lgan) oddiy maydon bo'lib qoladi.
                return (
                  <div key={m.k} className="flex flex-col gap-1 text-[12px] text-text-mute"><span>{t(m.nom)}{yetKalit.has(m.k) && <Yetmaydi />}</span>
                    <Tanlov manba={KASB_MANBA} qiymat={qiymat} xotira="kasb" yorliq={t(m.nom)} placeholder={t('Lavozim yoki kasbni yozib qidiring…')} boshqaRuxsat
                      onTanla={(kod, b) => ozgart(m.k, b ? b.ru : kod)} />
                    {q.v && q.m && <span className="text-[11px]" data-testid={`manba-${m.k}`}>{t(MANBA_NOMI[q.m])} · {t('o‘zgartirish mumkin')}</span>}
                  </div>
                );
              }
              return (
                <label key={m.k} className="flex flex-col gap-1 text-[12px] text-text-mute">{t(m.nom)}{yetKalit.has(m.k) && <Yetmaydi />}
                  <input className="input h-8 px-2 text-[13px]" type={m.tur === 'sana' ? 'date' : 'text'} value={qiymat} onChange={(e) => ozgart(m.k, e.target.value)} />
                  {q.v && q.m && <span className="text-[11px]" data-testid={`manba-${m.k}`}>{t(MANBA_NOMI[q.m])} · {t('o‘zgartirish mumkin')}</span>}
                  {m.k === 'raqam' && taklifRaqam && !qiymat && <button type="button" className="fz-btn fz-btn--ghost self-start" onClick={() => ozgart('raqam', taklifRaqam)}>{t('Oxirgi raqam: {n} — qo‘llash', { n: taklifRaqam })}</button>}
                </label>
              );
            })}
          </div>
          {d.maosh_yopiq && (tur === 'qabul_buyruq' || tur === 'mehnat_shartnoma' || tur === 'shaxsiy_karta') && <p className="text-[12px] text-text-mute">{t('Maosh bazasi sizga yopiq: hujjatda maosh raqami bo‘lmaydi.')}</p>}
          {d.pii_yopiq && (tur === 'mehnat_shartnoma' || tur === 'shaxsiy_karta') && <p className="text-[12px] text-text-mute">{t('Shaxsiy ma’lumotlar (PINFL, pasport, telefon) sizga yopiq: hujjatda ular bo‘sh qoladi.')}</p>}
          {yet.length > 0 && (
            <div className="text-[12px] text-warn" data-testid="hujjat-yetishmaydi"><b>{t('To‘ldirilmagan')} ({yet.length}):</b>
              <ul className="list-disc pl-5">{yet.map((y) => <li key={y.kalit}>{y.nom} — {y.sabab}</li>)}</ul>
              <span className="text-text-mute">{t('Hujjat baribir chiqadi: bo‘sh joylar chiziq bilan qoladi.')}</span></div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="fz-btn min-h-11" onClick={() => void korish(tur)}><Eye size={14} /> {t('Bepul ko‘rish (namuna)')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={band || tokenYopiq} onClick={() => void yuklash()}><Download size={14} /> {t('Excel hujjatni yuklash')}</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-mute" data-testid="ishga-olish">
            <span>{t('Ishga olish to‘plami')}:</span>
            {(['qabul_buyruq', 'mehnat_shartnoma', 'shaxsiy_karta'] as const).map((k) => <button key={k} type="button" className="fz-btn fz-btn--sm" onClick={() => void korish(k)}>{t(HR_HUJJAT_NOMI[k])}</button>)}
          </div>
          {korinish && <HrKorish bytes={korinish.bytes} sarlavha={`${t(HR_HUJJAT_NOMI[korinish.tur])} · ${t('namuna')}`} onClose={() => setKorinish(null)} />}
        </div>
      )}
    </section>
  );
}

/** Tatil rejasidan tanlash (tanlangan oy): xodimning rejalashtirilgan otpusk/otgul yozuvlari. */
function TatilTanlov({ kid, kadrId, qollash }: { kid: number; kadrId: number; qollash: (x: HrTatil) => void }) {
  const [oy, setOy] = useState(() => oyKaliti(new Date()));
  const [royxat, setRoyxat] = useState<HrTatil[] | null>(null);
  const [xato, setXato] = useState('');
  useEffect(() => {
    let bekor = false; setRoyxat(null); setXato('');
    void hrOyOl(kid, oy).then((r) => {
      if (bekor) return;
      if ((r as { ok?: boolean }).ok === false || !Array.isArray((r as HrOy).tatillar)) { setXato((r as { error?: string }).error ?? 'HR javobi to‘liq emas.'); return; }
      setRoyxat((r as HrOy).tatillar.filter((x) => x.kadr_id === kadrId && x.holat !== 'bekor' && x.tur !== 'kasal'));
    });
    return () => { bekor = true; };
  }, [kid, oy, kadrId]);
  return (
    <div className="rounded border border-border p-2 text-[12px]" data-testid="tatil-tanlov">
      <label className="flex items-center gap-2 text-text-mute">{t('Tatil rejasidan olish — oy')}
        <input type="month" className="input h-8 px-2 text-[13px]" value={oy} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) setOy(e.target.value); }} aria-label={t('Oy')} /></label>
      {xato && <p className="mt-1 text-danger">{xato}</p>}
      {royxat && royxat.length === 0 && <p className="mt-1 text-text-mute">{t('Bu oyda bu xodim uchun tatil rejasi yo‘q — sanalarni qo‘lda yozing.')}</p>}
      {royxat && royxat.map((x) => (
        <button key={x.id} type="button" className="fz-btn mt-1 mr-1" onClick={() => qollash(x)}>{x.dan} — {x.gacha} · {t(x.tur === 'otpusk' ? 'Otpusk' : 'Otgul')}{x.holat === 'reja' ? ` (${t('reja')})` : ''}</button>))}
    </div>
  );
}

/** Tabelni rasmiy hujjat sifatida chiqarish (ekrandagi tabel bilan bir xil ma'lumot). */
export function TabelHujjatTugma({ kid, oy, d, o }: { kid: number; oy: string; d: HrXodimlarJavob; o: HrOy }) {
  const [band, setBand] = useState(false);
  const chiqar = async () => {
    setBand(true);
    try {
      const [{ tabelYoz }, profil] = await Promise.all([import('../../lib/hr/hujjat/yoz'), imzoProfilOl(kid)]);
      const x = tabelYoz({
        kompaniyaNom: profil?.toliq_nom?.trim() || profil?.nom?.trim() || null, rahbar: profil?.rahbar?.trim() || null, rahbarLavozim: profil?.rahbar_lavozimi?.trim() || null,
        oy, kunlar: o.kunlar, xodimlar: d.xodimlar.filter((e) => e.hr_bor).map((e) => ({ kadr_id: e.kadr_id, ism: e.ism, lavozim: e.lavozim })), tabel: o.tabel,
      });
      await hujjatBer({ kid, tur: 'tabel', bytes: x.bytes, faylNomi: x.faylNomi, sabab: `${HR_HUJJAT_NOMI.tabel} · ${oy}`, manba: davrManbasi('hr_tabel', kid, oy) });
    } catch { toast(t('Excel fayli tuzilmadi. Qayta urinib ko‘ring.'), 'danger'); } finally { setBand(false); }
  };
  return <button type="button" className="fz-btn" disabled={band} onClick={() => void chiqar()}><Download size={14} /> {t('Rasmiy tabel (Excel)')}</button>;
}
