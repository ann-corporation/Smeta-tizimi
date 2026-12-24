/**
 * ImzoTekshiruv - QR dagi `/t/:token` sahifasi (KIRMASDAN ochiladi, telefonda qulay).
 * Avval XULOSA: haqiqiymi va hozir amaldami (bekor, yangi tahriri bor, nashrdan keyin o'zgargan), keyin shu odamning keyingi amali.
 * Nima ko'rsatish serverda hal qilinadi (/api/qr-holat). SUMMA va hujjat mazmuni kirmagan odamga ko'rsatilmaydi. Panelga avtomatik o'tkazilmaydi: xulosa ko'rinmay qolmasin.
 * Yuklangan fayl tekshiruvi brauzerda: mazmun xeshi hisoblanadi, faylning o'zi hech qayerga yuborilmaydi.
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, FileCheck2 } from 'lucide-react';
import { t } from '../i18n/til';
import { tokenOchish, xatoMatni } from '../api/t2-imzo';
import { qrHolatOl } from '../api/t2-qr-holat';
import { hujjatOl, hujjatYuklabOlishUrl } from '../api/t2-hujjat-canonical';
import { KorishTugma } from '../umumiy/koruvchi/useKoruvchi';
import { ImzoQatorlari } from '../components/imzo/ImzoUi';
import { hujjatMazmunXeshi, mazmunFarqi, xlsxKanonik, type KanonMazmun, type MazmunFarqi } from '../lib/imzo/mazmun';
import { xulosaMatni } from '../lib/imzo/qr-holat';
import { ChopKorinish } from './ChopKorinish';
import { DalilKartasi } from './QrDalilKartasi';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';
import { AmalKartasi, Karta, TomonKartasi, XulosaKartasi } from './QrHolatKartasi';
import { tokenMi } from '../lib/imzo/yadro';
import { joriyHujjatOrnat } from '../lib/imzo/joriy-hujjat';

const Qobiq = ({ children }: { children: React.ReactNode }) => (
  <main className="min-h-screen px-4 py-6 flex justify-center" style={{ background: 'var(--bg, #f6f8fa)', color: 'var(--text, #1f2328)' }}>
    <div className="w-full flex flex-col gap-3" style={{ maxWidth: 560 }}>{children}</div>
  </main>
);
type FaylNatija = { mos: boolean; pdf: boolean; farq: MazmunFarqi[] | null };

export default function ImzoTekshiruv() {
  const { token = '' } = useParams();
  const togri = tokenMi(token);
  const q = useQuery({ queryKey: ['t-qr-holat', token], enabled: togri, queryFn: () => qrHolatOl(token), retry: false });
  const h = q.data?.ok ? q.data.holat : null; const imzolar = q.data?.ok ? q.data.imzolar : []; const yoli = q.data?.ok ? q.data.yoli : null;
  // Asl nusxa: faqat kirgan odam uchun so'raladi, ruxsatni server hal qiladi
  const ruxsat = useQuery({ queryKey: ['t-ruxsat', token], enabled: !!h && (h.korish !== 'ochiq' || h.sabab === 'server_yangilanmagan'), retry: false, queryFn: () => tokenOchish(token) });
  const [fayl, setFayl] = useState<FaylNatija | null>(null);
  const [band, setBand] = useState(false);
  const [chop, setChop] = useState<KanonMazmun | null>(null);
  useEffect(() => { setFayl(null); setChop(null); }, [token]);
  const hujjatId = ruxsat.data?.ok ? ruxsat.data.hujjat_id : null;
  useEffect(() => { joriyHujjatOrnat(hujjatId); return () => joriyHujjatOrnat(null); }, [hujjatId]);

  if (!togri || (q.data && !q.data.ok && q.data.code === 'TOPILMADI')) return <Qobiq><XulosaKartasi h={xulosaMatni('topilmadi', 'topilmadi')} /><QuraiBelgisi manba="tekshiruv" /></Qobiq>;
  if (q.isLoading) return <Qobiq><Karta><p className="m-0 text-[13px]" role="status">{t('Tekshirilmoqda…')}</p></Karta></Qobiq>;
  if (!h) {
    const kod = q.data && !q.data.ok ? q.data.code : '';
    return (
      <Qobiq><Karta>
        <p className="m-0 text-[13.5px]" role="alert">{kod === 'KOP_URINISH' ? t('Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring.') : t('Hozir tekshirib bo‘lmadi. Bu hujjat soxta degani emas — birozdan so‘ng qayta urinib ko‘ring.')}</p>
        <button type="button" className="fz-btn self-start" onClick={() => void q.refetch()}>{t('Qayta urinish')}</button>
      </Karta></Qobiq>
    );
  }

  const xeshlar = [...imzolar.map((i) => i.mazmun_xesh), ...(h.dalil.mazmun_xesh ? [h.dalil.mazmun_xesh] : [])];
  const r = ruxsat.data;
  const aslXato = r && !r.ok && r.status !== 403 && r.status !== 401 ? xatoMatni(r.code) : null;
  const f2Panel = h.tur === 'nashr' && h.hujjat.turi === 'f2' && !h.amallar.some((a) => a.havola === '/tekshiruv/' + token);

  const chopOch = async () => {
    if (!hujjatId) return;
    setBand(true);
    try {
      const asl = await hujjatOl(hujjatId);
      const k = asl instanceof Blob ? xlsxKanonik(new Uint8Array(await asl.arrayBuffer())) : null;
      if (k) setChop(k); else window.open(hujjatYuklabOlishUrl(hujjatId), '_blank', 'noopener');   // xlsx emas (masalan PDF) - asl fayl o'zi ochiladi
    } finally { setBand(false); }
  };
  const tekshir = async (f: File) => {
    setBand(true); setFayl(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const mos = xeshlar.includes(await hujjatMazmunXeshi(bytes));
      const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;   // %PDF
      let farq: MazmunFarqi[] | null = null;
      if (!mos && !pdf && hujjatId) {   // faqat kirgan va ruxsati bor odamga: qaysi katak farq qiladi
        const asl = await hujjatOl(hujjatId);
        if (asl instanceof Blob) { const a = xlsxKanonik(new Uint8Array(await asl.arrayBuffer())); const y = xlsxKanonik(bytes); if (a && y) farq = mazmunFarqi(a, y, 30); }
      }
      setFayl({ mos, pdf, farq });
    } finally { setBand(false); }
  };

  return (
    <Qobiq>
      <XulosaKartasi h={h} />
      {yoli && <DalilKartasi y={yoli} />}
      <AmalKartasi h={h} qaytish={'/t/' + token} />
      {h.tomon && <TomonKartasi m={h.tomon} yoliBor={!!yoli} />}

      {hujjatId && (
        <Karta>
          <h2 className="text-[15px] font-semibold m-0">{t('Asl nusxa')}</h2>
          <div className="flex flex-wrap gap-2">
            <KorishTugma url={hujjatYuklabOlishUrl(hujjatId)} kalit={`doc:${hujjatId}`} className="fz-btn" matnli />
            <a href={hujjatYuklabOlishUrl(hujjatId)} className="fz-btn"><Download size={14} aria-hidden="true" /> {t('Yuklab olish')}</a>
            <button type="button" className="fz-btn" disabled={band} onClick={() => void chopOch()}>{t('Chop etish / PDF sifatida saqlash')}</button>
            <Link to={'/admin/imzo?bolim=imzolash&hujjat=' + hujjatId} className="fz-btn">{t('Tizimda ochish')}</Link>
          </div>
        </Karta>
      )}
      {r?.ok && !hujjatId && <Karta><p className="m-0 text-[13px]">{t('Bu nashrning fayl nusxasi tizimda saqlanmagan.')}</p></Karta>}
      {aslXato && <Karta><p className="m-0 text-[12.5px]" role="alert">{t('Asl nusxani ochib bo‘lmadi')}: {t(aslXato)}</p></Karta>}

      {f2Panel && h.korish !== 'ochiq' && (
        <Karta>
          <h2 className="text-[15px] font-semibold m-0">{t('Texnik nazorat tekshiruvi')}</h2>
          <p className="m-0 text-[13px]">{h.korish === 'tomon' ? t('Qatorlar, hajmlar va texnadzor izohlari shu panelda.') : t('Texnadzor bo‘lsangiz: PTO bergan bir martalik kod bilan tekshirish paneliga kiring.')}</p>
          <Link to={'/tekshiruv/' + token} className="fz-btn self-start">{t('Panelni ochish')}</Link>
        </Karta>
      )}

      {imzolar.length > 0 && (
        <Karta>
          <h2 className="text-[15px] font-semibold m-0">{t('Imzolar')}</h2>
          <ImzoQatorlari imzolar={imzolar} maxfiy />
          <p className="m-0 text-[11.5px] text-text-dim">{t('Imzo holati serverda ochiq kalit bilan tekshirilgan. Bu tizim ichidagi kriptografik imzo; ERI (E-IMZO) emas.')}</p>
        </Karta>
      )}

      <Karta>
        <h2 className="text-[15px] font-semibold m-0">{t('Faylni tekshirish')}</h2>
        <p className="m-0 text-[12.5px]">{t('Qo‘lingizdagi Excel faylni tanlang: u shu hujjat mazmuniga mosligi tekshiriladi (fayl hech qayerga yuborilmaydi).')}</p>
        <input type="file" accept=".xlsx,.xlsm,.pdf" aria-label={t('Faylni tanlang')} disabled={band} className="max-w-full text-[13px]" onChange={(e) => { const f = e.target.files?.[0]; if (f) void tekshir(f); }} />
        {fayl && (
          <div role="status" className="text-[13px]">
            {!fayl.mos && fayl.pdf
              ? <p className="m-0">{t('PDF faylni avtomatik solishtirib bo‘lmaydi: solishtirish Excel mazmuni bo‘yicha. PDF ni yuqoridagi raqam va sana bilan solishtiring yoki Excel nusxasini tanlang.')}</p>
              : <p className="m-0 font-semibold flex items-center gap-1" style={{ color: fayl.mos ? 'var(--ok, #1a7f37)' : 'var(--danger, #cf222e)' }}><FileCheck2 size={16} className="shrink-0" aria-hidden="true" /> {fayl.mos ? t('Mos: fayl mazmuni imzolangan/chiqarilgan hujjatga teng.') : t('Mos emas: fayl mazmuni boshqacha.')}</p>}
            {fayl.farq && fayl.farq.length > 0 && (
              <ul className="m-0 mt-1 pl-4 text-[12px]">{fayl.farq.map((x) => <li key={x.varaq + x.katak}>{x.varaq} · {x.katak} ({t('qator')} {x.qator}): «{x.eski ?? '—'}» → «{x.yangi ?? '—'}»</li>)}</ul>
            )}
            {!fayl.mos && !fayl.pdf && !hujjatId && <p className="m-0 mt-1 text-[12px] text-text-dim">{t('Qaysi katak farq qilishini faqat tizimga kirgan va hujjatga ruxsati bor odam ko‘radi.')}</p>}
          </div>
        )}
      </Karta>
      <QuraiBelgisi manba="tekshiruv" banner />
      {chop && <ChopKorinish kanon={chop} token={token} origin={window.location.origin} sarlavha={t(h.hujjat.turi_nom)} imzolar={imzolar} yopish={() => setChop(null)} />}
    </Qobiq>
  );
}
