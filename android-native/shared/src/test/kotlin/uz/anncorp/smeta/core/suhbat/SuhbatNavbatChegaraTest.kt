package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import uz.anncorp.smeta.core.data.RetryLimits
import uz.anncorp.smeta.core.data.SecretCipher

/** Chat navbati: tarmoq xatosi cheksiz qayta yuborilmaydi (sintetik ma'lumot). */
class SuhbatNavbatChegaraTest {
    @get:Rule val papka = TemporaryFolder()

    private val cipher = object : SecretCipher {
        override fun encrypt(plain: ByteArray) = plain.map { (it.toInt() xor 0x5A).toByte() }.toByteArray()
        override fun decrypt(data: ByteArray) = encrypt(data)
    }

    private object BoshMedia : SuhbatMediaYol {
        override suspend fun yukla(suhbat: String, klientId: String, fayl: SuhbatFayl, matn: String?, javobSeq: Long?): SuhbatNatija<SuhbatXabar> = SuhbatNatija.Tarmoq
        override suspend fun ol(suhbat: String, seq: Long): SuhbatNatija<ByteArray> = SuhbatNatija.Tarmoq
    }

    @Test fun chegaradan_keyin_toxtaydi_va_faqat_tugma_bilan_ketadi() = runTest {
        var soni = 0
        var vaqt = 100L
        val n = SuhbatNavbat({ SuhbatXabarKlient({ soni++; SuhbatNatija.Tarmoq }) }, { BoshMedia }, papka.root, cipher, { "d1" }) { vaqt }
        val id = n.qosh("dm-1-2", "salom", null)
        vaqt += RetryLimits.MAX_AGE_MS
        repeat(RetryLimits.MIN_AGED_ATTEMPTS + 5) { n.hammasiniYubor() }
        assertEquals(RetryLimits.MIN_AGED_ATTEMPTS, soni)
        assertEquals(SuhbatNavbat.URINISH_TUGADI, n.kutilayotgan("dm-1-2").single().xato)
        n.yubor(id)
        assertEquals(RetryLimits.MIN_AGED_ATTEMPTS + 1, soni)
        assertEquals(SuhbatNavbat.TARMOQ, n.kutilayotgan("dm-1-2").single().xato)
    }
}
