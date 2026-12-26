/**
 * Qarz sonini ko'rsatish: manfiy qarz — «Avans» (mijoz oldindan to'lagan), qarz emas. Faqat ko'rinish; son serverdan o'zgarmay keladi.
 * `bosh` — kartadagi katta son uchun (qalin); aks holda jadval katagi.
 */
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { qarzKorinish } from '../../lib/qarzdorlik/debitor';

export function QarzSon({ v, kasr, bosh }: { v: number | null | undefined; kasr?: number; bosh?: boolean }) {
  const k = qarzKorinish(v);
  if (k.tur === 'nomalum') return <span className="text-text-mute">{t('kiritilmagan')}</span>;
  const son = bosh ? <b className="text-[15px]"><FmtN val={k.qiymat} {...(kasr != null ? { kasr } : {})} /></b> : <FmtN val={k.qiymat} {...(kasr != null ? { kasr } : {})} />;
  if (k.tur === 'qarz') return son;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-1" data-testid="qarz-avans">
      <span className="fz-chip fz-chip--ok">{t('Avans / ortiqcha to‘lov')}</span>{son}
    </span>
  );
}
