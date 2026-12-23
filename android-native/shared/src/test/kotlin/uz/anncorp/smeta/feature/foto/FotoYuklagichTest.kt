package uz.anncorp.smeta.feature.foto

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonElement
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.BytesResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.atomic.AtomicInteger

/** Synthetic ids and bytes only. */
class FotoYuklagichTest {
    private class Api(val javob: (Int, String) -> BytesResult) : BffApi {
        val soni = AtomicInteger(); val hozir = AtomicInteger(); @Volatile var engKop = 0
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?) = ApiResult(404, null)
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
        override suspend fun bffBytes(path: String, maxBytes: Long): BytesResult {
            engKop = maxOf(engKop, hozir.incrementAndGet()); delay(5); hozir.decrementAndGet()
            return javob(soni.incrementAndGet(), path)
        }
    }
    private fun yuklagich(a: Api) = FotoYuklagich(a, parallel = 3, kutishMs = 1) { b, px -> if (b.isEmpty()) null else "${b.size}@$px" }
    private val ok = BytesResult(200, byteArrayOf(1, 2))

    @Test fun `lenta bir vaqtda uchtadan ortiq rasm yuklamaydi va keshdan qayta o'qiydi`() = runBlocking {
        val a = Api { _, _ -> ok }; val y = yuklagich(a)
        (1L..40L).map { async { y.kichik(it) } }.awaitAll().forEach { assertEquals(FotoNatija.Tayyor("2@360"), it) }
        assertTrue("eng ko'p ${a.engKop}", a.engKop <= 3); assertEquals(40, a.soni.get())
        y.kichik(40); assertEquals(40, a.soni.get())
        assertEquals(FotoNatija.Tayyor("2@1600"), y.katta(40))
    }

    @Test fun `vaqtinchalik xato bir marta qayta so'raladi, ruxsat yo'q yoki fayl yo'q - so'ralmaydi`() = runBlocking {
        val birXato = Api { n, _ -> if (n == 1) BytesResult(503, null) else ok }
        assertEquals(FotoNatija.Tayyor("2@360"), yuklagich(birXato).kichik(1)); assertEquals(2, birXato.soni.get())
        val tarmoq = Api { _, _ -> BytesResult(0, null) }
        assertEquals(FotoNatija.Xato(true), yuklagich(tarmoq).kichik(1)); assertEquals(2, tarmoq.soni.get())
        for (s in listOf(401, 403, 404)) { val a = Api { _, _ -> BytesResult(s, null) }; assertEquals(FotoNatija.Xato(false), yuklagich(a).kichik(1)); assertEquals(1, a.soni.get()) }
        assertEquals(FotoNatija.Xato(false), yuklagich(Api { _, _ -> BytesResult(200, ByteArray(0)) }).kichik(1))
    }

    @Test fun `so'rov himoyalangan hujjat yo'liga boradi`() = runBlocking {
        val yollar = mutableListOf<String>(); yuklagich(Api { _, p -> yollar += p; ok }).kichik(77)
        assertEquals(listOf("/api/hujjat-ol?id=77"), yollar)
    }
}
