/** Tez-tez kiradigan mashinalar: shu telefondagi tarix + bugungi lenta. Faqat raqamni tugma bilan to'ldirish uchun. */
import type { DvYozuv } from '../../lib/darvoza/tur';

const kalit = (kid: number) => `qurai:darvoza-raqam:${kid}`;
type Tarix = Record<string, number>;

function oqi(kid: number): Tarix {
  try { const v = JSON.parse(localStorage.getItem(kalit(kid)) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Tarix : {}; } catch { return {}; }
}

export function raqamEslabQol(kid: number, raqam: string): void {
  const r = raqam.trim().toUpperCase();
  if (!r) return;
  const x = oqi(kid); x[r] = (x[r] ?? 0) + 1;
  const eng = Object.entries(x).sort((a, b) => b[1] - a[1]).slice(0, 50);
  try { localStorage.setItem(kalit(kid), JSON.stringify(Object.fromEntries(eng))); } catch { /* xotira yopiq — tugmalarsiz ishlaydi */ }
}

export function tezRaqamlar(kid: number, yozuvlar: DvYozuv[] | undefined, soni = 6): string[] {
  const x = { ...oqi(kid) };
  for (const y of yozuvlar ?? []) {
    const r = y.tur === 'mashina_kirdi' && !y.tuzatildi ? y.raqam?.trim().toUpperCase() : null;
    if (r) x[r] = Math.max(x[r] ?? 0, 1);
  }
  return Object.entries(x).sort((a, b) => b[1] - a[1]).slice(0, soni).map(([r]) => r);
}
