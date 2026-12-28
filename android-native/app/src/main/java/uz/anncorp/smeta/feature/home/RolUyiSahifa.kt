package uz.anncorp.smeta.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.RolTugma

/** Big buttons, one tap each: the whole home of a field role. */
@Composable
internal fun RolUyiSahifa(tugmalar: List<RolTugma>, ust: @Composable () -> Unit = {}, onBos: (RolTugma) -> Unit) {
    val til = LocalContext.current.til
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ust()
        tugmalar.forEach { t ->
            Button(onClick = { onBos(t) }, modifier = Modifier.fillMaxWidth().heightIn(min = 72.dp)) {
                Text(SiteI18n.t(t.nom, til), style = MaterialTheme.typography.titleMedium)
            }
        }
    }
}