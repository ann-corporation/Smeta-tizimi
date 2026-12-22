/**
 * Yordamchi oynasidagi «Shu sahifa» qatori: AI qaysi sahifani, obyektni, hujjatni ko'rib turganini ochiq ko'rsatadi va sahifa turiga mos
 * tayyor savollarni beradi (1 bosish). Ko'rsatkich qiymati bu yerda ham, modelda ham yo'q — «qayerdan olingan?» server o'quvchisidan keladi.
 */
import { MapPin } from 'lucide-react';
import { t } from '../../i18n/til';
import { jarvisTools } from '../../lib/jarvis/tool-registry';
import type { SahifaKontekst, SahifaTaklif } from '../../lib/jarvis/sahifa-kontekst';

const HUJJAT_NOMI: Record<string, string> = { f2: 'F2', f3: 'F-3', m29: 'M-29', aosr: 'AOSR', shartnoma: 'Shartnoma', hujjat: 'Hujjat', zayavka: 'Zayavka', reys: 'Reys', smeta: 'Smeta', yuk: 'Yuk' };

/** Ko'rsatkich taklifi faqat manba vositasi foydalanuvchi ruxsatiga mos bo'lsa (server baribir qayta tekshiradi). */
export function korinadiganTakliflar(ktx: SahifaKontekst, takliflar: readonly SahifaTaklif[], ruxsatlar: readonly string[] | null): SahifaTaklif[] {
  return takliflar.filter((x) => {
    if (x.vosita && ruxsatlar && !jarvisTools[x.vosita].permissions.every((p) => ruxsatlar.includes(p))) return false;
    if (!x.korsatkich) return true;
    const k = ktx.korsatkichlar.find((y) => y.kalit === x.korsatkich);
    if (!k) return false;
    if (!k.manba || !ruxsatlar) return true;
    return jarvisTools[k.manba.vosita].permissions.every((p) => ruxsatlar.includes(p));
  });
}

export function SahifaKontekstQatori({ ktx, obyektNomi, takliflar, sora, band, ixcham = false, ruxsatlar = null }: {
  ktx: SahifaKontekst; obyektNomi: string | null; takliflar: readonly SahifaTaklif[]; sora: (matn: string, korsatkich?: string) => void;
  band: boolean; ixcham?: boolean; ruxsatlar?: readonly string[] | null;
}) {
  const korinadi = korinadiganTakliflar(ktx, takliflar, ruxsatlar);
  const qism = [t(ktx.nom), obyektNomi, ktx.hujjat ? `${t(HUJJAT_NOMI[ktx.hujjat.tur] ?? 'Hujjat')} #${ktx.hujjat.id}` : null, ktx.davr,
    ktx.tanlangan ? t('{n} ta tanlangan', { n: ktx.tanlangan.idlar.length }) : null].filter(Boolean);
  return (
    <div className={`shrink-0 border-b border-border bg-surface px-3 ${ixcham ? 'py-1.5' : 'py-2'}`} data-testid="jarvis-sahifa-konteksti" aria-label={t('AI ko‘rayotgan sahifa')}>
      <p className="flex min-w-0 items-center gap-1 text-[11px] text-text-dim">
        <MapPin size={12} className="shrink-0 text-accent" aria-hidden />
        <span className="shrink-0">{t('Shu sahifa:')}</span>
        <span className="min-w-0 truncate font-medium text-text" data-testid="jarvis-sahifa-nomi">{qism.join(' · ')}</span>
      </p>
      {korinadi.length > 0 && <div className="mt-1 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="group" aria-label={t('Shu sahifa bo‘yicha savollar')}>
        {korinadi.map((x) => {
          const k = x.korsatkich ? ktx.korsatkichlar.find((y) => y.kalit === x.korsatkich) : undefined;
          const matn = k ? t(x.matn, { nom: t(k.nom) }) : t(x.matn);
          return <button key={x.tur + (x.korsatkich ?? '') + (x.belgi ?? '')} type="button" disabled={band} data-testid={`jarvis-taklif-${x.tur}`}
            onClick={() => sora(matn, x.korsatkich)}
            className="shrink-0 whitespace-nowrap rounded-full border border-accent/40 px-2.5 py-1 text-xs text-accent hover:bg-accent/10 disabled:opacity-50">{matn}</button>;
        })}
      </div>}
    </div>
  );
}
