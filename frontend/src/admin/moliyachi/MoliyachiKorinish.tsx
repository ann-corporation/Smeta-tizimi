/**
 * MoliyachiKorinish.tsx — /admin/zakazchik ichida (ZakazchikKabinet: hamma aloqasi bank/investor/sug'urta bo'lgan kompaniyaga). Bank, investor va sug'urta ko'zi bilan: kim obyekt ochgan va har obyektda shartnoma, bajarilish,
 * F-2, F-3, to'lov, muddat va oxirgi fotolar. FAQAT O'QISH — yozadigan tugma yo'q. Yangi hisob yo'q: summalar serverdan (QQS bilan),
 * foiz — buyurtmachi ekranidagi `bajarilishFoizi`. Uch holat farqlanadi: rahbar ochmagan (`ruxsat`), noma'lum («—»), yo'q (soni 0).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { moliyachiOl, type MoliyachiKorinish as Malumot, type MoliyachiObyekt, type MoliyachiRol, type MoliyachiRuxsat } from '../../api/t2-moliyachi';
import { qolganKun } from '../../api/t2-shartnoma-muddat';
import { t } from '../../i18n/til';
import { fotoUrl } from '../../lib/foto-dalil';
import { raqamTozala } from '../../lib/raqam-belgi';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { YuklashXatosi } from '../zakazchik/YuklashXatosi';
import { bajarilishFoizi, foizMatni } from '../zakazchik/obyekt-portali-yordam';
import { Bolim } from '../zakazchik/tomon-ui';
import { oyMatn, pul } from '../zakazchik/tomon-yordam';

const ROL_NOMI: Record<MoliyachiRol, string> = { bank: 'Bank', investor: 'Investor', sugurta: 'Sug‘urta' };

/** Bitta ko'rsatkich: ochilmagan bo'lsa qiymat o'rniga shuni aytadi (bo'sh joy ham, 0 ham emas). */
function Korsatkich({ nom, kalit, ruxsat, children }: { nom: string; kalit: keyof MoliyachiRuxsat; ruxsat: MoliyachiRuxsat | undefined; children: ReactNode }) {
  const ochiq = ruxsat?.[kalit] === true;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-dim">{t(nom)}</dt>
      <dd className="m-0 text-[13px]" data-testid={ochiq ? undefined : 'ochilmagan'}>{ochiq ? children : <span className="text-text-mute">{t('Rahbar ochmagan')}</span>}</dd>
    </div>
  );
}

const Summa = ({ v }: { v: number | null | undefined }) => <span className="block text-[15px] font-semibold tabular-nums">{pul(v)}</span>;
const Izoh = ({ children }: { children: ReactNode }) => <span className="block text-[11px] text-text-mute">{children}</span>;

function Fotolar({ o }: { o: MoliyachiObyekt }) {
  const [buzuq, setBuzuq] = useState<ReadonlySet<number>>(new Set());
  if (!o.foto) return <>—</>;
  if (o.foto.soni === 0) return <>{t('Hali foto yo‘q')}</>;
  const royxat = o.foto.hujjatlar.map((id) => ({ url: `${fotoUrl(id)}&korish=1`, nom: '', kalit: `doc:${id}` }));
  return (
    <>
      <span className="flex flex-wrap gap-2">{o.foto.hujjatlar.map((id, i) => (buzuq.has(id) ? null : (
        <KorishHavola key={id} url={royxat[i].url} kalit={royxat[i].kalit} royxat={royxat} target="_blank" rel="noreferrer" aria-label={t('Fotoni ochish')}>
          <img src={fotoUrl(id)} alt={t('Obyekt fotosi')} loading="lazy" decoding="async" className="h-20 w-20 rounded border border-border object-cover" onError={() => setBuzuq((s) => new Set(s).add(id))} />
        </KorishHavola>)))}</span>
      <Izoh>{t('{n} ta foto', { n: o.foto.soni })}{o.foto.oxirgi_sana ? ` · ${t('oxirgisi')}: ${sanaKorinish(o.foto.oxirgi_sana)}` : ''}</Izoh>
    </>
  );
}

function ObyektKartasi({ o }: { o: MoliyachiObyekt }) {
  const r = o.ruxsat;
  // Buyurtmachi ekranidagi «yo'l rasmi» bilan bir xil asos: fakt va to'lov / shartnoma, uchalasi QQS bilan.
  const bajarildi = bajarilishFoizi(o.fakt?.qqs_bilan, o.shartnoma_summa);
  const tolandi = bajarilishFoizi(o.tolangan?.summa, o.shartnoma_summa);
  const qolgan = qolganKun(o.muddat?.qolgan_kun);
  return (
    <section className="fz-card space-y-3 p-4" aria-label={o.obyekt_nom} data-testid={`moliyachi-obyekt-${o.obyekt_id}`}>
      <header><h3 className="text-[15px] font-semibold">{o.obyekt_nom}</h3><p className="m-0 text-xs text-text-dim">{o.qarshi_nom}</p></header>
      <dl className="m-0 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Korsatkich nom="Shartnoma" kalit="shartnoma_xulosa" ruxsat={r}><Summa v={o.shartnoma_summa} /><Izoh>№ {o.shartnoma_raqam ? raqamTozala(o.shartnoma_raqam) : '—'}</Izoh></Korsatkich>
        <Korsatkich nom="Bajarilgan ish (pudratchi hisoboti)" kalit="fakt" ruxsat={r}>
          <span className="block text-[15px] font-semibold tabular-nums" data-testid="bajarilish">{bajarildi == null ? '—' : `${foizMatni(bajarildi)}%`}</span>
          <span className={`fz-meter ${bajarildi != null && bajarildi > 100 ? 'fz-meter--over' : ''}`} aria-hidden="true"><span className="fz-meter__t"><i className="fz-meter__shu" style={{ width: `${Math.min(100, Math.max(0, bajarildi ?? 0))}%` }} /></span></span>
          <Izoh>{pul(o.fakt?.qqs_bilan)} · {r?.shartnoma_xulosa ? t('shartnoma summasiga nisbatan') : t('foiz uchun shartnoma ham ochilishi kerak')}</Izoh>
          {!!o.fakt?.narxsiz_soni && <span className="block text-[11px] text-warn">{t('narxsiz qator: {n} ta', { n: o.fakt.narxsiz_soni })}</span>}
        </Korsatkich>
        <Korsatkich nom="F-2 (bajarilgan ishlar akti)" kalit="f2" ruxsat={r}><Summa v={o.f2?.qqs_bilan} />{o.f2 && <Izoh>{o.f2.soni} {t('ta akt')}{o.f2.oxirgi_oy ? ` · ${t('oxirgisi')}: ${oyMatn(o.f2.oxirgi_oy)}` : ''}</Izoh>}</Korsatkich>
        <Korsatkich nom="F-3 (to‘lovga taqdim etilgan)" kalit="tolov_holati" ruxsat={r}><Summa v={o.f3?.summa} />{o.f3 && <Izoh>{t('shartnoma bo‘yicha')} · {t('{n} ta hujjat', { n: o.f3.soni })}{o.f3.oxirgi_sana ? ` · ${t('oxirgisi')}: ${sanaKorinish(o.f3.oxirgi_sana)}` : ''}</Izoh>}</Korsatkich>
        <Korsatkich nom="To‘langan" kalit="tolov_holati" ruxsat={r}><Summa v={o.tolangan?.summa} />
          {o.tolangan && <Izoh>{t('shartnoma bo‘yicha')} · {t('{n} ta to‘lov', { n: o.tolangan.soni })}{o.tolangan.oxirgi_sana ? ` · ${t('oxirgisi')}: ${sanaKorinish(o.tolangan.oxirgi_sana)}` : ''}{tolandi != null ? ` · ${t('shartnomaning {f}%', { f: foizMatni(tolandi) })}` : ''}</Izoh>}</Korsatkich>
        <Korsatkich nom="Ish muddati" kalit="shartnoma_xulosa" ruxsat={r}>
          {!o.muddat ? '—' : !o.muddat.tugash ? t('Tugash sanasi kiritilmagan') : <>
            <span className="block text-[15px] font-semibold tabular-nums">{sanaKorinish(o.muddat.tugash)}</span>
            {qolgan && <span className={`block text-[11px] ${qolgan.holat === 'kechikkan' ? 'text-danger' : 'text-text-mute'}`}>{qolgan.matn}</span>}</>}
        </Korsatkich>
        <div className="sm:col-span-2 lg:col-span-3"><Korsatkich nom="Oxirgi fotolar" kalit="foto" ruxsat={r}><Fotolar o={o} /></Korsatkich></div>
      </dl>
    </section>
  );
}

/** `faqat` - bosh ekranda bitta obyekt bosilganda: shu obyekt kartasining o'zi (sarlavha va kompaniyalar ro'yxatisiz). */
export default function MoliyachiKorinish({ faqat }: { faqat?: { aloqaId: number; obyektId: number } } = {}) {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const [d, setD] = useState<Malumot | null>(null);
  const [xato, setXato] = useState('');
  const [yoqilmagan, setYoqilmagan] = useState(false);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    setD(null); setXato(''); setYoqilmagan(false);
    if (!kompaniyaId) return;
    let bekor = false;
    void moliyachiOl(kompaniyaId).then((r) => { if (bekor) return; if (r.ok) setD(r.natija); else if (r.code === 'FUNKSIYA_YOQ') setYoqilmagan(true); else setXato(r.error); });
    return () => { bekor = true; };
  }, [kompaniyaId, urinish]);

  if (!kompaniyaId) return <KompaniyaKerak nima="Bank va investor ko‘rinishi" />;
  const obyektlar = (d?.obyektlar ?? []).filter((o) => !faqat || (o.aloqa_id === faqat.aloqaId && o.obyekt_id === faqat.obyektId));
  const ichki = (
      <div className="space-y-4">
        {xato && <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />}
        {yoqilmagan && <p className="fz-note" data-testid="moliyachi-yoqilmagan">{t('Bu ko‘rinish hali yoqilmagan: server yangilanishi kutilmoqda.')}</p>}
        {!d && !xato && !yoqilmagan && <div className="skel h-40 rounded-xl" role="status" aria-label={t('Yuklanmoqda…')} />}
        {d && d.aloqalar.length === 0 && (
          <Bolim sarlavha="Hali hech kim obyekt ochmagan">
            <p className="text-[13px] text-text-dim" data-testid="moliyachi-bosh">{t('Bu sahifa bank, investor va sug‘urta uchun. Quruvchi kompaniya sizni shu rolda taklif qiladi, siz taklifni qabul qilasiz, keyin uning rahbari obyektlarni birma-bir ochadi.')}</p>
            <Link to="/admin/kontragentlar?tab=aloqa" className="mt-2 inline-block text-sm text-accent underline">{t('Aloqalarga o‘tish')}</Link>
          </Bolim>
        )}
        {d && d.aloqalar.length > 0 && <>
          {!d.pul_korinadi && <p className="fz-note" data-testid="moliyachi-pulsiz">{t('Sizning lavozimingizda pul ko‘rish huquqi yo‘q, shuning uchun summa va foizlar «—» bilan yopilgan: kompaniyangiz rahbaridan so‘rang.')}</p>}
          {!faqat && <Bolim sarlavha="Sizga obyekt ochgan kompaniyalar" amal={<span className="text-xs text-text-dim">{t('Bugungi sana')}: {sanaKorinish(d.sana)}</span>}>
            <ul className="divide-y divide-border">{d.aloqalar.map((a) => (
              <li key={a.aloqa_id} className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]" data-testid={`moliyachi-aloqa-${a.aloqa_id}`}>
                <b>{a.qarshi_nom}</b><span className="fz-chip">{t('Siz')}: {t(ROL_NOMI[a.rol] ?? a.rol)}</span>
                <span className="text-text-dim">{a.obyekt_soni > 0 ? t('{n} ta obyekt ochilgan', { n: a.obyekt_soni }) : t('Rahbar hali obyekt ochmagan')}</span>
              </li>))}</ul>
          </Bolim>}
          {obyektlar.map((o) => <ObyektKartasi key={`${o.aloqa_id}-${o.obyekt_id}`} o={o} />)}
          {obyektlar.length > 0 && <p className="text-[11px] text-text-mute">{t('Hamma summa so‘mda, QQS bilan. «—» — noma’lum (nol emas). «Rahbar ochmagan» — kompaniya rahbari bu ko‘rsatkichni sizga ochmagan; uni o‘sha rahbardan so‘rang.')}</p>}
        </>}
      </div>
  );
  return faqat ? ichki : (
    <Sahifa sarlavha="Bank va investor ko‘rinishi" tavsif="Sizga ochilgan obyektlar: shartnoma, bajarilish, aktlar, to‘lovlar va fotolar. Faqat ko‘rish">{ichki}</Sahifa>
  );
}
