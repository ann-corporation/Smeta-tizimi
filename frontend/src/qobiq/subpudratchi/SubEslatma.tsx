/**
 * O'z obyekti yo'q subpudratchi obyektga bog'liq asbobni ochganda: nega ro'yxat bo'sh va ish qayerda yozilishi.
 * `SubObyektsizKontekst` — asbob sahifasi ichidagi qismlar (bo'sh holat yo'llanmasi, zayavka oynasi) shundan biladi.
 */
import { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';

export const SubObyektsizKontekst = createContext(false);

/** Obyekt tanlashni talab qiladigan sahifa kalitlari (lib/reestr/sahifa). */
export const SUB_ESLATMA_SAHIFALARI: ReadonlySet<string> = new Set([
  'fakt', 'f2-tayyorlash', 'f2', 'f2-tarix', 'f2-reestr', 'maydon', 'naryad', 'm29', 'aosr', 'foto', 'nakopitelniy', 'holat', 'obyektlar', 'logistika', 'xarid',
]);
/** Material so'rovi (zayavka) shu sahifalarda. */
const ZAYAVKA_SAHIFALARI: ReadonlySet<string> = new Set(['logistika', 'xarid']);

const ZAYAVKA_MATNI = 'Zayavka faqat o‘z obyektingiz uchun. Bosh pudratchi obyektiga material so‘rash hozircha yo‘q — unga murojaat yozing.';

export function SubEslatma({ sahifa }: { sahifa: string }) {
  const zayavka = ZAYAVKA_SAHIFALARI.has(sahifa);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-accent-soft px-3 py-2 text-[13px]" data-testid="sub-eslatma" role="status">
      <p className="min-w-0 flex-[1_1_220px]">{t('Bu ish joyining o‘z obyekti yo‘q, shuning uchun ro‘yxat bo‘sh. Bosh pudratchi bergan ish «Mening ishlarim»da sizga kelishilgan narxda yoziladi.')}{zayavka && <span className="block">{t(ZAYAVKA_MATNI)}</span>}</p>
      <Link to="/q/bosh?ishlarim=1" data-testid="sub-eslatma-havola" className="inline-flex min-h-11 flex-none items-center rounded-[10px] bg-accent px-3 text-[14px] font-semibold text-on-accent hover:opacity-90">{t('Mening ishlarim')}</Link>
    </div>
  );
}

/** Zayavka oynasidagi bo'sh obyekt tanlovi ostida. */
export function SubZayavkaIzohi() {
  if (!useContext(SubObyektsizKontekst)) return null;
  return <p className="m-0 text-[12.5px] leading-5 text-text-dim" data-testid="sub-zayavka-izoh">{t(ZAYAVKA_MATNI)} <Link to="/q/a/murojaatlar" className="underline">{t('Bosh pudratchiga yozish')}</Link></p>;
}
