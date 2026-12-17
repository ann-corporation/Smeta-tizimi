package uz.anncorp.smeta.core.bitim

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import java.util.UUID

/** Bitim so'rovi natijasi: [Oflayn] = HTTP javobi umuman kelmadi (yozish bunda yuborilmaydi, jim yutilmaydi); [Xato.matn] serverning o'z matni (bo'lsa). */
sealed interface BitimNatija<out T> {
    data class Tayyor<T>(val qiymat: T) : BitimNatija<T>
    data object Oflayn : BitimNatija<Nothing>
    data class Xato(val matn: String?, val kod: String?, val status: Int) : BitimNatija<Nothing>
}

/**
 * Saytdagi `frontend/src/api/t2-bitim.ts` ning Kotlin nusxasi (mavjud `/api/bitim`, qurilma Bearer'i bilan BFF orqali). Ruxsat va «tomonmi» qoidasi serverda.
 * Polling yo'q (AGENTS §7): ro'yxat va suhbat ekran ochilganda, amaldan keyin va «Yangilash» bilan o'qiladi.
 */
class BitimKlient(private val api: BffApi, private val uuid: () -> String = { UUID.randomUUID().toString() }) {
    suspend fun royxat(kompaniyaId: Long): BitimNatija<List<BitimQator>> =
        oqi("/api/bitim?kompaniya_id=$kompaniyaId") { Bitim.royxat(it) }

    suspend fun tafsilot(kompaniyaId: Long, bitimId: Long): BitimNatija<BitimTafsilot> =
        oqi("/api/bitim?kompaniya_id=$kompaniyaId&bitim_id=$bitimId") { Bitim.tafsilot(it) }

    suspend fun suhbat(kompaniyaId: Long, bitimId: Long): BitimNatija<BitimSuhbat> =
        oqi("/api/bitim?kompaniya_id=$kompaniyaId&bitim_id=$bitimId&suhbat=1") { Bitim.suhbat(it) }

    /** Yangi karta (xabar / javob). `operation_id` HAR AMAL uchun yangi uuid (takror bosish o'sha natijani beradi). */
    suspend fun karta(kompaniyaId: Long, bitimId: Long, k: YangiKarta): BitimNatija<Unit> {
        val body = buildJsonObject {
            put("amal", "karta"); put("kompaniya_id", kompaniyaId); put("bitim_id", bitimId); put("operation_id", uuid())
            put("qadam", k.qadam); put("turi", k.turi); put("sarlavha", k.sarlavha); put("matn", k.matn)
            put("kutilgan_rol", JsonNull)
            if (k.otaKartaId != null) put("ota_karta_id", k.otaKartaId) else put("ota_karta_id", JsonNull)
        }
        return yoz(body)
    }

    /** Karta amali: `imzola` yoki `korildi`. Server «sizga kutilganmi» ni bazada tekshiradi. */
    suspend fun amal(kompaniyaId: Long, bitimId: Long, kartaId: Long, imzola: Boolean): BitimNatija<Unit> = yoz(
        buildJsonObject {
            put("amal", "karta_amal"); put("kompaniya_id", kompaniyaId); put("bitim_id", bitimId); put("karta_id", kartaId)
            put("amal_turi", if (imzola) "imzola" else "korildi")
        },
    )

    private suspend fun yoz(body: JsonElement): BitimNatija<Unit> = natija(api.bff("/api/bitim", "POST", body)) { Unit }

    private suspend fun <T : Any> oqi(yol: String, tanla: (JsonElement?) -> T?): BitimNatija<T> = natija(api.bff(yol), tanla)

    internal companion object {
        fun <T : Any> natija(r: ApiResult, tanla: (JsonElement?) -> T?): BitimNatija<T> {
            if (r.networkError) return BitimNatija.Oflayn
            val o = r.body.obj()
            val rad = !r.ok || (o?.get("ok") as? JsonPrimitive)?.content == "false"
            if (rad) return BitimNatija.Xato(o?.get("error").str(), o?.get("code").str() ?: r.code, r.status)
            return tanla(r.body)?.let { BitimNatija.Tayyor(it) } ?: BitimNatija.Xato(null, "SHAKL", r.status)
        }
    }
}
