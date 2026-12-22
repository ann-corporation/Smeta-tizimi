/**
 * AiOchirgichKarta.tsx — AI o'chirgich (migratsiya 20270212010800): bitta tugma bilan pullik AI chaqiruvlarini to'xtatish.
 *   kompaniyaId = null  → PLATFORMA (superadmin AI markazi): hamma kompaniyalar uchun;
 *   kompaniyaId = son   → shu kompaniya (Sozlamalar → AI): faqat kompaniya admini.
 * Tasdiqlashda oqibat aytiladi va sabab majburiy; kartada kim, qachon, nega o'zgartirgani ko'rinadi. Narx/USD yo'q.
 * Migratsiya qo'llanmagan bo'lsa (holat o'qilmasa) — hech narsa ko'rinmaydi, ekran avvalgidek ishlaydi (`onMavjud(false)`).
 */
import { useCallback, useEffect, useState } from 'react';
import { Power, PowerOff } from 'lucide-react';
import { aiHolatOl, aiOchirgichBelgila, type AiOchirgichHolati } from '../../api/t2-ai-ochirgich';
import { t } from '../../i18n/til';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { aiHolatKeshTozala } from '../../umumiy/ui/AiOchiqXabar';

const vaqtMatni = (v: string | null) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('ru-RU'); };

export function AiOchirgichKarta({ kompaniyaId, onMavjud }: { kompaniyaId: number | null; onMavjud?: (bor: boolean) => void }) {
  const [h, setH] = useState<AiOchirgichHolati | null>(null);
  const [band, setBand] = useState(false);
  const platforma = kompaniyaId == null;

  const yukla = useCallback(async () => {
    const r = await aiHolatOl(kompaniyaId);
    setH(r.ok ? r.natija : null);
    onMavjud?.(r.ok);
  }, [kompaniyaId, onMavjud]);
  useEffect(() => { void yukla(); }, [yukla]);

  if (!h) return null;
  /* Shu darajadagi holat: platforma kartasi — platforma bayrog'i; kompaniya kartasi — kompaniya bayrog'i. */
  const ochirilgan = platforma ? h.platformaOchirilgan : h.kompaniyaOchirilgan;
  const platformaTosdi = !platforma && h.platformaOchirilgan;

  const almashtir = async () => {
    const o = !ochirilgan;
    const matn = o
      ? (platforma
        ? t('Hamma kompaniyalarda AI darhol to‘xtaydi: Jarvis, AI tugmalari va fon ishchilar javob bermaydi, token sarflanmaydi va provayderga so‘rov ketmaydi. AI dan boshqa hamma narsa odatdagidek ishlaydi.')
        : t('Kompaniyangizda hech kim AI dan foydalana olmaydi: Jarvis va AI tugmalari «AI o‘chirilgan» deb javob beradi, token sarflanmaydi. AI dan boshqa hamma narsa ishlaydi. Istalgan vaqt yoqishingiz mumkin.'))
      : (platforma
        ? t('AI hamma kompaniyalar uchun yana ishlaydi va tokenlar yana sarflanadi (o‘z o‘chirgichini yoqmagan kompaniyalarda).')
        : t('Kompaniyangizda AI yana ishlaydi va tokenlar yana sarflanadi.'));
    const sabab = await matnSora({
      sarlavha: o ? (platforma ? 'AI ni hamma uchun o‘chirasizmi?' : 'Kompaniyada AI ni o‘chirasizmi?') : 'AI ni yoqasizmi?',
      matn, yorliq: 'Sabab (majburiy, kamida 5 belgi)', majburiy: true, minUzunlik: 5,
      xavfli: o, tasdiqMatni: o ? 'AI ni o‘chirish' : 'AI ni yoqish', bekorMatni: 'Bekor qilish',
    });
    if (sabab == null) return;
    setBand(true);
    try {
      const r = await aiOchirgichBelgila(kompaniyaId, o, sabab.trim());
      if (r.ok) { aiHolatKeshTozala(); toast(o ? t('AI o‘chirildi') : t('AI yoqildi'), 'ok'); await yukla(); }
      else toast(r.error, 'danger');
    } finally { setBand(false); }
  };

  const tafsilot = h.tafsilot;
  return (
    <section className={`karta space-y-2 p-3 ${ochirilgan ? 'border-warn/50' : ''}`} aria-label={platforma ? t('AI o‘chirgichi (platforma)') : t('AI o‘chirgichi (kompaniya)')} data-testid="ai-ochirgich">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`grid h-7 w-7 place-items-center rounded-full ${ochirilgan ? 'bg-warn/15 text-warn' : 'bg-ok/15 text-ok'}`} aria-hidden>
          {ochirilgan ? <PowerOff size={15} /> : <Power size={15} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-text" role="status">
            {ochirilgan
              ? (platforma ? t('AI hamma uchun o‘chirilgan') : t('AI kompaniyada o‘chirilgan'))
              : (platforma ? t('AI hamma uchun yoqilgan') : t('AI kompaniyada yoqilgan'))}
          </div>
          <div className="text-[12px] text-text-mute">
            {platforma ? t('Provayder nosozligi, nazoratsiz sarf yoki hodisada barcha pullik AI chaqiruvlarini bir zumda to‘xtatadi.') : t('O‘chirsangiz, kompaniyada hech kim AI dan foydalana olmaydi va token sarflanmaydi.')}
          </div>
        </div>
        {h.tahrirMumkin
          ? <button type="button" disabled={band} onClick={() => void almashtir()} className={`fz-btn ${ochirilgan ? 'fz-btn--primary' : 'fz-btn--danger'}`}>{ochirilgan ? t('AI ni yoqish') : t('AI ni o‘chirish')}</button>
          : <span className="text-[12px] text-text-mute">{platforma ? t('Faqat platforma administratori o‘zgartira oladi.') : t('Faqat kompaniya administratori o‘zgartira oladi.')}</span>}
      </div>
      {platformaTosdi && <p className="text-[12px] text-warn">{t('Platforma AI ni hamma uchun o‘chirgan — uni faqat platforma administratori yoqadi. Kompaniya o‘chirgichi alohida saqlanadi.')}</p>}
      {ochirilgan && h.tahrirMumkin && (tafsilot.sabab || tafsilot.kim) && (
        <dl className="grid gap-x-3 gap-y-0.5 text-[12px] sm:grid-cols-[auto_1fr]" data-testid="ai-ochirgich-tafsilot">
          <dt className="text-text-mute">{t('Kim o‘chirgan')}</dt><dd className="text-text">{tafsilot.kim ?? '—'}</dd>
          <dt className="text-text-mute">{t('Qachon')}</dt><dd className="text-text">{vaqtMatni(tafsilot.vaqt)}</dd>
          <dt className="text-text-mute">{t('Sabab')}</dt><dd className="break-words text-text">{tafsilot.sabab ?? '—'}</dd>
        </dl>
      )}
      {h.tahrirMumkin && h.jurnal.length > 0 && (
        <details className="text-[12px]">
          <summary className="cursor-pointer text-text-dim">{t('O‘zgarishlar tarixi')} ({h.jurnal.length})</summary>
          <ul className="mt-1 space-y-1">
            {h.jurnal.map((j, i) => (
              <li key={`${j.vaqt}-${i}`} className="border-t border-border/60 pt-1">
                <b className="text-text">{j.ochirilgan ? t('O‘chirildi') : t('Yoqildi')}</b> · {vaqtMatni(j.vaqt)} · {j.kim ?? '—'}
                <div className="break-words text-text-dim">{j.sabab}</div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
