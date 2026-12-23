/**
 * Suhbatlar — QURAI ichki messenger (M1). Chapda suhbatlar ro'yxati, o'ngda ochiq suhbat. Real vaqt — WebSocket
 * (`/api/suhbat-ws`), uzilganda HTTP'ga o'tadi; yuborilmagan xabar navbatda qoladi va ulanish tiklanganda qayta ketadi.
 * Dizayn QURAI'niki (Tailwind + lucide), Telegram ko'rinishi nusxalanmaydi. ADR: docs/architecture/SUHBAT_ADR_2026-12.md.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCheck, Clock, HardHat, Lock, MessageSquarePlus, Pin, RotateCw, Reply, Search, Send, Users, X } from 'lucide-react';
import { t, tilLocale } from '../i18n/til';
import { qidiruvKaliti } from '../i18n/lotin-kirill';
import { toast } from '../umumiy/ui/Toast';
import { BOSH_HOLAT, jamiOqilmagan, reducer, royxatFiltr, suhbatNomi, type Kutilayotgan, type Profil, type RoyxatElement, type Xabar } from './holat';
import { suhbatApi, type Faollik, type Odam } from './api';
import { pushMarkaz } from '../push/pushMarkaz';
import type { WsKlient } from '../../../workers/suhbat/src/kontrakt';

/** Xabar yuboruvchi (bo'lishilgan push markazi): ulanish yo'q bo'lsa false — chaqiruvchi HTTP'ga o'tadi. */
type Yuboruvchi = { yubor(f: WsKlient): boolean };
import { MaxfiylikOynasi } from './Maxfiylik';
import { HavolaOynasi, nusxala } from './Havola';
import { chipFiltr, suhbatChiplari, type BoshChipKod, type SuhbatChipKod } from '../qobiq/reestr';
import { aralashRoyxat, boshChiplari, boshQismlari, chatKaliti, korinadiganObyektlar, nisbiVaqt, obyektKaliti, type AralashQator, type BoshObyekt } from '../qobiq/bosh';
import { suhbatGuruhla } from '../qobiq/suhbat-guruh';
import { SuhbatDaraxt } from './SuhbatDaraxt';
import { daraxtFiltr, daraxtQur, type IerarxiyaManba } from '../lib/obyekt-ierarxiya';
import { IyerarxiyaRoyxat } from '../umumiy/ui/IyerarxiyaRoyxat';
import { yolMatni } from '../umumiy/ui/useIyerarxiya';

const XATO: Record<string, string> = {
  RUXSAT_YOQ: 'Bu odam bilan yozishib bo‘lmaydi: u maxfiylik sozlamasini cheklagan yoki sizni bloklagan.',
  LIMIT: 'Juda ko‘p qidiruv. Birozdan keyin urinib ko‘ring.',
  AZO_EMAS: 'Siz bu suhbat a’zosi emassiz.',
  KOMPANIYA_YOPIQ: 'Bu kompaniya guruhi sizga yopiq.',
  MATN_UZUN: 'Xabar juda uzun (4096 belgigacha).',
  TARMOQ: 'Aloqa yo‘q. Xabar navbatda qoladi.',
};
const xatoMatn = (kod: string) => t(XATO[kod] ?? 'Amal bajarilmadi.');
const NOMALUM = 'Suhbat';

function vaqtMatn(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const bugun = new Date().toDateString() === d.toDateString();
  return new Intl.DateTimeFormat(tilLocale(), bugun ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short' }).format(d);
}

function Avatar({ nom, guruh }: { nom: string; guruh?: boolean }) {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-3 text-sm font-semibold text-text">
      {guruh ? <Users size={18} /> : (nom.trim()[0] ?? '?').toUpperCase()}
    </div>
  );
}

const RoyxatSarlavha = ({ nom, son }: { nom: string; son?: number }) => (
  <h2 className="flex items-center gap-2 px-3 pb-1 pt-3 text-[13px] font-semibold text-text-mute"><span className="flex-1">{nom}</span>{son != null && <span className="tabular-nums">{son}</span>}</h2>
);

/** Qobiq «Bosh»: qadalganlar, obyektlar daraxti (loyiha › shartnoma › obyekt › razdel) va suhbatlar — alohida bo'limlarda; o'ng oyna chat ochilmaganda `oyna`. */
export type BoshProps = {
  qidiruv: string; obyektlar: BoshObyekt[]; pinlar: string[]; onPin(kalit: string): void;
  chiplar: { kod: BoshChipKod; nom: string }[]; tepa: ReactNode; oyna: ReactNode; oynaOchiq: boolean;
  faolObyekt: number | null; onObyekt(id: number): void; bosEkran: ReactNode;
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
  const ulanish = useRef<Yuboruvchi | null>(null);
  const holatRef = useRef(h);
  holatRef.current = h;

  const royxatYukla = useCallback(async () => {
    const r = await suhbatApi.royxat();
    if (r.ok) { dispatch({ t: 'royxat_keldi', men: r.men, royxat: r.royxat, profillar: r.profillar }); setHolat('tayyor'); }
    else setHolat(r.code === 'SUHBAT_OCHIQ_EMAS' ? 'yopiq' : 'xato');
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
    const flush = () => { for (const k of holatRef.current.kutilayotgan) if (!k.xato) pushMarkaz.yubor({ t: 'yubor', suhbat: k.suhbat, klient_id: k.klient_id, matn: k.matn, javob_seq: k.javob_seq }); };
    const offF = pushMarkaz.tingla(f => dispatch({ t: 'server', f }));
    let oldingi = pushMarkaz.snap().ochiq;
    const offS = pushMarkaz.snapTingla(() => { const ochiqmi = pushMarkaz.snap().ochiq; if (ochiqmi === oldingi) return; oldingi = ochiqmi; setWsOchiq(ochiqmi); if (ochiqmi) flush(); });
    const offQ = pushMarkaz.qaytaTingla(() => { void royxatYukla(); });
    ulanish.current = pushMarkaz;
    setWsOchiq(pushMarkaz.snap().ochiq);
    if (pushMarkaz.snap().ochiq) flush();
    return () => { offF(); offS(); offQ(); yop(); ulanish.current = null; };
  }, [holat, royxatYukla]);

  const och = (id: string | null) => setParams(p => {
    const n = new URLSearchParams(p);
    if (id) { n.set('s', id); if (bosh) for (const x of ['o', 'tab', 'k', 'ai', 'bar']) n.delete(x); } else n.delete('s');
    return n;
  }, { replace: false });

  const yubor = useCallback(async (k: Kutilayotgan) => {
    dispatch({ t: 'kutilmoqda', k });
    if (ulanish.current?.yubor({ t: 'yubor', suhbat: k.suhbat, klient_id: k.klient_id, matn: k.matn, javob_seq: k.javob_seq })) return;
    const r = await suhbatApi.yubor(k.suhbat, k.klient_id, k.matn, k.javob_seq);
    if (r.ok) dispatch({ t: 'server', f: { t: 'xabar', xabar: r.xabar } });
    else if (r.code !== 'TARMOQ') dispatch({ t: 'kutilgan_xato', klient_id: k.klient_id, xato: r.code });
  }, []);

  const chiplar = useMemo(() => (qobiq ? suhbatChiplari(h.royxat) : []), [qobiq, h.royxat]);
  const faolChip = chiplar.some(c => c.kod === chip) ? chip : 'hammasi';
  const filtr = useMemo(() => {
    const q = royxatFiltr(h, bosh ? bosh.qidiruv : qidiruv, qidiruvKaliti, t(NOMALUM));
    return qobiq && !bosh ? chipFiltr(q, faolChip) : q;
  }, [h, qidiruv, qobiq, faolChip, bosh]);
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
  const guruhlar = useMemo(() => (bosh ? [] : suhbatGuruhla(filtr)), [bosh, filtr]);
  const element = h.royxat.find(e => e.suhbat === ochiq) ?? null;
  /* Obyekt kontekstida (Bosh ?o= yoki ?obyekt=) yaratilgan YANGI suhbat shu obyektga bog'lanadi; mavjud suhbatga tegilmaydi. */
  const [yangiBog, setYangiBog] = useState<{ suhbat: string; obyektId: number } | null>(null);
  const yangiYozildi = useCallback(() => setYangiBog(null), []);
  const kontekstObyekt = bosh?.faolObyekt ?? (Number(params.get('obyekt')) || null);

  if (holat === 'yuklanmoqda') return <div className="p-6 text-sm text-slate-500">{t('Yuklanmoqda…')}</div>;
  if (holat === 'yopiq') return <div className="p-6 text-sm text-slate-500">{t('Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.')}</div>;
  if (holat === 'xato') {
    return (
      <div className="p-6 text-sm">
        {t('Suhbatlarni yuklab bo‘lmadi.')}{' '}
        <button className="text-blue-600 underline" onClick={() => { setHolat('yuklanmoqda'); void royxatYukla(); }}>{t('Qayta urinish')}</button>
      </div>
    );
  }

  const suhbatTugma = (e: RoyxatElement) => {
    const nom = suhbatNomi(h, e, t(NOMALUM));
    return (
      <button onClick={() => och(e.suhbat)} className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2 ${e.suhbat === ochiq ? 'bg-surface-2' : ''}`}>
        <Avatar nom={nom} guruh={e.turi === 'guruh'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="flex-1 truncate text-sm font-medium">{nom}</span>
            <span className="shrink-0 text-xs text-slate-400">{vaqtMatn(e.oxirgi_vaqt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex-1 truncate text-xs text-slate-500">
              {e.oxirgi_muallif === h.men && e.oxirgi_korinish ? t('Siz: ') : ''}{e.oxirgi_korinish ?? ''}
            </span>
            {e.oqilmagan > 0 && <span className="rounded-full bg-blue-600 px-1.5 text-xs text-white">{e.oqilmagan}</span>}
          </div>
        </div>
      </button>
    );
  };
  const bosOyna = bosh && !ochiq ? bosh.oyna : <div className="m-auto text-sm text-slate-400">{ochiq ? t('Suhbat topilmadi.') : t('Suhbatni tanlang')}</div>;
  return (
    <div className={`flex min-h-0 overflow-hidden border-border bg-surface ${qobiq ? 'h-full flex-1' : 'h-[calc(100dvh-4rem)] rounded-lg border'}`}>
      <aside className={`${ochiq || bosh?.oynaOchiq ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-border ${bosh ? 'md:w-[360px] md:flex-shrink-0' : 'md:w-80'}`}>
        <div className="flex items-center gap-2 border-b border-border p-3">
          <h1 className="flex-1 text-base font-semibold">{bosh ? t('Mening ishim') : t('Suhbatlar')}</h1>
          {jamiOqilmagan(h) > 0 && <span className="rounded-full bg-blue-600 px-2 text-xs text-white">{jamiOqilmagan(h)}</span>}
          <span title={wsOchiq ? t('Onlayn') : t('Ulanmoqda…')} className={`h-2 w-2 rounded-full ${wsOchiq ? 'bg-emerald-500' : 'bg-amber-400'}`} />
          <button className="rounded p-1.5 hover:bg-surface-2" title={t('Maxfiylik')} aria-label={t('Maxfiylik')} onClick={() => setMaxfiylikOyna(true)}>
            <Lock size={18} />
          </button>
          <button className="rounded p-1.5 hover:bg-surface-2" title={t('Yangi suhbat')} aria-label={t('Yangi suhbat')} onClick={() => setYangiOyna(true)}>
            <MessageSquarePlus size={18} />
          </button>
        </div>
        {!bosh && <label className="m-2 flex items-center gap-2 rounded-md bg-surface-2 px-2 py-1.5">
          <Search size={16} className="text-slate-400" />
          <input className="w-full bg-transparent text-sm outline-none" placeholder={t('Qidirish')} value={qidiruv} onChange={e => setQidiruv(e.target.value)} />
        </label>}
        {bosh?.tepa ?? tepa}
        {bosh && boshChiplar.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-3 py-2" role="tablist" aria-label={t('Ro‘yxat turi')} data-testid="bosh-chiplar">
            {boshChiplar.map(c => (
              <button key={c.kod} type="button" role="tab" aria-selected={c.kod === faolBoshChip} data-testid={`bosh-chip-${c.kod}`} onClick={() => setBoshChip(c.kod)}
                className={`shrink-0 rounded-full px-3 py-2 text-[13px] font-medium ${c.kod === faolBoshChip ? 'bg-blue-600 text-white' : 'bg-surface-2 text-text'}`}>{t(c.nom)}</button>
            ))}
          </div>
        )}
        {chiplar.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-3 pb-2" role="tablist" aria-label={t('Suhbat turi')} data-testid="suhbat-chiplar">
            {chiplar.map(c => (
              <button key={c.kod} type="button" role="tab" aria-selected={c.kod === faolChip} data-testid={`chip-${c.kod}`} onClick={() => setChip(c.kod)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium ${c.kod === faolChip ? 'bg-blue-600 text-white' : 'bg-surface-2 text-text'}`}>{t(c.nom)}</button>
            ))}
          </div>
        )}
        {bosh ? (
          <ul className="flex-1 overflow-y-auto" data-testid="bosh-royxat">
            {aralash.length === 0 && daraxt.length === 0 && (bosh.obyektlar.length === 0 && h.royxat.length === 0 ? <li>{bosh.bosEkran}</li> : <li className="p-4 text-center text-sm text-slate-500">{t('Hech narsa topilmadi.')}</li>)}
            {(() => { const qatorChiz = (q: AralashQator<{ id: string; vaqt: number; nom: string; e: RoyxatElement }>) => {
              const pinli = bosh.pinlar.includes(q.kalit);
              const pinTugma = (
                <button type="button" aria-label={pinli ? t('Qadashni olib tashlash') : t('Qadab qo‘yish')} aria-pressed={pinli} data-testid={`pin-${q.kalit}`}
                  onClick={() => bosh.onPin(q.kalit)} className={`shrink-0 rounded p-1.5 hover:bg-surface-2 ${pinli ? 'text-blue-600' : 'text-slate-300'}`}><Pin size={16} /></button>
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
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-lg" aria-hidden="true"><HardHat size={20} strokeWidth={1.8} /></div>
                      <div className="min-w-0 flex-1">
                        {yol && <div className="truncate text-[13px] text-text-mute">{yol}</div>}
                        <div className="line-clamp-2 break-words text-[15px] font-medium">{o.nom}</div>
                        <div className="truncate text-sm text-slate-500">{holat}{vaqt ? ` · ${vaqt}` : ''}</div>
                      </div>
                      {o.kutilmoqda > 0 && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-sm text-white">{o.kutilmoqda}</span>}
                    </button>
                    {pinTugma}
                  </div>
                );
              }
              const e = q.chat.e;
              const nom = q.chat.nom;
              return (
                <div key={q.kalit} className="flex items-center">
                  <button onClick={() => och(e.suhbat)} className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2 ${e.suhbat === ochiq ? 'bg-surface-2' : ''}`}>
                    <Avatar nom={nom} guruh={e.turi === 'guruh'} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="flex-1 truncate text-[15px] font-medium">{nom}</span>
                        <span className="shrink-0 text-sm text-slate-400">{vaqtMatn(e.oxirgi_vaqt)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="flex-1 truncate text-sm text-slate-500">{e.oxirgi_muallif === h.men && e.oxirgi_korinish ? t('Siz: ') : ''}{e.oxirgi_korinish ?? ''}</span>
                        {e.oqilmagan > 0 && <span className="rounded-full bg-blue-600 px-2 text-sm text-white">{e.oqilmagan}</span>}
                      </div>
                    </div>
                  </button>
                  {pinTugma}
                </div>
              );
            };
            const kutmoqda = (os: readonly { kutilmoqda: number }[]) => { const n = os.reduce((s, o) => s + o.kutilmoqda, 0); return n > 0 ? <span className="shrink-0 rounded-full bg-blue-600 px-2 py-0.5 text-[13px] text-white" title={t('Kutilmoqda')}>{n}</span> : null; };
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
          </ul>
        ) : (
        <ul className="flex-1 overflow-y-auto">
          {filtr.length === 0 && <li className="p-4 text-center text-sm text-slate-500">{h.royxat.length ? t('Hech narsa topilmadi.') : t('Hali suhbat yo‘q. Yangi suhbat boshlang.')}</li>}
          <SuhbatDaraxt elementlar={filtr} yangi={yangiBog} onYangiYozildi={yangiYozildi} qator={suhbatTugma}
            aks={guruhlar.map(g => <li key={g.kod} data-testid={`suhbat-guruh-${g.kod}`}>
              {guruhlar.length > 1 && <RoyxatSarlavha nom={t(g.nom)} son={g.elementlar.length} />}
              <ul>{g.elementlar.map(e => <li key={e.suhbat}>{suhbatTugma(e)}</li>)}</ul></li>)} />
        </ul>
        )}
      </aside>
      <section className={`${ochiq || bosh?.oynaOchiq ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
        {element
          ? <SuhbatOynasi key={element.suhbat} h={h} element={element} dispatch={dispatch} yubor={yubor} ulanish={ulanish} orqaga={() => och(null)} />
          : bosOyna}
      </section>
      {maxfiylikOyna && <MaxfiylikOynasi onYop={() => setMaxfiylikOyna(false)} />}
      {yangiOyna && <YangiSuhbat onYop={() => setYangiOyna(false)} onOchildi={(id, profillar) => { dispatch({ t: 'profillar', profillar }); setYangiOyna(false); if (kontekstObyekt && !h.royxat.some(x => x.suhbat === id)) setYangiBog({ suhbat: id, obyektId: kontekstObyekt }); void royxatYukla().then(() => och(id)); }} />}
    </div>
  );
}

type OynaProps = {
  h: typeof BOSH_HOLAT; element: RoyxatElement; dispatch: React.Dispatch<Parameters<typeof reducer>[1]>;
  yubor(k: Kutilayotgan): Promise<void>; ulanish: React.RefObject<Yuboruvchi | null>; orqaga(): void;
};

function SuhbatOynasi({ h, element, dispatch, yubor, ulanish, orqaga }: OynaProps) {
  const id = element.suhbat;
  const xabarlar = h.xabarlar[id];
  const kutilayotgan = h.kutilayotgan.filter(k => k.suhbat === id);
  const [matn, setMatn] = useState('');
  const [javob, setJavob] = useState<Xabar | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const pastki = useRef<HTMLDivElement | null>(null);
  const nom = suhbatNomi(h, element, t(NOMALUM));
  const [faollik, setFaollik] = useState<Faollik | null>(null);
  const [havolaOyna, setHavolaOyna] = useState(false);
  const hamrohId = element.turi !== 'guruh' ? element.hamroh : null;
  useEffect(() => {
    setFaollik(null);
    if (!hamrohId) return;
    void suhbatApi.faollik([hamrohId]).then(r => { if (r.ok) setFaollik(r.holat[String(hamrohId)] ?? null); });
  }, [hamrohId]);
  const [guruhAdmin, setGuruhAdmin] = useState(false);
  useEffect(() => {
    setGuruhAdmin(false);
    if (element.turi !== 'guruh' || element.kompaniya_id != null) return;
    void suhbatApi.info(id).then(r => { if (r.ok) setGuruhAdmin(r.info.azolar.some(a => a.u === h.men && (a.rol === 'egasi' || a.rol === 'admin'))); });
  }, [id, element.turi, element.kompaniya_id, h.men]);
  const faollikMatn = (f: Faollik | null): string => {
    if (!f) return t('Shaxsiy suhbat');
    if (f.k === 'aniq') return f.onlayn ? t('onlayn') : f.oxirgi ? t('oxirgi faollik: {v}', { v: new Date(f.oxirgi).toLocaleString() }) : t('uzoq vaqt oldin edi');
    return { yaqinda: t('yaqinda edi'), hafta: t('shu hafta edi'), oy: t('shu oy edi'), uzoq: t('uzoq vaqt oldin edi') }[f.b];
  };

  const tarix = useCallback(async (oldin: number | null) => {
    setYuklanmoqda(true);
    const r = await suhbatApi.tarix(id, oldin);
    setYuklanmoqda(false);
    if (r.ok) dispatch({ t: 'tarix_keldi', suhbat: id, xabarlar: r.xabarlar, yana: r.yana });
    else toast(xatoMatn(r.code), 'danger');
  }, [id, dispatch]);

  useEffect(() => { if (!xabarlar) void tarix(null); }, [xabarlar, tarix]);
  useEffect(() => { pastki.current?.scrollIntoView({ block: 'end' }); }, [xabarlar?.length, kutilayotgan.length]);

  // Ochiq suhbatdagi oxirgi xabar — o'qildi (WS bo'lsa WS, aks holda HTTP).
  const oxirgi = xabarlar?.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (!oxirgi || oxirgi <= element.oqilgan) return;
    if (ulanish.current?.yubor({ t: 'oqildi', suhbat: id, seq: oxirgi })) return;
    void suhbatApi.oqildi(id, oxirgi).then(r => { if (r.ok && r.element) dispatch({ t: 'server', f: { t: 'royxat', element: r.element } }); });
  }, [oxirgi, element.oqilgan, id, ulanish, dispatch]);

  const jonat = () => {
    const m = matn.trim();
    if (!m) return;
    if ([...m].length > 4096) { toast(xatoMatn('MATN_UZUN'), 'danger'); return; }
    void yubor({ klient_id: crypto.randomUUID(), suhbat: id, matn: m, javob_seq: javob?.seq ?? null, vaqt: Date.now() });
    setMatn('');
    setJavob(null);
  };

  const muallifNomi = (u: number) => (u === h.men ? t('Siz') : h.profillar[String(u)]?.ism ?? t('A’zo'));
  const bySeq = new Map((xabarlar ?? []).map(x => [x.seq, x]));

  return (
    <>
      <header className="flex items-center gap-3 border-b border-border p-3">
        <button className="rounded p-1 hover:bg-surface-2 md:hidden" aria-label={t('Orqaga')} onClick={orqaga}><ArrowLeft size={18} /></button>
        <Avatar nom={nom} guruh={element.turi === 'guruh'} />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{nom}</div>
          <div className="text-xs text-slate-500">{element.turi === 'guruh' ? t('Guruh') : faollikMatn(faollik)}</div>
        </div>
        {guruhAdmin ? <button className="ml-auto text-xs text-blue-600 underline" onClick={() => setHavolaOyna(true)}>{t('Taklif havolasi')}</button> : null}
        {havolaOyna && <HavolaOynasi suhbat={id} onYop={() => setHavolaOyna(false)} />}
        {element.turi !== 'guruh' && element.hamroh ? (
          <div className="ml-auto flex gap-2 text-xs">
            <button className="text-blue-600 underline" onClick={() => void suhbatApi.kontakt(element.hamroh as number, true).then(r => toast(r.ok ? t('Kontaktlarga qo‘shildi.') : xatoMatn(r.code), r.ok ? 'ok' : 'danger'))}>{t('Kontaktga qo‘shish')}</button>
            <button className="text-red-600 underline" onClick={() => void suhbatApi.blok(element.hamroh as number, true).then(r => toast(r.ok ? t('Foydalanuvchi bloklandi.') : xatoMatn(r.code), r.ok ? 'ok' : 'danger'))}>{t('Bloklash')}</button>
          </div>
        ) : null}
      </header>
      <div className="flex-1 space-y-1.5 overflow-y-auto bg-bg p-3">
        {h.yana[id] && (
          <div className="text-center">
            <button disabled={yuklanmoqda} className="text-xs text-blue-600 underline disabled:opacity-50" onClick={() => void tarix(xabarlar?.[0]?.seq ?? null)}>{t('Oldingi xabarlar')}</button>
          </div>
        )}
        {!xabarlar && <div className="text-center text-sm text-slate-400">{t('Yuklanmoqda…')}</div>}
        {xabarlar?.length === 0 && kutilayotgan.length === 0 && <div className="mt-8 text-center text-sm text-slate-400">{t('Birinchi xabarni yozing.')}</div>}
        {xabarlar?.map(x => {
          const meniki = x.muallif === h.men;
          const asl = x.javob_seq != null ? bySeq.get(x.javob_seq) : undefined;
          return (
            <div key={x.seq} className={`group flex ${meniki ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-sm shadow-sm ${meniki ? 'bg-blue-600 text-white' : 'bg-surface-2'}`}>
                {!meniki && element.turi === 'guruh' && <div className="text-xs font-semibold text-info">{muallifNomi(x.muallif)}</div>}
                {x.javob_seq != null && (
                  <div className={`mb-1 border-l-2 pl-2 text-xs ${meniki ? 'border-white/60 text-white/80' : 'border-blue-500 text-slate-500'}`}>
                    {asl ? `${muallifNomi(asl.muallif)}: ${asl.matn ?? t('o‘chirilgan')}` : t('Oldingi xabarga javob')}
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words">{x.ochirildi ? <i>{t('Xabar o‘chirildi')}</i> : x.matn}</div>
                <div className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${meniki ? 'text-white/70' : 'text-slate-400'}`}>
                  <button className="hidden group-hover:inline" title={t('Javob berish')} aria-label={t('Javob berish')} onClick={() => setJavob(x)}><Reply size={12} /></button>
                  {x.tahrirlandi != null && <span>{t('tahrirlangan')}</span>}
                  <span>{vaqtMatn(x.vaqt)}</span>
                  {meniki && <Check size={12} />}
                </div>
              </div>
            </div>
          );
        })}
        {kutilayotgan.map(k => (
          <div key={k.klient_id} className="flex justify-end">
            <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-sm text-white shadow-sm ${k.xato ? 'bg-red-500' : 'bg-blue-400'}`}>
              <div className="whitespace-pre-wrap break-words">{k.matn}</div>
              <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-white/80">
                {k.xato
                  ? <button className="flex items-center gap-1 underline" onClick={() => { dispatch({ t: 'kutilgan_qayta', klient_id: k.klient_id }); void yubor({ ...k, xato: undefined }); }} title={xatoMatn(k.xato)}><RotateCw size={12} />{t('Qayta yuborish')}</button>
                  : <><Clock size={12} />{t('Yuborilmoqda')}</>}
              </div>
            </div>
          </div>
        ))}
        <div ref={pastki} />
      </div>
      {javob && (
        <div className="flex items-center gap-2 border-t border-border bg-surface-2 px-3 py-1.5 text-xs">
          <Reply size={14} className="text-blue-600" />
          <span className="flex-1 truncate">{muallifNomi(javob.muallif)}: {javob.matn}</span>
          <button aria-label={t('Bekor qilish')} onClick={() => setJavob(null)}><X size={14} /></button>
        </div>
      )}
      <form className="flex items-end gap-2 border-t border-border p-2" onSubmit={e => { e.preventDefault(); jonat(); }}>
        <textarea
          rows={1} value={matn} onChange={e => setMatn(e.target.value)} placeholder={t('Xabar yozing…')}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); jonat(); } }}
          className="max-h-40 min-h-[2.5rem] flex-1 resize-none rounded-md border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-blue-500"
        />
        <button type="submit" disabled={!matn.trim()} className="rounded-full bg-blue-600 p-2.5 text-white disabled:opacity-40" aria-label={t('Yuborish')}><Send size={18} /></button>
      </form>
    </>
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
          <button className="text-xs text-blue-600 underline" onClick={() => setGuruh(g => !g)}>{guruh ? t('Shaxsiy suhbat') : t('Guruh yaratish')}</button>
          <button aria-label={t('Yopish')} onClick={onYop}><X size={18} /></button>
        </div>
        {yaratildi && (
          <div className="mb-3 rounded-md bg-surface-2 p-3 text-sm">
            <p>{t('{n} kishi maxfiylik sozlamasi tufayli guruhga qo‘shilmadi. Ularga taklif havolasini yuborishingiz mumkin.', { n: yaratildi.taklif.length + yaratildi.yuborildi })}</p>
            {yaratildi.nusxa && <p className="mt-1 text-xs text-slate-600">{t('Ba’zilariga xabar yozib bo‘lmaydi — havolani o‘zingiz yuboring.')}</p>}
            <div className="mt-2 flex gap-3 text-xs">
              {yaratildi.taklif.length > 0 && !yaratildi.nusxa && <button disabled={band} className="text-blue-600 underline" onClick={() => void taklifYubor()}>{t('Taklif havolasini yuborish')}</button>}
              {yaratildi.nusxa && <button className="text-blue-600 underline" onClick={() => void nusxala(yaratildi.nusxa as string)}>{t('Havolani nusxalash')}</button>}
              <button className="text-slate-600 underline" onClick={() => onOchildi(yaratildi.id, yaratildi.profillar)}>{t('Tayyor')}</button>
            </div>
          </div>
        )}
        {guruh && !yaratildi && <input className="mb-2 w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm" placeholder={t('Guruh nomi')} value={nom} onChange={e => setNom(e.target.value)} maxLength={128} />}
        <input autoFocus className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm" placeholder={t('Ism, @username yoki telefon (kamida 3 belgi)')} value={soz} onChange={e => setSoz(e.target.value)} />
        {guruh && tanlangan.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {tanlangan.map(p => <span key={p.id} className="flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-800">{p.ism}<button aria-label={t('Olib tashlash')} onClick={() => setTanlangan(s => s.filter(x => x.id !== p.id))}><X size={12} /></button></span>)}
          </div>
        )}
        <ul className="mt-2 max-h-64 overflow-y-auto">
          {eslatma && <p className="mt-2 text-xs text-amber-700">{eslatma}</p>}
          {soz.replace('@', '').trim().length >= 3 && topildi.length === 0 && <li className="p-2 text-sm text-slate-500">{t('Hech kim topilmadi.')}</li>}
          {topildi.map(p => {
            const bor = tanlangan.some(x => x.id === p.id);
            return (
              <li key={p.id}>
                <button disabled={band} className="flex w-full items-center gap-3 rounded px-2 py-1.5 text-left hover:bg-surface-2 disabled:opacity-50"
                  onClick={() => (guruh ? setTanlangan(s => (bor ? s.filter(x => x.id !== p.id) : [...s, p])) : void dm(p))}>
                  <Avatar nom={p.ism} />
                  <span className="flex-1 text-sm">{p.ism}{p.username ? <span className="text-slate-400"> @{p.username}</span> : null}{p.umumiy_kompaniya ? <span className="ml-1 text-xs text-slate-400">· {t('hamkasb')}</span> : null}</span>
                  {guruh && bor && <CheckCheck size={16} className="text-blue-600" />}
                </button>
              </li>
            );
          })}
        </ul>
        {guruh && (
          <button disabled={band || !nom.trim() || !tanlangan.length} className="mt-3 w-full rounded-md bg-blue-600 py-2 text-sm text-white disabled:opacity-40" onClick={() => void guruhYarat()}>
            {t('Guruh yaratish')}
          </button>
        )}
      </div>
    </div>
  );
}
