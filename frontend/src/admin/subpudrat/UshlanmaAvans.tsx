/**
 * Subpudrat shartnomasi bo'yicha kafolat ushlanmasi, qaytarish sanasi va avans. Server qiymatlari ko'rsatiladi, bu yerda hisob YO'Q:
 * ushlanma QQS siz, avans va to'lov QQS bilan — shuning uchun bir-biridan ayirilmaydi. Noma'lum = «noma‘lum» (0 emas).
 */
import { Money, sanaMatn } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import type { HkAkt, Shartlar } from './api';

function sanaSababi(s: string | null): string {
  switch (s) {
    case 'YAKUNIY_QABUL_SANA_YOQ': return t('obyekt hali yakuniy qabul qilinmagan');
    case 'KAFOLAT_OY_NOMALUM': return t('shartnomada kafolat muddati yozilmagan');
    case 'AKT_YOQ': return t('qabul qilingan akt yo‘q');
    default: return t('ba’zi aktlar bo‘yicha sana belgilanmagan');
  }
}

export function ShartlarXulosa({ s }: { s: Shartlar | null | undefined }) {
  if (!s) return null;
  const ushlanma = s.retention_foiz == null ? <>{t('noma‘lum')} ({t('shartnomada foiz yozilmagan')})</>
    : s.retention_foiz === 0 ? t('shartnomada yo‘q')
      : <>{s.retention_foiz}% · {s.retention_jami_qqs_siz == null
        ? <>{t('noma‘lum')} ({s.retention_nomalum_akt ? t('{n} ta aktning summasi noma‘lum', { n: s.retention_nomalum_akt }) : t('qabul qilingan akt yo‘q')})</>
        : <><Money value={s.retention_jami_qqs_siz} /> {t('(QQS siz)')}</>}</>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]" data-testid="shartlar">
      <li>{t('Kafolat ushlanmasi')}: {ushlanma}</li>
      {s.retention_foiz !== 0 && <li>{t('Ushlanma qaytadigan sana')}: {s.qaytarish_sanasi ? sanaMatn(s.qaytarish_sanasi) : <>{t('noma‘lum')} ({sanaSababi(s.sana_sabab)})</>}</li>}
      <li>{t('Avans')}: {s.avans_soni === 0 ? t('berilmagan') : s.avans_jami_qqs_bilan == null ? t('noma‘lum') : <><Money value={s.avans_jami_qqs_bilan} /> {t('(QQS bilan)')}</>}
        {s.avans_zachet_foiz != null && <> · {t('shartnomada har aktdan {f}% hisobga olinadi', { f: s.avans_zachet_foiz })}</>}</li>
    </ul>
  );
}

/** Bitta qabul qilingan akt: ushlangan summa va shu aktga bog'langan to'lov. */
export function AktUshlanma({ a }: { a: Pick<HkAkt, 'holat' | 'ushlanma' | 'tolangan_aktga_qqs_bilan'> }) {
  if (a.holat !== 'qabul' || !a.ushlanma) return null;
  const u = a.ushlanma;
  return (
    <span className="w-full text-[12px] text-text-mute" data-testid="akt-ushlanma">
      {u.holat !== 'yoq' && <>{t('Ushlanma')}: {u.summa_qqs_siz == null ? t('noma‘lum') : <><Money value={u.summa_qqs_siz} /> {t('(QQS siz)')}</>}
        {u.holat === 'qaytarish_vaqti' && <b className="text-warn"> · {t('qaytarish vaqti kelgan')}</b>} · </>}
      {t('Shu aktga to‘langan')}: {a.tolangan_aktga_qqs_bilan == null ? t('aktga bog‘langan to‘lov yo‘q') : <><Money value={a.tolangan_aktga_qqs_bilan} /> {t('(QQS bilan)')}</>}
    </span>
  );
}
