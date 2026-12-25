/**
 * Asbob sahifasiga to'g'ridan-to'g'ri kirilganda qobiqning ikkinchi darajali o'qishlari (bildirishnoma soni, yangiliklar belgisi,
 * predpisaniya, modullar) sahifaning o'z so'rovlari bilan raqobatlashmasin: ular KUTILADI va birinchi bosishda yoki {@link KUTISH_MS}
 * dan keyin yuklanadi (F2NavbatChip dagi qoida). Boshqa bo'limlarda darhol. Bir marta tayyor bo'lgach shunday qoladi.
 */
import { useEffect, useState } from 'react';

export const KUTISH_MS = 12_000;

export function useKeyinroq(darhol: boolean): boolean {
  const [tayyor, setTayyor] = useState(darhol);
  useEffect(() => {
    if (tayyor) return;
    if (darhol) { setTayyor(true); return; }
    const och = () => setTayyor(true);
    const id = window.setTimeout(och, KUTISH_MS);
    window.addEventListener('pointerdown', och, { once: true });
    window.addEventListener('keydown', och, { once: true });
    return () => { window.clearTimeout(id); window.removeEventListener('pointerdown', och); window.removeEventListener('keydown', och); };
  }, [tayyor, darhol]);
  return tayyor || darhol;
}
