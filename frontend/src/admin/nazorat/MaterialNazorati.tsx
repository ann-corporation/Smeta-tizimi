/**
 * MaterialNazorati.tsx: texnik nazorat uyida kelgan materialni tekshirish, rad etish va yetkazuvchiga qaytarish.
 * Yangi jurnal emas: «Qurilish maydoni» dagi kirish nazorati ko'rinishi. Inspektor va sifat xodimi u sahifani ochmaydi, qaror esa ularniki.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { kunQosh } from '../../lib/quruvchi/umumiy';
import { useKorinadiganObyektlar } from '../../qobiq/korinadiganObyektlar';
import { KirishKorinish } from '../quruvchi/korinishlar';

const inp = 'mt-1 block min-h-[40px] w-full rounded border border-border bg-transparent px-2 text-[14px]';

export default function MaterialNazorati({ kompaniyaId }: { kompaniyaId: number }) {
  /* Faqat o'z kompaniyasi obyektlari: ulashilgan obyekt kirimini server ham ko'rsatmaydi. */
  const { ozObyektlar } = useKorinadiganObyektlar(kompaniyaId);
  const bugun = bugunToshkent();
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [dan, setDan] = useState(kunQosh(bugun, -30));
  const [gacha, setGacha] = useState(bugun);
  const obyekt = ozObyektlar.find((o) => o.id === tanlangan) ?? (ozObyektlar.length === 1 ? ozObyektlar[0] : null);
  if (ozObyektlar.length === 0) return null;
  const davrXato = !(dan <= gacha) || (Date.parse(gacha) - Date.parse(dan)) / 86_400_000 > 61;
  return (
    <div className="space-y-2" data-testid="material-nazorati">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[200px] flex-1 text-[12px] text-text-dim">{t('Obyekt')}
          <select className={inp} value={obyekt?.id ?? ''} onChange={(e) => setTanlangan(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('Obyektni tanlang')}</option>
            {ozObyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
          </select>
        </label>
        <label className="w-[150px] text-[12px] text-text-dim">{t('Davr: dan')}<input type="date" className={inp} value={dan} onChange={(e) => e.target.value && setDan(e.target.value)} /></label>
        <label className="w-[150px] text-[12px] text-text-dim">{t('gacha')}<input type="date" className={inp} value={gacha} onChange={(e) => e.target.value && setGacha(e.target.value)} /></label>
      </div>
      {davrXato && <div className="text-[13px] text-danger" role="alert">{t('Davr noto‘g‘ri: boshlanish tugashdan oldin va 62 kundan oshmasligi kerak.')}</div>}
      {obyekt && !davrXato && <KirishKorinish key={obyekt.id} kompaniyaId={kompaniyaId} obyektId={obyekt.id} obyektNom={obyekt.nom} dan={dan} gacha={gacha} />}
    </div>
  );
}
