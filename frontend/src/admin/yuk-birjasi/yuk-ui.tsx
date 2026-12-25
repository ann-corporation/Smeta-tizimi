/** Yuk birjasi ekranlarining umumiy bo‘laklari: holat belgilari, QQS bilan pul (asosiy) + QQS siz, sana, qisqa matnlar. */
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { sanaRu } from '../../lib/yuk-tashish/bitim-hujjat';
import { qqsBilan } from '../../lib/hisob-yadro';
import { TOLOV_HOLAT_NOMI, YUK_HOLAT_NOMI, type TolovHolat, type YukHolat } from '../../lib/yuk-birjasi/holat';

const STAMP: Readonly<Record<YukHolat, string>> = {
  qoralama: 'fz-stamp--draft', elon: 'fz-stamp--info', takliflar: 'fz-stamp--info', bron: 'fz-stamp--warn', yolda: 'fz-stamp--warn',
  yetkazildi: 'fz-stamp--ok', yopildi: '', bekor: 'fz-stamp--danger', muddat_tugadi: 'fz-stamp--draft', nizo: 'fz-stamp--danger',
};
export const yukHolatNomi = (h: string) => t(YUK_HOLAT_NOMI[h as YukHolat] ?? h);
export function YukHolatBelgi({ holat }: { holat: YukHolat }) {
  return <span className={`fz-stamp ${STAMP[holat] ?? ''}`}>{yukHolatNomi(holat)}</span>;
}
export function TolovBelgi({ holat }: { holat: TolovHolat }) {
  const rang = holat === 'chiqarildi' || holat === 'ushlab_turibdi' ? 'fz-stamp--ok' : holat === 'muzlatilgan' || holat === 'xato' ? 'fz-stamp--danger' : 'fz-stamp--warn';
  return <span className={`fz-stamp ${rang}`}>{t(TOLOV_HOLAT_NOMI[holat] ?? holat)}</span>;
}

export const TOLOV_SHAKLI_NOM: Readonly<Record<string, string>> = { naqd: 'Naqd', otkazma: 'O‘tkazma (perechisleniye)', ikkalasi: 'Naqd yoki o‘tkazma' };
export const YUK_TURI_NOM: Readonly<Record<string, string>> = { sochma: 'Sochma (qum, shag‘al, sement)', qoplangan: 'Qoplangan / paketli', mo_rt: 'Mo‘rt', xavfli: 'Xavfli', negabarit: 'Negabarit / uzun' };

/** Asosiy raqam — QQS BILAN (egasi qoidasi), pastida QQS siz. Noma'lum — «kiritilmagan» (0 emas). */
export function YukPul({ qqsSiz, foiz }: { qqsSiz: number | null | undefined; foiz: number | null | undefined }) {
  if (qqsSiz == null) return <span className="text-text-mute">{t('kiritilmagan')}</span>;
  const bilan = qqsBilan(qqsSiz, foiz ?? null);
  return (
    <span className="inline-flex flex-col leading-tight">
      {bilan != null
        ? <span className="font-semibold"><FmtN val={bilan} kasr={kasrXona(bilan)} /> <span className="text-[11px] font-normal text-text-mute">UZS · {t('QQS bilan')}</span></span>
        : <span className="text-[12px] text-text-mute">{t('QQS stavkasi noma’lum')}</span>}
      <span className="text-[11px] text-text-mute">{t('QQS siz')}: <FmtN val={qqsSiz} kasr={kasrXona(qqsSiz)} /></span>
    </span>
  );
}

/** Sana hamma tilda bir xil: kk.oo.yyyy, Toshkent vaqti (brauzerning «2026 M12 26» formati chiqmaydi). */
export const sanaKun = (iso: string | null | undefined): string => sanaRu(iso) ?? '—';
export function sanaVaqt(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? `${sanaRu(iso)} ${new Date(ms + 5 * 3600_000).toISOString().slice(11, 16)}` : '—';
}
/** Ko'rsatish: butun sonda «,00» yozilmaydi, kasr bo'lsa 2 xona (qiymat o'zgarmaydi). */
export const kasrXona = (v: number | null | undefined): number => (v != null && Number.isInteger(Number(v)) ? 0 : 2);
export const Bosh = ({ children }: { children: React.ReactNode }) => <div className="fz-card"><div className="p-4 text-[13px] text-text-mute">{children}</div></div>;