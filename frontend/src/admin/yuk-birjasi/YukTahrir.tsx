/**
 * Yuk e‘loni (yangi yoki qoralamani tahrirlash): marshrut, hajm, sana, to‘lov shakli. Narx — «Yuk chaqirish» bilan BIR manbadan:
 * serverdagi tarif funksiyasi (t2_yb_narx_hisobla_v1, saqlangan tarif). Brauzerdagi eski formula faqat server funksiyasi hali yo‘q bo‘lsa ko‘rsatiladi.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Route } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { OpsMaydon, OpsOyna } from '../../components/kompaniya-ops/OpsUi';
import { yangiOperationId } from '../../api/supabase';
import { ybSozlama, ybXato, ybYoz, type YukToliq } from '../../api/t2-yuk-birjasi';
import { narxYoz } from '../../api/t2-yuk-narx';
import { t } from '../../i18n/til';
import { parametrlarServerdan, shoshilinchlik, SUKUT_PARAMETR, tavsiyaNarx, YUK_TURLARI, type NarxParametr, type Qaytish, type YukTuri } from '../../lib/yuk-birjasi/narx';
import { qqsBilan } from '../../lib/hisob-yadro';
import { FmtN } from '../../lib/format';
import { JoyTanlash } from '../../components/logistika/JoyTanlash';
import type { TanlanganJoy } from '../../lib/logistika/joylar';
import { TizimNarxi, turdanSinf, useTizimNarxi } from '../yuk-tashish/TizimNarxi';
import { kasrXona, TOLOV_SHAKLI_NOM, YUK_TURI_NOM } from './yuk-ui';
import { GEO_PROVAYDER } from '../../lib/yuk-tashish/geo';
import { xaritaQamrov } from '../../lib/logistika/xarita';
import TileMap from '../../components/yuk/TileMap';
import { masofaManbasi, type MasofaManba } from '../../lib/transport/yol-masofa';
import { vaqtMatni } from '../yuk-tashish/vaqt-matni';
import { sanaYaroqli } from '../../lib/yuk-tashish/sana-tekshir';

const son = (v: string): number | null => { const n = Number(v.replace(',', '.')); return v.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null; };
const bugunISO = () => bugunToshkent();

/** Buyurtmadan transport so'ralganda oldindan to'ldiriladigan maydonlar (yetkazuvchi: «Transport so'rash»). */
export type YukBoshlang = { nom?: string; aNom?: string; bNom?: string; tonna?: string; izoh?: string };

export function YukTahrir({ ochiq, kompaniyaId, onYop, onSaqlandi, boshlang, yuk }: { ochiq: boolean; kompaniyaId: number; onYop: () => void; onSaqlandi: (id: number) => void; boshlang?: YukBoshlang; /** Tahrirlanayotgan qoralama. */ yuk?: YukToliq }) {
  const [nom, setNom] = useState('');
  const [yukTuri, setYukTuri] = useState<YukTuri>('sochma');
  const [turTanlandi, setTurTanlandi] = useState(false);
  const [aJoy, setAJoy] = useState<TanlanganJoy>({ nom: '', p: null });
  const [bJoy, setBJoy] = useState<TanlanganJoy>({ nom: '', p: null });
  /** Joy oynasi ochiq: Escape faqat o'sha oynani yopadi, forma ochiq qoladi. */
  const [joyOyna, setJoyOyna] = useState(false);
  const [masofa, setMasofa] = useState('');
  const [masofaManba, setMasofaManba] = useState<MasofaManba | null>(null);
  const [yol, setYol] = useState<{ daqiqa: number; iz?: Array<[number, number]> } | null>(null);
  const [yolXato, setYolXato] = useState(false);
  /** Oxirgi so'rov raqami: nuqta o'zgarsa yoki odam o'zi yozsa eski javob tashlanadi. */
  const yolNavbat = useRef(0);
  const [tonna, setTonna] = useState('');
  const [sanaDan, setSanaDan] = useState('');
  const [sanaGacha, setSanaGacha] = useState('');
  const [tolov, setTolov] = useState<'naqd' | 'otkazma' | 'ikkalasi'>('otkazma');
  const [qaytish, setQaytish] = useState<Qaytish>('bir_tomon');
  const [qatiyNarx, setQatiyNarx] = useState('');
  const [qqs, setQqs] = useState('12');
  const [izoh, setIzoh] = useState('');
  const [param, setParam] = useState<NarxParametr>(SUKUT_PARAMETR);
  const [band, setBand] = useState(false);
  const [masofaBand, setMasofaBand] = useState(false);
  const op = useRef(yangiOperationId());

  useEffect(() => {
    if (!ochiq || !boshlang) return;
    if (boshlang.nom) setNom(boshlang.nom);
    if (boshlang.aNom) setAJoy((x) => ({ ...x, nom: boshlang.aNom as string }));
    if (boshlang.bNom) setBJoy((x) => ({ ...x, nom: boshlang.bNom as string }));
    if (boshlang.tonna) setTonna(boshlang.tonna);
    if (boshlang.izoh) setIzoh(boshlang.izoh);
  }, [ochiq, boshlang]);

  useEffect(() => {
    if (!ochiq || !yuk) return;
    const nuqta = (lat: number | null, lng: number | null) => (lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null);
    const matn = (v: number | null) => (v == null ? '' : String(Number(v)));
    setNom(yuk.nom); setYukTuri(yuk.yuk_turi); setTurTanlandi(false);
    setAJoy({ nom: yuk.a_nom ?? '', p: nuqta(yuk.a_lat, yuk.a_lng), ...(yuk.a_obyekt_id ? { obyekt_id: yuk.a_obyekt_id } : {}) });
    setBJoy({ nom: yuk.b_nom ?? '', p: nuqta(yuk.b_lat, yuk.b_lng), ...(yuk.b_obyekt_id ? { obyekt_id: yuk.b_obyekt_id } : {}) });
    setMasofa(matn(yuk.masofa_km)); setMasofaManba(masofaManbasi(yuk)); setYol(null); setYolXato(false);
    setTonna(matn(yuk.tonna)); setSanaDan(yuk.sana_dan?.slice(0, 10) ?? ''); setSanaGacha(yuk.sana_gacha?.slice(0, 10) ?? '');
    setTolov(yuk.tolov_shakli); setQatiyNarx(matn(yuk.narx_taklif_qqs_siz)); setQqs(matn(yuk.qqs_foiz)); setIzoh(yuk.izoh ?? '');
  }, [ochiq, yuk]);

  useEffect(() => {
    if (!ochiq) return;
    let tirik = true;
    void ybSozlama(kompaniyaId).then((r) => {
      if (!tirik || !r.ok) return;
      const p = parametrlarServerdan(r.natija.parametrlar);
      setParam(p); if (!yuk) setQqs(String(p.qqsFoiz));
    });
    return () => { tirik = false; };
  }, [ochiq, kompaniyaId, yuk]);

  /* Eski to'g'ri chiziqli masofadan narx hisoblanmaydi va e'lon qilinmaydi. */
  const narxKm = masofaManba === 'taxminiy' ? null : son(masofa);
  const tn = useTizimNarxi(kompaniyaId, ochiq && narxKm ? { nom: nom.trim(), yuk_turi: yukTuri, km: narxKm, km_manba: masofaManba ?? 'qolda', tonna: son(tonna), hajm_m3: yuk?.hajm_m3 ?? null } : null,
    { tanlanganSinf: turTanlandi ? turdanSinf(yukTuri) : undefined });
  const eskiServer = tn.xato === 'SERVER_YANGILANMAGAN';
  const narxXato = !eskiServer && tn.xato != null;
  const tizimNarxi = eskiServer ? null : tn.natija?.narx ?? null;

  const tavsiya = useMemo(() => tavsiyaNarx({
    masofaKm: narxKm, tonna: son(tonna), yukTuri, qaytish, shoshilinch: shoshilinchlik(sanaDan || null, bugunISO()), parametr: param,
  }), [narxKm, tonna, yukTuri, qaytish, sanaDan, param]);

  /* Ikkala joy belgilangach yo'l masofasi o'zi hisoblanadi. Xizmat javob bermasa maydon bo'sh qoladi: qayta urinish yoki qo'lda (manbasi bilan). */
  const masofaHisobla = async (a: TanlanganJoy['p'], b: TanlanganJoy['p']) => {
    const men = ++yolNavbat.current;
    setMasofa(''); setMasofaManba(null); setYol(null); setYolXato(false);
    if (!a || !b) { setMasofaBand(false); return; }
    setMasofaBand(true);
    const r = await GEO_PROVAYDER.marshrut(a, b);
    if (men !== yolNavbat.current) return;
    setMasofaBand(false);
    if (r?.manba !== 'yol') { setYolXato(true); return; }
    setMasofa(String(r.km)); setMasofaManba('yol'); setYol(r);
  };
  const masofaYoz = (v: string) => { yolNavbat.current++; setMasofaBand(false); setMasofa(v); setMasofaManba(v.trim() ? 'qolda' : null); setYol(null); };

  const saqla = async (elon: boolean) => {
    if (!nom.trim()) { toast(ybXato({ code: 'NOM_REQUIRED' }), 'warn'); return; }
    const foiz = Number(qqs.replace(',', '.'));
    if (!Number.isFinite(foiz) || foiz < 0 || foiz >= 100) { toast(ybXato({ code: 'QQS_NOTOGRI' }), 'warn'); return; }
    if ([sanaDan, sanaGacha].some((x) => x !== '' && !sanaYaroqli(x))) { toast(t('Sana noto‘g‘ri. Yilni to‘liq yozing.'), 'warn'); return; }
    const a = aJoy.p, b = bJoy.p;
    /* Eski to'g'ri chiziqli masofa qayta yozilmaydi: noma'lum bo'lib qoladi, yo'l bo'yicha hisoblangach yoziladi. */
    const km = masofaManba === 'taxminiy' ? null : son(masofa);
    if (elon && !narxKm) { toast(t('Yo‘l masofasi hisoblanmadi — qayta urinish'), 'warn'); return; }
    setBand(true);
    const data: Record<string, unknown> = {
      ...(yuk ? { id: yuk.id, versiya: yuk.versiya, hajm_m3: yuk.hajm_m3 } : {}),
      nom: nom.trim(), yuk_turi: yukTuri, a_nom: aJoy.nom.trim() || null, a_lat: a?.lat ?? null, a_lng: a?.lng ?? null, b_nom: bJoy.nom.trim() || null, b_lat: b?.lat ?? null, b_lng: b?.lng ?? null,
      ...(aJoy.obyekt_id ? { a_obyekt_id: aJoy.obyekt_id } : {}), ...(bJoy.obyekt_id ? { b_obyekt_id: bJoy.obyekt_id } : {}),
      /* Platforma orqali to‘lov (escrow) provayderi yo‘q — va‘da qilinmaydi. */
      masofa_km: km, tonna: son(tonna), sana_dan: sanaDan || null, sana_gacha: sanaGacha || null, tolov_shakli: tolov, escrow: false,
      narx_taklif_qqs_siz: son(qatiyNarx), narx_tavsiya_qqs_siz: eskiServer ? tavsiya.qqsSiz : tizimNarxi, qqs_foiz: foiz, izoh: izoh.trim() || null,
      narx_hisob: !eskiServer || tavsiya.qqsSiz == null ? (masofaManba && km ? { masofa_km: km, manba: masofaManba } : null) : { masofa_km: son(masofa), tonna: son(tonna), stavka_tkm: param.stavkaTkm, k_yuk: tavsiya.tarkib.kYuk, k_qaytish: tavsiya.tarkib.kQaytish,
        k_shoshilinch: tavsiya.tarkib.kShoshilinch, k_mashina: tavsiya.tarkib.kMashina, min_tarif: param.minTarif, tavsiya_qqs_siz: tavsiya.qqsSiz, pastki_qqs_siz: tavsiya.pastki, yuqori_qqs_siz: tavsiya.yuqori, manba: masofaManba },
    };
    const r = await ybYoz(kompaniyaId, 'saqla', data, op.current);
    if (!r.ok || !r.id) { setBand(false); toast(ybXato(r), 'danger'); return; }
    op.current = yangiOperationId();
    /* Tizim narxi yukka e‘londan OLDIN yoziladi (tashuvchi belgisi shundan). Yozilmasa saqlash to‘xtamaydi, aytiladi. */
    if (!eskiServer && narxKm) {
      const w = await narxYoz(kompaniyaId, { yuk_id: r.id, km_manba: masofaManba ?? 'qolda', ...tn.tanlov });
      if (!w.ok && w.code !== 'SERVER_YANGILANMAGAN') toast(t('Tizim narxi yukka yozilmadi.'), 'warn');
    }
    if (elon) {
      const e = await ybYoz(kompaniyaId, 'elon', { id: r.id, versiya: r.versiya }, yangiOperationId());
      if (!e.ok) { setBand(false); toast(ybXato(e), 'danger'); onSaqlandi(r.id); return; }
    }
    setBand(false);
    toast(elon ? t('Yuk e’lon qilindi. Tashuvchilar takliflari shu yerda chiqadi.') : t('Qoralama saqlandi.'), 'ok');
    onSaqlandi(r.id);
  };

  return (
    <OpsOyna ochiq={ochiq} onYop={onYop} band={band || joyOyna} kenglik={720} sarlavha={yuk ? t('Qoralamani tahrirlash') : t('Yangi yuk e’loni')}
      amallar={<>
        <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void saqla(false)}>{t('Qoralama')}</button>
        <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void saqla(true)}>{t('E’lon qilish')}</button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <OpsMaydon nom={t('Yuk nomi')} majburiy><input type="text" maxLength={200} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={t('Masalan: sement M400')} /></OpsMaydon>
        <OpsMaydon nom={t('Yuk turi')}><select value={yukTuri} onChange={(e) => { setYukTuri(e.target.value as YukTuri); setTurTanlandi(true); }}>{YUK_TURLARI.map((x) => <option key={x} value={x}>{t(YUK_TURI_NOM[x])}</option>)}</select></OpsMaydon>
        <JoyTanlash kompaniyaId={kompaniyaId} yorliq={t('Qayerdan')} qiymat={aJoy} onNom={(n) => setAJoy((x) => ({ ...x, nom: n, obyekt_id: undefined }))} onTanla={(j) => { setAJoy(j); void masofaHisobla(j.p, bJoy.p); }} onOyna={setJoyOyna} />
        <JoyTanlash kompaniyaId={kompaniyaId} yorliq={t('Qayerga')} qiymat={bJoy} onNom={(n) => setBJoy((x) => ({ ...x, nom: n, obyekt_id: undefined }))} onTanla={(j) => { setBJoy(j); void masofaHisobla(aJoy.p, j.p); }} onOyna={setJoyOyna} />
        <OpsMaydon nom={t('Masofa, km')} izoh={masofaBand ? t('Yo‘l hisoblanmoqda…') : masofaManba === 'taxminiy' ? t('Masofa taxminiy (yo‘l emas): qayta hisoblang')
          : masofaManba === 'qolda' ? t('Masofa qo‘lda kiritilgan') : masofaManba == null && son(masofa) ? t('Masofa manbasi yozilmagan (eski qoralama): «Hisoblash» yo‘l bo‘yicha oladi') : masofaManba === 'yol' ? [t('Yo‘l bo‘yicha'), yol && vaqtMatni(yol.daqiqa)].filter(Boolean).join(' · ') : undefined}>
          <div className="flex gap-2"><input type="text" inputMode="decimal" value={masofa} onChange={(e) => masofaYoz(e.target.value)} />
            <button type="button" className="fz-btn fz-btn--ghost" disabled={masofaBand || !aJoy.p || !bJoy.p} onClick={() => void masofaHisobla(aJoy.p, bJoy.p)}><Route /> {yolXato || masofaManba === 'taxminiy' ? t('Qayta urinish') : t('Hisoblash')}</button></div>
        </OpsMaydon>
        {yolXato && !son(masofa) && <p className="m-0 text-[12.5px] text-warn sm:col-span-2" role="alert">{t('Yo‘l masofasi hisoblanmadi — qayta urinish')}. {t('Yoki masofani qo‘lda yozing.')}</p>}
        {yol?.iz && aJoy.p && bJoy.p && <div className="sm:col-span-2" data-testid="yol-xarita"><TileMap {...xaritaQamrov([aJoy.p, bJoy.p], 320, 180)} belgilar={[{ id: 'a', ...aJoy.p, yorliq: 'A', rang: 'a' }, { id: 'b', ...bJoy.p, yorliq: 'B', rang: 'b' }]} iz={yol.iz} sigdir={14} yorliq={t('Yo‘nalish xaritasi')} balandlik={180} /></div>}
        <OpsMaydon nom={t('Og‘irlik, tonna')} majburiy><input type="text" inputMode="decimal" value={tonna} onChange={(e) => setTonna(e.target.value)} /></OpsMaydon>
        <OpsMaydon nom={t('Yuklash sanasi')} majburiy><input type="date" value={sanaDan} onChange={(e) => setSanaDan(e.target.value)} /></OpsMaydon>
        <OpsMaydon nom={t('Taklif qabul qilish muddati (gacha)')}><input type="date" value={sanaGacha} onChange={(e) => setSanaGacha(e.target.value)} /></OpsMaydon>
        <OpsMaydon nom={t('To‘lov shakli')}>
          <select value={tolov} onChange={(e) => setTolov(e.target.value as 'naqd' | 'otkazma' | 'ikkalasi')}>
            {(['otkazma', 'naqd', 'ikkalasi'] as const).map((x) => <option key={x} value={x}>{t(TOLOV_SHAKLI_NOM[x])}</option>)}
          </select>
        </OpsMaydon>
        {eskiServer && <OpsMaydon nom={t('Qaytishda yuk')}>
          <select value={qaytish} onChange={(e) => setQaytish(e.target.value as Qaytish)}>
            <option value="bir_tomon">{t('Yo‘q — mashina bo‘sh qaytadi')}</option>
            <option value="qaytishda_yuk">{t('Bor — qaytishda yuk topiladi')}</option>
          </select>
        </OpsMaydon>}
        <OpsMaydon nom={t('Qat’iy narx (QQS siz), so‘m')} izoh={t('Bo‘sh qoldirsangiz tashuvchilar o‘z narxini taklif qiladi')}><MoneyInput value={qatiyNarx} onValueChange={setQatiyNarx} /></OpsMaydon>
        <OpsMaydon nom={t('QQS, %')}><input type="text" inputMode="decimal" value={qqs} onChange={(e) => setQqs(e.target.value)} /></OpsMaydon>
      </div>
      <p className="mt-3 text-[12.5px] text-text-mute">{t('QURAI pulni ushlamaydi va kafolat bermaydi: to‘lovni tomonlar o‘zaro kelishadi.')}</p>
      <div className="fz-card mt-3">
        <div className="fz-card__head"><h3 className="fz-card__title"><Calculator /> {eskiServer ? t('Tavsiya narx (t·km)') : t('Tizim narxi (t·km)')}</h3></div>
        {!eskiServer ? (
          <div className="flex flex-col gap-2 p-3 text-[12.5px]">
            {!narxKm && <p className="m-0 text-text-mute">{t('Masofa va og‘irlikni kiriting.')}</p>}
            {!!narxKm && narxXato && <p className="m-0 text-warn" role="alert">{t('Tizim narxi hisoblanmadi.')} <button type="button" className="fz-btn fz-btn--ghost" onClick={tn.qayta}>{t('Qayta urinish')}</button></p>}
            {!!narxKm && !narxXato && <>
              {tizimNarxi != null && <div data-testid="tizim-narx"><b><FmtN val={tizimNarxi} kasr={kasrXona(tizimNarxi)} /></b> UZS · {t('QQS siz')} ({t('QQS bilan')}: <FmtN val={qqsBilan(tizimNarxi, Number(qqs.replace(',', '.')) || 0)} />)</div>}
              <TizimNarxi h={tn} qolda={false} onTizimga={() => undefined} onOzgardi={() => undefined} kmQolda={masofaManba == null || masofaManba === 'qolda'} />
            </>}
          </div>
        ) : tavsiya.qqsSiz == null ? (
          <p className="p-3 text-[12.5px] text-text-mute">{tavsiya.yetishmaydi.includes('stavka') ? t('Narx stavkasi hali kiritilmagan — narxni o‘zingiz belgilang yoki tashuvchilar taklifini kuting.') : t('Masofa va og‘irlikni kiriting.')}</p>
        ) : (
          <div className="grid gap-1 p-3 text-[12.5px]">
            <div><b><FmtN val={tavsiya.qqsBilan} /></b> UZS · {t('QQS bilan')} ({t('QQS siz')}: <FmtN val={tavsiya.qqsSiz} />)</div>
            <div className="text-text-mute">{t('Diapazon')}: <FmtN val={tavsiya.pastki} /> – <FmtN val={tavsiya.yuqori} /> ({t('QQS siz')}) · {t('1 t·km')}: <FmtN val={tavsiya.tkmNarx} /></div>
            {tavsiya.minQollandi && <div className="text-text-mute">{t('Minimal reys narxi qo‘llandi.')}</div>}
            <div className="text-text-mute">{t('Bu faqat tavsiya: yakuniy narx va to‘lovni tomonlar o‘zaro kelishadi.')}</div>
          </div>
        )}
      </div>
      <OpsMaydon nom={t('Izoh')}><textarea rows={2} maxLength={2000} value={izoh} onChange={(e) => setIzoh(e.target.value)} /></OpsMaydon>
    </OpsOyna>
  );
}
