# Android roadmap (after P5)

Audit of web features that field and office users need most and that are still web-fallback (opened in the authenticated WebView), by impact / effort.

| # | Feature | Impact | Effort | Notes |
| --- | --- | --- | --- | --- |
| done P5 | Full estimate tree (RZ -> BL -> RS/MAT/OB), search with parent path, fact entry from a BL row | very high | M | Room table `smeta_node`, filled by the object packet |
| done P5 | F-2 list + status + detail per object | high | S | `akt_reestr_obyekt_v1`; sums stay on the web (no QQS/markup split in the list) |
| done P5 | Boss panel (`rahbar_panel_v1`) | high | M | |
| 1 | F-2 PDF / Excel open | high | M | Needs server: add `/api/hujjat-ol` + `/api/hujjat-royxat` to the BFF allow-list and a binary download path in `ApiClient`; then `PdfRenderer` viewer |
| 2 | Documents (hujjatlar) list + PDF/image viewer | high | M | Same server work as above |
| done B9 | Notifications centre (full list, filters) | medium | S | Cursor paging (`keyin_id`, pages of 50, "Load more"), unread-only asked from the server (`oqilmagan=1`), type (group) and object chips filtered on the device. Fixed: the `limit` param was never sent (server default 50 was used). Missing server params: `mavzu`/group and `obyekt_id` filters, and `obyekt_id` as a column of `t2_bildirishnomalar_v1` (today only read from `parametrlar.obyekt_id` when the event carries it) |
| 4 | Per-row QQS / markup package in the tree | medium | M | Server would have to return a per-node sum package; today rows carry only the markup-free amount |
| 5 | Resource statement (resurs vedomost), M-29 | medium | L | Packet already has resources; needs aggregation read |
| 6 | Smeta editing (rows, prices, replacements) | medium | L | Web-only on purpose until offline conflict rules exist |
| 7 | Finance / payments entry, debtors drill-down | medium | L | Boss panel shows totals only |
| 8 | AOSR / executive documents | medium | L | |
| done (code; server flag off) | Delta sync for the packet (xid8 snapshot-xmin horizon) instead of full re-download | performance | M | ADR OBYEKT_PAKET_OFFLINE_DESKTOP_V1 section 1.3; migration 20270204000200 + gateway `OBYEKT_PAKET_DELTA=1` + `PaketDelta.kt`; full reload when the horizon is older than the journal window, the code seal changed, >5000 changes or any merge check fails; a full reload also every 24 h |

## Round P8 (0.1.9)

Native now: warehouse (stock, receipts and issues lists, item card with history, fuzzy Latin/Cyrillic search, typed and voice commands with a server-parsed preview), company F-2 registry, cumulative statement per object (files from the server document engine), fact acceptance (usta drafts, PIN step-up through the API client), debtors drill-down with the per-object boss panel, resource statement. Hub duplicate (Director console / Boss panel) removed.

The warehouse client (Android + Windows) is aligned with the real POST /api/ombor-buyruq contract and pinned by OmborServerContractTest (shared); the BFF allow-list MOBIL_OMBOR_AMAL is unchanged.

Done (Q4): row-level cumulative table (read only, GET /api/hujjat-nazorat?amal=nakopitelniy in the BFF).
Still open: texnadzor acceptance for the external party (needs /api/tomon + nazorat in the mobile BFF), profile photo / sessions / notification settings (need /api/profil actions in the BFF allow-list), voice command server endpoint in the BFF allow-list.

## Round P10 (0.1.10)

Native now: Settings (photo pick/crop/upload/remove via /api/mobil/avatar -> R2 r2Yoz, name/phone, language, theme, per-type notification switches + Telegram bot prefs, PIN/biometrics, active session + sign out other devices with device re-enrolment, cache, about/update check, log out) and texnadzor acceptance (/api/tomon taqdimlar + f2_tekshiruv + nazorat_qaror, server step-up PIN). BFF allow-list: profil GET/yangila/boshqa_sessiyalar_chiqish, tomon (nazorat sections/decisions), telegram (status + sozlama).

DONE (Round P10b): own device-session list + sign out one / all others (GET/POST /api/sessiyalar, migration 20270203000900 file-only, Android Settings + Windows Settings panel; the desktop now enrols as `windows`, no longer looks like Android). Still open: avatar shown to other users (people lists), row-level cumulative table.

## Round B9

Status / navigation bar colour follows the APP theme (not the phone theme) from the first frame: `MainActivity.applyBars` is called in `onCreate` before Compose and again on every theme change (done earlier; this round only records it and adds the notifications centre filters above).

## Real-run findings (05.12, main after #883/#888/#893)

Found by launching both apps on main (screenshots in `D:\Dev\ilova-skrinshot\`). Not fixed yet:
- Windows: at a 1360 px window the Nakop "Qatorlar jadvali" table cuts off its right-hand columns (JORIY ...). Needs a horizontal scroll or narrower columns.
- Android: Nakopitelniy (from the "Yana" hub) asks for the object again even when an object is already selected in the context bar. Open `nakop/{id}` directly when an object is selected (as the Disk "Tizimda ochish" path already does).
- #913 / #920 vs server #924: the `korinish` preview returns JSON (`varaqlar`), not file bytes: render it in-app. `narx_aniq:false` means a minimum price: the button must read "12 tokendan".
