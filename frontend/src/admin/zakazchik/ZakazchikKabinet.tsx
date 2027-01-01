/**
 * ZakazchikKabinet.tsx — /admin/zakazchik. Buyurtmachi (zakazchik) ko'zi bilan: ulangan pudratchilar, ularning
 * FAQAT SIZGA OCHILGAN obyektlari (grant), tasdiqlangan F2 jami, shartnoma va kutayotgan hujjatlar.
 * Raqamlar server tomonda grant bo'yicha qirqiladi — ruxsat berilmagan ko'rsatkich bu yerga kelmaydi.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { aloqalarOl, taqdimlarOl, zakazchikObyektlarOl, type Aloqa, type TaqdimQisqa, type ZakazchikObyekt } from '../../api/t2-tomon';
import { moliyachiRolimi } from '../../api/t2-moliyachi';
import { t } from '../../i18n/til';
import { Bolim, HolatBelgi } from './tomon-ui';
import NazoratTayinlash from './NazoratTayinlash';
import MoliyachiKorinish from '../moliyachi/MoliyachiKorinish';
import BugunBolimi from './BugunBolimi';
import F2Bayroqlar from './F2Bayroqlar';
import { inp, oyMatn, pul, rolMatni, sana } from './tomon-yordam';
import { pulHuquqiYoq } from './pul-yopiq';
import { YuklashXatosi } from './YuklashXatosi';
import { bajarilishFoizi, foizMatni } from './obyekt-portali-yordam';
import { raqamTozala } from '../../lib/raqam-belgi';

/** qiymat === null — manba hali javob bermadi: «0» EMAS, yuklanish belgisi (NULL ≠ 0). */
function Kartochka({ nom, qiymat, izoh, rang }: { nom: string; qiymat: string | null; izoh?: string; rang?: string }) {
  const yuklanmoqda = qiymat === null;
  return (
    <div className="fz-kpi" aria-busy={yuklanmoqda}>
      <span className="fz-kpi__label">{rang && <i style={{ background: rang }} />}{t(nom)}</span>
      {yuklanmoqda ? <span className="fz-kpi__value skel inline-block h-7 w-16 rounded" role="status" aria-label={t('Yuklanmoqda…')} data-testid="kpi-yuklanmoqda" /> : <span className="fz-kpi__value">{qiymat}</span>}
      {izoh && <span className="fz-kpi__sub">{t(izoh)}</span>}
    </div>
  );
}

/** Qaror kutayotgan hujjat qatori: bir bosishda hujjat qaror sahifasida ochiladi (qabul / tuzatish / rad shu yerda). */
function KutayotganQator({ x }: { x: TaqdimQisqa }) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]">
      <Link to={`/admin/taqdimlar?id=${x.id}`} className="font-semibold text-text hover:underline">{x.nom}</Link>
      <span className="text-text-dim">{x.qarshi_nom} · {x.obyekt_nom ?? '—'} · {oyMatn(x.oy)}</span>
      <HolatBelgi holat={x.holat} turi="taqdim" />
      <span className="ml-auto text-xs text-text-dim">{sana(x.taqdim_vaqti)}</span>
      <Link to={`/admin/taqdimlar?id=${x.id}`} className="fz-btn fz-btn--sm fz-btn--primary" data-testid="qaror-chiqarish">{t('Qaror chiqarish')}</Link>
    </li>
  );
}

/** Obyekt bajarilishi: sertifikatlangan F2 / shartnoma (QQSsiz) — chiziq; ma'lum bo'lmasa «—» (0 emas). */
function Bajarilish({ o }: { o: ZakazchikObyekt }) {
  // Ro'yxat paketida ustamali jami bo'lmasa — «—» (ustamasizdan foiz hisoblanmaydi); foiz obyekt sahifasida.
  const foiz = bajarilishFoizi(o.f2?.ustama_jami?.ustamali, o.shartnoma?.summa_bez_nds);
  if (foiz == null) return <span className="text-text-mute" title={t('F2 (ustamali, QQSsiz) / shartnoma (QQSsiz)')}>—</span>;
  return (
    <span className={`fz-meter ${foiz > 100 ? 'fz-meter--over' : ''}`} title={t('F2 (ustamali, QQSsiz) / shartnoma (QQSsiz)')}>
      <span className="fz-meter__t"><i className="fz-meter__shu" style={{ width: `${Math.min(foiz, 100)}%` }} /></span>
      <span className="fz-meter__f">{foizMatni(foiz)}%</span>
    </span>
  );
}

export default function ZakazchikKabinet() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  // null = hali kelmagan (NULL ≠ 0): har manba mustaqil — qaysi biri tez kelsa, shu darrov ko'rinadi.
  const [aloqalar, setAloqalar] = useState<Aloqa[] | null>(null);
  const [obyektlar, setObyektlar] = useState<ZakazchikObyekt[] | null>(null);
  const [kelgan, setKelgan] = useState<TaqdimQisqa[] | null>(null);
  const [xato, setXato] = useState('');
  const [urinish, setUrinish] = useState(0);
  const [qidiruv, setQidiruv] = useState('');

  useEffect(() => {
    // Kompaniya almashganda eski kompaniya raqamlari ko'rinib qolmasin.
    setAloqalar(null); setObyektlar(null); setKelgan(null); setXato('');
    if (!kompaniyaId) return;
    let bekor = false;
    const xatoQo = (e: string) => { if (!bekor) setXato((x) => x || e); };
    void aloqalarOl(kompaniyaId).then((r) => { if (bekor) return; if (r.ok) setAloqalar(r.natija); else xatoQo(r.error); });
    void zakazchikObyektlarOl(kompaniyaId).then((r) => { if (bekor) return; if (r.ok) setObyektlar(r.natija); else xatoQo(r.error); });
    void taqdimlarOl(kompaniyaId, { yonalish: 'kelgan' }).then((r) => { if (bekor) return; if (r.ok) setKelgan(r.natija); else xatoQo(r.error); });
    return () => { bekor = true; };
  }, [kompaniyaId, urinish]);

  const faol = useMemo(() => (aloqalar ? aloqalar.filter((a) => a.holat === 'faol') : null), [aloqalar]);
  const kutayotgan = useMemo(() => (kelgan ? kelgan.filter((x) => x.holat === 'yuborilgan' || x.holat === 'ko_rilmoqda') : null), [kelgan]);
  const f2Jami = useMemo(() => (obyektlar ? obyektlar.reduce((s, o) => s + (o.f2?.jami ?? 0), 0) : null), [obyektlar]);
  // Server F2 jamini bermasa (buyurtmachi/nazoratdan ustamasiz yashirin) — karta va ustun chizilmaydi; 0 emas.
  const f2JamiYashirin = !!obyektlar?.some((o) => o.f2 != null && o.f2.jami == null) || (pulHuquqiYoq(joriy?.permissions) && !obyektlar?.some((o) => o.f2?.jami != null));
  const guruhlar = useMemo(() => {
    const m = new Map<number, { nom: string; rol: string; obyektlar: ZakazchikObyekt[] }>();
    const q = qidiruv.trim().toLowerCase();
    for (const o of obyektlar ?? []) {
      if (q && !`${o.obyekt_nom} ${o.shartnoma?.raqam ?? ''} ${o.qarshi_nom}`.toLowerCase().includes(q)) continue; const g = m.get(o.qarshi_kompaniya_id) ?? { nom: o.qarshi_nom, rol: o.qarshi_rol, obyektlar: [] }; g.obyektlar.push(o); m.set(o.qarshi_kompaniya_id, g); }
    return [...m.entries()];
  }, [obyektlar, qidiruv]);
  // Manba yiqilgan bo'lsa «—» (noma'lum), skelet yoki 0 emas.
  const nomalum = xato ? '—' : null;
  if (!kompaniyaId) return <KompaniyaKerak nima="Buyurtmachi kabineti" />;
  // Bank, investor, sug'urta: qaror ham, to'lov xabari ham yo'q — o'z ko'rinishi bor.
  const faqatMoliyachi = Boolean(faol?.length) && (faol ?? []).every((a) => moliyachiRolimi(a.men_rol));
  if (faqatMoliyachi) return <MoliyachiKorinish />;
  return (
    <Sahifa sarlavha="Buyurtmachi kabineti" tavsif="Ulangan pudratchilar, ularning sizga ochilgan obyektlari, sertifikatlangan ishlar va qaror kutayotgan hujjatlar">
      <div className="space-y-4">
        {xato && <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />}
        <BugunBolimi kompaniyaId={kompaniyaId} kompaniyaNomi={joriy?.nom ?? ''} />
        <NazoratTayinlash kompaniyaId={kompaniyaId} />
        <section className="fz-card fz-kpis p-4" aria-label={t('Kabinet ko‘rsatkichlari')}>
          <Kartochka nom="Faol aloqalar" qiymat={faol ? String(faol.length) : nomalum} rang="var(--ok)" />
          <Kartochka nom="Ko‘rinadigan obyektlar" qiymat={obyektlar ? String(obyektlar.length) : nomalum} />
          {!f2JamiYashirin && <Kartochka nom="F2 jami — ustamasiz, QQSsiz" qiymat={f2Jami == null ? nomalum : pul(f2Jami)} izoh="pudratchi tasdiqlagan (sizning qabulingiz emas); sizga ochilgan obyektlar" rang="var(--info)" />}
          <Kartochka nom="Qaror kutayotgan hujjat" qiymat={kutayotgan ? String(kutayotgan.length) : nomalum} rang={kutayotgan && kutayotgan.length ? 'var(--warn)' : undefined} />
        </section>

        {kutayotgan && kutayotgan.length > 0 && (
          <Bolim sarlavha="Qaror kutayotgan hujjatlar" amal={<Link to="/admin/taqdimlar" className="text-xs text-accent underline">{t('Hammasi')}</Link>}>
            <ul className="divide-y divide-border">{kutayotgan.slice(0, 6).map((x) => <KutayotganQator key={x.id} x={x} />)}</ul>
          </Bolim>
        )}
        {kutayotgan && kutayotgan.length > 0 && <F2Bayroqlar kompaniyaId={kompaniyaId} taqdimlar={kutayotgan} />}

        {faol && faol.length === 0 && joriy?.rol === 'buyurtmachi' && (
          /* Pudratchining ish joyiga «buyurtmachi» lavozimi bilan qo'shilgan odam: unga INN/aloqa emas, shu ish joyining obyektlari kerak. */
          <Bolim sarlavha="Boshlash">
            <p className="text-[13px] text-text-dim">{t('Siz shu kompaniyaga a’zo sifatida qo‘shilgansiz. Uning obyektlari, F-2 va hujjatlarini «Obyektlar» sahifasida ko‘rasiz.')}</p>
            <Link to="/admin/obyektlar" className="mt-2 inline-block text-sm text-accent underline">{t('Obyektlarni ko‘rish')}</Link>
          </Bolim>
        )}
        {faol && faol.length === 0 && joriy?.rol !== 'buyurtmachi' && (
          <Bolim sarlavha="Boshlash">
            <p className="text-[13px] text-text-dim">{t('Hali pudratchi ulanmagan. Pudratchingizning INN sini kiriting yoki u yuborgan taklif kodini qabul qiling.')}</p>
            <Link to="/admin/kontragentlar?tab=aloqa" className="mt-2 inline-block text-sm text-accent underline">{t('Aloqalarga o‘tish')}</Link>
          </Bolim>
        )}
        {faol && faol.length > 0 && obyektlar && obyektlar.length === 0 && (
          <Bolim sarlavha="Obyektlar"><p className="text-sm text-text-dim">{t('Pudratchilaringiz hali sizga obyekt ochmagan. Ular “Tomonlar aloqasi” sahifasidan ruxsat berishlari kerak.')}</p></Bolim>
        )}

        {obyektlar && obyektlar.length > 0 && (
          <label className="block text-xs text-text-dim">{t('Obyekt yoki shartnoma raqami bo‘yicha qidirish')}
            <input type="search" className={`${inp} mt-1 block w-full max-w-md`} value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} /></label>
        )}
        {obyektlar && obyektlar.length > 0 && guruhlar.length === 0 && <p className="text-[13px] text-text-mute" role="status">{t('«{q}» bo‘yicha topilmadi', { q: qidiruv.trim() })}</p>}

        {guruhlar.map(([id, g]) => (
          <Bolim key={id} sarlavha={`${g.nom} — ${rolMatni(g.rol)}`}>
            <div className="fz-table-wrap"><table className="fz-table min-w-[820px]">
              <thead><tr><th>{t('Obyekt')}</th><th>{t('Shartnoma')}</th><th className="fz-c-num">{t('Shartnoma summasi (QQS bilan)')}</th>
                <th className="fz-c-num">{f2JamiYashirin ? t('F2: soni') : t('F2: soni / jami (ustamasiz, QQSsiz)')}</th><th style={{ minWidth: 140 }}>{t('Bajarilish')}</th><th>{t('Oxirgi F2 oyi')}</th><th className="fz-c-num">{t('Kutayotgan')}</th></tr></thead>
              <tbody>{g.obyektlar.map((o) => (
                <tr key={o.obyekt_id}>
                  <td className="font-medium"><Link to={`/admin/zakazchik/obyekt/${o.aloqa_id}/${o.obyekt_id}`} className="text-accent underline">{o.obyekt_nom}</Link></td>
                  <td>{o.shartnoma ? `№ ${raqamTozala(o.shartnoma.raqam)}` : <span className="text-text-mute">{t('ochilmagan')}</span>}</td>
                  <td className="fz-c-num">{o.shartnoma ? pul(o.shartnoma.jami_nds_bilan) : '—'}</td>
                  <td className="fz-c-num">{o.f2 ? f2JamiYashirin ? o.f2.soni : `${o.f2.soni} / ${pul(o.f2.jami)}` : <span className="text-text-mute">{t('ochilmagan')}</span>}</td>
                  <td><Bajarilish o={o} /></td>
                  <td>{o.f2 ? oyMatn(o.f2.oxirgi_oy) : '—'}</td>
                  <td className="fz-c-num">{o.kutayotgan_taqdim ? <span className="fz-chip fz-chip--warn">{o.kutayotgan_taqdim}</span> : ''}</td>
                </tr>))}</tbody>
            </table></div>
          </Bolim>
        ))}
      </div>
    </Sahifa>
  );
}
