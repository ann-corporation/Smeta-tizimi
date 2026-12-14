/**
 * QOBIQ F2 — Obyekt sahifasi, sof mantiq (React yo'q). Obyekt = umumiy joy: pasport, bosqich, bitimlar daraxti; ekranni KASB emas,
 * MUNOSABAT belgilaydi (egasi 08.12): obyekt egasi to'liq tablarni ko'radi, faqat bitim tomoni bo'lgan kompaniya — `faqatTomon` tablarni.
 * Pul YO'Q: bu yerda faqat sanoq/hajm foizi; summa «karta bosilganda» mavjud `/api/kesh` + PortfelSummaJuft orqali (AGENTS §2b).
 */
import { QOBIQ_REESTR, sahifaKalitKorinadi, type ObyektHujjatTugma, type ObyektSahifaTab } from '../reestr';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import { qadamHolati, type BitimQator, type QadamKalit } from '../../lib/bitim/bitim';
import { paketdanHolatlar, paketdanQatorlar, type Paket } from '../../ombor/paket';

/* ---------- Pasport (t2_obyekt_pasport_v1) ---------- */
export type Pasport = {
  obyekt_id: number; nom: string; tur: string | null; hudud: string | null; manzil: string | null; holat: string | null;
  bosqich: string | null; bosqich_hosila?: boolean; boshqaruvchi: string | null; egasimi: boolean; mening_bitimlarim: number;
  ishtirokchilar?: { nom: string; rol: string; turi: string }[];
};
export type Sarlavha = { pasport: Pasport | null; bitimlar: BitimQator[] };

/* ---------- Tablar: munosabat + ruxsat ---------- */
export type SahifaTabi = { kod: ObyektSahifaTab['kod']; nom: string };

/** Ko'rinadigan tablar. Sahifasi bor tab — menyu bilan BIR xil ruxsat/modul filtridan o'tadi; pasport ma'lum bo'lib egasi emas bo'lsa — faqat `faqatTomon` tablar. */
export function sahifaTablari(nk: NavKontekst, pasport: Pick<Pasport, 'egasimi'> | null, tablar: readonly ObyektSahifaTab[] = QOBIQ_REESTR.obyektSahifa.tablar): SahifaTabi[] {
  return tablar
    .filter((tb) => (pasport && !pasport.egasimi ? tb.faqatTomon === true : true))
    .filter((tb) => tb.sahifa == null || sahifaKalitKorinadi(tb.sahifa, nk) != null)
    .filter((tb) => tb.kod !== 'boshqa' || hujjatTugmalari(nk, 0, QOBIQ_REESTR.obyektSahifa.boshqaTugmalari).length > 0) // plitkasi yo'q «Boshqa» ko'rsatilmaydi
    .map((tb) => ({ kod: tb.kod, nom: tb.nom }));
}

/** `?tab=` ko'rinadigan tablardan biri bo'lmasa — birinchisi (egasi: Smeta va fakt; tomon: Bitimlar). */
export function faolTab(param: string | null, tablar: readonly SahifaTabi[]): SahifaTabi | null {
  return tablar.find((x) => x.kod === param) ?? tablar[0] ?? null;
}

export type HujjatTugma = { kod: string; nom: string; manzil: string };
/** Og'ir hujjat bandlari (AOSR, F-2 reestri, Nakopitelniy, Disk): faqat ko'rinadigan sahifalar; manzil — shu obyekt bilan (`?obyekt=`), qobiq oynasi uchun. */
export function hujjatTugmalari(nk: NavKontekst, obyektId: number, tugmalar: readonly ObyektHujjatTugma[] = QOBIQ_REESTR.obyektSahifa.hujjatTugmalari): HujjatTugma[] {
  return tugmalar.flatMap((x): HujjatTugma[] => {
    const s = sahifaKalitKorinadi(x.sahifa, nk);
    return s ? [{ kod: x.kod, nom: x.nom, manzil: `${s.yol}?obyekt=${obyektId}` }] : [];
  });
}

/* ---------- Bitim zanjiri ---------- */
export type ZanjirBand = { id: number; nom: string; turi: string; turiNom: string; rol: string; daraja: number; joriy: QadamKalit | null; holat: string };

/** Bitimlar daraxti (pudrat -> subpudrat/yetkazish/laboratoriya): ota oldin, bola keyin; ota ro'yxatda yo'q bo'lsa — ildiz. Aylanish himoyasi bor. */
export function bitimZanjiri(royxat: readonly BitimQator[]): ZanjirBand[] {
  const id = new Set(royxat.map((b) => b.id));
  const bolalar = new Map<number | null, BitimQator[]>();
  for (const b of [...royxat].sort((a, c) => a.id - c.id)) {
    const ota = b.ota_bitim_id != null && id.has(b.ota_bitim_id) && b.ota_bitim_id !== b.id ? b.ota_bitim_id : null;
    bolalar.set(ota, [...(bolalar.get(ota) ?? []), b]);
  }
  const chiqish: ZanjirBand[] = [];
  const korildi = new Set<number>();
  const yur = (ota: number | null, daraja: number) => {
    for (const b of bolalar.get(ota) ?? []) {
      if (korildi.has(b.id)) continue;
      korildi.add(b.id);
      chiqish.push({ id: b.id, nom: b.nom, turi: b.turi, turiNom: b.turi_nom, rol: b.mening_rolim, daraja, holat: b.holat,
        joriy: qadamHolati(b.holat_chizigi).find((q) => q.holat === 'joriy')?.kalit ?? null });
      yur(b.id, daraja + 1);
    }
  };
  yur(null, 0);
  return chiqish;
}

/* ---------- AOSR natural qamrov belgisi (t2_aosr_natural_qamrov_v1 — yengil agregat) ---------- */
export type AosrQamrovQator = {
  qator_id: number; obyekt_id: number | null; nom: string | null; birlik: string; jami_natural: number | string;
  qamralgan_natural: number | string; tasdiqlangan_natural: number | string; qoldiq_natural: number | string; akt_soni: number; ochiq_akt_soni: number;
};
export type AosrBelgi = {
  /** Natural hajm belgilangan pozitsiyalar (har birining o'z birligi — birliklar QO'SHILMAYDI). */
  pozitsiya: number; yopilgan: number; yetishmaydi: number; ochiqAkt: number;
  /** `bosh` — hali natural hajm belgilanmagan (0 deb yozilmaydi); `toliq` — hammasi yopilgan. */
  holat: 'bosh' | 'toliq' | 'qisman';
};
/** NULL ≠ 0: null/undefined/bo'sh matn — noma'lum (Number(null) = 0 tuzog'i yo'q). */
const son = (v: unknown): number | null => {
  if (v == null || (typeof v === 'string' && v.trim() === '')) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function aosrBelgi(qatorlar: readonly AosrQamrovQator[]): AosrBelgi {
  let yopilgan = 0, yetishmaydi = 0, ochiqAkt = 0;
  for (const q of qatorlar) {
    const qoldiq = son(q.qoldiq_natural);
    if (qoldiq != null && qoldiq <= 0) yopilgan += 1; else yetishmaydi += 1; // qoldiq noma'lum — yopilgan deb sanalmaydi
    ochiqAkt += Number(q.ochiq_akt_soni) || 0;
  }
  const pozitsiya = qatorlar.length;
  return { pozitsiya, yopilgan, yetishmaydi, ochiqAkt, holat: pozitsiya === 0 ? 'bosh' : yetishmaydi === 0 ? 'toliq' : 'qisman' };
}

/* ---------- Obyekt paketi xulosasi (Smeta va fakt / Fakt tablari) ---------- */
export type IshHolati = 'boshlanmagan' | 'jarayonda' | 'tugagan' | 'nomalum';
export type IshQator = {
  id: number; bolimId: number; kod: string | null; nom: string; birlik: string | null;
  smetaHajm: number | null; faktHajm: number | null; qoldiqHajm: number | null; holat: IshHolati;
};
export type BolimXulosa = { id: number; nom: string; ish: number; boshlandi: number; tugadi: number };
export type F2Xulosa = { aktId: number; raqam: string | null; oy: string | null; holat: string };
export type PaketXulosa = {
  obyektId: number; qatorSoni: number; ishSoni: number; boshlandi: number; tugadi: number; nomalum: number;
  bolimlar: BolimXulosa[]; ishlar: IshQator[]; f2: F2Xulosa[];
};

/** Ish holati (hajm bo'yicha, pulsiz): smeta hajmi yo'q/0 — noma'lum (foiz uydirilmaydi); fakt yo'q/0 — boshlanmagan; fakt >= smeta — tugagan. */
export function ishHolati(smeta: number | null, fakt: number | null): IshHolati {
  if (smeta == null || smeta === 0) return 'nomalum';
  if (fakt == null || fakt === 0) return 'boshlanmagan';
  return Math.abs(fakt) >= Math.abs(smeta) ? 'tugagan' : 'jarayonda';
}

/** Paketni (mavjud `paketdanQatorlar/Holatlar` — hisob yagona yadrodan) bo'lim kesimiga yig'adi. Hisob-kitob qayta yozilmaydi: faqat sanoq. */
export function paketXulosa(p: Paket): PaketXulosa {
  const qatorlar = paketdanQatorlar(p);
  const holat = new Map(paketdanHolatlar(p).map((h) => [h.qator_id, h]));
  const qid = new Map(qatorlar.map((q) => [q.id, q]));
  const rzIldiz = (id: number): { id: number; nom: string } | null => {
    let joriy = qid.get(id); let topilgan: { id: number; nom: string } | null = null;
    for (let i = 0; joriy && i < 64; i++) {
      if (joriy.tur === 'rz') topilgan = { id: joriy.id, nom: joriy.nom ?? '—' };
      joriy = joriy.ota_id != null ? qid.get(joriy.ota_id) : undefined;
    }
    return topilgan;
  };
  const bolim = new Map<number, BolimXulosa>();
  const ishlar: IshQator[] = [];
  let boshlandi = 0, tugadi = 0, nomalum = 0;
  for (const q of qatorlar) {
    if (q.tur !== 'bl') continue;
    const h = holat.get(q.id);
    const smeta = h?.smeta_hajm ?? null; const fakt = h?.fakt_hajm ?? null; const qoldiq = h?.qoldiq_hajm ?? null;
    const holati = ishHolati(smeta, fakt);
    const r = rzIldiz(q.id) ?? { id: 0, nom: '' };
    const b = bolim.get(r.id) ?? { id: r.id, nom: r.nom, ish: 0, boshlandi: 0, tugadi: 0 };
    b.ish += 1;
    if (holati === 'jarayonda' || holati === 'tugagan') { b.boshlandi += 1; boshlandi += 1; }
    if (holati === 'tugagan') { b.tugadi += 1; tugadi += 1; }
    if (holati === 'nomalum') nomalum += 1;
    bolim.set(r.id, b);
    ishlar.push({ id: q.id, bolimId: r.id, kod: q.kod, nom: q.nom ?? '—', birlik: q.birlik, smetaHajm: smeta, faktHajm: fakt, qoldiqHajm: qoldiq, holat: holati });
  }
  return {
    obyektId: p.obyekt_id, qatorSoni: p.soni, ishSoni: ishlar.length, boshlandi, tugadi, nomalum,
    bolimlar: [...bolim.values()],
    ishlar,
    f2: p.f2.map((a) => ({ aktId: a.akt_id, raqam: a.raqam, oy: a.oy, holat: a.lifecycle_status ?? a.holat })),
  };
}

/** Ishlar ro'yxati filtri: holat + matn (nom/kod; lotin-kirill bir xil — qidiruvKaliti chaqiruvchida). */
export function ishlarFiltr(ishlar: readonly IshQator[], holat: IshHolati | 'hammasi', qidiruv: (matn: string) => boolean): IshQator[] {
  return ishlar.filter((x) => (holat === 'hammasi' || x.holat === holat) && qidiruv(`${x.kod ?? ''} ${x.nom}`));
}
