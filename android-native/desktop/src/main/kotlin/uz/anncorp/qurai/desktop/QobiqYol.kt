package uz.anncorp.qurai.desktop

import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.AsbobGuruh
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.IlovaObyektTab
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqBitimKabinet
import uz.anncorp.smeta.core.qobiq.QobiqBolim
import uz.anncorp.smeta.core.qobiq.QobiqBolimKorinish
import uz.anncorp.smeta.core.qobiq.QobiqChip
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.qobiq.QobiqKontekst
import uz.anncorp.smeta.core.qobiq.QobiqQidiruv
import uz.anncorp.smeta.core.qobiq.QobiqQoshish
import uz.anncorp.smeta.core.qobiq.QobiqReestr
import uz.anncorp.smeta.core.qobiq.QobiqSozlamaBolim

/*
 * The navigation of the Windows shell, WITHOUT Compose: everything the shell shows is read here from the registry copy the app ships
 * (`qobiq-reestr.json` through QobiqIlova / AsbobKatalog / QobiqBolimKorinish), the same file the site's `/q` reads. There is no menu written
 * in Kotlin: sections, their order and names, the home section, tools and groups, object tabs, «+» entries and the settings parts are registry
 * rows; the only app-side knowledge is which page has its own screen ([Mod]). `QobiqYolTest` compares each of these with the web registry file.
 */
object QobiqYol {
    const val PLATFORMA = "windows"

    /** Where a page / tool opens. */
    sealed interface Nishon {
        /** Own screen of the app (`Mod.id`). */
        data class Nativ(val mod: String) : Nishon
        /** Site page inside the shell's content area: one-time ticket path (`/admin/...`) and the plain `/q/...` address. */
        data class Veb(val bilet: String, val veb: String) : Nishon
        data object Ai : Nishon
        /** In the registry but not built yet («Keyin»): not clickable, as on the site. */
        data object Keyin : Nishon
    }

    // ---------- sections (rail) ----------

    /** Rail of this user: registry order, filtered by `platforma` and `kim` (the site's `korinadiganBolimlar`). */
    fun rels(k: QobiqKontekst, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> = QobiqBolimKorinish.rail(PLATFORMA, k, r)

    /** First screen (site `QOBIQ_UY`): the registry's `uy` section when this user sees it, otherwise the first visible one. */
    fun uy(k: QobiqKontekst, r: QobiqReestr = QobiqIlova.reestr): String {
        val korinadi = rels(k, r)
        return (korinadi.firstOrNull { it.uy } ?: korinadi.first()).kod
    }

    /** The section a start request names, when this user sees it; otherwise the home section (a hidden section is never opened by id). */
    fun bolim(kod: String?, k: QobiqKontekst, r: QobiqReestr = QobiqIlova.reestr): String = rels(k, r).firstOrNull { it.kod == kod }?.kod ?: uy(k, r)

    fun nomi(b: QobiqBolim, til: String?): String = SiteI18n.t(b.nom, til)

    // ---------- pages ----------

    /**
     * Site page key -> own screen. Derived, not listed: the shared `ILOVA_ID` table first, then every page of a catalogue tool that has its own
     * screen (`AsbobKatalog.NATIV`), first tool wins. So a page the site reaches from two tools opens the same screen here too.
     */
    fun sahifaModlari(mavjud: Set<String> = Mod.ids, r: QobiqReestr = QobiqIlova.reestr): Map<String, String> = buildMap {
        QobiqIlova.ILOVA_ID.forEach { (k, v) -> if (v != null && v in mavjud) put(k, v) }
        AsbobKatalog.qur(r).second.forEach { a ->
            val id = a.ilovaId
            if (id != null && id in mavjud && !a.keyin && !a.ai) a.sahifalar.forEach { s -> if (QobiqIlova.ILOVA_ID[s] == null) putIfAbsent(s, id) }
        }
    }

    private val modlar: Map<String, String> by lazy { sahifaModlari() }

    /** A page key of the registry (`fakt`, `smeta-studio`, `nazorat/jurnal`): own screen or the site page in the content area. Never dropped. */
    fun sahifa(kalit: String, mavjud: Map<String, String> = modlar): Nishon =
        mavjud[kalit]?.let { Nishon.Nativ(it) } ?: Nishon.Veb(QobiqIlova.biletYol(kalit), QobiqIlova.vebYol(kalit))

    /** A catalogue tool: «Keyin» and AI as the registry says, its own screen when there is one, otherwise the tool's first page. */
    fun asbob(a: AsbobTavsif, mavjud: Set<String> = Mod.ids): Nishon = when (AsbobKatalog.yol(a, mavjud)) {
        AsbobKatalog.Yol.KEYIN -> Nishon.Keyin
        AsbobKatalog.Yol.AI -> Nishon.Ai
        AsbobKatalog.Yol.NATIV -> Nishon.Nativ(a.ilovaId!!)
        AsbobKatalog.Yol.VEB -> sahifa(a.veb!!)
    }

    // ---------- Asboblar ----------

    const val HAMMASI = "hammasi"

    /** Asboblar page as the site draws it (`AsboblarBolim.tsx`): chosen group chip ([guruh], «hammasi» = all) and the search text over name + description. */
    fun katalog(guruh: String, soz: String, til: String?, r: QobiqReestr = QobiqIlova.reestr): List<Pair<AsbobGuruh, List<AsbobTavsif>>> {
        val (guruhlar, asboblar) = AsbobKatalog.qur(r)
        val s = soz.trim().lowercase()
        return guruhlar.filter { guruh == HAMMASI || it.id == guruh }.map { g ->
            g to asboblar.filter { a -> a.guruh == g.id && (s.isEmpty() || SiteI18n.t(a.nom, til).lowercase().contains(s) || SiteI18n.t(a.tavsif, til).lowercase().contains(s)) }
        }.filter { it.second.isNotEmpty() }
    }

    fun asbobSoni(r: QobiqReestr = QobiqIlova.reestr): Int = r.asbobKatalog.asboblar.size

    // ---------- Bosh / object ----------

    fun boshChiplari(r: QobiqReestr = QobiqIlova.reestr): List<QobiqChip> = r.boshChiplari
    fun suhbatChiplari(r: QobiqReestr = QobiqIlova.reestr): List<QobiqChip> = r.suhbatChiplari
    fun qoshish(r: QobiqReestr = QobiqIlova.reestr): List<QobiqQoshish> = r.qoshish

    /** Tabs of the object page (site `obyektSahifa.tablar`, «Boshqa» unfolded): those with an own screen, in the site's order. */
    fun obyektTablari(mavjud: Set<String> = Mod.ids, r: QobiqReestr = QobiqIlova.reestr): List<IlovaObyektTab> = QobiqIlova.obyektTablariIlovada(mavjud, r)

    /** «Tez amallar» of Bugun: the site's two quick pages (`BoshOynalar.tsx`), named as in the registry. */
    val TEZ_AMALLAR = listOf("fakt", "f2-tayyorlash")

    // ---------- Men / Kompaniya ----------

    const val MEN = "men"
    /** Parts of «Men» the app draws itself; the others open the site page in the content area. */
    val MEN_NATIV: Set<String> = linkedSetOf("profil", "seans", "bildirish", "korinish", "kompaniyalarim")
    const val MEN_BILET = "/admin/akkaunt"

    fun menBolimlari(r: QobiqReestr = QobiqIlova.reestr): List<QobiqSozlamaBolim> = r.sozlamaBolimlari(MEN)
    fun menNishon(kod: String): Nishon = if (kod in MEN_NATIV) Nishon.Nativ(kod) else Nishon.Veb(MEN_BILET, "/q/$MEN/$kod")

    /** Profile menu (site `ProfilTugma`): settings layers of the registry on this platform that this user may open. */
    fun profilMenyu(k: QobiqKontekst, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> {
        val qatlamlar = r.sozlamaQatlamlari(PLATFORMA).map { it.kod }.toSet()
        return rels(k, r).filter { it.kod in qatlamlar }
    }

    // ---------- search ----------

    data class SozlamaTopildi(val qatlam: String, val bolim: QobiqSozlamaBolim)
    data class Qidiruv(
        val obyektlar: List<Pair<Long, String>>, val asboblar: List<AsbobTavsif>, val bitimlar: List<QobiqBitimKabinet>, val sozlamalar: List<SozlamaTopildi>,
    ) { val bosh: Boolean get() = obyektlar.isEmpty() && asboblar.isEmpty() && bitimlar.isEmpty() && sozlamalar.isEmpty() }

    /**
     * Global search of the header: objects (SINOV hidden) and tools through the shared [QobiqQidiruv] (Latin / Cyrillic alike), bitim cabinets, and the
     * settings parts this user may open (the site's `sozlamaBandlari`). Empty text = nothing.
     */
    fun qidir(soz: String, obyektlar: List<Pair<Long, String>>, joy: Workplace?, ruxsatlar: Set<String>?, til: String?, cheklov: Int = 5, r: QobiqReestr = QobiqIlova.reestr): Qidiruv {
        val s = soz.trim().lowercase()
        if (s.isEmpty()) return Qidiruv(emptyList(), emptyList(), emptyList(), emptyList())
        val n = QobiqQidiruv.qidir(soz, obyektlar, AsbobKatalog.qur(r).second, cheklov, QobiqBitim.kabinetlar(r))
        val kompaniya = if (QobiqBolimKorinish.kontekst(joy).let { it.rahbar || it.shaxsiy }) QobiqKompaniya.bolimlar(joy, ruxsatlar, r) else emptyList()
        val sozlama = (menBolimlari(r).map { SozlamaTopildi(MEN, it) } + kompaniya.map { SozlamaTopildi(QobiqKompaniya.QATLAM, it) })
            .filter { SiteI18n.t(it.bolim.nom, til).lowercase().contains(s) || it.bolim.nom.lowercase().contains(s) }.take(cheklov)
        return Qidiruv(n.obyektlar, n.asboblar, n.bitimlar, sozlama)
    }

    // ---------- shortcuts ----------

    /** Keyboard shortcuts of the shell: the site's Ctrl+K (search) plus F5, which in the browser reloads the page. */
    enum class Tugma { QIDIRUV, YANGILASH }
    fun tugma(ctrl: Boolean, kalit: String): Tugma? = when {
        ctrl && kalit.equals("K", ignoreCase = true) -> Tugma.QIDIRUV
        !ctrl && kalit == "F5" -> Tugma.YANGILASH
        else -> null
    }
}
