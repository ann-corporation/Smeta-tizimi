/**
 * Bosh sahifadagi «Keyingi qadam»: rol uchun bitta deterministik qator (lib/raqam-manba/tez-rol.ts), dalil sahifasiga havola.
 * LLMsiz va tokensiz. Ish bo'lmasa yoki o'qib bo'lmasa — hech narsa chizilmaydi (taxmin yo'q).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { t, useTil } from '../../i18n/til';
import type { RolNatija } from '../../lib/raqam-manba/tez-rol';

/* Sahifaga har qaytishda bazani qayta o'qimaslik uchun 5 daqiqalik xotira. */
const MUDDAT = 5 * 60_000;
const xotira = new Map<string, { vaqt: number; qiymat: Promise<RolNatija | null> }>();

export function KeyingiQadamQatori({ yol = (x) => x, className = '' }: { yol?: (x: string) => string; className?: string }) {
  const k = useKompaniya();
  const { til } = useTil();
  const kid = k.globalRejim ? null : k.joriy?.id ?? null;
  const rol = k.superadmin ? 'superadmin' : k.joriy?.rol ?? '';
  const kalit = kid == null || !rol ? null : `${kid}:${rol}:${til}`;
  const [natija, setNatija] = useState<{ kalit: string; r: RolNatija | null } | null>(null);
  useEffect(() => {
    if (kalit == null || kid == null) return;
    let tirik = true;
    let bor = xotira.get(kalit);
    if (!bor || Date.now() - bor.vaqt > MUDDAT) {
      bor = { vaqt: Date.now(), qiymat: import('../../lib/raqam-manba/tez-savol').then((m) => m.keyingiQadam(rol, kid)) };
      xotira.set(kalit, bor);
    }
    bor.qiymat.then((r) => { if (tirik) setNatija({ kalit, r }); }, () => { xotira.delete(kalit); });
    return () => { tirik = false; };
  }, [kalit, kid, rol]);
  const r = natija && natija.kalit === kalit ? natija.r : null;
  if (!r) return null;
  return (
    <section className={`rounded-xl border border-accent bg-surface p-3 ${className}`} aria-label={t('Keyingi qadam')} data-testid="keyingi-qadam-qatori">
      <p className="m-0 text-[12px] font-semibold text-accent-text">{t('Keyingi qadam')}</p>
      <p className="m-0 mt-1 text-[14px] text-text">{r.gap.replace(/\*\*/g, '')}</p>
      <Link to={yol(r.yol)} className="fz-btn mt-2 inline-flex min-h-11 items-center gap-2">{r.yolNom}<ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  );
}
