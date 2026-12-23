import { t } from '../../i18n/til';
import type { TortNarx, TortXulosa } from '../../lib/taminot-nazorat/solishtirma';
import { chorakNomi, foiz, pul, sana } from './matn';

function xulosaMatni(x: TortXulosa): string {
  const f = foiz(x.foiz);
  switch (x.kod) {
    case 'NARX_YOQ': return t('Haqiqiy narx yo‘q, solishtirib bo‘lmaydi.');
    case 'KIRIM_YUQORI': return t('Kirim narxi fakturadagidan {f} yuqori: hujjatlarni solishtiring.', { f });
    case 'FAKTURA_YUQORI': return t('Faktura narxi kirimdagidan {f} yuqori: hujjatlarni solishtiring.', { f });
    case 'SMETA_PAST': return t('Smeta narxi haqiqiy narxdan {f} past: shu narxda yopilsa zarar.', { f });
    case 'SMETA_YUQORI': return t('Smeta narxi haqiqiy narxdan {f} yuqori.', { f });
    case 'KATALOG_PAST': return t('Katalog narxi haqiqiy narxdan {f} past.', { f });
    case 'KATALOG_YUQORI': return t('Katalog narxi haqiqiy narxdan {f} yuqori.', { f });
    case 'MOS': return t('Narxlar bir-biriga yaqin (farq 5% dan kam).');
  }
}

/** Bitta material: smeta, katalog (chorak), faktura va kirim narxi yonma-yon va xulosasi. */
export function TortNarxJadval({ n, xulosa, davlat, qidirilmoqda, katalogXato, topilmadi, onDavlat }: { n: TortNarx; xulosa: readonly TortXulosa[]; davlat: boolean; qidirilmoqda: boolean; katalogXato: boolean; topilmadi: boolean; onDavlat: () => void }) {
  const qator: [string, number | null, string][] = [
    [t('Smeta'), n.smeta, ''], [t('Katalog'), n.katalog?.narx ?? null, n.katalog ? chorakNomi(n.katalog.chorak) : ''],
    [t('Faktura'), n.faktura?.narx ?? null, n.faktura ? [sana(n.faktura.sana), n.faktura.taminotchi].filter(Boolean).join(', ') : ''],
    [t('Kirim'), n.kirim?.narx ?? null, n.kirim ? [sana(n.kirim.sana), n.kirim.taminotchi].filter(Boolean).join(', ') : ''],
  ];
  return <div data-testid="tort-narx"><h4 className="m-0 mb-1 text-[14px] font-semibold">{t('To‘rt narx yonma-yon')}</h4>
    <dl className="m-0 text-[13px]">{qator.map(([k, v, izoh]) => <div key={k} className="grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-x-3 border-b border-border py-2"><dt className="text-text-dim">{k}</dt><dd className="m-0 min-w-0 break-words text-text-dim">{izoh}</dd><dd className="m-0 text-right text-[14px] font-medium tabular-nums">{pul(v)}</dd></div>)}</dl>
    <ul className="m-0 mt-2 list-none p-0 text-[14px]">{xulosa.map((x) => <li key={x.kod} className={x.kod === 'SMETA_PAST' || x.kod === 'KIRIM_YUQORI' || x.kod === 'FAKTURA_YUQORI' ? 'text-warn' : ''}>{xulosaMatni(x)}</li>)}</ul>
    {!n.katalog && !davlat && <button type="button" className="fz-btn mt-2 min-h-[44px]" onClick={onDavlat}>{t('Davlat katalogidan qidirish')}</button>}
    {davlat && qidirilmoqda && <p role="status" className="m-0 mt-2 text-[13px]">{t('Katalog qidirilmoqda')}</p>}
    {davlat && katalogXato && <p role="alert" className="m-0 mt-2 text-[13px] text-danger">{t('Katalogni ochib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>}
    {davlat && topilmadi && <p className="m-0 mt-2 text-[13px] text-text-dim">{t('Katalogda aynan shu nom va birlik topilmadi.')}</p>}
  </div>;
}
