// TOPSHIRISH TO'PLAMI (ijro reestri + ZIP) bepul yuklanadi (egasi 2026-12-31). Fayl brauzerda yig'iladi, shuning uchun himoya o'qishlarda: ekran bitta bo'limi
// ham o'qilmasa to'plamni yig'maydi. Bu yerda: kim HAMMA bo'limni o'qiy oladi (= yuklay oladi) va ichidagi asl faylni kim ocha oladi.
import { rolSinovi } from '../lib/rol-sinovi.mjs';

/** To'plamni yig'a oladigan rollar: K ning idora rollari va o'z obyektidagi prorab. */
const YIGADI = ['admin', 'bosh_muhandis', 'boss', 'bugalter', 'buyurtmachi', 'kuzatuvchi', 'prorab', 'pto', 'pudratchi', 'rahbar', 'smetachi'];

await rolSinovi("topshirish to'plami", async ({ S, kim, teng, rost, taqiq, one, rpc, uuid }) => {
  const o = S.o;
  /** Ekrandagi bo'limlardan rolga qarab farq qiladiganlari (ijroToplamOl bilan bir xil so'rovlar). */
  const BOLIM = {
    aosr: (w, ob) => w.jadval('t2_aosr_reestr_v2', `obyekt_id=eq.${ob}`), lab: (w, ob) => w.jadval('t2_lab_protokol_reestr', `obyekt_id=eq.${ob}`),
    fayl: (w, ob) => w.soro('aosr_fayl_royxat_v1', { obyekt_id: ob }), f2: (w) => w.soro('akt_reestr_kompaniya_v1', { tur: 'f2' }), jurnal: (w, ob) => w.soro('aosr_jurnal_ol_v1', { obyekt_id: ob, dan: '2026-01-01', gacha: '2026-12-31', qator_ids: [] }),
    ppr: (w, ob) => w.soro('aosr_ijro_reja_royxat_v1', { obyekt_id: ob }),
  };
  const ochiq = (r) => r.status < 300 && r.j?.ok !== false && r.j?.natija?.ok !== false;
  const holat = async (w, ob = o) => Object.fromEntries(await Promise.all(Object.entries(BOLIM).map(async ([k, f]) => [k, ochiq(await f(w, ob))])));
  const hammasi = (h) => Object.values(h).every(Boolean);

  const yigadi = []; const qisman = {};
  for (const rol of Object.keys(S.K.u)) { const h = await holat(kim('K', rol)); if (hammasi(h)) yigadi.push(rol); else qisman[rol] = h; }
  teng("to'plamni faqat shu rollar yig'a oladi", yigadi.sort(), YIGADI);
  for (const rol of ['usta', 'ishchi', 'qorovul', 'haydovchi', 'omborchi']) rost(`${rol}: kamida bitta bo'lim yopiq`, qisman[rol], qisman);

  // Boshqa kompaniyalar: K nomidan ham, o'z nomidan ham K obyektining hech bir bo'limi ochilmaydi.
  for (const k of ['B', 'T', 'P', 'L', 'X']) for (const rol of Object.keys(S[k].u)) for (const kid of [S.K.id, S[k].id]) {
    const h = await holat({ ...kim(k, rol), ...kim(S[k].u[rol], kid) });
    rost(`${k}/${rol} (kompaniya ${kid}): to'plam yopiq, aktlar ko'rinmaydi`, !hammasi(h) && !(h.fayl && kid === S.K.id), h);
  }

  // Prorab faqat birinchi obyektga biriktirilgach boshqa obyekt to'plamini yig'a olmaydi (biriktirish bo'lmasa idora rollari hamma obyektni ko'radi).
  const o2 = (await rpc('t2_obyekt_yarat_v1', { p_kompaniya_id: S.K.id, p_actor_id: S.K.u.pto, p_loyiha_id: S.loyiha, p_nom: 'Boshqa prorab obyekti', p_operation_id: uuid() })).obyekt_id;
  await one(`insert into t2_obyekt_foydalanuvchi_ruxsat(obyekt_id, foydalanuvchi_id, ruxsat, holat) values ($1, $2, 'write', 'faol') returning obyekt_id`, [o, S.K.u.prorab]);
  rost("prorab: o'z obyekti to'plami ochiq qoladi", hammasi(await holat(kim('K', 'prorab'))));
  const b = await holat(kim('K', 'prorab'), o2); rost("prorab: biriktirilmagan obyekt to'plami yopiq", !hammasi(b) && !b.ppr, b);
  taqiq('prorab: biriktirilmagan obyektning aktlarini ham o‘qimasligi kerak', await BOLIM.aosr(kim('K', 'prorab'), o2), { nuqson: "R-DOIRA-1 akt, F-2 va jurnal o'qishlari obyekt doirasini tekshirmaydi: to'plamni faqat ijro rejasi bo'limi yopadi" });

  // Asl fayl: raqamini bilgan begona ham ololmaydi. Egasida ruxsat o'tadi (sahnada fayl ombori yo'q, shuning uchun baytlar emas, ruxsat tekshiriladi).
  const f = Number((await one(`insert into t2_document_registry(id, kompaniya_id, document_type, status, original_filename, mime_type, size_bytes, sha256, sha256_verified, canonical_storage_status, finalized_at)
    select coalesce(max(id), 0) + 1, $1, 'boshqa', 'active', 'akt.pdf', 'application/pdf', 100, md5('akt') || md5('akt'), true, 'stored', now() from t2_document_registry returning id`, [S.K.id])).id);
  for (const [k, rol] of [['X', 'boss'], ['P', 'pto'], ['B', 'boss'], ['K', 'ishchi'], ['K', 'qorovul']]) taqiq(`${k}/${rol} to'plam ichidagi faylni ololmaydi`, await kim(k, rol).ol('/api/hujjat-ol', { id: f }));
  const e = await kim('K', 'pto').ol('/api/hujjat-ol', { id: f }); rost('PTO ga fayl ruxsati bor', e.status !== 401 && e.status !== 403 && e.status !== 404, { status: e.status, j: e.j });
});
