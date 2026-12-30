// KUZATUVCHI: hammasini ko'radi, hech narsani yozmaydi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

await rolSinovi('kuzatuvchi', async ({ S, kim, mumkin, taqiq, teng, one }) => {
  const men = kim('K', 'kuzatuvchi');
  const ob = mumkin("obyektlar ro'yxatini ko'radi", await men.jadval('t2_obyekt', `kompaniya_id=eq.${S.K.id}`));
  teng('faqat bitta obyekt', ob.qatorlar?.length, 1);
  taqiq('fakt yoza olmaydi', await men.yoz('fakt_yoz_v2', { obyekt_id: S.o, sana: '2026-12-10', qatorlar: [{ qator_id: S.ishA.id, hajm: 1 }] }));
  teng('fakt bazaga tushmadi', (await one(`select count(*)::int n from t2_akt where tur = 'fakt' and obyekt_id = $1`, [S.o])).n, 3);
});
