# Jarvis → существующий Smeta MCP

Один core `functions/_shared/jarvis/chat.ts` вызывает существующий Worker `smeta-mcp`, SDK и инструменты `mcp/smeta-mcp/src/tools`. Web/Telegram/native BFF используют тот же core. Отдельной базы, сервера или вычислителя нет.

L0 при выпуске связывает Pages с существующим Worker: Service binding `SMETA_MCP`, service `smeta-mcp`. На Worker настраивается **существующий** секрет SSO `SESSIYA_KALIT` с тем же значением, что у приложения. Значение не попадает в репозиторий, ответы или модель. Codex конфигурацию production не изменял. До этих действий нельзя считать production подключённым.

**2026-12-03:** вместо копии `SESSIYA_KALIT` используется отдельный секрет `JARVIS_MCP_KALIT` (одинаковый на Pages и Worker, ≥32 символа). Pages сам проверяет cookie и передаёт Worker короткоживущий (2 мин) подписанный заголовок `X-Jarvis-Belgi` только с id пользователя и сроком сессии; роли/права Worker берёт из базы (`roleAuthority`). Ротация `JARVIS_MCP_KALIT` никого не разлогинивает. Путь через cookie остаётся, если на Worker задан `SESSIYA_KALIT`.

До включения L0 сверяет, что Hyperdrive MCP и SUPABASE_URL приложения/Worker указывают на один проект. Проверяются actor/current company и одинаковый read-only объект на каналах; строки подключения и реальные данные не публикуются. Код/protocol tests не доказывают эту production-конфигурацию.

Вызов `/jarvis/mcp` проверяет cookie существующим `tekshir`, затем актуальную `roleAuthority`, capabilities/explicit denials и сужает область до `X-Jarvis-Company`. Заголовок компании выставляет API core, членство проверяет MCP. Native BFF уже заменяет device Bearer на серверную cookie с исходным сроком действия. Общего административного токена нет.

Клиент использует настоящие `initialize`, `notifications/initialized`, `tools/list`, `resources/read(smeta://qoidalar)`, `tools/call`. 16 существующих read tools + search/fetch доступны модели как `smeta__<имя>`. Контракт входа поступает из MCP; SQL и роль/актор из модели запрещены. Ограничения вывода и ошибки не превращаются в выдуманный ответ или обрезанную сумму.

SSO-вход регистрирует только read tools. Существующий OAuth `/mcp` остаётся прежним, включая его write tools. В Jarvis записи пока идут через существующий signed preview/подтверждение; эта поставка не объявляет остальные writers, PIN/биометрию, Studio workflow, полную историю/offline queue или live acceptance завершёнными.

Приёмка: реальные SDK/Streamable HTTP + подменённые SQL/roleAuthority; API→core→MCP transport, отрицательные права/tenant/session, неизменённые source NULL/0/минус. Production проверяется отдельно после выпуска L0, на текущем actor/company без реальных записей.

Адаптация к main b419aa7f: transport_tekshir и f2_jami доступны через тот же MCP. Обязательный kompaniya_id у f2_jami подставляется из проверенного current company; поле скрыто от модели, её попытка подставить компанию отклоняется. OAuth SQL/schema, F2 file/package и Telegram login сохранены; SSO Jarvis их не регистрирует. Нормативный R2 reader подключается отдельно через #741.
