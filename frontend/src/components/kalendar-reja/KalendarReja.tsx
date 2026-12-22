import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { bugunToshkent } from '../../lib/aosr-sana';
import type { GrafikMalumot } from '../../lib/grafik/reja';
import { KALENDAR_SUKUT, doimiyBayramlar, kunRaqami, sanami } from '../../lib/kalendar-reja/kalendar';
import {
  bazaYarat, brigadaKiritilgan, ishlarniTuz, rejaBoshi, rejaHisobla, standartBoglanishlar,
  type BogQator, type Holat, type KRNatija, type KRQator, type Sabab,
} from '../../lib/kalendar-reja/reja';
import type { BogTuri } from '../../lib/kalendar-reja/tarmoq';
import { qoralamaOqi, qoralamaYoz, type KalendarQoralama } from '../../lib/kalendar-reja/qoralama';
import { kalendarOl, kalendarSaqla, type KalendarServer } from '../../api/t2-grafik-avto';

/**
 * Kalendar reja (календарный план) — «Ish grafigi» sahifasining uchinchi yorlig'i (yangi menyu sahifasi yo'q).
 * Telefon (< md): ro'yxat + chiziqcha, bosib tahrirlanadi. Kompyuter: jadval + vaqt o'qi. Kritik yo'l qizil, bugun chizig'i, baza (baseline) kulrang.
 * «Nima kechikdi va nega»: yorliq → «Kechikmoqda» → ro'yxatning o'zida sabab (≤ 3 bosish).
 */
type Kutish = Promise<void>;
export type SozlamaPatch = { brigada?: number | null; smenaSoat?: number | null; boshlanishSana?: string | null; kun?: number | null };

type Props = {
  malumot: GrafikMalumot; kompaniyaId: number; obyektId: number;
  /** false — buyurtmachi (tomon) ko'rinishi: faqat ko'rish. */
  tahrir: boolean;
  onSozlama: (razdelId: number, p: SozlamaPatch) => Kutish;
};
type Filtr = 'hammasi' | 'kechikkan' | 'kritik';
type OkN = Extract<KRNatija, { holat: 'ok' }>;

const HOLAT_NOMI: Record<Holat, string> = {
  bajarildi: 'Bajarildi', kechikmoqda: 'Kechikmoqda', jarayonda: 'Jarayonda', boshlanmagan: 'Boshlanmagan', malumot_yoq: 'Fakt maʼlumoti yoʻq', muddat_yoq: 'Muddati nomaʼlum',
};
const HOLAT_RANG: Record<Holat, string> = {
  bajarildi: 'var(--ok)', kechikmoqda: 'var(--danger)', jarayonda: 'var(--info)', boshlanmagan: 'var(--text-mute)', malumot_yoq: 'var(--warn)', muddat_yoq: 'var(--warn)',
};
const foiz = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const dmy = (s: string | null) => (s ? s.split('-').reverse().join('.') : '—');

function sababMatni(s: Sabab): string {
  switch (s.tur) {
    case 'boshlanmagan': return t('{kun} ish kuni oldin boshlanishi kerak edi — fakt yoʻq', { kun: s.kun });
    case 'fakt_ortda': return t('Reja boʻyicha {reja} bajarilishi kerak edi, faktda {fakt}', { reja: foiz(s.reja), fakt: foiz(s.fakt) });
    case 'oldingi': return t('Oldingi ish kechikdi: {nom}', { nom: s.nom });
    case 'loyiha': return t('Kritik yoʻlda (zaxira yoʻq) — ishning oʻzi {kun} ish kuni kechikmoqda', { kun: s.kun });
    case 'zaxiradan_oshdi': return t('Zaxiradan {kun} ish kuni oshdi — obyekt tugashini surishi mumkin', { kun: s.kun });
    case 'zaxira_yetadi': return t('Zaxira ({zaxira} ish kuni) yetadi — obyekt tugashi surilmaydi', { zaxira: s.zaxira });
  }
}

function nomalumMatni(q: KRQator, byId: Map<string, KRQator>): string | null {
  if (!q.nomalumSabab) return null;
  if (q.nomalumSabab.tur === 'davomiylik') return q.ish.chelSoat == null ? t('Smetada mehnat (chel-soat) yoʻq — davomiylikni bir marta kiriting') : t('Brigada va smena kiritilmagan — davomiylik hisoblanmadi');
  return t('Oldingi ish muddati nomaʼlum: {nom}', { nom: byId.get(q.nomalumSabab.id)?.ish.nom ?? '' });
}

function yangiOp(): string {
  try { return crypto.randomUUID(); } catch { return '00000000-0000-4000-8000-' + String(Date.now()).padStart(12, '0').slice(-12); }
}

/** Vaqt o'qidagi chiziqcha (foizda — har qanday kenglikda ishlaydi). */
function Chiziq({ q, a, b, bugun }: { q: KRQator; a: number; b: number; bugun: string }) {
  const span = Math.max(1, b - a + 1);
  const x = (s: string) => ((kunRaqami(s) - a) / span) * 100;
  const w = (s: string, e: string) => Math.max(0.6, ((kunRaqami(e) - kunRaqami(s) + 1) / span) * 100);
  const bx = x(bugun);
  return (
    <div className="relative h-5 w-full overflow-hidden rounded-sm bg-surface-2" aria-hidden="true">
      {bx >= 0 && bx <= 100 && <i className="absolute inset-y-0 w-px" style={{ left: `${bx}%`, background: 'var(--danger)', opacity: 0.6 }} />}
      {q.bazaBosh && q.bazaTugash && <i className="absolute bottom-0 h-1 rounded-sm" style={{ left: `${x(q.bazaBosh)}%`, width: `${w(q.bazaBosh, q.bazaTugash)}%`, background: 'var(--text-mute)', opacity: 0.6 }} />}
      {q.bosh && q.tugash && (
        <i className="absolute top-0.5 h-3 rounded-sm" style={{ left: `${x(q.bosh)}%`, width: `${w(q.bosh, q.tugash)}%`, background: q.kritik ? 'var(--danger)' : 'var(--accent)', opacity: 0.85 }}>
          {q.faktFoiz != null && q.faktFoiz > 0 && <i className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${q.faktFoiz * 100}%`, background: 'var(--ok)' }} />}
        </i>
      )}
      {q.holat === 'kechikmoqda' && q.tugash && q.prognozTugash && kunRaqami(q.prognozTugash) > kunRaqami(q.tugash) && (
        <i className="absolute top-2 h-px" style={{ left: `${x(q.tugash)}%`, width: `${w(q.tugash, q.prognozTugash)}%`, borderTop: '2px dashed var(--danger)' }} />
      )}
    </div>
  );
}

export function KalendarReja({ malumot: m, kompaniyaId, obyektId, tahrir, onSozlama }: Props) {
  const bugun = bugunToshkent();
  const [server, setServer] = useState<KalendarServer | null>(null);
  const [versiya, setVersiya] = useState<number | null>(null);
  const [qor, setQor] = useState<KalendarQoralama | null>(null);
  const [yuk, setYuk] = useState(true);
  const [xabar, setXabar] = useState<string | null>(null);
  const [filtr, setFiltr] = useState<Filtr>('hammasi');
  const [tanlangan, setTanlangan] = useState<string | null>(null);
  const [limit, setLimit] = useState(100);

  const yukla = useCallback(async () => {
    setYuk(true);
    const r = tahrir ? await kalendarOl(kompaniyaId, obyektId) : { ok: true as const, s: { mavjud: false } as KalendarServer };
    if (r.ok) {
      setServer(r.s);
      if (r.s.mavjud) { setQor(r.s.reja); setVersiya(r.s.versiya); }
      else setQor(tahrir ? qoralamaOqi(kompaniyaId, obyektId) : null);
    } else { setServer({ mavjud: false }); setQor(qoralamaOqi(kompaniyaId, obyektId)); setXabar(r.error); }
    setYuk(false);
  }, [kompaniyaId, obyektId, tahrir]);
  useEffect(() => { void yukla(); }, [yukla]);

  const ishlar = useMemo(() => ishlarniTuz(m), [m]);
  const bosh = rejaBoshi(m);
  // Ko'rish rejimida (buyurtmachi) yoki qoralama hali tuzilmagan bo'lsa ham — standart reja ko'rsatiladi (tahrirlanmaydi).
  const faol: KalendarQoralama | null = qor ?? (tahrir ? null : { v: 1, kalendar: KALENDAR_SUKUT, boglanishlar: standartBoglanishlar(ishlar), baza: null, tuzildi: bugun });
  const n = useMemo<KRNatija | null>(() => (faol ? rejaHisobla({
    ishlar, boglanishlar: faol.boglanishlar, kalendar: faol.kalendar, boshSana: bosh.sana, bugun, baza: faol.baza,
    ulush: server?.mavjud ? { fakt: server.fakt, akt: server.akt } : undefined,
  }) : null), [faol, ishlar, bosh.sana, bugun, server]);

  const saqla = async (q: KalendarQoralama) => {
    setXabar(null);
    if (server?.mavjud) {
      const r = await kalendarSaqla({ kompaniyaId, obyektId, reja: q, kutilganVersiya: versiya, operationId: yangiOp() });
      if (!r.ok) {
        if (r.mavjudEmas) { setServer({ mavjud: false }); qoralamaYoz(kompaniyaId, obyektId, q); setQor(q); return; }
        setXabar(r.error); if (r.code === 'VERSIYA_ESKI') void yukla(); return;
      }
      setVersiya(r.versiya); setQor(q); return;
    }
    if (!qoralamaYoz(kompaniyaId, obyektId, q)) { setXabar(t('Brauzer xotirasiga yozib boʻlmadi (xotira yopiq yoki toʻla).')); return; }
    setQor(q);
  };
  const tuz = () => void saqla({ v: 1, kalendar: qor?.kalendar ?? KALENDAR_SUKUT, boglanishlar: standartBoglanishlar(ishlar), baza: qor?.baza ?? null, tuzildi: bugun });

  if (yuk && !server) return <p className="text-sm text-text-mute">{t('Kalendar reja yuklanmoqda…')}</p>;
  if (!ishlar.length) return <p className="text-sm text-text-mute">{t('Smetada mehnat yoki summasi bor razdel yoʻq — reja tuzib boʻlmaydi.')}</p>;

  const saqlashMatni = server?.mavjud
    ? t('Reja serverda saqlanadi — hamma qurilmada bir xil.')
    : t('Diqqat: bogʻliqliklar, ish kalendari va baza reja hozircha FAQAT shu brauzerda saqlanadi (server funksiyasi hali qoʻllanmagan). Davomiylik, brigada va boshlanish sanasi — serverda.');

  return (
    <div className="flex flex-col gap-3" data-testid="kalendar-reja">
      {tahrir && <p className={`rounded-md border px-3 py-2 text-xs ${server?.mavjud ? 'border-border text-text-mute' : 'border-warn text-warn'}`} data-testid="kalendar-saqlash-joyi">{saqlashMatni}</p>}
      {xabar && <p role="alert" className="text-sm text-danger">{xabar}</p>}

      {!faol && (
        <div className="flex flex-col items-start gap-2 rounded-md border border-border bg-surface p-4">
          <p className="text-sm">{t('Kalendar reja smetadagi razdellardan tuziladi: davomiylik = mehnat ÷ (brigada × smena), ishlar smeta tartibida ketma-ket. Keyin bogʻliqliklarni oʻzgartirasiz.')}</p>
          <button type="button" className="fz-btn is-active" onClick={tuz} data-testid="kalendar-tuz">{t('Rejani smetadan tuzish')}</button>
        </div>
      )}

      {faol && n && <KalendarKorinish n={n} m={m} faol={faol} tahrir={tahrir} bosh={bosh} bugun={bugun} onSozlama={onSozlama} onSaqla={saqla} onQaytaTuz={tuz}
        filtr={filtr} setFiltr={setFiltr} tanlangan={tanlangan} setTanlangan={setTanlangan} limit={limit} setLimit={setLimit} />}
    </div>
  );
}

function KalendarKorinish(p: {
  n: KRNatija; m: GrafikMalumot; faol: KalendarQoralama; tahrir: boolean; bosh: ReturnType<typeof rejaBoshi>; bugun: string;
  onSozlama: Props['onSozlama']; onSaqla: (q: KalendarQoralama) => Kutish; onQaytaTuz: () => void;
  filtr: Filtr; setFiltr: (f: Filtr) => void; tanlangan: string | null; setTanlangan: (id: string | null) => void; limit: number; setLimit: (n: number) => void;
}) {
  const { n, m, faol, tahrir, bosh, onSozlama } = p;
  const brigada = brigadaKiritilgan(m);
  const sozOb = m.sozlama.find((s) => s.razdel_id === 0);
  return (
    <>
      {(n.holat === 'bosh_yoq' || !brigada) && tahrir && (
        <div className="flex flex-wrap items-end gap-3 rounded-md border border-warn bg-surface p-3" data-testid="kalendar-bir-marta">
          <p className="basis-full text-sm">{t('Bir marta kiriting — keyin hammasi oʻzi hisoblanadi:')}</p>
          {n.holat === 'bosh_yoq' && <SanaMaydon nom={t('Boshlanish sanasi')} qiymat="" onSaqla={(v) => void onSozlama(0, { boshlanishSana: v })} />}
          {!brigada && <>
            <SonMaydon nom={t('Brigada (kishi)')} qiymat={sozOb?.brigada ?? null} onSaqla={(v) => void onSozlama(0, { brigada: v, smenaSoat: sozOb?.smena_soat ?? null })} />
            <SonMaydon nom={t('Smena (soat)')} qiymat={sozOb?.smena_soat ?? null} onSaqla={(v) => void onSozlama(0, { smenaSoat: v, brigada: sozOb?.brigada ?? null })} />
          </>}
        </div>
      )}
      {n.holat === 'bosh_yoq' && !tahrir && <p className="text-sm text-warn">{t('Boshlanish sanasi nomaʼlum — reja sanalari koʻrsatilmaydi.')}</p>}
      {n.holat === 'tsikl' && (
        <p role="alert" className="text-sm text-danger" data-testid="kalendar-tsikl">
          {t('Bogʻliqliklar aylanib qolgan (tsikl): {yol}. Bittasini olib tashlang.', { yol: n.tsikl.map((id) => n.ishlar.find((i) => i.id === id)?.nom ?? id).join(' → ') })}
        </p>
      )}
      {n.holat === 'xato' && <p role="alert" className="text-sm text-danger">{t('Rejani hisoblab boʻlmadi: maʼlumot notoʻgʻri.')}</p>}
      {n.holat === 'ok' && <Reja {...p} n={n} />}
      {tahrir && <Sozlamalar faol={faol} n={n} onSaqla={p.onSaqla} onQaytaTuz={p.onQaytaTuz} />}
      {bosh.manba && n.holat === 'ok' && <p className="text-[11px] text-text-mute">{bosh.manba === 'shartnoma' ? t('Boshlanish — shartnoma sanasidan') : t('Boshlanish — qoʻlda kiritilgan')}</p>}
    </>
  );
}

function Reja({ n, faol, tahrir, onSozlama, onSaqla, filtr, setFiltr, tanlangan, setTanlangan, limit, setLimit, bugun }: {
  n: OkN; faol: KalendarQoralama; tahrir: boolean; onSozlama: Props['onSozlama']; onSaqla: (q: KalendarQoralama) => Kutish;
  filtr: Filtr; setFiltr: (f: Filtr) => void; tanlangan: string | null; setTanlangan: (id: string | null) => void; limit: number; setLimit: (n: number) => void; bugun: string;
}) {
  const byId = useMemo(() => new Map(n.qatorlar.map((q) => [q.ish.id, q])), [n.qatorlar]);
  const korinadi = n.qatorlar.filter((q) => (filtr === 'kechikkan' ? q.holat === 'kechikmoqda' : filtr === 'kritik' ? q.kritik === true : true));
  const sanalar = n.qatorlar.flatMap((q) => [q.bosh, q.tugash, q.bazaBosh, q.bazaTugash, q.prognozTugash]).filter((x): x is string => !!x).map(kunRaqami);
  sanalar.push(kunRaqami(bugun), kunRaqami(n.boshSana));
  const a = Math.min(...sanalar); const b = Math.max(...sanalar);
  const tq = tanlangan ? byId.get(tanlangan) ?? null : null;

  return (
    <>
      <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-surface p-3 lg:grid-cols-5" data-testid="kalendar-xulosa">
        <div><div className="text-xs text-text-mute">{t('Boshlanish')}</div><b>{dmy(n.boshSana)}</b></div>
        <div><div className="text-xs text-text-mute">{t('Tugash (reja)')}</div><b>{n.tugash ? dmy(n.tugash) : '—'}</b>
          {n.tugash == null && <div className="text-[11px] text-warn">{t('{soni} ish muddati nomaʼlum', { soni: n.nomalumSoni })}</div>}</div>
        <div><div className="text-xs text-text-mute">{t('Prognoz')}</div><b className={n.prognozSurilish && n.prognozSurilish > 0 ? 'text-danger' : ''}>{n.prognozTugash ? dmy(n.prognozTugash) : '—'}</b>
          {n.prognozSurilish != null && n.prognozSurilish !== 0 && <div className="text-[11px] text-text-mute">{n.prognozSurilish > 0 ? t('+{kun} ish kuni', { kun: n.prognozSurilish }) : t('{kun} ish kuni oldin', { kun: -n.prognozSurilish })}</div>}
          {n.taxminiySoni > 0 && <div className="text-[11px] text-warn">{t('{soni} ishda fakt narxsiz — reja boʻyicha olindi', { soni: n.taxminiySoni })}</div>}</div>
        <div><div className="text-xs text-text-mute">{t('Kritik yoʻl')}</div><b>{n.kritikSoni == null ? '—' : t('{soni} ta ish', { soni: n.kritikSoni })}</b>
          {n.bazaFarq != null && <div className="text-[11px] text-text-mute">{t('Bazadan farq: {kun} ish kuni', { kun: n.bazaFarq })}</div>}</div>
        <button type="button" className="col-span-2 rounded-md border border-border px-2 py-1 text-left lg:col-span-1" onClick={() => setFiltr(filtr === 'kechikkan' ? 'hammasi' : 'kechikkan')} data-testid="kalendar-kechikkan" aria-pressed={filtr === 'kechikkan'}>
          <div className="text-xs text-text-mute">{t('Kechikmoqda')}</div><b className={n.kechikmoqda ? 'text-danger' : ''}>{t('{soni} ta ish', { soni: n.kechikmoqda })}</b>
          <div className="text-[11px] text-accent">{t('Nima va nega — koʻrish')}</div>
        </button>
      </div>
      {n.eskirganBog > 0 && <p className="text-xs text-warn">{t('{soni} ta bogʻliqlik smetadan oʻchgan ishga ishora qiladi — hisobga olinmadi.', { soni: n.eskirganBog })}</p>}

      <div className="flex flex-wrap gap-2" role="group" aria-label={t('Filtr')}>
        {([['hammasi', 'Hammasi'], ['kechikkan', 'Kechikmoqda'], ['kritik', 'Kritik yoʻl']] as const).map(([k, nom]) => (
          <button key={k} type="button" className={`fz-btn ${filtr === k ? 'is-active' : ''}`} aria-pressed={filtr === k} onClick={() => setFiltr(k)}>{t(nom)}</button>
        ))}
        <span className="ml-auto inline-flex flex-wrap items-center gap-3 text-[11px] text-text-mute">
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-4 rounded-sm" style={{ background: 'var(--danger)' }} />{t('kritik')}</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-4 rounded-sm" style={{ background: 'var(--accent)' }} />{t('reja')}</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-1 w-4 rounded-sm" style={{ background: 'var(--text-mute)' }} />{t('baza')}</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-3 w-px" style={{ background: 'var(--danger)' }} />{t('bugun')}</span>
        </span>
      </div>

      {/* Telefon: ro'yxat */}
      <ul className="flex flex-col gap-1 md:hidden" data-testid="kalendar-royxat">
        {korinadi.slice(0, limit).map((q) => (
          <li key={q.ish.id}>
            <button type="button" className={`w-full rounded-md border px-2 py-2 text-left ${tanlangan === q.ish.id ? 'border-accent' : 'border-border'} bg-surface`} onClick={() => setTanlangan(tanlangan === q.ish.id ? null : q.ish.id)} aria-expanded={tanlangan === q.ish.id}>
              <div className="flex items-start gap-2">
                <i aria-hidden="true" className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: HOLAT_RANG[q.holat] }} />
                <span className="min-w-0 flex-1 text-[13px] leading-tight">{q.ish.nom}{q.kritik && <b className="ml-1 text-[10px] text-danger">{t('kritik')}</b>}</span>
                <span className="shrink-0 text-[11px] text-text-mute">{foiz(q.faktFoiz)}</span>
              </div>
              <div className="mt-1"><Chiziq q={q} a={a} b={b} bugun={bugun} /></div>
              <div className="mt-0.5 flex justify-between text-[11px] text-text-mute"><span>{dmy(q.bosh)} → {dmy(q.tugash)}</span><span style={{ color: HOLAT_RANG[q.holat] }}>{t(HOLAT_NOMI[q.holat])}</span></div>
              {q.sabablar[0] && <div className="mt-0.5 text-[11px] text-danger">{sababMatni(q.sabablar[0])}</div>}
              {!q.sabablar[0] && nomalumMatni(q, byId) && <div className="mt-0.5 text-[11px] text-warn">{nomalumMatni(q, byId)}</div>}
            </button>
            {tanlangan === q.ish.id && <Tafsilot q={q} n={n} faol={faol} tahrir={tahrir} onSozlama={onSozlama} onSaqla={onSaqla} byId={byId} />}
          </li>
        ))}
      </ul>

      {/* Kompyuter: jadval + vaqt o'qi */}
      <div className="hidden overflow-x-auto rounded-md border border-border bg-surface md:block" data-testid="kalendar-jadval">
        <table className="w-full text-xs">
          <thead className="bg-surface-2 text-text-dim">
            <tr>
              <th className="px-1 text-left">№</th><th className="px-1 text-left">{t('Ish')}</th><th className="px-1">{t('Kun')}</th>
              <th className="px-1">{t('Boshlanish')}</th><th className="px-1">{t('Tugash')}</th><th className="px-1">{t('Zaxira')}</th>
              <th className="px-1">{t('Bajarildi')}</th><th className="px-1">{t('Prognoz')}</th><th className="w-[38%] px-1 text-left">{dmy(new Date(a * 86_400_000).toISOString().slice(0, 10))} — {dmy(new Date(b * 86_400_000).toISOString().slice(0, 10))}</th>
            </tr>
          </thead>
          <tbody>
            {korinadi.slice(0, limit).map((q, i) => (
              <tr key={q.ish.id} className={`border-t border-border ${tanlangan === q.ish.id ? 'bg-accent/10' : ''}`}>
                <td className="px-1 tabular-nums text-text-mute">{i + 1}</td>
                <td className="max-w-[280px] px-1">
                  <button type="button" className="w-full truncate text-left" title={q.ish.nom} onClick={() => setTanlangan(tanlangan === q.ish.id ? null : q.ish.id)}>
                    <i aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: HOLAT_RANG[q.holat] }} />{q.ish.nom}
                  </button>
                  {q.sabablar[0] && <div className="truncate text-[11px] text-danger">{sababMatni(q.sabablar[0])}</div>}
                </td>
                <td className="px-1 text-center tabular-nums">{q.ish.d ?? '—'}</td>
                <td className="px-1 text-center tabular-nums">{dmy(q.bosh)}</td>
                <td className="px-1 text-center tabular-nums">{dmy(q.tugash)}</td>
                <td className={`px-1 text-center tabular-nums ${q.kritik ? 'font-semibold text-danger' : ''}`}>{q.zaxira ?? '—'}</td>
                <td className="px-1 text-center tabular-nums">{foiz(q.faktFoiz)}</td>
                <td className={`px-1 text-center tabular-nums ${q.holat === 'kechikmoqda' ? 'text-danger' : ''}`}>{dmy(q.prognozTugash)}</td>
                <td className="px-1"><Chiziq q={q} a={a} b={b} bugun={bugun} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {tq && <div className="border-t border-border p-2"><Tafsilot q={tq} n={n} faol={faol} tahrir={tahrir} onSozlama={onSozlama} onSaqla={onSaqla} byId={byId} /></div>}
      </div>
      {korinadi.length > limit && <button type="button" className="fz-btn self-start" onClick={() => setLimit(limit + 100)}>{t('Yana {soni} ta', { soni: Math.min(100, korinadi.length - limit) })}</button>}
      {korinadi.length === 0 && <p className="text-sm text-text-mute">{filtr === 'kechikkan' ? t('Kechikayotgan ish yoʻq.') : t('Ish yoʻq.')}</p>}
    </>
  );
}

function Tafsilot({ q, n, faol, tahrir, onSozlama, onSaqla, byId }: {
  q: KRQator; n: OkN; faol: KalendarQoralama; tahrir: boolean; onSozlama: Props['onSozlama']; onSaqla: (q: KalendarQoralama) => Kutish; byId: Map<string, KRQator>;
}) {
  const [yangiOldingi, setYangiOldingi] = useState('');
  const [yangiTur, setYangiTur] = useState<BogTuri>('FS');
  const [yangiLag, setYangiLag] = useState('0');
  const [xato, setXato] = useState<string | null>(null);
  const id = q.ish.razdelId;
  const oldingilar = faol.boglanishlar.map((b, i) => ({ b, i })).filter((x) => x.b.keyingi === id);
  const nomi = (rid: number) => byId.get(String(rid))?.ish.nom ?? `#${rid}`;

  const bogSaqla = async (yangi: BogQator[]) => {
    setXato(null);
    const sinov = rejaHisobla({ ishlar: n.ishlar, boglanishlar: yangi, kalendar: faol.kalendar, boshSana: n.boshSana, bugun: n.bugun });
    if (sinov.holat === 'tsikl') { setXato(t('Bu bogʻliqlik tsikl hosil qiladi: {yol}', { yol: sinov.tsikl.map((x) => byId.get(x)?.ish.nom ?? x).join(' → ') })); return; }
    await onSaqla({ ...faol, boglanishlar: yangi });
  };

  return (
    <div className="mt-1 flex flex-col gap-2 rounded-md border border-border bg-surface p-3 text-xs" data-testid="kalendar-tafsilot">
      <div><b className="text-sm">{q.ish.nom}</b>{q.ish.yol.length > 0 && <div className="text-[11px] text-text-mute">{q.ish.yol.join(' / ')}</div>}</div>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        <div><span className="text-text-mute">{t('Reja')}: </span>{dmy(q.bosh)} → {dmy(q.tugash)}</div>
        <div><span className="text-text-mute">{t('Kech tugash')}: </span>{dmy(q.kechTugash)}</div>
        <div><span className="text-text-mute">{t('Baza')}: </span>{q.bazaTugash ? `${dmy(q.bazaTugash)} (${q.bazaFarq != null && q.bazaFarq > 0 ? '+' : ''}${q.bazaFarq ?? '—'})` : '—'}</div>
        <div><span className="text-text-mute">{t('Prognoz')}: </span>{dmy(q.prognozTugash)}</div>
        <div><span className="text-text-mute">{t('Bajarildi (fakt)')}: </span>{foiz(q.faktFoiz)} <span className="text-[10px] text-text-mute">{q.faktManba === 'hajm' ? t('hajm boʻyicha') : q.faktManba === 'summa' ? t('summa boʻyicha') : q.faktManba === 'yozuv_yoq' ? t('fakt yozilmagan') : ''}</span></div>
        <div><span className="text-text-mute">{t('Tasdiqlangan F2 boʻyicha')}: </span>{foiz(q.aktFoiz)}</div>
        <div><span className="text-text-mute">{t('Zaxira')}: </span>{q.zaxira == null ? '—' : t('{kun} ish kuni', { kun: q.zaxira })}</div>
        <div><span className="text-text-mute">{t('Holat')}: </span><b style={{ color: HOLAT_RANG[q.holat] }}>{t(HOLAT_NOMI[q.holat])}</b></div>
      </div>
      {q.sabablar.length > 0 && <ul className="list-disc pl-4 text-danger" aria-label={t('Nega kechikmoqda')}>{q.sabablar.map((s, i) => <li key={i}>{sababMatni(s)}</li>)}</ul>}
      {nomalumMatni(q, byId) && <p className="text-warn">{nomalumMatni(q, byId)}</p>}

      <div className="flex flex-wrap items-end gap-2">
        <div className="text-text-mute">{t('Davomiylik')}: <b className="text-text">{q.ish.d == null ? '—' : t('{kun} ish kuni', { kun: q.ish.d })}</b>{' '}
          <span className="text-[10px]">{q.ish.dManba === 'hisob' ? t('({chel} chel-soat ÷ {b} kishi × {s} soat)', { chel: Math.round(q.ish.chelSoat ?? 0), b: q.ish.brigada ?? 0, s: q.ish.smena ?? 0 }) : q.ish.dManba === 'qolda' ? t('(qoʻlda)') : ''}</span></div>
        {tahrir && <SonMaydon nom={t('Kun (oʻzgartirish)')} butun qiymat={q.ish.dManba === 'qolda' ? q.ish.d : null} onSaqla={(v) => void onSozlama(id, { kun: v })} />}
      </div>

      <div>
        <div className="mb-1 text-text-mute">{t('Oldingi ishlar (bogʻliqlik)')}</div>
        {oldingilar.length === 0 && <p className="text-text-mute">{t('Yoʻq — loyiha boshidan boshlanadi.')}</p>}
        <ul className="flex flex-col gap-1">
          {oldingilar.map(({ b, i }) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 basis-full truncate sm:basis-auto sm:flex-1">{nomi(b.oldingi)}</span>
              {tahrir ? <>
                <select aria-label={t('Bogʻliqlik turi')} className="fz-input w-auto max-w-[14rem]" value={b.tur} onChange={(e) => void bogSaqla(faol.boglanishlar.map((x, k) => (k === i ? { ...x, tur: e.target.value as BogTuri } : x)))}>
                  <option value="FS">{t('FS — tugagach')}</option><option value="SS">{t('SS — birga boshlanadi')}</option><option value="FF">{t('FF — birga tugaydi')}</option>
                </select>
                <SonMaydon nom="" butun manfiy qiymat={b.lag} onSaqla={(v) => void bogSaqla(faol.boglanishlar.map((x, k) => (k === i ? { ...x, lag: v ?? 0 } : x)))} />
                <button type="button" className="fz-btn" onClick={() => void bogSaqla(faol.boglanishlar.filter((_, k) => k !== i))}>{t('Olib tashlash')}</button>
              </> : <span className="text-text-mute">{b.tur}{b.lag ? ` ${b.lag > 0 ? '+' : ''}${b.lag}` : ''}</span>}
            </li>
          ))}
        </ul>
        {tahrir && (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="flex min-w-[12rem] flex-1 flex-col gap-0.5 text-text-mute">{t('Oldingi ish qoʻshish')}
              <select className="fz-input" value={yangiOldingi} onChange={(e) => setYangiOldingi(e.target.value)}>
                <option value="">{t('Tanlang')}</option>
                {n.qatorlar.filter((x) => x.ish.razdelId !== id).map((x) => <option key={x.ish.id} value={x.ish.id}>{x.ish.nom}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-text-mute">{t('Turi')}
              <select className="fz-input w-24" value={yangiTur} onChange={(e) => setYangiTur(e.target.value as BogTuri)}><option value="FS">{'FS'}</option><option value="SS">{'SS'}</option><option value="FF">{'FF'}</option></select>
            </label>
            <label className="flex flex-col gap-0.5 text-text-mute">{t('Kechikish, ish kuni')}
              <input className="fz-input w-20" type="number" step={1} value={yangiLag} onChange={(e) => setYangiLag(e.target.value)} />
            </label>
            <button type="button" className="fz-btn" disabled={!yangiOldingi || !/^-?\d{1,4}$/.test(yangiLag)}
              onClick={() => { void bogSaqla([...faol.boglanishlar, { oldingi: Number(yangiOldingi), keyingi: id, tur: yangiTur, lag: Number(yangiLag) }]); setYangiOldingi(''); }}>{t('Qoʻshish')}</button>
          </div>
        )}
        {xato && <p role="alert" className="mt-1 text-danger">{xato}</p>}
      </div>
    </div>
  );
}

function Sozlamalar({ faol, n, onSaqla, onQaytaTuz }: { faol: KalendarQoralama; n: KRNatija; onSaqla: (q: KalendarQoralama) => Kutish; onQaytaTuz: () => void }) {
  const [sana, setSana] = useState('');
  const yillar = n.holat === 'ok' ? [...new Set([n.boshSana, n.tugash ?? n.malumTugash ?? n.boshSana, n.prognozTugash ?? n.boshSana].map((s) => Number(s.slice(0, 4))))].sort() : [];
  const bayramQosh = (lar: string[]) => void onSaqla({ ...faol, kalendar: { ...faol.kalendar, bayramlar: [...new Set([...faol.kalendar.bayramlar, ...lar])].sort() } });
  return (
    <details className="rounded-md border border-border bg-surface p-3 text-xs" data-testid="kalendar-sozlama">
      <summary className="cursor-pointer text-sm">{t('Ish kalendari, baza reja va yuklab olish')}</summary>
      <div className="mt-2 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t('Ish haftasi')}>
          <span className="text-text-mute">{t('Ish haftasi')}:</span>
          {([6, 5] as const).map((h) => (
            <button key={h} type="button" role="radio" aria-checked={faol.kalendar.hafta === h} className={`fz-btn ${faol.kalendar.hafta === h ? 'is-active' : ''}`}
              onClick={() => void onSaqla({ ...faol, kalendar: { ...faol.kalendar, hafta: h } })}>{h === 6 ? t('6 kunlik (yakshanba dam)') : t('5 kunlik (shanba, yakshanba dam)')}</button>
          ))}
        </div>
        <div>
          <div className="mb-1 text-text-mute">{t('Bayram va dam olish kunlari')}</div>
          <div className="flex flex-wrap gap-1">
            {faol.kalendar.bayramlar.map((d) => (
              <span key={d} className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5">{dmy(d)}
                <button type="button" aria-label={t('Olib tashlash')} className="text-text-mute" onClick={() => void onSaqla({ ...faol, kalendar: { ...faol.kalendar, bayramlar: faol.kalendar.bayramlar.filter((x) => x !== d) } })}>×</button>
              </span>
            ))}
            {faol.kalendar.bayramlar.length === 0 && <span className="text-text-mute">{t('Kiritilmagan')}</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-end gap-2">
            <input aria-label={t('Bayram sanasi')} className="fz-input w-40" type="date" value={sana} onChange={(e) => setSana(e.target.value)} />
            <button type="button" className="fz-btn" disabled={!sanami(sana)} onClick={() => { bayramQosh([sana]); setSana(''); }}>{t('Qoʻshish')}</button>
            {yillar.length > 0 && <button type="button" className="fz-btn" onClick={() => bayramQosh(yillar.flatMap(doimiyBayramlar))}>{t('Doimiy bayramlarni qoʻshish ({yillar})', { yillar: yillar.join(', ') })}</button>}
          </div>
          <p className="mt-1 text-[11px] text-text-mute">{t('Doimiy sanalar: 1-yanvar, 8-mart, 21-mart, 9-may, 1-sentyabr, 1-oktyabr, 8-dekabr. Hayitlar har yili eʼlon qilinadi — sanasini oʻzingiz qoʻshing.')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {n.holat === 'ok' && <button type="button" className="fz-btn" onClick={() => void onSaqla({ ...faol, baza: bazaYarat(n, bugunToshkent()) })} data-testid="kalendar-baza">{faol.baza ? t('Bazani yangilash') : t('Joriy rejani baza qilib saqlash')}</button>}
          {faol.baza && <span className="text-text-mute">{t('Baza: {sana}', { sana: dmy(faol.baza.sana) })}</span>}
          {faol.baza && <button type="button" className="fz-btn" onClick={() => void onSaqla({ ...faol, baza: null })}>{t('Bazani oʻchirish')}</button>}
          <button type="button" className="fz-btn" onClick={async () => { if (await tasdiqSora({ sarlavha: t('Bogʻliqliklarni smetadan qayta tuzish'), matn: t('Bogʻliqliklar smeta tartibidagi ketma-ketlikka qaytariladi. Davom etasizmi?') })) onQaytaTuz(); }}>{t('Bogʻliqliklarni smetadan qayta tuzish')}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="fz-btn" disabled aria-describedby="kalendar-yuklash-sabab">{t('«Календарный план» Excel')}</button>
          <span id="kalendar-yuklash-sabab" className="text-[11px] text-text-mute">{t('Yuklab olish hozircha oʻchirilgan: hujjat narxi (token kaliti) egasi tasdigʻini kutmoqda.')}</span>
        </div>
      </div>
    </details>
  );
}

function SonMaydon({ nom, qiymat, onSaqla, butun, manfiy }: { nom: string; qiymat: number | null; onSaqla: (v: number | null) => void; butun?: boolean; manfiy?: boolean }) {
  const [v, setV] = useState(qiymat == null ? '' : String(qiymat));
  useEffect(() => setV(qiymat == null ? '' : String(qiymat)), [qiymat]);
  const yubor = () => {
    const s = v.trim();
    if (s === (qiymat == null ? '' : String(qiymat))) return;
    if (s === '') { onSaqla(null); return; }
    const x = Number(s.replace(',', '.'));
    if (!Number.isFinite(x) || (!manfiy && x <= 0) || (butun && !Number.isInteger(x))) { setV(qiymat == null ? '' : String(qiymat)); return; }
    onSaqla(x);
  };
  return (
    <label className="flex flex-col gap-0.5 text-xs text-text-mute">{nom}
      <input className="fz-input w-20" type="number" step={butun ? 1 : 'any'} value={v} aria-label={nom || t('Kechikish, ish kuni')}
        onChange={(e) => setV(e.target.value)} onBlur={yubor} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </label>
  );
}

function SanaMaydon({ nom, qiymat, onSaqla }: { nom: string; qiymat: string; onSaqla: (v: string) => void }) {
  const [v, setV] = useState(qiymat);
  return (
    <label className="flex flex-col gap-0.5 text-xs text-text-mute">{nom}
      <input className="fz-input w-40" type="date" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (sanami(v) && v !== qiymat) onSaqla(v); }} />
    </label>
  );
}
