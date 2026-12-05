package com.musicd.mallard

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.platform.LocalContext
import com.musicd.mallard.client.Choice
import com.musicd.mallard.client.DeviceRow
import com.musicd.mallard.client.Handover
import com.musicd.mallard.client.ServerClient
import org.json.JSONObject

/*
 * THE QUEUE'S HANDOVER, AS THE OWNER SETS IT (owner, 5 Dec, bug-list item 219), under the zones in Settings → Audio
 * Devices: Transfer Queue (last playing zone), Stop Transfer Zone Playing, Away from Home Transfer Queue and the Default
 * Home Zone. The switches are the plugin's (/api/settings/transfer, Transfer.pm), so the web page's Audio devices pane
 * (public/transfer-prefs.js) shows the same ones; core Handover holds the words for both.
 */

private val W = Handover.WORDS

@Composable
internal fun TransferBlock(client: () -> ServerClient?, rows: List<DeviceRow>, info: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val kept = remember { keptSetting("transfer")?.let(Handover.Prefs::parse) }
    var p by remember { mutableStateOf(kept ?: Handover.Prefs()) }
    var known by remember { mutableStateOf(kept != null) }
    LaunchedEffect(Unit) { readSetting(client, "transfer")?.let { p = Handover.Prefs.parse(it); known = true } }
    fun save(next: Handover.Prefs, body: JSONObject) {
        val before = p
        p = next
        saveSetting(scope, context, client, "transfer", body, null, undo = { p = before }) { j -> if (j.has("out")) p = Handover.Prefs.parse(j) }
    }
    val tip = Modifier.clickable { info(W.getValue("info")) }
    Block {
        SetupRow(W.getValue("out"), Modifier, tip) {
            Toggle(p.out, Modifier.clickable { save(p.copy(out = !p.out), JSONObject().put("out", !p.out)) }, known)
        }
        SetupNote(W.getValue(if (p.out) "out.on" else "out.off"), Modifier)
        Column(Modifier.alpha(if (p.out) 1f else 0.45f)) {
            SetupRow(W.getValue("stop"), Modifier, null) {
                Toggle(p.stopHome, Modifier.clickable(enabled = p.out) { save(p.copy(stopHome = !p.stopHome), JSONObject().put("stopHome", !p.stopHome)) }, known)
            }
            SetupNote(W.getValue(if (p.stopHome) "stop.on" else "stop.off"), Modifier)
        }
        SetupRow(W.getValue("in"), Modifier, tip) {
            Toggle(p.back, Modifier.clickable { save(p.copy(back = !p.back), JSONObject().put("in", !p.back)) }, known)
        }
        SetupNote(W.getValue(if (p.back) "in.on" else "in.off"), Modifier)
        Column(Modifier.alpha(if (p.back) 1f else 0.45f)) {
            val zones = Handover.homeChoices(rows.map { it.id to it.name }, PhoneZone.ownId(context)).map { (id, name) -> Choice(id, name) }
            SetupRow(W.getValue("home"), Modifier, null) {
                SelectBox(choiceWords(zones, p.homeRoom).ifEmpty { W.getValue("last") }, zones, Modifier, Modifier.clickable(enabled = p.back) {
                    pickChoice(context, zones, p.homeRoom) { id -> save(p.copy(homeRoom = id), JSONObject().put("homeRoom", id)) }
                })
            }
            SetupNote(W.getValue("home.note"), Modifier)
        }
    }
}
