/**
 * QrHolatKartasi - skaner qilingan hujjat: 1) xulosa va dalil, 2) shu odamning keyingi amali, 3) tomonlarga to'liq holat.
 * Hammasi serverdan (/api/qr-holat): bu yerda huquq ham, holat ham hisoblanmaydi.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BadgeCheck, CircleHelp, LogIn, ShieldX } from 'lucide-react';
import { t } from '../i18n/til';
import type { QrHolat, QrTomon, Rang } from '../lib/imzo/qr-holat';
import { sanaMatni } from '../lib/imzo/qr-varaq';

export const Karta = ({ children }: { children: ReactNode }) => <section className="rounded-lg border p-4 flex flex-col gap-2" style={{ background: 'var(--surface, #fff)', borderColor: 'var(--border, #d0d7de)' }}>{children}</section>;
const Sarlavha = ({ children }: { children: ReactNode }) => <h2 className="text-[15px] font-semibold m-0">{children}</h2>;
const RANG: Readonly<Record<Rang, string>> = { yashil: 'var(--ok, #1a7f37)', sariq: 'var(--warn, #9a6700)', qizil: 'var(--danger, #cf222e)', kulrang: 'var(--text-dim, #656d76)' };
const IKON = { yashil: BadgeCheck, sariq: AlertTriangle, qizil: ShieldX, kulrang: CircleHelp } as const;

/** «2027-01-05» -> «05.01.2027»; davr «2027-01-01» -> «01.2027». Vaqtli qiymat - sana va soat. */
const kun = (s: string | null) => (s ? (/^\d{4}-\d\d-\d\d$/.test(s) ? s.split('-').reverse().join('.') : sanaMatni(s).replace(' (UTC+5)', '')) : '—');
const oy = (s: string) => `${s.slice(5, 7)}.${s.slice(0, 4)}`;

const QADAM: Readonly<Record<string, string>> = { kutilmoqda: 'Kutilmoqda', navbat: 'Navbatda', tasdiqlandi: 'Tasdiqlandi', rad: 'Rad etildi', qaytarildi: 'Qaytarildi' };
const TEKSHIRUV: Readonly<Record<string, string>> = { qoralama: 'Tekshirilmoqda', korib_chiqildi: 'Ko‘rib chiqildi', qaytarildi: 'Tuzatishga qaytarildi', qabul: 'Qabul qilindi' };
const ROL: Readonly<Record<string, string>> = { boss: 'Rahbar', rahbar: 'Rahbar', pto: 'PTO', bugalter: 'Buxgalter', buyurtmachi: 'Buyurtmachi', texnadzor: 'Texnik nazorat', pudratchi: 'Pudratchi', subpudratchi: 'Subpudratchi', prorab: 'Prorab' };
const BOGLIQ: Readonly<Record<string, string>> = { f2: 'Forma-2', forma3: 'Forma-3', tolov: 'To‘lov', shartnoma_ds: 'Qo‘shimcha kelishuv' };
const HOLAT: Readonly<Record<string, string>> = { draft: 'Qoralama', rejected: 'Tuzatishga qaytarilgan', submitted: 'Tasdiqlashda', checked: 'Tekshirilgan, tasdiqlashda', approved: 'Tasdiqlangan', cancelled: 'Bekor qilingan', superseded: 'Yangisi bilan almashtirilgan', yangi: 'Qoralama', qogoz: 'Qog‘ozda rasmiylashtirilgan', tuzatish: 'Tuzatishga qaytarilgan', qoralama: 'Qoralama', topshirildi: 'Tasdiqlashda', tasdiqlangan: 'Tasdiqlangan', tayyor: 'Tayyor', imzolangan: 'Imzolangan', bekor: 'Bekor qilingan', faol: 'Yozilgan', yuborilgan: 'Yuborilgan', qabul: 'Qabul qilingan', imzolashda: 'Imzolashda', yopilgan: 'Yopilgan', rad: 'Rad etilgan', reja: 'Rejada', berildi: 'Berilgan', bajarildi: 'Bajarilgan', hisoblandi: 'Hisoblangan',
  pto_kutmoqda: 'PTO tekshiruvida', mjsh_kutmoqda: 'Moddiy javobgar imzosida', bugalter_kutmoqda: 'Buxgalterda', qabul_qilindi: 'Qabul qilingan', rad_etildi: 'Rad etilgan', bugalter_rad: 'Buxgalter qaytargan' };
const nomi = (m: Readonly<Record<string, string>>, k: string | null) => (k ? t(m[k] ?? k) : '—');

/** Topilmagan QR da faqat xulosa matni bor, hujjat va dalil yo'q. */
type XulosaKirish = { rang: Rang; sarlavha: string; izoh: string; xulosa?: string; hujjat?: QrHolat['hujjat']; dalil?: QrHolat['dalil'] };
export function XulosaKartasi({ h }: { h: XulosaKirish }) {
  const Ikon = IKON[h.rang]; const d = h.hujjat; const x = h.dalil;
  const qatorlar: [string, string | null][] = d ? [
    ['Hujjat', t(d.turi_nom)], ['Raqam', d.raqam], ['Sana', d.sana ? kun(d.sana) : null], ['Davr', d.oy ? oy(d.oy) : null],
    ['Kim chiqargan', d.kompaniya], ['Ikkinchi tomon', d.ikkinchi_tomon], ['Qachon chiqarilgan', d.chiqarilgan ? kun(d.chiqarilgan) : null],
  ] : [];
  return (
    <section className="rounded-lg border p-4 flex flex-col gap-3" style={{ background: 'var(--surface, #fff)', borderColor: RANG[h.rang], borderTopWidth: 4 }} data-testid="qr-xulosa" data-xulosa={h.xulosa}>
      <h1 className="text-[19px] leading-snug font-semibold m-0 flex items-start gap-2" style={{ color: RANG[h.rang] }}><Ikon size={24} className="shrink-0 mt-[1px]" aria-hidden="true" /> <span>{t(h.sarlavha)}</span></h1>
      <p className="m-0 text-[13.5px]">{t(h.izoh)}</p>
      {!!x?.ozgargan.length && <p className="m-0 text-[13.5px]"><b>{t('Nima o‘zgargan')}:</b> {x.ozgargan.map((q) => t(q.nom)).join(', ')}</p>}
      {d && (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
          {qatorlar.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-text-dim">{t(k)}</dt><dd className="m-0 break-words">{v}</dd></div>)}
        </dl>
      )}
      {x && (
        <p className="m-0 text-[12px] text-text-dim">
          {x.manba_mos === true && <>{t('Tizimdagi hujjat bilan solishtirildi: mos.')} </>}
          {x.manba_mos === false && <>{t('Tizimdagi hujjat bilan solishtirildi: mos emas.')} </>}
          {x.manba_mos === null && <>{t('Tizimdagi hujjat bilan solishtirilmadi.')} </>}
          {x.mazmun_xesh && <>{t('Mazmun izi')}: <code title={x.mazmun_xesh}>{x.mazmun_xesh.slice(0, 12)}</code>. </>}
          {x.tekshirildi && <>{t('Tekshirildi')}: {kun(x.tekshirildi)}</>}
        </p>
      )}
    </section>
  );
}

/** `qaytish` - kirgandan keyin shu hujjatga qaytish manzili (`/t/<token>` yoki `/tekshir/<kod>`). */
export function AmalKartasi({ h, qaytish }: { h: QrHolat; qaytish: string }) {
  if (h.amallar.length) {
    return (
      <Karta>
        <Sarlavha>{h.korish === 'tomon' ? t('Sizdan nima kutilmoqda') : t('Nima qilish kerak')}</Sarlavha>
        {h.amallar.map((a, i) => (
          <div key={a.kalit} className="flex flex-col gap-1">
            <p className="m-0 text-[13px]">{t(a.izoh)}</p>
            <Link to={a.havola} className={`fz-btn ${i === 0 ? 'fz-btn--primary' : ''} w-full sm:w-auto sm:self-start justify-center`} data-testid={'qr-amal-' + a.kalit}>{t(a.nom)} <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
        ))}
        {h.korish !== 'tomon' && <KorishIzohi h={h} qaytish={qaytish} />}
      </Karta>
    );
  }
  return (
    <Karta>
      {h.korish === 'tomon'
        ? <p className="m-0 text-[13.5px]">{h.xulosa === 'imzo_yaroqsiz' ? t('Bu nusxa bo‘yicha qaror qabul qilmang: avval asl nusxani so‘rang.') : t('Hozir sizdan hech narsa kutilmayapti.')}</p>
        : <KorishIzohi h={h} qaytish={qaytish} />}
    </Karta>
  );
}
function KorishIzohi({ h, qaytish }: { h: QrHolat; qaytish: string }) {
  return (
    <>
      <p className="m-0 text-[13px]" role="note">{t(h.korish_izoh)}</p>
      {h.korish === 'ochiq' && <Link to="/" state={{ qaytish }} className="fz-btn w-full sm:w-auto sm:self-start justify-center"><LogIn size={14} aria-hidden="true" /> {t('Kirish')}</Link>}
    </>
  );
}

/** `yoliBor` - kim va qachon tasdiqlagani DalilKartasi da ko'rsatilgan: bu yerda takrorlanmaydi. */
export function TomonKartasi({ m: m0, yoliBor = false }: { m: QrTomon; yoliBor?: boolean }) {
  const m: QrTomon = yoliBor ? { ...m0, zanjir: null, chiqargan: null, tekshiruvlar: m0.tekshiruvlar.filter((q) => q.ochiq_taklif) } : m0;
  const bosh = !m.zanjir && !m.tekshiruvlar.length && !m.yetishmaydi.length && !m.bogliq.length && !m.chiqargan && !m.sabab;
  if (bosh) return null;
  return (
    <Karta>
      <Sarlavha>{t('Hujjat qayerda turibdi')}</Sarlavha>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
        {m.ichki_holat && <><dt className="text-text-dim">{t('Holati')}</dt><dd className="m-0">{nomi(HOLAT, m.ichki_holat)}{m.holat_vaqti ? ` · ${kun(m.holat_vaqti)}` : ''}</dd></>}
        {m.sabab && <><dt className="text-text-dim">{t('Sabab')}</dt><dd className="m-0 break-words">{m.sabab}</dd></>}
        {m.chiqargan && <><dt className="text-text-dim">{t('Nusxani chiqargan')}</dt><dd className="m-0">{m.chiqargan}</dd></>}
      </dl>
      {m.zanjir && (
        <ol className="m-0 p-0 list-none flex flex-col gap-1" aria-label={t('Tasdiqlash yo‘li')}>
          {m.zanjir.qadamlar.map((q) => (
            <li key={q.tartib} className="rounded-md border border-[var(--border)] px-3 py-2 text-[13px] flex flex-wrap justify-between gap-x-3" style={q.sizniki ? { borderColor: 'var(--accent)' } : undefined}>
              <span className="min-w-0 break-words">{q.tartib}. {nomi(ROL, q.rol)}{q.kompaniya ? ` · ${q.kompaniya}` : ''}</span>
              <span className="text-text-dim">{q.sizniki ? t('Sizning navbatingiz') : nomi(QADAM, q.holat)}{q.kim ? ` · ${q.kim}` : ''}{q.vaqt ? ` · ${kun(q.vaqt)}` : q.muddat ? ` · ${t('muddat')} ${kun(q.muddat)}` : ''}</span>
            </li>
          ))}
        </ol>
      )}
      {m.tekshiruvlar.map((q, i) => <p key={i} className="m-0 text-[13px]">{t('Texnik nazorat')}: {nomi(TEKSHIRUV, q.holat)}{q.kim ? ` · ${q.kim}` : ''}{q.vaqt ? ` · ${kun(q.vaqt)}` : ''}{q.ochiq_taklif ? ` · ${t('javobsiz takliflar')}: ${q.ochiq_taklif}` : ''}</p>)}
      {m.yetishmaydi.length > 0 && <><h3 className="m-0 mt-1 text-[13px] font-semibold">{t('Nima yetishmaydi')}</h3><ul className="m-0 pl-4 text-[13px]">{m.yetishmaydi.map((q) => <li key={q.kalit}>{t(q.nom)}</li>)}</ul></>}
      {m.bogliq.length > 0 && <><h3 className="m-0 mt-1 text-[13px] font-semibold">{t('Bog‘liq hujjatlar')}</h3><ul className="m-0 pl-4 text-[13px]">{m.bogliq.map((q, i) => <li key={i}>{nomi(BOGLIQ, q.tur)}{q.raqam ? ` № ${q.raqam}` : ''}{q.sana ? ` · ${q.tur === 'f2' ? oy(q.sana) : kun(q.sana)}` : ''} · {nomi(HOLAT, q.holat)}</li>)}</ul></>}
    </Karta>
  );
}
