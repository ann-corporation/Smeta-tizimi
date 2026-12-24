package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import uz.anncorp.qurai.ui.menyu.QBand
import uz.anncorp.qurai.ui.menyu.QMenyuli
import uz.anncorp.qurai.ui.menyu.qNusxalovchi
import uz.anncorp.qurai.ui.menyu.qQatorBandlari
import uz.anncorp.qurai.ui.menyu.qQol
import uz.anncorp.qurai.ui.menyu.qSuhbatBandlari
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.qAvatarHarflar
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.GroupRow
import uz.anncorp.smeta.core.data.HierarchySource
import uz.anncorp.smeta.core.data.LeafRow
import uz.anncorp.smeta.core.data.ObjectLeaf
import uz.anncorp.smeta.core.data.TreeFilter
import uz.anncorp.smeta.core.data.buildObjectTree
import uz.anncorp.smeta.core.data.fetchIyerarxiya
import uz.anncorp.smeta.core.data.flattenTree
import uz.anncorp.smeta.core.data.parseHierarchyBody
import uz.anncorp.smeta.core.data.toggleKey
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.suhbat.BoshObyekt
import uz.anncorp.smeta.core.suhbat.RoyxatElement
import uz.anncorp.smeta.core.suhbat.SuhbatBog
import uz.anncorp.smeta.core.suhbat.suhbatBoglari
import uz.anncorp.smeta.core.suhbat.suhbatDaraxti
import uz.anncorp.smeta.core.suhbat.RoyxatBolim
import uz.anncorp.smeta.core.suhbat.SuhbatBolimlar
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatNavbat
import uz.anncorp.smeta.core.suhbat.SuhbatQator
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat
import uz.anncorp.smeta.core.suhbat.SuhbatSozlama
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import uz.anncorp.smeta.core.suhbat.VaqtBelgi
import uz.anncorp.smeta.core.suhbat.sozla

/*
 * Suhbatlar ro'yxati (Android va Windows bitta manba): qidiruv, «Qadalganlar», «Obyektlar» (loyiha → shartnoma → obyekt, saytdagi Bosh kabi),
 * kompaniya guruhlari va shaxsiy yozishmalar, arxiv, qoralama va yuborilmagan belgisi. Suhbatni bosib turish — qadash / ovozsiz / arxiv.
 * Bog'langan suhbatlar bo'lsa (saytdagi `SuhbatDaraxt`): qadalganlardan keyin suhbatlar «loyiha › shartnoma › obyekt» guruhlarida, qolganlari
 * «Bog‘lanmagan»da. To'liq daraxt faqat kamida bitta bog'lanish bo'lsa o'qiladi. Havolalar o'qilmasa — avvalgi bo'limlar va obyektlar daraxti.
 */

@Composable
fun SuhbatRoyxatEkran(
    holat: SuhbatRoyxatHolat, natija: QSuhbatHolat, lang: Lang, navbat: SuhbatNavbat, klient: SuhbatXabarKlient, onlayn: Boolean,
    api: BffApi, kompaniyaId: Long?, obyektlar: List<BoshObyekt>,
    onChat: (id: String, nom: String) -> Unit, onObyekt: (id: Long, nom: String) -> Unit, onYangila: () -> Unit,
    modifier: Modifier = Modifier, tanlangan: String? = null, onBitim: (() -> Unit)? = null, onYangi: (() -> Unit)? = null,
) {
    val t = remember(lang) { NMatn(lang) }
    val c = Q.colors
    val scope = rememberCoroutineScope()
    val xotira by navbat.holat.collectAsState()
    var soz by remember { mutableStateOf("") }
    var arxivda by remember { mutableStateOf(false) }
    var obyektOchiq by remember(kompaniyaId) { mutableStateOf(false) }
    var ochiqGuruhlar by remember(kompaniyaId) { mutableStateOf<Set<String>>(emptySet()) }
    var src by remember(kompaniyaId) { mutableStateOf<HierarchySource?>(null) }
    var boglar by remember(kompaniyaId) { mutableStateOf<List<SuhbatBog>?>(null) }
    var yopiqYollar by remember(kompaniyaId) { mutableStateOf<Set<String>>(emptySet()) }
    var menyu by remember { mutableStateOf<String?>(null) }
    var xato by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(navbat) { navbat.yukla() }
    val idlar = holat.royxat.map { it.suhbat }.sorted()
    LaunchedEffect(kompaniyaId, idlar.joinToString(","), onlayn) {
        val cid = kompaniyaId ?: return@LaunchedEffect
        if (onlayn) boglar = suhbatBoglari(api, cid, idlar)
    }
    val boglangan = !boglar.isNullOrEmpty()
    LaunchedEffect(kompaniyaId, obyektOchiq, boglangan, onlayn) {
        val cid = kompaniyaId ?: return@LaunchedEffect
        if ((obyektOchiq || boglangan) && src == null) src = parseHierarchyBody(fetchIyerarxiya(api, cid).body)
    }

    val nomalum = t("Suhbat")
    val qidiruv = soz.isNotBlank()
    val guruhlar = remember(holat, soz, arxivda, nomalum) {
        SuhbatBolimlar.guruhla(SuhbatRoyxat.filtr(holat, soz, nomalum), holat.sozlama, arxivda, qidiruv)
    }
    val qatorlar = remember(holat, soz, nomalum) { SuhbatRoyxat.qatorlar(holat, soz, nomalum, System.currentTimeMillis()).associateBy { it.id } }
    val arxivSoni = SuhbatBolimlar.arxivSoni(holat.royxat, holat.sozlama)
    val daraxtQatorlari = remember(obyektlar, src, soz, ochiqGuruhlar, obyektOchiq) {
        val barg = obyektlar.filter { !SuhbatRoyxat.sinovNomiMi(it.nom) }.map { ObjectLeaf(it.id, it.nom) }
        val d = buildObjectTree(barg, src, TreeFilter(soz))
        if (!obyektOchiq && !qidiruv) emptyList() else flattenTree(d, ochiqGuruhlar, forceOpen = qidiruv)
    }
    val loyihasiz = t("Loyihasiz")
    val shartnomaSoz = t("Shartnoma")
    val yollar = remember(guruhlar, boglar, src, obyektlar, arxivda) {
        val s = src
        val b = boglar
        if (arxivda || s == null || b.isNullOrEmpty()) emptyList()
        else suhbatDaraxti(guruhlar.filter { it.bolim != RoyxatBolim.QADALGAN }.flatMap { it.elementlar }, b, s, obyektlar.associate { it.id to it.nom }, loyihasiz, shartnomaSoz)
    }
    val daraxtBor = yollar.isEmpty() && !arxivda && obyektlar.isNotEmpty() && (!qidiruv || daraxtQatorlari.isNotEmpty())

    Column(modifier.fillMaxSize().background(c.bg)) {
        Column(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(soz, { soz = it.take(80) }, placeholder = t("Qidirish"), leading = QIcons.Search)
            if (onBitim != null || onYangi != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (onYangi != null) QButton(t("Yangi suhbat"), onYangi, Modifier.weight(1f), kind = QButtonKind.Primary, icon = QIcons.Plus, fill = true)
                if (onBitim != null) QButton(t("Bitimlar"), onBitim, Modifier.weight(1f), icon = QIcons.FileSignature, fill = true)
            }
        }
        QDivider()
        if (natija == QSuhbatHolat.Oflayn) Box(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) { QNote(t("Aloqa yo‘q"), tone = QTone.Warn) }
        if (natija == QSuhbatHolat.Xato) Box(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) {
            Column { QNote(t("Suhbatlarni yuklab bo‘lmadi."), tone = QTone.Warn); QButton(t("Qayta urinish"), onYangila) }
        }
        if (natija == QSuhbatHolat.Yopiq) Box(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) { QNote(t("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.")) }
        val nusxa = qNusxalovchi()
        // Right click on a chat (Windows): the same switches as the long-press sheet; a failure opens the sheet with the reason.
        fun chatBandlari(id: String, nom: String): List<QBand> {
            val s = holat.sozlama[id] ?: SuhbatSozlama()
            fun saqla(amal: suspend () -> SuhbatNatija<Unit>) {
                scope.launch { if (amal() is SuhbatNatija.Tayyor) onYangila() else { xato = t("Amal bajarilmadi."); menyu = id } }
            }
            return qSuhbatBandlari(
                s.qadalgan, s.ovozsiz, s.arxiv, onlayn, { t(it) }, och = { onChat(id, nom) },
                qada = { saqla { klient.sozla(id, qadalgan = !s.qadalgan) } }, ovoz = { saqla { klient.sozla(id, ovozsiz = !s.ovozsiz) } },
                arxivla = { saqla { klient.sozla(id, arxiv = !s.arxiv) } },
            ) + QBand(t("Nomini nusxalash")) { nusxa(nom) }
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            if (arxivda) item(key = "_arxivdan") { Sarlavha("← " + t("Arxivdan qaytish"), null) { arxivda = false } }
            fun qatorChiz(elementlar: List<RoyxatElement>) {
                items(elementlar, key = { "c:" + it.suhbat }) { e ->
                    val q = qatorlar[e.suhbat] ?: return@items
                    QMenyuli({ chatBandlari(e.suhbat, q.nom) }) {
                        ChatQator(
                            q, t, holat.sozlama[e.suhbat] ?: SuhbatSozlama(), xotira.qoralama[e.suhbat], xotira.navbat.any { it.suhbat == e.suhbat && it.xato != null },
                            e.suhbat == tanlangan, onUzoq = { menyu = e.suhbat; xato = null },
                        ) { onChat(e.suhbat, q.nom) }
                    }
                }
            }
            fun chatlar(bolim: RoyxatBolim, nomi: String) {
                val g = guruhlar.firstOrNull { it.bolim == bolim } ?: return
                item(key = "_b" + bolim.name) { Sarlavha(t(nomi), null, null) }
                qatorChiz(g.elementlar)
            }
            chatlar(RoyxatBolim.QADALGAN, "Qadalganlar")
            if (daraxtBor) {
                item(key = "_obyektlar") { Sarlavha(t("Obyektlar") + " (${obyektlar.size})", obyektOchiq || qidiruv) { obyektOchiq = !obyektOchiq } }
                items(daraxtQatorlari, key = { "t:" + it.key }) { r ->
                    when (r) {
                        is GroupRow -> Row(
                            Modifier.fillMaxWidth().qQol().clickable { ochiqGuruhlar = toggleKey(ochiqGuruhlar, buildObjectTree(obyektlar.map { ObjectLeaf(it.id, it.nom) }, src), r.key) }
                                .heightIn(min = 44.dp).padding(start = (16 + r.depth * 16).dp, end = 16.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(if (r.open) "▾" else "▸", color = c.textDim)
                            Text(
                                r.title ?: t(if (r.level == 0) "Loyihasiz" else "Shartnomasiz"), Modifier.weight(1f), style = Q.type.bodyMedium,
                                fontWeight = if (r.level == 0) FontWeight.SemiBold else FontWeight.Normal, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                            Text(r.objects.toString(), style = Q.type.labelSmall, color = c.textDim)
                        }
                        is LeafRow -> QMenyuli({ qQatorBandlari({ onObyekt(r.leaf.id, r.leaf.name) }, r.leaf.name, nusxa) }) {
                            Row(
                                Modifier.fillMaxWidth().qQol().clickable { onObyekt(r.leaf.id, r.leaf.name) }.heightIn(min = 44.dp).padding(start = (16 + r.depth * 16).dp, end = 16.dp),
                                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(QIcons.Building2, null, Modifier.size(16.dp), tint = c.accentText)
                                Text(r.leaf.name, style = Q.type.bodyMedium, color = c.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
            if (yollar.isEmpty()) {
                chatlar(RoyxatBolim.KOMPANIYA, "Kompaniya guruhlari")
                chatlar(RoyxatBolim.SHAXSIY, "Shaxsiy yozishmalar")
            } else yollar.forEach { g ->
                val ochiq = qidiruv || g.kalit !in yopiqYollar
                item(key = "_y" + g.kalit) {
                    Sarlavha((if (g.bogsiz) t("Bog‘lanmagan") else g.yol.joinToString(" › ")) + " (${g.elementlar.size})", ochiq) {
                        yopiqYollar = if (g.kalit in yopiqYollar) yopiqYollar - g.kalit else yopiqYollar + g.kalit
                    }
                }
                if (ochiq) qatorChiz(g.elementlar)
            }
            if (guruhlar.isEmpty() && natija != QSuhbatHolat.Yopiq) item(key = "_bosh") {
                Text(
                    t(if (natija == QSuhbatHolat.Yuklanmoqda) "Yuklanmoqda…" else if (qidiruv) "Hech narsa topilmadi." else "Hali suhbat yo‘q. Yangi suhbat boshlang."),
                    Modifier.fillMaxWidth().padding(16.dp), style = Q.type.bodySmall, color = c.textDim,
                )
            }
            if (!arxivda && !qidiruv && arxivSoni > 0) item(key = "_arxiv") { Sarlavha(t("Arxiv: {n} ta suhbat", "n" to arxivSoni), null) { arxivda = true } }
        }
    }

    menyu?.let { id ->
        val s = holat.sozlama[id] ?: SuhbatSozlama()
        fun bajar(amal: suspend () -> SuhbatNatija<Unit>) {
            scope.launch { if (amal() is SuhbatNatija.Tayyor) { menyu = null; onYangila() } else xato = t("Amal bajarilmadi.") }
        }
        QDialog(qatorlar[id]?.nom ?: t("Suhbat"), { menyu = null }, dismissText = t("Yopish")) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(t(if (s.qadalgan) "Qadashni olib tashlash" else "Qadab qo‘yish"), { bajar { klient.sozla(id, qadalgan = !s.qadalgan) } }, enabled = onlayn, fill = true)
                QButton(t(if (s.ovozsiz) "Ovozini yoqish" else "Ovozsiz qilish"), { bajar { klient.sozla(id, ovozsiz = !s.ovozsiz) } }, enabled = onlayn, fill = true)
                QButton(t(if (s.arxiv) "Arxivdan chiqarish" else "Arxivlash"), { bajar { klient.sozla(id, arxiv = !s.arxiv) } }, enabled = onlayn, fill = true, icon = QIcons.Archive)
                if (!onlayn) Text(t("Aloqa yo‘q: o‘zgartirish faqat onlayn saqlanadi."), style = Q.type.bodySmall, color = c.warn)
                xato?.let { Text(it, style = Q.type.bodySmall, color = c.danger) }
            }
        }
    }
}

@Composable
private fun Sarlavha(nom: String, ochiq: Boolean?, onBos: (() -> Unit)?) {
    Row(
        Modifier.fillMaxWidth().let { if (onBos != null) it.qQol().clickable(onClick = onBos) else it }.heightIn(min = if (onBos != null) 44.dp else 32.dp).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (ochiq != null) Text(if (ochiq) "▾" else "▸", color = Q.colors.textDim)
        Text(nom, style = Q.type.labelLarge, fontWeight = FontWeight.SemiBold, color = Q.colors.textDim)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ChatQator(
    q: SuhbatQator, t: NMatn, s: SuhbatSozlama, qoralama: String?, yuborilmagan: Boolean, tanlangan: Boolean, onUzoq: () -> Unit, onBos: () -> Unit,
) {
    val c = Q.colors
    Row(
        Modifier.fillMaxWidth().background(if (tanlangan) c.accentSoft else c.bg).qQol().combinedClickable(onClick = onBos, onLongClick = onUzoq).heightIn(min = 64.dp).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(c.accentSoft, CircleShape), contentAlignment = Alignment.Center) {
            if (q.guruh) Icon(QIcons.Users, null, Modifier.size(20.dp), tint = c.accentText)
            else Text(qAvatarHarflar(q.nom), style = Q.type.labelLarge, fontWeight = FontWeight.SemiBold, color = c.accentText)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(q.nom, Modifier.weight(1f), style = Q.type.titleSmall, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (s.ovozsiz) Text(t("ovozsiz"), style = Q.type.labelSmall, color = c.textMute)
                val vaqt = when (val v = q.vaqt) { is VaqtBelgi.Soat -> v.matn; VaqtBelgi.Kecha -> t("Kecha"); is VaqtBelgi.Sana -> v.matn; null -> "" }
                Text(vaqt, style = Q.type.labelSmall, color = c.textMute)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Box(Modifier.weight(1f)) {
                    when {
                        yuborilmagan -> Text("⚠ " + t("yuborilmadi"), style = Q.type.bodySmall, color = c.danger, maxLines = 1)
                        !qoralama.isNullOrBlank() -> Text(t("Qoralama") + ": " + qoralama.replace('\n', ' '), style = Q.type.bodySmall, color = c.warn, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        else -> Text(
                            q.korinish?.let { if (q.meniki) t("Siz") + ": " + it else it }.orEmpty(), style = Q.type.bodySmall, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (q.oqilmagan > 0) Box(Modifier.background(if (s.ovozsiz) c.surface3 else c.accent, CircleShape).padding(horizontal = 7.dp, vertical = 1.dp)) {
                    Text(if (q.oqilmagan > 99) "99+" else q.oqilmagan.toString(), style = Q.type.labelSmall, color = if (s.ovozsiz) c.textDim else c.onAccent)
                }
            }
        }
    }
}
