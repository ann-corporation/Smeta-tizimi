/**
 * Subpudrat shartnomasi bo'yicha kafolat ushlanmasi, qaytarish sanasi, avans va har aktga to'lanadigan summa. Server qiymatlari ko'rsatiladi,
 * bu yerda hisob YO'Q. To'lanadi = akt (QQS bilan) - ushlanma (QQS siz summadan) - avans (shartnoma foizi, qoldiqdan oshmaydi). Noma'lum = «noma‘lum» (0 emas).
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

/** Avans yoki to'lanadigan summa nega chiqmagani. */
function avansSababi(s: string | null | undefined): string {
  switch (s) {
    case 'ZACHET_FOIZ_NOMALUM': return t('shartnomada avansni ayirish foizi yozilmagan');
    case 'USHLANMA_NOMALUM': return t('shartnomada ushlanma foizi yozilmagan');
    case 'QAYTARIM_BOGSIZ': return t('qaytarilgan pul aktga bog‘lanmagan');
    case 'AVANS_SUMMA_NOMALUM': return t('avans summasi yozilmagan');
    case 'AVANS_QOLDIQ_NOMALUM': return t('oldingi aktda avans hisobi noma‘lum');
    default: return t('akt summasi noma‘lum');
  }
}

export function ShartlarXulosa({ s }: { s: Shartlar | null | undefined }) {
  if (!s) return null;
  // Foiz almashgan bo'lsa ham oldingi foizda ushlangan pul (qabul qilingan aktlar) yashirilmaydi.
  const eskiJami = (s.retention_jami_qqs_siz ?? 0) > 0;
  const jami = eskiJami && <> · {t('qabul qilingan aktlarda')} <Money value={s.retention_jami_qqs_siz} /> {t('(QQS siz)')}</>;
  const ushlanma = s.retention_foiz == null ? <>{t('noma‘lum')} ({t('shartnomada foiz yozilmagan')}){jami}</>
    : s.retention_foiz === 0 ? <>{t('shartnomada yo‘q')}{jami}</>
      : <>{s.retention_foiz}% · {s.retention_jami_qqs_siz == null
        ? <>{t('noma‘lum')} ({s.retention_nomalum_akt ? t('{n} ta aktning summasi noma‘lum', { n: s.retention_nomalum_akt }) : t('qabul qilingan akt yo‘q')})</>
        : <><Money value={s.retention_jami_qqs_siz} /> {t('(QQS siz)')}</>}</>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]" data-testid="shartlar">
      <li>{t('Kafolat ushlanmasi')}: {ushlanma}</li>
      {(s.retention_foiz !== 0 || eskiJami) && <li>{t('Ushlanma qaytadigan sana')}: {s.qaytarish_sanasi ? sanaMatn(s.qaytarish_sanasi) : <>{t('noma‘lum')} ({sanaSababi(s.sana_sabab)})</>}</li>}
      <li>{t('Avans')}: {s.avans_soni === 0 ? t('berilmagan') : s.avans_jami_qqs_bilan == null ? t('noma‘lum') : <><Money value={s.avans_jami_qqs_bilan} /> {t('(QQS bilan)')}</>}
        {s.avans_zachet_foiz != null && <> · {t('shartnomada har aktdan {f}% hisobga olinadi', { f: s.avans_zachet_foiz })}</>}</li>
      {!!s.avans_soni && s.avans_qoldiq_qqs_bilan !== undefined && <li data-testid="avans-qoldiq">{t('Aktlardan ayirilgan avans')}: {s.zachet_jami_qqs_bilan == null ? t('noma‘lum') : <Money value={s.zachet_jami_qqs_bilan} />}
        {' · '}{t('avans qoldig‘i')}: {s.avans_qoldiq_qqs_bilan == null ? <>{t('noma‘lum')}{s.avans_qoldiq_sabab ? <> ({avansSababi(s.avans_qoldiq_sabab)})</> : s.avans_zachet_foiz == null && <> ({avansSababi('ZACHET_FOIZ_NOMALUM')})</>}</> : <><Money value={s.avans_qoldiq_qqs_bilan} /> {t('(QQS bilan)')}</>}</li>}
    </ul>
  );
}

/** Bitta qabul qilingan akt: ushlangan summa, ayirilgan avans, to'lanadigan summa va shu aktga bog'langan to'lov. */
export function AktUshlanma({ a, s }: { s?: Shartlar | null; a: Pick<HkAkt, 'holat' | 'ushlanma' | 'tolangan_aktga_qqs_bilan' | 'avans_zachet' | 'tolanadi_qqs_bilan' | 'tolanadi_sabab' | 'tuzatishlar'> }) {
  if (a.holat === 'qabul' && a.tolanadi_sabab === 'BOSHQA_SHARTNOMA') return <span className="w-full text-[12px] text-text-mute">{t('Bu akt boshqa shartnoma bo‘yicha qabul qilingan, hisobi o‘sha shartnomada')}</span>;
  if (a.holat !== 'qabul' || !a.ushlanma) return null;
  const u = a.ushlanma;
  const z = a.avans_zachet;
  const tuzatilgan = a.tuzatishlar?.some((x) => x.holat === 'qabul');
  // Shartnoma foizi keyin almashgan: akt o'zi qabul qilingandagi foizda turibdi (yoki tuzatish akti bilan tuzatilgan).
  const eski = (akt: number | null | undefined, hozir: number | null | undefined) => akt != null && s != null && akt !== hozir && <> ({tuzatilgan ? t('{f}%, tuzatilgan akt foizi', { f: akt }) : t('{f}%, akt qabul qilingandagi foiz', { f: akt })})</>;
  return (
    <span className="w-full text-[12px] text-text-mute" data-testid="akt-ushlanma">
      {u.holat !== 'yoq' && <>{t('Ushlanma')}{eski(u.foiz, s?.retention_foiz)}: {u.summa_qqs_siz == null ? t('noma‘lum') : <><Money value={u.summa_qqs_siz} /> {t('(QQS siz)')}</>}
        {u.holat === 'qaytarish_vaqti' && <b className="text-warn"> · {t('qaytarish vaqti kelgan')}</b>} · </>}
      {z && z.sabab !== 'AVANS_YOQ' && <>{t('Avansdan')}{eski(z.foiz, s?.avans_zachet_foiz)}: {z.summa_qqs_bilan == null ? <>{t('noma‘lum')} ({avansSababi(z.sabab)})</> : <><Money value={z.summa_qqs_bilan} /> {t('(QQS bilan)')}</>} · </>}
      {z && <span data-testid="akt-tolanadi">{t('To‘lanadi')}: {a.tolanadi_qqs_bilan == null ? <>{t('noma‘lum')} ({avansSababi(a.tolanadi_sabab)})</> : <><b><Money value={a.tolanadi_qqs_bilan} /></b> {t('(QQS bilan)')}</>} · </span>}
      {t('Shu aktga to‘langan')}: {a.tolangan_aktga_qqs_bilan == null ? t('aktga bog‘langan to‘lov yo‘q') : <><Money value={a.tolangan_aktga_qqs_bilan} /> {t('(QQS bilan)')}</>}
    </span>
  );
}
