/**
 * Suhbatlar — QURAI ichki messenger (M1). Chapda suhbatlar ro'yxati, o'ngda ochiq suhbat. Real vaqt — WebSocket
 * (`/api/suhbat-ws`), uzilganda HTTP'ga o'tadi. Bu faylda — ro'yxat va yangi suhbat; oyna — SuhbatOynasi, qator — RoyxatQator, yuborish navbati — navbat.ts.
 * Dizayn QURAI'niki (Tailwind + lucide), Telegram ko'rinishi nusxalanmaydi. ADR: docs/architecture/SUHBAT_ADR_2026-12.md.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, ArrowLeft, CheckCheck, HardHat, Lock, MessageSquarePlus, Pin, Search, X } from 'lucide-react';
import { t } from '../i18n/til';
import { qidiruvKaliti } from '../i18n/lotin-kirill';
import { toast } from '../umumiy/ui/Toast';
import { BOSH_HOLAT, jamiOqilmagan, qadalganOldin, reducer, royxatFiltr, sozlamasi, suhbatNomi, type Profil, type RoyxatElement, type SuhbatSozlama } from './holat';
import { suhbatApi, type Odam } from './api';
import { pushMarkaz } from '../push/pushMarkaz';
import { MaxfiylikOynasi } from './Maxfiylik';
import { nusxala } from './Havola';
import { qoralamalarOl, qoralamalarYoz, xatoMatn } from './yordamchi';
import { useNavbat } from './navbat';
import { Avatar } from './Umumiy';
import { SuhbatQator } from './RoyxatQator';
import { SuhbatOynasi } from './SuhbatOynasi';
import { XabarNatijalari } from './Oynalar';
import { chipFiltr, suhbatChiplari, type BoshChipKod, type SuhbatChipKod } from '../qobiq/reestr';
import { aralashRoyxat, boshChiplari, boshQismlari, chatKaliti, korinadiganObyektlar, nisbiVaqt, obyektKaliti, type AralashQator, type BoshObyekt } from '../qobiq/bosh';
import { suhbatGuruhla } from '../qobiq/suhbat-guruh';
import { SuhbatDaraxt } from './SuhbatDaraxt';
import { daraxtFiltr, daraxtQur, type IerarxiyaManba } from '../lib/obyekt-ierarxiya';
import { IyerarxiyaRoyxat } from '../umumiy/ui/IyerarxiyaRoyxat';
import { yolMatni } from '../umumiy/ui/useIyerarxiya';

const NOMALUM = 'Suhbat';

const RoyxatSarlavha = ({ nom, son }: { nom: string; son?: number }) => (
  <h2 className="flex items-center gap-2 px-3 pb-1 pt-3 text-[13px] font-semibold text-text-dim"><span className="flex-1">{nom}</span>{son != null && <span className="tabular-nums">{son}</span>}</h2>
);

/** Qobiq «Bosh»: qadalganlar, obyektlar daraxti (loyiha › shartnoma › obyekt › razdel) va suhbatlar — alohida bo'limlarda; o'ng oyna chat ochilmaganda `oyna`. */
export type BoshProps = {
  qidiruv: string; obyektlar: BoshObyekt[]; pinlar: string[]; onPin(kalit: string): void;
  chiplar: { kod: BoshChipKod; nom: string }[]; tepa: ReactNode; oyna: ReactNode;
  /** Aylanadigan ro'yxat boshida (ulashilgan obyektlar). */ royxatBoshi?: ReactNode; oynaOchiq: boolean;
  faolObyekt: number | null; onObyekt(id: number): void; bosEkran: ReactNode;
  /** Obyektlar ro'yxati hali o'qilyapti: «hech narsa yo'q» deyilmaydi. */ obyektYuklanmoqda?: boolean;
  /** Loyiha/shartnoma/razdel bog'lanishlari (null — hali o'qilmagan: oddiy ro'yxat); `joy` — ochiq/yopiq holat xotirasi. */
  iyerarxiya: IerarxiyaManba | null; joy: string; onRazdel?(obyektId: number, razdelId: number): void;
};

/** `qobiq` — yangi Qobiq (/q) ichida: balandlik qobiq beradi, ro'yxat tepasida filtr chiplari chiqadi, «+» → ?yangi=1. */
export default function SuhbatlarSahifa({ qobiq = false, bosh, tepa }: { qobiq?: boolean; bosh?: BoshProps; /** Ro'yxat tepasidagi qadalgan qator (Suhbat bo'limi: «Bitimlar»). */ tepa?: ReactNode } = {}) {
  const [h, dispatch] = useReducer(reducer, BOSH_HOLAT);
  const [params, setParams] = useSearchParams();
  const ochiq = params.get('s');
  const [holat, setHolat] = useState<'yuklanmoqda' | 'tayyor' | 'yopiq' | 'xato'>('yuklanmoqda');
  const [wsOchiq, setWsOchiq] = useState(false);
  const [qidiruv, setQidiruv] = useState('');
  const [yangiOyna, setYangiOyna] = useState(false);
  const [chip, setChip] = useState<SuhbatChipKod>('hammasi');
  const [boshChip, setBoshChip] = useState<BoshChipKod>('hammasi');
  const [maxfiylikOyna, setMaxfiylikOyna] = useState(false);
  const [arxivda, setArxivda] = useState(false);
  const [nishon, setNishon] = useState<{ suhbat: string; seq: number } | null>(null);
  const navbat = useNavbat(h, dispatch, wsOchiq);

  const royxatYukla = useCallback(async () => {
    const r = await suhbatApi.royxat();
    if (r.ok && Array.isArray(r.royxat)) { dispatch({ t: 'royxat_keldi', men: r.men, royxat: r.royxat, profillar: r.profillar ?? {}, sozlamalar: r.sozlamalar }); setHolat('tayyor'); }
    // Ochiq suhbat aloqa uzilganda yopilib qolmasin: ro'yxat allaqachon bor bo'lsa eskisi turaveradi
    else setHolat(s => (s === 'tayyor' ? s : !r.ok && r.code === 'SUHBAT_OCHIQ_EMAS' ? 'yopiq' : 'xato'));
  }, []);

  useEffect(() => { void royxatYukla(); }, [royxatYukla]);

  // Qobiqdagi «+ → Yangi chat»: mavjud «Yangi suhbat» oynasini ochadi (qidiruv parametri tozalanadi).
  const yangiSorov = params.get('yangi');
  useEffect(() => {
    if (!yangiSorov) return;
    setYangiOyna(true);
    setParams(p => { const n = new URLSearchParams(p); n.delete('yangi'); return n; }, { replace: true });
  }, [yangiSorov, setParams]);

  // Taklif havolasi (?havola=KOD): server tekshiradi (muddat, bekor, blok), Worker a'zo qiladi
  const havolaKod = params.get('havola');
  useEffect(() => {
    if (!havolaKod) return;
    void suhbatApi.havolaKirish(havolaKod).then(async r => {
      if (r.ok) { dispatch({ t: 'profillar', profillar: r.profillar }); await royxatYukla(); setParams(p => { const n = new URLSearchParams(p); n.delete('havola'); n.set('s', r.info.id); return n; }); }
      else { toast(t('Taklif havolasi yaroqsiz yoki muddati o‘tgan.'), 'danger'); setParams(p => { const n = new URLSearchParams(p); n.delete('havola'); return n; }); }
    });
  }, [havolaKod, royxatYukla, setParams]);

  useEffect(() => {
    if (holat !== 'tayyor') return;
    /* F3: bitta bo'lishilgan WebSocket (push markazi) — qobiq nishonlari bilan bir socket; bu sahifa o'z ulanishini ochmaydi. */
    const yop = pushMarkaz.abuna();
    const offF = pushMarkaz.tingla(f => dispatch({ t: 'server', f }));
    let oldingi = pushMarkaz.snap().ochiq;
    const offS = pushMarkaz.snapTingla(() => { const ochiqmi = pushMarkaz.snap().ochiq; if (ochiqmi === oldingi) return; oldingi = ochiqmi; setWsOchiq(ochiqmi); });
    const offQ = pushMarkaz.qaytaTingla(() => { void royxatYukla(); });
    setWsOchiq(pushMarkaz.snap().ochiq);
    return () => { offF(); offS(); offQ(); yop(); };
  }, [holat, royxatYukla]);

  const och = (id: string | null) => setParams(p => {
    const n = new URLSearchParams(p);
    if (id) { n.set('s', id); if (bosh) for (const x of ['o', 'tab', 'k', 'ai', 'bar']) n.delete(x); } else n.delete('s');
    return n;
  }, { replace: false });

  /* Qoralamalar: suhbat almashsa ham, varaq yopilsa ham saqlanadi (shu qurilmada, shu foydalanuvchi uchun). */
  const [qoralamalar, setQoralamalar] = useState<Record<string, string>>({});
  const menRef = useRef<number | null>(null);
  useEffect(() => { if (h.men != null && menRef.current !== h.men) { menRef.current = h.men; setQoralamalar(qoralamalarOl(h.men)); } }, [h.men]);
  const qoralamaYoz = useCallback((id: string, m: string) => setQoralamalar(q => {
    const v = m.trim() ? m : ''; if ((q[id] ?? '') === v) return q;
    const n = { ...q }; if (v) n[id] = v; else delete n[id];
    if (menRef.current != null) qoralamalarYoz(menRef.current, n);
    return n;
  }), []);
  const sozla = useCallback(async (id: string, q: Partial<SuhbatSozlama>) => {
    const r = await suhbatApi.sozla(id, q);
    if (r.ok && r.sozlama) dispatch({ t: 'sozlandi', suhbat: id, sozlama: r.sozlama }); else toast(xatoMatn(r.ok ? 'ICHKI_XATO' : r.code), 'danger');
  }, []);
  const profilQosh = useCallback((profillar: Record<string, Profil>) => dispatch({ t: 'profillar', profillar }), []);
  const nishonTugadi = useCallback(() => setNishon(null), []);

  const chiplar = useMemo(() => (qobiq ? suhbatChiplari(h.royxat) : []), [qobiq, h.royxat]);
  const faolChip = chiplar.some(c => c.kod === chip) ? chip : 'hammasi';
  const filtr = useMemo(() => {
    const soz = bosh ? bosh.qidiruv : qidiruv;
    // Arxiv alohida qatorda; qidiruvda esa hammasi chiqadi
    const q = qadalganOldin(h, royxatFiltr(h, soz, qidiruvKaliti, t(NOMALUM))).filter(e => soz.trim() !== '' || sozlamasi(h, e.suhbat).arxiv === arxivda);
    return qobiq && !bosh ? chipFiltr(q, faolChip) : q;
  }, [h, qidiruv, qobiq, faolChip, bosh, arxivda]);
  const arxivSoni = h.royxat.filter(e => sozlamasi(h, e.suhbat).arxiv).length;
  const qidiruvSozi = bosh ? bosh.qidiruv : qidiruv;
  const arxivKorinadi = arxivSoni > 0 && !qidiruvSozi.trim();
  const arxivQatori = arxivKorinadi ? (
    <li><button type="button" data-testid="arxiv-qatori" onClick={() => setArxivda(a => !a)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-medium text-text-dim hover:bg-surface-2">
      {arxivda ? <ArrowLeft size={18} /> : <Archive size={18} />}{arxivda ? t('Arxivdan qaytish') : t('Arxiv: {n} ta suhbat', { n: arxivSoni })}</button></li>
  ) : null;
  const natijalar = h.sozlamalar !== null ? <li><XabarNatijalari h={h} soz={qidiruvSozi} onProfillar={profilQosh} onOch={(suhbat, seq) => { setNishon({ suhbat, seq }); och(suhbat); }} /></li> : null;
  const qatorProps = (e: RoyxatElement) => ({ h, e, tanlangan: e.suhbat === ochiq, qoralama: e.suhbat === ochiq ? undefined : qoralamalar[e.suhbat], onOch: () => och(e.suhbat), onSozla: h.sozlamalar !== null ? (q: Partial<SuhbatSozlama>) => void sozla(e.suhbat, q) : undefined });
  const boshChiplar = bosh ? boshChiplari(bosh.chiplar, korinadiganObyektlar(bosh.obyektlar).length, filtr.length) : [];
  const faolBoshChip = boshChiplar.some(c => c.kod === boshChip) ? boshChip : 'hammasi';
  const aralash = useMemo(() => (bosh
    ? aralashRoyxat(filtr.map(e => ({ id: e.suhbat, vaqt: e.oxirgi_vaqt, nom: suhbatNomi(h, e, t(NOMALUM)), e })), bosh.obyektlar,
      { chip: faolBoshChip, qidiruv: bosh.qidiruv, pinlar: bosh.pinlar })
    : []), [bosh, filtr, h, faolBoshChip]);
  const qismlar = useMemo(() => (bosh ? boshQismlari(aralash, bosh.pinlar) : null), [aralash, bosh]);
  /* Obyektlar daraxti: qidiruv hamma qavat bo'yicha (loyiha, shartnoma, obyekt, razdel). Qadalganlar tepada turadi, bu yerda takrorlanmaydi. */
  const daraxt = useMemo(() => (bosh && faolBoshChip !== 'odamlar'
    ? daraxtFiltr(daraxtQur(korinadiganObyektlar(bosh.obyektlar).filter(o => !bosh.pinlar.includes(obyektKaliti(o.id))).sort((a, b) => b.vaqt - a.vaqt || a.nom.localeCompare(b.nom)).map(o => ({ ...o, loyiha_id: o.loyihaId })), bosh.iyerarxiya), bosh.qidiruv)
    : []), [bosh, faolBoshChip]);
  /* Qadalgan suhbatlar guruhidan qat'i nazar eng tepada, qolganlari guruhlanadi. */
  const guruhlar = useMemo((): { kod: string; nom: string; elementlar: RoyxatElement[] }[] => {
    if (bosh) return [];
    const qadalgan = filtr.filter(e => sozlamasi(h, e.suhbat).qadalgan);
    return [...(qadalgan.length ? [{ kod: 'qadalgan', nom: 'Qadalganlar', elementlar: qadalgan }] : []), ...suhbatGuruhla(filtr.filter(e => !qadalgan.includes(e)))];
  }, [bosh, filtr, h]);
  const element = h.royxat.find(e => e.suhbat === ochiq) ?? null;
  /* Obyekt kontekstida (Bosh ?o= yoki ?obyekt=) yaratilgan YANGI suhbat shu obyektga bog'lanadi; mavjud suhbatga tegilmaydi. */
  const [yangiBog, setYangiBog] = useState<{ suhbat: string; obyektId: number } | null>(null);
  const yangiYozildi = useCallback(() => setYangiBog(null), []);
  const kontekstObyekt = bosh?.faolObyekt ?? (Number(params.get('obyekt')) || null);

  /* Bosh ramkasi suhbat ro'yxatini kutmaydi: har blok o'z yuklanishini ko'rsatadi. */
  if (holat === 'yuklanmoqda' && !bosh) return <div className="p-6 text-sm text-text-dim">{t('Yuklanmoqda…')}</div>;
  /* Bosh sahifada suhbat ishlamasa ham obyektlar, Kutilmoqda va ish tugmalari ochiq qoladi: faqat suhbat qismi xabar beradi. */
  if (holat === 'yopiq' && !bosh) return <div className="p-6 text-sm text-text-dim">{t('Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.')}</div>;
  if (holat === 'xato' && !bosh) {
    return (
      <div className="p-6 text-sm">
        {t('Suhbatlarni yuklab bo‘lmadi.')}{' '}
        <button className="text-[var(--accent-text)] underline" onClick={() => { setHolat('yuklanmoqda'); void royxatYukla(); }}>{t('Qayta urinish')}</button>
      </div>
    );
  }

  const bosOyna = bosh && !ochiq ? bosh.oyna : <div className="m-auto text-sm text-text-dim">{ochiq ? (holat === 'yuklanmoqda' ? t('Yuklanmoqda…') : t('Suhbat topilmadi.')) : t('Suhbatni tanlang')}</div>;
  const boshKutmoqda = !!bosh && (holat === 'yuklanmoqda' || !!bosh.obyektYuklanmoqda);
  return (
    <div className={`flex min-h-0 overflow-hidden border-border bg-surface ${qobiq ? 'h-full flex-1' : 'h-[calc(100dvh-4rem)] rounded-lg border max-md:h-[calc(100dvh-10rem)]'}`}>
      <aside className={`${ochiq || bosh?.oynaOchiq ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-border ${bosh ? 'md:w-[360px] md:flex-shrink-0' : 'md:w-80'}`}>
        <div className="flex items-center gap-2 border-b border-border p-3">
          <h1 className="flex-1 text-base font-semibold">{bosh ? t('Mening ishim') : t('Suhbatlar')}</h1>
          {jamiOqilmagan(h) > 0 && <span className="rounded-full bg-accent px-2 text-xs font-semibold leading-5 text-[var(--on-accent)]">{jamiOqilmagan(h)}</span>}
          <span title={wsOchiq ? t('Onlayn') : t('Ulanmoqda…')} className={`h-2 w-2 rounded-full ${wsOchiq ? 'bg-ok' : 'bg-warn'}`} />
          <button className="rounded p-1.5 hover:bg-surface-2" title={t('Maxfiylik')} aria-label={t('Maxfiylik')} onClick={() => setMaxfiylikOyna(true)}>
            <Lock size={18} />
          </button>
          <button className="rounded p-1.5 hover:bg-surface-2" title={t('Yangi suhbat')} aria-label={t('Yangi suhbat')} onClick={() => setYangiOyna(true)}>
            <MessageSquarePlus size={18} />
          </button>
        </div>
        {!bosh && <label className="m-2 flex items-center gap-2 rounded-md bg-surface-2 px-2 py-1.5">
          <Search size={16} className="text-text-dim" />
          <input className="w-full !border-0 !bg-transparent !px-1 text-sm !shadow-none outline-none" placeholder={t('Qidirish')} value={qidiruv} onChange={e => setQidiruv(e.target.value)} />
        </label>}
        {bosh?.tepa ?? tepa}
        {bosh && holat === 'xato' && <div className="px-3 py-2 text-[13px] text-text-dim" role="status" data-testid="bosh-suhbat-xato">{t('Suhbatlarni yuklab bo‘lmadi.')}{' '}<button type="button" className="text-[var(--accent-text)] underline" onClick={() => void royxatYukla()}>{t('Qayta urinish')}</button></div>}
        {bosh && boshChiplar.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-3 py-2" role="tablist" aria-label={t('Ro‘yxat turi')} data-testid="bosh-chiplar">
            {boshChiplar.map(c => (
              <button key={c.kod} type="button" role="tab" aria-selected={c.kod === faolBoshChip} data-testid={`bosh-chip-${c.kod}`} onClick={() => setBoshChip(c.kod)}
                className={`shrink-0 rounded-full px-3 py-2 text-[13px] font-medium ${c.kod === faolBoshChip ? 'bg-accent text-[var(--on-accent)]' : 'bg-surface-2 text-text'}`}>{t(c.nom)}</button>
            ))}
          </div>
        )}
        {chiplar.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-3 pb-2" role="tablist" aria-label={t('Suhbat turi')} data-testid="suhbat-chiplar">
            {chiplar.map(c => (
              <button key={c.kod} type="button" role="tab" aria-selected={c.kod === faolChip} data-testid={`chip-${c.kod}`} onClick={() => setChip(c.kod)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium ${c.kod === faolChip ? 'bg-accent text-[var(--on-accent)]' : 'bg-surface-2 text-text'}`}>{t(c.nom)}</button>
            ))}
          </div>
        )}
        {bosh ? (
          <ul className="flex-1 overflow-y-auto" data-testid="bosh-royxat">
            {bosh.royxatBoshi && <li>{bosh.royxatBoshi}</li>}
            {arxivQatori}
            {aralash.length === 0 && daraxt.length === 0 && !boshKutmoqda && (bosh.obyektlar.length === 0 && h.royxat.length === 0 && (holat === 'tayyor' || holat === 'yopiq') ? <li>{bosh.bosEkran}</li> : qidiruvSozi.trim() !== '' || faolBoshChip !== 'hammasi' ? <li className="p-4 text-center text-sm text-text-dim">{t('Hech narsa topilmadi.')}</li> : null)}
            {boshKutmoqda && <li role="status" data-testid="bosh-yuklanmoqda" className="flex flex-col gap-2 p-3"><span className="sr-only">{t('Yuklanmoqda…')}</span><span className="skel h-10 w-full" /><span className="skel h-10 w-full" /></li>}
            {(() => { const qatorChiz = (q: AralashQator<{ id: string; vaqt: number; nom: string; e: RoyxatElement }>) => {
              const pinli = bosh.pinlar.includes(q.kalit);
              const pinTugma = (
                <button type="button" aria-label={pinli ? t('Qadashni olib tashlash') : t('Qadab qo‘yish')} aria-pressed={pinli} data-testid={`pin-${q.kalit}`}
                  onClick={() => bosh.onPin(q.kalit)} className={`shrink-0 rounded p-1.5 hover:bg-surface-2 ${pinli ? 'text-[var(--accent-text)]' : 'text-text-dim'}`}><Pin size={16} /></button>
              );
              if (q.tur === 'obyekt') {
                const o = q.obyekt;
                const nv = nisbiVaqt(o.vaqt, Date.now());
                const yol = pinli ? yolMatni({ id: o.id, nom: o.nom, loyiha_id: o.loyihaId }, bosh.iyerarxiya) : '';
                const vaqt = nv.kod === 'bugun' ? t('bugun') : nv.kod === 'kecha' ? t('kecha') : nv.kod === 'kun' ? t('{n} kun oldin', { n: nv.n }) : '';
                const holat = o.holat.kod === 'narxsiz' ? t('{n} qator narxsiz', { n: o.holat.son }) : o.holat.kod === 'qator' ? t('Smeta: {n} qator', { n: o.holat.son }) : t('Smeta hali yuklanmagan');
                return (
                  <div key={q.kalit} className="flex items-center">
                    <button type="button" data-testid={`bosh-obyekt-${o.id}`} onClick={() => bosh.onObyekt(o.id)}
                      className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2 ${bosh.faolObyekt === o.id && !ochiq ? 'bg-surface-2' : ''}`}>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-3)] text-lg" aria-hidden="true"><HardHat size={20} strokeWidth={1.8} /></div>
                      <div className="min-w-0 flex-1">
                        {yol && <div className="truncate text-[13px] text-text-dim">{yol}</div>}
                        <div className="line-clamp-2 break-words text-[15px] font-medium">{o.nom}</div>
                        <div className="truncate text-sm text-text-dim">{holat}{vaqt ? ` · ${vaqt}` : ''}</div>
                      </div>
                      {o.kutilmoqda > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-[var(--on-accent)]">{o.kutilmoqda}</span>}
                    </button>
                    {pinTugma}
                  </div>
                );
              }
              const e = q.chat.e;
              const nom = q.chat.nom;
              return (
                <div key={q.kalit} className="flex items-center">
                  <SuhbatQator {...qatorProps(e)} nom={nom} qadashsiz />
                  {pinTugma}
                </div>
              );
            };
            const kutmoqda = (os: readonly { kutilmoqda: number }[]) => { const n = os.reduce((s, o) => s + o.kutilmoqda, 0); return n > 0 ? <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-[var(--on-accent)]" title={t('Kutilmoqda')}>{n}</span> : null; };
            return (
              <>
                {!!qismlar?.qadalgan.length && <li data-testid="bosh-qadalgan"><RoyxatSarlavha nom={t('Qadalganlar')} />{qismlar.qadalgan.map(qatorChiz)}</li>}
                {daraxt.length > 0 && (
                  <li data-testid="bosh-daraxt"><RoyxatSarlavha nom={t('Obyektlar')} son={daraxt.reduce((n, l) => n + l.soni, 0)} />
                    <IyerarxiyaRoyxat daraxt={daraxt} joy={bosh.joy} tanlangan={bosh.faolObyekt} hammasiOchiq={!!bosh.qidiruv.trim()} belgi={kutmoqda} onRazdel={bosh.onRazdel ? (o, r) => bosh.onRazdel!(o.id, r) : undefined}
                      qator={o => qatorChiz({ tur: 'obyekt', kalit: obyektKaliti(o.id), vaqt: o.vaqt, obyekt: o })} />
                  </li>
                )}
                {!!qismlar?.suhbatlar.length && <li data-testid="bosh-suhbatlar"><RoyxatSarlavha nom={t('Suhbatlar')} son={qismlar.suhbatlar.length} />
                  <ul><SuhbatDaraxt elementlar={qismlar.suhbatlar.flatMap(q => (q.tur === 'chat' ? [q.chat.e] : []))} yangi={yangiBog} onYangiYozildi={yangiYozildi}
                    qator={e => { const q = qismlar.suhbatlar.find(x => x.tur === 'chat' && x.chat.e.suhbat === e.suhbat); return q ? qatorChiz(q) : null; }}
                    aks={<li>{qismlar.suhbatlar.map(qatorChiz)}</li>} /></ul></li>}
              </>
            );
            })()}
            {natijalar}
          </ul>
        ) : (
        <ul className="flex-1 overflow-y-auto" data-testid="suhbat-royxat">
          {arxivQatori}
          {filtr.length === 0 && <li className="p-4 text-center text-sm text-text-dim">{h.royxat.length ? t('Hech narsa topilmadi.') : t('Hali suhbat yo‘q. Yangi suhbat boshlang.')}</li>}
          {(() => {
            const qatorChiz = (e: RoyxatElement) => <SuhbatQator {...qatorProps(e)} nom={suhbatNomi(h, e, t(NOMALUM))} />;
            const chizGuruh = (g: (typeof guruhlar)[number]) => <li key={g.kod} data-testid={`suhbat-guruh-${g.kod}`}>
              {guruhlar.length > 1 && <RoyxatSarlavha nom={t(g.nom)} son={g.elementlar.length} />}
              <ul>{g.elementlar.map(e => <li key={e.suhbat}>{qatorChiz(e)}</li>)}</ul></li>;
            /* Qadalganlar eng tepada o'z guruhida qoladi; qolganlari loyiha › shartnoma › obyekt bo'yicha. */
            const qadalgan = guruhlar.find(g => g.kod === 'qadalgan')?.elementlar ?? [];
            return (
              <SuhbatDaraxt elementlar={filtr} qadalgan={qadalgan} qadalganNom={t('Qadalganlar')} yangi={yangiBog} onYangiYozildi={yangiYozildi}
                qator={qatorChiz} aks={guruhlar.map(chizGuruh)} />
            );
          })()}
          {natijalar}
        </ul>
        )}
      </aside>
      <section className={`${ochiq || bosh?.oynaOchiq ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col ${!qobiq && element ? 'max-md:fixed max-md:inset-0 max-md:z-[60] max-md:bg-surface' : ''}`}>
        {element
          ? <SuhbatOynasi key={element.suhbat} h={h} element={element} dispatch={dispatch} navbat={navbat} qoralama={qoralamalar[element.suhbat] ?? ''} onQoralama={m => qoralamaYoz(element.suhbat, m)}
              nishon={nishon?.suhbat === element.suhbat ? nishon.seq : null} onNishon={nishonTugadi} onSozla={q => void sozla(element.suhbat, q)} onOch={och} orqaga={() => och(null)} />
          : bosOyna}
      </section>
      {maxfiylikOyna && <MaxfiylikOynasi onYop={() => setMaxfiylikOyna(false)} />}
      {yangiOyna && <YangiSuhbat onYop={() => setYangiOyna(false)} onOchildi={(id, profillar) => { dispatch({ t: 'profillar', profillar }); setYangiOyna(false); if (kontekstObyekt && !h.royxat.some(x => x.suhbat === id)) setYangiBog({ suhbat: id, obyektId: kontekstObyekt }); void royxatYukla().then(() => och(id)); }} />}
    </div>
  );
}

function YangiSuhbat({ onYop, onOchildi }: { onYop: () => void; onOchildi: (id: string, profillar: Record<string, Profil>) => void }) {
  const [soz, setSoz] = useState('');
  const [topildi, setTopildi] = useState<Odam[]>([]);
  const [eslatma, setEslatma] = useState('');
  const [yaratildi, setYaratildi] = useState<{ id: string; profillar: Record<string, Profil>; taklif: number[]; nusxa: string | null; yuborildi: number } | null>(null);
  const [guruh, setGuruh] = useState(false);
  const [tanlangan, setTanlangan] = useState<Profil[]>([]);
  const [nom, setNom] = useState('');
  const [band, setBand] = useState(false);

  useEffect(() => {
    const q = soz.trim();
    if (q.replace('@', '').length < 3) { setTopildi([]); return; }
    const taymer = setTimeout(() => { void suhbatApi.qidir(q).then(r => setTopildi(r.ok ? r.royxat : [])); }, 250);
    return () => clearTimeout(taymer);
  }, [soz]);

  const dm = async (p: Profil) => {
    setBand(true);
    const r = await suhbatApi.dm(p.id);
    setBand(false);
    if (r.ok) onOchildi(r.info.id, r.profillar); else toast(xatoMatn(r.code), 'danger');
  };
  const taklifYubor = async () => {
    if (!yaratildi) return;
    setBand(true);
    const r = await suhbatApi.taklifYubor(yaratildi.id, yaratildi.taklif);
    setBand(false);
    if (!r.ok) { toast(xatoMatn(r.code), 'danger'); return; }
    setYaratildi({ ...yaratildi, yuborildi: r.yuborildi.length, nusxa: r.nusxa.length ? r.url : null, taklif: r.nusxa });
    if (r.yuborildi.length) toast(t('{n} kishiga taklif havolasi yuborildi.', { n: r.yuborildi.length }));
  };
  const guruhYarat = async () => {
    if (!nom.trim() || !tanlangan.length) return;
    setBand(true);
    const r = await suhbatApi.guruh(crypto.randomUUID(), nom.trim(), tanlangan.map(p => p.id), null);
    setBand(false);
    if (r.ok) {
      const tk = (r as { taklif_kerak?: number[] }).taklif_kerak ?? [];
      if (tk.length) { setYaratildi({ id: r.info.id, profillar: r.profillar, taklif: tk, nusxa: null, yuborildi: 0 }); return; }
      onOchildi(r.info.id, r.profillar);
    } else {
      const tk = (r as { taklif_kerak?: number[] }).taklif_kerak ?? [];
      if (tk.length) setEslatma(t('Tanlangan odamlar sizni guruhga qo‘shishga ruxsat bermagan. Ularga taklif havolasi yuborish kerak.'));
      else toast(xatoMatn(r.code), 'danger');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={t('Yangi suhbat')} onClick={onYop}>
      <div className="w-full max-w-md rounded-lg bg-surface p-4 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex-1 font-semibold">{guruh ? t('Yangi guruh') : t('Yangi suhbat')}</h2>
          <button className="text-xs text-[var(--accent-text)] underline" onClick={() => setGuruh(g => !g)}>{guruh ? t('Shaxsiy suhbat') : t('Guruh yaratish')}</button>
          <button aria-label={t('Yopish')} onClick={onYop}><X size={18} /></button>
        </div>
        {yaratildi && (
          <div className="mb-3 rounded-md bg-surface-2 p-3 text-sm">
            <p>{t('{n} kishi maxfiylik sozlamasi tufayli guruhga qo‘shilmadi. Ularga taklif havolasini yuborishingiz mumkin.', { n: yaratildi.taklif.length + yaratildi.yuborildi })}</p>
            {yaratildi.nusxa && <p className="mt-1 text-xs text-text-dim">{t('Ba’zilariga xabar yozib bo‘lmaydi — havolani o‘zingiz yuboring.')}</p>}
            <div className="mt-2 flex gap-3 text-xs">
              {yaratildi.taklif.length > 0 && !yaratildi.nusxa && <button disabled={band} className="text-[var(--accent-text)] underline" onClick={() => void taklifYubor()}>{t('Taklif havolasini yuborish')}</button>}
              {yaratildi.nusxa && <button className="text-[var(--accent-text)] underline" onClick={() => void nusxala(yaratildi.nusxa as string)}>{t('Havolani nusxalash')}</button>}
              <button className="text-text-dim underline" onClick={() => onOchildi(yaratildi.id, yaratildi.profillar)}>{t('Tayyor')}</button>
            </div>
          </div>
        )}
        {guruh && !yaratildi && <input className="mb-2 w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm" placeholder={t('Guruh nomi')} value={nom} onChange={e => setNom(e.target.value)} maxLength={128} />}
        <input autoFocus className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm" placeholder={t('Ism, @username yoki telefon (kamida 3 belgi)')} value={soz} onChange={e => setSoz(e.target.value)} />
        {guruh && tanlangan.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {tanlangan.map(p => <span key={p.id} className="flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs text-[var(--accent-text)]">{p.ism}<button aria-label={t('Olib tashlash')} onClick={() => setTanlangan(s => s.filter(x => x.id !== p.id))}><X size={12} /></button></span>)}
          </div>
        )}
        <ul className="mt-2 max-h-64 overflow-y-auto">
          {eslatma && <p className="mt-2 text-xs text-warn">{eslatma}</p>}
          {soz.replace('@', '').trim().length >= 3 && topildi.length === 0 && <li className="p-2 text-sm text-text-dim">{t('Hech kim topilmadi.')}</li>}
          {topildi.map(p => {
            const bor = tanlangan.some(x => x.id === p.id);
            return (
              <li key={p.id}>
                <button disabled={band} className="flex w-full items-center gap-3 rounded px-2 py-1.5 text-left hover:bg-surface-2 disabled:opacity-50"
                  onClick={() => (guruh ? setTanlangan(s => (bor ? s.filter(x => x.id !== p.id) : [...s, p])) : void dm(p))}>
                  <Avatar nom={p.ism} />
                  <span className="flex-1 text-sm">{p.ism}{p.username ? <span className="text-text-dim"> @{p.username}</span> : null}{p.umumiy_kompaniya ? <span className="ml-1 text-xs text-text-dim">· {t('hamkasb')}</span> : null}</span>
                  {guruh && bor && <CheckCheck size={16} className="text-[var(--accent-text)]" />}
                </button>
              </li>
            );
          })}
        </ul>
        {guruh && (
          <button disabled={band || !nom.trim() || !tanlangan.length} className="mt-3 w-full rounded-md bg-accent py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-40" onClick={() => void guruhYarat()}>
            {t('Guruh yaratish')}
          </button>
        )}
      </div>
    </div>
  );
}
