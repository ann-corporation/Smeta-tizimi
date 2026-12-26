/** Bosh'dagi tomon ish joyi: pudratchi bo'lmagan tomonning o'z asboblari birinchi turadi (hech narsa yashirilmaydi — qolganlari «Asboblar»da). */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import { asbobKatalogi, katalogIkoni } from '../asbobKatalog';
import { faqatBuyurtmachiYokiNazorat, ishingizBirinchi, ozObyektsizKatalog, SUB_OBYEKTSIZ_ASBOBLARI, type TomonProfili } from './asbobProfil';

export function TomonUy({ profil, nk, ozBor, id }: { profil: readonly TomonProfili[]; nk: NavKontekst; ozBor: boolean; id: string }) {
  if (profil.length === 0 || profil[0].kod === 'bosh-pudratchi') return null;
  const ps = ozBor ? profil : profil.map((p) => (p.kod === 'subpudratchi' ? { ...p, asboblar: SUB_OBYEKTSIZ_ASBOBLARI } : p));
  const toliq = asbobKatalogi(nk);
  const g = ishingizBirinchi(!ozBor && faqatBuyurtmachiYokiNazorat(ps) ? ozObyektsizKatalog(toliq, ps) : toliq, ps)[0];
  if (g?.kod !== 'sizning') return null;
  return (
    <section data-testid={id}>
      <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim">{t('Sizning ishingiz')}</h3>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        {g.asboblar.flatMap((a) => {
          if (!a.sahifa) return [];
          const Ikon = katalogIkoni(a.ikon);
          return [(
            <Link key={a.kod} to={a.sahifa.qobiqYol} data-testid={`${id}-${a.kod}`} className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-[14px] font-medium hover:bg-surface-3">
              <Ikon size={18} strokeWidth={1.8} className="flex-none text-accent" aria-hidden="true" />
              <span className="min-w-0 leading-tight">{t(a.nom)}</span>
            </Link>
          )];
        })}
      </div>
    </section>
  );
}
