/**
 * ODDIY ISHCHINING ISH JOYI (/admin/bugun): undan nima kutilmoqda, shu oy necha kun ishlagani rasmda, xavf haqida bir tugma.
 * Faqat o'zi haqidagi ma'lumot (server t2_ishchi_men_v1 boshqa odamni bermaydi). Pul bu ekranda yo'q — «Oyligim» alohida, o'zinikini ko'radi.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, CloudOff, Eye, Wallet } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { darvozaXato, ishchiMenOl, xabarlarimOl } from '../../api/t2-darvoza';
import { keshOqi, keshYoz } from '../../lib/usta/navbat';
import { ishchiEslatmalari, oyKunlari, type KunHolati } from '../../lib/darvoza/mantiq';
import type { IshchiMen, IshchiXabarlari, XavfHolati } from '../../lib/darvoza/tur';
import { xabarVaqti } from './HseXabarlar';
import { GUVOHNOMA } from '../../lib/hse/katalog';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { Blok, FotoTugma, Katta } from './qismlar';
import { useDarvozaNavbat, type Foto, type XavfYozish } from './useDarvoza';

const RANG: Readonly<Record<KunHolati, string>> = {
  keldi: 'bg-ok text-bg font-bold', kelmadi: 'bg-[var(--danger-soft)] text-danger font-bold', uzrli: 'bg-[var(--accent-soft)] text-[var(--accent-text)]', nomalum: 'border border-dashed border-border text-text-mute', kelajak: 'text-text-mute opacity-50',
};

/** Xabarim ko'rildimi: ishchi «aytdim-u, hech kim ko'rmadi» deb qolmasin. */
const XABAR_HOLATI: Readonly<Record<XavfHolati, string>> = { yangi: 'Yuborildi, hali ko‘rilmagan', korildi: 'Ko‘rildi, chora ko‘rilmoqda', bartaraf: 'Bartaraf etildi', hodisa: 'Ko‘rildi, hodisa sifatida ro‘yxatga olindi' };
const KUN_JAVOBI = { yangi: 'Yuborildi, javob kutilmoqda', tuzatildi: 'Ko‘rildi, tabel tuzatildi', togri: 'Ko‘rildi, to‘g‘ri yozilgan' } as const;

export default function IshchiBugun() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null); const uid = k.foydalanuvchi?.id ?? null;
  const [m, setM] = useState<IshchiMen | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yukl, setYukl] = useState(true);
  const [xavf, setXavf] = useState(false);
  const [xabarlar, setXabarlar] = useState<IshchiXabarlari | null>(null);
  const [kunTanla, setKunTanla] = useState<number | null>(null);
  /* Baza hali yangilanmagan bo'lsa (SERVER_YANGILANMAGAN) blok chiqmaydi, qolgan ekran avvalgidek. */
  const xabarOl = useCallback(async () => { if (kid == null) return; const r = await xabarlarimOl(kid); if (r.ok) setXabarlar(r.natija); else if (r.code !== 'NETWORK') setXabarlar(null); }, [kid]);
  const n = useDarvozaNavbat(kid, uid, xabarOl);
  const ol = useCallback(async () => {
    if (kid == null || uid == null) return;
    const kalit = `ishchi:${kid}:${uid}`; const r = await ishchiMenOl(kid);
    if (r.ok) { setM(r.natija); setXato(null); void keshYoz(kalit, r.natija); }
    else { setXato(r.code); if (r.code !== 'PERMISSION_DENIED' && r.code !== 'KADR_BOGLANMAGAN') setM(await keshOqi<IshchiMen>(kalit)); else setM(null); }
    setYukl(false);
  }, [kid, uid]);
  useEffect(() => { void ol(); void xabarOl(); }, [ol, xabarOl]);

  const eslatma = m ? ishchiEslatmalari(m, (tur) => t(GUVOHNOMA(tur)?.uz ?? tur), t) : [];
  const kunlar = m ? oyKunlari(m) : []; const ishlagan = kunlar.filter((x) => x.holat === 'keldi').length;
  const bugunKun = m ? Number(m.bugun.slice(8)) : 0;
  const bosh = m ? (new Date(`${m.bugun.slice(0, 8)}01T00:00:00Z`).getUTCDay() + 6) % 7 : 0;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-3 pb-24 pt-3" data-testid="ishchi-bugun">
      <header><h1 className="m-0 text-[22px] font-bold text-text">{m?.ism ?? t('Mening ishim')}</h1>
        {m && <p className="m-0 text-[14px] text-text-dim">{[m.lavozim, ...m.obyektlar.map((o) => o.nom)].filter(Boolean).join(' · ')}</p>}</header>
      {yukl && !m && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>}
      {xato && <div role="status" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[15px] text-text">{t(darvozaXato(xato))}{xato !== 'KADR_BOGLANMAGAN' && <button type="button" className="fz-btn self-start" onClick={() => void ol()}>{t('Qayta urinish')}</button>}</div>}
      {n.kutmoqda > 0 && <div role="status" className="flex items-center gap-2 rounded-[var(--radius-md)] bg-surface-2 p-3 text-[14px] text-text"><CloudOff size={18} aria-hidden="true" />{t('Xabaringiz telefonda saqlandi, internet kelganda ketadi')}</div>}
      {n.rad.map((y) => <div key={y.id} role="alert" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--danger-soft)] p-3 text-[14px] text-text"><span>{t('Xabar qabul qilinmadi.')} {t(darvozaXato(y.xato ?? ''))}</span><button type="button" className="fz-btn" onClick={() => void n.ochir(y.id)}>{t('Olib tashlash')}</button></div>)}
      {m && <>
        <Blok nom={t('Sizdan kutilmoqda')}>
          {eslatma.length === 0 ? <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--ok-soft)] p-4 text-[16px] font-semibold text-text"><CheckCircle2 size={24} className="shrink-0 text-ok" aria-hidden="true" />{t('Hujjatlaringiz joyida, ishlayvering.')}</div>
            : <ul className="m-0 flex list-none flex-col gap-2 p-0">{eslatma.map((e) => <li key={e.matn} className={`flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-[15px] font-semibold text-text ${e.ogir ? 'bg-[var(--danger-soft)]' : 'bg-[var(--warn-soft)]'}`}><AlertTriangle size={20} className={`shrink-0 ${e.ogir ? 'text-danger' : 'text-warn'}`} aria-hidden="true" />{e.matn}</li>)}</ul>}
        </Blok>
        <Katta onClick={() => setXavf(true)} disabled={m.obyektlar.length === 0} className="!bg-[var(--danger-soft)]"><AlertTriangle size={24} className="text-danger" aria-hidden="true" />{t('Xavf ko‘rdim')}</Katta>
        {xabarlar && xabarlar.xavf.length > 0 && <Blok nom={t('Aytgan xavflarim')}><ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="ishchi-xavflar">{xabarlar.xavf.slice(0, 5).map((x) => (
          <li key={x.operationId} data-holat={x.holat} className="rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2"><span className="block text-[15px] text-text">{x.matn}</span>
            <span className={`flex items-center gap-1 text-[13px] ${x.holat === 'yangi' ? 'text-text-dim' : 'font-semibold text-ok'}`}>{x.holat !== 'yangi' && <Eye size={14} aria-hidden="true" />}{t(XABAR_HOLATI[x.holat])}</span>
            <span className="block text-[12px] text-text-mute">{[xabarVaqti(x.vaqt), x.kim, x.izoh].filter(Boolean).join(' · ')}</span></li>))}</ul></Blok>}
        {m.obyektlar.length === 0 && <p className="m-0 text-[13px] text-text-dim">{t('Siz hali obyektga biriktirilmagansiz: prorabga ayting.')}</p>}
        <Blok nom={t('Shu oy ishlagan kunlarim')} yon={<b className="num text-[22px] text-text">{ishlagan}</b>}>
          <div className="grid grid-cols-7 gap-1 rounded-[var(--radius-md)] border border-border bg-surface p-3" role="group" aria-label={t('Shu oy {n} kun ishlagansiz', { n: ishlagan })} data-testid="ishchi-oy">
            {Array.from({ length: bosh }, (_, i) => <span key={`b${i}`} />)}
            {kunlar.map((x) => { const sinf = `grid aspect-square max-h-14 place-items-center rounded-[var(--radius-sm)] text-[14px] ${RANG[x.holat]} ${x.kun === bugunKun ? 'outline outline-2 outline-accent' : ''}`;
              return x.holat === 'kelajak' || !xabarlar ? <span key={x.kun} className={sinf}>{x.kun}</span>
                : <button key={x.kun} type="button" className={sinf} aria-label={t('{kun}-kun: {holat}', { kun: x.kun, holat: t(KUN_NOMI[x.holat]) })} onClick={() => setKunTanla(x.kun)}>{x.kun}</button>; })}
          </div>
          <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-dim">{([['keldi', 'ishladim'], ['kelmadi', 'kelmadim'], ['nomalum', 'belgilanmagan']] as const).map(([h, nom]) => <span key={h} className="flex items-center gap-1"><span className={`inline-block h-3 w-3 rounded-sm ${RANG[h]}`} aria-hidden="true" />{t(nom)}</span>)}</p>
          <p className="m-0 text-[13px] text-text-dim">{xabarlar ? t('Kun noto‘g‘ri bo‘lsa, shu kunni bosing: prorabga xabar ketadi.') : t('Kun noto‘g‘ri bo‘lsa — shu bugun brigadir yoki prorabga ayting.')}</p>
          {xabarlar && xabarlar.kunlar.length > 0 && <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="ishchi-kun-xabarlari">{xabarlar.kunlar.slice(0, 5).map((x) => (
            <li key={x.operationId} data-holat={x.holat} className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-[14px] text-text"><b>{x.sana.slice(8)}.{x.sana.slice(5, 7)}</b> · {x.matn}
              <span className="block text-[13px] text-text-dim">{[t(KUN_JAVOBI[x.holat]), x.kim, x.javob].filter(Boolean).join(' · ')}</span></li>))}</ul>}
        </Blok>
        <Link to="/admin/hr?tab=men" className="flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-4 text-[16px] font-semibold text-text"><Wallet size={22} className="text-[var(--accent-text)]" aria-hidden="true" />{t('Oyligim')}</Link>
      </>}
      {kunTanla != null && m && <KunOynasi kun={kunTanla} holat={kunlar.find((x) => x.kun === kunTanla)!} yop={() => setKunTanla(null)}
        yoz={async (matn) => { await n.kunXato(`${m.bugun.slice(0, 8)}${String(kunTanla).padStart(2, '0')}`, matn); setKunTanla(null); toast(t('Prorabga xabar ketadi. Javobi shu yerda ko‘rinadi.'), 'ok'); }} />}
      {xavf && m && kid != null && <XavfOynasi kid={kid} m={m} yop={() => setXavf(false)} yoz={async (oid, matn, foto) => { await n.yoz(oid, { tur: 'hodisa', matn }, foto); setXavf(false); toast(t('Rahmat! Prorab va xavfsizlik xodimiga xabar ketadi'), 'ok'); }} />}
    </div>
  );
}

const KUN_NOMI: Readonly<Record<KunHolati, string>> = { keldi: 'ishladim', kelmadi: 'kelmadim', uzrli: 'uzrli', nomalum: 'belgilanmagan', kelajak: 'belgilanmagan' };
/** «Bu kun noto'g'ri»: ishchi tabelni o'zi o'zgartirmaydi, faqat aytadi. */
function KunOynasi({ kun, holat, yop, yoz }: { kun: number; holat: { holat: KunHolati; soat: number | null }; yop: () => void; yoz: (matn: string) => void }) {
  const [matn, setMatn] = useState(''); const [band, setBand] = useState(false);
  const yubor = (x: string) => { setBand(true); yoz(x); };
  return <ModalOyna sarlavha="Bu kun noto‘g‘ri yozilganmi?" yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="ishchi-kun">
    <p className="m-0 text-[16px] text-text">{t('{kun}-kun: {holat}', { kun, holat: t(KUN_NOMI[holat.holat]) })}{holat.soat != null && ` · ${t('{n} soat', { n: holat.soat })}`}</p>
    {holat.holat !== 'keldi' && <Katta asosiy disabled={band} onClick={() => yubor(t('Men bu kuni ishlaganman'))}>{t('Men bu kuni ishlaganman')}</Katta>}
    {holat.holat === 'keldi' && <Katta disabled={band} onClick={() => yubor(t('Men bu kuni ishlamaganman'))}>{t('Men bu kuni ishlamaganman')}</Katta>}
    <textarea rows={2} value={matn} maxLength={300} onChange={(e) => setMatn(e.target.value)} aria-label={t('Boshqacha bo‘lsa yozing')} placeholder={t('Boshqacha bo‘lsa yozing, masalan: 8 emas, 10 soat')} className="input w-full p-3 text-[16px]" />
    <Katta disabled={band || matn.trim().length < 2} onClick={() => yubor(matn.trim())}>{t('Prorabga yuborish')}</Katta>
  </div></ModalOyna>;
}

function XavfOynasi({ kid, m, yop, yoz }: { kid: number; m: IshchiMen; yop: () => void; yoz: XavfYozish }) {
  const [matn, setMatn] = useState(''); const [foto, setFoto] = useState<Foto | null>(null); const [band, setBand] = useState(false);
  const [oid, setOid] = useState(m.obyektlar.length === 1 ? m.obyektlar[0].id : 0);
  return <ModalOyna sarlavha="Xavf ko‘rdim" yop={yop} kenglik={460}><div className="flex flex-col gap-3" data-testid="ishchi-xavf">
    {m.obyektlar.length > 1 && <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Qayerda')}>{m.obyektlar.map((o) => <button key={o.id} type="button" role="radio" aria-checked={oid === o.id} onClick={() => setOid(o.id)} className={`min-h-11 rounded-full border px-4 text-[15px] ${oid === o.id ? 'border-accent bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'border-border bg-surface text-text'}`}>{o.nom}</button>)}</div>}
    <FotoTugma kompaniyaId={kid} foto={foto} onFoto={setFoto} />
    <textarea rows={3} value={matn} onChange={(e) => setMatn(e.target.value)} aria-label={t('Qayerda, nima xavfli?')} placeholder={t('Qayerda, nima xavfli?')} className="input w-full p-3 text-[16px]" />
    <p className="m-0 text-[13px] text-text-dim">{t('Ismingizni faqat mehnat muhofazasi muhandisi va rahbariyat ko‘radi.')}</p>
    <Katta asosiy disabled={band || !oid || matn.trim().length < 2} onClick={() => { setBand(true); void yoz(oid, matn.trim(), foto); }}>{t('Xabar berish')}</Katta>
  </div></ModalOyna>;
}
