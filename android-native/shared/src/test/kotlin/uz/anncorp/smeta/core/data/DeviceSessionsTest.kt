package uz.anncorp.smeta.core.data

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue

class DeviceSessionsTest {
    private class FakeApi(val respond: (String, String, JsonElement?) -> ApiResult) : BffApi {
        val calls = mutableListOf<Triple<String, String, JsonElement?>>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult { calls += Triple(path, method, body); return respond(path, method, body) }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
    }
    private fun ok(s: String) = ApiResult(200, Json.parseToJsonElement(s))
    private fun fail(status: Int, code: String) = ApiResult(status, Json.parseToJsonElement("""{"ok":false,"code":"$code"}"""), code)

    private val list = """{"ok":true,"sessiyalar":[
        {"device_id":"d-old","platforma":"windows","qurilma_nomi":"PC","os":"Windows 11","ilova_versiya":"0.2.0","yaratildi":1,"oxirgi_kirish":50,"tugaydi":9,"joriy":false},
        {"device_id":"d-me","platforma":"android","qurilma_nomi":"Pixel","os":"Android 14","ilova_versiya":"0.2.0","yaratildi":2,"oxirgi_kirish":10,"tugaydi":9,"joriy":true},
        {"device_id":"d-new","platforma":"android","qurilma_nomi":null,"os":null,"ilova_versiya":null,"yaratildi":3,"oxirgi_kirish":null,"tugaydi":9,"joriy":false},
        {"platforma":"android"}]}"""

    @Test fun listPutsCurrentFirstThenNewestAndDropsRowsWithoutId() = runTest {
        val r = DeviceSessionsRepository(FakeApi { _, _, _ -> ok(list) }).list() as DeviceSessionsResult.Ok
        assertEquals(listOf("d-me", "d-old", "d-new"), r.value.map { it.deviceId })
        assertTrue(r.value[0].current); assertEquals(PLATFORM_WINDOWS, r.value[1].platform); assertEquals(null, r.value[2].name)
    }

    @Test fun revokeSendsOneDeviceWithAnOperationIdAndNoActor() = runTest {
        val api = FakeApi { _, _, _ -> ok("""{"ok":true,"soni":1}""") }
        assertTrue(DeviceSessionsRepository(api) { "op-1" }.revoke("d-old") is DeviceSessionsResult.Ok)
        val (path, method, body) = api.calls.single()
        assertEquals("/api/sessiyalar", path); assertEquals("POST", method)
        val o = (body as JsonObject)
        assertEquals(setOf("amal", "device_id", "operation_id"), o.keys)
        assertEquals("bekor", o["amal"]!!.jsonPrimitive.content); assertEquals("d-old", o["device_id"]!!.jsonPrimitive.content); assertEquals("op-1", o["operation_id"]!!.jsonPrimitive.content)
    }

    @Test fun revokeOthersReturnsTheClosedCount() = runTest {
        val api = FakeApi { _, _, _ -> ok("""{"ok":true,"soni":3,"takror":false}""") }
        assertEquals(3, ((DeviceSessionsRepository(api) { "op-2" }.revokeOthers()) as DeviceSessionsResult.Ok).value)
        assertEquals("boshqalar_bekor", (api.calls.single().third as JsonObject)["amal"]!!.jsonPrimitive.content)
    }

    @Test fun errorsMapToTypedCases() = runTest {
        suspend fun err(r: ApiResult) = ((DeviceSessionsRepository(FakeApi { _, _, _ -> r }).revoke("x")) as DeviceSessionsResult.Err).error
        assertEquals(DeviceSessionsError.CURRENT_DEVICE, err(fail(409, "CURRENT_DEVICE")))
        assertEquals(DeviceSessionsError.NOT_FOUND, err(fail(404, "DEVICE_NOT_FOUND")))
        assertEquals(DeviceSessionsError.NETWORK, err(ApiResult(0, null)))
        assertEquals(DeviceSessionsError.UNAUTHORIZED, err(ApiResult(401, null)))
        assertEquals(DeviceSessionsError.SERVER, err(fail(500, "SERVER_XATO")))
    }
}
