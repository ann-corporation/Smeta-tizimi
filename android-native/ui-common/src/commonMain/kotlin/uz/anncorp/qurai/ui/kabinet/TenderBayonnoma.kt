package uz.anncorp.qurai.ui.kabinet

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.hujjat.DiskJoy
import uz.anncorp.qurai.ui.hujjat.HujjatSpec
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif.formula
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif.q
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * Tender bayonnomasi (ochilish va g'olib) — Excel. Tarkib saytdagi `bayonnomaXlsx` (frontend/src/lib/tender-ochiq/bayonnoma-export.ts) bilan bir xil:
 * sarlavha, tender nomi, muddat/ochilgan/holat, izoh, jadval (№, Pozitsiya, Birlik, Hajm + har taklif), JAMI (QQS siz) FORMULA, muddat, kafolat, signallar, g'olib asosi,
 * hodisalar jurnali, mazmun xeshi. Hamma qiymat serverdan (`/api/tender-p1` `bayonnoma`); jami faqat Excel formulasi (narxsiz qator bo'lsa «—»). Vaqt belgisi YO'Q.
 * Saytdagi hujjat xom ExcelJS: bu yerda katak MATNI/qiymati/formulasi bir xil, ko'rinish (rang/shrift) umumiy hujjat generatoridan.
 */

data class BnTender(val id: Long, val raqam: String?, val nom: String, val holat: String, val muddat: String?, val ochilganVaqt: String?, val golibAsos: String?)
data class BnQator(val qatorNo: Long, val nom: String, val birlik: String, val miqdor: Double?)
data class BnTaklifQator(val qatorNo: Long, val narx: Double?, val muddatKun: Double?)
data class BnTaklif(val kompaniya: String, val holat: String, val kafolatOy: Double?, val qatorlar: List<BnTaklifQator>)
data class BnJurnal(val id: Long, val hodisa: String, val vaqt: String, val actorId: Long?)
data class BnOgoh(val tur: String, val taklifIdlar: List<Long>)
data class Bayonnoma(val xesh: String, val tender: BnTender, val qatorlar: List<BnQator>, val takliflar: List<BnTaklif>, val jurnal: List<BnJurnal>, val ogohlantirishlar: List<BnOgoh>)

/** `/api/tender-p1` `{ok, natija: Bayonnoma}` ning `natija` qismi -> model. */
fun bayonnomaOqi(n: JsonObject): Bayonnoma? {
    val t = n["tender"].obj() ?: return null
    return Bayonnoma(
        n["xesh"].str().orEmpty(),
        BnTender(t["id"].lng() ?: return null, t["raqam"].str(), t["nom"].str().orEmpty(), t["holat"].str().orEmpty(), t["muddat"].str(), t["ochilgan_vaqt"].str(), t["golib_asos"].str()),
        n["qatorlar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { BnQator(it["qator_no"].lng() ?: return@mapNotNull null, it["nom"].str().orEmpty(), it["birlik"].str().orEmpty(), it["miqdor"].dbl()) } },
        n["takliflar"].arr().orEmpty().mapNotNull { e ->
            val o = e.obj() ?: return@mapNotNull null
            BnTaklif(o["kompaniya"].str().orEmpty(), o["holat"].str().orEmpty(), o["kafolat_oy"].dbl(),
                o["qatorlar"].arr().orEmpty().mapNotNull { x -> x.obj()?.let { BnTaklifQator(it["qator_no"].lng() ?: return@mapNotNull null, it["narx"].dbl(), it["muddat_kun"].dbl()) } })
        },
        n["jurnal"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { BnJurnal(it["id"].lng() ?: return@mapNotNull null, it["hodisa"].str().orEmpty(), it["vaqt"].str().orEmpty(), it["actor_id"].lng()) } },
        n["ogohlantirishlar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { BnOgoh(it["tur"].str().orEmpty(), it["taklif_idlar"].arr().orEmpty().mapNotNull { x -> x.lng() }) } },
    )
}

object TenderBayonnoma {
    const val HUJJAT = "TENDER_BAYONNOMA"
    private val YAROQLI = setOf("berildi", "faol", "golib", "yutqazdi")

    /** Saytdagi `tender-bayonnoma-${raqam ?? id}.xlsx` + `[^\w.-]+` -> `_`. */
    fun faylNomi(b: Bayonnoma): String = "tender-bayonnoma-${b.tender.raqam ?: b.tender.id}.xlsx".replace(Regex("[^\\w.-]+"), "_")
    fun sabab(b: Bayonnoma): String = "Tender bayonnomasi · ${b.tender.raqam ?: b.tender.id}"

    fun tavsif(b: Bayonnoma, dizayn: JsonObject?): JsonObject {
        val yaroqli = b.takliflar.filter { it.holat in YAROQLI }
        val t = b.tender
        val ustunSoni = 4 + yaroqli.size
        fun pad(l: List<JsonElement>): List<JsonElement> = if (l.size >= ustunSoni) l else l + List(ustunSoni - l.size) { q(null) }
        val amallar = mutableListOf<JsonObject>()
        b.qatorlar.forEachIndexed { i, qt ->
            val narxlar = yaroqli.map { x -> x.qatorlar.firstOrNull { it.qatorNo == qt.qatorNo }?.narx }
            amallar.add(HujjatTavsif.qator("oddiy", listOf(q(i + 1), q(qt.nom), q(qt.birlik), q(qt.miqdor)) + narxlar.map { if (it == null) q("—") else q(it) }, jamiga = true))
        }
        // JAMI (QQS siz): saytdagi aynan shu formula; qator yo'q bo'lsa «—».
        val jami = yaroqli.indices.map { i ->
            val c = "{c${4 + i}}"
            if (b.qatorlar.isEmpty()) q("—")
            else formula("IF(COUNT($c{a}:$c{z})<ROWS($c{a}:$c{z}),\"—\",SUMPRODUCT(\$D{a}:\$D{z},$c{a}:$c{z}))", null)
        }
        amallar.add(HujjatTavsif.qator("jami", pad(listOf(q(""), q("JAMI (QQS siz)"), q(""), q("")) + jami)))
        amallar.add(HujjatTavsif.amal("bosh"))
        fun matnQator(vararg v: JsonElement) = HujjatTavsif.qator("oddiy", pad(v.toList()))
        amallar.add(matnQator(q("Muddat (kun, eng uzun)"), q(""), q(""), q(""), *yaroqli.map { x -> val m = x.qatorlar.maxOfOrNull { it.muddatKun ?: 0.0 } ?: 0.0; if (m == 0.0) q("—") else q(m) }.toTypedArray()))
        amallar.add(matnQator(q("Kafolat (oy)"), q(""), q(""), q(""), *yaroqli.map { x -> x.kafolatOy?.let { q(it) } ?: q("—") }.toTypedArray()))
        amallar.add(HujjatTavsif.amal("bosh"))
        if (b.ogohlantirishlar.isNotEmpty()) {
            amallar.add(HujjatTavsif.amal("bolim", "Kelishuv signallari (hukm emas, tekshirish uchun):"))
            b.ogohlantirishlar.forEach { o -> amallar.add(matnQator(q(o.tur), q("takliflar: ${o.taklifIdlar.joinToString(", ")}"))) }
            amallar.add(HujjatTavsif.amal("bosh"))
        }
        amallar.add(matnQator(q("G‘olib asosi"), q(t.golibAsos ?: "—")))
        amallar.add(HujjatTavsif.amal("bosh"))
        amallar.add(HujjatTavsif.amal("bolim", "Hodisalar jurnali (o‘zgarmas)"))
        amallar.add(matnQator(q("№"), q("Hodisa"), q("Vaqt"), q("Foydalanuvchi")))
        b.jurnal.forEach { j -> amallar.add(matnQator(q(j.id), q(j.hodisa), q(j.vaqt), q(j.actorId ?: "—"))) }
        amallar.add(HujjatTavsif.amal("bosh"))
        amallar.add(matnQator(q("Mazmun xeshi"), q(b.xesh)))

        val varaq = HujjatTavsif.Varaq(
            nom = "Bayonnoma", sarlavha = "Tender bayonnomasi № ${t.raqam ?: t.id}", kattaHarf = false, yonalish = "portrait",
            ostSarlavha = listOf(t.nom),
            // Saytdagi tartib: sarlavha, nom, [muddat/ochilgan/holat], izoh, jadval.
            oldBloklar = listOf(
                listOf(HujjatTavsif.blokKatak(0, q("Taklif muddati"), tur = "yorliq"), HujjatTavsif.blokKatak(1, q(t.muddat ?: "—"))),
                listOf(HujjatTavsif.blokKatak(0, q("Ochilgan"), tur = "yorliq"), HujjatTavsif.blokKatak(1, q(t.ochilganVaqt ?: "—"))),
                listOf(HujjatTavsif.blokKatak(0, q("Holat"), tur = "yorliq"), HujjatTavsif.blokKatak(1, q(t.holat))),
                listOf(HujjatTavsif.blokKatak(0, q("Narxlar QQS siz (birlik narxi); jami = hajm × narx. Narxsiz qator bo‘lsa jami «—»."), c2 = 3, tur = "izoh")),
            ),
            ustunlar = listOf(HujjatTavsif.ustun("№", 18.0, "tartib"), HujjatTavsif.ustun("Pozitsiya", 40.0, "matn"), HujjatTavsif.ustun("Birlik", 18.0, "birlik"), HujjatTavsif.ustun("Hajm", 18.0, "hajm")) +
                yaroqli.map { HujjatTavsif.ustun(it.kompaniya, 18.0, "narx") },
            amallar = amallar,
        )
        return HujjatTavsif.hujjat(listOf(varaq), dizayn)
    }

    /** Saytdagi `diskJoy({ tur: 'tender_bayonnoma', kompaniyaId, qism: b.tender.id, qismNom: '№', faylNomi })`. */
    fun spec(b: Bayonnoma, kompaniyaId: Long, dizayn: JsonObject?): HujjatSpec {
        val fayl = faylNomi(b)
        return HujjatSpec(tavsif(b, dizayn), HUJJAT, sabab(b), fayl, DiskJoy.yarat("tender_bayonnoma", kompaniyaId, fayl, qism = b.tender.id, qismNom = "№"))
    }
}
