package com.musicd.mallard.client

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The signal path on the phone (item 180): what it reports, what it shows, and a file's own quality. */
class SignalPathTest {
    private val answer = JSONObject("""{"format":{"kind":"opus","text":"Opus 96 kbps · 24/48 · from FLAC 16/44.1"},
        "signal":{"lines":["Opus 96 kbps · 24/48 · from FLAC 16/44.1 ✓","Headroom −3 dB · +3 dB header gain"],
        "steps":[{"kind":"source","title":"Source","detail":"Qobuz · FLAC 16-bit 44.1 kHz 2ch, read from the file itself","quality":"lossless"},
                 {"kind":"encode","title":"Opus","detail":"96 kbps VBR, by opusenc: lossy, as every Opus is","quality":"lossy"}]},"confirmed":true}""")

    @Test fun `what the phone did, as the plugin is told it`() {
        val j = PhoneSeen("libopus", PhoneSeen.pcmOf(true, null), 48000, 2, 3.0, PhoneSeen.db(TrackGainDb.of(-3.2)), false, 48000, null).json()
        assertEquals("libopus", j.getString("decoder"))
        assertEquals("float", j.getString("pcm"))
        assertEquals(48000, j.getInt("rate"))
        assertEquals(3.0, j.getDouble("header_gain_db"), 0.0)
        assertEquals(-3.2, j.getDouble("gain_db"), 1e-9)
        assertEquals("android", j.getString("out"))
        val usb = PhoneSeen("c2.android.flac.decoder", PhoneSeen.pcmOf(false, 24), 96000, 2, null, PhoneSeen.db(1.0), true, 96000, 24).json()
        assertEquals("24", usb.getString("pcm"))
        assertEquals("usb", usb.getString("out"))
        assertEquals(24, usb.getInt("out_bits"))
        assertEquals("no ReplayGain, none said", false, usb.has("gain_db"))
        assertEquals("not an Opus file: no mark said", false, usb.has("made"))
    }

    @Test fun `how the Opus copy the phone plays was made, from its own comments (item 184)`() {
        assertEquals("f64", PhoneSeen.markOf(listOf("ENCODER=opusenc from opus-tools 0.2", "MALLARD=f64", "ENCODER_OPTIONS=--bitrate 96 --vbr")))
        assertEquals("an older copy, unmarked", "", PhoneSeen.markOf(listOf("ENCODER=opusenc from opus-tools 0.2")))
        assertEquals("", PhoneSeen.markOf(emptyList()))
        val j = PhoneSeen("libopus 1.5.2", "float", 48000, 2, 3.0, null, false, 48000, null, made = "f64").json()
        assertEquals("f64", j.getString("made"))
        assertEquals("", PhoneSeen("libopus 1.5.2", "float", 48000, 2, 3.0, null, false, 48000, null, made = "").json().getString("made"))
    }

    @Test fun `the plugin's answer held for its track, and shown on Now playing`() {
        val h = SignalNow.take("qobuz-50895725", answer)
        assertEquals("Opus 96 kbps · 24/48 · from FLAC 16/44.1", h.format?.text)
        assertEquals(2, h.signal?.steps?.size)
        assertEquals(h, SignalNow.of("qobuz-50895725"))
        assertNull("another track shows nothing of it", SignalNow.of("qobuz-1"))
        // the phone's own list: its Now playing, through the same answer a screen reads
        val z = OwnPlay.zoneState("02:6d:00:00:00:01", "This phone", PhoneItem("qobuz-50895725", "Twisted Blues", "Wes Montgomery", "So Much Guitar!"),
            5_000, 338_000, true, 0, 0, h)
        val v = NowPlayingView.of(ZoneState.parse(z), 0)!!
        assertEquals(listOf("Opus 96 kbps · 24/48 · from FLAC 16/44.1 ✓", "Headroom −3 dB · +3 dB header gain"), v.infoLines)
        assertEquals("lossy", v.signal?.steps?.get(1)?.quality)
        assertEquals("the mini player's word", "Opus 96", v.formatWord)
        // nothing confirmed yet: the format's words alone, as before
        assertEquals(emptyList<String>(), NowPlayingView.of(ZoneState.parse(OwnPlay.zoneState("p", "This phone", PhoneItem("1", "a", "b", "c"), 0, null, true, 0, 0)), 0)!!.infoLines)
        // Lyrion's answer for this phone (the relay), its path held for the track the phone plays
        val lyrion = NowPlayingView("This phone", "Twisted Blues", "", "", null, true, 0.0, null, true, true, 0, format = Format("opus", "Opus 96 kbps · 24/48"))
        assertEquals("Opus 96 kbps · 24/48 · from FLAC 16/44.1 ✓", PhoneOwn(true, 0, 0, null, quality = h).over(lyrion)!!.infoLines[0])
        assertEquals(listOf("Opus 96 kbps · 24/48"), PhoneOwn(true, 0, 0, null).over(lyrion)!!.infoLines)
        SignalNow.held = null
    }

    @Test fun `the form a track plays as, from the address the phone plays it by`() {
        assertEquals("opus96", SignalNow.formOf(PhoneStream.filePath("qobuz-1", "opus96")))
        assertEquals("opus", SignalNow.formOf(PhoneStream.filePath("209630", "opus")))
        assertEquals("orig", SignalNow.formOf(PhoneStream.filePath("209630", null)))
        assertNull(SignalNow.formOf("/music/1/download"))
    }

    @Test fun `a file on the phone, its actual quality, never a depth for a lossy one`() {
        assertEquals("FLAC 24/96", LocalQuality.text("audio/flac", "24", 96000))
        assertEquals("FLAC 16/44.1", LocalQuality.text("audio/flac", "16", 44100))
        assertEquals("Opus · 24/48", LocalQuality.text("audio/opus", "float", 48000))
        assertEquals("MP3", LocalQuality.text("audio/mpeg", "16", 44100))
        assertEquals("AAC", LocalQuality.text("audio/mp4a-latm", "16", 44100))
        assertEquals("FLAC", LocalQuality.text("audio/flac", null, null))
        assertNull(LocalQuality.text(null, "16", 44100))
    }

    @Test fun `an older plugin answer shows nothing`() {
        assertNull(Signal.of(JSONObject()))
        assertNull(Signal.of(null))
    }

    /** dB to a multiplier, as the phone's TrackGain holds it. */
    private object TrackGainDb { fun of(db: Double) = Math.pow(10.0, db / 20.0) }
}
