/** Oddiy holat qatori (5 qadam) va haydovchi daromadi — SOF funksiyalar. Noma'lum vaqt/narx — null, taxmin va 0 yo'q. */
/** `elon` — buyurtma e'lon qilingan vaqt; faqat yuk egasi tomonida bor (haydovchi javobida server bermaydi). */
export type HolatVaqtlar = { elon?: string | null; qabul: string | null; keldi: string | null; yuklandi: string | null; yetkazildi: string | null };
export type HolatQadam = { kalit: string; nom: string; holat: 'otdi' | 'joriy' | 'kutilmoqda'; vaqt: string | null };

const NOMLAR = [['elon', 'Qabul qilindi'], ['topildi', 'Mashina topildi'], ['yuklash', 'Yuklanmoqda'], ['yolda', 'Yo‘lda'], ['yetkazildi', 'Yetkazildi']] as const;
/** Reys qadami → nechanchi oddiy qadamda turibmiz. «Yuklandi» — yuk ortilgan, yo'lga chiqish kutilmoqda: hali «Yuklanmoqda» bosqichi. */
const INDEKS: Readonly<Record<string, number>> = { bron: 1, keldi: 2, yuklandi: 2, yolda: 3, yetkazdi: 4 };

export function holatQadamlari(yukHolat: string | undefined, qadam: string | null, v: HolatVaqtlar | null): HolatQadam[] {
  const i = yukHolat === 'yopildi' ? 4 : qadam != null ? INDEKS[qadam] ?? 0 : 0;
  const vaqt = [v?.elon ?? null, v?.qabul ?? null, v?.keldi ?? null, v?.yuklandi ?? null, v?.yetkazildi ?? null];
  return NOMLAR.map(([kalit, nom], k) => {
    const holat = k < i || (k === 4 && i === 4) ? 'otdi' as const : k === i ? 'joriy' as const : 'kutilmoqda' as const;
    /* «Yo'lda» qadamining vaqti sifatida yuk ortilgan vaqt olinadi — faqat haqiqatan yo'lda bo'lsa. */
    return { kalit, nom, holat, vaqt: holat === 'kutilmoqda' ? null : vaqt[k] };
  });
}

/** Toshkent kuni (UTC+5, yozgi vaqt yo'q) — 1970 dan boshlab kun raqami; noto'g'ri vaqt — null. */
const kunRaqami = (iso: string | null): number | null => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? Math.floor((t + 5 * 3600_000) / 86_400_000) : null; };
/** Toshkent sanasi «23.12.2026»; noma'lum — null. */
export const sanaToshkent = (iso: string | null): string | null => { const k = kunRaqami(iso); return k == null ? null : new Date(k * 86_400_000).toISOString().slice(0, 10).split('-').reverse().join('.'); };
export type DaromadQism = { soni: number; summa: number; narxsiz: number };
/** Bugungi va shu haftadagi (dushanbadan) yetkazilgan reyslar: kelishilgan narx, QQS siz. Narxi yo'q reys summaga 0 bo'lib qo'shilmaydi — alohida sanaladi. */
export function daromad(reyslar: ReadonlyArray<{ yetkazildi_vaqt: string | null; narx_qqs_siz: number | null }>, hozirIso: string): { bugun: DaromadQism; hafta: DaromadQism } {
  const bugun = kunRaqami(hozirIso) ?? 0;
  const dushanba = bugun - ((bugun + 3) % 7); // 1970-01-01 — payshanba
  const yig = (shart: (k: number) => boolean): DaromadQism => reyslar.reduce<DaromadQism>((s, r) => {
    const k = kunRaqami(r.yetkazildi_vaqt);
    if (k == null || !shart(k)) return s;
    const n = r.narx_qqs_siz == null ? null : Number(r.narx_qqs_siz);
    return n != null && Number.isFinite(n) ? { ...s, soni: s.soni + 1, summa: s.summa + n } : { ...s, soni: s.soni + 1, narxsiz: s.narxsiz + 1 };
  }, { soni: 0, summa: 0, narxsiz: 0 });
  return { bugun: yig((k) => k === bugun), hafta: yig((k) => k >= dushanba && k <= bugun) };
}
