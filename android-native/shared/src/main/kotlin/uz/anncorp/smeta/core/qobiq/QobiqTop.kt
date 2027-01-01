package uz.anncorp.smeta.core.qobiq

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.feature.ombor.searchKey

/*
 * Qobiq yuqori paneli (Windows + Android): saytdagi `frontend/src/qobiq/balans.ts` + `QobiqUstBar.tsx` + `umumiy/kontekst/sinovFiltr.ts` ning Kotlin nusxasi.
 * Ikki hisob: «MEN» = foydalanuvchining O'ZINING shaxsiy ish joyi balansi, «KOMPANIYA · TO'LAYDI» = tanlangan tashkilot balansi; ikkalasi ham MAVJUD
 * `token_holat_v1` (yangi daftar yo'q). Ilova hech narsani hisoblamaydi: son serverdan keladi, noma'lum — «—» (0 emas).
 */
enum class Tolovchi { MEN, KOMPANIYA }

object QobiqBalans {
    /** Server balansni son yoki matn («839782.00») qilib berishi mumkin; yaroqsiz -> null («—» ko'rsatiladi). */
    fun soni(v: JsonElement?): Long? = v.num()?.takeIf { it.isFinite() }?.toLong()

    /** 839782 -> «839 782» (ingichka probel U+2009: satr uzilmasligi uchun); manfiy — «−». */
    fun matn(v: Long?): String {
        if (v == null) return "—"
        val raqam = Math.abs(v).toString().reversed().chunked(3).joinToString(" ").reversed()
        return if (v < 0) "−$raqam" else raqam
    }

    /** Foydalanuvchining shaxsiy ish joyi (superadmin ro'yxatida boshqalarniki ham bo'lishi mumkin; birinchisi). */
    fun shaxsiy(joylar: List<Workplace>): Workplace? = joylar.firstOrNull { it.turi == "shaxsiy" }

    /** Tanlangan tashkilot (joriy ish joyi shaxsiy bo'lsa — yo'q). */
    fun tashkilot(joriy: Workplace?): Workplace? = joriy?.takeIf { it.turi != "shaxsiy" }

    /** Amal tanlangan ish joyi hisobidan yechiladi (token siyosati §4.4): shaxsiy joyda MEN, tashkilotda KOMPANIYA. */
    fun tolaydi(joriy: Workplace?): Tolovchi? = when {
        joriy == null -> null
        joriy.turi == "shaxsiy" -> Tolovchi.MEN
        else -> Tolovchi.KOMPANIYA
    }

    /**
     * Ish joyi tanlagichida ko'rinadiganlar (saytdagi `korinadiganlar`): nomi SINOV/TEST bo'lganlar yashirin; shaxsiylardan faqat bittasi;
     * JORIY joy hech qachon yashirilmaydi; natija bo'sh qolsa filtr qo'llanmaydi. [hammasi] = superadmin «hammasini ko'rsat».
     */
    fun korinadigan(joylar: List<Workplace>, joriyId: Long?, hammasi: Boolean = false): List<Workplace> {
        if (hammasi) return joylar
        var shaxsiyKorildi = joylar.any { it.companyId == joriyId && it.turi == "shaxsiy" }
        val chiqish = joylar.filter { j ->
            when {
                j.companyId == joriyId -> true
                SuhbatRoyxat.sinovNomiMi(j.nom) -> false
                j.turi == "shaxsiy" -> if (shaxsiyKorildi) false else { shaxsiyKorildi = true; true }
                else -> true
            }
        }
        return chiqish.ifEmpty { joylar }
    }

    fun yashirinSoni(joylar: List<Workplace>, korinadi: List<Workplace>): Int = joylar.size - korinadi.size
}

/** «Sizdan kutilmoqda» kartasi (`/api/kutilmoqda` -> `t2_kutilmoqda_v1`; sayt `lib/kutilmoqda/kutilmoqda.ts` `Karta`). Summa ilovada KO'RSATILMAYDI (pul faqat server yadrosidan, AGENTS §2b). */
data class KutilmoqdaKarta(
    val tur: String, val manbaJadval: String, val manbaId: Long, val obyektId: Long?, val sarlavha: String, val kimdan: String?,
    val muddat: String?, val amallar: List<String>, val kechikkan: Boolean, val oqilmagan: Boolean,
) {
    /** Tugma qaror chiqariladigan MAVJUD sahifaga olib boradi (saytdagi `kartaHavolasi`): qaror o'sha yerda, qulf/step-up bilan. */
    val sahifa: String get() {
        val id = manbaId.takeIf { it > 0 }
        return when (manbaJadval) {
            "t2_tomon_taqdim" -> if (id != null) "/admin/taqdimlar?id=$id" else "/admin/taqdimlar"
            "t2_hujjat_zanjir" -> if (id != null) "/admin/hujjat-aylanish?zanjir=$id" else "/admin/hujjat-aylanish"
            "t2_xat" -> if (id != null) "/admin/hujjat-aylanish?xat=$id" else "/admin/hujjat-aylanish"
            "t2_tomon_murojaat" -> if (id != null) "/admin/murojaatlar?id=$id" else "/admin/murojaatlar"
            "t2_usta_fakt_qoralama" -> if (id != null) "/admin/fakt?obyekt=$id" else "/admin/fakt"
            "t2_naryad" -> if (id != null) "/admin/naryad?id=$id" else "/admin/naryad"
            "t2_erp_taminot", "t2_zayavka_xarid" -> "/admin/xarid"
            "t2_planyorka" -> "/admin/murojaatlar?bolim=planyorka" + (if (id != null) "&id=$id" else "")
            "t2_topshiriq" -> "/admin/topshiriqlar"
            "t2_izoh" -> "/admin/taqdimlar"
            else -> "/admin/bugun"
        }
    }

    /** Birlamchi tugma: birinchi «ochish»dan boshqa amal; bo'lmasa «ochish». */
    val asosiyAmal: String get() = amallar.firstOrNull { it != "ochish" } ?: "ochish"
}

data class KutilmoqdaJavob(val qatorlar: List<KutilmoqdaKarta>, val jami: Int, val oqilmagan: Int)

sealed interface KutilmoqdaNatija {
    data class Tayyor(val javob: KutilmoqdaJavob) : KutilmoqdaNatija
    data object Oflayn : KutilmoqdaNatija
    data class Xato(val kod: String) : KutilmoqdaNatija
}

object Kutilmoqda {
    /** Tur yorlig'i (saytdagi tur sanog'i: imzo / tasdiq / javob / yuklash). */
    fun turNomi(tur: String): String = when (tur) {
        "imzo" -> "Imzo"; "tasdiq" -> "Tasdiq"; "javob" -> "Javob"; "yuklash" -> "Yuklash"; else -> tur
    }

    fun tur(qatorlar: List<KutilmoqdaKarta>): Map<String, Int> = qatorlar.groupingBy { it.tur }.eachCount()

    fun parse(body: JsonElement?): KutilmoqdaNatija {
        val o = body.obj() ?: return KutilmoqdaNatija.Xato("SHAKL")
        if (o["ok"].str() == "false") return KutilmoqdaNatija.Xato(o["code"].str() ?: "SERVER")
        val q = o["qatorlar"].arr().orEmpty().mapNotNull { e ->
            val k = e.obj() ?: return@mapNotNull null
            val sarlavha = k["sarlavha"].str() ?: return@mapNotNull null
            KutilmoqdaKarta(
                tur = k["tur"].str().orEmpty(), manbaJadval = k["manba_jadval"].str().orEmpty(), manbaId = k["manba_id"].num()?.toLong() ?: 0L,
                obyektId = k["obyekt_id"].num()?.toLong(), sarlavha = sarlavha, kimdan = k["kimdan"].str(), muddat = k["muddat"].str(),
                amallar = k["amallar"].arr().orEmpty().mapNotNull { it.str() }, kechikkan = k["kechikkan"].str() == "true", oqilmagan = k["oqilmagan"].str() == "true",
            )
        }
        return KutilmoqdaNatija.Tayyor(KutilmoqdaJavob(q, o["jami"].num()?.toInt() ?: q.size, o["oqilmagan"].num()?.toInt() ?: q.count { it.oqilmagan }))
    }
}

/** Yuqori panel ma'lumotlari: balans (`token_holat_v1`, `/api/sb`) va «Sizdan kutilmoqda» (`/api/kutilmoqda`). Polling yo'q: ekran ochilganda va «Yangilash» bilan (AGENTS §7). */
class QobiqTopKlient(private val api: BffApi) {
    suspend fun balans(kompaniyaId: Long): Long? {
        val r = api.bff("/api/sb", "POST", buildJsonObject { put("soro", "token_holat_v1"); put("kompaniya_id", kompaniyaId) })
        if (!r.ok) return null
        val natija = r.body.obj()?.get("natija").obj() ?: return null
        return QobiqBalans.soni(natija["balans"])
    }

    suspend fun kutilmoqda(kompaniyaId: Long, limit: Int = 50): KutilmoqdaNatija {
        val r = api.bff("/api/kutilmoqda?kompaniya_id=$kompaniyaId&limit=$limit")
        if (r.networkError) return KutilmoqdaNatija.Oflayn
        if (!r.ok) return KutilmoqdaNatija.Xato(r.code ?: "HTTP ${r.status}")
        return Kutilmoqda.parse(r.body)
    }
}

/** Ctrl+K palitrasi / Android qidiruvi: obyekt (SINOV yashirin) va asbob nomi bo'yicha guruhlangan natija (saytdagi `qidiruvNatijasi`), lotin/kirill bir xil. */
data class QidiruvNatija(val obyektlar: List<Pair<Long, String>>, val asboblar: List<AsbobTavsif>, val bitimlar: List<QobiqBitimKabinet> = emptyList()) {
    val bosh: Boolean get() = obyektlar.isEmpty() && asboblar.isEmpty() && bitimlar.isEmpty()
}

object QobiqQidiruv {
    /**
     * [bitimKabinetlar] — Bitim ichidagi 13 kabinet (`QobiqBitim.kabinetlar()`): nomi bo'yicha, shuningdek «bitim» so'zi bilan hammasi topiladi.
     * Natijadagi kabinet bosilganda native bitim ekrani shu kabinet filtri bilan ochiladi.
     */
    fun qidir(q: String, obyektlar: List<Pair<Long, String>>, asboblar: List<AsbobTavsif>, cheklov: Int = 6, bitimKabinetlar: List<QobiqBitimKabinet> = emptyList()): QidiruvNatija {
        val s = searchKey(q)
        if (s.isEmpty()) return QidiruvNatija(emptyList(), emptyList())
        return QidiruvNatija(
            obyektlar.filter { !SuhbatRoyxat.sinovNomiMi(it.second) && searchKey(it.second).contains(s) }.take(cheklov),
            asboblar.filter { !it.keyin && searchKey(it.nom + " " + it.tavsif).contains(s) }.take(cheklov),
            bitimKabinetlar.filter { searchKey(QobiqBitim.GURUH_NOMI + " " + it.nom + " " + it.sahifa).contains(s) },
        )
    }
}
