import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { t } from '../../../i18n/til';
import type { Muammo, YuklashSanoq } from './xulosa';
import type { OldindanKorinish } from './korinish';

/** 3 bosqichli yo'l: Fayl tanlash → Tekshiruv → Import. `joriy` 3 bo'lsa — hammasi tayyor. */
export function YuklashQadamlari({ joriy }: { joriy: number }) {
  const nomlar = ['Fayl tanlash', 'Tekshiruv', 'Ko‘rib chiqish', 'Import', 'Natija'];
  return (
    <ol aria-label={t('Yuklash bosqichlari')} className="flex flex-wrap items-center gap-x-2 gap-y-1" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {nomlar.map((nom, i) => (
        <li key={nom} aria-current={i === joriy ? 'step' : undefined} className="flex items-center gap-2 text-[12.5px]"
          style={{ color: i <= joriy ? 'var(--text)' : 'var(--text-mute)', fontWeight: i === joriy ? 600 : 500 }}>
          <span className={`fz-chip ${i < joriy ? 'fz-chip--accent' : ''}`}
            style={i === joriy ? { background: 'var(--accent)', color: 'var(--on-accent)' } : undefined}>{i < joriy ? '✓' : i + 1}</span>
          {t(nom)}
          {i < nomlar.length - 1 && <span aria-hidden="true" className="mx-1 h-px w-6 bg-border" />}
        </li>
      ))}
    </ol>
  );
}

const IKON = { xato: XCircle, ogoh: AlertTriangle, info: Info } as const;
const SINF = { xato: 'fz-check__q--bad', ogoh: 'fz-check__q--warn', info: 'fz-check__q--ok' } as const;

/** Muammolar ro'yxati: oddiy o'zbekcha jumla, har birida «tafsilot» ochiladigan qism. */
export function MuammolarRoyxati({ muammolar, bosh }: { muammolar: readonly Muammo[]; bosh?: string }) {
  if (!muammolar.length) {
    return (
      <p className="flex items-center gap-2 text-[13px] text-success" data-testid="muammo-yoq">
        <CheckCircle2 size={16} aria-hidden="true" />{bosh ?? t('Muammo topilmadi.')}
      </p>
    );
  }
  return (
    <ul className="fz-check" style={{ listStyle: 'none', margin: 0, padding: 0 }} data-testid="muammolar">
      {muammolar.map((m) => {
        const Ikon = IKON[m.ton];
        return (
          <li key={m.kalit} className={`fz-check__q ${SINF[m.ton]}`}>
            <Ikon aria-hidden="true" />
            <span className="flex-1">
              {m.matn}
              {m.tafsilot && m.tafsilot.length > 0 && (
                <details className="mt-1 text-[12px] text-text-dim">
                  <summary className="cursor-pointer">{t('tafsilot')}</summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">{m.tafsilot.slice(0, 30).map((x, i) => <li key={i}>{x}</li>)}</ul>
                </details>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Qisqa xulosa: 3 ta son (bo'lim / ish / resurs). */
export function SanoqQatori({ sanoq }: { sanoq: YuklashSanoq }) {
  const q: Array<[string, number]> = [['Bo‘limlar', sanoq.bolim], ['Ishlar', sanoq.ish], ['Resurslar', sanoq.resurs]];
  return (
    <div className="fz-kpis" data-testid="yuklash-sanoq">
      {q.map(([nom, n]) => (
        <div key={nom} className="fz-kpi"><span className="fz-kpi__label">{t(nom)}</span><span className="fz-kpi__value">{n.toLocaleString('ru-RU')}</span></div>
      ))}
    </div>
  );
}

export type VaraqQatori = { nom: string; teg: string; taxmin: string };

/** Varaq tanlagichi: har varaq uchun tizim taxmini ko'rinadi, kerak bo'lsa tuzatiladi (ko'p varaqli svod / LRV fayllar). */
export function VaraqTanlagich({ varaqlar, onTanla, bosh }: {
  varaqlar: readonly VaraqQatori[]; onTanla: (nom: string, teg: 'lrv' | 'res' | 'etibor_bermaslik') => void; bosh?: boolean;
}) {
  return (
    <div className="fz-panel" data-testid="varaq-tanlagich">
      <p className="text-[12.5px] font-semibold text-text">{t('Faylda {n} ta varaq bor — tizim har birini tanidi', { n: varaqlar.length })}</p>
      <p className="text-[11.5px] text-text-mute">{t('Bir nechta «Ish va hajm» varag‘i (uchastka) belgilash mumkin — hammasi bitta smetaga qo‘shiladi. Taxmin noto‘g‘ri bo‘lsa, shu yerda tuzating.')}</p>
      <table className="fz-table">
        <tbody>
          {varaqlar.map((v) => (
            <tr key={v.nom} className="border-t border-border/40">
              <td className="py-1 pr-2">{v.nom}</td>
              <td className="py-1 pr-2 text-text-mute">{v.taxmin}</td>
              <td className="py-1">
                <select aria-label={t('{nom} — varaq turi', { nom: v.nom })} className="rounded border px-1 py-0.5" disabled={bosh}
                  value={v.teg === 'lrv' || v.teg === 'res' ? v.teg : 'etibor_bermaslik'}
                  onChange={(e) => onTanla(v.nom, e.target.value as 'lrv' | 'res' | 'etibor_bermaslik')}>
                  <option value="lrv">{t('Ish va hajm (LRV)')}</option>
                  <option value="res">{t('Narxlar (RES)')}</option>
                  <option value="etibor_bermaslik">{t('Kerak emas')}</option>
                </select>
                {v.teg === 'hamroh' && <span className="ml-2 text-[11px] text-text-mute">{t('svod / perevozka — avtomatik o‘qiladi')}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Asosiy tugma doim ko'rinadigan pastki panel (sahifa uzun bo'lsa ham). */
export function YopishqoqPanel({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-border bg-surface px-3 py-2.5" data-testid="yopishqoq-panel">
      {children}
    </div>
  );
}

/** Import natijasi: nima yozildi, muammolar, keyingi qadamlar. */
export function NatijaEkrani({ qatorSoni, sanoq, muammolar, rollupXato, narxsizSoni = 0, transportMatn, transportOgoh, onF2, onSmeta, onFakt, onNarxlash, onYana }: {
  qatorSoni: number; sanoq: YuklashSanoq | null; muammolar: readonly Muammo[]; rollupXato?: boolean;
  /** Narxsiz qolgan resurslar soni — keyingi qadam «narxlash» bo‘lishini aytadi. */
  narxsizSoni?: number;
  /** Transport hisobi varag'i topilsa: t·km taklifi tayyor ekani; transportOgoh — hamroh perevozka bilan ikki marta xavfi. */
  transportMatn?: string; transportOgoh?: string;
  /** F-2 ni shu zahoti tayyorlash (fakt shart emas: hajm smeta qoldig'idan). Faqat ruxsati borga beriladi. */
  onF2?: () => void; onSmeta?: () => void; onFakt?: () => void; onNarxlash?: () => void; onYana?: () => void;
}) {
  const n = narxsizSoni.toLocaleString('ru-RU');
  const keyingi = onF2
    ? t('F-2 ni hozir tayyorlash mumkin. Fakt kiritilmagan bo‘lsa, hajmlar smeta qoldig‘idan taklif qilinadi; qoralama va ekranda ko‘rish bepul.')
      + (narxsizSoni > 0 ? ' ' + t('{n} ta resursda narx yo‘q: ular qoralamaga narxsiz tushadi, F-2 ni tasdiqlashdan oldin narx kiriting yoki «narxsiz» deb belgilang.', { n }) : '')
    : narxsizSoni > 0
      ? t('{n} ta resursga narx qo‘ying (narxlash) — shundan keyin smeta jami to‘liq bo‘ladi. So‘ng fakt (bajarilgan hajm) kiritiladi.', { n })
      : t('smetani ko‘zdan kechiring, so‘ng fakt (bajarilgan hajm) kiritishni boshlang.');
  return (
    <section role="status" className="fz-panel" data-testid="yuklash-natija" style={{ borderColor: 'color-mix(in srgb, var(--ok) 45%, transparent)' }}>
      <div className="flex items-center gap-2"><span className="fz-stamp fz-stamp--ok">{t('Smeta yuklandi')}</span></div>
      <p className="text-success">{t('{n} qator tizimga yozildi.', { n: qatorSoni.toLocaleString('ru-RU') })}</p>
      {sanoq && <SanoqQatori sanoq={sanoq} />}
      {rollupXato && <p className="text-[12.5px] text-warn">{t('Jami summalar hali hisoblanmadi — «Jamlarni qayta hisoblash» tugmasini bosing.')}</p>}
      <MuammolarRoyxati muammolar={muammolar} bosh={t('Yuklashda muammo bo‘lmadi.')} />
      {transportMatn && <div className="fz-note fz-note--info" data-testid="transport-taklif"><Info aria-hidden="true" /><span>{transportMatn}</span></div>}
      {transportOgoh && <div role="alert" className="fz-note fz-note--warn" data-testid="transport-ikki-marta"><AlertTriangle aria-hidden="true" /><span>{transportOgoh}</span></div>}
      <div className="fz-note fz-note--info" data-testid="keyingi-qadam">
        <Info aria-hidden="true" />
        <span>
          <b>{t('Keyingi qadam:')}</b> {keyingi}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onF2 && <button type="button" className="fz-btn fz-btn--primary" data-testid="natija-f2" onClick={onF2}>{t('F-2 tayyorlash')}</button>}
        {onSmeta && <button type="button" className={onF2 ? 'fz-btn' : 'fz-btn fz-btn--primary'} onClick={onSmeta}>{t('Smetani ochish')}</button>}
        {onNarxlash && narxsizSoni > 0 && <button type="button" className="fz-btn" onClick={onNarxlash}>{t('Narxlashga o‘tish')}</button>}
        {onFakt && <button type="button" className="fz-btn" onClick={onFakt}>{t('Faktga o‘tish')}</button>}
        {onYana && <button type="button" className="fz-btn" onClick={onYana}>{t('Yana fayl yuklash')}</button>}
      </div>
    </section>
  );
}

const pul = (x: number | null) => (x == null ? '—' : x.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** «Ko‘rib chiqish»: jami (QQS bilan birinchi), ustama podvali topildimi. Noma’lum summa — «—», hech qachon 0 emas. */
export function JamiKorinish({ k }: { k: OldindanKorinish }) {
  const podvalMatn = k.podval === 'topildi' ? t('topildi ({n} ta foiz)', { n: k.podvalFoizSoni })
    : k.podval === 'qisman' ? t('qisman topildi ({n} ta foiz)', { n: k.podvalFoizSoni }) : t('topilmadi');
  // Faylning o'z jami qatorlarga zid bo'lsa (buzuq НАКРУТКА bloki) u haqiqat sifatida ko'rsatilmaydi: asosiy raqam - parsed qatorlardan.
  const faylIshonchli = k.faylVsego != null && !k.faylNomuvofiq;
  return (
    <>
    <div className="fz-kpis" data-testid="yuklash-jami">
      <div className="fz-kpi">
        <span className="fz-kpi__label">{faylIshonchli ? t('Fayldagi jami (QQS bilan)') : t('To‘g‘ri xarajat (ustamasiz) + QQS {f}% — smeta jami emas', { f: k.qqsFoiz })}</span>
        <span className="fz-kpi__value">{pul(faylIshonchli ? k.faylVsego : k.resursQqsBilan)}</span>
      </div>
      <div className="fz-kpi">
        <span className="fz-kpi__label">{t('Resurslar yig‘indisi (ustamasiz, QQS siz)')}</span>
        <span className="fz-kpi__value">{pul(k.resursSumma)}</span>
      </div>
      <div className="fz-kpi">
        <span className="fz-kpi__label">{t('Ustama podvali')}</span>
        <span className="fz-kpi__value" style={{ fontSize: 13 }}>{podvalMatn}</span>
      </div>
      {k.pryamyeFarq != null && (
        <div className="fz-kpi" data-testid="pryamye-farq">
          <span className="fz-kpi__label">{t('Fayldagi «to‘g‘ridan-to‘g‘ri xarajat» bilan farq')}</span>
          <span className="fz-kpi__value" style={{ fontSize: 14, ...(k.pryamyeFarq.daraja === 'tasdiq' ? { color: 'var(--danger)' } : k.pryamyeFarq.daraja === 'ogoh' ? { color: 'var(--warn)' } : {}) }}>{pul(k.pryamyeFarq.farq)}</span>
        </div>
      )}
    </div>
    {k.faylNomuvofiq && (
      <div role="alert" className="fz-note fz-note--warn" data-testid="fayl-jami-nomuvofiq">
        <AlertTriangle aria-hidden="true" />
        <span>
          {t('Faylning o‘z jami ishonchsiz (faylning pastki «НАКРУТКА» bloki buzuq bo‘lishi mumkin).')}{' '}
          {k.faylNomuvofiq.faylPryamye != null && <>{t('Fayl «ИТОГО ПРЯМЫЕ»: {a}.', { a: pul(k.faylNomuvofiq.faylPryamye) })}{' '}</>}
          {k.faylNomuvofiq.faylVsego != null && <>{t('Fayl «ВСЕГО»: {a}.', { a: pul(k.faylNomuvofiq.faylVsego) })}{' '}</>}
          {t('Qatorlardan hisoblangan to‘g‘ridan-to‘g‘ri xarajat (ustamasiz, QQS siz): {b}. Tizim shu raqamni ishlatadi.', { b: pul(k.faylNomuvofiq.tizimPryamye) })}
        </span>
      </div>
    )}
    </>
  );
}

/** Faylda «Ish va hajm» varag‘i topilmadi: foydalanuvchi qotib qolmasin — sabab, varaqlar va chiqish yo‘li. `bosh` — varaqlarda umuman yozuv yo‘q. */
export function IshVarogiTopilmadi({ varaqlar, bosh, onYana, children }: { varaqlar: readonly string[]; bosh?: boolean; onYana: () => void; children?: ReactNode }) {
  return (
    <section className="fz-panel" role="alert" data-testid={bosh ? 'fayl-bosh' : 'lrv-topilmadi'}>
      <div className="flex items-center gap-2"><span className="fz-stamp fz-stamp--warn">{bosh ? t('Fayl bo‘sh') : t('Ish va hajm varag‘i topilmadi')}</span></div>
      {bosh ? (
        <p className="text-[13px]">{t('Fayl ochildi, lekin varaqlarida bitta ham yozuv yo‘q ({nomlar}). Smeta jadvali bor faylni tanlang.', { nomlar: varaqlar.slice(0, 8).join(', ') || '—' })}</p>
      ) : (
        <>
          <p className="text-[13px]">{t('Bu faylda ishlar va hajmlar jadvali (LRV) topilmadi. Faylda {n} ta varaq bor: {nomlar}.', { n: varaqlar.length, nomlar: varaqlar.slice(0, 8).join(', ') || '—' })}</p>
          <p className="text-[12px] text-text-mute">{t('Bu svod, titul yoki dastur sarlavhasi bo‘lishi mumkin. Agar ish va hajmlar boshqa faylda bo‘lsa — o‘shani tanlang. Varaq turini o‘zingiz belgilash uchun quyida ro‘yxat bor.')}</p>
          {children}
        </>
      )}
      <div className="flex flex-wrap gap-2"><button type="button" className="fz-btn fz-btn--primary" onClick={onYana}>{t('Boshqa fayl tanlash')}</button></div>
    </section>
  );
}
