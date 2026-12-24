/**
 * Ochiq 404. Cloudflare Pages noma'lum manzilda ham index.html beradi (SPA), shuning uchun 404 shu yerda chiziladi
 * (public/404.html qo'shilsa ichki sahifalar ishlamay qoladi). Keng tarqalgan boshqa nomlar mavjud sahifaga yo'naltiriladi.
 * Matn [uz, ru, en] — ochiq sahifalar tartibi.
 */
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTil } from '../../i18n/til';
import { ochiqSinonim } from '../../lib/sayt/ochiq-sinonim';
import './public-entry.css';

export default function OchiqTopilmadi() {
  const { pathname, search } = useLocation();
  const { til, t } = useTil();
  const manzil = ochiqSinonim(pathname);
  const statikYol = manzil?.statik ? manzil.yol : null;
  const topilmadi = manzil == null;
  useEffect(() => { if (statikYol) window.location.replace(statikYol); }, [statikYol]);
  useEffect(() => {
    if (!topilmadi) return;
    const robot = document.createElement('meta'); robot.name = 'robots'; robot.content = 'noindex';
    document.head.appendChild(robot);
    return () => robot.remove();
  }, [topilmadi]);
  if (statikYol) return null;
  /* Ichki manzil: so'rov parametrlari (?utm…) langardan oldin saqlanadi. */
  if (manzil) return <Navigate to={manzil.yol.includes('?') || !search ? manzil.yol : manzil.yol.replace(/(#.*)?$/, (h) => `${search}${h}`)} replace />;
  const ru = /^\/ru(\/|$)/.test(pathname) || til === 'ru';
  const l = (s: readonly [string, string, string]) => (ru ? s[1] : til === 'en' ? s[2] : til === 'uz-Cyrl' ? t(s[0]) : s[0]);
  const p = ru ? '/ru' : '';
  const havolalar: [string, string][] = [
    [p || '/', l(['Bosh sahifa', 'Главная', 'Home'])],
    [`${p}/narx`, l(['Narxlar', 'Цены', 'Pricing'])],
    [`${p}/ilova`, l(['Ilovani yuklab olish', 'Скачать приложение', 'Get the app'])],
    ['/yuk', l(['Haydovchimisiz? Yuk toping', 'Вы водитель? Найдите груз', 'Driver? Find a load'])],
    ['/bozor', l(['Bozor', 'Рынок', 'Marketplace'])],
    [`${p}/haqida`, l(['QURAI haqida', 'О платформе', 'About QURAI'])],
  ];
  return <main className="ochiq-404">
    <p className="ochiq-404-kod">404</p>
    <h1>{l(['Bunday sahifa yo‘q', 'Такой страницы нет', 'Page not found'])}</h1>
    <p className="ochiq-404-yol">{pathname}</p>
    <ul>{havolalar.map(([href, nom]) => <li key={href}><a href={href}>{nom}</a></li>)}</ul>
  </main>;
}
