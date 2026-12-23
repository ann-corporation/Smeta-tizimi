package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.AuthEvents
import uz.anncorp.smeta.core.data.DeviceCredential
import uz.anncorp.smeta.core.data.SecretCipher
import uz.anncorp.smeta.core.data.TokenStore
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Base64
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread

/**
 * Ilova suhbat klienti HAQIQIY server kodiga qarshi (lokal, deploysiz, bazasiz): `workers/suhbat/nativ/entry.ts` — sayt Pages Functions
 * + suhbat Worker'i + Durable Object'lar; soxta faqat Supabase RPC javoblari.
 *
 * Ishga tushirish (CI da o'tkazib yuboriladi — env yo'q):
 *   cd workers/suhbat && npm ci && npx wrangler dev --local -c nativ/wrangler.toml --port 8797
 *   QURAI_SUHBAT_SERVER=http://127.0.0.1:8797 ./gradlew :shared:test --tests "*SuhbatServerSinovTest" --rerun
 */
class SuhbatServerSinovTest {
    private val manzil = System.getenv("QURAI_SUHBAT_SERVER")

    private class Ochiq : SecretCipher {
        override fun encrypt(plain: ByteArray) = plain
        override fun decrypt(data: ByteArray) = data
    }

    private fun token(n: Int) = Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(32) { n.toByte() })

    private class Qurilma(val tokens: TokenStore, val api: ApiClient, val klient: SuhbatKlient, val xabar: SuhbatXabarKlient, val media: SuhbatMediaKlient)

    private fun qurilma(token: String): Qurilma {
        val base = manzil!!.toHttpUrl()
        val fayl = File.createTempFile("suhbat-sinov", ".bin").apply { delete(); deleteOnExit() }
        val tokens = TokenStore(fayl, Ochiq())
        tokens.save(DeviceCredential("sinov", token, System.currentTimeMillis() + 3_600_000))
        val api = ApiClient(base, tokens, AuthEvents(), Json { ignoreUnknownKeys = true }, "0.0.0-sinov")
        return Qurilma(tokens, api, SuhbatKlient(api.http, base), SuhbatXabarKlient.http(api.http, base), SuhbatMediaKlient(api.http, base))
    }

    private fun <T> SuhbatNatija<T>.ok(): T = (this as? SuhbatNatija.Tayyor)?.qiymat ?: throw AssertionError("kutilgan Tayyor, keldi: $this")

    /** Kichik TCP o'tkazgich: tarmoq uzilishini taqlid qiladi. */
    private class Proksi(private val host: String, private val nishon: Int) {
        private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        private val ulanishlar = CopyOnWriteArrayList<Socket>()
        val port: Int get() = server.localPort

        init {
            thread(isDaemon = true) {
                while (!server.isClosed) {
                    val k = runCatching { server.accept() }.getOrNull() ?: break
                    val s = Socket(host, nishon)
                    ulanishlar.add(k); ulanishlar.add(s)
                    thread(isDaemon = true) { runCatching { k.getInputStream().copyTo(s.getOutputStream()) } }
                    thread(isDaemon = true) { runCatching { s.getInputStream().copyTo(k.getOutputStream()) } }
                }
            }
        }

        fun uz() { ulanishlar.forEach { runCatching { it.close() } }; ulanishlar.clear() }
        fun yop() { server.close(); uz() }
    }

    @Test fun klientHaqiqiyServerBilan() {
        assumeTrue("QURAI_SUHBAT_SERVER berilmagan", !manzil.isNullOrBlank())
        runBlocking {
            val bir = qurilma(token(1))
            val ikki = qurilma(token(2))
            val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
            val base = manzil!!.toHttpUrl()

            // ochish
            val suhbat = bir.xabar.dm(2).ok().info.id
            assertTrue(suhbatIdYaroqli(suhbat))

            // jonli ulanish (ikkinchi foydalanuvchi)
            val push = PushUlanish(ikki.api.http, base)
            val ulandi = scope.async { push.holat.first { it.ochiq } }
            val keldi = scope.async { push.hodisa.first { it is PushHodisa.Xabar } }
            push.boshla(scope)
            withTimeout(15_000) { ulandi.await() }
            delay(500)

            // yuborish + qayta yuborish takror xabar yaratmaydi
            val salom = "Salom, sinov " + System.currentTimeMillis()
            val klientId = UUID.randomUUID().toString()
            bir.klient.yubor(suhbat, klientId, salom).ok()
            bir.klient.yubor(suhbat, klientId, salom).ok()

            // qabul (WebSocket)
            assertEquals(suhbat, (withTimeout(15_000) { keldi.await() } as PushHodisa.Xabar).suhbat)

            // ro'yxat: suhbat ko'rinadi, o'qilmagan 1
            val r = ikki.klient.royxat().ok()
            val element = r.royxat.single { it.suhbat == suhbat }
            assertEquals(salom, element.oxirgiKorinish)

            // tarix
            val tarix = ikki.xabar.tarix(suhbat, null).ok()
            // qayta yuborilgan klient_id bitta xabar (serverda oldingi yurgizishlar qolgan bo'lishi mumkin)
            val seq = tarix.xabarlar.single { it.matn == salom }.seq

            // javob
            ikki.xabar.yubor(suhbat, UUID.randomUUID().toString(), "Qabul qildim", seq).ok()

            // o'qildi holati -> yuboruvchi ko'radi
            val pushBir = PushUlanish(bir.api.http, base)
            val kursor = scope.async { pushBir.hodisa.first { it is PushHodisa.Kursor } }
            pushBir.boshla(scope)
            delay(1500)
            // (javob yozgan odamning kursori o'z xabarigacha surilgan — yangi xabar o'qiladi)
            bir.klient.yubor(suhbat, UUID.randomUUID().toString(), "Ko'rdingizmi").ok()
            val yangi = ikki.xabar.tarix(suhbat, null).ok().xabarlar.last().seq
            ikki.xabar.oqildi(suhbat, yangi).ok()
            val k = withTimeout(15_000) { kursor.await() } as PushHodisa.Kursor
            assertEquals(2L, k.u)
            assertEquals(yangi, k.seq)

            // tarmoq uzilishi (proksi ulanishni kesadi): klient o'zi qayta ulanadi va Qayta beradi
            val proksi = Proksi(base.host, base.port)
            val pushUz = PushUlanish(ikki.api.http, base.newBuilder().port(proksi.port).build())
            pushUz.boshla(scope)
            withTimeout(15_000) { pushUz.holat.first { it.ochiq } }
            val qayta = scope.async { pushUz.hodisa.first { it is PushHodisa.Qayta } }
            delay(200)
            proksi.uz()
            withTimeout(20_000) { qayta.await() }
            assertTrue(pushUz.holat.value.ochiq)
            pushUz.toxtat()
            proksi.yop()

            // ilova fonga o'tdi (toxtat) va qaytdi (boshla): shu orada kelgan xabar uchun ham Qayta beriladi
            push.toxtat()
            bir.klient.yubor(suhbat, UUID.randomUUID().toString(), "Uzilish paytida").ok()
            val qaytdi = scope.async { push.hodisa.first { it is PushHodisa.Qayta } }
            delay(200)
            push.boshla(scope)
            withTimeout(20_000) { qaytdi.await() }
            assertEquals("Uzilish paytida", ikki.xabar.tarix(suhbat, null).ok().xabarlar.last().matn)
            push.toxtat()
            pushBir.toxtat()

            // fayl: multipart shakli server tomonidan qabul qilinadi va baytlar qaytib keladi
            val bayt = byteArrayOf(0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0x45, 0x4F, 0x46)
            bir.media.yukla(suhbat, UUID.randomUUID().toString(), SuhbatFayl("sinov.pdf", "application/pdf", bayt), "izoh", null).ok()
            val oxirgi = ikki.xabar.tarix(suhbat, null).ok().xabarlar.last()
            assertArrayEquals(bayt, ikki.media.ol(suhbat, oxirgi.seq).ok())

            // a'zolar ma'lumoti (o'qildi belgilari shu yerdan)
            assertTrue(ikki.xabar.info(suhbat).ok().info.azolar.single { it.u == 2L }.oqilgan >= yangi)

            // havolalar: qurilma shlyuzi -> middleware -> /api/suhbat-bog (bazadagi RPC javobi sintetik)
            assertEquals(listOf(SuhbatBog(suhbat, obyektId = 5)), suhbatBoglari(bir.api, 7, listOf(suhbat)))
            // shlyuzdan bog'lash (yozish) o'tmaydi, qurilma ham uzilmaydi
            assertEquals(400, bir.api.bff("/api/suhbat-bog", "POST", buildJsonObject { put("amal", "yoz"); put("kompaniya_id", 7); put("suhbat", suhbat) }).status)
            assertTrue(bir.tokens.token() != null)

            // yaroqsiz qurilma: aniq 401, token o'chiriladi (ilova kirish ekraniga qaytadi)
            val yomon = qurilma(token(9))
            val rad = yomon.klient.royxat()
            assertTrue(rad.toString(), rad is SuhbatNatija.Xato && rad.status == 401)
            assertEquals(null, yomon.tokens.token())
            assertTrue(bir.tokens.token() != null)

            scope.cancel()
        }
    }
}
