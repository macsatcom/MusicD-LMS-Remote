package com.musicd.mallard.client

/**
 * "This phone" chosen, then a room, at home (bug list item 237): the steps toward what was chosen LAST, in order.
 *
 * Choosing This phone says hello to the server on a worker thread; choosing a room says goodbye. The old way checked for
 * the phone's player at once on the goodbye — and while the hello was still out there was none yet, so the goodbye did
 * nothing and the hello, once answered, started the phone's player and its sound: the phone played though a room had been
 * chosen. Now each choice only says what is WANTED ([want], set at once) and each step ([settle], run on the one worker
 * thread, in the order the choices came) moves toward it: a hello answered after a room was chosen is said goodbye to at
 * once and never played.
 */
object HereSwitch {
    /**
     * One step toward what is wanted now. [id] is the phone's player id while it plays here (null: none); the answer is
     * what it is after the step. [hello] starts the player at the server (its id, or null when the server didn't),
     * [start] plays its sound here, [stop] stops that sound, [bye] stops the player at the server.
     */
    fun settle(
        want: () -> Boolean,
        id: String?,
        hello: () -> String?,
        start: (String) -> Unit,
        stop: () -> Unit,
        bye: (String) -> Unit
    ): String? {
        if (want()) {
            if (id != null) return id
            val started = hello() ?: return null
            if (!want()) { bye(started); return null }   // a room chosen while the hello was out: never played
            start(started)
            return started
        }
        if (id == null) return null
        stop()
        bye(id)
        return null
    }
}
