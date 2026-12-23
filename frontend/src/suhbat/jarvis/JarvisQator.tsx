/** Suhbat ichidagi Jarvisning yengil qismlari: xabar tagidagi javob o'rni (og'ir ko'rinish faqat javob kelganda yuklanadi) va yozish ustidagi savollar paneli. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Sparkles, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useIxtiyoriyQueryClient } from '../../api/t2-obyektlar-kesh';
import { IyerarxiyaTanlagich } from '../../umumiy/ui/IyerarxiyaTanlagich';
import type { RoyxatElement, Xabar } from '../holat';
import { xabarMatni } from '../yordamchi';
import { jarvisNamunalari, jarvisSavoli, javobKartasi, suhbatKartalari } from './chaqiruv';
import { javobKaliti, jarvisSora, obyektTanla, qamrovAniqla, useJarvisJavob, type Qamrov } from './javoblar';

const JarvisJavobi = lazy(() => import('./JarvisJavobi'));

/** Suhbatning Jarvis uchun konteksti: kompaniya, huquqlar va savol yuborish. Foydalanuvchidan hech narsa so'ralmaydi. */
export function useJarvisSuhbat(element: RoyxatElement, men: number | null, xabarlar: readonly Xabar[] | undefined) {
  const { joriy, kompaniyalar } = useKompaniya(); const qc = useIxtiyoriyQueryClient();
  const kompaniyaId = element.kompaniya_id ?? joriy?.id ?? null;
  const ruxsatlar = (kompaniyalar.find((k) => k.id === kompaniyaId) ?? (joriy?.id === kompaniyaId ? joriy : null))?.permissions ?? null;
  const guruhNomi = element.turi === 'guruh' ? element.nom : null; const suhbat = element.suhbat;
  const asos = useCallback((asl: Xabar | null | undefined) => ({ qc, men, suhbat, guruhNomi, javobKarta: javobKartasi(asl), kartalar: suhbatKartalari(xabarlar) }), [qc, men, suhbat, guruhNomi, xabarlar]);
  const sora = useCallback((klientId: string, matn: string | null, asl: Xabar | null | undefined) => {
    const savol = jarvisSavoli(matn, !!javobKartasi(asl));
    if (savol) void jarvisSora({ ...asos(asl), kompaniyaId, klientId, savol, chatXabar: asl && !asl.ochirildi ? xabarMatni(asl) || null : null });
  }, [asos, kompaniyaId]);
  return { kompaniyaId, ruxsatlar, asos, sora };
}
export type JarvisSuhbat = ReturnType<typeof useJarvisSuhbat>;

/** «@Jarvis» xabari tagida: javob, yoki — hali so'ralmagan bo'lsa — uni o'z huquqi bilan ko'rish tugmasi. */
export function JarvisJavobOrni({ js, men, suhbat, klientId, matn, asl, meniki }: { js: JarvisSuhbat; men: number | null; suhbat: string; klientId: string; matn: string | null; asl: Xabar | null | undefined; meniki: boolean }) {
  const j = useJarvisJavob(javobKaliti(men, suhbat, klientId));
  const sora = () => js.sora(klientId, matn, asl);
  if (j) return <Suspense fallback={<p className="px-4 py-1 text-[13px] text-text-dim">{t('Qarayapman…')}</p>}><JarvisJavobi j={j} onQayta={sora} /></Suspense>;
  return (
    <div className={`mt-1 flex px-2 md:px-4 ${meniki ? 'justify-end' : ''}`}>
      <button type="button" onClick={sora} data-testid="jarvis-sora" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-semibold text-[var(--accent-text)] hover:bg-surface-2"><Sparkles size={15} aria-hidden="true" />{meniki ? t('Jarvis javobini ochish') : t('Jarvisdan men ham so‘rayman')}</button>
    </div>
  );
}

/** Yozish maydoni ustida: qaysi obyekt haqida so'ralyapti va bosib yuboriladigan savollar. */
export function JarvisPaneli({ js, men, suhbat, javob, onSavol, onYop }: { js: JarvisSuhbat; men: number | null; suhbat: string; javob: Xabar | null; onSavol(m: string): void; onYop(): void }) {
  const { kompaniyaId, asos } = js;
  const [q, setQ] = useState<Qamrov | null>(null); const [token, setToken] = useState(0);
  useEffect(() => {
    if (kompaniyaId == null) return;
    let faol = true;
    void qamrovAniqla({ ...asos(javob), kompaniyaId }).then((r) => { if (faol) setQ(r); });
    return () => { faol = false; };
    // Yangi xabar kelgani obyektni almashtirmaydi: faqat panel ochilganda, javob yoki tanlov o'zgarganda qayta aniqlanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId, suhbat, javob?.seq, token]);
  const namunalar = useMemo(() => jarvisNamunalari({ hujjat: !!javobKartasi(javob), obyekt: !!q?.obyekt, ruxsatlar: js.ruxsatlar }), [javob, q?.obyekt, js.ruxsatlar]);
  const royxatBor = !!q?.obyektlar.length;
  return (
    <section className="border-b border-border px-3 py-2" aria-label={t('Jarvisdan so‘rash')} data-testid="jarvis-paneli">
      <div className="flex items-center gap-2 text-[13px]">
        <Sparkles size={17} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
        {kompaniyaId == null && <span className="min-w-0 flex-1 text-text-dim">{t('Avval kompaniyani tanlang.')}</span>}
        {kompaniyaId != null && !q && <span className="min-w-0 flex-1 text-text-dim">{t('Yuklanmoqda…')}</span>}
        {kompaniyaId != null && q && royxatBor && (
          <div className="min-w-0 flex-1"><IyerarxiyaTanlagich obyektlar={q.obyektlar} kompaniyaId={kompaniyaId} qiymat={q.obyekt?.id ?? null} yorliq={t('Qaysi obyekt haqida')} bosMatn={t('Butun kompaniya bo‘yicha')} bosBolishi eslab={false}
            onTanla={(id) => { obyektTanla(men, suhbat, id); setToken((n) => n + 1); }} testid="jarvis-obyekt" /></div>
        )}
        {kompaniyaId != null && q && !royxatBor && <span className="flex min-w-0 flex-1 items-center gap-1.5"><Building2 size={15} aria-hidden="true" />{q.xato ? t('Obyektlar ro‘yxati ochilmadi. Butun kompaniya bo‘yicha so‘raladi.') : t('Butun kompaniya bo‘yicha')}</span>}
        <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text-dim hover:bg-surface-2" aria-label={t('Yopish')} onClick={onYop}><X size={18} /></button>
      </div>
      {namunalar.length > 0 && <div className="-mx-3 mt-2 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">{namunalar.map((s) => (
        <button key={s} type="button" onClick={() => onSavol(s)} data-testid="jarvis-savol" className="min-h-[40px] shrink-0 rounded-full border border-border bg-surface-2 px-3.5 text-[13.5px] hover:bg-[var(--accent-soft)]">{s}</button>))}</div>}
      <p className="m-0 mt-1 text-[11.5px] text-text-dim">{t('Savolingizni hamma ko‘radi, javobni faqat siz.')}</p>
    </section>
  );
}
