package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.util.UUID

/*
 * Self-service device sessions (platform neutral: Android app and Windows desktop share it). Server: GET/POST /api/sessiyalar
 * (own devices only; the server marks the current one; no token, hash or IP ever travels). Revocations carry an operation id so a retry is a no-op.
 */

/** Client identity reported at enrolment (server column `platforma`). Windows used to reuse the Android Origin and looked like Android. */
const val PLATFORM_ANDROID = "android"
const val PLATFORM_WINDOWS = "windows"

data class DeviceSession(
    val deviceId: String, val platform: String, val name: String?, val os: String?, val appVersion: String?,
    val createdAt: Long?, val lastSeen: Long?, val expiresAt: Long?, val current: Boolean,
)

enum class DeviceSessionsError { NETWORK, UNAUTHORIZED, CURRENT_DEVICE, NOT_FOUND, SERVER }

sealed interface DeviceSessionsResult<out T> {
    data class Ok<T>(val value: T) : DeviceSessionsResult<T>
    data class Err(val error: DeviceSessionsError) : DeviceSessionsResult<Nothing>
}

class DeviceSessionsRepository(private val api: BffApi, private val newOperationId: () -> String = { UUID.randomUUID().toString() }) {
    suspend fun list(): DeviceSessionsResult<List<DeviceSession>> {
        val r = api.bff("/api/sessiyalar")
        err(r)?.let { return it }
        return DeviceSessionsResult.Ok(parse(r.body as? JsonObject))
    }

    /** Signs out one OTHER device. The current device is refused by the server (use "log out" for it). */
    suspend fun revoke(deviceId: String): DeviceSessionsResult<Unit> {
        val r = api.bff("/api/sessiyalar", "POST", buildJsonObject { put("amal", "bekor"); put("device_id", deviceId); put("operation_id", newOperationId()) })
        return err(r) ?: DeviceSessionsResult.Ok(Unit)
    }

    /** Signs out every other device; returns how many were closed. */
    suspend fun revokeOthers(): DeviceSessionsResult<Int> {
        val r = api.bff("/api/sessiyalar", "POST", buildJsonObject { put("amal", "boshqalar_bekor"); put("operation_id", newOperationId()) })
        err(r)?.let { return it }
        return DeviceSessionsResult.Ok(((r.body as? JsonObject)?.get("soni") as? JsonPrimitive)?.longOrNull?.toInt() ?: 0)
    }

    private fun err(r: ApiResult): DeviceSessionsResult.Err? {
        if (r.networkError) return DeviceSessionsResult.Err(DeviceSessionsError.NETWORK)
        if (r.unauthorized) return DeviceSessionsResult.Err(DeviceSessionsError.UNAUTHORIZED)
        if (r.ok && ((r.body as? JsonObject)?.get("ok") as? JsonPrimitive)?.booleanOrNull != false) return null
        return DeviceSessionsResult.Err(when {
            r.code == "CURRENT_DEVICE" || r.code == "CURRENT_DEVICE_INVALID" -> DeviceSessionsError.CURRENT_DEVICE
            r.code == "DEVICE_NOT_FOUND" || r.status == 404 -> DeviceSessionsError.NOT_FOUND
            else -> DeviceSessionsError.SERVER
        })
    }

    companion object {
        private fun JsonObject.s(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content?.takeIf { it.isNotEmpty() }
        private fun JsonObject.l(k: String): Long? = (this[k] as? JsonPrimitive)?.longOrNull

        /** Current device first, then newest activity; rows without a valid id are dropped. */
        fun parse(o: JsonObject?): List<DeviceSession> =
            ((o?.get("sessiyalar") as? JsonArray).orEmpty().mapNotNull { e ->
                val d = e as? JsonObject ?: return@mapNotNull null
                val id = d.s("device_id") ?: return@mapNotNull null
                DeviceSession(id, d.s("platforma") ?: "noma'lum", d.s("qurilma_nomi"), d.s("os"), d.s("ilova_versiya"),
                    d.l("yaratildi"), d.l("oxirgi_kirish"), d.l("tugaydi"), (d["joriy"] as? JsonPrimitive)?.booleanOrNull == true)
            }).sortedWith(compareByDescending<DeviceSession> { it.current }.thenByDescending { it.lastSeen ?: it.createdAt ?: 0L })
    }
}
