/**
 * ImzoKodTekshiruv - `/tekshir` va `/tekshir/:kod`: hujjatda bosilgan «Imzo kodi» (XXXXX-XXXXX) bo'yicha OCHIQ tekshiruv (kirmasdan).
 * Ko'rsatadi: hujjat turi, tahrir, sana, imzolovchi kompaniya va lavozim, imzo vaqti, mazmun xeshi (SHA-256), holat: haqiqiy / o'zgargan.
 * Birinchi o'rinda - hujjatning hozirgi holati: QR skanerdagi AYNAN O'SHA xulosa va amal (serverdagi bitta hisob).
 * SUMMA, ichki id va hujjat mazmuni YO'Q. Yuklangan fayl xeshi brauzerda hisoblanadi (fayl hech qayerga yuborilmaydi).
 */
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileCheck2, ShieldQuestion } from 'lucide-react';
import { t } from '../i18n/til';
import { kodTekshir } from '../api/t2-imzo';
import { ImzoQatorlari } from '../components/imzo/ImzoUi';
import { hujjatMazmunXeshi } from '../lib/imzo/mazmun';
import { sanaMatni } from '../lib/imzo/qr-varaq';
import { yoliOl } from '../api/t2-qr-holat';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';
import { DalilKartasi } from './QrDalilKartasi';
import { AmalKartasi, TomonKartasi, XulosaKartasi } from './QrHolatKartasi';

const Qobiq = ({ children }: { children: React.ReactNode }) => (
  <main className="min-h-screen px-4 py-6 flex justify-center" style={{ background: 'var(--bg, #f6f8fa)', color: 'var(--text, #1f2328)' }}>
    <div className="w-full flex flex-col gap-3" style={{ maxWidth: 560 }}>{children}</div>
  </main>
);
const Karta = ({ children }: { children: React.ReactNode }) => <section className="rounded-lg border p-4 flex flex-col gap-2" style={{ background: 'var(--surface, #fff)', borderColor: 'var(--border, #d0d7de)' }}>{children}</section>;

/** Odam yozgan kod: katta harf, chiziqcha/bo'shliq, Crockford (O->0, I/L->1). Server ham xuddi shunday normallashtiradi. */
export function kodTozala(s: string): string | null {
  const x = s.toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{10}$/.test(x) ? x.slice(0, 5) + '-' + x.slice(5) : null;
}

function KodShakli() {
  const nav = useNavigate();
  const [v, setV] = useState('');
  const kod = kodTozala(v);
  return (
    <Karta>
      <h1 className="text-[18px] font-semibold m-0 flex items-center gap-2"><ShieldQuestion size={20} aria-hidden="true" /> {t('Imzoni tekshirish')}</h1>
      <p className="m-0 text-[13px]">{t('Hujjatdagi «Imzo kodi» ni kiriting (masalan, 04HMA-SW9NF).')}</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (kod) nav('/tekshir/' + kod); }}>
        <input className="flex-1 rounded border px-2 py-1 text-[14px]" style={{ borderColor: 'var(--border, #d0d7de)' }} value={v} onChange={(e) => setV(e.target.value)} maxLength={14} autoComplete="off" autoCapitalize="characters" aria-label={t('Imzo kodi')} />
        <button type="submit" className="fz-btn fz-btn--primary" disabled={!kod}>{t('Tekshirish')}</button>
      </form>
    </Karta>
  );
}

export default function ImzoKodTekshiruv() {
  const { kod: xom = '' } = useParams();
  const kod = kodTozala(xom);
  const q = useQuery({ queryKey: ['tekshir-kod', kod], enabled: !!kod, retry: false, queryFn: () => kodTekshir(kod as string) });
  const [fayl, setFayl] = useState<{ nom: string; mos: boolean } | null>(null);

  if (!xom) return <Qobiq><KodShakli /><QuraiBelgisi manba="tekshiruv" /></Qobiq>;
  if (!kod || (q.data && !q.data.ok && q.data.status === 404)) {
    return (
      <Qobiq>
        <Karta>
          <h1 className="text-[18px] font-semibold m-0 flex items-center gap-2"><ShieldQuestion size={20} aria-hidden="true" /> {t('Topilmadi')}</h1>
          <p className="m-0 text-[13px]">{t('Bu kod bo‘yicha imzo topilmadi. Kodni tekshirib, qayta kiriting.')}</p>
        </Karta>
        <KodShakli />
        <QuraiBelgisi manba="tekshiruv" />
      </Qobiq>
    );
  }
  if (q.isLoading || !q.data) return <Qobiq><Karta><p className="m-0 text-[13px]" role="status">{t('Tekshirilmoqda…')}</p></Karta></Qobiq>;
  const d = q.data;
  if (!d.ok) return <Qobiq><Karta><p className="m-0 text-[13px]" role="alert">{d.code === 'KOP_URINISH' ? t('Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring.') : t('Tekshirib bo‘lmadi. Keyinroq urinib ko‘ring.')}</p></Karta></Qobiq>;

  const joriy = d.imzolar.find((i) => i.joriy) ?? d.imzolar[d.imzolar.length - 1];
  const haqiqiy = d.xulosa === 'haqiqiy';
  const qr = d.qr?.xulosa && d.qr.hujjat && d.qr.dalil && Array.isArray(d.qr.amallar) ? d.qr : null;   // chala javob - xulosa ko'rsatilmaydi
  const yoli = qr ? yoliOl(qr.imzo_yoli) : null;
  const tekshir = async (f: File) => {
    const xesh = await hujjatMazmunXeshi(new Uint8Array(await f.arrayBuffer()));
    setFayl({ nom: f.name, mos: d.imzolar.some((i) => i.mazmun_xesh === xesh) });
  };
  return (
    <Qobiq>
      {qr && <XulosaKartasi h={qr} />}
      {yoli && <DalilKartasi y={yoli} />}
      {qr && <AmalKartasi h={qr} qaytish={'/tekshir/' + kod} />}
      {qr?.tomon && <TomonKartasi m={qr.tomon} yoliBor={!!yoli} />}
      <Karta>
        {qr ? <h2 className="text-[15px] font-semibold m-0">{t('Imzolangan hujjat')}</h2> : <h1 className="text-[18px] font-semibold m-0">{t('Imzolangan hujjat')}</h1>}
        {!qr && <p role="note" className="m-0 text-[13px]">{t('Faqat imzo tekshirildi. Hujjat keyin bekor qilingan yoki o‘zgartirilganini hozir tekshirib bo‘lmadi.')}</p>}
        <p role="status" data-holat={d.xulosa ?? ''} className="m-0 text-[14px] font-semibold" style={{ color: haqiqiy ? (qr ? 'var(--text, #1f2328)' : 'var(--ok, #1a7f37)') : 'var(--danger, #cf222e)' }}>
          {haqiqiy ? (qr ? t('Imzo haqiqiy') : t('Haqiqiy: hujjat imzolangandan beri o‘zgarmagan.')) : d.xulosa === 'hujjat_ozgargan' ? t('O‘zgargan: hujjat imzolangandan keyin o‘zgartirilgan.') : t('Imzo holati tasdiqlanmadi (quyida batafsil).')}
        </p>
        <dl className="m-0 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-[13px]">
          <dt className="text-text-dim">{t('Hujjat turi')}</dt><dd className="m-0">{d.hujjat.turi || '—'}</dd>
          {d.hujjat.tahrir && <><dt className="text-text-dim">{t('Tahrir')}</dt><dd className="m-0">{d.hujjat.tahrir}</dd></>}
          <dt className="text-text-dim">{t('Sana')}</dt><dd className="m-0">{d.hujjat.sana ? sanaMatni(String(d.hujjat.sana)) : '—'}</dd>
          <dt className="text-text-dim">{t('Kim chiqargan')}</dt><dd className="m-0">{d.hujjat.kompaniya || '—'}</dd>
          <dt className="text-text-dim">{t('Imzo kodi')}</dt><dd className="m-0"><code>{kod}</code></dd>
          {joriy && <><dt className="text-text-dim">{t('Mazmun xeshi (SHA-256)')}</dt><dd className="m-0 break-all"><code className="text-[11.5px]">{joriy.mazmun_xesh}</code></dd></>}
        </dl>
      </Karta>
      <Karta>
        <h2 className="text-[15px] font-semibold m-0">{t('Imzolar')}</h2>
        <ImzoQatorlari imzolar={d.imzolar} />
        <p className="m-0 text-[11.5px]" style={{ color: 'var(--text-dim, #656d76)' }}>{t('Imzo holati serverda ochiq kalit bilan tekshirilgan. Bu tizim ichidagi kriptografik imzo; ERI (E-IMZO) emas.')}</p>
      </Karta>
      <Karta>
        <h2 className="text-[15px] font-semibold m-0">{t('Faylni tekshirish')}</h2>
        <p className="m-0 text-[12.5px]">{t('Qo‘lingizdagi Excel faylni tanlang: u shu hujjat mazmuniga mosligi tekshiriladi (fayl hech qayerga yuborilmaydi).')}</p>
        <input type="file" accept=".xlsx,.xlsm,.pdf" aria-label={t('Faylni tanlang')} onChange={(e) => { const f = e.target.files?.[0]; if (f) void tekshir(f); }} />
        {fayl && <p role="status" className="m-0 text-[13px] font-semibold flex items-center gap-1" style={{ color: fayl.mos ? 'var(--ok, #1a7f37)' : 'var(--danger, #cf222e)' }}><FileCheck2 size={16} aria-hidden="true" /> {fayl.mos ? t('Mos: fayl mazmuni imzolangan/chiqarilgan hujjatga teng.') : t('Mos emas: fayl mazmuni boshqacha.')}</p>}
      </Karta>
      <QuraiBelgisi manba="tekshiruv" banner />
    </Qobiq>
  );
}
