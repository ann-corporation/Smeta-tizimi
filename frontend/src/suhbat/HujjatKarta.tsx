/**
 * Suhbatdagi QURAI hujjati kartasi (F-2, АОСР, zayavka): turi, raqami, obyekti, JONLI holati va bitta tugma.
 * Xabarda faqat havola turadi; mazmuni har ko'ruvchining o'z huquqi bilan serverdan olinadi — huquqi yo'q odam «yopiq» deb ko'radi.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, FileText, Lock, ShoppingCart } from 'lucide-react';
import { t } from '../i18n/til';
import { suhbatApi, type Karta } from './api';
import type { KartaHavola } from './holat';
import { isoSana, kartaHolati, kartaSarlavha, kartaTugma, kartaTuri } from './yordamchi';

/* Bir vaqtda ko'ringan kartalar bitta so'rovda (50 tagacha) olinadi; holat 60 soniyadan keyin yoki varaqqa qaytilganda yangilanadi. */
export const KARTA_YANGI_MS = 60_000;
type Yozuv = { k: Karta | null; vaqt: number };
const kesh = new Map<string, Yozuv>();
const navbat = new Map<string, KartaHavola>();
const tinglovchi = new Map<string, Set<() => void>>();
let taymer: ReturnType<typeof setTimeout> | null = null;
const kalit = (h: KartaHavola) => `${h.jadval}:${h.id}`;
export function kartaKeshTozala(): void { kesh.clear(); navbat.clear(); if (taymer) clearTimeout(taymer); taymer = null; }

async function jonat(): Promise<void> {
  taymer = null;
  const h = [...navbat.values()].slice(0, 50);
  for (const x of h) navbat.delete(kalit(x));
  if (navbat.size) taymer = setTimeout(() => void jonat(), 30);
  if (!h.length) return;
  const r = await suhbatApi.kartalar(h);
  const m = new Map((r.ok && Array.isArray(r.kartalar) ? r.kartalar : []).map(k => [`${k.jadval}:${k.id}`, k]));
  // Javob kelmasa eski ma'lum holat o'chirilmaydi, lekin keyingi ko'rsatishda qayta so'raladi
  for (const x of h) {
    const q = kalit(x);
    kesh.set(q, { k: m.get(q) ?? kesh.get(q)?.k ?? null, vaqt: m.has(q) ? Date.now() : 0 });
    for (const f of tinglovchi.get(q) ?? []) f();
  }
}
const sora = (h: KartaHavola) => { navbat.set(kalit(h), h); taymer ??= setTimeout(() => void jonat(), 30); };

function useKarta({ jadval, id }: KartaHavola): Yozuv | null {
  const q = `${jadval}:${id}`;
  const [, yangila] = useState(0);
  useEffect(() => {
    const f = () => yangila(n => n + 1);
    const s = tinglovchi.get(q) ?? new Set<() => void>();
    s.add(f); tinglovchi.set(q, s);
    const kerak = () => { if (document.visibilityState !== 'hidden' && Date.now() - (kesh.get(q)?.vaqt ?? 0) > KARTA_YANGI_MS) sora({ jadval, id }); };
    kerak();
    document.addEventListener('visibilitychange', kerak); window.addEventListener('focus', kerak);
    return () => { s.delete(f); document.removeEventListener('visibilitychange', kerak); window.removeEventListener('focus', kerak); };
  }, [q, jadval, id]);
  return kesh.get(q) ?? null;
}

export function KartaBelgi({ jadval, hajm = 20 }: { jadval: string; hajm?: number }) {
  return jadval === 't2_akt' ? <FileText size={hajm} /> : jadval === 't2_aosr' ? <ClipboardCheck size={hajm} /> : <ShoppingCart size={hajm} />;
}
const RANG = { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', info: 'text-info' } as const;

export function HujjatKarta({ havola }: { havola: KartaHavola }) {
  const y = useKarta(havola);
  const k = y?.k ?? null;
  const holat = k?.ochiq ? kartaHolati(k) : null;
  const tugma = k?.ochiq ? kartaTugma(k) : null;
  return (
    <div className="my-1 w-[min(18rem,68vw)] overflow-hidden rounded-xl border border-border bg-surface text-text" data-testid={`karta-${havola.jadval}-${havola.id}`}>
      <div className="flex gap-3 p-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">{k && !k.ochiq ? <Lock size={18} /> : <KartaBelgi jadval={havola.jadval} />}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{k?.ochiq ? kartaSarlavha(k) : kartaTuri(havola.jadval)}</div>
          {k?.ochiq ? <>
            {k.nom && <div className="line-clamp-2 text-[13px]">{k.nom}</div>}
            <div className="truncate text-xs text-text-dim">{[k.obyekt, !k.egasi && k.kompaniya, k.sana && isoSana(k.sana)].filter(Boolean).join(' · ')}</div>
            {holat && <div className={`mt-1 text-xs font-semibold ${RANG[holat.rang]}`}>{holat.matn}</div>}
          </> : <div className="text-xs text-text-dim">{!y ? t('Yuklanmoqda…') : k ? t('Bu hujjat sizga ochilmagan. Egasidan taqdim qilishni so‘rang.') : t('Hozircha holatini ko‘rsatib bo‘lmadi.')}</div>}
        </div>
      </div>
      {tugma && <Link to={tugma.yol} onClick={e => e.stopPropagation()} className={`block border-t border-border px-3 py-2.5 text-center text-sm font-semibold ${tugma.amal ? 'bg-accent text-[var(--on-accent)]' : 'text-[var(--accent-text)] hover:bg-surface-2'}`}>{tugma.nom}</Link>}
    </div>
  );
}
