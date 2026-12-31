/**
 * maydon-yozuv.tsx — «Qurilish maydoni» KIRITISH shakllari (migratsiya 20270212014100): prorab, master, brigadir uchun, pulsiz.
 *   Bugun:   to'xtalish (sabab — bir bosish, javobgar sababdan), master talabnomasi (ish -> material -> miqdor), buyurtmachiga kunlik hisobot.
 *   Brigada: obyekt tabeli brigada bo'yicha (ma'lum soat oldindan to'ladi, manbasi bilan), brigada tarkibi, naryad qabul imzosi.
 * Server yangilanmagan (FUNKSIYA_YOQ) bo'lsa — shakllar o'chiq, sababi ekranda. 390 px da bir qo'l: tugmalar ≥ 44 px, bir ustun.
 * Tabel, to'xtalish va talabnoma aloqa bo'lmasa telefonda qoladi va keyin o'zi ketadi (lib/quruvchi/maydon-navbat.ts); operation_id qayta yuborishni
 * xavfsiz qiladi. Imzo, brigada tarkibi va kunlik hisobot navbatga QO'YILMAYDI: ular serverdagi yangi holatga bog'liq.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '../../i18n/til';
import {
  brigadaAzo, brigadaSaqla, brigadalarOl, davomatOl, funksiyaYoqmi, hisobotOl, hisobotlarOl, ishResurslariOl, ishlarOl, kodMatni,
  hisobotYubor, kunlikHisobotYoz, naryadImzola, naryadImzolariOl, type ImzoNaryad, type ImzoOrni, prostoyBekor, prostoyOl, talabnomalarOl,
  type HisobotQisqa, type MaydonNatija,
} from '../../api/t2-maydon';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { xabarVaqti } from '../darvoza/HseXabarlar';
import { keshOqi, keshYoz } from '../../lib/usta/navbat';
import { maydonYoz, tabelAsosi } from '../../lib/quruvchi/maydon-navbat';
import { naryadlarOl } from '../../api/t2-naryad';
import { faktOl } from '../../api/t2-ish-jurnali';
import { texnikaMalumotOl } from '../../api/t2-texnika-hujjat';
import { fotoRoyxatOl } from '../../api/t2-foto-dalil';
import {
  IMZOLANADIGAN_HOLATLAR, JAVOBGARLAR, JAVOBGAR_NOMI, KELMASLIK_NOMI, KELMASLIK_SABABLARI, PROSTOY_SABABLARI, PROSTOY_SABAB_NOMI,
  naryadImzolari, prostoyXulosa, sukutJavobgar, tabelQoralama, tabelXulosa, tabelYuk, talabTaklif,
  type Javobgar, type KelmaslikSabab, type MBrigada, type MDavomat, type MImzo, type MIsh, type MKadr, type MMaterial, type MProstoy, type MResurs, type ProstoySabab, type TabelQator,
} from '../../lib/quruvchi/maydon';
import { hisobotXulosa, kunlikBolimlar, type KunlikHisobot } from '../../lib/quruvchi/kunlik-hisobot';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { texnikaKunlik } from '../../lib/quruvchi/texnika-kunlik';
import { kunQosh } from '../../lib/quruvchi/umumiy';
import { HUJJAT_TURLARI } from '../../lib/hujjat-dvigatel/reestr';
import type { NaryadQisqa } from '../../lib/naryad';
import type { FaktYozuv, Manba } from '../../lib/ish-jurnali/yigish';

const tugma = 'fz-btn min-h-[44px]';
const kichik = 'fz-btn fz-btn--sm min-h-[40px]';
const inp = 'fz-input min-h-[44px] w-full';
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const son = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : NF.format(x));
const raqammi = (s: string) => /^\d{1,2}([.,]\d{1,2})?$/.test(s.trim());
const songa = (s: string) => Number(s.trim().replace(',', '.'));
const musbat = (n: number) => Number.isFinite(n) && n > 0;

function Qism({ sarlavha, manba, children, testId }: { sarlavha: string; manba: string; children: ReactNode; testId?: string }) {
  return (
    <section className="rounded-md border border-border p-3" aria-label={t(sarlavha)} data-testid={testId}>
      <h3 className="mb-2 text-[14px] font-semibold">{t(sarlavha)}</h3>
      {children}
      <div className="mt-2 text-[11px] text-text-mute">{t('Manba')}: {t(manba)}</div>
    </section>
  );
}
/** Server yangilanmagan: aniq sabab, shakl ko'rsatilmaydi. */
export const ServerYangilanmagan = () => (
  <div className="rounded-md border border-warn p-3 text-[13px] text-warn" role="status" data-testid="maydon-server-yoq">
    <b>{t('Server hali yangilanmagan')}</b> — {t('brigada tabeli, to‘xtalish, talabnoma, imzo va kunlik hisobot yozuvlari bazada hali yoqilmagan. Administrator migratsiyani qo‘llagach shu yerda ishlaydi; hozirgi ko‘rinishlar avvalgidek ishlayveradi.')}
  </div>
);
const Xabar = ({ x }: { x: { tur: 'ok' | 'xato'; matn: string } | null }) => (x ? <div className={`mt-2 text-[13px] ${x.tur === 'ok' ? 'text-ok' : 'text-danger'}`} role={x.tur === 'ok' ? 'status' : 'alert'}>{x.matn}</div> : null);
type XabarT = { tur: 'ok' | 'xato'; matn: string } | null;
const xatoXabar = (r: { ok: boolean; code?: string }): XabarT => ({ tur: 'xato', matn: t(kodMatni(r.code)) });

const NAVBATDA: XabarT = { tur: 'ok', matn: 'Telefonda saqlandi — internet qaytganda o‘zi yuboriladi.' };
const navbatXabari = (): XabarT => ({ ...NAVBATDA!, matn: t(NAVBATDA!.matn) });
const useAktor = (): number | null => useKompaniya().foydalanuvchi?.id ?? null;

/** operation_id mazmunga bog'langan: xuddi shu yozuv qayta yuborilsa id bir xil (dublikat bo'lmaydi), tahrirlansa — yangi. */
function useAmalId() {
  const o = useRef<{ kalit: string; id: string } | null>(null);
  return {
    ol: (yuk: unknown): string => { const kalit = JSON.stringify(yuk); if (o.current?.kalit !== kalit) o.current = { kalit, id: crypto.randomUUID() }; return o.current.id; },
    tozala: () => { o.current = null; },
  };
}
/** Soat katagi: matn alohida turadi («8,» yozilayotganda yo'qolmaydi); 0–24 dan tashqari yoki noto'g'ri — null va qizil hoshiya. */
function SoatKatak({ ism, soat, ozgar }: { ism: string; soat: number | null; ozgar: (s: number | null) => void }) {
  const [matn, setMatn] = useState(soat == null ? '' : String(soat));
  const qiymat = raqammi(matn) && songa(matn) <= 24 ? songa(matn) : null;
  useEffect(() => { if (soat !== qiymat && (soat != null || qiymat != null)) setMatn(soat == null ? '' : String(soat)); }, [soat]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input className="fz-input min-h-[44px] w-[70px] text-right" inputMode="decimal" aria-label={t('{ism}: soat', { ism })} aria-invalid={matn.trim() !== '' && qiymat == null} value={matn}
      onChange={(e) => { const v = e.target.value; setMatn(v); ozgar(raqammi(v) && songa(v) <= 24 ? songa(v) : null); }} />
  );
}

function Chiplar<K extends string>({ qiymatlar, nom, tanlangan, tanla, nomi }: { qiymatlar: readonly K[]; nom: Record<K, string>; tanlangan: K | null; tanla: (k: K) => void; nomi: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t(nomi)}>
      {qiymatlar.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={tanlangan === k} className={`${kichik} ${tanlangan === k ? 'fz-btn--primary' : ''}`} onClick={() => tanla(k)}>{t(nom[k])}</button>
      ))}
    </div>
  );
}

/* ═════════════ BUGUN ═════════════ */
export type BugunYozuvManba = {
  prostoy: MaydonNatija<{ qatorlar: MProstoy[] }>;
  talab: MaydonNatija<{ qatorlar: MMaterial[] }>;
  hisobotlar: MaydonNatija<{ qatorlar: HisobotQisqa[] }>;
  brigadalar: MBrigada[];
};
export async function bugunYozuvManbaOl(kompaniyaId: number, obyektId: number, bugun: string): Promise<BugunYozuvManba> {
  const [prostoy, talab, hisobotlar, b] = await Promise.all([
    prostoyOl(kompaniyaId, obyektId, bugun, bugun), talabnomalarOl(kompaniyaId, obyektId, kunQosh(bugun, -6), bugun),
    hisobotlarOl(kompaniyaId, obyektId, kunQosh(bugun, -13), bugun), brigadalarOl(kompaniyaId, { obyektId, sana: bugun }),
  ]);
  return { prostoy, talab, hisobotlar, brigadalar: b.ok ? b.brigadalar : [] };
}

export function BugunYozuvlar({ kompaniyaId, obyektId, bugun, tayyor, yangilik = 0 }: { kompaniyaId: number; obyektId: number; bugun: string; tayyor?: BugunYozuvManba; yangilik?: number }) {
  const [m, setM] = useState<BugunYozuvManba | null>(tayyor ?? null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (tayyor) return;
    let tirik = true;
    bugunYozuvManbaOl(kompaniyaId, obyektId, bugun).then((x) => { if (tirik) setM(x); }, () => undefined);
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, bugun, n, tayyor, yangilik]);
  const yangila = () => setN((x) => x + 1);
  if (!m) return <div className="text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</div>;
  if (funksiyaYoqmi(m.prostoy as { ok: boolean; code?: string })) return <ServerYangilanmagan />;
  return (
    <div className="grid gap-3 md:grid-cols-2" data-testid="maydon-bugun-yozuv">
      <ProstoyShakl kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} m={m} yangila={yangila} />
      <TalabShakl kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} m={m} yangila={yangila} />
      <HisobotShakl kompaniyaId={kompaniyaId} obyektId={obyektId} bugun={bugun} m={m} yangila={yangila} />
    </div>
  );
}

function ProstoyShakl({ kompaniyaId, obyektId, bugun, m, yangila }: { kompaniyaId: number; obyektId: number; bugun: string; m: BugunYozuvManba; yangila: () => void }) {
  const [sabab, setSabab] = useState<ProstoySabab | null>(null);
  const [soat, setSoat] = useState('');
  const [jav, setJav] = useState<Javobgar | null>(null);
  const [javOchiq, setJavOchiq] = useState(false);
  const [brigada, setBrigada] = useState<number | null>(null);
  const [odam, setOdam] = useState('');
  const [izoh, setIzoh] = useState('');
  const [ish, setIsh] = useState<MIsh | null>(null);
  const [ishOchiq, setIshOchiq] = useState(false);
  const [yuk, setYuk] = useState(false);
  const [x, setX] = useState<XabarT>(null);
  const op = useAmalId(); const aktor = useAktor();
  const javobgar = jav ?? (sabab ? sukutJavobgar(sabab) : null);
  const tayyor = sabab != null && raqammi(soat) && musbat(songa(soat)) && songa(soat) <= 24 && (sabab !== 'boshqa' || izoh.trim() !== '');
  const qatorlar = m.prostoy.ok ? m.prostoy.qatorlar : [];
  const xul = prostoyXulosa(qatorlar);
  const yoz = async () => {
    if (!tayyor || !sabab) return;
    setYuk(true); setX(null);
    const yozuv = { kompaniyaId, obyektId, sana: bugun, soat: songa(soat), sabab, javobgar: jav, qatorId: ish?.qator_id ?? null, brigadaId: brigada,
      odamSoni: odam.trim() ? Number(odam) : null, izoh: izoh.trim() || null };
    const r = await maydonYoz(op.ol(yozuv), aktor, { maydon: 'prostoy', yozuv, nom: PROSTOY_SABAB_NOMI[sabab] });
    setYuk(false);
    if (r.t === 'rad') { setX(xatoXabar({ ok: false, code: r.code })); return; }
    setX(r.t === 'navbatda' ? navbatXabari() : { tur: 'ok', matn: t('To‘xtalish yozildi') });
    setSabab(null); setSoat(''); setJav(null); setJavOchiq(false); setIzoh(''); setOdam(''); setIsh(null); op.tozala(); yangila();
  };
  const bekor = async (p: MProstoy) => {
    const s = await matnSora({ matn: 'Bekor qilish sababi', tasdiqMatni: 'Bekor qilish', xavfli: true });
    if (!s || !s.trim()) return;
    const r = await prostoyBekor({ kompaniyaId, prostoyId: p.id, sabab: s.trim() });
    setX(r.ok ? { tur: 'ok', matn: t('Bekor qilindi') } : xatoXabar(r)); if (r.ok) yangila();
  };
  return (
    <Qism sarlavha="To‘xtalish (простой)" manba="Siz kiritasiz; ish jurnali va haftalik xulosaga o‘zi tushadi" testId="prostoy-shakl">
      <div className="flex flex-col gap-2">
        <Chiplar nomi="Sabab" qiymatlar={PROSTOY_SABABLARI} nom={PROSTOY_SABAB_NOMI} tanlangan={sabab} tanla={(k) => { setSabab(k); setJav(null); setJavOchiq(false); }} />
        <div className="flex items-end gap-2">
          <label className="w-[110px] text-[12px] text-text-dim">{t('Necha soat')}<input className={inp} inputMode="decimal" value={soat} onChange={(e) => setSoat(e.target.value)} placeholder="0" aria-invalid={soat !== '' && !raqammi(soat)} /></label>
          {[1, 2, 4, 8].map((s) => <button key={s} type="button" className={`${kichik} min-w-[44px]`} onClick={() => setSoat(String(s))}>{s}</button>)}
        </div>
        {sabab && (
          <div className="text-[13px]" data-testid="prostoy-javobgar">
            {t('Javobgar')}: <b>{t(JAVOBGAR_NOMI[javobgar!])}</b> <span className="text-[11px] text-text-mute">({jav ? t('siz tanladingiz') : t('sababdan')})</span>{' '}
            {!javOchiq && <button type="button" className={kichik} onClick={() => setJavOchiq(true)}>{t('O‘zgartirish')}</button>}
            {javOchiq && <div className="mt-1"><Chiplar nomi="Javobgar" qiymatlar={JAVOBGARLAR} nom={JAVOBGAR_NOMI} tanlangan={javobgar} tanla={(k) => setJav(k)} /></div>}
          </div>
        )}
        <details className="text-[13px]">
          <summary className="min-h-[40px] cursor-pointer py-2">{t('Qo‘shimcha: ish, brigada, odam soni, izoh')}</summary>
          <div className="flex flex-col gap-2">
            {ish && <div>{t('Ish')}: <b>{ish.kod ? `${ish.kod} · ` : ''}{ish.nom}</b> <button type="button" className={kichik} onClick={() => setIsh(null)}>{t('O‘zgartirish')}</button></div>}
            {!ish && ishOchiq && <IshTanlash kompaniyaId={kompaniyaId} obyektId={obyektId} tanla={(i) => { setIsh(i); setIshOchiq(false); }} />}
            {!ish && !ishOchiq && <button type="button" className={kichik} onClick={() => setIshOchiq(true)}>{t('Ishga bog‘lash')}</button>}
            {m.brigadalar.length > 0 && (
              <label className="text-[12px] text-text-dim">{t('Brigada')}
                <select className={inp} value={brigada ?? ''} onChange={(e) => setBrigada(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">{t('— tanlanmagan —')}</option>{m.brigadalar.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
                </select></label>
            )}
            <label className="text-[12px] text-text-dim">{t('Necha odam turib qoldi')}<input className={inp} inputMode="numeric" value={odam} onChange={(e) => setOdam(e.target.value.replace(/\D/g, ''))} /></label>
            <label className="text-[12px] text-text-dim">{t('Izoh')}{sabab === 'boshqa' && <span className="text-danger"> *</span>}<input className={inp} value={izoh} maxLength={1000} onChange={(e) => setIzoh(e.target.value)} /></label>
          </div>
        </details>
        <button type="button" className={`${tugma} fz-btn--primary`} disabled={!tayyor || yuk} onClick={yoz}>{yuk ? t('Yuborilmoqda…') : t('To‘xtalishni yozish')}</button>
        <Xabar x={x} />
      </div>
      <div className="mt-3 text-[13px]">
        {!m.prostoy.ok ? <span className="text-text-dim">{t(kodMatni(m.prostoy.code))}</span> : (
          <>
            <div>{t('Bugun')}: <b>{xul.soni}</b> · {t('jami')} <b>{son(xul.soat)}</b> {t('soat')}{xul.odamSoat.qiymat != null && <> · {son(xul.odamSoat.qiymat)} {t('odam-soat')}{xul.odamSoat.toliqEmas && <span className="text-warn"> ({t('to‘liq emas')})</span>}</>}</div>
            <ul className="mt-1 flex flex-col gap-1">{qatorlar.map((p) => (
              <li key={p.id} className={`flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1 ${p.holat === 'bekor' ? 'opacity-60 line-through' : ''}`} data-testid="prostoy-qator">
                <span>{t(PROSTOY_SABAB_NOMI[p.sabab])} · {son(p.soat)} {t('soat')} · {t(JAVOBGAR_NOMI[p.javobgar])}{p.ish ? ` · ${p.ish}` : ''}{p.brigada ? ` · ${p.brigada}` : ''}</span>
                {p.holat === 'faol' && <button data-sorovli="" type="button" className={kichik} onClick={() => bekor(p)}>{t('Bekor qilish')}</button>}
              </li>
            ))}</ul>
          </>
        )}
      </div>
    </Qism>
  );
}

function IshTanlash({ kompaniyaId, obyektId, tanla, tayyor }: { kompaniyaId: number; obyektId: number; tanla: (i: MIsh) => void; tayyor?: MIsh[] }) {
  const [q, setQ] = useState('');
  const [l, setL] = useState<MaydonNatija<{ qatorlar: MIsh[] }> | null>(tayyor ? { ok: true, qatorlar: tayyor } : null);
  useEffect(() => {
    if (tayyor) return;
    let tirik = true;
    const id = setTimeout(() => { ishlarOl(kompaniyaId, obyektId, q.trim() || undefined).then((r) => { if (tirik) setL(r); }); }, q ? 350 : 0);
    return () => { tirik = false; clearTimeout(id); };
  }, [kompaniyaId, obyektId, q, tayyor]);
  return (
    <div className="flex flex-col gap-1.5" data-testid="ish-tanlash">
      <input className={inp} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Ish nomi yoki shifri')} aria-label={t('Ish qidirish')} />
      {!l && <div className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</div>}
      {l && !l.ok && <div className="text-[13px] text-text-dim">{t(kodMatni(l.code))}</div>}
      {l && l.ok && l.qatorlar.length === 0 && <div className="text-[13px] text-text-mute">{t('Faol smetada materiali bor ish topilmadi')}</div>}
      {l && l.ok && l.qatorlar.length > 0 && <ul className="flex max-h-[320px] flex-col gap-1 overflow-auto">{l.qatorlar.map((i) => (
            <li key={i.qator_id}><button type="button" className="min-h-[44px] w-full rounded border border-border px-2 py-1.5 text-left text-[13px] hover:bg-surface-2" onClick={() => tanla(i)}>
              {i.kod ? <span className="text-text-mute">{i.kod} </span> : null}{i.nom}<span className="text-[11px] text-text-mute"> · {t('{n} ta material', { n: i.resurs_soni })}</span></button></li>
          ))}</ul>}
    </div>
  );
}

function TalabShakl({ kompaniyaId, obyektId, bugun, m, yangila }: { kompaniyaId: number; obyektId: number; bugun: string; m: BugunYozuvManba; yangila: () => void }) {
  const [ish, setIsh] = useState<MIsh | null>(null);
  const [resurslar, setResurslar] = useState<MaydonNatija<{ qatorlar: MResurs[] }> | null>(null);
  const [resurs, setResurs] = useState<MResurs | null>(null);
  const [miqdor, setMiqdor] = useState('');
  const [kerak, setKerak] = useState('');
  const [yuk, setYuk] = useState(false);
  const [x, setX] = useState<XabarT>(null);
  const op = useAmalId(); const aktor = useAktor();
  useEffect(() => {
    if (!ish) { setResurslar(null); return; }
    let tirik = true;
    ishResurslariOl(kompaniyaId, obyektId, ish.qator_id).then((r) => { if (tirik) setResurslar(r); });
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, ish]);
  const qadam = !ish ? 1 : !resurs ? 2 : 3;
  const yaroqli = /^\d+([.,]\d+)?$/.test(miqdor.trim()) && songa(miqdor) > 0;
  const yubor = async () => {
    if (!ish || !resurs || !yaroqli) return;
    setYuk(true); setX(null);
    const yozuv = { kompaniyaId, obyektId, ishQatorId: ish.qator_id, resursQatorId: resurs.qator_id, miqdor: songa(miqdor), kerakSana: kerak || null };
    const r = await maydonYoz(op.ol(yozuv), aktor, { maydon: 'talab', yozuv, nom: resurs.nom });
    setYuk(false);
    if (r.t === 'rad') { setX(xatoXabar({ ok: false, code: r.code })); return; }
    setX(r.t === 'navbatda' ? navbatXabari() : { tur: 'ok', matn: t('Talabnoma ta’minotga yuborildi') });
    setIsh(null); setResurs(null); setMiqdor(''); setKerak(''); op.tozala(); yangila();
  };
  const taklif = resurs ? talabTaklif(resurs) : null;
  return (
    <Qism sarlavha="Material so‘rash (3 qadam)" manba="Faol smeta: ish va uning materiallari; zayavka mavjud ta’minot zanjiriga tushadi" testId="talab-shakl">
      <ol className="mb-2 flex gap-2 text-[12px] text-text-mute" aria-label={t('Qadamlar')}>
        {['Ish', 'Material', 'Miqdor'].map((s, i) => <li key={s} className={qadam === i + 1 ? 'font-semibold text-text' : ''} aria-current={qadam === i + 1 ? 'step' : undefined}>{i + 1}. {t(s)}</li>)}
      </ol>
      {qadam === 1 && <IshTanlash kompaniyaId={kompaniyaId} obyektId={obyektId} tanla={setIsh} />}
      {ish && <div className="mb-1 text-[13px]">{t('Ish')}: <b>{ish.nom}</b> <button type="button" className={kichik} onClick={() => { setIsh(null); setResurs(null); }}>{t('O‘zgartirish')}</button></div>}
      {qadam === 2 && !resurslar && <div className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</div>}
      {qadam === 2 && resurslar && !resurslar.ok && <div className="text-[13px] text-text-dim">{t(kodMatni(resurslar.code))}</div>}
      {qadam === 2 && resurslar && resurslar.ok && (
        <ul className="flex flex-col gap-1">{resurslar.qatorlar.map((r) => (
          <li key={r.qator_id}><button type="button" className="min-h-[44px] w-full rounded border border-border px-2 py-1.5 text-left text-[13px] hover:bg-surface-2" onClick={() => setResurs(r)}>
            {r.nom}<span className="text-[11px] text-text-mute"> · {t('smetada')} {son(r.hajm)} {r.birlik ?? ''}</span></button></li>
        ))}</ul>
      )}
      {resurs && (
        <div className="flex flex-col gap-2">
          <div className="text-[13px]">{t('Material')}: <b>{resurs.nom}</b> <span className="text-text-mute">({resurs.birlik ?? t('birliksiz')}, {t('smetadan')})</span> <button type="button" className={kichik} onClick={() => setResurs(null)}>{t('O‘zgartirish')}</button></div>
          <div className="flex items-end gap-2">
            <label className="flex-1 text-[12px] text-text-dim">{t('Miqdor')} ({resurs.birlik ?? ''})<input className={inp} inputMode="decimal" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} autoFocus /></label>
            {taklif != null && <button type="button" className={kichik} onClick={() => setMiqdor(String(taklif))} title={t('Smetadagi hajm')}>{t('smetadagi')} {son(taklif)}</button>}
          </div>
          <label className="text-[12px] text-text-dim">{t('Qachongacha kerak (ixtiyoriy)')}<input type="date" className={inp} value={kerak} min={bugun} onChange={(e) => setKerak(e.target.value)} /></label>
          <button type="button" className={`${tugma} fz-btn--primary`} disabled={!yaroqli || yuk} onClick={yubor}>{yuk ? t('Yuborilmoqda…') : t('Yuborish')}</button>
        </div>
      )}
      <Xabar x={x} />
      {m.talab.ok && m.talab.qatorlar.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-[13px]" aria-label={t('So‘nggi talabnomalar')}>{m.talab.qatorlar.slice(0, 8).map((z) => (
          <li key={z.id} className="rounded border border-border px-2 py-1" data-testid="talab-qator">{z.nomi} — {son(z.miqdor)} {z.birlik ?? ''} <span className="text-text-mute">· {z.sana} · {t(TALAB_HOLAT[z.holat ?? ''] ?? 'holati noma’lum')}{z.keldi ? ` · ${t('keldi')} ${son(z.keldi)}` : ''}</span></li>
        ))}</ul>
      )}
    </Qism>
  );
}
const TALAB_HOLAT: Record<string, string> = { submitted: 'yuborildi', draft: 'qoralama', approved: 'tasdiqlandi', procurement: 'xarid qilinmoqda', ordered: 'buyurtma berildi', delivered: 'keldi', partially_delivered: 'qisman keldi', rejected: 'rad etildi', cancelled: 'bekor qilindi', closed: 'yopildi' };

function HisobotShakl({ kompaniyaId, obyektId, bugun, m, yangila }: { kompaniyaId: number; obyektId: number; bugun: string; m: BugunYozuvManba; yangila: () => void }) {
  const [yuk, setYuk] = useState(false);
  const [x, setX] = useState<XabarT>(null);
  const [h, setH] = useState<KunlikHisobot | null>(null);
  const tokenYoq = HUJJAT_TURLARI.kunlik_hisobot.tokenYoq;
  const [yub, setYub] = useState(false);
  const op = useAmalId();
  const yubor = async () => {
    if (!h || yub) return;
    setYub(true); setX(null);
    try {
      const r = await hisobotYubor({ kompaniyaId, hisobotId: h.id, operationId: op.ol(`hisobot-yubor:${h.id}`) });
      if (!r.ok) { setX(xatoXabar(r)); return; }
      setX({ tur: 'ok', matn: t('Yuborildi: {kim}', { kim: Array.isArray(r.oluvchilar) ? r.oluvchilar.join(', ') : '' }) });
      await och(h.id); yangila();
    } finally { setYub(false); }
  };
  const och = async (id: number) => { const r = await hisobotOl(kompaniyaId, id); if (r.ok) setH(r.hisobot); else setX(xatoXabar(r)); };
  const yig = async () => {
    setYuk(true); setX(null);
    try {
      const [fakt, tex, foto] = await Promise.all([
        faktOl(obyektId, bugun, bugun).catch((): Manba<FaktYozuv> => ({ ok: false, sabab: 'Fakt o‘qilmadi' })),
        texnikaMalumotOl(kompaniyaId, bugun, bugun).catch(() => null),
        fotoRoyxatOl(kompaniyaId, obyektId, { dan: bugun, gacha: bugun, limit: 1 }).then((r) => r.sanalar.reduce((s, d) => s + (d.sana.slice(0, 10) === bugun ? d.soni : 0), 0), () => null),
      ]);
      const texOk = !!tex && tex.ok;
      const texnika = tex && tex.ok ? texnikaKunlik({ obyektId, dan: bugun, gacha: bugun, mashinalar: tex.mashinalar, haydovchilar: tex.haydovchilar, reyslar: tex.reyslar, bekatlar: tex.bekatlar }).qatorlar : [];
      const bolimlar = kunlikBolimlar({ sana: bugun, fakt: fakt.ok ? fakt.qatorlar : [], texnika, fotoSoni: foto });
      const r = await kunlikHisobotYoz({ kompaniyaId, obyektId, sana: bugun, bolimlar });
      if (!r.ok) { setX(xatoXabar(r)); return; }
      const ogoh = [!fakt.ok && t('fakt o‘qilmadi'), !texOk && t('texnika o‘qilmadi'), foto == null && t('foto o‘qilmadi')].filter(Boolean).join(', ');
      setX({ tur: 'ok', matn: `${r.ozgarmadi ? t('Hisobot o‘zgarmagan — avvalgisi') : t('Hisobot saqlandi')}: № ${String(r.raqam ?? '')}${ogoh ? ` (${ogoh})` : ''}` });
      if (typeof r.id === 'number') await och(r.id);
      yangila();
    } finally { setYuk(false); }
  };
  const xul = h ? hisobotXulosa(h.tarkib) : null;
  return (
    <Qism sarlavha="Buyurtmachiga kunlik hisobot" manba="Tizim yozuvlari: fakt, obyekt tabeli, texnika reyslari, to‘xtalish, talabnomalar, foto soni; raqam va sana yozuvdan" testId="hisobot-shakl">
      <button type="button" className={`${tugma} fz-btn--primary w-full`} disabled={yuk} onClick={yig}>{yuk ? t('Yig‘ilmoqda…') : t('Bugungi hisobotni yig‘ish va saqlash')}</button>
      <Xabar x={x} />
      {h && xul && (
        <div className="mt-2 rounded border border-border p-2 text-[13px]" data-testid="hisobot-korinish">
          <div className="font-semibold">№ {h.raqam}{h.versiya > 1 ? ` (${t('tahrir')} ${h.versiya})` : ''} · {h.sana.split('-').reverse().join('.')}</div>
          <div>{t('Odamlar')}: <b>{xul.keldi}</b> ({son(xul.odamSoat)} {t('odam-soat')}){xul.kelmadi ? ` · ${t('kelmadi')} ${xul.kelmadi}` : ''}</div>
          <div>{t('Ishlar')}: <b>{xul.ishSoni}</b> · {t('Texnika')}: <b>{xul.texnikaSoni}</b> · {t('To‘xtalish')}: <b>{son(xul.prostoySoat)}</b> {t('soat')} · {t('Talabnoma')}: <b>{xul.talabSoni}</b>{h.tarkib.foto_soni != null && <> · {t('Foto')}: <b>{h.tarkib.foto_soni}</b></>}</div>
          {h.yuborildi != null && <div className="text-ok" data-testid="hisobot-yuborilgan">{t('Buyurtmachiga yuborilgan: {v}', { v: xabarVaqti(h.yuborildi) })}</div>}
          {h.yuborildi === null && <>
            <button type="button" className={`${tugma} fz-btn--primary mt-2 w-full`} disabled={yub} onClick={() => void yubor()}>{yub ? t('Yuborilmoqda…') : t('Buyurtmachiga yuborish')}</button>
            <div className="mt-1 text-[11px] text-text-mute">{t('Buyurtmachi smetadagi ishlar, hajm, odam soni, texnika turi va to‘xtalish soatini ko‘radi. Ismlar, brigada nomi, sabablar, izoh va qo‘lda yozilgan ish nomi ketmaydi.')}</div>
          </>}
          {h.tarkib.odamlar.length === 0 && <div className="text-[12px] text-warn">{t('Obyekt tabeli bugun to‘ldirilmagan — «Brigada» bo‘limida kiriting')}</div>}
        </div>
      )}
      <button type="button" className={`${kichik} mt-2`} disabled title={tokenYoq ?? undefined} aria-describedby="hisobot-yuklab-sabab">{t('Excel yuklab olish')}</button>
      <div id="hisobot-yuklab-sabab" className="mt-1 text-[11px] text-text-mute">{t('Yuklab olish o‘chiq: kunlik hisobot uchun token narxi kaliti hali belgilanmagan (egasi qarori kerak). Hujjat raqami va mazmuni saqlangan, shu yerda ko‘rinadi.')}</div>
      {m.hisobotlar.ok && m.hisobotlar.qatorlar.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 text-[13px]" aria-label={t('So‘nggi hisobotlar')}>{m.hisobotlar.qatorlar.slice(0, 7).map((q) => (
          <li key={q.id}><button type="button" className="min-h-[40px] w-full rounded border border-border px-2 py-1 text-left" onClick={() => och(q.id)}>№ {q.raqam} · {q.sana.split('-').reverse().join('.')}{q.versiya > 1 ? ` · ${t('tahrir')} ${q.versiya}` : ''}{q.yuborildi ? ` · ${t('yuborilgan')}` : ''}</button></li>
        ))}</ul>
      )}
    </Qism>
  );
}

/* ═════════════ BRIGADA ═════════════ */
export type BrigadaYozuvManba = {
  brigadalar: MaydonNatija<{ sana: string | null; brigadalar: MBrigada[]; kadrlar: MKadr[] }>;
  davomat: MaydonNatija<{ qatorlar: MDavomat[] }>;
  naryadlar: NaryadQisqa[] | null;
  imzolar: MaydonNatija<{ qatorlar: MImzo[]; naryadlar?: ImzoNaryad[] | null; kerak?: ImzoOrni[] | null }>;
  /** Aloqa yo'q: telefonda oxirgi saqlangan ro'yxat (qachon va qaysi kun uchun o'qilgan). */
  eski?: { vaqt: number; kun: string };
};
export async function brigadaYozuvManbaOl(kompaniyaId: number, obyektId: number, kun: string): Promise<BrigadaYozuvManba> {
  const [brigadalar, davomat, naryadlar, imzolar] = await Promise.all([
    brigadalarOl(kompaniyaId, { obyektId, sana: kun }), davomatOl(kompaniyaId, obyektId, kunQosh(kun, -14), kun),
    naryadlarOl(kompaniyaId, { obyektId, limit: 200 }).catch(() => null), naryadImzolariOl(kompaniyaId, obyektId),
  ]);
  return { brigadalar, davomat, naryadlar, imzolar };
}

export function BrigadaYozuvlar({ kompaniyaId, obyektId, kun, tayyor }: { kompaniyaId: number; obyektId: number; kun: string; tayyor?: BrigadaYozuvManba }) {
  const [m, setM] = useState<BrigadaYozuvManba | null>(tayyor ?? null);
  const [n, setN] = useState(0);
  const aktor = useAktor();
  useEffect(() => {
    if (tayyor) return;
    let tirik = true;
    const kalit = `maydon-tabel:${kompaniyaId}:${aktor ?? 0}:${obyektId}`;
    brigadaYozuvManbaOl(kompaniyaId, obyektId, kun).then(async (x) => {
      if (x.brigadalar.ok) void keshYoz(kalit, { ...x, eski: { vaqt: Date.now(), kun } });
      /* Podvalda, aloqasiz ham tabel yozilsin: oxirgi ro'yxat ochiladi (saqlangani navbatda turadi). */
      const k = !x.brigadalar.ok && x.brigadalar.code === 'TARMOQ' ? await keshOqi<BrigadaYozuvManba>(kalit) : null;
      if (tirik) setM(k ?? x);
    }, () => undefined);
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, kun, n, tayyor, aktor]);
  const yangila = () => setN((x) => x + 1);
  if (!m) return <div className="text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</div>;
  if (funksiyaYoqmi(m.brigadalar)) return <ServerYangilanmagan />;
  if (!m.brigadalar.ok) return <div className="text-[13px] text-text-dim">{t(kodMatni(m.brigadalar.code))}</div>;
  return (
    <div className="flex flex-col gap-3" data-testid="maydon-brigada-yozuv">
      {m.eski && <p role="status" className="m-0 text-[13px] text-warn" data-testid="tabel-eski">{t('Aloqa yo‘q: ro‘yxat oxirgi saqlangan holatda ({v}). Yozganingiz telefonda qoladi va keyin yuboriladi.', { v: xabarVaqti(new Date(m.eski.vaqt).toISOString()) })}</p>}
      <TabelShakl kompaniyaId={kompaniyaId} obyektId={obyektId} kun={kun} b={m.brigadalar} davomat={m.davomat.ok ? m.davomat.qatorlar : []} davomatXato={m.davomat.ok ? null : m.davomat.code} yangila={yangila} />
      <TarkibShakl kompaniyaId={kompaniyaId} kun={kun} b={m.brigadalar} yangila={yangila} />
      <ImzoShakl kompaniyaId={kompaniyaId} naryadlar={(m.imzolar.ok ? m.imzolar.naryadlar : null) ?? /* eski baza: imzoda versiya qabul qilinmaydi */ m.naryadlar?.map((n) => ({ ...n, versiya: undefined })) ?? null} imzolar={m.imzolar.ok ? m.imzolar.qatorlar : []} kerak={(m.imzolar.ok ? m.imzolar.kerak : null) ?? []} yangila={yangila} />
    </div>
  );
}

const BRIGADASIZ = -1;
function TabelShakl({ kompaniyaId, obyektId, kun, b, davomat, davomatXato, yangila }: {
  kompaniyaId: number; obyektId: number; kun: string; b: { brigadalar: MBrigada[]; kadrlar: MKadr[] }; davomat: MDavomat[]; davomatXato: string | null; yangila: () => void;
}) {
  const [tanlangan, setTanlangan] = useState<number>(b.brigadalar[0]?.id ?? BRIGADASIZ);
  const azolar = useMemo(() => {
    if (tanlangan !== BRIGADASIZ) return (b.brigadalar.find((x) => x.id === tanlangan)?.azolar ?? []).map((a) => ({ kadr_id: a.kadr_id, ism: a.ism }));
    const band = new Set(b.brigadalar.flatMap((x) => x.azolar.map((a) => a.kadr_id)));
    return b.kadrlar.filter((k) => k.obyektda && !band.has(k.kadr_id)).map((k) => ({ kadr_id: k.kadr_id, ism: k.ism }));
  }, [b, tanlangan]);
  const boshlangich = useMemo(() => tabelQoralama({ sana: kun, azolar, davomat }), [kun, azolar, davomat]);
  const [qatorlar, setQatorlar] = useState<TabelQator[]>(boshlangich);
  useEffect(() => setQatorlar(boshlangich), [boshlangich]);
  const [yuk, setYuk] = useState(false);
  const [x, setX] = useState<XabarT>(null);
  const op = useAmalId(); const aktor = useAktor();
  const qoy = (kadrId: number, o: Partial<TabelQator>) => setQatorlar((l) => l.map((q) => (q.kadr_id === kadrId ? { ...q, ...o, manba: null, manbaSana: null } : q)));
  const { yuk: yukRoyxat, sababKerak } = tabelYuk(qatorlar, davomat, kun);
  const xul = tabelXulosa(davomat, b.brigadalar, kun);
  const saqla = async () => {
    if (!yukRoyxat.length || sababKerak.length) return;
    setYuk(true); setX(null);
    const yozuv = { kompaniyaId, obyektId, sana: kun, qatorlar: yukRoyxat };
    const r = await maydonYoz(op.ol(yozuv), aktor, { maydon: 'tabel', yozuv, asos: tabelAsosi(yukRoyxat, davomat, kun) });
    setYuk(false);
    if (r.t === 'rad') { setX(xatoXabar({ ok: false, code: r.code })); return; }
    if (r.t === 'navbatda') { setX(navbatXabari()); return; }
    op.tozala();
    setX({ tur: 'ok', matn: t('Tabel saqlandi: yangi {a}, o‘zgardi {b}', { a: Number(r.natija.yangi ?? 0), b: Number(r.natija.ozgardi ?? 0) }) });
    yangila();
  };
  return (
    <Qism sarlavha="Obyekt tabeli (brigada bo‘yicha)" manba="Obyekt tabeli: brigada — shu kundagi a’zolikdan; taklif — oxirgi kelgan kundan. HR oylik tabeli alohida." testId="tabel-shakl">
      <div className="mb-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Brigada')}>
        {b.brigadalar.map((x) => <button key={x.id} type="button" role="radio" aria-checked={tanlangan === x.id} className={`${kichik} ${tanlangan === x.id ? 'fz-btn--primary' : ''}`} onClick={() => setTanlangan(x.id)}>{x.nom} ({x.azolar.length})</button>)}
        <button type="button" role="radio" aria-checked={tanlangan === BRIGADASIZ} className={`${kichik} ${tanlangan === BRIGADASIZ ? 'fz-btn--primary' : ''}`} onClick={() => setTanlangan(BRIGADASIZ)}>{t('Brigadasiz')}</button>
      </div>
      {davomatXato && <div className="mb-1 text-[12px] text-warn">{t(kodMatni(davomatXato))}</div>}
      {qatorlar.length === 0 ? <div className="text-[13px] text-text-mute">{tanlangan === BRIGADASIZ ? t('Obyektga biriktirilgan, brigadasiz xodim yo‘q') : t('Brigadada bu kunga a’zo yo‘q — «Brigada tarkibi»dan qo‘shing')}</div> : (
        <ul className="flex flex-col gap-1.5">{qatorlar.map((q) => (
          <li key={q.kadr_id} className="rounded border border-border px-2 py-1.5" data-testid="tabel-qator">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 text-[13px] font-medium">{q.ism}</span>
              <span className="flex items-center gap-1">
                <SoatKatak ism={q.ism} soat={q.soat} ozgar={(v) => qoy(q.kadr_id, { soat: v })} />
                <button type="button" className={`${kichik} min-w-[44px]`} onClick={() => qoy(q.kadr_id, { soat: 8, sabab: null })}>8</button>
                <button type="button" className={`${kichik} min-w-[44px]`} onClick={() => qoy(q.kadr_id, { soat: 0 })} aria-label={t('Kelmadi')}>0</button>
              </span>
            </div>
            <div className="text-[11px] text-text-mute">{q.manba === 'yozuv' ? t('yozilgan') : q.manba === 'oldingi' ? t('taklif: {sana} dagi soat', { sana: q.manbaSana ?? '' }) : q.soat == null ? t('kiritilmagan') : t('siz kiritdingiz')}</div>
            {q.soat === 0 && (
              <select className={`${inp} mt-1`} aria-label={t('Kelmaslik sababi')} value={q.sabab ?? ''} onChange={(e) => qoy(q.kadr_id, { sabab: (e.target.value || null) as KelmaslikSabab | null })} aria-invalid={sababKerak.includes(q.kadr_id)}>
                <option value="">{t('— sababni tanlang —')}</option>{KELMASLIK_SABABLARI.map((s) => <option key={s} value={s}>{t(KELMASLIK_NOMI[s])}</option>)}
              </select>
            )}
          </li>
        ))}</ul>
      )}
      <button type="button" className={`${tugma} fz-btn--primary mt-2 w-full`} disabled={!yukRoyxat.length || sababKerak.length > 0 || yuk} onClick={saqla}>
        {yuk ? t('Saqlanmoqda…') : yukRoyxat.length ? t('Saqlash ({n} ta o‘zgarish)', { n: yukRoyxat.length }) : t('O‘zgarish yo‘q')}
      </button>
      {sababKerak.length > 0 && <div className="mt-1 text-[12px] text-danger">{t('0 soat yozilganlarga kelmaslik sababini tanlang')}</div>}
      <Xabar x={x} />
      <div className="mt-2 text-[13px]" data-testid="tabel-xulosa">{t('Bu kun')}: {t('keldi')} <b>{xul.keldi}</b> · <b>{son(xul.soat)}</b> {t('odam-soat')}
        {xul.brigadalar.length > 0 && <ul className="mt-1 text-[12px] text-text-mute">{xul.brigadalar.map((g) => <li key={g.brigadaId ?? 'yoq'}>{g.nom ?? t('Brigadasiz')}: {g.keldi} {t('kishi')}, {son(g.soat)} {t('soat')}{Object.keys(g.kelmadi).length ? ` · ${t('kelmadi')}: ${Object.entries(g.kelmadi).map(([s, c]) => `${t(KELMASLIK_NOMI[s as KelmaslikSabab])} ${c}`).join(', ')}` : ''}</li>)}</ul>}
      </div>
    </Qism>
  );
}

function TarkibShakl({ kompaniyaId, kun, b, yangila }: { kompaniyaId: number; kun: string; b: { brigadalar: MBrigada[]; kadrlar: MKadr[] }; yangila: () => void }) {
  const [tanlangan, setTanlangan] = useState<number | null>(b.brigadalar[0]?.id ?? null);
  const [yangiNom, setYangiNom] = useState('');
  const [brigadir, setBrigadir] = useState<number | null>(null);
  const [kadr, setKadr] = useState<number | null>(null);
  const [x, setX] = useState<XabarT>(null);
  const br = b.brigadalar.find((y) => y.id === tanlangan) ?? null;
  const band = new Set(br?.azolar.map((a) => a.kadr_id) ?? []);
  const nomzod = b.kadrlar.filter((k) => !band.has(k.kadr_id));
  const natija = (r: { ok: boolean; code?: string }, ok: string) => { setX(r.ok ? { tur: 'ok', matn: t(ok) } : xatoXabar(r)); if (r.ok) yangila(); };
  return (
    <details className="rounded-md border border-border p-3" data-testid="tarkib-shakl">
      <summary className="min-h-[40px] cursor-pointer text-[14px] font-semibold">{t('Brigada tarkibi')}</summary>
      <div className="mt-2 flex flex-col gap-2 text-[13px]">
        {b.brigadalar.length > 0 && (
          <label className="text-[12px] text-text-dim">{t('Brigada')}
            <select className={inp} value={tanlangan ?? ''} onChange={(e) => setTanlangan(e.target.value ? Number(e.target.value) : null)}>
              {b.brigadalar.map((y) => <option key={y.id} value={y.id}>{y.nom}{y.brigadir ? ` — ${y.brigadir}` : ''}</option>)}
            </select></label>
        )}
        {br && (
          <>
            <ul className="flex flex-col gap-1">{br.azolar.map((a) => (
              <li key={a.azo_id} className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1">
                <span>{a.ism} <span className="text-[11px] text-text-mute">{t('{sana} dan', { sana: a.dan })}</span></span>
                <button type="button" className={kichik} onClick={async () => natija(await brigadaAzo({ kompaniyaId, brigadaId: br.id, kadrId: a.kadr_id, amal: 'chiqar', sana: kun }), 'Brigadadan chiqarildi')}>{t('Chiqarish')}</button>
              </li>
            ))}</ul>
            <div className="flex items-end gap-2">
              <label className="flex-1 text-[12px] text-text-dim">{t('Xodim qo‘shish ({sana} dan)', { sana: kun })}
                <select className={inp} value={kadr ?? ''} onChange={(e) => setKadr(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">{t('— xodim —')}</option>{nomzod.map((k) => <option key={k.kadr_id} value={k.kadr_id}>{k.ism}{k.obyektda ? '' : ` (${t('boshqa obyekt')})`}</option>)}
                </select></label>
              <button type="button" className={tugma} disabled={kadr == null} onClick={async () => { if (kadr == null) return; natija(await brigadaAzo({ kompaniyaId, brigadaId: br.id, kadrId: kadr, amal: 'qosh', sana: kun }), 'Brigadaga qo‘shildi'); setKadr(null); }}>{t('Qo‘shish')}</button>
            </div>
          </>
        )}
        <div className="border-t border-border pt-2">
          <div className="mb-1 text-[12px] font-semibold">{t('Yangi brigada')}</div>
          <input className={inp} value={yangiNom} maxLength={120} onChange={(e) => setYangiNom(e.target.value)} placeholder={t('Brigada nomi')} aria-label={t('Brigada nomi')} />
          <select className={`${inp} mt-1`} aria-label={t('Brigadir')} value={brigadir ?? ''} onChange={(e) => setBrigadir(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— brigadir (ixtiyoriy) —')}</option>{b.kadrlar.map((k) => <option key={k.kadr_id} value={k.kadr_id}>{k.ism}</option>)}
          </select>
          <button type="button" className={`${tugma} mt-1`} disabled={!yangiNom.trim()} onClick={async () => { natija(await brigadaSaqla({ kompaniyaId, nom: yangiNom.trim(), brigadirKadrId: brigadir }), 'Brigada yaratildi'); setYangiNom(''); setBrigadir(null); }}>{t('Yaratish')}</button>
        </div>
        <Xabar x={x} />
      </div>
    </details>
  );
}

function ImzoShakl({ kompaniyaId, naryadlar, imzolar, kerak, yangila }: { kompaniyaId: number; naryadlar: (Pick<NaryadQisqa, 'id' | 'raqam' | 'usta_nom' | 'brigada' | 'holat'> & { versiya?: number })[] | null; imzolar: MImzo[]; /** shu o'ringa faqat o'z lavozimidagi odam, o'z telefonida imzolaydi */ kerak: readonly ImzoOrni[]; yangila: () => void }) {
  const [x, setX] = useState<XabarT>(null);
  /** Shart o'ringa faqat o'z lavozimidagi odam o'z telefonida imzolaydi: bu yerda tugma emas, holat turadi. */
  const orin = ({ id: naryadId, versiya }: { id: number; versiya?: number }, rol: ImzoOrni, i: MImzo | null) => {
    const usta = rol === 'master';
    if (i && !i.ozgargan) return <span key={rol} className="inline-flex min-h-[40px] items-center rounded border border-ok px-2 text-[12px] text-ok">✓ {t(usta ? 'Master' : 'Brigadir')} · {i.imzolandi.slice(0, 10)}</span>;
    if (kerak.includes(rol)) return <span key={rol} className="inline-flex min-h-[40px] items-center rounded border border-border px-2 text-[12px] text-text-dim">{t(usta ? 'Usta' : 'Brigadir')}: {t('imzo kutilmoqda')}</span>;
    return <button key={rol} type="button" className={kichik} onClick={() => imzola(naryadId, rol, versiya)}>{t(usta ? 'Master sifatida imzolash' : 'Brigadir sifatida imzolash')}</button>;
  };
  const yaraydi = (naryadlar ?? []).filter((n) => (IMZOLANADIGAN_HOLATLAR as readonly string[]).includes(n.holat));
  // Imzo kutayotgani hammasi va birinchi: eskisi yangilari ortida qolib ketmaydi; qabul qilinganidan oxirgi 30 tasi.
  const royxat = [...yaraydi.filter((n) => n.holat === 'bajarildi'), ...yaraydi.filter((n) => n.holat !== 'bajarildi').slice(0, 30)];
  const imzola = async (naryadId: number, rol: 'master' | 'brigadir', versiya?: number) => {
    const r = await naryadImzola({ kompaniyaId, naryadId, rol, versiya });
    setX(r.ok ? { tur: 'ok', matn: r.allaqachon ? t('Bu rolda imzo allaqachon qo‘yilgan') : t('Imzolandi') } : xatoXabar(r)); if (r.ok) yangila();
  };
  return (
    <Qism sarlavha="Naryad qabuli: master va brigadir imzosi" manba="Naryadlar (bajarilgan / qabul qilingan); imzo naryad holatini o‘zgartirmaydi" testId="imzo-shakl">
      {naryadlar == null ? <div className="text-[13px] text-text-dim">{t('Naryadlar o‘qilmadi')}</div> : royxat.length === 0 ? <div className="text-[13px] text-text-mute">{t('Imzo kutayotgan bajarilgan naryad yo‘q')}</div> : (
        <ul className="flex flex-col gap-1.5">{royxat.map((nr) => {
          const h = naryadImzolari(imzolar, nr.id);
          return (
            <li key={nr.id} className="rounded border border-border px-2 py-1.5 text-[13px]" data-testid="imzo-qator">
              <div className="font-medium">№ {nr.raqam} · {nr.usta_nom}{nr.brigada ? ` · ${nr.brigada}` : ''}</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(['master', 'brigadir'] as const).map((rol) => orin(nr, rol, h[rol]))}
              </div>
              {(h.master?.ozgargan || h.brigadir?.ozgargan) && <p className="m-0 mt-1 text-[12px] text-warn" role="status">{t('Imzodan keyin hajm yoki narx o‘zgargan: {kim} imzosi eskirgan, qayta imzolash kerak.', { kim: (['master', 'brigadir'] as const).filter((r) => h[r]?.ozgargan).map((r) => t(r === 'master' ? 'Master' : 'Brigadir')).join(', ') })}</p>}
            </li>
          );
        })}</ul>
      )}
      <Xabar x={x} />
    </Qism>
  );
}
