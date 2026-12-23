/**
 * IshJurnali.tsx — «Ish jurnali»: prorabning kunlik ekrani va «Общий журнал работ» (.xlsx).
 * Kun tizimdagi ma'lumotdan o'zi to'ladi (fakt, tabel, naryad, reyslar, ombor kirimi, АОСР, laboratoriya, remark, foto);
 * prorab faqat tizim bilmaydigan narsani qo'shadi: ob-havo, sharoit, to'xtab qolish va sababi, izoh. Telefon: 390 px, katta tugmalar.
 * Manbalar davr uchun bir marta o'qiladi; o'qib bo'lmagani «ma'lumot yo'q» deb ko'rinadi (0 emas). Qo'shimchalar — brauzer qoralamasi.
 * Hujjat tomonlari/mas'ullar obyekt reestridan (manba ko'rsatiladi, «O‘zgartirish» — Hujjat imzolari paneli).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { sbObyektManzilOl } from '../../api/t2-aosr';
import { shartnomaLiniyaOl } from '../../api/t2-shartnoma-liniya';
import { ishJurnaliManbalari } from '../../api/t2-ish-jurnali';
import { HujjatTomonlariPanel, useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { jurnalYigish, kunBoshmi, BOLIM_NOMI, davrYaroqlimi, type JurnalModeli, type ManbaToplam } from '../../lib/ish-jurnali/yigish';
import { PROSTOY_SABAB_NOMI, type ProstoySabab } from '../../lib/quruvchi/maydon';
import { bushQoshimcha, qoshimchaOl, qoshimchaYoz, type KunQoshimcha, type QoshimchaXarita } from '../../lib/ish-jurnali/qoshimcha';
import { t } from '../../i18n/til';
import { Bolim } from './tomon-ui';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

const oldingi = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const kattaInp = `${inp} mt-1 block min-h-[44px] w-full text-base`;
const kattaTugma = `${tugmaAsosiy} min-h-[48px] w-full text-base`;
/** Token kaliti qarori egasidan kutilmoqda: null bo'lguncha Excel berilmaydi (fayl faqat hujjatTokenBilan orqali beriladi). */
const TOKEN_KODI: string | null = null;
const nomOl = (nomlar: object, rol: string): string => { const v = Object.entries(nomlar).find(([k]) => k === rol)?.[1]; return typeof v === 'string' ? v : ''; };
const MASUL_ROL: Array<[string, string]> = [['zakazchik', 'Buyurtmachi'], ['pudratchi', 'Pudratchi'], ['texnadzor', 'Texnik nazorat'], ['loyihachi', 'Loyihachi']];

function Qator({ nom, children, yoq }: { nom: string; children?: React.ReactNode; yoq?: string }) {
  return (
    <li className="rounded border border-border p-2 text-sm" data-testid="jurnal-bolim">
      <div className="text-xs font-semibold text-text-dim">{t(nom)}</div>
      {yoq ? <div className="text-text-dim" data-testid="malumot-yoq">{t('ma’lumot yo‘q')} <span className="text-[11px]">({yoq})</span></div> : children}
    </li>
  );
}

export function IshJurnali({ kompaniyaId, kompaniyaNom }: { kompaniyaId: number; kompaniyaNom: string | null }) {
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [globalId] = useGlobalObyektId();
  const bugun = bugunToshkent();
  const [gacha, setGacha] = useState(bugun);
  const [dan, setDan] = useState(oldingi(bugun, 13));
  const [kun, setKun] = useState(bugun);
  const [manba, setManba] = useState<ManbaToplam | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [xarita, setXarita] = useState<QoshimchaXarita>({});
  const [manzil, setManzil] = useState<string | null>(null);
  const [shartnoma, setShartnoma] = useState<string | null>(null);
  const [raqam, setRaqam] = useState('');
  const [nomlar, saqlaNomlar, tafsilot] = useHujjatTomonlari(kompaniyaId, obyektId);
  const obyektNom = obyektlar.find((o) => o.id === obyektId)?.nom ?? null;
  const joriyKalit = useRef('');

  useEffect(() => { let b = false; void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => { if (!b && r.ok && Array.isArray(r.qatorlar)) setObyektlar(r.qatorlar.map((o) => ({ id: o.id, nom: o.nom }))); }); return () => { b = true; }; }, [kompaniyaId]);
  useEffect(() => { if (obyektId == null && globalId != null && obyektlar.some((o) => o.id === globalId)) setObyektId(globalId); }, [globalId, obyektlar, obyektId]);
  useEffect(() => { if (obyektId != null) setXarita(qoshimchaOl(globalThis.localStorage, kompaniyaId, obyektId)); else setXarita({}); }, [kompaniyaId, obyektId]);
  useEffect(() => {
    if (obyektId == null) return; let b = false;
    void Promise.all([sbObyektManzilOl(obyektId).catch(() => null), shartnomaLiniyaOl(kompaniyaId).catch(() => null)]).then(([m, l]) => {
      if (b) return; setManzil(m);
      const lin = l && l.ok ? l.natija : null; const ob = lin?.obyektlar.find((o) => o.id === obyektId); const sh = lin?.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
      setShartnoma(sh ? `№ ${sh.raqam}${sh.nom ? `, ${sh.nom}` : ''}` : null);
    });
    return () => { b = true; };
  }, [kompaniyaId, obyektId]);

  const yukla = useCallback(async () => {
    if (obyektId == null || obyektNom == null) return;
    const kalit = `${obyektId}:${dan}:${gacha}`; joriyKalit.current = kalit;
    setYuklanmoqda(true);
    const m = await ishJurnaliManbalari({ kompaniyaId, obyektId, obyektNom, dan, gacha });
    if (joriyKalit.current === kalit) { setManba(m); setYuklanmoqda(false); }
  }, [kompaniyaId, obyektId, obyektNom, dan, gacha]);
  useEffect(() => { setManba(null); void yukla(); }, [yukla]);

  const davrYaroqli = davrYaroqlimi(dan, gacha);
  const model: JurnalModeli | null = useMemo(() => (manba && davrYaroqli ? jurnalYigish(manba, dan, gacha) : null), [manba, dan, gacha, davrYaroqli]);
  const k = model?.kunlar.find((x) => x.sana === kun);
  const q = xarita[kun] ?? bushQoshimcha();
  const ozgar = (n: Partial<KunQoshimcha>) => {
    if (obyektId == null) return;
    const yangi = { ...xarita, [kun]: { ...q, ...n, tasdiq: n.tasdiq ?? false } }; // tahrir kunni qayta tasdiqlashni talab qiladi
    setXarita(yangi); qoshimchaYoz(globalThis.localStorage, kompaniyaId, obyektId, yangi);
  };
  const tasdiqla = () => { if (obyektId == null) return; const yangi = { ...xarita, [kun]: { ...q, tasdiq: true } }; setXarita(yangi); qoshimchaYoz(globalThis.localStorage, kompaniyaId, obyektId, yangi); toast(t('Kun tasdiqlandi'), 'ok'); };
  const yoq = (kalit: keyof ManbaToplam) => { const x = manba?.[kalit]; return x && !x.ok ? x.sabab : undefined; };

  const masullar = useMemo(() => MASUL_ROL.map(([rol, nom]) => {
    const e = tafsilot?.imzochilar.find((x) => x.rol === rol)?.effektiv;
    const qiymat = e ? [e.tashkilot, e.lavozim, e.fio].map((x) => (x ?? '').trim()).filter(Boolean).join(', ') : nomOl(nomlar, rol);
    const man = e ? (e.manba === 'ozi' ? 'imzochilar reestri (o‘zi tayinlagan)' : 'imzochilar reestri (kiritilgan)') : qiymat ? 'shartnoma yoki kompaniya profili' : '';
    return { rol, nom, qiymat, man };
  }), [tafsilot, nomlar]);

  const yuklab = async () => {
    if (!model || obyektId == null || TOKEN_KODI == null) return;
    const { jurnalYoz } = await import('../../lib/ish-jurnali/hujjat');
    const { downloadBlob } = await import('../../lib/construction-document-control/export/download-helper');
    const ru: Record<string, string> = { zakazchik: 'Заказчик', pudratchi: 'Подрядчик', texnadzor: 'Технический надзор', loyihachi: 'Проектная организация' };
    const r = jurnalYoz({
      model, qoshimcha: xarita, obyekt: obyektNom, manzil, shartnoma, raqam: raqam.trim() || null,
      tomonlar: { zakazchik: nomlar.zakazchik, pudratchi: nomlar.pudratchi || kompaniyaNom || undefined, texnadzor: nomlar.texnadzor, loyihachi: nomlar.loyihachi },
      masullar: masullar.map((x) => ({ rol: ru[x.rol] ?? x.rol, nom: x.qiymat || null, manba: x.man ? t(x.man) : null })),
    });
    const tk = await hujjatTokenBilan({ kompaniyaId, bytes: r.bytes, hujjat: TOKEN_KODI, sabab: `Общий журнал работ · ${obyektNom ?? ''} · ${dan} - ${gacha}`, obyekt: obyektId }, () => downloadBlob(r.bytes, r.faylNomi));
    if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
    toast(r.yetishmaydi ? t('Hujjat yuklandi; ba’zi bo‘limlar bo‘sh qoldi') : t('Hujjat yuklandi'), 'ok');
  };

  return (
    <Bolim sarlavha={t('Ish jurnali')}>
      <p className="mb-2 text-xs text-text-dim">{t('Kun tizimdagi ma’lumotdan o‘zi to‘ladi. Siz faqat tizim bilmaydigan narsani qo‘shasiz va kunni tasdiqlaysiz.')}</p>
      <div className="grid gap-2 md:grid-cols-4">
        <label className="text-xs text-text-dim md:col-span-2">{t('Obyekt')}
          <select className={kattaInp} value={obyektId ?? ''} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— obyektni tanlang —')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select></label>
        <label className="text-xs text-text-dim">{t('Kun')}
          <input type="date" className={kattaInp} value={kun} min={dan} max={gacha} onChange={(e) => e.target.value && setKun(e.target.value)} /></label>
      </div>
      {obyektId == null && <p className="mt-2 text-sm text-text-dim">{t('Avval obyektni tanlang.')}</p>}
      {obyektId != null && (
        <>
          {yuklanmoqda && <p className="mt-2 text-xs text-text-dim" role="status">{t('Yuklanmoqda…')}</p>}
          <section className="mt-3 space-y-2" aria-label={t('Kun ma’lumoti')}>
            <div className="text-sm font-semibold">{t('Tizimdan to‘lgan')} · {kun.split('-').reverse().join('.')}{k == null && manba && !yuklanmoqda && <span className="ml-2 text-xs font-normal text-text-dim">{t('Bu kunda tizimda yozuv yo‘q')}</span>}</div>
            <ul className="grid gap-2 md:grid-cols-2">
              <Qator nom="Bajarilgan ishlar" yoq={yoq('fakt')}>{k?.ishlar.length ? <ul>{k.ishlar.map((i) => <li key={`${i.kod}${i.nom}`}>{i.kod ? `${i.kod} ` : ''}{i.nom}: <b>{i.hajm}</b> {i.birlik ?? ''}</li>)}</ul> : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Odamlar (tabel)" yoq={yoq('odam')}>{k?.odamlar.length ? <span><b>{k.odamlar.length}</b> {t('kishi')}: {k.odamlar.join(', ')}</span> : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Brigadalar (naryad)" yoq={yoq('naryad')}>{k?.brigadalar.length ? k.brigadalar.map((b) => [b.usta, b.brigada].filter(Boolean).join(' / ')).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Texnika (reyslar)" yoq={yoq('texnika')}>{k?.texnika.length ? k.texnika.map((x) => [x.nom, x.raqam, x.haydovchi].filter(Boolean).join(', ')).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Kelgan materiallar" yoq={yoq('material')}>{k?.materiallar.length ? k.materiallar.map((x) => `${x.nomi} — ${x.hajm} ${x.birlik}`).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Yashirin ishlar dalolatnomalari" yoq={yoq('aosr')}>{k?.aosr.length ? k.aosr.map((x) => [x.raqam ? `№ ${x.raqam}` : null, x.nom].filter(Boolean).join(' ')).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Laboratoriya natijalari" yoq={yoq('lab')}>{k?.lab.length ? k.lab.map((x) => `${x.raqam}: ${x.natija}`).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Remark va predpisaniyalar" yoq={yoq('murojaat')}>{k?.berilgan.length || k?.yopilgan.length ? <span>{t('berilgan')}: <b>{k?.berilgan.length ?? 0}</b> · {t('yopilgan')}: <b>{k?.yopilgan.length ?? 0}</b></span> : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Foto-dalil" yoq={yoq('foto')}>{k?.fotoSoni ? <b>{k.fotoSoni}</b> : <span className="text-text-dim">—</span>}</Qator>
              {manba?.prostoy && <Qator nom="To‘xtalishlar" yoq={yoq('prostoy')}>{k?.prostoylar?.length ? k.prostoylar.map((x) => `${t(PROSTOY_SABAB_NOMI[x.sabab as ProstoySabab] ?? x.sabab)}: ${x.soat} ${t('soat')}${x.ish ? ` (${x.ish})` : ''}`).join('; ') : <span className="text-text-dim">—</span>}</Qator>}
            </ul>
          </section>

          <section className="mt-3 space-y-2" aria-label={t('Siz qo‘shasiz')}>
            <div className="text-sm font-semibold">{t('Siz qo‘shasiz')} <span className="text-xs font-normal text-text-dim">({t('brauzerda saqlanadi')})</span></div>
            <div className="grid gap-2 md:grid-cols-4">
              <label className="text-xs text-text-dim">{t('Ob-havo')}<input className={kattaInp} value={q.obHavo} onChange={(e) => ozgar({ obHavo: e.target.value })} /></label>
              <label className="text-xs text-text-dim">{t('Harorat')}<input className={kattaInp} value={q.harorat} inputMode="text" onChange={(e) => ozgar({ harorat: e.target.value })} /></label>
              <label className="text-xs text-text-dim md:col-span-2">{t('Ish sharoiti')}<input className={kattaInp} value={q.sharoit} onChange={(e) => ozgar({ sharoit: e.target.value })} /></label>
              <label className="text-xs text-text-dim">{t('To‘xtab qolish, soat')}
                <input className={kattaInp} inputMode="decimal" key={`${kun}:${q.toxtashSoat}`} defaultValue={q.toxtashSoat ?? ''}
                  onBlur={(e) => { const x = e.target.value.replace(',', '.').trim(); const n = x ? Number(x) : null; ozgar({ toxtashSoat: n != null && Number.isFinite(n) && n >= 0 ? n : null }); }} /></label>
              <label className="text-xs text-text-dim md:col-span-3">{t('To‘xtab qolish sababi')}<input className={kattaInp} value={q.toxtash} onChange={(e) => ozgar({ toxtash: e.target.value })} /></label>
              <label className="text-xs text-text-dim md:col-span-4">{t('Izoh')}<textarea className={`${kattaInp} h-20`} value={q.izoh} onChange={(e) => ozgar({ izoh: e.target.value })} /></label>
            </div>
            <button type="button" className={kattaTugma} onClick={tasdiqla} disabled={q.tasdiq}>{q.tasdiq ? t('Kun tasdiqlangan') : kunBoshmi(k) ? t('Kunni tasdiqlash (tizimda yozuv yo‘q)') : t('Kunni tasdiqlash')}</button>
          </section>

          <section className="mt-4 space-y-2 border-t border-border pt-3" aria-label={t('Hujjat')}>
            <div className="text-sm font-semibold">{t('Общий журнал работ (.xlsx)')}</div>
            <div className="grid gap-2 md:grid-cols-4">
              <label className="text-xs text-text-dim">{t('Davr: dan')}<input type="date" className={kattaInp} value={dan} max={gacha} onChange={(e) => e.target.value && setDan(e.target.value)} /></label>
              <label className="text-xs text-text-dim">{t('Davr: gacha')}<input type="date" className={kattaInp} value={gacha} min={dan} onChange={(e) => e.target.value && setGacha(e.target.value)} /></label>
              <label className="text-xs text-text-dim">{t('Jurnal raqami')}<input className={kattaInp} value={raqam} onChange={(e) => setRaqam(e.target.value)} /></label>
            </div>
            {!davrYaroqli && <p className="text-xs text-danger" role="alert">{t('Davr noto‘g‘ri yoki 62 kundan uzun.')}</p>}
            <ul className="space-y-1 text-xs" aria-label={t('Mas’ul shaxslar')}>
              {masullar.map((x) => <li key={x.rol} data-testid={`masul-${x.rol}`}><b>{t(x.nom)}:</b> {x.qiymat || <span className="text-text-dim">{t('kiritilmagan')}</span>}{x.man && <span className="text-text-dim"> · {t(x.man)}</span>}</li>)}
            </ul>
            <HujjatTomonlariPanel qiymat={nomlar} onChange={saqlaNomlar} tafsilot={tafsilot} />
            {model && <p className="text-xs text-text-dim" data-testid="jurnal-jami">{t('Jami')}: {model.jami.length ? model.jami.map((j) => `${j.hajm} ${j.birlik}`.trim()).join(' · ') : '—'} · {t('kun')}: {model.kunlar.length}</p>}
            {model && model.yoq.length > 0 && <p className="text-xs text-text-dim">{t('Ma’lumot yo‘q bo‘limlar')}: {model.yoq.map((y) => t(BOLIM_NOMI[y.bolim])).join(', ')}</p>}
            <button type="button" className={kattaTugma} disabled={!model || yuklanmoqda || TOKEN_KODI == null} onClick={() => void yuklab()}>{t('Hujjatni yuklab olish (.xlsx)')}</button>
            {TOKEN_KODI == null && <p className="text-xs text-text-dim" data-testid="token-kutilmoqda">{t('Yuklab olish o‘chirilgan: token kaliti qarori kutilmoqda.')}</p>}
            <button type="button" className={`${tugma} min-h-[44px]`} onClick={() => void yukla()}>{t('Yangilash')}</button>
          </section>
        </>
      )}
    </Bolim>
  );
}
