/**
 * KAFOLAT DAVRI NUQSONLARI - bitta shartnoma: yakuniy qabul va kafolat tugashi, qabuldan keyin topilgan nuqsonlar (yozish, tuzatildi, tasdiq, bekor).
 * Nuqson yagona kamchilik ro'yxatiga ham tushadi (lib/nuqson/royxat.ts). Pul bu yerda yo'q; hech narsa to'silmaydi, ushlanma oldidan ogohlantiriladi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { sanaMatn } from '../../umumiy/ui/tizim';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { kafolatNuqsonOtish, kafolatNuqsonYoz, shartnomaKafolatOl, type KafAmal, type KafNatija } from '../../api/t2-kafolat-nuqson';
import { kamchilikKeshiniTozala } from '../../api/t2-nuqson-royxat';
import type { NuqsonHolat } from '../../lib/bitim/uk-topshirish';
import { OTISH, qabulBor, shaklXatosi, type KafolatHolati, type KafolatNuqson, type NuqsonShakl } from '../../lib/nuqson/kafolat';
import { KafolatOgohiKorinish } from './KafolatOgohi';
import { useAmalId } from './useAmalId';

const BOSH: NuqsonShakl = { obyekt: '', sarlavha: '', tavsif: '', joy: '', topilgan: '', muddat: '', asos: '', masul: '' };
const kirish = 'fz-input min-h-[44px] w-full text-[13px]';
const yorliq = 'flex min-w-0 flex-col gap-1 text-[12px] text-text-dim';
const tugma = 'fz-btn min-h-[44px]';
const HOLAT: Record<NuqsonHolat, () => string> = {
  ochiq: () => t('Ochiq'), jarayonda: () => t('Tuzatilmoqda'), bartaraf: () => t('Tuzatildi, tasdiq kutmoqda'), tasdiqlandi: () => t('Yopildi'), bekor: () => t('Bekor qilindi'),
};
const AMAL: Record<NuqsonHolat, () => string> = {
  jarayonda: () => t('Tuzatishni boshlash'), bartaraf: () => t('Tuzatildi'), tasdiqlandi: () => t('Tuzatilganini tasdiqlash'), ochiq: () => t('Qayta ochish'), bekor: () => t('Bekor qilish'),
};

export function kafolatXatoMatni(r: { code?: string; error?: string; kimlar?: string[] }): string {
  switch (r.code) {
    case 'FUNKSIYA_YOQ': return t('Bu qism serverda hali yoqilmagan.');
    case 'RUXSAT_YOQ': case 'AZO_EMAS': return t('Bu amal uchun ruxsat yo‘q.');
    case 'OZI_TUZATGAN': return t('Tuzatilganini o‘zingiz belgilagansiz. Tasdiqlay oladi: {kim}.', { kim: (r.kimlar ?? []).slice(0, 5).join(', ') });
    case 'DOIRA_YOQ': return t('Bu obyekt sizga biriktirilmagan.');
    case 'YAKUNIY_QABUL_YOQ': return t('Avval yakuniy qabul sanasini yozing. Qabulgacha topilgan kamchilik zamechaniya bo‘lib yoziladi.');
    case 'SANA_QABULDAN_OLDIN': return t('Nuqson yakuniy qabuldan oldin topilgan: uni zamechaniya qilib yozing.');
    case 'SANA_KELAJAKDA': return t('Topilgan sana kelajakda bo‘lishi mumkin emas.');
    case 'OBYEKT_KERAK': return t('Obyektni tanlang.');
    case 'SARLAVHA_KERAK': return t('Nuqsonni qisqa yozing (kamida 3 ta belgi).');
    case 'MUDDAT_KERAK': return t('Tuzatish muddatini kiriting.');
    case 'MUDDAT_NOTOGRI': return t('Tuzatish muddati topilgan sanadan oldin bo‘lmaydi.');
    case 'HUJJAT_KERAK': return t('Hujjat raqami va sanasini yozing (kamida 3 ta belgi).');
    case 'IZOH_KERAK': return t('Sababini yozing (kamida 3 ta belgi).');
    case 'VERSIYA_ESKIRGAN': return t('Nuqson shu orada o‘zgargan. Ro‘yxat yangilandi, qayta tekshiring.');
    case 'OTISH_NOTOGRI': return t('Nuqson holati bunday o‘zgarmaydi. Ro‘yxat yangilandi.');
    case 'SHARTNOMA_BEKOR': case 'TOPILMADI': return t('Shartnoma yoki nuqson topilmadi.');
    default: return r.error || t('Saqlab bo‘lmadi.');
  }
}

function Nuqson({ n, k, band, onOtish }: { n: KafolatNuqson; k: KafolatHolati; band: boolean; onOtish: (n: KafolatNuqson, h: NuqsonHolat) => void }) {
  const yopiq = n.holat === 'tasdiqlandi' || n.holat === 'bekor';
  return (
    <li className="fz-card flex flex-col gap-1 p-2.5 text-[13px]" data-testid="kafolat-nuqson" data-holat={n.holat}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`fz-chip ${yopiq ? '' : 'fz-chip--warn'}`}>{HOLAT[n.holat]()}</span>
        {n.kechikkan && <span className="fz-chip fz-chip--danger">{t('Muddati o‘tgan')}</span>}
        {n.kafolatdan_keyin && <span className="fz-chip">{t('Kafolat tugagandan keyin topilgan')}</span>}
      </div>
      <p className="m-0 font-medium">{n.sarlavha}</p>
      {n.tavsif && <p className="m-0 whitespace-pre-line text-text-dim">{n.tavsif}</p>}
      <p className="m-0 text-xs text-text-dim">
        {[n.obyekt_nom, n.joy].filter(Boolean).join(' · ')}{n.obyekt_nom || n.joy ? ' · ' : ''}{t('topildi')}: {sanaMatn(n.aniqlangan_sana)} · {t('tuzatish muddati')}: {sanaMatn(n.muddat)}
        {n.masul_nom && ` · ${t('mas’ul')}: ${n.masul_nom}`}
      </p>
      {n.asos_ref && <p className="m-0 text-xs text-text-dim">{t('Bildirilgan hujjat')}: {n.asos_ref}</p>}
      {n.yopish_ref && <p className="m-0 text-xs text-text-dim">{t('Yopilgan hujjat')}: {n.yopish_ref}</p>}
      {n.izoh && <p className="m-0 text-xs text-text-dim">{t('Izoh')}: {n.izoh}</p>}
      <div className="flex flex-wrap gap-2">
        {(k.yozaOladi ? OTISH[n.holat] : []).map((h) => <button key={h} type="button" disabled={band} className={`${tugma} ${h === 'bartaraf' || h === 'tasdiqlandi' ? 'fz-btn--primary' : ''}`} onClick={() => onOtish(n, h)}>{AMAL[h]()}</button>)}
      </div>
    </li>
  );
}

export function ShartnomaKafolat({ kompaniyaId, shartnomaId, ochiq = 0 }: { kompaniyaId: number | null; shartnomaId: number; /** Tashqaridan «och» buyrug'i: har bosishda son oshadi. */ ochiq?: number }) {
  const [ochildi, setOchildi] = useState(ochiq > 0);
  const quti = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (ochiq > 0) { setOchildi(true); quti.current?.scrollIntoView?.({ block: 'start' }); } }, [ochiq]);
  const [r, setR] = useState<KafNatija<KafolatHolati> | null>(null);
  const [f, setF] = useState<NuqsonShakl | null>(null);
  const [yopiqlar, setYopiqlar] = useState(false);
  const [band, setBand] = useState(false);
  const navbat = useRef(0);
  const op = useAmalId();
  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const men = ++navbat.current;
    const x = await shartnomaKafolatOl(kompaniyaId, shartnomaId);
    if (navbat.current === men) setR(x);
  }, [kompaniyaId, shartnomaId]);
  useEffect(() => {
    if (!ochildi) return undefined;
    setR(null); setF(null);
    void yukla();
    return () => { navbat.current += 1; };
  }, [ochildi, yukla]);

  const yubor = async (ish: KafAmal, matn: string) => {
    setBand(true);
    const x = await ish();
    setBand(false);
    if (!x.ok) { toast(kafolatXatoMatni(x), 'danger'); if (x.code === 'VERSIYA_ESKIRGAN' || x.code === 'OTISH_NOTOGRI') void yukla(); return false; }
    op.tozala(); kamchilikKeshiniTozala(); toast(matn, 'ok'); void yukla();
    return true;
  };
  const saqla = async () => {
    if (!kompaniyaId || !r?.ok || !f || band) return;
    const x = shaklXatosi(f, r.natija);
    if (x) { toast(kafolatXatoMatni({ code: x }), 'danger'); return; }
    const yoki = (s: string) => s.trim() || null;
    const yuk = { shartnoma_id: shartnomaId, obyekt_id: r.natija.obyektlar.length === 1 ? r.natija.obyektlar[0].id : Number(f.obyekt) || null, sarlavha: f.sarlavha.trim(), tavsif: yoki(f.tavsif), joy: yoki(f.joy),
      muddat: f.muddat, aniqlangan_sana: f.topilgan || r.natija.bugun, asos_ref: yoki(f.asos), masul_nom: yoki(f.masul) };
    if (await yubor(() => kafolatNuqsonYoz(kompaniyaId, yuk, op(yuk)), t('Nuqson yozildi'))) setF(null);
  };
  const otish = async (n: KafolatNuqson, holat: NuqsonHolat) => {
    if (!kompaniyaId || band) return;
    let izoh: string | null = null; let hujjat: string | null = null;
    if (holat === 'tasdiqlandi') {
      hujjat = await matnSora({ matn: t('Tuzatilgani qaysi hujjat bilan tasdiqlandi (dalolatnoma raqami va sanasi)?'), tasdiqMatni: t('Nuqsonni yopish') });
      if (hujjat == null) return;
      if (hujjat.trim().length < 3) { toast(kafolatXatoMatni({ code: 'HUJJAT_KERAK' }), 'danger'); return; }
    } else if (holat === 'ochiq' || holat === 'bekor') {
      izoh = await matnSora({ matn: holat === 'bekor' ? t('Nega bekor qilinadi?') : t('Nima tuzatilmagan?'), tasdiqMatni: AMAL[holat]() });
      if (izoh == null) return;
      if (izoh.trim().length < 3) { toast(kafolatXatoMatni({ code: 'IZOH_KERAK' }), 'danger'); return; }
    }
    const yuk = { nuqson_id: n.id, holat, versiya: n.versiya, izoh: izoh?.trim() ?? null, hujjat_ref: hujjat?.trim() ?? null };
    await yubor(() => kafolatNuqsonOtish(kompaniyaId, yuk, op(yuk)), t('Saqlandi'));
  };

  const k = r?.ok ? r.natija : null;
  const maydon = (kalit: keyof NuqsonShakl, nom: string, uzun = 200) => (
    <label className={yorliq}>{nom}<input className={kirish} maxLength={uzun} value={f![kalit]} onChange={(e) => setF({ ...f!, [kalit]: e.target.value })} /></label>);
  const korinadi = k ? k.nuqsonlar.filter((n) => yopiqlar || (n.holat !== 'tasdiqlandi' && n.holat !== 'bekor')) : [];
  const obyektQabuli = k != null && k.qabul == null && qabulBor(k);
  const boshmi = k != null && korinadi.length === 0 && qabulBor(k);
  const yopiqSoni = k ? k.nuqsonlar.length - k.nuqsonlar.filter((n) => n.holat !== 'tasdiqlandi' && n.holat !== 'bekor').length : 0;

  return (
    <details ref={quti} open={ochildi} onToggle={(e) => setOchildi((e.currentTarget as HTMLDetailsElement).open)} className="fz-panel text-[12.5px]" data-testid="shartnoma-kafolat">
      <summary className="min-h-[44px] cursor-pointer py-2 text-[13px] font-semibold"><ShieldCheck size={14} className="mr-1.5 inline text-text-mute" aria-hidden />{t('Kafolat davri nuqsonlari')}</summary>
      {ochildi && !r && <div className="skel h-24 rounded-md" aria-busy="true" />}
      {ochildi && r && !r.ok && <p role="alert" className="m-0 text-text-mute" data-testid="kafolat-xato">{t('Kafolat nuqsonlari o‘qilmadi')}: {kafolatXatoMatni(r)}</p>}
      {ochildi && k && (
        <div className="flex flex-col gap-3">
          <div data-testid="kafolat-asos">
            {k.qabul && <>{t('Yakuniy qabul')}: <b>{sanaMatn(k.qabul)}</b> · {t('kafolat tugashi')}: <b>{k.tugash ? sanaMatn(k.tugash) : t('noma‘lum: kafolat muddati belgilanmagan')}</b>{k.tugash && ` · ${k.tugash <= k.bugun ? t('tugagan') : t('davom etmoqda')}`}</>}
            {obyektQabuli && <ul className="m-0 flex list-none flex-col gap-1 p-0">{k.obyektlar.map((o) => <li key={o.id}>{o.nom}: {o.qabul ? <>{t('Yakuniy qabul')} {sanaMatn(o.qabul)} · {t('kafolat tugashi')}: {o.tugash ? sanaMatn(o.tugash) : t('noma‘lum: kafolat muddati belgilanmagan')}</> : t('hali qabul qilinmagan')}</li>)}</ul>}
            {!qabulBor(k) && <span className="text-text-mute">{t('Yakuniy qabul sanasi yozilmagan: kafolat davri boshlanmagan. Hozirgi kamchiliklar zamechaniya bo‘lib yoziladi.')}</span>}
          </div>
          <KafolatOgohiKorinish k={k} />
          {k.yozaOladi && qabulBor(k) && !f && <button type="button" className={`${tugma} self-start`} onClick={() => setF({ ...BOSH, topilgan: k.bugun })}>{t('Nuqson yozish')}</button>}
          {f && (
            <form className="flex flex-col gap-2" data-testid="kafolat-shakl" onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
              <p className="m-0 text-text-mute">{k.yonalish === 'debitor' ? t('Nuqsonni buyurtmachi bildirgan, kompaniyamiz tuzatadi.') : t('Nuqsonni kompaniyamiz bildiradi, subpudratchi tuzatadi.')}</p>
              {k.obyektlar.length > 1 && (
                <label className={yorliq}>{t('Obyekt')}
                  <select className={kirish} value={f.obyekt} onChange={(e) => setF({ ...f, obyekt: e.target.value })}>
                    <option value="">{t('Obyektni tanlang')}</option>{k.obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
                  </select></label>)}
              {maydon('sarlavha', t('Nuqson'))}
              <label className={yorliq}>{t('Tafsilot')}<textarea className={kirish} rows={2} maxLength={2000} value={f.tavsif} onChange={(e) => setF({ ...f, tavsif: e.target.value })} /></label>
              {maydon('joy', t('Joyi'))}
              <div className="grid grid-cols-2 gap-2">
                <label className={yorliq}>{t('Topilgan sana')}<input type="date" className={kirish} max={k.bugun} value={f.topilgan} onChange={(e) => setF({ ...f, topilgan: e.target.value })} /></label>
                <label className={yorliq}>{t('Tuzatish muddati')}<input type="date" className={kirish} value={f.muddat} onChange={(e) => setF({ ...f, muddat: e.target.value })} /></label>
              </div>
              {maydon('asos', t('Xat yoki dalolatnoma (raqami, sanasi)'), 300)}
              {maydon('masul', t('Tuzatadigan odam'), 120)}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={`${tugma} fz-btn--primary`} disabled={band}>{t('Nuqsonni saqlash')}</button>
                <button type="button" className={tugma} disabled={band} onClick={() => setF(null)}>{t('Yopish')}</button>
              </div>
            </form>)}
          {korinadi.length > 0 && <ul className="m-0 flex list-none flex-col gap-2 p-0">{korinadi.map((n) => <Nuqson key={n.id} n={n} k={k} band={band} onOtish={(x, h) => void otish(x, h)} />)}</ul>}
          {boshmi && <p className="m-0 text-text-mute" data-testid="kafolat-bosh">{t('Ochiq nuqson yo‘q.')}</p>}
          {yopiqSoni > 0 && <button type="button" className={`${tugma} self-start`} onClick={() => setYopiqlar(!yopiqlar)}>{yopiqlar ? t('Yopilganlarni yashirish') : t('Yopilganlarni ko‘rsatish ({n})', { n: yopiqSoni })}</button>}
          {k.sonlar.jami > k.nuqsonlar.length && <p className="m-0 text-text-mute" data-testid="kafolat-kesilgan">{t('Jami {n} ta nuqson, bu yerda {k} tasi: avval yopilmaganlari.', { n: k.sonlar.jami, k: k.nuqsonlar.length })}</p>}
          {k.yopiqObyektSoni > 0 && <p className="m-0 text-text-mute">{t('Shartnomaning {n} ta obyekti sizga yopiq, ularning nuqsonlari bu yerda ko‘rinmaydi.', { n: k.yopiqObyektSoni })}</p>}
        </div>)}
    </details>
  );
}
