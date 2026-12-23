package uz.anncorp.smeta.core.data

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import uz.anncorp.smeta.core.suhbat.SuhbatFayl
import uz.anncorp.smeta.core.suhbat.SuhbatMediaKlient
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import uz.anncorp.smeta.feature.disk.DiskOp
import uz.anncorp.smeta.feature.disk.DiskRepository
import uz.anncorp.smeta.feature.disk.diskUploadForm
import uz.anncorp.smeta.feature.haydovchi.yukDalilMultipart
import java.io.File
import java.util.Base64
import java.util.UUID

/**
 * Every upload the app makes, as a company director, against the REAL server code (local, no deploy, no database): the site's Pages Functions with
 * their middleware and a local R2; only the Supabase RPC answers are synthetic (`workers/suhbat/nativ/entry.ts`).
 *
 * Run (skipped without the env, so CI does not need the server):
 *   cd workers/suhbat && npm ci && npx wrangler dev --local -c nativ/wrangler.toml --port 8797
 *   QURAI_SUHBAT_SERVER=http://127.0.0.1:8797 ./gradlew :shared:test --tests "*YuklashServerSinovTest" --rerun
 */
class YuklashServerSinovTest {
    private val manzil = System.getenv("QURAI_SUHBAT_SERVER")

    private class Ochiq : SecretCipher {
        override fun encrypt(plain: ByteArray) = plain
        override fun decrypt(data: ByteArray) = data
    }

    private fun token(n: Int) = Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(32) { n.toByte() })
    private val tokens by lazy {
        TokenStore(File.createTempFile("yuklash-sinov", ".bin").apply { delete(); deleteOnExit() }, Ochiq())
            .also { it.save(DeviceCredential("sinov", token(3), System.currentTimeMillis() + 3_600_000)) }
    }
    private val api by lazy { ApiClient(manzil!!.toHttpUrl(), tokens, AuthEvents(), Json { ignoreUnknownKeys = true }, "0.0.0-sinov") }

    /** A JPEG head and [n] bytes of content: the server checks the first bytes, not the picture. */
    private fun jpeg(n: Int) = ByteArray(n) { (it * 31).toByte() }.also { it[0] = 0xFF.toByte(); it[1] = 0xD8.toByte(); it[2] = 0xFF.toByte() }

    private fun r2(kalit: String): ByteArray? = OkHttpClient().newCall(Request.Builder().url("$manzil/sinov/r2".toHttpUrl().newBuilder().addQueryParameter("k", kalit).build()).build())
        .execute().use { if (it.isSuccessful) it.body!!.bytes() else null }

    private fun tirik() = assertNotNull("the person must stay signed in", tokens.token())
    private fun shart() = assumeTrue("QURAI_SUHBAT_SERVER berilmagan", !manzil.isNullOrBlank())

    @Test fun faktFotosi() = runBlocking {
        shart()
        val foto = jpeg(1_500_000)
        val r = EvidenceUploader(api).uploadPhoto(7, 5, "foto.jpg", foto, qatorId = 11, note = "sinov")
        assertTrue(r.toString(), r is UploadResult.Done)
        assertArrayEquals(foto, r2("kanonik/7/${(r as UploadResult.Done).documentId}"))
        tirik()
    }

    @Test fun obyektHujjati() = runBlocking {
        shart()
        val r = EvidenceUploader(api).uploadTyped(7, 5, "aosr_skan", "skan.pdf", "%PDF-1.4\n%%EOF".toByteArray())
        assertTrue(r.toString(), r is UploadResult.Done)
        tirik()
    }

    @Test fun diskkaRasm() = runBlocking {
        shart()
        assertEquals(DiskOp.DONE, DiskRepository(api).upload("foto.jpg", "image/jpeg", jpeg(40_000), 7, null))
        tirik()
    }

    @Test fun yukFotosi() = runBlocking {
        shart()
        val r = api.yukDalilUpload(yukDalilMultipart(jpeg(30_000), "image/jpeg", UUID.randomUUID().toString())!!)
        assertEquals(r.toString(), 200, r.status)
        tirik()
    }

    @Test fun profilRasmi() = runBlocking {
        shart()
        val rasm = jpeg(20_000)
        assertEquals(200, api.avatarPut(rasm, "image/jpeg").status)
        assertArrayEquals(rasm, api.avatarGet().bytes)
        tirik()
    }

    @Test fun suhbatRasmi() = runBlocking {
        shart()
        val base = manzil!!.toHttpUrl()
        val dm = SuhbatXabarKlient.http(api.http, base).dm(2)
        assertTrue(dm.toString(), dm is SuhbatNatija.Tayyor)
        val id = (dm as SuhbatNatija.Tayyor).qiymat.info.id
        val r = SuhbatMediaKlient(api.http, base).yukla(id, UUID.randomUUID().toString(), SuhbatFayl("foto.jpg", "image/jpeg", jpeg(60_000)), "", null)
        assertTrue(r.toString(), r is SuhbatNatija.Tayyor)
        tirik()
    }

    @Test fun begonaQurilmaYuklayOlmaydi() = runBlocking {
        shart()
        val begona = TokenStore(File.createTempFile("yuklash-begona", ".bin").apply { delete(); deleteOnExit() }, Ochiq())
        begona.save(DeviceCredential("sinov", token(9), System.currentTimeMillis() + 3_600_000))
        val a = ApiClient(manzil!!.toHttpUrl(), begona, AuthEvents(), Json { ignoreUnknownKeys = true }, "0.0.0-sinov")
        assertEquals(401, a.diskUpload(diskUploadForm("foto.jpg", "image/jpeg", jpeg(4_000), UUID.randomUUID().toString(), 7, null)).status)
        assertNull(begona.token())
    }
}
