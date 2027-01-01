/**
 * Obyekt tanlagichiga «menga ulashilgan» obyektlarni qo'shadi (useKorinadiganObyektlar). Ulashilgan obyekt - faqat ko'rish.
 * Ko'prik komponenti: react-query provayderi bo'lmagan joyda (yakka sahifa, sinov) hech narsa o'qilmaydi.
 */
import { useEffect, useState } from 'react';
import { useIxtiyoriyQueryClient } from '../api/t2-obyektlar-kesh';
import { useKorinadiganObyektlar, type KorinadiganObyekt } from '../qobiq/korinadiganObyektlar';
import { t } from '../i18n/til';

const BOSH: KorinadiganObyekt[] = [];

function Koprik({ kid, onRoyxat }: { kid: number; onRoyxat: (r: KorinadiganObyekt[]) => void }) {
  const { obyektlar } = useKorinadiganObyektlar(kid);
  const ulashilgan = obyektlar.filter((o) => o.manba === 'ulashilgan');
  /* Rol alohida so'rovdan keyin keladi: kalitda bo'lmasa ro'yxat rolsiz holatida qotib qolardi (davlat nazoratchisiga «qaror berasiz» deyilardi). */
  const kalit = ulashilgan.map((o) => `${o.id}:${o.nom}:${o.rol ?? ''}:${o.aloqaId ?? ''}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onRoyxat(ulashilgan); }, [kalit]);
  return null;
}

/** `faol=false` - hali o'qilmaydi (birinchi ochilish so'rovlar byudjeti). */
export function useUlashilganTanlov(kid: number | null, faol = true) {
  const qc = useIxtiyoriyQueryClient();
  const [holat, setHolat] = useState<{ kid: number | null; royxat: KorinadiganObyekt[] }>({ kid: null, royxat: BOSH });
  return {
    royxat: holat.kid === kid ? holat.royxat : BOSH,
    koprik: faol && qc && kid != null ? <Koprik key={kid} kid={kid} onRoyxat={(royxat) => setHolat({ kid, royxat })} /> : null,
  };
}

/** `tanlanmas` - yozuv sahifalarida (import): obyektlar ko'rinadi, lekin tanlanmaydi. */
export function UlashilganOptionlar({ royxat, tanlanmas }: { royxat: readonly KorinadiganObyekt[]; tanlanmas?: boolean }) {
  if (!royxat.length) return null;
  return (
    <optgroup label={t('Menga ulashilgan (faqat ko‘rish)')} disabled={tanlanmas}>
      {royxat.map((o) => <option key={o.id} value={o.id}>{o.nom}{o.egaNom ? ` — ${o.egaNom}` : ''}</option>)}
    </optgroup>
  );
}

export function UlashilganBelgi({ royxat, obyektId }: { royxat: readonly KorinadiganObyekt[]; obyektId: number | null }) {
  if (!royxat.some((o) => o.id === obyektId)) return null;
  return <p className="fz-note fz-note--info" data-testid="ulashilgan-belgi">{t('Bu obyekt sizga ulashilgan — faqat ko‘rish. Yozish uchun obyekt egasi ruxsati kerak.')}</p>;
}
