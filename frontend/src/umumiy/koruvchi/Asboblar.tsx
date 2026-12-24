/** Rendererlarning umumiy asbob tugmalari. */
import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { t } from '../../i18n/til';

export function Tugma({ nom, bos, ochiq, faol, children }: { nom: string; bos(): void; ochiq?: boolean; faol?: boolean; children: ReactNode }) {
  return <button type="button" className={`kv-tugma ${faol ? 'kv-tugma--faol' : ''}`} aria-label={nom} title={nom} aria-pressed={faol} disabled={ochiq === false} onClick={bos}>{children}</button>;
}

export function Masshtab({ qiymat, onKatta, onAsl, aslNom }: { qiymat: number; onKatta(nisbat: number): void; onAsl(): void; aslNom: string }) {
  return (
    <div className="kv-guruh">
      <Tugma nom={t('Kichraytirish')} bos={() => onKatta(1 / 1.2)}><Minus size={16} /></Tugma>
      <button type="button" className="kv-tugma kv-tugma--matn tabular-nums" title={aslNom} aria-label={aslNom} onClick={onAsl}>{Math.round(qiymat * 100)}%</button>
      <Tugma nom={t('Kattalashtirish')} bos={() => onKatta(1.2)}><Plus size={16} /></Tugma>
    </div>
  );
}

export function Holat({ children, xato }: { children: ReactNode; xato?: boolean }) {
  return <div className="kv-holat" role={xato ? 'alert' : 'status'}>{children}</div>;
}
