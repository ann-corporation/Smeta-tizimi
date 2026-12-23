/** Pult bo'limlariga qo'shimcha: /admin/boshqaruv dagi (Kamchiliklar, Schetlar, Shubhali ro'yxatlar, Rozilik) — har biri BITTA joyda. */
import { KamchilikNavbat } from '../../admin/sahifalar/pult/KamchilikNavbat';
import { SchetlarPult } from '../../admin/sahifalar/pult/SchetlarPult';
import { ShubhaliRoyxatlar } from '../../admin/sahifalar/pult/ShubhaliRoyxatlar';
import { ShubhaliJuftliklar } from '../../admin/sahifalar/pult/ShubhaliJuftliklar';
import { RozilikBolimi } from '../../admin/sahifalar/pult/RozilikBolimi';

export const PULT_QOSHIMCHA_KODLAR = ['tarif', 'foydalanuvchilar', 'soglik'] as const;

export default function PultQoshimcha({ kod }: { kod: string }) {
  if (kod === 'tarif') return <SchetlarPult />;
  if (kod === 'foydalanuvchilar') return <><ShubhaliJuftliklar /><ShubhaliRoyxatlar /><RozilikBolimi /></>;
  if (kod === 'soglik') return <KamchilikNavbat />;
  return null;
}