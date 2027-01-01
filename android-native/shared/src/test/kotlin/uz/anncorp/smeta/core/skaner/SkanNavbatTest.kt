package uz.anncorp.smeta.core.skaner

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.SecretCipher
import java.io.File

/** Synthetic data only. */
class SkanNavbatTest {
    @get:Rule val tmp = TemporaryFolder()

    private val cipher = object : SecretCipher {
        override fun encrypt(plain: ByteArray) = ByteArray(plain.size) { (plain[it].toInt() xor 0x5A).toByte() }
        override fun decrypt(data: ByteArray) = encrypt(data)
    }
    private var egasi: String? = "device-a"
    private fun navbat(d: File = File(tmp.root, "q")) = SkanNavbat(d, cipher) { egasi }

    private fun qoy(n: SkanNavbat, id: String = "job-00000001"): SkanIsh {
        val f = n.fayl(id, "skan.pdf", "sinov".toByteArray())
        val ish = SkanIsh(8, 3, SkanManzil.FAYL, nom = "Sinov", pdf = f, sana = "2026-03-10")
        assertTrue(n.qosh(id, "Fayl", ish, 1))
        return ish
    }

    @Test fun `a job survives a restart, is encrypted and is removed only after success`() = runBlocking {
        val ish = qoy(navbat())
        assertTrue(!File(ish.pdf.yol).readBytes().contentEquals("sinov".toByteArray()))
        val n = navbat()
        assertEquals(1, n.royxat().size)
        assertArrayEquals("sinov".toByteArray(), n.oqi(ish.pdf.yol))
        assertEquals(0, n.hammasi { _, _, _ -> ApiResult(0, null) })
        assertNull(n.royxat().single().rad)
        assertEquals(1, n.hammasi { _, _, _ -> ApiResult(200, null) })
        assertTrue(n.royxat().isEmpty())
        assertNull(n.oqi(ish.pdf.yol))
    }

    @Test fun `progress is kept and a refusal is not retried by itself`() = runBlocking {
        val n = navbat()
        qoy(n)
        n.yubor("job-00000001") { p, saqla -> saqla(p.replace("\"Sinov\"", "\"Sinov2\"")); ApiResult(403, null, "RUXSAT_YOQ") }
        val y = n.royxat().single()
        assertEquals("RUXSAT_YOQ", y.rad)
        assertTrue(y.payload.contains("Sinov2"))
        var chaqirildi = 0
        n.hammasi { _, _, _ -> chaqirildi++; ApiResult(200, null) }
        assertEquals(0, chaqirildi)
    }

    @Test fun `another sign-in neither sees nor queues`() {
        val n = navbat()
        qoy(n)
        egasi = "device-b"
        assertTrue(n.royxat().isEmpty())
        egasi = null
        assertTrue(!n.qosh("job-00000002", "x", SkanIsh(8, null, SkanManzil.FAYL, nom = "x", pdf = SkanFayl("x", "y"), sana = "2026-03-10")))
    }

    @Test fun `the same person after an expired sign-in gets the job back, another person does not`() = runBlocking {
        var kim: Long? = 7
        val n = SkanNavbat(File(tmp.root, "q"), cipher, kim = { kim }) { egasi }
        qoy(n)
        egasi = "device-b"; kim = 8
        assertTrue(n.royxat().isEmpty())
        assertEquals(0, n.hammasi { _, _, _ -> ApiResult(200, null) })
        egasi = "device-c"; kim = 7
        assertEquals(1, n.hammasi { _, _, _ -> ApiResult(200, null) })
        assertTrue(n.royxat().isEmpty())
    }

    @Test fun `files outside the queue are never read`() {
        val f = tmp.newFile("chet.txt").apply { writeText("x") }
        assertNull(navbat().oqi(f.absolutePath))
    }
}
