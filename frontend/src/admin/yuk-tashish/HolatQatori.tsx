/**
 * Buyurtma holati — mutaxassis bo'lmagan odam ham tushunadigan bitta qator: Qabul qilindi → Mashina topildi → Yuklanmoqda → Yo'lda → Yetkazildi, har qadamda vaqti.
 * Haydovchi va yuk egasi bir xil qatorni ko'radi. Vaqti yozilmagan qadam — bo'sh (taxmin yo'q).
 */
import { Check } from 'lucide-react';
import { t } from '../../i18n/til';
import { holatQadamlari, type HolatVaqtlar } from '../../lib/yuk-tashish/holat-qatori';
import { soatToshkent } from '../../lib/yuk-tashish/kuzatuv';

export function HolatQatori({ yukHolat, qadam, vaqtlar }: { yukHolat?: string; qadam: string | null; vaqtlar?: HolatVaqtlar | null }) {
  const q = holatQadamlari(yukHolat, qadam, vaqtlar ?? null);
  return (
    <ol className="m-0 grid list-none grid-cols-5 p-0" aria-label={t('Buyurtma yo‘li')} data-testid="holat-qatori">
      {q.map((x, i) => (
        <li key={x.kalit} aria-current={x.holat === 'joriy' ? 'step' : undefined} className="relative flex min-w-0 flex-col items-center gap-1 text-center">
          {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-3 h-0.5 w-full ${x.holat === 'kutilmoqda' ? 'bg-border' : 'bg-ok'}`} />}
          <span aria-hidden="true" className={`relative z-[1] flex h-6 w-6 items-center justify-center rounded-full ${x.holat === 'otdi' ? 'bg-ok text-white' : x.holat === 'joriy' ? 'bg-accent text-white ring-4 ring-accent/25' : 'border-2 border-border bg-surface'}`}>{x.holat === 'otdi' && <Check size={14} />}</span>
          <span className={`text-[11px] leading-tight sm:text-[13px] ${x.holat === 'joriy' ? 'font-semibold' : x.holat === 'kutilmoqda' ? 'text-text-mute' : ''}`}>{t(x.nom)}{x.holat === 'otdi' && <span className="sr-only"> {t('bajarildi')}</span>}</span>
          {x.vaqt && <span className="text-[11px] text-text-mute">{soatToshkent(x.vaqt)}</span>}
        </li>
      ))}
    </ol>
  );
}
