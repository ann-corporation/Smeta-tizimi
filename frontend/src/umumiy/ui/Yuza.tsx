/** Haydovchi / buyurtmachi / logist ekranlarining umumiy bo'laklari (docs/DIZAYN.md, uslub: dizayn/yuza.css). Faqat ko'rinish: matn va amal chaqiruvchidan. */
import type { ReactNode, Ref } from 'react';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';

/** Xarita asosiy qatlam, tarkib ustidagi varaqda; keng joyda — chapda ustun, o'ngda butun bo'yli xarita. */
export function XaritaVaraq({ xarita, xaritaRef, children, mitti = false, royxat = false }: { xarita?: ReactNode; /** Xaritani ichkaridagi bo'lak o'zi chizsa (portal). */ xaritaRef?: Ref<HTMLDivElement>; children: ReactNode; /** Xarita yordamchi (forma ekrani). */ mitti?: boolean; /** Keng ro'yxat (logist). */ royxat?: boolean }) {
  return <div className={`dz-xv ${mitti ? 'dz-xv--mitti' : ''} ${royxat ? 'dz-xv--royxat' : ''}`}><div className="dz-xv__ich"><div ref={xaritaRef} className="dz-xv__xarita">{xarita}</div><div className="dz-xv__varaq">{children}</div></div></div>;
}

/** Asosiy raqam: narx eng katta yozuv, birligi ostida kichik. Noma'lum narx chaqiruvchida matn bilan aytiladi. */
export function NarxKatta({ qiymat, izoh, kichik = false }: { qiymat: number; izoh?: ReactNode; kichik?: boolean }) {
  return <span className={`dz-narx ${kichik ? 'dz-narx--kichik' : ''}`}><FmtN val={qiymat} /><span className="dz-narx__birlik">UZS · {t('QQS siz')}{izoh}</span></span>;
}

/** Qayerdan → qayerga: yumaloq nuqta, chiziq, to'rtburchak nuqta. */
export function YolChizigi({ a, b, aIzoh, bIzoh, katta = false }: { a: string | null; b: string | null; aIzoh?: ReactNode; bIzoh?: ReactNode; katta?: boolean }) {
  return <ol className={`dz-yol ${katta ? 'dz-yol--katta' : ''}`}><li><b>{a ?? '—'}</b>{aIzoh && <span>{aIzoh}</span>}</li><li><b>{b ?? '—'}</b>{bIzoh && <span>{bIzoh}</span>}</li></ol>;
}

/** Ism yoki kompaniya bosh harflari. */
export function Avatar({ nom, olcham }: { nom: string | null | undefined; olcham?: 'kichik' | 'katta' }) {
  const h = (nom ?? '').split(/\s+/).filter((x) => /^[\p{L}\d]/u.test(x)).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
  return <span aria-hidden="true" className={`dz-avatar ${olcham ? `dz-avatar--${olcham}` : ''}`}>{h || '·'}</span>;
}

/** Yo'l rasmi (bo'sh holat va kirish sahifasi): tepalik, yo'l, yuk mashinasi. Bezak — ekran o'quvchiga aytilmaydi. */
export function YolRasmi({ className = 'dz-rasm' }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 120" className={className} aria-hidden="true" fill="none">
      <circle cx="184" cy="34" r="15" fill="currentColor" opacity=".18" />
      <path d="M0 92c30-34 58-40 88-18 24-30 62-34 92-6 22-12 42-8 60 8v24H0z" fill="currentColor" opacity=".12" />
      <path d="M0 100c40-16 74-14 112-4 44 10 84 8 128-6v30H0z" fill="currentColor" opacity=".16" />
      <path d="M0 108h240" stroke="currentColor" strokeWidth="2" opacity=".35" strokeDasharray="14 10" strokeLinecap="round" />
      <rect x="66" y="52" width="66" height="42" rx="6" fill="currentColor" />
      <path d="M136 62h20c3 0 5 1 7 4l10 15c1 1 1 3 1 4v9h-38z" fill="currentColor" opacity=".72" />
      <path d="M144 68h11c2 0 3 1 4 2l6 10h-21z" fill="#fff" opacity=".85" />
      <path d="M76 64h30M76 73h18" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".55" />
      {[86, 152].map((x) => <g key={x}><circle cx={x} cy="96" r="11" fill="#15191c" /><circle cx={x} cy="96" r="4.5" fill="#dfe4e7" /></g>)}
    </svg>
  );
}

/** Bo'sh holat: rasm, bitta gap, bitta yo'l. */
export function BoshYuza({ matn, izoh, amal }: { matn: ReactNode; izoh?: ReactNode; amal?: ReactNode }) {
  return <div className="dz-boshholat"><YolRasmi />{matn}{izoh && <p className="dz-izoh max-w-sm">{izoh}</p>}{amal}</div>;
}

/** Yuklanish: kelayotgan kartalar shaklida (yozuv ekran o'quvchi uchun). */
export function SkeletKartalar({ soni = 3, matn }: { soni?: number; matn: string }) {
  return (
    <div className="dz-skelet" role="status"><span className="sr-only">{matn}</span>
      {Array.from({ length: soni }, (_, i) => <div key={i} className="dz-karta" aria-hidden="true"><div className="skel h-6 w-2/5" /><div className="skel mt-4 h-4 w-3/5" /><div className="skel mt-3 h-4 w-1/2" /></div>)}
    </div>
  );
}

/** Qolgan vaqt halqasi. */
export function TaymerHalqa({ qoldi, jami, yorliq }: { qoldi: number; jami: number; yorliq: string }) {
  const u = 2 * Math.PI * 25, ulush = Math.min(1, Math.max(0, qoldi / Math.max(1, jami)));
  return <span role="timer" aria-live="off" aria-label={yorliq} className="dz-taymer"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25" /><circle cx="28" cy="28" r="25" strokeDasharray={u} strokeDashoffset={u * (1 - ulush)} /></svg>{qoldi}</span>;
}
