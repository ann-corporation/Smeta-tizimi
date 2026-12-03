/** Sintetik narx-dinamika paketi (faqat testlar uchun; haqiqiy mijoz ma'lumoti emas). */
import type { NarxDinamikaPaket, NarxResursQatori } from './tiplar';

export const resursFix = (o: Partial<NarxResursQatori> = {}): NarxResursQatori => ({
  kalit: 'k:X', kod: null, nom: 'Resurs', birlik: 'tn', kat: 'МАТ', qator_soni: 1, hajm: 100, qoldiq_hajm: 100,
  baza_narx: 40000, baza_narx_har_xil: false, joriy_narx: 50000, farq: 10000, farq_foiz: 25,
  smeta_baza: 4_000_000, smeta_joriy: 5_000_000, smeta_farq: 1_000_000, qoldiq_baza: 4_000_000, qoldiq_joriy: 5_000_000, qoldiq_farq: 1_000_000,
  manba: 'xarid', daraja: 2, ishonch: 'kuzatilgan', taxminiy: false, narx_sana: '2026-11-01', eskirgan_kun: 30, ...o,
});

export const paketFix = (o: Partial<NarxDinamikaPaket> = {}): NarxDinamikaPaket => ({
  ok: true, versiya: 1, obyekt_id: 7, hisob_sana: '2026-12-03', baza_sana: null,
  pul: { qqs: 'qqs_siz', asosiy: 'ustamasiz', ustamali_taxminiy: true },
  smeta: { baza: 0, malum: { baza: 0, joriy: 0, farq: 0 }, nomalum: { baza: 0 }, ustamali: null },
  qoldiq: {
    baza: 10_300_000, malum: { baza: 10_000_000, joriy: 11_500_000.5, farq: 1_500_000.5 }, nomalum: { baza: 300_000 },
    ustamali: { taxminiy: true, baza: 0, malum_baza: 0, malum_joriy: 0, malum_farq: 2_100_000, nomalum_baza: 0 },
    ortiqcha: { baza_summa: 0, soni: 0 },
  },
  qamrov: {
    olchov: 'qoldiq_baza_abs', jami: 10_300_000, malum: 10_000_000, nomalum: 300_000, taxminiy: 1_600_000,
    malum_foiz: 97.1, nomalum_foiz: 12.5, resurs_soni: 4, qator_soni: 4,
    qoldiqli_malum_resurs_soni: 2, qoldiqli_nomalum_resurs_soni: 2, qoldiqli_taxminiy_resurs_soni: 1,
    bazasiz_qator_soni: 0, kalitsiz_qator_soni: 0, yaxlit_qator_soni: 0,
  },
  kat: [],
  resurslar: [
    resursFix({ kalit: 'k:C400', kod: 'C400', nom: 'Цемент М400', qoldiq_joriy: 5_000_000, qoldiq_baza: 4_000_000 }),
    resursFix({ kalit: 'k:C500', kod: 'C500', nom: 'Цемент М500', qoldiq_joriy: 2_000_000, qoldiq_baza: 1_600_000, taxminiy: true, manba: 'indeks', daraja: 4, ishonch: 'taxminiy' }),
    resursFix({ kalit: 'k:B1', nom: 'Бетон М200', birlik: 'm3', qoldiq_joriy: 3_000_000, qoldiq_baza: 2_800_000 }),
  ],
  nomalum_resurslar: [
    { kalit: 'k:G1', kod: 'G1', nom: 'Гвозди', birlik: 'kg', kat: 'МАТ', qator_soni: 1, hajm: 10, qoldiq_hajm: 10, baza_narx: 100, smeta_baza: 1000, qoldiq_baza: 1000 },
    { kalit: 'k:K1', kod: 'K1', nom: 'Кирпич', birlik: 'dona', kat: 'МАТ', qator_soni: 1, hajm: 1000, qoldiq_hajm: 1000, baza_narx: 300, smeta_baza: 300_000, qoldiq_baza: 299_000 },
  ],
  kesilgan: { malum_jami: 3, malum_royxatda: 3, nomalum_jami: 2, nomalum_royxatda: 2, limit: 75 },
  ...o,
});
