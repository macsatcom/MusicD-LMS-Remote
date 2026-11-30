// @ts-check
"use strict";
/*
 * smartpicks-debug.js — moved out of index.js (its length only shrinks). Diagnostic: why the STRETCH pick did or did not happen.
 *
 * It can come up empty at four stages and the difference decides the fix —
 * "no near neighbours to step beyond" and "no artist resolved to a Qobuz
 * album" ask for opposite things. The build log names the stage, but reading
 * it means finding a log file; this walks the SAME pipeline and hands back
 * every decision as JSON.
 *
 * It WRITES NOTHING: no pick is stored, no artist is marked seen, no favourite
 * is touched, and the day's attempt record is left alone. Safe to open at any
 * time. Deliberately NOT gated on debug logging, unlike /api/qobuz/debug —
 * that one echoes raw plugin payloads and player ids, this one reports artist
 * names off the owner's own library.
 *
 *   GET /api/smart-picks/debug            the graph half (seeds, hop 1, hop 2)
 *   GET /api/smart-picks/debug?resolve=1  also try the Qobuz lookups, which
 *                                         are a menu walk per artist
 */

/** @param {any} app @param {any} d  index.js's Smart Picks parts, by name */
function mountSmartPicksDebug(app, d) {
  const { state, notConnected, smartDayKey, smartHubSet, smartPicks, smartLibraryArtists, smartTune, seedInput, smartAlgo, albumInfo, smartSimilarRows, search, smartResolveAlbum } = d;
  app.get("/api/smart-picks/debug", async (/** @type {any} */ req, /** @type {any} */ res) => {
    if (!state.connected) return notConnected(res);
    try {
      const day = smartDayKey();
      const playerId = state.players[0] && state.players[0].id;
      const hubs = (await smartHubSet()) || new Set();
      // TODAY'S OWN PICKS ARE HELD OUT OF `seen`. Marking a pick shown is the
      // last thing a build does, so running this straight afterwards — which is
      // exactly when anyone runs it — would find every candidate "shown
      // recently" and report an empty graph, answering a question nobody asked.
      // Held out, this reports what TODAY'S BUILD saw, which is the question.
      const seen = smartPicks.seenSet();
      for (const p of smartPicks.readDay(day)) if (p.canon) seen.delete(p.canon);
      const sets = { library: await smartLibraryArtists(), hubs,
                     blocked: smartPicks.blockedSet(), seen };
      // The same four tests smartPickExcluded applies, but NAMED — a bare
      // "excluded" doesn't say whether to widen the graph or the exclusions.
      const why = (canon) =>
        !canon                    ? "unnamed" :
        sets.library.has(canon)   ? "already owned" :
        sets.hubs.has(canon)      ? "world-famous" :
        sets.blocked.has(canon)   ? "blocked" :
        sets.seen.has(canon)      ? "shown recently" : null;

      const tune = smartTune();
      const seeds = seedInput.seeds(hubs, tune, smartAlgo.SEED_COUNT).seeds;
      const seedNameByMbid = new Map();
      const seedMbids = [];
      for (const s of seeds) {
        const mbid = await albumInfo.artistMbid(s.name);
        if (!mbid) continue;
        seedMbids.push(mbid);
        seedNameByMbid.set(mbid, s.name);
      }
      const rows = seedMbids.length ? await smartSimilarRows(seedMbids) : [];
      const cands = smartAlgo.collectSmartCandidates(rows, seedNameByMbid, search.artistKey);
      const pool = smartAlgo.diversifySmartCandidates(
        smartAlgo.rankSmartCandidates(cands.filter(c => !smartAlgo.smartPickExcluded(c.canon, sets)), tune.adventure))
        .slice(0, smartAlgo.POOL_COUNT);

      const nearCanons = new Set(sets.library);
      for (const s of seeds) if (s.canon) nearCanons.add(s.canon);
      for (const c of cands) if (c.canon) nearCanons.add(c.canon);
      const hop1 = pool.filter(c => c.mbid).slice(0, smartAlgo.STRETCH_HOP1);

      let field = [];
      if (hop1.length) {
        const viaNameByMbid = new Map(hop1.map(c => [c.mbid, c.name]));
        const hop2Rows = await smartSimilarRows(hop1.map(c => c.mbid));
        field = smartAlgo.rankStretchCandidates(
          smartAlgo.collectStretchCandidates(hop2Rows, viaNameByMbid, nearCanons, search.artistKey));
      }

      const probeQobuz = String(req.query.resolve || "") === "1" && !!playerId;
      let probes = 0;
      const stretch = [];
      for (const c of field.slice(0, smartAlgo.MAX_STRETCH_ROSTER)) {
        const excluded = why(c.canon);
        const row = { name: c.name, referrers: c.vias.length, via: c.viaNames.slice(0, 3), excluded };
        // Bounded: each probe is a full menu walk against the owner's server.
        // NOTE this shares smartResolveAlbum's cache, misses included — which is
        // the point, since a miss here is a miss the build would have had.
        if (!excluded && probeQobuz && probes < 5) {
          probes++;
          const alb = await smartResolveAlbum(c.name, playerId).catch(() => null);
          row.qobuz_album = alb ? alb.album : null;
        }
        stretch.push(row);
      }

      res.json({
        day,
        last_attempt: smartPicks.attempted(day),
        library_artists: sets.library.size,
        seeds: seeds.slice(0, smartAlgo.SEED_COUNT).map(s => s.name),
        seeds_with_an_mbid: seedMbids.length,
        hop1_total: cands.length,
        hop1_after_exclusions: pool.length,
        hop1_expanded: hop1.map(c => c.name),
        hop2_field: field.length,
        hop2_usable: field.filter(c => !why(c.canon)).length,
        exclusion_set_sizes: { library: sets.library.size, hubs: sets.hubs.size,
                               blocked: sets.blocked.size, seen: sets.seen.size },
        qobuz_probed: probeQobuz,
        stretch_candidates: stretch,
      });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
}

module.exports = { mountSmartPicksDebug };
