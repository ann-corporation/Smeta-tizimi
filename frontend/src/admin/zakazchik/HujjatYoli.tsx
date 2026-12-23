/**
 * HujjatYoli.tsx — hujjat yo'li: yuborildi → texnik nazorat → buyurtmachi qabuli → to'lov. Birinchi qator — xulosa (hozir kimda, mendan nima kerak).
 * Bosqichlar serverdan (t2_tomon_yol_v1); bu yerda hisob va qaror yo'q.
 */
import { AlertTriangle, Check, Circle, Clock } from 'lucide-react';
import { t } from '../../i18n/til';
import type { Bosqich, BosqichHolati, BosqichKaliti, HujjatYoli as Yol } from '../../api/t2-hujjat-yoli';
import { navbatGapi } from '../../lib/kutilmoqda/navbat';
import { sana } from './tomon-yordam';

const BOSQICH_NOMI: Record<BosqichKaliti, string> = { ichki: 'Ichki tekshiruv', yuborildi: 'Yuborildi', texnik: 'Texnik nazorat', yakuniy: 'Buyurtmachi qabuli', tolov: 'To‘lov' };
const HOLAT_NOMI: Record<BosqichHolati, string> = {
  bajarildi: 'Bajarildi', navbatda: 'Hozir shu yerda', kutmoqda: 'Navbati kelmagan', kamchilik: 'Kamchilik topildi', rad: 'Rad etildi', qaytarildi: 'Qaytarib olindi',
  xabar: 'Pul o‘tkazilgani xabar qilindi, tasdiq kutilmoqda', forma3_kerak: 'Forma-3 hali yozilmagan', tolov_kutilmoqda: 'To‘lov kutilmoqda',
};
const rangi = (h: BosqichHolati) => (h === 'bajarildi' ? 'text-ok' : h === 'kamchilik' || h === 'rad' ? 'text-danger' : h === 'kutmoqda' || h === 'qaytarildi' ? 'text-text-mute' : 'text-warn');
const Belgi = ({ h }: { h: BosqichHolati }) => { const I = h === 'bajarildi' ? Check : h === 'kamchilik' || h === 'rad' ? AlertTriangle : h === 'kutmoqda' || h === 'qaytarildi' ? Circle : Clock; return <I size={16} className={`mt-0.5 flex-none ${rangi(h)}`} aria-hidden="true" />; };

/** Bosqich nomi: to'lov xabari va bajarilgan qabul uchun aniq so'z. */
const holatMatni = (b: Bosqich) => t(b.kalit === 'tolov' && b.holat === 'bajarildi' ? 'Pul kelgani tasdiqlandi' : HOLAT_NOMI[b.holat] ?? 'Navbati kelmagan');

export function HujjatYoli({ yol }: { yol: Yol }) {
  const g = navbatGapi(yol.navbat);
  return (
    <section aria-label={t('Hujjat yo‘li')} data-testid="hujjat-yoli" className="space-y-2">
      <p role="status" className={`fz-note ${yol.navbat.mening_navbatim ? 'fz-note--warn' : 'fz-note--info'} text-[14px] font-semibold`}>{t(g.matn, g.params)}</p>
      {yol.navbat.mening_navbatim && yol.navbat.texnik_izoh && <p className="text-[13px] text-text-dim">{t('Texnik nazorat izohi')}: {yol.navbat.texnik_izoh}</p>}
      <ol className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
        {yol.bosqichlar.map((b) => (
          <li key={b.kalit} className="flex gap-2 text-[13px]" data-bosqich={b.kalit} data-holat={b.holat}>
            <Belgi h={b.holat} />
            <span className="min-w-0">
              <span className="block font-semibold text-text">{t(BOSQICH_NOMI[b.kalit] ?? 'Texnik nazorat')}</span>
              <span className={`block ${rangi(b.holat)}`}>{holatMatni(b)}</span>
              {(b.kompaniya || b.vaqt) && <span className="block break-words text-[12px] text-text-dim">{[b.kompaniya, b.kim, b.vaqt ? sana(b.vaqt) : null].filter(Boolean).join(' · ')}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
