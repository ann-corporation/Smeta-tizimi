/**
 * quruvchi/texnika-kunlik.ts — obyekt bo'yicha TEXNIKA KUNLIK JURNALI (mashina, haydovchi, reys, km, motosoat, yoqilg'i).
 * Manba — transport moduli reyslari (t2_tr_reys + t2_tr_bekat); miqdorlar mavjud `reysMiqdori` orqali (qayta hisoblanmaydi).
 * Reys obyektga faqat bekat orqali bog'lanadi: bekatida shu obyekt bo'lmagan reys kirmaydi (taxmin yo'q).
 * Faqat bajarilgan reyslar (yo'lda / yetkazildi / yopildi). Noma'lum miqdor — null (0 emas). Pul yo'q.
 */
import { bajarilganmi, reysMiqdori, yigindi, type BekatQator, type HaydovchiQator, type MashinaQator, type ReysQator } from '../texnika-hujjat/hisob';

export type TexnikaKunQator = {
  sana: string; mashinaId: number; mashina: string; raqam: string | null;
  haydovchilar: string[]; reysSoni: number;
  km: number | null; soat: number | null; normaL: number | null; faktL: number | null; quyildiL: number | null;
  /** Reyslardan birortasida soat ham, km ham yozilmagan. */
  olchovsiz: number;
};
export type TexnikaKunlik = { qatorlar: TexnikaKunQator[]; kunlar: string[]; mashinaSoni: number; reysSoni: number; boglanmagan: number };

export function texnikaKunlik(p: {
  obyektId: number; dan: string; gacha: string;
  mashinalar: readonly MashinaQator[]; haydovchilar: readonly HaydovchiQator[]; reyslar: readonly ReysQator[]; bekatlar: readonly BekatQator[];
}): TexnikaKunlik {
  const mashina = new Map(p.mashinalar.map((m) => [m.id, m] as const));
  const haydovchi = new Map(p.haydovchilar.map((h) => [h.id, h.ism] as const));
  const obyektReys = new Set(p.bekatlar.filter((b) => b.obyekt_id === p.obyektId).map((b) => b.reys_id));
  const davrda = p.reyslar.filter((r) => r.sana >= p.dan && r.sana <= p.gacha && bajarilganmi(r));
  const bizniki = davrda.filter((r) => obyektReys.has(r.id));
  const guruh = new Map<string, ReysQator[]>();
  for (const r of bizniki) { const k = `${r.sana}|${r.mashina_id}`; const l = guruh.get(k) ?? []; l.push(r); guruh.set(k, l); }
  const qatorlar: TexnikaKunQator[] = [...guruh.values()].map((rs) => {
    const m = mashina.get(rs[0].mashina_id) ?? null;
    const q = rs.map((r) => reysMiqdori(m, r));
    const hayd = [...new Set(rs.map((r) => (r.haydovchi_id != null ? haydovchi.get(r.haydovchi_id) : undefined) ?? (m?.haydovchi_id != null ? haydovchi.get(m.haydovchi_id) : undefined)).filter((x): x is string => !!x))];
    return {
      sana: rs[0].sana, mashinaId: rs[0].mashina_id, mashina: m?.nomi ?? `#${rs[0].mashina_id}`, raqam: m?.davlat_raqami ?? null,
      haydovchilar: hayd.sort((a, b) => a.localeCompare(b, 'ru')), reysSoni: rs.length,
      km: yigindi(q.map((x) => x.km)), soat: yigindi(q.map((x) => x.soat)), normaL: yigindi(q.map((x) => x.normaL)),
      faktL: yigindi(q.map((x) => x.faktL)), quyildiL: yigindi(q.map((x) => x.quyildiL)),
      olchovsiz: q.filter((x) => x.km == null && x.soat == null).length,
    };
  }).sort((a, b) => a.sana.localeCompare(b.sana) || a.mashina.localeCompare(b.mashina, 'ru'));
  return {
    qatorlar,
    kunlar: [...new Set(qatorlar.map((q) => q.sana))],
    mashinaSoni: new Set(qatorlar.map((q) => q.mashinaId)).size,
    reysSoni: bizniki.length,
    // Davrdagi bajarilgan reyslardan birortasi ham bekat orqali obyektga bog'lanmagan bo'lsa — foydalanuvchiga aytiladi.
    boglanmagan: davrda.filter((r) => !p.bekatlar.some((b) => b.reys_id === r.id && b.obyekt_id != null)).length,
  };
}
