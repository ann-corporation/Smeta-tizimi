/**
 * «MEN KIMMAN» (egasi 2026-12-08, E7 §1): ro'yxatdan keyin rol so'ralmaydi — yo'nalish ish davomida, ≤3 bosishda belgilanadi:
 * (1) belgilar tanlanadi, (2) «Saqlash». Telegram kabi: chiplar, hech qanday uzun forma. Yo'nalish RUXSAT BERMAYDI — faqat
 * qidiruvda topilish va tizim sizga mos ishlarni oldinga chiqarishi uchun. «Keyinroq» — shu qurilmada qayta so'ramaydi (sahifadan istalgan payt ochiladi).
 * Ma'lumot: /api/shaxsiy-ish-joyi → t2_shaxs_yonalish_royxat_v1 / t2_shaxs_yonalish_saqla_v1 (bazada tekshiriladi).
 */
import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, UserCheck } from 'lucide-react';
import { t, tilOl } from '../../i18n/til';
import { yangiOperationId } from '../../api/supabase';
import { useYonalishlar, useYonalishSaqla, type YonalishKatalog } from '../../api/t2-shaxsiy';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';

const GURUH_NOMI: Record<string, string> = {
  pudrat: 'Pudrat va ishlab chiqarish', buyurtma: 'Buyurtmachi tomoni', loyiha: 'Loyiha', nazorat: 'Nazorat va sinov',
  taminot: 'Ta‘minot va texnika', logistika: 'Transport', moliya: 'Moliya', ichki: 'Ichki xizmatlar', boshqa: 'Boshqa',
};
export const MAX_YONALISH = 10;
const kechKalit = (uid: number | null | undefined) => `t2_men_kimman_kech:${uid ?? 0}`;
export const kechiktirilganmi = (uid: number | null | undefined) => { try { return localStorage.getItem(kechKalit(uid)) === '1'; } catch { return false; } };
const kechiktir = (uid: number | null | undefined) => { try { localStorage.setItem(kechKalit(uid), '1'); } catch { /* private mode */ } };

/** Yo'nalish nomi: lug'at (kalit = o'zbek nomi); lug'atda yo'q bo'lsa ruscha — server katalogidagi nom_ru. */
export function yonalishNomi(y: Pick<YonalishKatalog, 'nom' | 'nom_ru'>): string {
  const s = t(y.nom);
  return s === y.nom && tilOl() === 'ru' && y.nom_ru ? y.nom_ru : s;
}

export function MenKimmanForma({ ixcham = false, onTayyor }: { ixcham?: boolean; onTayyor?: () => void }) {
  const k = useKompaniya();
  const uid = k.foydalanuvchi?.id;
  const q = useYonalishlar();
  const saqla = useYonalishSaqla();
  const [tanlangan, setTanlangan] = useState<Set<string> | null>(null);
  const [ochiq, setOchiq] = useState(false);
  const [saqlandi, setSaqlandi] = useState(false);
  const [xato, setXato] = useState('');
  const [opId] = useState(() => yangiOperationId()); // ikki marta bosish — bitta amal

  const d = q.data;
  const joriy = tanlangan ?? new Set((d?.mening ?? []).map((m) => m.yonalish));
  const guruhlar = useMemo(() => {
    const m = new Map<string, YonalishKatalog[]>();
    for (const y of d?.katalog ?? []) m.set(y.guruh, [...(m.get(y.guruh) ?? []), y]);
    return [...m.entries()];
  }, [d?.katalog]);

  if (q.isLoading) return <p className="text-[13px] text-text-dim" aria-busy="true">{t('Yuklanmoqda...')}</p>;
  if (!d) return <p role="alert" className="text-[13px] text-rose-300">{t('Yo‘nalishlarni o‘qib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>;

  const almashtir = (kalit: string) => {
    const n = new Set(joriy);
    if (n.has(kalit)) n.delete(kalit); else if (n.size < MAX_YONALISH) n.add(kalit);
    setTanlangan(n); setSaqlandi(false); setXato('');
  };
  async function saqlash() {
    setXato('');
    const eski = new Map((d?.mening ?? []).map((m) => [m.yonalish, m]));
    try {
      await saqla.mutateAsync({
        yonalishlar: [...joriy].map((y) => ({ yonalish: y, hudud: eski.get(y)?.hudud ?? null, tajriba_yil: eski.get(y)?.tajriba_yil ?? null, ochiq: eski.get(y)?.ochiq ?? ochiq })),
        operationId: opId,
      });
      setSaqlandi(true);
      onTayyor?.();
    } catch { setXato(t('Saqlab bo‘lmadi. Qayta urinib ko‘ring.')); }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="men-kimman">
      {guruhlar.map(([guruh, qatorlar]) => (
        <div key={guruh}>
          {!ixcham && <div className="mb-2 text-[11px] font-semibold uppercase tracking-[.06em] text-text-mute">{t(GURUH_NOMI[guruh] ?? 'Boshqa')}</div>}
          <div className="flex flex-wrap gap-2" role="group" aria-label={t(GURUH_NOMI[guruh] ?? 'Boshqa')}>
            {qatorlar.map((y) => {
              const bor = joriy.has(y.kalit);
              return (
                <button key={y.kalit} type="button" aria-pressed={bor} onClick={() => almashtir(y.kalit)}
                  className={`rounded-full border px-3.5 py-2 text-[13px] transition-colors ${bor ? 'border-accent bg-accent/15 text-text' : 'border-border text-text-dim hover:border-accent'}`}>
                  {bor && <CheckCircle2 size={13} className="mr-1 inline text-accent" aria-hidden="true" />}{yonalishNomi(y)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <label className="flex items-center gap-2 text-[12px] text-text-dim">
        <input type="checkbox" checked={ochiq} onChange={(e) => setOchiq(e.target.checked)} />
        {t('Qidiruvda ko‘rinsin (boshqalar meni topa olsin)')}
      </label>
      {xato && <p role="alert" className="text-[12px] text-rose-300">{xato}</p>}
      {saqlandi && <p role="status" className="text-[12px] text-emerald-400">{t('Saqlandi.')}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn fz-btn--primary h-11 px-5" disabled={saqla.isPending || joriy.size === 0} onClick={() => void saqlash()}>
          {saqla.isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />} {t('Saqlash')}
        </button>
        <span className="text-[12px] text-text-mute">{t('{n} ta tanlandi', { n: joriy.size })}</span>
        {ixcham && <button type="button" className="fz-btn fz-btn--ghost ml-auto" onClick={() => { kechiktir(uid); onTayyor?.(); }}>{t('Keyinroq')}</button>}
      </div>
    </div>
  );
}

/** «Bugun» ustidagi karta: faqat hali yo'nalishi yo'q va «Keyinroq» bosmagan foydalanuvchiga; yuklanmasa/xato bo'lsa — hech narsa. */
export function MenKimmanKarta() {
  const k = useKompaniya();
  const uid = k.foydalanuvchi?.id;
  const q = useYonalishlar(uid != null);
  const [yopildi, setYopildi] = useState(false);
  if (uid == null || yopildi || !q.data || q.data.mening.length > 0 || kechiktirilganmi(uid)) return null;
  return (
    <section className="fz-card mb-4 max-w-3xl" aria-label={t('Men kimman')}>
      <div className="fz-card__head">
        <div>
          <h2 className="fz-card__title flex items-center gap-2"><UserCheck size={16} aria-hidden="true" /> {t('Men kimman')}</h2>
          <p className="fz-card__sub">{t('Faoliyatingizni belgilang — tizim sizga mos ishlarni oldinga chiqaradi. Keyin o‘zgartirish mumkin.')}</p>
        </div>
      </div>
      <div className="fz-card__body"><MenKimmanForma ixcham onTayyor={() => setYopildi(true)} /></div>
    </section>
  );
}
