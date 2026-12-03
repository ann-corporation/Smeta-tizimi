# PUL NULL AUDIT — 2026-12 (NULL-AUDIT-20261203)

Qoida (AGENTS §2b, header): `null` = noma'lum, hech qachon 0 emas. Bu hujjat export / svod / panel yo'llaridagi
`coalesce(x,0)`, `GREATEST`, `?? 0`, `|| 0`, `Number(x)||0` ifodalarini ro'yxatga oladi va noma'lum pulni 0 qilib
jamini pasaytirayotganlarini ajratadi.

Qamrov: `frontend/src/lib/**` (pul kalkulyatorlari/eksportlari) — grep bo'yicha to'liq (pul so'zli ~250 qator ko'rildi, yuqori xavflilari
qo'lda o'qildi); `frontend/functions/api/**` va `_shared/**` — to'liq grep (pul bilan bog'liq `?? 0` faqat hisoblagich/saralash);
`mcp/smeta-mcp/src/tools/**` — grep; `supabase/migrations` — faqat asosiy svod/panel migratsiyalari (rahbar_panel, svod_yaxlit,
direktor_pult_kesh, obyekt_jami_kesh, qator_ota_jami_rollup, shartnoma_svod) tekshirildi, har funksiyaning ENG SO'NGGI ta'rifi
to'liq o'qilmadi (tasdiqlanmagan qism — «Qolgan»).

Qulflar: narx-dinamika, pto-nazorat, f2 draft engine, pto-invariant* fayllariga tegilmadi (ops/ACTIVE_TASKS.json da faol vazifa yo'q, header ro'yxati hisobga olindi).

## Jadval

Belgi: **H** = hiding (yashirmoqda), **L** = legit.  Holat: FIX = shu PR'da tuzatildi, QOLGAN = keyingi ishga.

| file:line | ifoda | tur | ta'sir | fix |
|---|---|---|---|---|
| frontend/src/lib/qarzdorlik/eksport.ts:121-125 (eski) | `reduce((a,s)=>a+(s.summa ?? 0),0)` H/I/J/K ИТОГО | **H** | Shartnoma summasi/qarzi noma'lum bo'lsa ИТОГО jim kamayadi; hammasi noma'lum bo'lsa «0» chiqadi | FIX: `eksportJamilari` — ma'lumlar yig'iladi, noma'lum soni izohda (L ustun), ma'lum yo'q bo'lsa bo'sh katak |
| frontend/src/lib/svod-yaxlit.ts:111 | `(q.hajm ?? 0) * q.narx` (bolimJamilari.smeta) | **H** | Hajmi yo'q qator smetaga 0 bo'lib kiradi, bo'lim smetasi/qoldig'i jim kam | FIX: `smetaNomalum` hisoblagichi qaytariladi, raqam o'zgarmaydi |
| frontend/src/lib/smeta-versiya/faollashtirish-farq.ts:65,91-92 | `son(x.f2_summa) ?? 0` | **H** | F2 summasi noma'lum qator pereraschet «minus»/f2Summa ga 0 | FIX: `f2.summaNomalum` + `jami.f2Nomalum` |
| frontend/src/lib/sotuv/panel-korinish.ts:31 | `Math.max(0, q[kalit] ?? 0)` aging | **H** | Noma'lum qarz ustuni 0 ustun sifatida chiziladi | FIX: `nomalum:true` bayrog'i (UI belgilashi — QOLGAN) |
| frontend/src/lib/sotuv/hisob.ts:73 | `Math.max(0, p.narx - boshlangich - Math.max(0,p.subsidiya??0))` | L | `subsidiya` ixtiyoriy kirish (0 = yo'q), kalkulyator parametri | — |
| frontend/src/lib/ostatka-export.ts:322 | `Number(h.fakt_hajm ?? 0)` | H? (hajm, pul emas; holat qatori bor, fakt_hajm null) | Fakt hajmi null qatorda fakt 0 sanaladi | LEGIT (NULL-AUDIT-2): `t2_qator_holat.fakt_hajm` — ko'rinishda `coalesce(sum(aq.hajm) filter (tur='fakt'),0)`, TS turi `fakt_hajm: number` (null bo'lmaydi); «fakt hujjati yo'q» = 0 bajarilgan. Noma'lum holati — `holat` qatori YO'Q (`h ? … : null`) — allaqachon null. `?? 0` himoya kodi, haqiqiy ma'lumotda ishlamaydi; o'zgartirilmadi |
| frontend/src/lib/ostatka-export.ts:436,470 | `reduce(... ?? 0)` | L | `q.summa != null` filtri bor; `koOf` null bo'lsa yuqorida null tarqaladi (:462) | — |
| frontend/src/lib/lrv-plus-export.ts:317 | `fakt += out[j].faktSumma ?? 0` | L | Egasi qoidasi 2026-10-08 (ma'lum summalar jami) + T3 izohi (:735) noma'lum sonini ko'rsatadi | — |
| frontend/src/lib/lrv-plus-export.ts:619 | `katYigindi[nk] += q.summaQiymat ?? 0` | H (zaif) | Kategoriya J..O jami: summasiz bargi qatorlar soni (`katQatorSoni`) ga kiradi, summa 0 | FIX (NULL-AUDIT-2): `kategoriyaJamilari` — yig'indi o'zgarmagan (egasi qoidasi 2026-10-08), `nomalum` soni; hammasi noma'lum kategoriya — bo'sh katak (0 emas), noma'lum bor kategoriya ЖАМИ katagida izoh. (T3 izohi SheetJS orqali yoziladi va ExcelJS qayta yozganda matnsiz qoladi — alohida ogohlantirish, tegilmadi) |
| frontend/src/lib/lrv-plus-export.ts:604-606 | `knownSum ... pick ?? 0` | L | Egasi qoidasi: jami = ma'lum summalar yig'indisi | — |
| frontend/src/lib/tugun-summa.ts:66 | `rzlar.some(non-null) ? sum(son ?? 0) : null` | L | Hech biri ma'lum bo'lmasa null; qisman — ma'lumlar yig'indisi (egasi qoidasi) | — |
| frontend/src/lib/f2-ierarxiya.ts:57,65 | `(sum ?? 0)+...` | L | Egasi qoidasi (kod izohi): ma'lum summalar yig'iladi, `sum` null ochiq | — |
| frontend/src/lib/f2-exact-write.ts:59 | `s + (r.summa ?? 0)` | L | Filtr `summaBor && summa!==0`; ogohlantirish matni uchun | — |
| frontend/src/lib/hisob-yadro/kategoriya.ts:70-96, kaskad.ts:101-218, f2-podval.ts:51-54 | `summalar[k] ?? 0`, `katJami` | L | Kategoriya yig'indi akkumulyatorlari (kalit yo'q = hali qator qo'shilmagan); noma'lum alohida `k.nomalum` da yuritiladi | — |
| frontend/src/lib/smeta-versiya/hisob.ts:67,74,151 | `(v ?? 0) * f` | L | Kategoriya akkumulyatori; `narxsiz` hisoblagichi bor (:151) | — |
| frontend/src/lib/fakt-qamrov.ts:139,162,176 | `(summa ?? 0)+v` | L | `q.summa != null` bilan himoyalangan | — |
| frontend/src/lib/pereraschet-fakt.ts:107-111 | `son(q.f2_summa) ?? 0` | L | `f2_summa_nomalum` bayrog'i bevosita keyingi qatorda | — |
| frontend/src/lib/pereraschet-yagona.ts:79,97 | `faktHajm ?? 0` | L | Hajm; `narx_yoq`/`f2_summa_yoq` sabablari bor | — |
| frontend/src/lib/sverka-1c/tahlil.ts:127 | `sum = reduce(a + (b ?? 0))` | L | Daftar (debet/kredit) bo'sh katak = yozuv yo'q | — |
| frontend/src/lib/sverka-1c/f2-moslash.ts:52,140-149 | `Number(x ?? 0)`, `b.asosiy ?? 0` | H | Sverka birliklari `asosiy` null bo'lsa f2Jami/farq ga 0; per-Продажа qatorda `nomalumSoni` bor edi, jami KPI da yo'q edi | FIX (NULL-AUDIT-2): `jami.nomalumSoni` + KPI chip (raqam o'zgarmagan: ma'lum summalar yig'indisi) |
| frontend/src/lib/smeta-anatomiya/nakrutka.ts:794-803, f2-yaxlit.ts:84 | `(x?.summa ?? 0)` | L | Tekshiruv (kontrol) formulalari, kategoriya yo'q = 0 | — |
| frontend/src/lib/nakrutka-podval.ts:217-227 | `q[col] ?? 0` | L | Excel katagi: kalit yo'q = ustun bo'sh, `bosh` bilan null katak yoziladi | — |
| frontend/src/lib/ustamali-summa.ts:29-131, svod-yaxlit.ts:195 | `katJami + k.nomalum + (yaxlit ?? 0)` | L | `nomalum` alohida; `?? 0` — ixtiyoriy yaxlit maydonlari | — |
| frontend/src/lib/summa-paket.ts:45 | `son0 = son(v) ?? 0` | L? | Yordamchi; chaqiruv joylari alohida tekshirilmadi | QOLGAN |
| frontend/src/lib/narx-korinish.ts:33,44 | `asos ?? 0`, `q.qiymat ?? 0` | L? | Narx o'zgarish ko'rinishi; asos null bo'lsa 0 dan boshlanadi — tekshirilmadi | QOLGAN |
| frontend/functions/api/**, _shared/** | `?? 0` pul so'zli | L | Faqat token/hisoblagich/saralash (`telegram-toliq-fakt.ts:127` saralash kaliti) | — |
| mcp/smeta-mcp/src/tools/f2-import.ts:269, ish-oqimi.ts:697, pto.ts:490 | `reduce(... ?? 0)` null-guarded | L | Hammasi `some/every == null ? null` bilan o'ralgan, `pto.ts:490` net_summa null tarqaladi | — |
| supabase/migrations/20261114600000_t2_rahbar_panel_v1.sql:194-203 | `coalesce((a->>'chel')::numeric,0)` | L | Kategoriya agregatlari (kalit yo'q = qator yo'q); noma'lum `nomalum`/`narxsiz` bilan alohida | — |
| supabase/migrations/20261113500000_t2_svod_yaxlit_v1.sql:68,237-283 | `coalesce(sum(summa) filter(...),0)` | L | Ma'lum summalar yig'indisi, qator bo'lmasa 0 | — |
| supabase/migrations/20261222100000_t2_obyekt_jami_kesh_v1.sql:42-43 | `COALESCE(a.narxsiz,0)` | L | hisoblagich | — |
| supabase/migrations/20261214400000_t2_direktor_pult_kesh_v1.sql:320-323 (`t2_rahbar_pult_v1`) | `greatest(coalesce((o->>'qarz')::numeric,0),0)` -> `pul_tasiri` | **H** | Noma'lum qarz obyektning «pul ta'siri» reytingi/qiymatida 0; xavfli obyektlar top-5 tartibi pasayadi | FIX (NULL-AUDIT-2): ENG SO'NGGI ta'rif = shu fayl (boshqa migratsiya tegmagan); `20270204000100_t2_rahbar_pult_pul_null_v1` — qarz/summa_tasir noma'lum → `pul_tasiri` null + `pul_tasiri_nomalum`, javobda `xavfli_pul_nomalum`, tartib `nulls last`; pglite OLD-vs-NEW test |

## Hisob

- Topilgan **hiding** holatlar: 8 (eksport ИТОГО, bolimJamilari smeta, faollashtirish f2 summa, aging, lrv-plus kategoriya jami, ostatka fakt_hajm, sverka f2-moslash `asosiy`, rahbar_pult `pul_tasiri`).
- #825 da tuzatildi: 4 (qarzdorlik ИТОГО, svod-yaxlit smeta, faollashtirish-farq F2, aging).
- NULL-AUDIT-2 da: 3 tuzatildi (lrv-plus kategoriya jami, sverka f2-moslash, rahbar_pult pul_tasiri), 1 legit deb hujjatlandi (ostatka fakt_hajm).
- Legit (sabab bilan): ~20 guruh.
- SQL: `20270204000100_t2_rahbar_pult_pul_null_v1` (+ rollback + acceptance), tasdiqlangan emas (hech qachon qo'llanmagan).
