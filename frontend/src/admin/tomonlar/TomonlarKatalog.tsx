/**
 * TomonlarKatalog.tsx — /admin/tomonlar. Tomonlar katalogi (kompaniya, rozilik bergan shaxs/mutaxassis) + Hamkorlarim.
 * Qidirish -> Hamkor bo'lish (handshake, /api/tomon) yoki Yozish (Suhbat DM): 3 bosishgacha.
 * Maxfiylik serverda: katalogda faqat OCHIQ profillar (kompaniya — ochiq_profil, shaxsiy ish joyi — egasi roziligi); telefon/INN/rekvizit chiqmaydi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MessageCircle, Search, UserPlus, Users, Check, X, Star } from 'lucide-react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { StirBelgi } from '../../umumiy/ui/StirBelgi';
import { toast } from '../../umumiy/ui/Toast';
import { suhbatApi } from '../../suhbat/api';
import {
  HAMKOR_XATO, HUDUDLAR, faoliyatOl, hamkorBolish, hamkorlarOl, katalogQidir, tomonProfilOl,
  type Hamkor, type Hamkorlar, type KatalogQator, type TomonProfil, type YonalishVarianti,
} from '../../api/t2-katalog';
import { taklifgaJavob } from '../../api/t2-tomon';
import { t } from '../../i18n/til';

const inp = 'px-2 py-1 text-[13px] rounded border border-border bg-transparent';

/** «Yozish»: Suhbat DM ochiladi va suhbat sahifasiga o'tiladi (kontakt jadvali Suhbatniki — alohida kontakt modeli yo'q). */
function useYozish() {
  const nav = useNavigate();
  return useCallback(async (id: number | null | undefined) => {
    if (!id) { toast(t('Bu tomon bilan suhbat ochib bo‘lmadi'), 'danger'); return; }
    const r = await suhbatApi.dm(id);
    if (r.ok) nav('/admin/suhbatlar?s=' + encodeURIComponent(r.info.id)); else toast(t('Bu tomon bilan suhbat ochib bo‘lmadi'), 'danger');
  }, [nav]);
}

function reytingMatn(r: number | string | null, soni: number | string): string | null {
  const n = r == null ? NaN : Number(r);
  return Number.isFinite(n) && Number(soni) > 0 ? `${n.toFixed(1)} (${Number(soni)})` : null;
}

function Karta({ q, kompaniyaId, nomlar, aloqada, onYangila }: { q: KatalogQator; kompaniyaId: number; nomlar: Map<string, string>; aloqada: boolean; onYangila: () => void }) {
  const yozish = useYozish();
  const [band, setBand] = useState(false);
  const [profil, setProfil] = useState<TomonProfil | null>(null);
  const [yuborildi, setYuborildi] = useState(false);
  const rey = reytingMatn(q.reyting, q.baho_soni);

  const ulan = async () => {
    setBand(true);
    const r = await hamkorBolish(kompaniyaId, q.kompaniya_id);
    setBand(false);
    if (!r.ok) { toast(t(HAMKOR_XATO[r.code ?? ''] ?? 'Taklif yuborilmadi'), 'danger'); return; }
    setYuborildi(true); toast(t('Taklif yuborildi — javob kutilmoqda'), 'ok'); onYangila();
  };
  const batafsil = async () => {
    if (profil) { setProfil(null); return; }
    const r = await tomonProfilOl(kompaniyaId, q.kompaniya_id);
    if (r.ok) setProfil(r.natija.profil); else toast(t('Profil topilmadi'), 'danger');
  };

  return (
    <li className="fz-card flex flex-col gap-2 p-3" data-testid="tomon-karta">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="text-left text-sm font-semibold hover:underline" onClick={() => void batafsil()}>{q.nom}</button>
        <StirBelgi holat={q.stir_holat} />
        <span className="fz-chip">{q.tur === 'shaxs' ? t('Mutaxassis') : t('Kompaniya')}</span>
        {q.hudud && <span className="text-[12px] text-text-dim">{q.hudud}</span>}
        {rey && <span className="inline-flex items-center gap-0.5 text-[12px] text-text-dim"><Star size={12} aria-hidden="true" />{rey}</span>}
      </div>
      {q.yonalishlar.length > 0 && <div className="flex flex-wrap gap-1">{q.yonalishlar.map((y) => <span key={y} className="fz-chip">{nomlar.get(y) ?? y}</span>)}</div>}
      {q.tavsif && <p className="text-[12px] text-text-dim">{q.tavsif}</p>}
      {profil && <div className="rounded border border-border p-2 text-[12px]" data-testid="tomon-profil">
        {profil.tavsif && <p>{profil.tavsif}</p>}
        {profil.tajriba_yil != null && <p>{t('Tajriba')}: {profil.tajriba_yil} {t('yil')}</p>}
        <p>{profil.yonalishlar.map((y) => y.nom).join(', ') || t('Yo‘nalish ko‘rsatilmagan')}</p>
      </div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || aloqada || yuborildi} onClick={() => void ulan()}>
          <UserPlus size={13} /> {aloqada || yuborildi ? t('Taklif yuborilgan') : t('Hamkor bo‘lish')}
        </button>
        <button type="button" className="fz-btn fz-btn--sm" disabled={!q.yozish_id} onClick={() => void yozish(q.yozish_id)}><MessageCircle size={13} /> {t('Yozish')}</button>
      </div>
    </li>
  );
}

function Katalog({ kompaniyaId }: { kompaniyaId: number }) {
  const [matn, setMatn] = useState('');
  const [yonalish, setYonalish] = useState('');
  const [hudud, setHudud] = useState('');
  const [tur, setTur] = useState<'' | 'shaxs' | 'tashkilot'>('');
  const [qatorlar, setQatorlar] = useState<KatalogQator[]>([]);
  const [keyin, setKeyin] = useState<string | null>(null);
  const [holat, setHolat] = useState<'yuklanmoqda' | 'tayyor' | 'xato'>('yuklanmoqda');
  const [yonalishlar, setYonalishlar] = useState<YonalishVarianti[]>([]);
  const [aloqadalar, setAloqadalar] = useState<Set<number>>(new Set());

  const nomlar = useMemo(() => new Map(yonalishlar.map((y) => [y.kalit, y.nom])), [yonalishlar]);
  const yukla = useCallback(async (qoshish: string | null) => {
    setHolat('yuklanmoqda');
    const r = await katalogQidir(kompaniyaId, { matn, yonalish, hudud, tur, keyin: qoshish });
    if (!r.ok) { setHolat('xato'); return; }
    setQatorlar((eski) => (qoshish ? [...eski, ...r.natija.qatorlar] : r.natija.qatorlar));
    setKeyin(r.natija.qatorlar.length ? r.natija.keyin : null); setHolat('tayyor');
  }, [kompaniyaId, matn, yonalish, hudud, tur]);
  const aloqalarniYukla = useCallback(async () => {
    const r = await hamkorlarOl(kompaniyaId);
    if (r.ok) setAloqadalar(new Set(r.natija.aloqalar.map((a) => a.qarshi_kompaniya_id).filter((x): x is number => x != null)));
  }, [kompaniyaId]);

  useEffect(() => { void faoliyatOl(kompaniyaId).then((r) => { if (r.ok) setYonalishlar(r.natija.yonalishlar); }); void aloqalarniYukla(); }, [kompaniyaId, aloqalarniYukla]);
  useEffect(() => { const x = setTimeout(() => void yukla(null), 250); return () => clearTimeout(x); }, [yukla]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="search">
        <label className="flex items-center gap-1"><Search size={14} aria-hidden="true" />
          <input className={inp} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Nom bo‘yicha qidirish')} aria-label={t('Nom bo‘yicha qidirish')} maxLength={80} /></label>
        <select className={inp} value={yonalish} onChange={(e) => setYonalish(e.target.value)} aria-label={t('Faoliyat')}>
          <option value="">{t('Barcha faoliyat')}</option>
          {yonalishlar.map((y) => <option key={y.kalit} value={y.kalit}>{y.nom}</option>)}
        </select>
        <select className={inp} value={hudud} onChange={(e) => setHudud(e.target.value)} aria-label={t('Hudud')}>
          <option value="">{t('Barcha hududlar')}</option>
          {HUDUDLAR.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
        <select className={inp} value={tur} onChange={(e) => setTur(e.target.value as '' | 'shaxs' | 'tashkilot')} aria-label={t('Turi')}>
          <option value="">{t('Hammasi')}</option>
          <option value="tashkilot">{t('Kompaniyalar')}</option>
          <option value="shaxs">{t('Mutaxassislar')}</option>
        </select>
      </div>
      {holat === 'xato' && <p role="alert" className="text-[13px] text-danger">{t('Katalogni o‘qib bo‘lmadi')}</p>}
      {holat === 'tayyor' && qatorlar.length === 0 && <p className="text-[13px] text-text-dim">{t('Hech narsa topilmadi. Tomonlar o‘z profilini ochiq qilganda shu yerda ko‘rinadi.')}</p>}
      <ul className="grid gap-2 md:grid-cols-2">
        {qatorlar.map((q) => <Karta key={q.kompaniya_id} q={q} kompaniyaId={kompaniyaId} nomlar={nomlar} aloqada={aloqadalar.has(q.kompaniya_id)} onYangila={() => void aloqalarniYukla()} />)}
      </ul>
      {keyin && <button type="button" className="fz-btn fz-btn--sm self-start" disabled={holat === 'yuklanmoqda'} onClick={() => void yukla(keyin)}>{t('Yana ko‘rsatish')}</button>}
    </div>
  );
}

const HOLAT_NOMI: Record<string, string> = { taklif: 'Javob kutilmoqda', faol: 'Hamkor', toxtatilgan: 'To‘xtatilgan' };

function HamkorQator({ a, kompaniyaId, onYangila }: { a: Hamkor; kompaniyaId: number; onYangila: () => void }) {
  const yozish = useYozish();
  const [band, setBand] = useState(false);
  const kelgan = a.holat === 'taklif' && !a.men_taklif_qildim;
  const javob = async (qaror: 'qabul' | 'rad') => {
    setBand(true);
    const r = await taklifgaJavob(kompaniyaId, a.id, qaror);
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(qaror === 'qabul' ? t('Hamkorlik qabul qilindi') : t('Taklif rad etildi'), 'ok'); onYangila();
  };
  return (
    <li className="fz-card flex flex-wrap items-center gap-2 p-3" data-testid="hamkor-qator">
      <span className="text-sm font-semibold">{a.qarshi_nom}</span>
      <StirBelgi holat={a.qarshi_stir_holat} />
      <span className="fz-chip">{kelgan ? t('Sizga taklif keldi') : t(HOLAT_NOMI[a.holat] ?? a.holat)}</span>
      <span className="ml-auto flex gap-2">
        {kelgan && <>
          <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void javob('qabul')}><Check size={13} /> {t('Qabul qilish')}</button>
          <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void javob('rad')}><X size={13} /> {t('Rad etish')}</button>
        </>}
        <button type="button" className="fz-btn fz-btn--sm" disabled={!a.qarshi_yozish_id} onClick={() => void yozish(a.qarshi_yozish_id)}><MessageCircle size={13} /> {t('Yozish')}</button>
      </span>
    </li>
  );
}

function Hamkorlarim({ kompaniyaId }: { kompaniyaId: number }) {
  const [d, setD] = useState<Hamkorlar | null>(null);
  const [xato, setXato] = useState(false);
  const yukla = useCallback(async () => {
    const r = await hamkorlarOl(kompaniyaId);
    if (r.ok) { setD(r.natija); setXato(false); } else setXato(true);
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);
  if (xato) return <p role="alert" className="text-[13px] text-danger">{t('Hamkorlar ro‘yxatini o‘qib bo‘lmadi')}</p>;
  if (!d) return <p className="text-[13px] text-text-dim">{t('Yuklanmoqda…')}</p>;
  const kutayotgan = d.aloqalar.filter((a) => a.holat === 'taklif' && !a.men_taklif_qildim);
  const qolgan = d.aloqalar.filter((a) => !kutayotgan.includes(a));
  return (
    <div className="flex flex-col gap-3">
      {d.boshqa_kutayotgan > 0 && <p className="fz-note" role="status">{t('Boshqa ish joylaringizda {n} ta taklif javob kutmoqda — ish joyini almashtirib ko‘ring.', { n: d.boshqa_kutayotgan })}</p>}
      {kutayotgan.length > 0 && <section aria-label={t('Kelgan takliflar')}>
        <h3 className="mb-1 text-sm font-semibold">{t('Kelgan takliflar')} ({kutayotgan.length})</h3>
        <ul className="flex flex-col gap-2">{kutayotgan.map((a) => <HamkorQator key={a.id} a={a} kompaniyaId={kompaniyaId} onYangila={() => void yukla()} />)}</ul>
      </section>}
      <section aria-label={t('Hamkorlarim')}>
        {qolgan.length === 0 && kutayotgan.length === 0
          ? <p className="text-[13px] text-text-dim">{t('Hali hamkor yo‘q. Katalogdan topib «Hamkor bo‘lish» ni bosing.')}</p>
          : <ul className="flex flex-col gap-2">{qolgan.map((a) => <HamkorQator key={a.id} a={a} kompaniyaId={kompaniyaId} onYangila={() => void yukla()} />)}</ul>}
        <p className="mt-2 text-[12px] text-text-dim">{t('Ruxsat (grant) berish va shartnoma bo‘yicha aloqa — Kontragentlar sahifasida.')}</p>
      </section>
    </div>
  );
}

export default function TomonlarKatalog() {
  const { joriy } = useKompaniya();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'hamkorlar' ? 'hamkorlar' : 'katalog';
  const kompaniyaId = joriy?.id ?? null;
  if (!kompaniyaId) return <KompaniyaKerak nima="Tomonlar" />;
  const tablar = [['katalog', 'Katalog', Search], ['hamkorlar', 'Hamkorlarim', Users]] as const;
  return (
    <Sahifa sarlavha={t('Tomonlar')} tavsif={t('Kompaniya yoki mutaxassisni toping va hamkor bo‘ling yoki yozing')}>
      <div role="tablist" aria-label={t('Tomonlar')} className="mb-3 flex gap-1 border-b border-border">
        {tablar.map(([k, nom, Ik]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setParams({ tab: k }, { replace: true })}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-medium ${tab === k ? 'border-accent text-text' : 'border-transparent text-text-dim hover:text-text'}`}>
            <Ik size={14} /> {t(nom)}
          </button>
        ))}
      </div>
      {tab === 'katalog' ? <Katalog kompaniyaId={kompaniyaId} /> : <Hamkorlarim kompaniyaId={kompaniyaId} />}
    </Sahifa>
  );
}
