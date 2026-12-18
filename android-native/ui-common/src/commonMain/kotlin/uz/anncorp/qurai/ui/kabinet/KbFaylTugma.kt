package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.matn

/**
 * Native «fayl biriktirish»: Windows FileDialog / Android SAF (+ kamera), yuklash sayt bilan bir xil yo'l orqali (`/api/mobil/yukla`, `turi` = saytdagi hujjat turi).
 * Yuklangan hujjat id si [onOk] ga beriladi; chaqiruvchi uni tegishli so'rov tanasiga qo'yadi. [fayl] == null (platformada yo'q) bo'lsa hech narsa chizilmaydi.
 * Yuklash obyekt ostida bajariladi: [obyektId] yo'q bo'lsa tugma o'rniga tushuntirish ko'rsatiladi.
 */
@Composable
fun KbFaylTugma(fayl: KbFayl?, obyektId: Long?, turi: String, nom: String, soni: Int, t: (String) -> String, kamera: Boolean = false, onOk: (Long) -> Unit) {
    if (fayl == null) return
    if (obyektId == null) { QHint(t("Fayl biriktirish uchun avval obyektni tanlang.")); return }
    val scope = rememberCoroutineScope()
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    val yukla: (Boolean) -> Unit = yukla@{ kam ->
        if (band) return@yukla
        band = true; xato = null
        scope.launch {
            val r = fayl.tanlaVaYukla(obyektId, turi, kam)
            band = false
            when (r) { null -> Unit; is KOut.Ok -> onOk(r.v); is KOut.Fail -> xato = r.matn(t) }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t(nom) + if (soni > 0) " ($soni)" else "", { yukla(false) }, kind = QButtonKind.Secondary, loading = band)
            if (kamera && fayl.kameraBor) QButton(t("Kamera"), { yukla(true) }, kind = QButtonKind.Secondary, enabled = !band)
        }
        xato?.let { QNote(it, tone = QTone.Danger) }
    }
}
