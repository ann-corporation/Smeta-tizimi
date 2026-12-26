/**
 * «Tizim topdi»: mavjud o'qishlardan ziddiyatlarni yig'adi. Toza TS; hech narsa yozmaydi.
 * Har topilma: nima, qancha (null = summasi noma'lum), nega muhim, qayerda tuzatiladi. O'qilmagan manba — `tekshirilmadi` da.
 */
import { t } from '../../i18n/til';
import { yigindi2, yigindi2Qatiy } from '../hisob-yadro/yaxlit';
import { bankMosligi, takrorJuftlar } from './tekshiruv';
import { davrHisobla, type DavrTekshirXom } from '../bux-kuchli/davr-tekshir';
import { solishtiruvMatni, tuzatishYoli } from './tuzatish-yoli';
import type { BuxHolat, BuxJurnal, BuxKontragent, BuxOsv, BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import type { Fakturalanmagan } from '../../api/t2-bux-yangi';
import type { RahbarDiqqat } from '../../api/t2-rahbar-panel';
import type { SolishtiruvIstisno } from '../../api/t2-solishtiruv';

export type Daraja = 'jiddiy' | 'orta' | 'kichik';
export type Topilma = {
  id: string; daraja: Daraja; nima: string; qancha: number | null; soni: number | null; nega: string;
  yol: string; amal: string;
  /** Holat o'zgarsa imzo o'zgaradi — yopilgan topilma qayta chiqadi. */
  imzo: string;
  /** Server navbatidagi farq — sababi serverda saqlanadi. */
  istisnoId?: number;
};

/** `undefined` — manba so'ralmagan; `null` — o'qib bo'lmadi. */
export type TopilmaKirish = {
  holat?: BuxHolat | null;
  /** Oxirgi 90 kun: bank mosligi uchun. */
  osvDavr?: BuxOsv | null;
  /** Boshidan bugungacha: qoldiqlar uchun. */
  osv?: BuxOsv | null;
  jurnal?: BuxJurnal | null;
  tolov?: BuxTolovRoyxat | null;
  kontragent?: BuxKontragent | null;
  fakturalanmagan?: Fakturalanmagan | null;
  /** O'tgan oy tekshiruvi. */
  davr?: DavrTekshirXom | null;
  diqqat?: RahbarDiqqat[] | null;
  solishtiruv?: SolishtiruvIstisno[] | null;
  bugun: string;
};

const BUX = '/admin/buxgalteriya?tab=';
const TARTIB: Record<Daraja, number> = { jiddiy: 0, orta: 1, kichik: 2 };

export function oldingiOy(bugun: string): string {
  const y = Number(bugun.slice(0, 4)), m = Number(bugun.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function topilmalarTuz(k: TopilmaKirish): { topilmalar: Topilma[]; tekshirilmadi: string[] } {
  const x: Topilma[] = [];
  const yoq: string[] = [];
  const qosh = (v: Omit<Topilma, 'imzo'> & { imzo?: string }) => x.push({ ...v, imzo: v.imzo ?? `${v.soni ?? ''}|${v.qancha ?? ''}` });
  const manba = (qiymat: unknown, nom: string) => { if (qiymat === null) yoq.push(nom); };

  manba(k.fakturalanmagan, t('F-2 ↔ F-3 (fakturalanmagan ishlar)'));
  manba(k.tolov, t('To‘lovlar reestri'));
  manba(k.osv, t('Oborot-saldo'));
  manba(k.jurnal, t('Provodkalar jurnali'));
  manba(k.kontragent, t('Kontragent qoldiqlari'));
  manba(k.davr, t('O‘tgan oy tekshiruvi'));
  manba(k.solishtiruv, t('Modullar orasidagi farqlar'));
  manba(k.diqqat, t('Rahbar paneli signallari'));
  yoq.push(t('Me’yordan ortiq material chiqimi: M-29 da obyekt bo‘yicha tekshiriladi, kompaniya bo‘yicha umumiy manba hali yo‘q.'));

  const sol = (k.solishtiruv ?? []).filter((s) => s.holat === 'ochiq');
  const solBor = (kod: string) => sol.some((s) => s.qoida === kod);
  for (const s of sol) {
    const farq = typeof s.dalil?.farq === 'number' ? (s.dalil.farq as number) : null;
    qosh({
      id: `sol:${s.id}`, istisnoId: s.id, daraja: s.jiddiylik === 'high' ? 'jiddiy' : s.jiddiylik === 'medium' ? 'orta' : 'kichik',
      nima: s.obyekt_nom ? `${solishtiruvMatni(s).nom} — ${s.obyekt_nom}` : solishtiruvMatni(s).nom, qancha: farq, soni: null, nega: solishtiruvMatni(s).tavsif, yol: tuzatishYoli(s), amal: t('Tuzatish joyi'),
    });
  }

  const f3siz = (k.fakturalanmagan?.qatorlar ?? []).filter((q) => q.fakturalanmagan_soni > 0);
  if (f3siz.length) {
    qosh({
      id: 'f2_f3siz', daraja: 'jiddiy', nima: t('Tasdiqlangan F-2 bor, F-3 chiqarilmagan'), soni: yigindi2(f3siz.map((q) => q.fakturalanmagan_soni)),
      qancha: yigindi2Qatiy(f3siz.map((q) => q.fakturalanmagan?.ustamali ?? null)),
      nega: t('F-3 siz bajarilgan ish daromadga va hisob-fakturaga tushmaydi (summa ustamali, QQS siz).'),
      yol: `/admin/nakopitelniy?obyekt=${f3siz[0].obyekt_id}`, amal: t('F-3 chiqarish'),
    });
  }

  const tolovlar = k.tolov?.tolovlar ?? [];
  const provodkasiz = tolovlar.filter((p) => !p.provodkada);
  if (provodkasiz.length) {
    qosh({ id: 'tolov_provodkasiz', daraja: 'jiddiy', nima: t('To‘lov bor, provodkasi yo‘q'), soni: provodkasiz.length, qancha: yigindi2(provodkasiz.map((p) => p.summa)),
      nega: t('Bank qoldig‘i va qarz hisobi noto‘g‘ri chiqadi.'), yol: `${BUX}bank`, amal: t('To‘lovlarni ochish') });
  }
  const egasiz = tolovlar.filter((p) => p.kontragent_id == null);
  if (egasiz.length) {
    qosh({ id: 'tolov_egasiz', daraja: 'orta', nima: t('Kimga to‘langani ko‘rsatilmagan to‘lov'), soni: egasiz.length, qancha: yigindi2(egasiz.map((p) => p.summa)),
      nega: t('Akt-sverkaga tushmaydi: kontragent bilan qarz noto‘g‘ri ko‘rinadi.'), yol: `${BUX}bank`, amal: t('To‘lovlarni ochish') });
  }

  if (k.osvDavr && k.tolov) {
    const m = bankMosligi(k.osvDavr, k.tolov);
    if (m.holat === 'farq') {
      qosh({ id: 'bank_farq', daraja: 'jiddiy', nima: t('Bank hisobi to‘lovlar ro‘yxatiga teng emas'), soni: m.provodkasiz || null, qancha: m.farq,
        nega: t('Oxirgi 90 kun: 5110 hisob harakati va kiritilgan to‘lovlar farq qiladi.'), yol: `${BUX}tekshiruv`, amal: t('Farq hujjatlarini ko‘rish') });
    }
  }

  const manfiy = (k.osv?.qatorlar ?? []).filter((q) => /^5[012]/.test(q.kod) && q.yopilish < 0);
  if (manfiy.length) {
    qosh({ id: 'manfiy_pul', daraja: 'jiddiy', nima: t('Kassa yoki bank qoldig‘i manfiy'), soni: manfiy.length, qancha: yigindi2(manfiy.map((q) => q.yopilish)),
      nega: t('Pul minusda bo‘lolmaydi: kirim yozilmagan yoki chiqim ikki marta yozilgan.'), yol: `${BUX}kartochka&hisob=${manfiy[0].kod}`, amal: t('Kartochkani ochish') });
  }

  const juftlar = k.jurnal ? takrorJuftlar(k.jurnal.qatorlar) : [];
  if (juftlar.length) {
    qosh({ id: 'takror', daraja: 'jiddiy', nima: t('Takrorga o‘xshash yozuvlar'), soni: juftlar.length, qancha: yigindi2(juftlar.map(([a]) => a.summa)),
      nega: t('Bir xil summa ikki marta yozilgan bo‘lsa, pul va qarz ikki baravar o‘zgaradi.'), yol: `${BUX}tekshiruv`, amal: t('Juftlarni ko‘rish'),
      imzo: juftlar.map(([a, b]) => `${a.id}-${b.id}`).join(',') });
  }

  const guruh = new Map<number, Map<string, number>>();
  for (const q of k.kontragent?.qatorlar ?? []) {
    if (q.kontragent_id == null) continue;
    const g = guruh.get(q.kontragent_id) ?? new Map<string, number>();
    g.set(q.kod, q.yopilish); guruh.set(q.kontragent_id, g);
  }
  const zachet: number[] = [];
  for (const g of guruh.values()) {
    const bizAvans = g.get('4310') ?? 0, qarzimiz = g.get('6010') ?? 0, ularAvans = g.get('6310') ?? 0, qarzi = g.get('4010') ?? 0;
    if (bizAvans > 0 && qarzimiz < 0) zachet.push(Math.min(bizAvans, -qarzimiz));
    if (ularAvans < 0 && qarzi > 0) zachet.push(Math.min(-ularAvans, qarzi));
  }
  if (zachet.length) {
    qosh({ id: 'avans_zachet', daraja: 'orta', nima: t('Avans qarzga hisobga olinmagan'), soni: zachet.length, qancha: yigindi2(zachet),
      nega: t('Bir kontragentda ham avans, ham qarz turibdi: balans ikkala tomonda shishadi.'), yol: `${BUX}hisobkitob`, amal: t('Kontragentlarni ko‘rish') });
  }

  const oy = oldingiOy(k.bugun);
  if (k.holat?.boshlangan && k.holat.provodka_soni > 0 && !k.holat.davrlar.some((d) => d.oy.slice(0, 7) === oy && d.holat === 'yopiq')) {
    qosh({ id: 'davr_ochiq', daraja: 'orta', nima: t('O‘tgan oy yopilmagan: {oy}', { oy: `${oy.slice(5)}.${oy.slice(0, 4)}` }), soni: null, qancha: null,
      nega: t('Yopilmagan oyga yozuv kirib, topshirilgan hisobot o‘zgarib qolishi mumkin.'), yol: `${BUX}oyyopish`, amal: t('Oyni yopish ustasi'), imzo: oy });
  }

  if (k.davr) {
    for (const b of davrHisobla(k.davr).qoldi) {
      if (b.kod === 'OLDINGI_OY_OCHIQ') continue;
      if (b.kod === 'F2_F3SIZ' && f3siz.length) continue;
      if (b.kod.startsWith('PROVODKASIZ') && solBor('buxgalteriya_manba')) continue;
      qosh({ id: `davr:${b.kod}`, daraja: b.kod.startsWith('PROVODKASIZ') || b.kod === 'MANFIY_QOLDIQ' ? 'jiddiy' : 'kichik', nima: b.nom, soni: b.soni, qancha: null,
        nega: b.amal, yol: b.yol ?? `${BUX}oyyopish`, amal: t('Ochish') });
    }
  }

  const diqqatNom: Record<string, [string, string, string, string]> = {
    smetadan_oshgan: [t('Smetadan ortiq hajm'), t('Buyurtmachi ortig‘ini to‘lamaydi: qo‘shimcha kelishuv kerak.'), '/admin/holat', 'f2_hajm_smetadan_oshgan'],
    sklad_manfiy: [t('Omborda manfiy qoldiq: kirimdan ko‘p chiqim'), t('Material hisobi buzilgan: kirim yozilmagan yoki ortiqcha berilgan.'), '/admin/logistika', ''],
    f2_faktdan_oshgan: [t('F-2 haqiqiy bajarilgandan ko‘p'), t('Tekshiruvda ortiqcha yozilgan ish deb topilishi mumkin.'), '/admin/fakt', 'f2_fakt_dan_ortiq'],
  };
  for (const d of k.diqqat ?? []) {
    const n = diqqatNom[d.kod];
    if (!n || (n[3] && solBor(n[3]))) continue;
    qosh({ id: `diqqat:${d.kod}:${d.obyekt_id ?? ''}`, daraja: 'orta', nima: d.nom ? `${n[0]} — ${d.nom}` : n[0], soni: d.soni, qancha: d.summa_tasir, nega: n[1],
      yol: !d.obyekt_id ? n[2] : n[2] === '/admin/holat' ? `/admin/holat/${d.obyekt_id}` : `${n[2]}?obyekt=${d.obyekt_id}`, amal: t('Ochish') });
  }

  x.sort((a, b) => TARTIB[a.daraja] - TARTIB[b.daraja]);
  return { topilmalar: x, tekshirilmadi: yoq };
}

/* ───────── Yopish (sababi bilan) — faqat shu brauzerda ───────── */

export type Yopilgan = Record<string, { sabab: string; imzo: string; vaqt: string }>;
const kalit = (kid: number) => `qurai.topilma.yopilgan.${kid}`;

export function yopilganlarOl(kid: number): Yopilgan {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(kalit(kid)) ?? '{}');
    return x && typeof x === 'object' && !Array.isArray(x) ? x as Yopilgan : {};
  } catch { return {}; }
}
export function yopilganlarYoz(kid: number, y: Yopilgan): void {
  try { localStorage.setItem(kalit(kid), JSON.stringify(y)); } catch { /* xotira yopiq — yopish shu sahifada qoladi */ }
}
export const yopilganmi = (y: Yopilgan, x: Topilma): boolean => y[x.id]?.imzo === x.imzo;
