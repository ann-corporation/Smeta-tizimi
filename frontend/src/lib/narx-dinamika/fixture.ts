/** SINTETIK fixture (test uchun): haqiqiy summa/nom yo'q. Raqamlar qo'lda ixcham tanlangan. */
import type { NarxDinamikaPaket } from './tiplar';

export function sintetikPaket(o: Partial<NarxDinamikaPaket> = {}): NarxDinamikaPaket {
  return {
    ok: true, versiya: 1, obyekt_id: 5, hisob_sana: '2026-12-03', baza_sana: null,
    pul: { qqs: 'qqs_siz', asosiy: 'ustamasiz', ustamali_taxminiy: true },
    smeta: { baza: 1_000_000, malum: { baza: 800_000, joriy: 880_000, farq: 80_000 }, nomalum: { baza: 200_000 },
      ustamali: { taxminiy: true, baza: 1_250_000, malum_baza: 1_000_000, malum_joriy: 1_100_000, malum_farq: 100_000, nomalum_baza: 250_000 } },
    qoldiq: { baza: 500_000, malum: { baza: 300_000, joriy: 330_000, farq: 30_000 }, nomalum: { baza: 200_000 },
      ustamali: { taxminiy: true, baza: 625_000, malum_baza: 375_000, malum_joriy: 412_500, malum_farq: 37_500, nomalum_baza: 250_000 },
      ortiqcha: { baza_summa: 0, soni: 0 } },
    qamrov: { olchov: 'qoldiq_baza_abs', jami: 500_000, malum: 300_000, nomalum: 200_000, taxminiy: 50_000, malum_foiz: 60, nomalum_foiz: 40,
      resurs_soni: 3, qator_soni: 5, qoldiqli_malum_resurs_soni: 2, qoldiqli_nomalum_resurs_soni: 1, qoldiqli_taxminiy_resurs_soni: 1,
      bazasiz_qator_soni: 0, kalitsiz_qator_soni: 0, yaxlit_qator_soni: 0 },
    kat: [
      { kat: 'МАТ', smeta_baza_malum: 500_000, smeta_joriy_malum: 560_000, smeta_baza_nomalum: 100_000, qoldiq_baza_malum: 200_000, qoldiq_joriy_malum: 220_000, qoldiq_baza_nomalum: 100_000 },
      { kat: null, smeta_baza_malum: 300_000, smeta_joriy_malum: 320_000, smeta_baza_nomalum: 100_000, qoldiq_baza_malum: 100_000, qoldiq_joriy_malum: 110_000, qoldiq_baza_nomalum: 100_000 },
    ],
    resurslar: [
      { kalit: 'k:M1', kod: 'M1', nom: 'Sintetik material A', birlik: 'm3', kat: 'МАТ', qator_soni: 2, hajm: 100, qoldiq_hajm: 40, baza_narx: 5000, baza_narx_har_xil: false,
        joriy_narx: 5500, farq: 500, farq_foiz: 10, smeta_baza: 500_000, smeta_joriy: 550_000, smeta_farq: 50_000, qoldiq_baza: 200_000, qoldiq_joriy: 220_000, qoldiq_farq: 20_000,
        manba: 'xarid', daraja: 2, ishonch: 'kuzatilgan', taxminiy: false, narx_sana: '2026-11-20', eskirgan_kun: 13 },
      { kalit: 'k:M2', kod: 'M2', nom: 'Sintetik material B', birlik: 'kg', kat: 'МАТ', qator_soni: 1, hajm: 50, qoldiq_hajm: 25, baza_narx: 400, baza_narx_har_xil: false,
        joriy_narx: 440, farq: 40, farq_foiz: 10, smeta_baza: 20_000, smeta_joriy: 22_000, smeta_farq: 2000, qoldiq_baza: 10_000, qoldiq_joriy: 11_000, qoldiq_farq: 1000,
        manba: 'indeks', daraja: 4, ishonch: 'taxminiy', taxminiy: true, narx_sana: null, eskirgan_kun: null },
    ],
    nomalum_resurslar: [
      { kalit: 'k:M3', kod: 'M3', nom: 'Sintetik material C', birlik: 'sht', kat: 'МАТ', qator_soni: 1, hajm: 30, qoldiq_hajm: 20, baza_narx: 10_000, smeta_baza: 300_000, qoldiq_baza: 200_000 },
    ],
    kesilgan: { malum_jami: 2, malum_royxatda: 2, nomalum_jami: 1, nomalum_royxatda: 1, limit: 50 },
    ...o,
  };
}
