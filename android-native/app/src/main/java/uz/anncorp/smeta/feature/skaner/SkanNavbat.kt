package uz.anncorp.smeta.feature.skaner

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrl
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.db.OutboxDao
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.skaner.SkanYuboruvchi
import uz.anncorp.smeta.core.suhbat.SuhbatKlient
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import java.io.File

/** Outbox branch of a scan: the shared sender over Room and the files next to the job; a delivered job removes its files. */
suspend fun skanYubor(e: OutboxEntity, dao: OutboxDao, api: BffApi, client: ApiClient): ApiResult {
    val suhbat = SuhbatKlient(client.http, BuildConfig.API_BASE_URL.toHttpUrl())
    val r = SkanYuboruvchi(
        api,
        { yol -> runCatching { File(yol).readBytes() }.getOrNull() },
        { id, payload -> dao.get(id)?.let { dao.upsert(it.copy(payloadJson = payload)) } },
        { s, klientId, matn ->
            when (val x = suhbat.yubor(s, klientId, matn)) {
                is SuhbatNatija.Tayyor -> ApiResult(200, null)
                SuhbatNatija.Tarmoq -> ApiResult(0, null)
                SuhbatNatija.Yopiq -> xato(422, "SUHBAT_OCHIQ_EMAS")
                is SuhbatNatija.Xato -> xato(if (x.status in 200..299) 422 else x.status, x.kod)
            }
        },
    ).yubor(e.id, e.payloadJson)
    if (r.ok && r.code == null) SkanStore.cleanup(e)
    return r
}

private fun xato(status: Int, code: String) =
    ApiResult(status, buildJsonObject { put("ok", false); put("code", code); put("error", code) }, code)
