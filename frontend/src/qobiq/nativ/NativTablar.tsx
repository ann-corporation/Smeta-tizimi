/** Eski qobiqdagi bo'lim tablari (BolimTablari) /q/a sahifalarida ham: guruh bo'lmasa sahifa o'zgarishsiz. Guruhlarni QobiqShell beradi. */
import { useContext } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import BolimTablari from '../../admin/BolimTablari';
import { BolimTablariKontekst, joriyTabGuruhi } from '../../admin/bolimTablariKontekst';

export default function NativTablar() {
  const guruh = joriyTabGuruhi(useContext(BolimTablariKontekst), useLocation().pathname);
  return guruh && guruh.length > 1 ? <BolimTablari /> : <Outlet />;
}
