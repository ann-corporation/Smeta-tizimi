import type { SystemControlData } from './types';

/** Umumiy tizim holati. «Sog'lom» faqat HAQIQIY signal bo'lsa: kamida bitta sog'lom komponent va hamma ma'lumot nol/bo'sh bo'lmasa.
 *  Aks holda `unknown` («ma'lumot yo'q») — yolg'on xotirjamlik yo'q (UX audit 2026-12-08). */
export type UmumiyHolat = 'healthy' | 'warning' | 'failed' | 'unknown';

export function umumiyHolat(d: Pick<SystemControlData, 'health' | 'capabilities' | 'integrations' | 'jobs' | 'incidents' | 'auditEvents'>): UmumiyHolat {
  if (d.health.some((h) => h.status === 'failed')) return 'failed';
  if (d.health.some((h) => h.status === 'warning')) return 'warning';
  const sogHolat = d.health.some((h) => h.status === 'healthy');
  const hammasiBosh = !d.capabilities.length && !d.integrations.length && !d.jobs.length && !d.incidents.length && !d.auditEvents.length;
  return sogHolat && !hammasiBosh ? 'healthy' : 'unknown';
}
