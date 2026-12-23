/**
 * Reysdan keyingi baho — ikki tomon uchun bitta karta: 4–5 yulduz bir bosishda ketadi, 1–3 yulduzda sabab tanlanadi. O'tkazib yuborish mumkin, bir marta eslatiladi.
 * Qoidalar serverda (lib/yuk-tashish/baho.ts). Server funksiyasi hali yo'q bo'lsa karta chiqmaydi — reys baholashsiz ishlayveradi.
 */
import { useCallback, useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { Avatar } from '../../umumiy/ui/Yuza';
import type { Yangilash } from '../../lib/yuk-tashish/yuk-topish';
import { YT_XATO, ytBahoBer, ytBahoOl } from '../../api/t2-yuk-tashish';
import { BAHO_SABAB, bahoKeyin, bahoSoraladimi, reytingSon, sababNomi, sababShart, type BahoHolat, type BahoKarta, type BahoKutmoqda } from '../../lib/yuk-tashish/baho';

/** «★ 4,8 · 37 reys»; bahosi hali yo'q — «yangi». */
export function Reyting({ ortacha, reyslar }: { ortacha: number | string | null | undefined; reyslar?: number | null }) {
  const s = reytingSon(ortacha);
  return <span className="inline-flex items-center gap-1 whitespace-nowrap" data-testid="reyting">
    {s ? <><Star size={14} fill="currentColor" className="text-[var(--yulduz)]" aria-hidden="true" /><span className="sr-only">{t('Reyting')}</span><b>{s}</b></> : <span>{t('yangi')}</span>}
    {reyslar != null && reyslar > 0 && <span>· {t('{n} reys', { n: reyslar })}</span>}</span>;
}

export function useBaho(faol: boolean): { holat: BahoHolat | null; yangila: Yangilash } {
  const [holat, setHolat] = useState<BahoHolat | null>(null);
  const yangila = useCallback(async () => { const r = await ytBahoOl(); if (r.ok) setHolat(r.natija); }, []);
  useEffect(() => { if (faol) void yangila(); }, [faol, yangila]);
  return { holat, yangila };
}

export function BahoKartasi({ k, onTugadi, onKeyin }: { k: BahoKutmoqda; onTugadi: () => void; onKeyin?: () => void }) {
  const [ball, setBall] = useState(k.berilgan?.ball ?? 0);
  const [sabab, setSabab] = useState<string[]>(k.berilgan?.sabablar ?? []);
  const [berildi, setBerildi] = useState(k.berilgan != null);
  const [tahrir, setTahrir] = useState(false);
  const [band, setBand] = useState(false);
  const yubor = async (b: number, s: string[]) => {
    setBand(true);
    const r = await ytBahoBer(k.bron_id, b, s, berildi);
    setBand(false);
    if (!r.ok) { toast(t(YT_XATO[r.code] ?? 'Xatolik yuz berdi. Qayta urining.'), 'danger'); if (r.code === 'BAHO_QOTGAN' || r.code === 'BAHO_BERILGAN' || r.code === 'BAHO_MUDDATI') onTugadi(); return; }
    setBerildi(true); setTahrir(false); onTugadi();
  };
  const yulduz = (n: number) => { const s = sabab.filter((x) => BAHO_SABAB[k.tomon].find((y) => y.kalit === x)?.yaxshi === !sababShart(n)); setBall(n); setSabab(s); if (!sababShart(n)) void yubor(n, s); };
  const past = sababShart(ball), kim = k.kim ?? (k.tomon === 'ega' ? t('Haydovchi') : t('Yuk egasi'));
  if (berildi && !tahrir) {
    return <div className="dz-karta flex flex-wrap items-center justify-between gap-2 !py-2 text-[15px]" role="status"><span className="min-w-0 break-words">{t('Rahmat! Bahongiz')}: <b>{ball}</b> · {kim}</span>
      <button type="button" className="dz-havola" onClick={() => setTahrir(true)}>{t('O‘zgartirish (1 soat ichida)')}</button></div>;
  }
  return (
    <section className="dz-karta flex flex-col gap-4 !py-6" aria-label={t('Reysni baholang')}>
      <div className="flex flex-col items-center gap-1 text-center"><Avatar nom={kim} olcham="katta" /><h2 className="dz-katta mt-2 !text-[22px]">{kim}</h2>
        <p className="dz-izoh">{k.bekor ? t('Reys bekor qilindi') : k.yuk} · {k.a_nom ?? '—'} → {k.b_nom ?? '—'}</p></div>
      <div className="flex justify-center gap-1" role="group" aria-label={k.tomon === 'ega' ? t('Haydovchini baholang') : t('Yuk egasini baholang')}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={band} aria-pressed={ball === n} aria-label={t('{n} yulduz', { n })} onClick={() => yulduz(n)} className={`flex h-14 w-14 items-center justify-center rounded-full transition-transform active:scale-90 disabled:opacity-50 ${n <= ball ? 'text-[var(--yulduz)]' : 'text-text-mute opacity-45'}`}><Star size={42} strokeWidth={1.5} fill="currentColor" aria-hidden="true" /></button>)}
      </div>
      {ball > 0 && (
        <div className="dz-chiq flex flex-col gap-3"><p className="dz-matn text-center font-medium">{past ? t('Nima yoqmadi? Bittasini tanlang.') : t('Nima yoqdi? (ixtiyoriy)')}</p>
          <div className="flex flex-wrap justify-center gap-2">{BAHO_SABAB[k.tomon].filter((s) => s.yaxshi === !past).map((s) => { const on = sabab.includes(s.kalit); return <button key={s.kalit} type="button" aria-pressed={on} onClick={() => setSabab(on ? sabab.filter((x) => x !== s.kalit) : [...sabab, s.kalit].slice(-5))} className="dz-chip">{t(s.nom)}</button>; })}</div>
          <button type="button" disabled={band || (past && !sabab.length)} onClick={() => void yubor(ball, sabab)} className="dz-btn dz-btn--keng dz-btn--asosiy mt-1">{t('Yuborish')}</button></div>
      )}
      <p className="dz-izoh text-center">{t('Baho qarshi tomonga darrov ko‘rinmaydi: ikkalangiz baholagach yoki 14 kundan keyin ochiladi. Kim yozgani aytilmaydi.')}</p>
      {onKeyin && !berildi && <button type="button" className="dz-havola dz-havola--sokin self-center" onClick={onKeyin}>{t('Keyinroq')}</button>}
    </section>
  );
}

/** Baholash kutayotgan reyslar. `bronId` — faqat shu reys (kuzatuv kartasida); berilmasa — hammasi: birinchisi ochiq, qolgani ro'yxatda. */
export function BahoSorovi({ holat, yangila, bronId }: { holat: BahoHolat | null; yangila: Yangilash; bronId?: number }) {
  const [, qayta] = useState(0);
  const hammasi = (holat?.kutilmoqda ?? []).filter((k) => bronId == null || k.bron_id === bronId);
  if (!hammasi.length) return null;
  const birinchi = hammasi.find((k) => k.berilgan == null && (bronId != null || bahoSoraladimi(k.bron_id))) ?? null;
  const qolgan = hammasi.filter((k) => k !== birinchi);
  return (
    <>
      {birinchi && <BahoKartasi key={birinchi.bron_id} k={birinchi} onTugadi={() => void yangila()} onKeyin={bronId == null ? () => { bahoKeyin(birinchi.bron_id); qayta((n) => n + 1); } : undefined} />}
      {qolgan.length > 0 && (bronId != null ? qolgan.map((k) => <BahoKartasi key={k.bron_id} k={k} onTugadi={() => void yangila()} />)
        : <details className="dz-ochiladi"><summary>{t('Baholash mumkin bo‘lgan reyslar')} ({qolgan.length})</summary><div className="flex flex-col gap-2 pb-3">{qolgan.map((k) => <BahoKartasi key={k.bron_id} k={k} onTugadi={() => void yangila()} />)}</div></details>)}
    </>
  );
}

/** Mening bahom: o'rtacha, reyslar soni, sabablar jamlangan (kim yozgani yo'q). */
export function MeningBahom({ k }: { k: BahoKarta | null }) {
  if (!k) return null;
  return (
    <section className="dz-karta flex flex-col gap-3" aria-label={t('Mening bahom')}>
      <div className="flex items-center justify-between gap-2"><h2 className="dz-sarlavha">{t('Mening bahom')}</h2><span className="text-[17px]"><Reyting ortacha={k.ortacha} reyslar={k.reyslar} /></span></div>
      {k.sabablar.length > 0 && <div className="flex flex-wrap gap-2 text-[13px]">{k.sabablar.map((s) => { const n = sababNomi(s.kalit); return n ? <span key={s.kalit} className="dz-belgi">{t(n)} · {s.soni}</span> : null; })}</div>}
    </section>
  );
}
