/**
 * Qobiq bo'limlari belgilari: lucide (saytda ham, Windows/Android `QIcons.kt` da ham BIR xil to'plam, lucide-react 1.27).
 * Kalit — reestrdagi bo'lim/qatlam kodi; qiymat — QIcons.kt dagi nom (Windows Shell.kt: House, MessageSquare, LayoutDashboard, Bot, User).
 * Emoji yo'q: qobiq chekkasi, tabbar va profil menyusi shu xaritadan chizadi.
 */
import { Bot, Building2, Crown, House, LayoutDashboard, MessageSquare, Truck, User, type LucideIcon } from 'lucide-react';

export const BOLIM_IKON: Readonly<Record<string, LucideIcon>> = {
  bosh: House,
  suhbat: MessageSquare,
  asboblar: LayoutDashboard,
  logistika: Truck,
  ai: Bot,
  kompaniya: Building2,
  men: User,
  pult: Crown,
};

/** QIcons.kt dagi nom (test shu moslikni tekshiradi). */
export const BOLIM_IKON_NOMI: Readonly<Record<string, string>> = {
  bosh: 'House',
  suhbat: 'MessageSquare',
  asboblar: 'LayoutDashboard',
  logistika: 'Truck',
  ai: 'Bot',
  kompaniya: 'Building2',
  men: 'User',
  pult: 'Crown',
};

export function bolimIkoni(kod: string): LucideIcon {
  return BOLIM_IKON[kod] ?? LayoutDashboard;
}
