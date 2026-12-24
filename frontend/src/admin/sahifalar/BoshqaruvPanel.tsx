import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { reportMoneyValidity } from '../../lib/money-input';
/**
 * Platforma boshqaruv paneli (egasi, 2026-10-02): "tizimni boshqarish uchun hammasini nazorat qila olishim kerak —
 * foydalanuvchilar, obunalar, hisob, audit, sozlamalar, funksiyalar". Faqat platforma superadmini; server
 * (/api/boshqaruv → bazadagi _t2_boshqaruv_tekshir) yakuniy qo'riqchi. Har o'zgarish sabab bilan auditga yoziladi.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SaqlashPaneli } from '../../umumiy/ui/SaqlashPaneli';
import { ozgarishSoni } from '../../umumiy/ui/ozgarish-soni';
import { Link } from 'react-router-dom';
import { Activity, Bot, Building2, Coins, CreditCard, Crown, FileSearch, FileText, Flag, Gauge, Send, Settings, ToggleLeft, Users, Wrench } from 'lucide-react';
import { Sahifa, Skelet } from '../../umumiy/ui/Sahifa';
import { matnSora, tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { GrafikPanel, Legenda, OylikUstunlar, Tasma, UfqiyUstunlar } from '../../components/boshqaruv-grafik/Grafiklar';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { demoManbaBelgila, narxHisob, tokenHolatOl, tokenToldir, tokenXato, type TokenNarx, type TokenSozlama } from '../../api/t2-token';
import { t } from '../../i18n/til';
import { StirBelgi } from '../../umumiy/ui/StirBelgi';
import { yangiOperationId } from '../../api/supabase';
import { boshqaruvOqi, boshqaruvYoz, type BStirKompaniya, type BAudit, type BFoydalanuvchi, type BKompaniya, type BSagaKutilmoqda, type BTokenDaftar, type BTolov, type BUmumiy } from '../../api/t2-boshqaruv';
import { markazOl, ustamaBelgila } from '../../api/t2-agent-ish';
import { PultBolimi } from './pult/PultBolimi';
import { ObunaPult } from './pult/ObunaPult';
import { KamchilikNavbat } from './pult/KamchilikNavbat';
import { SchetlarPult } from './pult/SchetlarPult';
import { ShubhaliRoyxatlar } from './pult/ShubhaliRoyxatlar';
import { ShubhaliJuftliklar } from './pult/ShubhaliJuftliklar';
import { BahoNazorat } from './pult/BahoNazorat';
import { XaritaHisobi } from './pult/XaritaHisobi';
import { RozilikBolimi } from './pult/RozilikBolimi';
import { AMAL_NOMI } from './pult/pult-hisob';

const SystemControlPage = lazy(() => import('../pages/SystemControlPage'));
const AiMarkaz = lazy(() => import('../ai-markaz/AiMarkaz').then((m) => ({ default: m.AiMarkaz })));
const CatalogReleasePanel = lazy(() => import('../catalog-release/CatalogReleasePanel'));
const TelegramBotPanel = lazy(() => import('../../telegram/TelegramBotPanel'));
const AiMuhandis = lazy(() => import('../ai-muhandis/AiMuhandis').then((m) => ({ default: m.AiMuhandis })));
const YukTariflari = lazy(() => import('../yuk-tashish/YukTariflari'));
const NarxIndeksPaneli = lazy(() => import('../catalog-release/NarxIndeksPaneli'));

const son = (x: number | null | undefined) => (x == null ? '—' : Number(x).toLocaleString('ru-RU', { maximumFractionDigits: 2 }));
const vaqt = (s: string) => new Date(s).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
const ROLLAR = ['superadmin', 'admin', 'boss', 'rahbar', 'bugalter', 'pto', 'prorab', 'kuzatuvchi'];
const TUR_NOMI: Record<string, string> = { oylik: 'Oylik', toldirish: 'To‘lov', bonus: 'Bonus', sarf: 'Sarf', qaytarish: 'Qaytarish', tuzatish: 'Tuzatish' };

type Bolim = 'pult' | 'umumiy' | 'foydalanuvchilar' | 'kompaniyalar' | 'tolovlar' | 'obuna' | 'token' | 'audit' | 'sozlamalar' | 'funksiyalar' | 'ai' | 'kamchilik' | 'schetlar' | 'shubhali' | 'muhandis' | 'katalog' | 'telegram';
const BOLIMLAR: { id: Bolim; nom: string; Ikonka: typeof Users }[] = [
  { id: 'pult', nom: 'Pult', Ikonka: Gauge },
  { id: 'umumiy', nom: 'Umumiy', Ikonka: Activity },
  { id: 'foydalanuvchilar', nom: 'Foydalanuvchilar', Ikonka: Users },
  { id: 'kompaniyalar', nom: 'Kompaniyalar', Ikonka: Building2 },
  { id: 'tolovlar', nom: 'Toʻlovlar', Ikonka: CreditCard },
  { id: 'obuna', nom: 'Obuna', Ikonka: Crown },
  { id: 'token', nom: 'Token hisobi', Ikonka: Coins },
  { id: 'audit', nom: 'Audit', Ikonka: FileSearch },
  { id: 'sozlamalar', nom: 'Sozlamalar', Ikonka: Settings },
  { id: 'katalog', nom: 'Kataloglar', Ikonka: FileSearch },
  { id: 'ai', nom: 'AI markazi', Ikonka: Bot },
  { id: 'kamchilik', nom: 'Kamchiliklar', Ikonka: Flag },
  { id: 'schetlar', nom: 'Schetlar', Ikonka: FileText },
  { id: 'shubhali', nom: 'Shubhali ro‘yxatlar', Ikonka: FileSearch },
  { id: 'muhandis', nom: 'AI muhandis', Ikonka: Wrench },
  { id: 'telegram', nom: 'Telegram bot', Ikonka: Send },
  { id: 'funksiyalar', nom: 'Funksiyalar va tizim', Ikonka: ToggleLeft },
];

/** Sabab so'rash (audit uchun majburiy). */
async function sababSora(savol: string): Promise<string | null> {
  const s = await matnSora({ matn: savol, yorliq: 'Sabab (auditga yoziladi):', majburiy: true, tasdiqMatni: 'Davom etish' });
  return s && s.trim() ? s.trim() : null;
}

function Karta({ sarlavha, qiymat, izoh }: { sarlavha: string; qiymat: ReactNode; izoh?: ReactNode }) {
  return (
    <div className="fz-panel">
      <div className="fz-panel__h">{sarlavha}</div>
      <div className="text-2xl font-semibold tabular-nums text-text">{qiymat}</div>
      {izoh && <div className="text-[12px] text-text-dim">{izoh}</div>}
    </div>
  );
}

function useOqi<T>(bolim: Parameters<typeof boshqaruvOqi>[0], p: Record<string, string | number | null | undefined>, kalit: string) {
  const [d, setD] = useState<T | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yuk, setYuk] = useState(false);
  const yukla = useCallback(async () => {
    setYuk(true);
    const r = await boshqaruvOqi<T>(bolim, p);
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
    setYuk(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bolim, kalit]);
  useEffect(() => { void yukla(); }, [yukla]);
  return { d, xato, yuk, yukla };
}

// ─── Umumiy — platforma bir qarashda (grafiklar) ───
function Umumiy() {
  const { d, xato } = useOqi<BUmumiy>('umumiy', {}, '');
  if (xato) return <Xato x={xato} />;
  if (!d) return <Yuklanmoqda />;
  const tk = t('token');
  const bloklangan = Math.max(0, d.foydalanuvchi.jami - d.foydalanuvchi.faol);
  const fIzoh = t('7 kunda +{a} · 30 kunda +{b} · Google: {g}', { a: d.foydalanuvchi.yangi_7, b: d.foydalanuvchi.yangi_30, g: d.foydalanuvchi.google });
  const kIzoh = t('30 kunda +{a} · obyektlar: {o}', { a: d.kompaniya.yangi_30, o: son(d.obyekt) });
  const tIzoh = t('berilgan {b} · sarf {s} · 30 kunda {m}', { b: son(d.token.berilgan), s: son(d.token.sarflangan), m: son(d.token.sarf_30) });
  return (
    <div className="space-y-3">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Karta sarlavha={t('Foydalanuvchilar')} qiymat={son(d.foydalanuvchi.jami)} izoh={fIzoh} />
        <Karta sarlavha={t('Kompaniyalar')} qiymat={son(d.kompaniya.jami)} izoh={kIzoh} />
        <Karta sarlavha={t('Sotilgan')} qiymat={son(d.token.sotilgan)} izoh={t('token')} />
        <Karta sarlavha={t('Tokenlar')} qiymat={son(d.token.qoldiq)} izoh={tIzoh} />
      </section>
      <section className="grid gap-3 lg:grid-cols-2">
        <GrafikPanel sarlavha={t('Token oqimi')} ong={tk}>
          <UfqiyUstunlar birlik={tk} qatorlar={[
            { nom: t('Berilgan (oylik+bonus)'), qiymat: d.token.berilgan, rang: 'var(--info)' },
            { nom: t('Sotilgan'), qiymat: d.token.sotilgan, rang: 'var(--ok)' },
            { nom: t('Sarflangan'), qiymat: d.token.sarflangan, rang: 'var(--warn)' },
            { nom: t('Qoldiq'), qiymat: d.token.qoldiq, rang: 'var(--accent)' },
          ]} />
        </GrafikPanel>
        <GrafikPanel sarlavha={t('Foydalanuvchilar holati')} ong={son(d.foydalanuvchi.jami)}>
          <Tasma label={t('Foydalanuvchilar holati')} qismlar={[{ nom: t('Faol'), qiymat: d.foydalanuvchi.faol, rang: 'var(--ok)' }, { nom: t('Bloklangan'), qiymat: bloklangan, rang: 'var(--danger)' }]} />
          <Legenda qatorlar={[{ nom: t('Faol'), rang: 'var(--ok)', qiymat: d.foydalanuvchi.faol }, { nom: t('Bloklangan'), rang: 'var(--danger)', qiymat: bloklangan }]} />
          <UfqiyUstunlar qatorlar={[
            { nom: t('Yangi — 7 kun'), qiymat: d.foydalanuvchi.yangi_7 },
            { nom: t('Yangi — 30 kun'), qiymat: d.foydalanuvchi.yangi_30 },
            { nom: t('Google orqali'), qiymat: d.foydalanuvchi.google, rang: 'var(--info)' },
          ]} />
        </GrafikPanel>
      </section>
      <section className="grid gap-3 lg:grid-cols-2">
        <GrafikPanel sarlavha={t('Token nimaga sarflanmoqda')} ong={tk}>
          {d.token_amal.length === 0 ? <p className="text-[12px] text-text-mute">{t('Hali sarf yo‘q.')}</p>
            : <UfqiyUstunlar birlik={tk} rang="var(--warn)" qatorlar={d.token_amal.map((a) => ({ nom: `${t(AMAL_NOMI[a.amal] ?? a.amal)} · ${t('{n} marta', { n: a.soni })}`, qiymat: a.token }))} />}
        </GrafikPanel>
        <GrafikPanel sarlavha={t('Oxirgi ro‘yxatdan o‘tganlar')}>
          {d.royxat_oxirgi.length === 0 ? <p className="text-[12px] text-text-mute">{t('Hali yo‘q.')}</p> : (
            <ul className="space-y-1 text-[12px]">
              {d.royxat_oxirgi.map((r) => <li key={r.id} className="flex justify-between gap-2 border-t border-border pt-1"><span className="truncate text-text">{r.ism || r.login} <span className="text-text-mute">· {r.kompaniya}</span></span><span className="shrink-0 text-text-mute">{r.google ? 'Google · ' : ''}{vaqt(r.vaqt)}</span></li>)}
            </ul>
          )}
          <p className="text-[11px] text-text-mute">{t('Demo obyekt')}: {d.demo_obyekt?.nom ?? t('tanlanmagan')}</p>
        </GrafikPanel>
      </section>
    </div>
  );
}

// ─── Foydalanuvchilar ───
function Foydalanuvchilar({ kompaniyalar }: { kompaniyalar: BKompaniya[] }) {
  const [q, setQ] = useState('');
  const [qidir, setQidir] = useState('');
  const { d, xato, yuk, yukla } = useOqi<BFoydalanuvchi[]>('foydalanuvchilar', { qidiruv: qidir }, qidir);
  const [rolUchun, setRolUchun] = useState<{ fid: number; kid: string; rol: string } | null>(null);

  const holat = async (f: BFoydalanuvchi) => {
    const yangi = f.holat === 'faol' ? 'bekor' : 'faol';
    const sabab = await sababSora(`${f.login} — ${yangi === 'bekor' ? 'BLOKLASH (tizimga kira olmaydi)' : 'qayta faollashtirish'}`);
    if (!sabab) return;
    const r = await boshqaruvYoz('foydalanuvchi_holat', { foydalanuvchi_id: f.id, holat: yangi, sabab });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };
  const azolik = async (fid: number, kid: number, rol: string | null, savol: string) => {
    const sabab = await sababSora(savol); if (!sabab) return;
    const r = await boshqaruvYoz('azolik', { foydalanuvchi_id: fid, kompaniya_id: kid, rol, sabab });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) { setRolUchun(null); void yukla(); }
  };

  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQidir(q.trim()); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Login, ism yoki email" className="input px-2 py-1.5 text-[13px] max-w-sm" aria-label="Qidirish" />
        <button className="fz-btn" disabled={yuk}>{t('Qidirish')}</button>
      </form>
      {xato && <Xato x={xato} />}
      {d && (
        <div className="fz-table-wrap">
          <table className="fz-table">
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">Foydalanuvchi</th><th className="p-2">Kirish</th><th className="p-2">A‘zoliklar</th><th className="p-2">Holat</th><th className="p-2" /></tr></thead>
            <tbody>
              {d.map((f) => (
                <tr key={f.id} className="border-t border-border/60 align-top">
                  <td className="p-2"><div className="font-medium text-text">{f.ism || f.login}</div><div className="text-[11px] text-text-mute">{f.login}{f.email && f.email !== f.login ? ` · ${f.email}` : ''} · #{f.id} · {vaqt(f.yaratildi)}</div></td>
                  <td className="p-2 text-[12px] text-text-dim">{[f.google && 'Google', f.parol && 'Parol', f.ozi_royxat && 'o‘zi ro‘yxat'].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="p-2">
                    <div className="flex flex-wrap gap-1">
                      {f.azoliklar.map((a) => (
                        <span key={a.azolik_id} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${a.rol === 'superadmin' ? 'border-accent text-accent' : 'border-border text-text-dim'}`}>
                          {a.kompaniya}: <b>{a.rol}</b>
                          <button data-sorovli="" type="button" aria-label={`${a.kompaniya} a'zoligini olib tashlash`} className="text-text-mute hover:text-danger" onClick={() => void azolik(f.id, a.kompaniya_id, null, `${f.login} — ${a.kompaniya} a'zoligini olib tashlash`)}>×</button>
                        </span>
                      ))}
                    </div>
                    {rolUchun?.fid === f.id ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        <select className="input h-7 px-2 text-[12px]" value={rolUchun.kid} onChange={(e) => setRolUchun({ ...rolUchun, kid: e.target.value })} aria-label="Kompaniya">
                          <option value="">Kompaniya…</option>
                          {kompaniyalar.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}
                        </select>
                        <select className="input h-7 px-2 text-[12px]" value={rolUchun.rol} onChange={(e) => setRolUchun({ ...rolUchun, rol: e.target.value })} aria-label="Rol">
                          {ROLLAR.map((r) => <option key={r}>{r}</option>)}
                        </select>
                        <button data-sorovli="" type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={!rolUchun.kid} onClick={() => void azolik(f.id, Number(rolUchun.kid), rolUchun.rol, `${f.login} — ${kompaniyalar.find((k) => k.id === Number(rolUchun.kid))?.nom}: ${rolUchun.rol}`)}>Saqlash</button>
                        <button type="button" className="fz-btn fz-btn--sm" onClick={() => setRolUchun(null)}>Bekor</button>
                      </div>
                    ) : <button type="button" className="mt-1 text-[11px] text-accent hover:underline" onClick={() => setRolUchun({ fid: f.id, kid: '', rol: 'pto' })}>+ rol berish</button>}
                  </td>
                  <td className="p-2"><span className={f.holat === 'faol' ? 'text-ok' : 'text-danger'}>{f.holat === 'faol' ? 'Faol' : 'Bloklangan'}</span></td>
                  <td className="p-2 text-right"><button type="button" className={f.holat === 'faol' ? 'fz-btn fz-btn--danger fz-btn--sm' : 'fz-btn fz-btn--sm'} onClick={() => void holat(f)}>{f.holat === 'faol' ? 'Bloklash' : 'Faollashtirish'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="p-2 text-[11px] text-text-mute">Bloklangan foydalanuvchi qayta kira olmaydi (parol va Google). Ochiq sessiyasi muddati tugaguncha qoladi.</p>
        </div>
      )}
    </div>
  );
}

// ─── STIR tekshiruvi navbati (egasi 08.12): kompaniya darhol ochiladi, STIR keyin tekshiriladi → «tasdiqlangan ✓» ───
function StirNavbat({ d, xato, yangila }: { d: BStirKompaniya[] | null; xato: string | null; yangila: () => void }) {
  const [xabar, setXabar] = useState('');
  const navbat = (d ?? []).filter((x) => x.stir_holat === 'kutilmoqda');
  async function qaror(k: BStirKompaniya, q: 'tasdiqla' | 'rad') {
    let sabab: string | null = null;
    if (q === 'rad') { sabab = await matnSora({ matn: `${k.nom}: ${t('STIR rad etish sababi (egasiga ko‘rinadi):')}`, majburiy: true, kopQator: false }); if (!sabab) return; }
    else if (k.inn_takror > 0 && !(await tasdiqSora({ matn: t('Bu STIR boshqa {n} kompaniyada ham kiritilgan. Baribir tasdiqlaysizmi?', { n: k.inn_takror }) }))) return;
    const r = await boshqaruvYoz('stir_qaror', { kompaniya_id: k.id, qaror: q, sabab, operation_id: yangiOperationId() });
    setXabar(r.ok ? (q === 'tasdiqla' ? t('Tasdiqlandi') : t('Rad etildi')) + ' — ' + k.nom : r.xabar);
    if (r.ok) yangila();
  }
  if (xato) return <Xato x={xato} />;
  if (!d) return null;
  return (
    <section className="karta mb-3 p-3" aria-label={t('STIR tekshiruvi')}>
      <h2 className="mb-1 text-[14px] font-semibold text-text">{t('STIR tekshiruvi')} {navbat.length ? `(${navbat.length})` : ''}</h2>
      <p className="mb-2 text-[12px] text-text-mute">{t('Kompaniya STIR kiritgach shu yerga tushadi. Tasdiqlangach «tasdiqlangan ✓» belgisi chiqadi va tender hamda katta to‘lovlar ochiladi.')}</p>
      {xabar && <p role="status" className="mb-2 text-[12.5px] text-ok">{xabar}</p>}
      {!navbat.length ? <p className="text-[12px] text-text-mute">{t('Tekshiruv kutayotgan kompaniya yo‘q')}</p> : (
        <table className="fz-table"><tbody>
          {navbat.map((k) => (
            <tr key={k.id} className="border-t border-border/60">
              <td className="py-1 text-text">{k.nom}<div className="text-[11px] text-text-mute">#{k.id} · {k.boss ?? '—'}</div></td>
              <td className="py-1 tabular-nums text-text-dim">{k.inn}{k.inn_takror > 0 && <span className="ml-1 text-warn" title={t('Boshqa kompaniyada ham kiritilgan')}>⚠ {k.inn_takror}</span>}</td>
              <td className="py-1 text-right whitespace-nowrap">
                <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" onClick={() => void qaror(k, 'tasdiqla')}>{t('Tasdiqlash')}</button>{' '}
                <button data-sorovli="" type="button" className="fz-btn fz-btn--danger fz-btn--sm" onClick={() => void qaror(k, 'rad')}>{t('Rad etish')}</button>
              </td>
            </tr>
          ))}
        </tbody></table>
      )}
    </section>
  );
}

// ─── Kompaniyalar (obuna yo'q — faqat token) ───
function Kompaniyalar({ d, xato, yukla }: { d: BKompaniya[] | null; xato: string | null; yukla: () => void }) {
  const toldir = async (k: BKompaniya) => {
    const m = await matnSora({ matn: `${k.nom} — nechta token qo'shilsin? (manfiy — tuzatish)`, majburiy: true, kopQator: false });
    if (!m) return; const miqdor = Number(m.replace(/\s/g, '').replace(',', '.'));
    if (!Number.isFinite(miqdor) || miqdor === 0) { toast('Miqdor noto‘g‘ri', 'danger'); return; }
    const izoh = await sababSora(`${k.nom}: ${miqdor > 0 ? '+' : ''}${miqdor} token (to'lov raqami yoki sabab)`); if (!izoh) return;
    const tur = miqdor < 0 ? 'tuzatish' : /bonus|sovg/i.test(izoh) ? 'bonus' : 'toldirish';
    const r = await tokenToldir({ maqsadKompaniyaId: k.id, miqdor, tur, izoh });
    toast(r.ok ? 'Token yozildi' : tokenXato(r), r.ok ? 'ok' : 'danger'); if (r.ok) yukla();
  };
  const [stirYangi, setStirYangi] = useState(0);
  const stir = useOqi<{ kompaniyalar: BStirKompaniya[] }>('stir_navbat', {}, String(stirYangi));
  const stirMap = new Map((stir.d?.kompaniyalar ?? []).map((x) => [x.id, x.stir_holat]));
  if (xato) return <Xato x={xato} />;
  if (!d) return <Yuklanmoqda />;
  return (
    <div className="fz-table-wrap">
      <StirNavbat d={stir.d?.kompaniyalar ?? null} xato={stir.xato} yangila={() => { setStirYangi((x) => x + 1); yukla(); }} />
      <table className="fz-table">
        <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">Kompaniya</th><th className="p-2">Boss</th><th className="p-2 text-right">A‘zo / obyekt</th><th className="p-2 text-right">Balans</th><th className="p-2 text-right">Sarf 30 kun</th><th className="p-2" /></tr></thead>
        <tbody>
          {d.map((k) => (
            <tr key={k.id} className="border-t border-border/60">
              <td className="p-2"><div className="font-medium text-text">{k.nom}<StirBelgi holat={stirMap.get(k.id)} /></div><div className="text-[11px] text-text-mute">#{k.id} · {k.kod}{k.telefon ? ` · ${k.telefon}` : ''} · {vaqt(k.yaratildi)}</div></td>
              <td className="p-2 text-text-dim">{k.boss ?? '—'}</td>
              <td className="p-2 text-right tabular-nums text-text-dim">{k.azolar} / {k.obyektlar}</td>
              <td className="p-2 text-right font-semibold tabular-nums text-text">{son(k.balans)}</td>
              <td className="p-2 text-right tabular-nums text-text-dim">{son(k.sarf_30)}</td>
              <td className="p-2 text-right"><button type="button" className="fz-btn fz-btn--sm" onClick={() => void toldir(k)}>+ Token</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="p-2 text-[11px] text-text-mute">To‘lov qo‘lda tasdiqlanadi: mijoz to‘lagach, «+ Token» (izohga to‘lov raqami).</p>
    </div>
  );
}

// ─── Billing saga: natijasi noma'lum qolgan sarflar (mijoz yakunlamadi ham, qaytarmadi ham) ───
function SagaNavbat() {
  const [yangi, setYangi] = useState(0);
  const { d, xato } = useOqi<{ kutilmoqda: BSagaKutilmoqda[] }>('token_saga', {}, String(yangi));
  const [xabar, setXabar] = useState('');
  async function hal(s: BSagaKutilmoqda, qaror: 'qaytar' | 'yakunlandi') {
    const sabab = await matnSora({ matn: qaror === 'qaytar' ? 'Qaytarish sababi (audit uchun):' : 'Nega yakunlangan deb belgilanmoqda (audit uchun):', boshlangich: qaror === 'qaytar' ? t('Amal natijasi kelmadi') : '' });
    if (sabab == null) return;
    const r = await boshqaruvYoz('token_saga_hal', { sarf_operation_id: s.sarf_operation_id, qaror, sabab });
    setXabar(r.ok ? (qaror === 'qaytar' ? `${son(s.token)} ${t('token qaytarildi')} — ${s.kompaniya}` : t('Yakunlangan deb belgilandi')) : r.xabar);
    if (r.ok) setYangi((x) => x + 1);
  }
  const royxat = d?.kutilmoqda ?? [];
  if (!xato && !royxat.length && !xabar) return null;
  return (
    <section className="karta border-warn/40 p-4">
      <h2 className="mb-1 text-[14px] font-semibold text-text">{t('Qaytarish kutilmoqda')} {royxat.length ? `(${royxat.length})` : ''}</h2>
      <p className="mb-2 text-[12px] text-text-mute">{t('Token yechilgan, lekin amal natijasi 30 daqiqadan beri kelmagan (brauzer yopilgan yoki tarmoq uzilgan). Qaytaring yoki amal bajarilgan bo‘lsa — yakunlangan deb belgilang.')}</p>
      {xato && <Xato x={xato} />}
      {xabar && <p role="status" className="mb-2 text-[12.5px] text-ok">{xabar}</p>}
      {!!royxat.length && <table className="fz-table"><tbody>
        {royxat.map((s) => (
          <tr key={s.sarf_operation_id} className="border-t border-border/60">
            <td className="py-1 text-text-mute">{vaqt(s.yaratildi)}</td>
            <td className="py-1 text-text">{s.kompaniya}<div className="text-[11px] text-text-mute">{s.kim ?? ''}</div></td>
            <td className="py-1 text-text-dim">{s.amal ? (AMAL_NOMI[s.amal] ?? s.amal) : ''}{s.hujjat ? ` · ${s.hujjat}` : ''}</td>
            <td className="py-1 text-right font-semibold tabular-nums text-danger">−{son(s.token)}</td>
            <td className="py-1 text-right whitespace-nowrap">
              <button type="button" className="fz-btn fz-btn--sm" onClick={() => void hal(s, 'qaytar')}>{t('Qaytarish')}</button>{' '}
              <button type="button" className="fz-btn fz-btn--sm" onClick={() => void hal(s, 'yakunlandi')}>{t('Bajarilgan')}</button>
            </td>
          </tr>
        ))}
      </tbody></table>}
    </section>
  );
}

// ─── Token hisobi ───
function TokenHisobi({ kompaniyalar }: { kompaniyalar: BKompaniya[] }) {
  const [kid, setKid] = useState('');
  const { d, xato } = useOqi<BTokenDaftar>('token', { kompaniya_id: kid }, kid);
  return (
    <div className="space-y-3">
      <SagaNavbat />
      <select className="input px-2 py-1.5 text-[13px] max-w-xs" value={kid} onChange={(e) => setKid(e.target.value)} aria-label="Kompaniya filtri">
        <option value="">Barcha kompaniyalar</option>
        {kompaniyalar.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}
      </select>
      {xato && <Xato x={xato} />}
      {d && (
        <>
          <GrafikPanel sarlavha={t('Token oylar bo‘yicha')} ong={t('token')}>
            <OylikUstunlar label={t('Token oylar bo‘yicha')} oylar={[...d.oylar].sort((a, b) => a.oy.localeCompare(b.oy)).slice(-12).map((o) => ({ oy: o.oy, qiymatlar: [o.berilgan, o.sotilgan, o.sarflangan] }))}
              seriyalar={[{ nom: t('Berilgan (oylik+bonus)'), rang: 'var(--info)' }, { nom: t('Sotilgan'), rang: 'var(--ok)' }, { nom: t('Sarflangan'), rang: 'var(--warn)' }]} />
          </GrafikPanel>
          <section className="karta p-4">
            <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Oylar bo‘yicha')}</h2>
            <table className="fz-table">
              <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th>Oy</th><th className="text-right">Berilgan (oylik+bonus)</th><th className="text-right">Sotilgan</th><th className="text-right">Sarflangan</th></tr></thead>
              <tbody>{d.oylar.map((o) => <tr key={o.oy} className="border-t border-border/60"><td className="py-1 text-text">{o.oy}</td><td className="py-1 text-right tabular-nums">{son(o.berilgan)}</td><td className="py-1 text-right tabular-nums">{son(o.sotilgan)}</td><td className="py-1 text-right tabular-nums">{son(o.sarflangan)}</td></tr>)}</tbody>
            </table>
          </section>
          <section className="fz-table-wrap p-4">
            <h2 className="mb-2 text-[14px] font-semibold text-text">Daftar (oxirgi 300, o‘zgarmas)</h2>
            <table className="fz-table"><tbody>
              {d.harakatlar.map((h) => (
                <tr key={h.id} className="border-t border-border/60">
                  <td className="py-1 text-text-mute">{vaqt(h.vaqt)}</td>
                  <td className="py-1 text-text">{h.kompaniya}</td>
                  <td className="py-1 text-text-dim">{TUR_NOMI[h.tur] ?? h.tur}{h.amal ? ` · ${AMAL_NOMI[h.amal] ?? h.amal}` : ''}{h.birlik_soni ? ` (${son(h.birlik_soni)} yach.)` : ''}{h.izoh ? ` — ${h.izoh}` : ''}</td>
                  <td className="py-1 text-text-mute">{h.kim ?? ''}</td>
                  <td className={`py-1 text-right font-semibold tabular-nums ${h.miqdor < 0 ? 'text-danger' : 'text-ok'}`}>{h.miqdor > 0 ? '+' : ''}{son(h.miqdor)}</td>
                </tr>
              ))}
            </tbody></table>
          </section>
        </>
      )}
    </div>
  );
}

// ─── Audit ───
function Audit({ kompaniyalar }: { kompaniyalar: BKompaniya[] }) {
  const [q, setQ] = useState(''); const [qidir, setQidir] = useState(''); const [kid, setKid] = useState('');
  const [qator, setQator] = useState<BAudit[]>([]); const [xato, setXato] = useState<string | null>(null); const [yana, setYana] = useState(false);
  const yukla = useCallback(async (oldin?: number) => {
    const r = await boshqaruvOqi<BAudit[]>('audit', { qidiruv: qidir, kompaniya_id: kid, oldin_id: oldin });
    if (!r.ok) { setXato(r.error); return; }
    setXato(null); setQator((p) => (oldin ? [...p, ...r.natija] : r.natija)); setYana(r.natija.length === 200);
  }, [qidir, kid]);
  useEffect(() => { void yukla(); }, [yukla]);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQidir(q.trim()); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Amal, modul, kim yoki tafsilot" className="input px-2 py-1.5 text-[13px] max-w-sm" aria-label="Auditdan qidirish" />
        <select className="input px-2 py-1.5 text-[13px] max-w-xs" value={kid} onChange={(e) => setKid(e.target.value)} aria-label="Kompaniya filtri">
          <option value="">Barcha kompaniyalar</option>
          {kompaniyalar.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}
        </select>
        <button className="fz-btn">{t('Qidirish')}</button>
      </form>
      {xato && <Xato x={xato} />}
      <div className="fz-table-wrap">
        <table className="fz-table"><tbody>
          {qator.map((a) => (
            <tr key={a.id} className="border-t border-border/60 align-top">
              <td className="whitespace-nowrap p-2 text-text-mute">{vaqt(a.vaqt)}</td>
              <td className="p-2 text-text">{a.amal}<div className="text-[11px] text-text-mute">{a.modul}</div></td>
              <td className="p-2 text-text-dim">{a.kompaniya}{a.obyekt_id ? ` · obyekt #${a.obyekt_id}` : ''}</td>
              <td className="p-2 text-text-dim">{a.kim}</td>
              <td className="p-2 text-text-dim break-all">
                {a.tafsilot}
                {(a.oldin || a.keyin) && (
                  <details className="mt-1" data-testid="audit-oldin-keyin">
                    <summary className="cursor-pointer text-[11px] text-text-mute">{t('Oldin')} / {t('Keyin')}</summary>
                    <div className="mt-1 grid gap-1 text-[11px] sm:grid-cols-2">
                      <pre className="whitespace-pre-wrap rounded bg-bg-soft p-1" aria-label={t('Oldin')}>{a.oldin ? JSON.stringify(a.oldin, null, 1) : '—'}</pre>
                      <pre className="whitespace-pre-wrap rounded bg-bg-soft p-1" aria-label={t('Keyin')}>{a.keyin ? JSON.stringify(a.keyin, null, 1) : '—'}</pre>
                    </div>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </tbody></table>
        {yana && <button type="button" className="fz-btn m-2" onClick={() => void yukla(qator[qator.length - 1]?.id)}>{t('Ko‘proq')}</button>}
      </div>
    </div>
  );
}

// ─── To'lovlar (qo'lda tasdiq; Payme/Click ulanganda — avtomatik) ───
function Tolovlar() {
  const [holat, setHolat] = useState('kutilmoqda');
  const { d, xato, yukla } = useOqi<BTolov[]>('tolovlar', { holat }, holat);
  const hal = async (s: BTolov, qaror: 'tasdiqlandi' | 'rad') => {
    const sabab = qaror === 'rad' ? await sababSora(t('Rad etish sababi'))
      : await tasdiqSora({ sarlavha: t('Toʻlovni tasdiqlash'), matn: t('{k}: {s} soʻm uchun {n} token yozilsinmi? Pul hisobingizga tushganini tekshirdingizmi?', { k: s.kompaniya, s: son(s.summa_som), n: son(s.token) }), tasdiqMatni: t('Tasdiqlash') }) ? 'tasdiq' : null;
    if (!sabab) return;
    const r = await boshqaruvYoz('tolov_hal', { sorov_id: s.id, qaror, sabab: qaror === 'rad' ? sabab : null });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {['kutilmoqda', 'tasdiqlandi', 'rad', ''].map((h) => (
          <button key={h || 'hammasi'} type="button" aria-pressed={holat === h} onClick={() => setHolat(h)}
            className={`rounded-lg border px-3 py-1 text-[12px] ${holat === h ? 'border-accent bg-accent/10 text-text' : 'border-border text-text-dim'}`}>
            {t(h === 'kutilmoqda' ? 'Kutilmoqda' : h === 'tasdiqlandi' ? 'Tasdiqlandi' : h === 'rad' ? 'Rad etildi' : 'Hammasi')}
          </button>
        ))}
      </div>
      {xato && <Xato x={xato} />}
      {d && (d.length === 0 ? <p className="karta p-4 text-[13px] text-text-mute">{t('Soʻrov yoʻq.')}</p> : (
        <div className="fz-table-wrap">
          <table className="fz-table"><tbody>
            {d.map((s) => (
              <tr key={s.id} className="border-t border-border/60 align-top">
                <td className="p-2 text-text-mute">#{s.id}<div className="text-[11px]">{vaqt(s.vaqt)}</div></td>
                <td className="p-2"><div className="text-text">{s.kompaniya}</div><div className="text-[11px] text-text-mute">{s.kim}</div></td>
                <td className="p-2 tabular-nums"><b className="text-text">{son(s.summa_som)} {t('soʻm')}</b><div className="text-[11px] text-text-mute">{son(s.token)} {t('token')} · {s.usul}</div></td>
                <td className="p-2 text-[12px] text-text-dim break-all">{s.tolov_malumot}</td>
                <td className="p-2 text-right whitespace-nowrap">
                  {s.holat === 'kutilmoqda' ? (
                    <>
                      <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" onClick={() => void hal(s, 'tasdiqlandi')}>{t('Tasdiqlash')}</button>
                      <button type="button" className="fz-btn fz-btn--danger fz-btn--sm ml-1" onClick={() => void hal(s, 'rad')}>{t('Rad etish')}</button>
                    </>
                  ) : <span className={s.holat === 'tasdiqlandi' ? 'text-ok' : 'text-danger'}>{t(s.holat === 'tasdiqlandi' ? 'Tasdiqlandi' : s.holat === 'rad' ? 'Rad etildi' : 'Bekor qilindi')}{s.sabab && s.sabab !== 'tasdiq' ? ` — ${s.sabab}` : ''}</span>}
                </td>
              </tr>
            ))}
          </tbody></table>
        </div>
      ))}
      <p className="text-[12px] text-text-mute">{t('Tasdiqlashdan oldin pul kartangiz yoki hisobingizga tushganini tekshiring. Tasdiqlangach tokenlar darhol yoziladi va qaytarib boʻlmaydi (faqat tuzatish bilan).')}</p>
    </div>
  );
}

// ─── Sozlamalar: 1 token narxi, foyda %, sinov bonusi, rekvizit; har amal narxi (tannarx + foyda) ───
function Sozlamalar({ kompaniyaId }: { kompaniyaId: number | null }) {
  const [narxlar, setNarxlar] = useState<TokenNarx[]>([]);
  const [soz, setSoz] = useState<TokenSozlama | null>(null);
  const [demo, setDemo] = useState<number | null>(null);
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  // Narxni sinab ko'rish (egasi 2026-10-17: "har bir yacheyka yoki AI ustamasini o'zim belgilay olay, kerakli narxni sinab ko'rib").
  const [misolKatak, setMisolKatak] = useState('213');
  const [ustama, setUstama] = useState('');
  /** Serverdan o'qilgan holat — pastdagi yagona saqlash paneli «saqlanmagan o'zgarish» sonini shunga nisbatan sanaydi (Asosiy sozlamalar + AI ustamasi). */
  const [aslSoz, setAslSoz] = useState<TokenSozlama | null>(null);
  const [aslUstama, setAslUstama] = useState('');
  const sozMaydon = useRef<HTMLDivElement>(null);
  const [misolUsd, setMisolUsd] = useState('0.03');
  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const h = await tokenHolatOl(kompaniyaId);
    if (h.ok) { setNarxlar(h.natija.narxlar); setSoz(h.natija.sozlama); setAslSoz(h.natija.sozlama); setDemo(h.natija.demo_obyekt_id); }
    const o = await sbT2ObyektlarOlKomp(kompaniyaId);
    if (o.ok) setObyektlar(o.qatorlar ?? []);
    const mk = await markazOl();
    if (mk.ok) { setUstama(String(mk.natija.ustama_foiz)); setAslUstama(String(mk.natija.ustama_foiz)); }
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);
  const ustamaSaqla = async () => {
    const v = Number(ustama);
    if (ustama.trim() === '' || !Number.isFinite(v) || v < 0 || v > 1000) { toast(t('Ustama 0 dan 1000 gacha bo‘lishi kerak'), 'warn'); return false; }
    const r = await ustamaBelgila(null, v);
    if (r.ok) { toast(t('Ustama saqlandi'), 'ok'); void yukla(); return true; }
    toast(r.error, 'danger');
    return false;
  };
  /** AI chaqiruvi mijozga: tannarx $ × (1 + ustama%) × kurs ÷ 1 token narxi, kamida 1 token (server t2_agent_sarf_yoz_v1 bilan bir xil). */
  const aiMisol = (() => {
    const usd = Number(misolUsd); const u = Number(ustama);
    if (!soz || !Number.isFinite(usd) || usd <= 0 || !Number.isFinite(u)) return null;
    const mijozUsd = usd * (1 + u / 100);
    const tok = Math.max(Math.ceil((mijozUsd * soz.usd_kurs) / soz.token_som), 1);
    return { mijozUsd, tok, som: tok * soz.token_som, foydaSom: Math.round((mijozUsd - usd) * soz.usd_kurs) };
  })();
  const katakSoni = Math.max(0, Number(misolKatak) || 0);

  const sozSaqla = async () => {
    if (!soz) return true;
    const r = await boshqaruvYoz('sozlama', { ...soz });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
    return r.ok;
  };
  const narxSaqla = async (n: TokenNarx) => {
    const r = await boshqaruvYoz('narx', { amal_kod: n.amal, asos_som: n.asos_som, birlik: n.birlik, birlik_som: n.birlik_som, min_som: n.min_som, max_som: n.max_som, foyda_foiz: n.foyda_foiz, faol: n.faol });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };
  const sozOzgarish = ozgarishSoni(soz, aslSoz, ['token_som', 'foyda_foiz', 'royxat_bonus_token', 'usd_kurs', 'tolov_rekvizit']);
  const ustamaOzgardi = ustama !== aslUstama;
  /** Bitta panel: o'zgargan bo'limlarni ketma-ket saqlaydi (har birining mavjud saqlash funksiyasi o'zgarmagan). */
  const hammaniSaqla = async () => {
    if (!reportMoneyValidity(sozMaydon.current)) return false;
    if (sozOzgarish > 0 && !(await sozSaqla())) return false;
    if (ustamaOzgardi && !(await ustamaSaqla())) return false;
    return true;
  };
  const bekorHammasi = () => { setSoz(aslSoz); setUstama(aslUstama); };
  const ozgar = <T,>(set: (f: (p: T[]) => T[]) => void, i: number, qism: Partial<T>) => set((p) => p.map((x, j) => (j === i ? { ...x, ...qism } : x)));
  const raqam = (v: string) => (v === '' ? null : Number(v));
  const kir = 'input h-7 px-2';

  if (!kompaniyaId) return <p className="karta p-4 text-text-dim">{t('Sozlamalarni koʻrish uchun yuqorida istalgan kompaniyani tanlang (sozlamalar butun platforma uchun umumiy).')}</p>;
  return (
    <div ref={sozMaydon} className="space-y-3">
      {soz && (
        <section className="karta p-4">
          <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Asosiy sozlamalar')}</h2>
          <div className="grid gap-2 md:grid-cols-4">
            <label className="text-[12px] text-text-dim">{t('1 token narxi (soʻm)')}<MoneyInput numericValue  className={`${kir} mt-1 w-full`} value={soz.token_som} onValueChange={(moneyValue) => setSoz({ ...soz, token_som: Number(moneyValue) })} /></label>
            <label className="text-[12px] text-text-dim">{t('Foyda foizi (umumiy, %)')}<input type="number" className={`${kir} mt-1 w-full`} value={soz.foyda_foiz} onChange={(e) => setSoz({ ...soz, foyda_foiz: Number(e.target.value) })} /></label>
            <label className="text-[12px] text-text-dim">{t('Sinov bonusi (bir marta, token)')}<input type="number" className={`${kir} mt-1 w-full`} value={soz.royxat_bonus_token} onChange={(e) => setSoz({ ...soz, royxat_bonus_token: Number(e.target.value) })} /></label>
            <label className="text-[12px] text-text-dim">{t('Dollar kursi (AI tannarxi uchun)')}<MoneyInput numericValue  className={`${kir} mt-1 w-full`} value={soz.usd_kurs} onValueChange={(moneyValue) => setSoz({ ...soz, usd_kurs: Number(moneyValue) })} /></label>
          </div>
          <label className="mt-2 block text-[12px] text-text-dim">{t('Toʻlov rekvizitlari (foydalanuvchilarga koʻrinadi: karta raqami, egasi, bank, hisob raqam)')}
            <textarea rows={3} className="input mt-1 w-full px-2 py-1.5 text-[13px]" value={soz.tolov_rekvizit ?? ''} onChange={(e) => setSoz({ ...soz, tolov_rekvizit: e.target.value })} />
          </label>
          {!(soz.tolov_rekvizit ?? '').trim() && <p className="mt-1 text-[12px] text-warn" role="status" data-testid="rekvizit-bosh">{t('Rekvizit kiritilmagan: mijozlar token sotib ololmaydi (ularga «Administrator rekvizitlarni hali kiritmagan» deb chiqadi).')}</p>}
        </section>
      )}
      <section className="fz-table-wrap p-4">
        <h2 className="mb-1 text-[14px] font-semibold text-text">{t('Amallar narxi: tannarx + foyda')}</h2>
        <p className="mb-2 text-[12px] text-text-mute">{t('Yakuniy = (asosiy + har birlik boʻlagi × narx) × (1 + foyda%), keyin min/max. Foyda boʻsh — umumiy foiz. Oʻzgarish faqat keyingi sarflarga taʼsir qiladi.')}</p>
        <p className="mb-2 text-[12px] text-text-mute">{t('Hujjatlarda birlik — tizim oʻzi hisoblagan katak (formula). Matn va hujjatdan koʻchirilgan sonlar sanalmaydi. Masalan, 43 qatorli F2 da 213 ta hisoblangan katak bor.')}</p>
        <label className="mb-2 flex items-center gap-2 text-[12px] text-text-dim">{t('Sinov: hujjatdagi hisoblangan kataklar soni')}
          <input type="number" min={0} className={`${kir} w-28`} value={misolKatak} onChange={(e) => setMisolKatak(e.target.value)} aria-label={t('Sinov: hujjatdagi hisoblangan kataklar soni')} />
          <span className="text-text-mute">{t('— qiymatlarni oʻzgartiring, «Misol» ustuni darhol yangilanadi (saqlamaguncha hech narsa oʻzgarmaydi)')}</span>
        </label>
        <table className="fz-table">
          <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th>{t('Amal')}</th><th>{t('Asosiy (soʻm)')}</th><th>{t('Birlik')}</th><th>{t('Har birlik (soʻm)')}</th><th>{t('Min')}</th><th>{t('Max')}</th><th>{t('Foyda %')}</th><th>{t('Misol')}</th><th /></tr></thead>
          <tbody>{narxlar.map((n, i) => {
            const misolN = n.tur === 'ai' ? 10000 : katakSoni;
            const m = soz ? narxHisob({ ...n, faol: true }, misolN, soz) : null;
            return (
              <tr key={n.amal} className="border-t border-border/60">
                <td className="py-1 pr-2 text-text">{t(n.nom)}</td>
                <td className="py-1"><MoneyInput numericValue  className={`${kir} w-24`} value={n.asos_som} onValueChange={(moneyValue) => ozgar(setNarxlar, i, { asos_som: Number(moneyValue) })} aria-label={t('Asosiy (soʻm)')} /></td>
                <td className="py-1"><input type="number" className={`${kir} w-20`} value={n.birlik} onChange={(e) => ozgar(setNarxlar, i, { birlik: Number(e.target.value) })} aria-label={t('Birlik')} /></td>
                <td className="py-1"><MoneyInput numericValue  className={`${kir} w-20`} value={n.birlik_som} onValueChange={(moneyValue) => ozgar(setNarxlar, i, { birlik_som: Number(moneyValue) })} aria-label={t('Har birlik (soʻm)')} /></td>
                <td className="py-1"><MoneyInput numericValue  className={`${kir} w-24`} value={n.min_som} onValueChange={(moneyValue) => ozgar(setNarxlar, i, { min_som: Number(moneyValue) })} aria-label={t('Min')} /></td>
                <td className="py-1"><MoneyInput numericValue  className={`${kir} w-24`} value={n.max_som ?? ''} onValueChange={(moneyValue) => ozgar(setNarxlar, i, { max_som: raqam(moneyValue) })} aria-label={t('Max')} /></td>
                <td className="py-1"><input type="number" className={`${kir} w-16`} value={n.foyda_foiz ?? ''} placeholder={soz ? String(soz.foyda_foiz) : ''} onChange={(e) => ozgar(setNarxlar, i, { foyda_foiz: raqam(e.target.value) })} aria-label={t('Foyda %')} /></td>
                <td className="py-1 pr-2 tabular-nums text-text-dim whitespace-nowrap">{m ? `${son(misolN)} → ${son(m.yakuniy_som)} = ${son(m.token)} ${t('token')}` : '—'}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  <label className="mr-1 text-[11px] text-text-mute"><input type="checkbox" checked={n.faol} onChange={(e) => ozgar(setNarxlar, i, { faol: e.target.checked })} /> {t('faol')}</label>
                  <button type="button" className="fz-btn fz-btn--sm" onClick={(e) => { if (reportMoneyValidity(e.currentTarget.closest('tr'))) void narxSaqla(n); }}>{t('Saqlash')}</button>
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </section>
      <section className="karta p-4" aria-label={t('AI ustamasi')}>
        <h2 className="mb-1 text-[14px] font-semibold text-text">{t('AI ustamasi')}</h2>
        <p className="mb-2 text-[12px] text-text-mute">{t('Mijozdan olinadigan AI narxi = provayder haqiqiy sarfi × (1 + ustama%) → soʻm → token (kamida 1 token). Kompaniyaga alohida ustama — AI markazi → Xarajat.')}</p>
        <div className="flex flex-wrap items-end gap-3 text-[12px] text-text-dim">
          <label className="flex flex-col gap-1">{t('Standart ustama (%)')}<input type="number" min={0} max={1000} className={`${kir} w-28`} value={ustama} onChange={(e) => setUstama(e.target.value)} /></label>
          <label className="flex flex-col gap-1">{t('Sinov: bitta AI javob tannarxi ($)')}<MoneyInput  min={0} step="0.001" className={`${kir} w-28`} value={misolUsd} onValueChange={(moneyValue) => setMisolUsd(moneyValue)} /></label>
        </div>
        {aiMisol && <p className="mt-2 text-[12px] tabular-nums text-text" data-testid="ai-misol">{t('Misol: ${u} tannarx → mijozga ${m} = {s} soʻm = {n} token (foyda ≈ {f} soʻm)', { u: misolUsd, m: aiMisol.mijozUsd.toFixed(4), s: son(aiMisol.som), n: son(aiMisol.tok), f: son(aiMisol.foydaSom) })}</p>}
      </section>
      <section className="karta p-4">
        <h2 className="mb-1 text-[14px] font-semibold text-text">{t('Demo obyekt (yangi foydalanuvchilarga nusxalanadi)')}</h2>
        <p className="mb-2 text-[12px] text-warn">{t('Diqqat: tanlangan obyekt smetasi (narxlari bilan) har yangi foydalanuvchiga koʻrinadi. Kichik namuna obyekt tavsiya etiladi — katta obyekt roʻyxatni sekinlashtiradi.')}</p>
        <select className="input max-w-md px-2 py-1.5 text-[13px]" value={demo ?? ''} aria-label={t('Demo obyekt')}
          onChange={async (e) => { const v = e.target.value ? Number(e.target.value) : null; const r = await demoManbaBelgila(v); toast(r.ok ? 'Demo manba saqlandi' : tokenXato(r), r.ok ? 'ok' : 'danger'); if (r.ok) setDemo(v); }}>
          <option value="">{t('Demo yoʻq')}</option>
          <ObyektOptionlari obyektlar={obyektlar} />
          {demo != null && !obyektlar.some((o) => o.id === demo) && <option value={demo}>#{demo}</option>}
        </select>
      </section>
      <SaqlashPaneli kalit="boshqaruv-sozlamalar" soni={sozOzgarish + (ustamaOzgardi ? 1 : 0)} saqla={hammaniSaqla} bekor={bekorHammasi} />
    </div>
  );
}

// ─── Funksiyalar va tizim ───
function Funksiyalar() {
  const havolalar = [
    { yol: '/admin/sayt-xaritasi', nom: 'Sayt xaritasi', izoh: 'Barcha sahifalar, ular nimani o‘qiydi/yozadi' },
    { yol: '/admin/ai-agentlar', nom: 'AI ishchilar (kompaniya)', izoh: 'Kompaniya agentlari: ishga tushirish va tasdiq' },
    { yol: '/admin/hujjat-dizayn', nom: 'Hujjatlar dizayni', izoh: 'Har hujjat turining rang mavzusi' },
    { yol: '/admin/korzinka', nom: 'Korzinka', izoh: 'O‘chirilganlarni tiklash' },
  ];
  return (
    <div className="space-y-3">
      <section className="grid gap-2 md:grid-cols-5">
        {havolalar.map((h) => <Link key={h.yol} to={h.yol} className="karta block p-3 hover:border-accent"><div className="text-[13px] font-semibold text-text">{h.nom}</div><div className="text-[11px] text-text-mute">{h.izoh}</div></Link>)}
      </section>
      <p className="text-[12px] text-text-mute">Quyida — funksiyalarni yoqish/o‘chirish (kompaniya yoki butun platforma), kill-switch, tizim salomatligi, fon ishlari va hodisalar.</p>
      <Suspense fallback={<Yuklanmoqda />}><SystemControlPage /></Suspense>
    </div>
  );
}

function Xato({ x }: { x: string }) { return <section role="alert" className="fz-note fz-note--danger">{x}</section>; }
function Yuklanmoqda() { return <Skelet qatorlar={4} />; }

export default function BoshqaruvPanel() {
  const { joriy, superadmin } = useKompaniya() as ReturnType<typeof useKompaniya> & { superadmin?: boolean };
  const [bolim, setBolim] = useState<Bolim>('pult');
  const komp = useOqi<BKompaniya[]>('kompaniyalar', {}, '');

  if (komp.xato && /superadmin/i.test(komp.xato)) {
    return <Sahifa sarlavha={t('Boshqaruv paneli')} tavsif={t('Platforma boshqaruvi')}><Xato x={t('Bu panel faqat platforma superadmini uchun.')} /></Sahifa>;
  }
  return (
    <Sahifa sarlavha={t('Boshqaruv paneli')} tavsif={t('Butun platforma: foydalanuvchilar, kompaniyalar, token hisobi, audit, sozlamalar va funksiyalar')} onYangila={() => void komp.yukla()} yangilanmoqda={komp.yuk}>
      <div className="mb-3 flex items-center gap-2 text-[12px] text-text-mute"><Crown size={14} className="text-accent" aria-hidden="true" />{t('Faqat siz ko‘rasiz')}{superadmin === false ? ` (${t('superadmin emas')})` : ''} · {t('har o‘zgarish sabab bilan auditga yoziladi')}</div>
      <nav className="mb-4 flex flex-wrap gap-1 border-b border-border pb-3" aria-label={t('Boshqaruv bo‘limlari')}>
        {BOLIMLAR.map(({ id, nom, Ikonka }) => (
          <button key={id} type="button" onClick={() => setBolim(id)} aria-pressed={bolim === id}
            className={`fz-btn fz-btn--sm ${bolim === id ? 'fz-btn--primary' : 'fz-btn--ghost'}`}>
            <Ikonka aria-hidden="true" />{t(nom)}
          </button>
        ))}
      </nav>
      {bolim === 'pult' && <PultBolimi kompaniyalar={komp.d} kompaniyaId={joriy?.id ?? null} />}
      {bolim === 'umumiy' && <Umumiy />}
      {bolim === 'foydalanuvchilar' && <Foydalanuvchilar kompaniyalar={komp.d ?? []} />}
      {bolim === 'kompaniyalar' && <Kompaniyalar d={komp.d} xato={komp.xato} yukla={() => void komp.yukla()} />}
      {bolim === 'tolovlar' && <Tolovlar />}
      {bolim === 'obuna' && <ObunaPult />}
      {bolim === 'token' && <TokenHisobi kompaniyalar={komp.d ?? []} />}
      {bolim === 'audit' && <Audit kompaniyalar={komp.d ?? []} />}
      {bolim === 'sozlamalar' && <><Sozlamalar kompaniyaId={joriy?.id ?? null} /><Suspense fallback={<Yuklanmoqda />}><YukTariflari kompaniyaId={null} /></Suspense></>}
      {bolim === 'katalog' && <Suspense fallback={<Yuklanmoqda />}><div className="space-y-4"><NarxIndeksPaneli /><CatalogReleasePanel /></div></Suspense>}
      {bolim === 'ai' && <Suspense fallback={<Yuklanmoqda />}><AiMarkaz kompaniyalar={(komp.d ?? []).map((k) => ({ id: k.id, nom: k.nom }))} /></Suspense>}
      {bolim === 'kamchilik' && <KamchilikNavbat />}
      {bolim === 'schetlar' && <SchetlarPult />}
      {bolim === 'shubhali' && <div className="space-y-6"><ShubhaliJuftliklar /><ShubhaliRoyxatlar /><BahoNazorat /><RozilikBolimi /></div>}
      {bolim === 'muhandis' && <Suspense fallback={<Yuklanmoqda />}><AiMuhandis /></Suspense>}
      {bolim === 'funksiyalar' && <div className="space-y-6"><XaritaHisobi /><Funksiyalar /></div>}
      {bolim === 'telegram' && <Suspense fallback={<Yuklanmoqda />}><TelegramBotPanel /></Suspense>}
    </Sahifa>
  );
}


/* ───────── Qobiq (F4): «Pult» qatlami — yuqoridagi MAVJUD bo'limlarning o'zi (AI muhandis, Funksiyalar va tizim — olib tashlangan) ───────── */
export type PultBolimKod = 'kompaniyalar' | 'foydalanuvchilar' | 'tarif' | 'ai' | 'audit' | 'soglik' | 'kontent';

export function PultQatlamBolimi({ bolim }: { bolim: PultBolimKod }) {
  const { joriy } = useKompaniya();
  const komp = useOqi<BKompaniya[]>('kompaniyalar', {}, '');
  if (komp.xato && /superadmin/i.test(komp.xato)) return <Xato x={t('Bu bo‘lim faqat platforma superadmini uchun.')} />;
  const royxat = komp.d ?? [];
  return (
    <div className="flex flex-col gap-4" data-testid={`pult-${bolim}`}>
      {bolim === 'kompaniyalar' && <><PultBolimi kompaniyalar={komp.d} kompaniyaId={joriy?.id ?? null} /><Kompaniyalar d={komp.d} xato={komp.xato} yukla={() => void komp.yukla()} /></>}
      {bolim === 'foydalanuvchilar' && <Foydalanuvchilar kompaniyalar={royxat} />}
      {bolim === 'tarif' && <><Tolovlar /><TokenHisobi kompaniyalar={royxat} /><Sozlamalar kompaniyaId={joriy?.id ?? null} /><Suspense fallback={<Yuklanmoqda />}><YukTariflari kompaniyaId={null} /></Suspense></>}
      {bolim === 'ai' && <Suspense fallback={<Yuklanmoqda />}><AiMarkaz kompaniyalar={royxat.map((k) => ({ id: k.id, nom: k.nom }))} /></Suspense>}
      {bolim === 'audit' && <Audit kompaniyalar={royxat} />}
      {bolim === 'soglik' && <><XaritaHisobi /><Umumiy /><Suspense fallback={<Yuklanmoqda />}><TelegramBotPanel /></Suspense></>}
      {bolim === 'kontent' && <Suspense fallback={<Yuklanmoqda />}><div className="space-y-4"><NarxIndeksPaneli /><CatalogReleasePanel /></div></Suspense>}
    </div>
  );
}