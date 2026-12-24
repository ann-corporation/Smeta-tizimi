/**
 * Buyurtma holati — mutaxassis bo'lmagan odam ham tushunadigan bitta qator: Qabul qilindi → Mashina topildi → Yuklanmoqda → Yo'lda → Yetkazildi, har qadamda vaqti.
 * Haydovchi va yuk egasi bir xil qatorni ko'radi. Vaqti yozilmagan qadam — bo'sh (taxmin yo'q).
 */
import { t } from '../../i18n/til';
import { holatQadamlari, type HolatVaqtlar } from '../../lib/yuk-tashish/holat-qatori';
import { soatToshkent } from '../../lib/yuk-tashish/kuzatuv';

export function HolatQatori({ yukHolat, qadam, vaqtlar }: { yukHolat?: string; qadam: string | null; vaqtlar?: HolatVaqtlar | null }) {
  const q = holatQadamlari(yukHolat, qadam, vaqtlar ?? null);
  return (
    <ol className="dz-qadamlar" aria-label={t('Buyurtma yo‘li')} data-testid="holat-qatori">
      {q.map((x) => (
        <li key={x.kalit} aria-current={x.holat === 'joriy' ? 'step' : undefined} data-holat={x.holat}>
          <i aria-hidden="true" />
          <span className="break-words">{t(x.nom)}{x.holat === 'otdi' && <span className="sr-only"> {t('bajarildi')}</span>}</span>
          {x.vaqt && <time>{soatToshkent(x.vaqt)}</time>}
        </li>
      ))}
    </ol>
  );
}
