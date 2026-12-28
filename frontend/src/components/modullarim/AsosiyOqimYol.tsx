/**
 * AsosiyOqimYol — «asosiy oqim» shabloni tanlangan kompaniyada sahifa tepasidagi ingichka yo'l chizig'i:
 * Smeta → Fakt → F-2 → F-3. Joriy sahifaning qadami ajratiladi, har qadam — havola. Yangi mijoz qayerdan boshlashni va
 * keyingi qadam nima ekanini darhol ko'radi. Server so'rovi QO'SHMAYDI (AdminShell allaqachon yuklagan modullarim keshidan o'qiydi).
 * Yopish shu brauzerda eslab qolinadi (localStorage — qulaylik, server holati emas).
 */
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, X } from 'lucide-react';
import { useModulTanlov } from '../../api/modullarim';
import { usePartiya } from '../../qobiq/tomon/tomonPartiya';
import { ASOSIY_QADAMLAR, asosiyOqimMi, joriyQadam } from '../../lib/modullarim/asosiy-oqim';
import { t } from '../../i18n/til';

const yopiqKalit = (kid: number) => `fz-asosiy-oqim-yopiq:${kid}`;
function yopiqOl(kid: number): boolean {
  try { return localStorage.getItem(yopiqKalit(kid)) === '1'; } catch { return false; }
}

export function AsosiyOqimYol({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useModulTanlov(kompaniyaId);
  const joy = useLocation();
  const [yopiq, setYopiq] = useState(() => yopiqOl(kompaniyaId));
  useEffect(() => { setYopiq(yopiqOl(kompaniyaId)); }, [kompaniyaId]);
  const korinadi = !yopiq && asosiyOqimMi(q.data?.tanlangan);
  /* Smeta → F-2 yo'li faqat pudratchiga: loyihachi, buyurtmachi va boshqa tomonlarga chizilmaydi. */
  const partiya = usePartiya(kompaniyaId, korinadi);
  if (!korinadi || partiya) return null;
  const joriy = joriyQadam(joy.pathname);

  function yop() {
    try { localStorage.setItem(yopiqKalit(kompaniyaId), '1'); } catch { /* xotira yopiq */ }
    setYopiq(true);
  }

  return (
    <nav aria-label={t('Asosiy oqim')} data-testid="asosiy-oqim-yol"
      className="flex-shrink-0 z-20 border-b border-border bg-surface-2/60 px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto text-[12px]">
      <span className="text-text-dim whitespace-nowrap mr-1">{t('Asosiy oqim')}:</span>
      <ol className="m-0 p-0 list-none flex items-center gap-1">
        {ASOSIY_QADAMLAR.map((qd, i) => {
          const faol = i === joriy;
          return (
            <li key={qd.kod} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={12} className="text-text-mute" aria-hidden="true" />}
              <Link to={qd.yol} title={t(qd.izoh)} aria-current={faol ? 'step' : undefined}
                className={`whitespace-nowrap rounded-md px-2 py-0.5 ${faol ? 'bg-accent/15 text-accent font-semibold' : 'text-text hover:bg-surface-2'}`}>
                <span className="tabular-nums text-text-mute mr-1">{i + 1}</span>{t(qd.nom)}
              </Link>
            </li>
          );
        })}
      </ol>
      {joriy >= 0 && <span className="hidden md:inline text-text-dim whitespace-nowrap ml-2">{t(ASOSIY_QADAMLAR[joriy].izoh)}</span>}
      <span className="ml-auto flex items-center gap-2 whitespace-nowrap">
        <Link to="/admin/akkaunt?bolim=modullarim" className="text-text-dim underline hover:text-text">{t('Hamma modullar')}</Link>
        <button type="button" onClick={yop} aria-label={t('Yo‘l chizig‘ini yopish')} className="inline-flex h-6 w-6 items-center justify-center rounded text-text-dim hover:text-text">
          <X size={13} aria-hidden="true" />
        </button>
      </span>
    </nav>
  );
}
