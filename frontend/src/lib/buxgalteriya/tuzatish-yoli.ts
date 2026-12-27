/**
 * Topilma turi -> aynan tuzatiladigan joy (obyekt/yozuv tanlangan holda). Server qoidasidagi `havola` umumiy sahifani
 * ko'rsatadi (masalan F2 import yoki bosh sahifa), shuning uchun manzil shu yerda quriladi; noma'lum turda server havolasi qoladi.
 */
import { t } from '../../i18n/til';
import type { SolishtiruvIstisno } from '../../api/t2-solishtiruv';

type Kirish = Pick<SolishtiruvIstisno, 'qoida' | 'havola' | 'obyekt_id'> & { dalil?: Record<string, unknown> | null; shartnoma_id?: number | null };

const obyektli = (yol: string, id: number | null) => (id ? `${yol}?obyekt=${id}` : yol);
const BUX = '/admin/buxgalteriya?tab=';
/** Jurnal davr bo'yicha filtrlanadi: eski yozuv ko'rinishi uchun davr boshidan olinadi. */
const JURNAL = `${BUX}jurnal&dan=2000-01-01`;

/**
 * Server qoidasi matnida ichki atamalar bor («summa<=0», «↔», «N kundan ortiq») — ma'lum qoidalar odam tilida ko'rsatiladi.
 * Noma'lum qoida — server matni o'zgarishsiz.
 */
export function solishtiruvMatni(s: Pick<SolishtiruvIstisno, 'qoida' | 'nom' | 'tavsif' | 'tavsiya'>): { nom: string; tavsif: string; tavsiya: string } {
  const m: Record<string, () => [string, string, string]> = {
    forma3_f2_yigindi: () => [t('Forma 3 summasi F-2 aktlari yig‘indisiga teng emas'), t('Forma 3 ga kirgan aktlar o‘zgargan yoki bekor qilingan.'), t('Forma 3 ni ochib aktlar ro‘yxatini tekshiring.')],
    f2_hajm_smetadan_oshgan: () => [t('F-2 hajmi smetadagidan ko‘p'), t('Smetadan ortiq yozilgan ish bor: buyurtmachi qo‘shimcha kelishuvsiz to‘lamaydi.'), t('Obyektni ochib qatorni tekshiring: qo‘shimcha ish rasmiylashtiring yoki F-2 hajmini tuzating.')],
    f2_fakt_dan_ortiq: () => [t('F-2 hajmi kiritilgan faktdan ko‘p'), t('Bu xato bo‘lmasligi mumkin, lekin tekshirish kerak.'), t('Faktni to‘ldiring yoki sababini yozing.')],
    tolov_forma3: () => [t('To‘lov Forma 3 bilan mos emas'), t('Shartnoma bo‘yicha ortiqcha to‘langan (avans bo‘lishi mumkin) yoki Forma 3 ancha vaqtdan beri to‘lanmagan.'), t('To‘lovlarni tekshiring; avans bo‘lsa sababini yozing.')],
    xarajat_taqsimlanmagan: () => [t('Obyekti ko‘rsatilmagan xarajat'), t('Bunday xarajat obyekt foydasi hisobiga kirmaydi.'), t('Xarajatni obyekt yoki shartnomaga biriktiring.')],
    buxgalteriya_manba: () => [t('Buxgalteriya yozuvlari hujjatlarga mos emas'), t('Provodkasi yozilmagan xarajat, hujjati o‘chgan yoki noto‘g‘ri to‘ldirilgan provodka bor.'), t('«Hujjatlardan yangilash» ni bosing yoki noto‘g‘ri provodkani storno qiling.')],
    smeta_podval_yoq: () => [t('Smetada ustama foizlari kiritilmagan'), t('Ustamali summa hozir tizim standart foizlari bilan ko‘rsatilyapti.'), t('Obyektning ustama foizlarini kiriting.')],
  };
  const x = m[s.qoida]?.();
  return x ? { nom: x[0], tavsif: x[1], tavsiya: x[2] } : { nom: s.nom, tavsif: s.tavsif, tavsiya: s.tavsiya };
}

export function tuzatishYoli(s: Kirish): string {
  switch (s.qoida) {
    case 'forma3_f2_yigindi': return obyektli('/admin/nakopitelniy', s.obyekt_id);
    case 'f2_hajm_smetadan_oshgan': return s.obyekt_id ? `/admin/holat/${s.obyekt_id}` : '/admin/holat';
    case 'f2_fakt_dan_ortiq': return obyektli('/admin/fakt', s.obyekt_id);
    case 'tolov_forma3': return s.shartnoma_id ? `/admin/moliya?tab=tolov&shartnoma=${s.shartnoma_id}` : '/admin/moliya?tab=tolov';
    case 'xarajat_taqsimlanmagan': return '/admin/moliya?tab=foyda';
    case 'smeta_podval_yoq': return obyektli('/admin/nakrutka', s.obyekt_id);
    case 'buxgalteriya_manba': {
      const tur = s.dalil?.tur;
      if (tur === 'provodka_manbasiz') {
        const namuna = s.dalil?.namuna;
        const id = Array.isArray(namuna) ? Number(namuna[0]) : 0;
        return id > 0 ? `${JURNAL}&yozuv=${id}` : JURNAL;
      }
      return tur === 'provodka_notogri' ? JURNAL : `${BUX}tekshiruv`;
    }
    default: return s.havola;
  }
}
