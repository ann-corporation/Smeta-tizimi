/**
 * Suhbatlar ro'yxatini guruhlash — sof mantiq (faqat tartib; xabar oynasi va yozuvlarga tegmaydi).
 * Suhbat yozuvida obyekt/shartnoma bog'lanishi HOZIRCHA YO'Q (docs/IYERARXIYA.md, «Yetishmayotgan bog'lanishlar»), shuning uchun nomga qarab
 * taxmin qilinmaydi: kompaniya guruhlari va shaxsiy yozishmalar ajratiladi. Bog'lanish paydo bo'lsa, obyekt guruhi shu yerga qo'shiladi.
 */
export type SuhbatGuruhKodi = 'kompaniya' | 'shaxsiy';
export type SuhbatGuruhi<E> = { kod: SuhbatGuruhKodi; nom: string; elementlar: E[] };

const NOMLAR: Record<SuhbatGuruhKodi, string> = { kompaniya: 'Kompaniya guruhlari', shaxsiy: 'Shaxsiy yozishmalar' };

/** Hech bir suhbat tushib qolmaydi; guruh ichida kelgan tartib (oxirgi faollik) saqlanadi; bo'sh guruh chiqmaydi. */
export function suhbatGuruhla<E extends { turi: string; kompaniya_id: number | null }>(royxat: readonly E[]): SuhbatGuruhi<E>[] {
  const kod = (e: E): SuhbatGuruhKodi => (e.turi === 'guruh' && e.kompaniya_id != null ? 'kompaniya' : 'shaxsiy');
  return (Object.keys(NOMLAR) as SuhbatGuruhKodi[])
    .map((k) => ({ kod: k, nom: NOMLAR[k], elementlar: royxat.filter((e) => kod(e) === k) }))
    .filter((g) => g.elementlar.length > 0);
}

/* ---------- Bog'langan suhbatlar: LOYIHA › SHARTNOMA › OBYEKT guruhlari ---------- */
export type SuhbatBogi = { suhbat: string; loyiha_id: number | null; shartnoma_id: number | null; obyekt_id: number | null };
export type SuhbatTugunManba = {
  loyihalar: ReadonlyArray<{ id: number; nom: string | null }>;
  shartnomalar: ReadonlyArray<{ id: number; nom: string | null; raqam: string | null; loyiha_id: number | null }>;
  obyektlar: ReadonlyArray<{ id: number; nom: string | null; loyiha_id: number | null; shartnoma_id: number | null }>;
};
/** `bogsiz` — havolasi yo'q (yoki nishoni daraxtda yo'q) suhbatlar. Yo'l qismlari nom bilan; qavat bog'lanmagan bo'lsa null. */
export type SuhbatTuguni<E> = { kalit: string; bogsiz: boolean; yol: string[]; elementlar: E[] };

export function suhbatDaraxti<E extends { suhbat: string }>(royxat: readonly E[], boglar: readonly SuhbatBogi[], m: SuhbatTugunManba,
  nomlar: { loyiha(id: number, nom: string | null): string; shartnoma(s: { id: number; nom: string | null; raqam: string | null }): string }): SuhbatTuguni<E>[] {
  const loyiha = new Map(m.loyihalar.map((l) => [l.id, l]));
  const shartnoma = new Map(m.shartnomalar.map((s) => [s.id, s]));
  const obyekt = new Map(m.obyektlar.map((o) => [o.id, o]));
  const bog = new Map(boglar.map((b) => [b.suhbat, b]));
  const guruhlar = new Map<string, SuhbatTuguni<E>>();
  const bogsiz: E[] = [];
  for (const e of royxat) {
    const b = bog.get(e.suhbat);
    const o = b?.obyekt_id != null ? obyekt.get(b.obyekt_id) : undefined;
    const s = b?.shartnoma_id != null ? shartnoma.get(b.shartnoma_id) : o?.shartnoma_id != null ? shartnoma.get(o.shartnoma_id) : undefined;
    const lId = b?.loyiha_id ?? o?.loyiha_id ?? s?.loyiha_id ?? null;
    const l = lId != null ? loyiha.get(lId) : undefined;
    const yol = [l && nomlar.loyiha(l.id, l.nom), s && nomlar.shartnoma(s), o && (o.nom ?? `#${o.id}`)].filter((x): x is string => !!x);
    if (!b || !yol.length) { bogsiz.push(e); continue; }
    const kalit = `l:${l?.id ?? '-'}|s:${s?.id ?? '-'}|o:${o?.id ?? '-'}`;
    const g = guruhlar.get(kalit) ?? { kalit, bogsiz: false, yol, elementlar: [] };
    g.elementlar.push(e); guruhlar.set(kalit, g);
  }
  const tartib = [...guruhlar.values()].sort((a, b) => a.yol.join(' › ').localeCompare(b.yol.join(' › '), undefined, { numeric: true }));
  return bogsiz.length ? [...tartib, { kalit: 'bogsiz', bogsiz: true, yol: [], elementlar: bogsiz }] : tartib;
}
