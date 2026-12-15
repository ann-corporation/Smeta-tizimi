import { Fragment, useEffect, useState } from 'react';
import { t, tilOl } from '../i18n/til';
import { BOSH_ROZILIK, hujjatSahifa, rozilikBelgila, rozilikToliqmi, type HujjatKodi, type RozilikQiymat } from '../lib/huquqiy/rozilik-yuk';

/**
 * Ro'yxatdan o'tish / qayta rozilik: UCHTA alohida, oldindan BELGILANMAGAN katakcha (1 shartlar, 2 maxfiylik siyosati, 3 shaxsga doir ma'lumotlarga alohida rozilik).
 * Qiymat modul holatiga (lib/huquqiy/rozilik-yuk) yoziladi - ro'yxat so'rovlari uni tanaga qo'shadi. Komponent o'chirilganda holat tozalanadi.
 * `onTayyor(true)` - uchala katakcha belgilanganda.
 */
export function RozilikKatakchalar({ onTayyor, className = 'entry-rozilik' }: { onTayyor?: (tayyor: boolean) => void; className?: string }) {
  const [q, setQ] = useState<RozilikQiymat>({ ...BOSH_ROZILIK });
  const ru = tilOl() === 'ru';
  useEffect(() => { rozilikBelgila(q); onTayyor?.(rozilikToliqmi(q)); }, [q, onTayyor]);
  useEffect(() => () => { rozilikBelgila({ ...BOSH_ROZILIK }); }, []);

  // Belgi raqam: o'zbek kirill o'girmasi harflarni o'zgartiradi, boshqaruv belgisini emas.
  const qator = (k: HujjatKodi, matn: string, havolaMatni: string) => {
    const bolak = matn.split('\u0001');
    return <label key={k} className="flex items-start gap-2 text-[13px]" data-testid={`rozilik-${k}`}>
      <input type="checkbox" className="mt-0.5" checked={q[k]} onChange={(e) => setQ({ ...q, [k]: e.target.checked })} />
      <span>{bolak.map((b, i) => <Fragment key={i}>{b}{i < bolak.length - 1 && <a className="underline" href={hujjatSahifa(k, ru)} target="_blank" rel="noopener">{havolaMatni}</a>}</Fragment>)}</span>
    </label>;
  };
  const a = t('{h}ni o\'qidim va qabul qilaman', { h: '\u0001' });
  return <div className={className} data-testid="rozilik-katakchalar">
    {qator('shartlar', a, t('sinov rejimida foydalanish shartlari'))}
    {qator('maxfiylik', a, t('maxfiylik va shaxsga doir ma\'lumotlar siyosati'))}
    {qator('shaxsiy_malumot', t('Shaxsga doir ma\'lumotlarimni, shu jumladan O\'zbekiston tashqarisidagi serverlarda, qayta ishlashga {h} beraman', { h: '\u0001' }), t('alohida rozilik'))}
  </div>;
}
