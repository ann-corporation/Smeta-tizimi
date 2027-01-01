/** Protokolning hamma varag'i tartibi bilan: har biri ichki ko'ruvchida ochiladi (oldingi/keyingi varaqqa o'tsa bo'ladi). */
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import type { Varaq } from '../../api/t2-lab-sorov';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { t } from '../../i18n/til';

export function VaraqHavolalari({ varaqlar }: { varaqlar: readonly Varaq[] | null | undefined }) {
  if (!varaqlar?.length) return null;
  const royxat = varaqlar.map((v) => ({ url: hujjatYuklabOlishUrl(v.document_id), nom: v.fayl ?? '', kalit: `doc:${v.document_id}` }));
  return (
    <span className="flex flex-wrap items-center gap-x-3" data-testid="varaqlar">{varaqlar.map((v, i) => (
      <KorishHavola key={v.document_id} className="inline-flex min-h-[44px] items-center text-[13px] text-accent underline" url={royxat[i].url} nom={v.fayl} kalit={royxat[i].kalit} royxat={royxat} target="_blank" rel="noreferrer">
        {varaqlar.length > 1 ? t('{n}-varaq', { n: i + 1 }) : v.fayl || t('Faylni ochish')}</KorishHavola>))}</span>
  );
}
