/**
 * ish-tashkil/qulf-store.ts - O-05: «kim nima ustida ishlayapti». Ikkinchi sessiya ogohlantiriladi, bloklanmaydi.
 * (Eslatma: functions/_shared/qulf-store.ts - PIN qulfi, boshqa narsa; bu yerda ish joyi belgisi.)
 * Transport tashqaridan beriladi (shlyuz yo'li keyin ulanadi); migratsiya yo'q bo'lsa transport xato qaytaradi va do'kon
 * jim «ogohlantirishsiz» holatda qoladi: ekran avvalgidek ishlaydi.
 */
import { belgilaJavobi, type IshJoyiBoshqa } from './tekshir';

export type IshJoyiTransport = {
  belgila: (a: { resurs: string; sessiya: string; nom: string | null }) => Promise<unknown>;
  chiq: (a: { resurs: string; sessiya: string }) => Promise<unknown>;
};
export type IshJoyiHolat = { boshqalar: IshJoyiBoshqa[]; ogohlantirish: boolean; xato: string | null };

export function yangiSessiyaId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ishJoyiStore(o: { transport: IshJoyiTransport; resurs: string; sessiya?: string; nom?: string | null; oraliqMs?: number }) {
  const sessiya = o.sessiya ?? yangiSessiyaId();
  const oraliq = o.oraliqMs ?? 60_000;
  let holat: IshJoyiHolat = { boshqalar: [], ogohlantirish: false, xato: null };
  let taymer: ReturnType<typeof setInterval> | null = null;
  const obunalar = new Set<(h: IshJoyiHolat) => void>();
  const yangila = (h: IshJoyiHolat) => { holat = h; obunalar.forEach((f) => f(h)); };

  async function belgila(): Promise<IshJoyiHolat> {
    try {
      const j = belgilaJavobi(await o.transport.belgila({ resurs: o.resurs, sessiya, nom: o.nom ?? null }));
      yangila({ ...j, xato: null });
    } catch (e) {
      yangila({ boshqalar: [], ogohlantirish: false, xato: e instanceof Error ? e.message : 'xato' });
    }
    return holat;
  }
  return {
    sessiya,
    holat: () => holat,
    obuna(f: (h: IshJoyiHolat) => void) { obunalar.add(f); return () => { obunalar.delete(f); }; },
    belgila,
    async boshlash(): Promise<IshJoyiHolat> {
      const h = await belgila();
      if (!taymer) taymer = setInterval(() => { void belgila(); }, oraliq);
      return h;
    },
    async toxtat(): Promise<void> {
      if (taymer) { clearInterval(taymer); taymer = null; }
      try { await o.transport.chiq({ resurs: o.resurs, sessiya }); } catch { /* muddati o'zi tugaydi */ }
    },
  };
}
