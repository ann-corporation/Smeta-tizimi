/**
 * TopshirishKorinish.tsx — «Ijro reestri va topshirish» (/admin/maydon?tab=topshirish): obyektning barcha ijro hujjatlari
 * topshirish papkasi tartibida, smeta bo'yicha qoplanish rasmi, yetishmayotganlar, bog'lanmaganlar va to'plam yig'ish.
 * Manbalar — mavjud o'qishlar (api/t2-ijro-toplam); yangi kiritish yo'q, faqat mavjud bog'lash amallari. Pul yo'q.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Eye } from 'lucide-react';
import { t } from '../../i18n/til';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useFaqatOqish } from '../../umumiy/kontekst/FaqatOqish';
import { havolaBandlari, nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';
import { useKoruvchi } from '../../umumiy/koruvchi/useKoruvchi';
import { toast } from '../../umumiy/ui/Toast';
import { ijroToplamOl, jurnalTitulOl, type ToplamManba } from '../../api/t2-ijro-toplam';
import { aktgaBogla, bogYozuvlari } from '../../api/t2-aosr-hajm';
import { ishJurnaliManbalari } from '../../api/t2-ish-jurnali';
import { jurnalYasovchilar, type JurnalYasovchi } from '../../lib/ijro-toplam/jurnal';
import { aktKamchiliklari } from '../../lib/ijro-toplam/akt-kamchilik';
import { aktHajmlari, faolIshQatorlari } from '../../lib/akt-hajm';
import { AktHajmQator } from './AktHajmQator';
import type { AosrCoverage } from '../../api/t2-aosr';
import { sbLabProtokolBogSaqla } from '../../api/t2-ijro';
import { faylBaytlari } from '../../api/t2-fayl';
import { obyektImzochilarOl } from '../../api/obyekt-imzochi';
import { obyektZakazchikNomi } from '../../lib/pto-markazi/obyekt-zakazchik';
import { bugunToshkent } from '../../lib/aosr-sana';
import { qoralamaSababi } from '../../lib/aosr-hayot';
import { razdelAvlodlari, razdelXaritasi } from '../../lib/razdel-xaritasi';
import { ijroXaritasi } from '../../lib/quruvchi/sifat';
import { BELGI_NOM, BOLIMLAR, HOLAT_NOM, oqilmaganlar, reestrSuz, reestrYig, yetishmasMatni, yozuvRazdellari, type BolimKod, type Holat, type Yozuv } from '../../lib/ijro-toplam/toplam';
import { boglanmaganlar, hajmMatni, qamrovHisobi, type Qamrov, type QamrovIsh } from '../../lib/ijro-toplam/qamrov';
import {
  primechanie, raqamSana, reestrPdf, reestrXlsx, reestrgaKiradi, toplamZip, zipReja, titulQatorlari, AKTSIZ_SARLAVHA, REESTR_SARLAVHA, REESTR_USTUNLARI, TOKEN_KALITI, TOKEN_YOQ_SABAB, type ReestrSarlavha,
} from '../../lib/ijro-toplam/hujjat';
import { ishQamrovi } from '../../lib/aosr-resurs';

const inp = 'mt-1 block min-h-[40px] w-full rounded border border-border bg-transparent px-2 text-[14px]';
const RANG: Record<Holat, string> = { bor: 'text-ok border-ok', imzolanmagan: 'text-warn border-warn', yoq: 'text-danger border-danger' };
const sanaKorin = (s: string | null) => (s ? s.split('-').reverse().join('.') : '—');
const faylUrl = (id: number) => '/api/hujjat-ol?id=' + id;

/** Yozuv bor, lekin topshirishga yaramaydi (natija mos emas yoki fayl yo'q) — yashil «bor» ko'rsatilmaydi. */
const shubha = (y: Yozuv): string | null => (y.holat !== 'bor' ? null : y.belgilar.includes('mos_emas') ? 'mos emas' : y.belgilar.includes('fayl_yoq') || (y.bolim === 'lab' && !y.fayllar.length) ? 'fayl yo‘q' : null);

/** Bir qarashda: qoplangan ulush chizig'i. */
function Chiziq({ qism, jami }: { qism: number; jami: number }) {
  const f = jami ? Math.round((qism / jami) * 100) : 0;
  return (
    <span className="block h-2.5 w-full overflow-hidden rounded bg-danger/40" role="img" aria-label={t('{n} ta ishdan {m} tasi hujjat bilan qoplangan', { n: jami, m: qism })}>
      <span className="block h-full bg-ok" style={{ width: `${f}%` }} />
    </span>
  );
}

export function TopshirishKorinish({ kompaniyaId, obyektId, obyektNom, pudratchi, tayyor }: {
  kompaniyaId: number; obyektId: number; obyektNom: string; pudratchi?: string | null; tayyor?: ToplamManba;
}) {
  const [data, setData] = useState<ToplamManba | null>(tayyor ?? null);
  const [xato, setXato] = useState<string | null>(null);
  const [razdelId, setRazdelId] = useState<number | null>(null);
  const [dan, setDan] = useState('');
  const [gacha, setGacha] = useState('');
  const [hammaYetishmas, setHammaYetishmas] = useState(false);
  const [boglash, setBoglash] = useState<string | null>(null);
  const [paketOchiq, setPaketOchiq] = useState(false);
  const joriy = useRef(0);
  const faqatOqish = useFaqatOqish();
  const yozaOladi = useRuxsat('document.write') && !faqatOqish;
  const koruvchi = useKoruvchi();
  const { bog, menyu } = useKontekstMenyu();

  const yukla = useCallback(() => {
    if (tayyor) return;
    const id = ++joriy.current; setXato(null);
    ijroToplamOl(kompaniyaId, obyektId).then((d) => { if (joriy.current === id) setData(d); },
      (e: unknown) => { if (joriy.current === id) setXato(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); });
  }, [kompaniyaId, obyektId, tayyor]);
  useEffect(() => { if (!tayyor) setData(null); setRazdelId(null); setBoglash(null); yukla(); }, [yukla, tayyor]);

  const hisob = useMemo(() => {
    if (!data) return null;
    const m = data.manbalar;
    const razdel = razdelXaritasi(data.meta);
    const faolIshlar = faolIshQatorlari(data.meta);
    const ishlar = data.qamrov.ok ? ishQamrovi(data.qamrov.q, data.meta).map((c) => ({ ...c, fakt_hajm: Number(c.fakt_hajm), yashirin: !!c.yashirin, akt_bor: !!c.akt_bor })) : [];
    const aktHajm = data.aosrHajm && data.qamrov.ok && m.aosr.ok ? aktHajmlari({
      aktlar: m.aosr.q.map((a) => ({ id: a.id, holat: a.holat, tur: a.tur, qoralama: !!qoralamaSababi(a) })), bog: m.aosrBog, hajm: data.aosrHajm, eski: data.eskiHajm, qamrov: ishlar, faolIshlar: new Set(faolIshlar.keys()),
    }) : null;
    const yozuvlar = reestrYig(m, aktKamchiliklari(m, data.meta, aktHajm));
    let qamrov: Qamrov | null = null;
    if (data.qamrov.ok && m.aosr.ok) {
      qamrov = qamrovHisobi({
        // AOSR sahifasi bilan bir xil ro'yxat: material/uskuna qatorlari ish emas.
        qamrov: ishlar, aosrHajm: data.aosrHajm, eskiHajm: data.eskiHajm, faolIshlar,
        aosrlar: m.aosr.q.map((a) => ({ id: a.id, raqam: a.raqam, holat: a.holat, tur: a.tur, qoralama: a.holat !== 'bekor' && !!qoralamaSababi(a), materiallar_soni: null })),
        aosrBog: m.aosrBog, lab: m.lab.ok ? m.lab.q : null,
        xarita: m.sxema.ok && m.geodez.ok ? ijroXaritasi({ ijro: { sxemalar: m.sxema.q, geodez: m.geodez.q }, nazorat: m.nazorat.ok ? m.nazorat.q : null, aosrBog: m.aosrBog, meta: data.meta }) : null,
        razdel,
      });
    }
    const razdellar = [...new Map([...razdel.values()].filter((r) => r.id != null).map((r) => [r.id as number, r])).values()]
      .sort((a, b) => a.yol.join('.').localeCompare(b.yol.join('.'), undefined, { numeric: true }));
    return { razdel, yozuvlar, qamrov, razdellar, oqilmadi: oqilmaganlar(m) };
  }, [data]);

  // Yuqori razdel pastki razdellarini ham yig'adi.
  const ichida = useMemo(() => (data && razdelId != null ? razdelAvlodlari(data.meta, razdelId) : undefined), [data, razdelId]);
  const suz = useMemo(() => (hisob ? reestrSuz(hisob.yozuvlar, { razdelId, ichida, dan: dan || null, gacha: gacha || null }, hisob.razdel) : null), [hisob, razdelId, ichida, dan, gacha]);

  if (xato) return <div className="text-[13px] text-danger" role="alert">{xato} <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" onClick={yukla}>{t('Qayta urinish')}</button></div>;
  if (!data || !hisob || !suz) return <div className="text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</div>;

  const { qamrov, razdellar, oqilmadi } = hisob;
  /* Rol o'qiy olmaydigan bo'lim: server nosoz emas — «qayta urinish» va «administratorga yuboring» yordam bermaydi. */
  const ruxsatsiz = oqilmadi.length > 0 && oqilmadi.every((o) => /ruxsat/i.test(o.sabab));
  const ishlar = qamrov ? qamrov.ishlar.filter((i) => !ichida || (i.razdel.id != null && ichida.has(i.razdel.id))) : [];
  const yetishmas = ishlar.filter((i) => !i.qoplangan);
  const bogsiz = boglanmaganlar(hisob.yozuvlar);
  const aktQisqa = new Map(data.manbalar.aosr.ok ? data.manbalar.aosr.q.map((a) => [a.id, { raqam: a.raqam, holat: a.holat }] as const) : []);
  const razdelNom = razdelId == null ? null : razdellar.find((r) => r.id === razdelId)?.nom ?? null;

  const och = (y: Yozuv, i = 0) => koruvchi.och(y.fayllar.map((f) => ({ url: faylUrl(f.documentId), nom: f.nom, kalit: `doc:${f.documentId}` })), i);
  const bandlar = (y: Yozuv): Band[] => [
    ...(y.fayllar.length ? [{ nom: t('Ko‘rish'), belgi: <Eye size={16} aria-hidden="true" />, bos: () => och(y) }] : []),
    { nom: t('Manbaga o‘tish'), belgi: <ExternalLink size={16} aria-hidden="true" />, bos: () => { window.location.assign(y.havola); } },
    ...havolaBandlari(y.havola),
    nusxaBandi(t('Nomini nusxalash'), [y.nom, raqamSana(y)].filter(Boolean).join(' ')),
  ];

  const izoh = (matn: string) => <p className="text-[13px] text-text-mute">{matn}</p>;
  const bolimTarkibi = (kod: BolimKod, q: Yozuv[], oqilmaganBolim: boolean) => {
    if (!q.length) return izoh(oqilmaganBolim ? t('Manba o‘qilmadi') : t('Tizimda hujjat yo‘q'));
    return (
      <ul className="flex flex-col gap-1">
        {q.map((y) => (
          <li key={y.kalit} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1.5 text-[13px]" {...bog(() => bandlar(y), { nom: y.nom })} data-testid="yozuv">
            <span className="min-w-0 flex-1 basis-[220px]">
              <span className="block">{y.raqam ? `№ ${y.raqam} · ` : ''}{y.nom}</span>
              <span className="block text-[12px] text-text-mute">{sanaKorin(y.sana)}{y.belgilar.length > 0 && ` · ${y.belgilar.map((x) => t(BELGI_NOM[x].uz)).join(' · ')}`}</span>
              {!!y.yetishmaydi?.length && <span className="block text-[12px] text-warn" data-testid="akt-yetishmaydi">{t('Yetishmaydi')}: {y.yetishmaydi.map((x) => yetishmasMatni(x, 'uz', t)).join(' · ')}</span>}
            </span>
            {shubha(y)
              ? <span className={`rounded border px-1.5 py-0.5 text-[11px] leading-none ${RANG.imzolanmagan}`} data-testid="yozuv-shubha">{t(shubha(y)!)}</span>
              : <span className={`rounded border px-1.5 py-0.5 text-[11px] leading-none ${RANG[y.holat]}`}>{t(HOLAT_NOM[y.holat])}</span>}
            {y.fayllar.length > 0
              ? <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" onClick={() => och(y)}>{t('Ko‘rish')}{y.fayllar.length > 1 ? ` (${y.fayllar.length})` : ''}</button>
              : <Link className="fz-btn fz-btn--sm min-h-[40px]" to={y.havola}>{t('Manbaga o‘tish')}</Link>}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="flex flex-col gap-3" data-testid="topshirish">
      {/* 1. Bitta rasm + bitta jumla */}
      <section className="rounded-md border border-border p-3" data-testid="qamrov">
        {qamrov ? (
          <>
            <p className="mb-2 text-[15px] font-semibold">
              {qamrov.jami ? t('{n} ta ishdan {m} tasi hujjat bilan qoplangan', { n: qamrov.jami, m: qamrov.qoplangan }) : t('Hujjat talab qiladigan bajarilgan ish hali yo‘q')}
            </p>
            {qamrov.nomalum > 0 && <p className="mb-2 text-[13px] text-text-dim" data-testid="qamrov-nomalum">{t('Yana {n} ta ishda akt bor, lekin akt hajmi noma’lum — qoplangan deb sanalmadi', { n: qamrov.nomalum })}</p>}
            {!!qamrov.sertifikatBogsiz && <p className="mb-2 text-[13px] text-warn" data-testid="qamrov-bogsiz">{t('Material sifat hujjati ishga bog‘lanmagan: {n} ta ish', { n: qamrov.sertifikatBogsiz })}</p>}
            <ul className="flex flex-col gap-1.5">
              {qamrov.razdellar.map((r) => {
                // Son ham pastki razdellar bilan — bosilganda chiqadigan ro'yxatga teng.
                const ost = r.razdel.id == null ? null : razdelAvlodlari(data.meta, r.razdel.id);
                const ichki = ost ? qamrov.razdellar.filter((x) => x.razdel.id != null && ost.has(x.razdel.id)) : [r];
                const qoplangan = ichki.reduce((n, x) => n + x.qoplangan, 0), jami = ichki.reduce((n, x) => n + x.jami, 0);
                return (
                  <li key={r.razdel.id ?? 0}>
                    <button type="button" disabled={r.razdel.id == null} aria-pressed={razdelId != null && razdelId === r.razdel.id} onClick={() => setRazdelId(razdelId === r.razdel.id ? null : r.razdel.id)}
                      className="grid min-h-[44px] w-full grid-cols-[minmax(0,1fr)_minmax(80px,45%)_auto] items-center gap-2 rounded px-1 py-1 text-left text-[13px] enabled:hover:bg-surface2 aria-pressed:bg-surface2" data-testid="razdel-chiziq">
                      <span className="truncate">{r.razdel.nom || t('Razdelsiz')}</span><Chiziq qism={qoplangan} jami={jami} /><span className="text-[12px] tabular-nums text-text-mute">{qoplangan}/{jami}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : <p className="text-[13px] text-text-dim" data-testid="malumot-yoq">{t('Smeta bo‘yicha qoplanishni hisoblab bo‘lmadi: ish qamrovi yoki AOSR reestri o‘qilmadi')}</p>}
        {yetishmas.length > 0 && (
          <div className="mt-3" data-testid="yetishmaydi">
            <h3 className="mb-1 text-[14px] font-semibold">{t('Topshirish uchun yetishmaydi')}:</h3>
            <ul className="flex flex-col gap-1">
              {(hammaYetishmas ? yetishmas : yetishmas.slice(0, 5)).map((i) => (
                <li key={i.qatorId} className="rounded border border-border px-2 py-1.5 text-[13px]">
                  <span className="font-medium">{i.kod ? `${i.kod} · ` : ''}{i.nom}</span>
                  <span className="block text-[12px] text-danger">{i.yetishmaydi.map((y) => `${t(y.sabab)}${y.qoshimcha ? ` (${y.qoshimcha})` : ''}`).join(' · ')}</span>
                  {i.hajm && i.hajm.holat !== 'yetarli' && <AktHajmQator kompaniyaId={kompaniyaId} obyektId={obyektId} qatorId={i.qatorId} birlik={i.birlik} hajm={i.hajm} aktlar={aktQisqa} yozish={yozaOladi} onTayyor={yukla} />}
                </li>
              ))}
            </ul>
            {yetishmas.length > 5 && <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 mt-1" onClick={() => setHammaYetishmas(!hammaYetishmas)}>{hammaYetishmas ? t('Qisqartirish') : t('Hammasini ko‘rsatish ({n})', { n: yetishmas.length })}</button>}
          </div>
        )}
      </section>

      {/* 2. Bog'lanmaganlar */}
      {bogsiz.length > 0 && (
        <section className="rounded-md border border-warn p-3" data-testid="boglanmagan">
          <h3 className="mb-1 text-[14px] font-semibold">{t('Smeta ishiga bog‘lanmagan')} <span className="text-[12px] font-normal text-text-mute">({bogsiz.length})</span></h3>
          <ul className="flex flex-col gap-1">
            {bogsiz.map((y) => (
              <li key={y.kalit} className="rounded border border-border px-2 py-1.5 text-[13px]" {...bog(() => bandlar(y), { nom: y.nom })}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0">{y.raqam ? `№ ${y.raqam} · ` : ''}{y.nom}</span>
                  {yozaOladi && <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" aria-expanded={boglash === y.kalit} onClick={() => setBoglash(boglash === y.kalit ? null : y.kalit)}>{t('Ishga bog‘lash')}</button>}
                </div>
                {boglash === y.kalit && data.qamrov.ok && (
                  <Boglash yozuv={y} ishlar={data.qamrov.q} tavsif={data.manbalar.aosr.ok ? data.manbalar.aosr.q.find((a) => y.kalit === `aosr:${a.id}`)?.ish_tavsifi : null} kompaniyaId={kompaniyaId} onTayyor={() => { setBoglash(null); yukla(); }} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Filtr va to'plam */}
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[180px] flex-1 text-[12px] text-text-mute">{t('Razdel')}
          <select className={inp} value={razdelId ?? ''} onChange={(e) => setRazdelId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('Butun obyekt')}</option>
            {razdellar.map((r) => <option key={r.id} value={r.id as number}>{r.nom}</option>)}
          </select>
        </label>
        <label className="text-[12px] text-text-mute">{t('Dan')}<input type="date" className={inp} value={dan} onChange={(e) => setDan(e.target.value)} /></label>
        <label className="text-[12px] text-text-mute">{t('Gacha')}<input type="date" className={inp} value={gacha} onChange={(e) => setGacha(e.target.value)} /></label>
        <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" aria-expanded={paketOchiq && !oqilmadi.length} disabled={oqilmadi.length > 0} onClick={() => setPaketOchiq(!paketOchiq)} data-testid="toplam-tugma">{t('Topshirish to‘plamini yig‘ish')}</button>
      </div>
      {oqilmadi.length > 0 && (
        <p className="text-[12px] text-warn" role="status" data-testid="toplam-yopiq">{t('Ba’zi bo‘limlar o‘qilmadi — to‘plam chala chiqmasligi uchun yig‘ish o‘chirilgan.')} {!ruxsatsiz && <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" onClick={yukla}>{t('Qayta urinish')}</button>}</p>
      )}
      {paketOchiq && !oqilmadi.length && (
        <Toplam kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} razdelNom={razdelNom} dan={dan || null} gacha={gacha || null} pudratchi={pudratchi} yozuvlar={suz.yozuvlar}
          aktsiz={ishlar.filter((i) => i.aktsiz)} data={data} qatorlar={ichida ? new Set([...hisob.razdel].filter(([, r]) => r.id != null && ichida.has(r.id)).map(([id]) => id)) : null} />
      )}
      {(suz.sanasiz > 0 || suz.razdelsiz > 0) && (
        <div className="text-[12px] text-warn" role="status">
          {suz.razdelsiz > 0 && <span>{t('Razdelga bog‘lanmagani uchun ko‘rinmaydi: {n}', { n: suz.razdelsiz })}. </span>}
          {suz.sanasiz > 0 && <span>{t('Sanasi yo‘qligi uchun ko‘rinmaydi: {n}', { n: suz.sanasiz })}.</span>}
        </div>
      )}
      {oqilmadi.length > 0 && (
        <ul className="rounded border border-border px-2 py-1.5 text-[12px] text-text-dim" data-testid="oqilmadi">
          {oqilmadi.map((o) => <li key={o.manba}>{o.bolimlar.map((b) => t(BOLIMLAR.find((x) => x.kod === b)!.nom)).join(', ')}: {t('o‘qilmadi')} ({t(o.sabab)})</li>)}
          <li className="mt-1 text-text-mute" data-testid="oqilmadi-nima-qilish">{ruxsatsiz ? t('Bu bo‘limlar sizning rolingizga ochiq emas. To‘liq to‘plamni PTO yig‘adi.') : t('Bu siz kiritgan ma’lumot xatosi emas — server so‘rovni bajarmadi. «Qayta urinish»ni bosing; takrorlansa, shu satrni administratorga yuboring.')}</li>
        </ul>
      )}

      {/* 4. Reestr */}
      <div className="flex flex-col gap-2" data-testid="reestr">
        {BOLIMLAR.map((b) => {
          const q = suz.yozuvlar.filter((y) => y.bolim === b.kod);
          const oqilmaganBolim = oqilmadi.some((o) => o.bolimlar.includes(b.kod));
          // Razdel tanlanganda: hech bir ishga bog'lanmagan (butun obyekt) hujjatlar yalang «0» bo'lib ko'rinmasin.
          const obyektniki = razdelId == null ? 0 : hisob.yozuvlar.filter((y) => y.bolim === b.kod && !yozuvRazdellari(y, hisob.razdel).length).length;
          return (
            <details key={b.kod} className="rounded-md border border-border" open={q.length > 0 && q.length <= 12} data-testid={`bolim-${b.kod}`}>
              <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-3 text-[14px] font-semibold">
                <span className="min-w-0">{t(b.nom)}</span>
                <span className="shrink-0 text-[12px] font-normal text-text-mute">{oqilmaganBolim && !q.length ? t('o‘qilmadi') : q.length}{obyektniki > 0 && <span data-testid="obyekt-boyicha"> · {t('razdelsiz: {n}', { n: obyektniki })}</span>}</span>
              </summary>
              <div className="px-3 pb-2">
                {obyektniki > 0 && !q.length
                  ? izoh(t('Bu hujjatlar razdelga bog‘lanmagan ({n} ta) — ko‘rish uchun «Butun obyekt»ni tanlang.', { n: obyektniki }))
                  : bolimTarkibi(b.kod, q, oqilmaganBolim)}
              </div>
            </details>
          );
        })}
      </div>
      {koruvchi.oyna}
      {menyu}
    </div>
  );
}

/** Mavjud bog'lash amallari: aosr_bog_saqla / lab_protokol_bog_saqla. Faqat bog'lanmagan hujjat uchun (eski bog' ustidan yozilmaydi). */
function Boglash({ yozuv, ishlar, tavsif, kompaniyaId, onTayyor }: {
  yozuv: Yozuv; ishlar: readonly AosrCoverage[]; tavsif?: string | null; kompaniyaId: number; onTayyor(): void;
}) {
  const [qidir, setQidir] = useState('');
  const [tanlov, setTanlov] = useState<ReadonlySet<number>>(new Set());
  const [band, setBand] = useState(false);
  const korinadi = ishlar.filter((i) => `${i.kod ?? ''} ${i.nom ?? ''}`.toLowerCase().includes(qidir.trim().toLowerCase())).slice(0, 50);
  const saqla = async () => {
    const [tur, xom] = yozuv.kalit.split(':');
    const id = Number(xom);
    setBand(true);
    const r = tur === 'lab' ? await sbLabProtokolBogSaqla(kompaniyaId, id, yozuv.aosrIds ?? [], [...tanlov]) : await aktgaBogla(kompaniyaId, id, bogYozuvlari(tavsif, [...tanlov], ishlar));
    setBand(false);
    if (r.ok !== true) { toast((r as { error?: string }).error || t('Saqlanmadi'), 'danger'); return; }
    toast(t('Bog‘landi'), 'ok');
    if ('hajmsizSabab' in r && r.hajmsizSabab) toast(t('Ish ulandi, lekin akt hajmi yozilmadi: {x}', { x: t(r.hajmsizSabab) }), 'warn');
    onTayyor();
  };
  return (
    <div className="mt-2 flex flex-col gap-2" data-testid="boglash">
      <input type="search" className={inp} value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Ish nomi yoki shifri')} aria-label={t('Ish nomi yoki shifri')} />
      <ul className="max-h-60 overflow-auto rounded border border-border">
        {korinadi.map((i) => (
          <li key={i.qator_id}>
            <label className="flex min-h-[40px] items-center gap-2 px-2 text-[13px]">
              <input type="checkbox" checked={tanlov.has(i.qator_id)} onChange={(e) => setTanlov((s) => { const n = new Set(s); if (e.target.checked) n.add(i.qator_id); else n.delete(i.qator_id); return n; })} />
              <span>{i.kod ? `${i.kod} · ` : ''}{i.nom}</span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || !tanlov.size} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Bog‘lash ({n})', { n: tanlov.size })}</button>
    </div>
  );
}

function Toplam({ kompaniyaId, obyektId, obyektNom, razdelNom, dan, gacha, pudratchi, yozuvlar, aktsiz, data, qatorlar }: {
  kompaniyaId: number; obyektId: number; obyektNom: string; razdelNom: string | null; dan: string | null; gacha: string | null; pudratchi?: string | null; yozuvlar: Yozuv[];
  aktsiz: readonly QamrovIsh[]; data: ToplamManba; /** Tanlangan razdel qatorlari. */ qatorlar: ReadonlySet<number> | null;
}) {
  const [zakazchik, setZakazchik] = useState<string | null>(null);
  const [texnadzor, setTexnadzor] = useState<string | null>(null);
  const [band, setBand] = useState<string | null>(null);
  useEffect(() => {
    let faol = true;
    void obyektZakazchikNomi(kompaniyaId, obyektId).then((n) => { if (faol) setZakazchik(n); }, () => undefined);
    void obyektImzochilarOl(kompaniyaId, obyektId).then((r) => {
      const y = r.ok ? r.natija?.imzochilar?.find((x) => x.rol === 'texnadzor')?.effektiv : null;
      if (faol && y) setTexnadzor([y.tashkilot, y.lavozim, y.fio].filter(Boolean).join(', ') || null);
    }, () => undefined);
    return () => { faol = false; };
  }, [kompaniyaId, obyektId]);

  const sarlavha: ReestrSarlavha = { obyekt: obyektNom, razdel: razdelNom, dan, gacha, sana: bugunToshkent(), aktsizIshlar: aktsiz, imzo: { zakazchik: zakazchik ?? undefined, pudratchi: pudratchi ?? undefined, texnadzor: texnadzor ?? undefined } };
  const bor = yozuvlar.filter(reestrgaKiradi);
  const fayllar = zipReja(yozuvlar).length;

  const yuklab = async (tur: 'xlsx' | 'pdf' | 'zip') => {
    const kalit = tur === 'zip' ? TOKEN_KALITI.toplam : TOKEN_KALITI.reestr;
    if (!kalit) return;
    setBand(tur);
    try {
      const [{ hujjatTokenBilan }, { downloadBlob }] = await Promise.all([import('../../lib/token-hujjat'), import('../../lib/construction-document-control/export/download-helper')]);
      const x = reestrXlsx(yozuvlar, sarlavha);
      let ber: () => void;
      let hisob = x.bytes;
      if (tur === 'zip') {
        const jurnallar: JurnalYasovchi[] = jurnalYasovchilar({
          jurnal: data.jurnalToliq ?? null, nazorat: data.manbalar.nazorat.ok ? data.manbalar.nazorat.q : [], suzgich: { dan, gacha, qatorlar },
          titul: await jurnalTitulOl({ kompaniyaId, obyektId, obyektNom, razdel: razdelNom, pudratchi: pudratchi ?? null, zakazchik }),
          umumiy: (d, g) => ishJurnaliManbalari({ kompaniyaId, obyektId, obyektNom, dan: d, gacha: g }),
        });
        const z = await toplamZip(yozuvlar, sarlavha, faylBaytlari, undefined, { jurnallar });
        ber = () => { downloadBlob(z.zip, z.faylNomi, 'application/zip'); if (z.qoshilmadi.length) toast(t('{n} ta fayl o‘qilmadi — reestrda ko‘rsatildi', { n: z.qoshilmadi.length }), 'warn'); };
      } else if (tur === 'pdf') {
        const p = await reestrPdf(x.bytes, x.faylNomi);
        ber = () => downloadBlob(p.bytes, p.faylNomi, 'application/pdf');
      } else {
        hisob = x.bytes;
        ber = () => downloadBlob(x.bytes, x.faylNomi);
      }
      const r = await hujjatTokenBilan({ kompaniyaId, bytes: hisob, hujjat: kalit, sabab: `Ijro reestri: ${obyektNom}`, obyekt: obyektId }, ber);
      if (r.ok !== true) toast(r.xabar, 'danger');
    } catch (e) { toast(e instanceof Error ? e.message : t('Fayl yaratilmadi'), 'danger'); }
    finally { setBand(null); }
  };
  const tugma = (tur: 'xlsx' | 'pdf' | 'zip', nom: string) => {
    const kalit = tur === 'zip' ? TOKEN_KALITI.toplam : TOKEN_KALITI.reestr;
    return <button type="button" className="fz-btn min-h-[44px] flex-1" disabled={!kalit || !!band || !bor.length} aria-describedby="toplam-sabab" onClick={() => void yuklab(tur)}>{band === tur ? t('Tayyorlanmoqda…') : t(nom)}</button>;
  };

  return (
    <section className="rounded-md border border-border p-3" data-testid="toplam">
      <p className="mb-2 text-[13px]">{t('To‘plamga {n} ta hujjat va {m} ta fayl kiradi', { n: bor.length, m: fayllar })}.</p>
      <div className="flex flex-wrap gap-2">{tugma('xlsx', 'Reestr (Excel)')}{tugma('pdf', 'Reestr (PDF)')}{tugma('zip', 'To‘plam (ZIP)')}</div>
      {(!TOKEN_KALITI.reestr || !TOKEN_KALITI.toplam) && <p id="toplam-sabab" className="mt-1 text-[12px] text-text-mute" data-testid="yuklash-sabab">{t(TOKEN_YOQ_SABAB)}</p>}
      <details className="mt-2">
        <summary className="flex min-h-[40px] cursor-pointer items-center text-[13px] underline">{t('Rasmiy reestr ko‘rinishi')}</summary>
        <div className="max-h-[60vh] overflow-auto" data-testid="rasmiy-reestr">
          <h4 className="mt-1 text-center text-[13px] font-semibold">{REESTR_SARLAVHA}</h4>
          <p className="text-[12px]">{titulQatorlari(sarlavha).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(' · ')}</p>
          <table className="mt-1 w-full border-collapse text-[12px] [&_td]:border [&_td]:border-border [&_td]:px-1 [&_th]:border [&_th]:border-border [&_th]:px-1">
            <thead><tr>{REESTR_USTUNLARI.map((u) => <th key={u.sarlavha}>{u.sarlavha}</th>)}</tr></thead>
            <tbody>{BOLIMLAR.flatMap((b) => bor.filter((y) => y.bolim === b.kod)).map((y, i) => (
              <tr key={y.kalit}><td>{i + 1}</td><td>{y.nom}</td><td>{raqamSana(y)}</td><td /><td>{primechanie(y)}</td></tr>
            ))}</tbody>
          </table>
          {aktsiz.length > 0 && <div className="mt-2 text-[12px]" data-testid="reestr-aktsiz"><b>{AKTSIZ_SARLAVHA}</b>
            <ul className="list-disc pl-5">{aktsiz.map((i) => <li key={i.qatorId}>{[i.kod, i.nom].filter(Boolean).join(' ')} — {hajmMatni(i.faktHajm)} {i.birlik ?? ''}</li>)}</ul></div>}
        </div>
      </details>
    </section>
  );
}
