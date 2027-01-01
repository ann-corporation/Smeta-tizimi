/** Rasmiy shakllar uchun ikki tomon rekviziti: o'zimizniki — kompaniya profilidan, xaridorniki — buyurtmadan. Uch holat: o'qilmoqda / o'qildi / sabab. */
import { useEffect, useState } from 'react';
import { kompaniyaProfilOl, type KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import { rekvizitOl, type Rekvizit } from '../../api/t2-yetkazuvchi';
import { RH } from '../../lib/yetkazuvchi/rasmiy-hujjat-export';
import { t } from '../../i18n/til';

const BOSH = '________________';
/** Yo'q qiymat — qo'lda to'ldiriladigan bo'sh chiziq. */
export const chiziq = (v: string | null | undefined) => v?.trim() || BOSH;

type Oqildi<T> = { q: T } | { sabab: string } | null;
export function useRekvizitlar(kompaniyaId: number, buyurtmaId: number) {
  const [profil, setProfil] = useState<Oqildi<KompaniyaProfil>>(null);
  const [xaridor, setXaridor] = useState<Oqildi<{ x: Rekvizit; shart: string | null; valyuta: string | null }>>(null);
  useEffect(() => {
    let bekor = false;
    setProfil(null); setXaridor(null);
    void kompaniyaProfilOl(kompaniyaId).then((p) => { if (!bekor) setProfil(p ? { q: p } : { sabab: 'Server noto‘g‘ri javob qaytardi' }); })
      .catch((e: unknown) => { if (!bekor) setProfil({ sabab: e instanceof Error && e.message ? e.message : 'Tarmoq xatosi' }); });
    void rekvizitOl(kompaniyaId, buyurtmaId).then((r) => { if (!bekor) setXaridor(r.ok ? { q: { x: r.xaridor, shart: r.tolov_sharti, valyuta: r.valyuta ?? null } } : { sabab: r.error }); });
    return () => { bekor = true; };
  }, [kompaniyaId, buyurtmaId]);
  return {
    tayyor: !!profil && !!xaridor,
    profil: profil && 'q' in profil ? profil.q : null, profilSababi: profil && 'sabab' in profil ? profil.sabab : null,
    xaridor: xaridor && 'q' in xaridor ? xaridor.q : null, xaridorSababi: xaridor && 'sabab' in xaridor ? xaridor.sabab : null,
  };
}
export type Rekvizitlar = ReturnType<typeof useRekvizitlar>;

export const beruvchiMatni = (r: Rekvizitlar, nom: string) =>
  `${chiziq(r.profil?.toliq_nom || r.profil?.nom || nom)}, ${RH.inn} ${chiziq(r.profil?.inn)}, ${chiziq(r.profil?.manzil)}, ${RH.tel} ${chiziq(r.profil?.telefon)}`;
export const oluvchiMatni = (r: Rekvizitlar, nom: string) =>
  `${chiziq(r.xaridor?.x.toliq_nom || r.xaridor?.x.nom || nom)}, ${RH.inn} ${chiziq(r.xaridor?.x.inn)}, ${chiziq(r.xaridor?.x.manzil)}`;

/** Ekrandagi (chop etilmaydigan) rekvizit ogohlantirishlari — faqat o'qib bo'lingandan keyin. */
export function RekvizitEslatma({ r }: { r: Rekvizitlar }) {
  return (
    <>
      {r.profilSababi && <p className="m-0">{t('Kompaniya profili o‘qilmadi')}: {t(r.profilSababi)}</p>}
      {r.profil && (!r.profil.inn || !r.profil.hisob_raqam) && <p className="m-0">{t('Rekvizit to‘liq emas: STIR va hisob raqamingizni kompaniya profilida to‘ldiring.')} <a className="underline" href="/admin/kompaniya">{t('Profilni ochish')}</a></p>}
      {r.xaridorSababi && <p className="m-0">{t('Xaridor rekviziti o‘qilmadi')}: {t(r.xaridorSababi)}</p>}
    </>
  );
}
