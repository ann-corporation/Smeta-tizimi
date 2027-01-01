/**
 * USHLANMANI QAYTARISHDAN OLDINGI OGOHLANTIRISH: shartnoma bo'yicha yopilmagan kafolat nuqsoni yoki zamechaniya bor.
 * Faqat aytadi, hech narsani to'smaydi. O'qilmasa jim qolmaydi: «nuqson yo'q» deb tushunilmasin (funksiya serverda yoqilmagan bo'lsa - jim).
 */
import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { shartnomaKafolatOl, type KafNatija } from '../../api/t2-kafolat-nuqson';
import { ushlanmaOgohi, type KafolatHolati } from '../../lib/nuqson/kafolat';

export function ogohMatni(k: KafolatHolati): string[] {
  const o = ushlanmaOgohi(k);
  if (!o) return [];
  const r: string[] = [];
  if (o.nuqson > 0) r.push(o.kechikkan > 0 ? t('Kafolat davrida {n} ta nuqson yopilmagan, {k} tasining muddati o‘tgan.', { n: o.nuqson, k: o.kechikkan }) : t('Kafolat davrida {n} ta nuqson yopilmagan.', { n: o.nuqson }));
  if (o.keyin > 0) r.push(t('Kafolat tugagandan keyin topilgan {n} ta nuqson ham ochiq.', { n: o.keyin }));
  if (o.eslatma > 0) r.push(t('Buyurtmachi va nazoratdan {n} ta yopilmagan zamechaniya bor.', { n: o.eslatma }));
  if (o.bogsiz > 0) r.push(t('Obyekti ko‘rsatilmagan {n} ta ochiq zamechaniya ham bor: shu shartnomanikimi, tekshiring.', { n: o.bogsiz }));
  if (o.toliqEmas && r.length === 0) return [t('Shartnomaning ba‘zi obyektlari sizga yopiq: ularda ochiq nuqson bor-yo‘qligi noma‘lum.')];
  if (o.toliqEmas) r.push(t('Ba‘zi obyektlar sizga yopiq: bu son to‘liq emas.'));
  return r;
}

/** Tayyor holat bilan (kafolat bo'limi uni o'zi o'qigan). */
export function KafolatOgohiKorinish({ k, havola = false, onOch }: { k: KafolatHolati; havola?: boolean; onOch?: () => void }) {
  const m = ogohMatni(k);
  if (m.length === 0) return null;
  return (
    <div role="status" className="fz-note fz-note--warn" data-testid="kafolat-ogohi">
      <AlertTriangle aria-hidden />
      <span>
        {m.join(' ')}{' '}
        {k.yonalish === 'kreditor' ? t('Ushlanmani qaytarishdan oldin ko‘rib chiqing. To‘lov to‘silmaydi.') : t('Buyurtmachi ushlanmani shu sabab ushlab turishi mumkin.')}
        {onOch && <>{' '}<button type="button" className="underline" onClick={onOch}>{t('Nuqsonlarni ochish')}</button></>}
        {havola && !onOch && <>{' '}<Link className="underline" to={`/admin/shartnoma-liniya?shartnoma=${k.shartnomaId}&kafolat=1`}>{t('Nuqsonlarni ochish')}</Link></>}
      </span>
    </div>
  );
}

export function KafolatOgohi({ kompaniyaId, shartnomaId, onOch }: { kompaniyaId: number | null; shartnomaId: number | null | undefined; /** Shartnoma kartasining o'zida: bo'lim shu yerda ochiladi, havola emas. */ onOch?: () => void }) {
  const [r, setR] = useState<KafNatija<KafolatHolati> | null>(null);
  useEffect(() => {
    setR(null);
    if (!kompaniyaId || !shartnomaId) return undefined;
    let bekor = false;
    void shartnomaKafolatOl(kompaniyaId, shartnomaId).then((x) => { if (!bekor) setR(x); });
    return () => { bekor = true; };
  }, [kompaniyaId, shartnomaId]);
  if (!r) return null;
  if (r.ok) return <KafolatOgohiKorinish k={r.natija} havola onOch={onOch} />;
  return r.code === 'FUNKSIYA_YOQ' ? null
    : <p role="status" className="m-0 text-[12.5px] text-text-mute" data-testid="kafolat-oqilmadi">{t('Kafolat nuqsonlari o‘qilmadi: ochiq nuqson bor-yo‘qligi noma‘lum.')}</p>;
}
