/**
 * OyniTopshirish - oylik topshirish to'plami bitta oynada: F-2 -> to'siqlar -> F-3 -> ijro hujjatlari -> ekranda ko'rish -> yuborish.
 * Mavjud o'qishlar va mavjud yuborish oqimi (ZakazchigaYuborish). Yangi hisob va yozuv yo'q.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, HelpCircle } from 'lucide-react';
import { aosrQamrovOl } from '../../api/t2-nazorat';
import { sbAosrV2Ol, sbLabProtokollarOl } from '../../api/t2-ijro';
import { aosrSinovHolatiOl } from '../../api/t2-lab-sorov';
import { ijroRoyxatOl, nazoratRoyxatOl } from '../../api/t2-sifat';
import { subAktlarOl } from '../../api/t2-sub';
import { BuyurtmachiEtirozlari } from './BuyurtmachiEtirozlari';
import { hujjatKorinishOl } from '../../api/hujjat-yarat';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import type { KorinishVaraq } from '../../lib/hujjat-yozuvchi/korinish';
import { ilovaHujjatlar, kamchilikQatorlari, reestrVaraq, shuOySubAktlar, soprovodVaraq, tayyorlik, tekshiruvlar, type TekshiruvKodi, type TopshirishManba } from '../../lib/oy-topshirish';
import { ZakazchigaYuborish } from '../zakazchik/ZakazchigaYuborish';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

const NOMI: Record<TekshiruvKodi, { ok: string; yoq: string; yol?: string }> = {
  tasdiq: { ok: 'F-2 tasdiqlangan', yoq: 'F-2 hali tasdiqlanmagan' },
  fakt: { ok: 'Hamma qatorda fakt bor', yoq: 'Faktsiz qatorlar', yol: '/admin/fakt' },
  ortiqcha: { ok: 'Hajm faktdan oshmagan', yoq: 'F-2 hajmi faktdan katta', yol: '/admin/fakt' },
  aosr: { ok: 'Yashirin ishlarda AOSR bor', yoq: 'AOSR yetishmaydi yoki imzolanmagan', yol: '/admin/aosr' },
  lab: { ok: 'Laboratoriya natijalari joyida', yoq: 'Laboratoriya natijasi mos emas yoki kutilmoqda', yol: '/admin/aosr' },
  pasport: { ok: 'Kirim materiallarida pasport bor', yoq: 'Pasporti yo‘q kirim materiallari' },
};

type Props = {
  kompaniyaId: number; obyektId: number; obyektNom: string;
  akt: { id: number; raqam: string | null; oy: string; tasdiqlangan: boolean };
  /** Buyurtmachiga yuborish mumkin (tasdiqlangan va import manbali emas). */
  yuborishMumkin: boolean;
  /** Shaxsiy rejim: «tasdiqlangan» emas, «yakunlangan». */
  shaxsiy?: boolean;
};

export function OyniTopshirish({ kompaniyaId, obyektId, obyektNom, akt, yuborishMumkin, shaxsiy }: Props) {
  const [manba, setManba] = useState<TopshirishManba | null>(null);
  const [korish, setKorish] = useState<KorinishVaraq[] | null>(null);
  const [band, setBand] = useState(false);
  const [urinish, setUrinish] = useState(0);
  const oy = akt.oy.slice(0, 7);
  const [oqilmadi, setOqilmadi] = useState(false);
  const avtoUrindi = useRef(false);

  useEffect(() => {
    let faol = true;
    let qayta: ReturnType<typeof setTimeout> | undefined;
    setManba(null);
    void Promise.all([
      aosrQamrovOl(kompaniyaId, { aktId: akt.id }).catch(() => null),
      sbAosrV2Ol(kompaniyaId, obyektId).catch(() => null),
      aosrSinovHolatiOl(kompaniyaId, obyektId).catch(() => null),
      sbLabProtokollarOl(kompaniyaId, obyektId).catch(() => null),
      nazoratRoyxatOl(kompaniyaId, obyektId).catch(() => null),
      ijroRoyxatOl(kompaniyaId, obyektId).catch(() => null),
      subAktlarOl(kompaniyaId, 'kelgan').catch(() => null),
    ]).then(([q, a, s, p, n, i, sb]) => {
      if (!faol) return;
      /* Birinchi yuklashda (sovuq server) o'qish yiqilsa - bir marta o'zi qayta o'qiydi. */
      const yiqildi = [q, a, s, p, n, i].some((x) => !x?.ok);
      if (yiqildi && !avtoUrindi.current) { avtoUrindi.current = true; qayta = setTimeout(() => setUrinish((x) => x + 1), 1500); }
      setOqilmadi(yiqildi);
      setManba({
        tasdiqlangan: akt.tasdiqlangan, oy,
        qamrov: q?.ok && Array.isArray(q.natija?.qatorlar) && q.natija.xulosa ? q.natija : null,
        aosrlar: a?.ok && Array.isArray(a.qatorlar) ? a.qatorlar : null,
        sinov: s?.ok && Array.isArray(s.natija) ? s.natija : null,
        protokollar: p?.ok && Array.isArray(p.qatorlar) ? p.qatorlar : null,
        nazorat: n?.ok ? n.data : null,
        ijro: i?.ok ? i.data : null,
        subAktlar: sb?.ok && Array.isArray(sb.natija?.aktlar) ? sb.natija.aktlar : null,
        obyektId,
      });
    });
    return () => { faol = false; clearTimeout(qayta); };
  }, [kompaniyaId, obyektId, akt.id, akt.tasdiqlangan, oy, urinish]);

  const tek = useMemo(() => (manba ? tekshiruvlar(manba) : []), [manba]);
  const hujjatlar = useMemo(() => (manba ? ilovaHujjatlar(manba) : []), [manba]);
  const tay = tayyorlik(tek);
  const yollar = useMemo(() => (manba ? kamchilikQatorlari(manba, obyektId) : {}), [manba, obyektId]);
  const sublar = useMemo(() => (manba ? shuOySubAktlar(manba.subAktlar, obyektId, manba.oy) : []), [manba, obyektId]);
  const kamchiliklar = tek.filter((x) => x.holat !== 'ok' && x.kod !== 'tasdiq').map((x) => (x.holat === 'nomalum' ? (x.soni ? t('Akt bor, akt hajmi noma’lum: {n} ta ish', { n: x.soni }) : `${NOMI[x.kod].yoq}: ${t('tekshirib bo‘lmadi')}`) : NOMI[x.kod].yoq));

  /* To'plam to'liq bo'lsa hujjat o'zi tayyorlanadi - «ko'rish» kutmasdan ochiladi. */
  const [tayyorF2, setTayyorF2] = useState<KorinishVaraq[] | null>(null);
  const toliq = tay.jami > 0 && tay.bajarildi === tay.jami;
  useEffect(() => {
    setTayyorF2(null);
    if (!toliq) return;
    let faol = true;
    void hujjatKorinishOl({ kompaniyaId, obyektId, tur: 'f2', parametrlar: { akt_id: akt.id } }).then((r) => { if (faol && r?.ok) setTayyorF2(r.varaqlar); }).catch(() => undefined);
    return () => { faol = false; };
  }, [toliq, kompaniyaId, obyektId, akt.id]);

  const toplam = useCallback(async () => {
    setBand(true);
    try {
      let aytildi = false;
      const r = tayyorF2 ? { ok: true as const, varaqlar: tayyorF2 } : await hujjatKorinishOl({ kompaniyaId, obyektId, tur: 'f2', parametrlar: { akt_id: akt.id }, onTayyorlanmoqda: () => { if (!aytildi) { aytildi = true; toast(t('Hujjat birinchi marta tayyorlanmoqda — o‘zi ochiladi, bosish shart emas.'), 'ok'); } } });
      if (!r.ok) toast(r.xabar, 'danger', undefined, 9000);
      const bosh = { obyekt: obyektNom, oy, raqam: akt.raqam };
      setKorish([soprovodVaraq(hujjatlar, bosh), ...(r.ok ? r.varaqlar : []), reestrVaraq(hujjatlar, bosh)]);
    } catch { toast(t('Hujjatni ko‘rsatib bo‘lmadi.'), 'danger'); } finally { setBand(false); }
  }, [kompaniyaId, obyektId, akt.id, akt.raqam, hujjatlar, obyektNom, oy, tayyorF2]);

  if (!manba) return <div className="skel h-32 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  return (
    <section className="fz-card p-3" data-testid="oyni-topshirish" aria-label={t('Oyni topshirish')}>
      {korish && <BepulKorish varaqlar={korish} sarlavha={`${obyektNom} · ${oy}`} onClose={() => setKorish(null)} />}
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold">{t('Oyni topshirish')}: {oy}</h3>
        <span className={`fz-chip ${tay.bajarildi === tay.jami ? 'fz-chip--ok' : 'fz-chip--warn'}`} data-testid="tayyorlik">{t('Tayyor: {a} / {j}', { a: tay.bajarildi, j: tay.jami })}</span>
        <button type="button" className="fz-btn fz-btn--sm ml-auto" onClick={() => setUrinish((n) => n + 1)}>{t('Qayta tekshirish')}</button>
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={tay.foiz} aria-valuemin={0} aria-valuemax={100}>
        {tek.map((x) => <span key={x.kod} className="flex-1 border-r border-surface" style={{ background: x.holat === 'ok' ? 'var(--ok)' : x.holat === 'kamchilik' ? 'var(--warn)' : 'transparent' }} />)}
      </div>

      {oqilmadi && <p role="status" className="mt-2 text-[12px] text-warn">{t('Ayrim ma’lumot serverdan o‘qilmadi — shu bandlar tekshirilmadi. «Qayta tekshirish»ni bosing.')}</p>}

      <ul className="mt-2 grid gap-1 md:grid-cols-2">
        {tek.map((x) => (
          <li key={x.kod} className="rounded-lg border border-border px-2.5 py-1.5 text-[13px]" data-testid={`tekshiruv-${x.kod}`} data-holat={x.holat}>
            <div className="flex items-center gap-2">
              {x.holat === 'ok' ? <CheckCircle2 size={15} className="shrink-0 text-ok" /> : x.holat === 'kamchilik' ? <AlertTriangle size={15} className="shrink-0 text-warn" /> : <HelpCircle size={15} className="shrink-0 text-text-mute" />}
              <span className="min-w-0 flex-1">{t(shaxsiy && x.kod === 'tasdiq' && x.holat === 'ok' ? 'F-2 yakunlangan (pudratchi tomonidan, buyurtmachi tasdig‘i emas)' : x.holat === 'ok' ? NOMI[x.kod].ok : x.holat === 'nomalum' && x.soni ? 'Yashirin ishlar akti bor, hajmi tekshirilmagan' : NOMI[x.kod].yoq)}
                {x.holat === 'kamchilik' && x.kod !== 'tasdiq' && <b> — {x.soni}</b>}
                {x.holat === 'nomalum' && <span className="text-text-mute"> — {x.soni ? t('{n} ta ishda akt hajmi noma’lum', { n: x.soni }) : t('tekshirib bo‘lmadi')}</span>}</span>
              {x.holat === 'kamchilik' && NOMI[x.kod].yol && <Link className="text-[12px] text-accent underline" to={`${NOMI[x.kod].yol}?obyekt=${obyektId}${NOMI[x.kod].yol === '/admin/aosr' ? `&oy=${oy}` : ''}`}>{t('Tuzatish')}</Link>}
            </div>
            {(x.holat === 'kamchilik' || (x.holat === 'nomalum' && x.soni > 0)) && (yollar[x.kod]?.length ?? 0) > 0 && (
              <ul className="max-h-32 overflow-auto pl-6 text-[11.5px]" data-testid={`qatorlar-${x.kod}`}>
                {yollar[x.kod]!.map((q, i) => <li key={i} className="truncate"><Link className="text-accent underline" to={q.yol} title={q.nom}>{q.nom}</Link></li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <BuyurtmachiEtirozlari kompaniyaId={kompaniyaId} obyektId={obyektId} oy={oy} aktId={akt.id} qatorlar={manba.qamrov?.qatorlar ?? []} />

      {sublar.length > 0 && (
        <section className="mt-2 rounded-lg border border-border px-2.5 py-1.5 text-[13px]" data-testid="sub-aktlar" aria-label={t('Subpudratchi aktlari')}>
          <h4 className="font-medium">{t('Subpudratchi aktlari')}</h4>
          <ul>{sublar.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 break-words">{a.sub_nom} {a.raqam ? `№ ${a.raqam}` : ''}</span>
              {a.holat === 'qabul' ? <span className="fz-chip fz-chip--ok">{t('Qabul qilingan, to‘plamga kirdi')}</span>
                : <><span className="fz-chip fz-chip--warn">{a.holat === 'tuzatish' ? t('Tuzatishga qaytarilgan') : t('Qaroringizni kutmoqda')}</span><Link className="text-accent underline" to={`/admin/subpudrat?obyekt=${obyektId}`}>{t('Ochish')}</Link></>}
            </li>
          ))}</ul>
        </section>
      )}

      <details className="mt-2">
        <summary className="cursor-pointer text-[13px] font-medium">{t('Ilova qilinadigan hujjatlar: {n} ta', { n: hujjatlar.length })}</summary>
        <ul className="mt-1 max-h-44 space-y-0.5 overflow-auto text-[12px]">
          {hujjatlar.map((h, i) => <li key={i} className="break-words">{h.tur} {h.raqam ? `№ ${h.raqam}` : ''} {h.sana ? `· ${h.sana}` : ''} · {h.nom}{h.holat ? ` (${h.holat})` : ''}</li>)}
          {!hujjatlar.length && <li className="text-text-mute">{t('Hujjat topilmadi')}</li>}
        </ul>
      </details>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn" disabled={band} onClick={() => void toplam()}><Eye aria-hidden="true" />{t('To‘plamni ekranda ko‘rish')}</button>
        {tayyorF2 && <span className="fz-chip fz-chip--ok" data-testid="toplam-tayyor">{t('To‘plam tayyor')}</span>}
        {akt.tasdiqlangan && <Link className="fz-btn" to={`/admin/nakopitelniy?obyekt=${obyektId}&davr=${encodeURIComponent(akt.oy)}&f3=1`}>{t('F-3 (ma’lumotnoma)')}</Link>}
        {yuborishMumkin
          ? <ZakazchigaYuborish kompaniyaId={kompaniyaId} aktId={akt.id} kamchiliklar={kamchiliklar} />
          : <span className="text-[12px] text-warn" data-testid="yuborish-yopiq">{akt.tasdiqlangan ? t('Bu aktni bu yerdan yuborib bo‘lmaydi.') : t('Yuborish F-2 tasdiqlangach ochiladi.')}</span>}
      </div>
    </section>
  );
}
