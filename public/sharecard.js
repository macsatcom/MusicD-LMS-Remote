/*
 * sharecard.js — render an album share card as a PNG, in the browser.
 *
 * Copyright (c) 2026 Lewis Menzies (Music Duck / MusicD)
 * Released under the MIT License. See the LICENSE file for details.
 *
 * Draws what sharecard-layout.js measured (load that first). Ported from Mandarin; Mallard's ShareCardPainter.kt
 * draws the same card, step for step, so the two apps' cards are the same picture.
 *
 *  - The ground is the cover again, softened. THE SOFTENING IS A DOWNSCALE, NOT A BLUR: ctx.filter='blur()' is not
 *    dependable across the browsers this runs in, so the cover is drawn into a 24px canvas and scaled back up.
 *  - Two scrims over it: a flat one sets a floor on how light the ground gets (a white sleeve), a gradient darkens
 *    the foot. Then the glass pane, the sharp cover with a hairline, the words.
 *  - The card stays dark in every theme: it is seen outside the app, on grounds nobody here controls.
 *  - No Pitchfork score (owner, 4 Dec, item 201: "I do not want the Pitchfork review score to show anymore"): the
 *    cover's corner carries the service's mark instead. The review on the card is LMS's Music & Artist Information
 *    plugin's, with whose words they are under it.
 */

const ShareCard = (() => {
  const L = ShareCardLayout;
  const GROUND = "#12151a";
  const PANE_FILL = "rgba(18,21,26,.5)";
  const RULE_COLOUR = "rgba(255,255,255,.16)";
  const ART_R = 18;
  // A "weight" of L.SERIF is the album page's serif (item 123); every other is Manrope at that weight.
  const font = (weight, size) => weight === L.SERIF ? `400 ${size}px "Young Serif", Georgia, serif` : `${weight} ${size}px "Manrope", sans-serif`;
  const BRASS = "#d4b06a";   // the album page's artist: Mallard's --accent-text

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image load failed: " + src));
      img.src = src;
    });
  }

  /** The part of the image that fills dw x dh, cut from the middle. */
  function drawCover(ctx, img, dx, dy, dw, dh) {
    const ir = img.width / img.height, dr = dw / dh;
    let sx, sy, sw, sh;
    if (ir > dr) { sh = img.height; sw = sh * dr; sx = (img.width - sw) / 2; sy = 0; }
    else { sw = img.width; sh = sw / dr; sx = 0; sy = (img.height - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function drawSoftened(ctx, img, w, h) {
    const off = document.createElement("canvas");
    off.width = 24;
    off.height = Math.max(1, Math.round(24 * (h / w)));
    drawCover(off.getContext("2d"), img, 0, 0, off.width, off.height);
    ctx.imageSmoothingEnabled = true;
    // Past every edge: the outermost pixels of an upscale are the least smoothed.
    const over = Math.round(w * 0.06);
    ctx.drawImage(off, -over, -over, w + over * 2, h + over * 2);
  }

  /** A text centred on x, its top at y. */
  function centred(ctx, text, x, y) {
    ctx.textAlign = "center";
    ctx.fillText(text, x, y);
    ctx.textAlign = "left";
  }

  // The services' marks in the tiles' own drawing (source-badge.js, viewBox 48): Qobuz's Q stroked, TIDAL's diamonds filled.
  const MARKS = {
    qobuz: { stroke: ["M39.203 39.203A21.43 21.43 0 0 0 45.5 24c0-11.874-9.626-21.5-21.5-21.5S2.5 12.126 2.5 24S12.126 45.5 24 45.5c4.89 0 9.4-1.633 13.012-4.383",
      "M28.873 24A4.873 4.873 0 1 1 19.127 24A4.873 4.873 0 1 1 28.873 24Z", "M32.944 32.944L45.5 45.5"], width: 3.6 },
    tidal: { fill: "M15.2 10.8L24 19.6L15.2 28.4L6.4 19.6ZM32.8 10.8L41.6 19.6L32.8 28.4L24 19.6ZM24 21.2L32.8 30L24 38.8L15.2 30Z" },
  };

  /** The service's mark on the cover's top right (item 201), as a tile wears it: a dark rounded chip, the white glyph. */
  function drawBadge(ctx, b) {
    const m = MARKS[b.source];
    if (!m) return;
    roundRectPath(ctx, b.x, b.y, L.BADGE, L.BADGE, L.BADGE_R);
    ctx.fillStyle = "rgba(10,14,20,.62)";
    ctx.fill();
    ctx.save();
    const k = L.BADGE_ICON / 48, off = (L.BADGE - L.BADGE_ICON) / 2;
    ctx.translate(b.x + off, b.y + off);
    ctx.scale(k, k);
    ctx.fillStyle = ctx.strokeStyle = "rgba(255,255,255,.92)";
    if (m.fill) ctx.fill(new Path2D(m.fill), "evenodd");
    if (m.stroke) {
      ctx.lineWidth = m.width; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const d of m.stroke) ctx.stroke(new Path2D(d));
    }
    ctx.restore();
  }

  /** The duck tile in the card's bottom-right corner, a soft shadow under it. */
  function drawLogo(ctx, img, x, y, d) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    roundRectPath(ctx, x, y, d, d, d * 0.2);
    ctx.fillStyle = "#17181b";
    ctx.fill();
    ctx.restore();
    ctx.drawImage(img, x, y, d, d);
  }

  /**
   * The card as a PNG blob. data: { title, artist, releaseRaw, review, reviewSource, genres, source, coverUrl, logoUrl }
   * (genres only when the card carries them; source "qobuz" or "tidal" for the cover's mark).
   */
  async function render(data) {
    const [cover, logo] = await Promise.all([loadImage(data.coverUrl).catch(() => null), loadImage(data.logoUrl).catch(() => null)]);
    // MEASURE, THEN SIZE, THEN DRAW: setting canvas.height resets the context, so nothing is drawn before it.
    const canvas = document.createElement("canvas");
    canvas.width = L.CARD_W;
    canvas.height = L.MIN_CARD_H;
    let ctx = canvas.getContext("2d");
    const l = L.measure((t, w, s) => { ctx.font = font(w, s); return ctx.measureText(t).width; }, data);
    const W = L.CARD_W, H = l.cardH;
    canvas.height = H;
    ctx = canvas.getContext("2d");
    ctx.textBaseline = "top";
    ctx.textAlign = "left";

    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, W, H);
    if (cover) {
      drawSoftened(ctx, cover, W, H);
      ctx.fillStyle = "rgba(12,14,18,.44)";
      ctx.fillRect(0, 0, W, H);
      const vign = ctx.createLinearGradient(0, H * 0.45, 0, H);
      vign.addColorStop(0, "rgba(8,10,13,0)");
      vign.addColorStop(1, "rgba(8,10,13,.55)");
      ctx.fillStyle = vign;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = PANE_FILL;
    ctx.fillRect(L.INSET, L.INSET, L.PANE_W, l.paneH);

    // The sharp cover, clipped to its corners, and a hairline so a sleeve white to its edge doesn't bleed.
    ctx.save();
    roundRectPath(ctx, L.ART_X, l.artY, L.ART, L.ART, ART_R);
    ctx.clip();
    if (cover) drawCover(ctx, cover, L.ART_X, l.artY, L.ART, L.ART);
    else { ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.fillRect(L.ART_X, l.artY, L.ART, L.ART); }
    ctx.restore();
    roundRectPath(ctx, L.ART_X + 0.5, l.artY + 0.5, L.ART - 1, L.ART - 1, ART_R);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(0,0,0,.35)";
    ctx.stroke();

    // The words beside it. #c2cad3 is solved against the worst pane (a white sleeve, softened and scrimmed).
    let y = l.textY;
    if (l.metaText) {
      ctx.fillStyle = "#c2cad3";
      ctx.font = font(600, L.META_SIZE);
      ctx.fillText(l.metaText.toUpperCase(), L.TEXT_X, y);
      y += L.META_H + L.META_GAP;
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = font(L.TITLE_WEIGHT, l.title.size);
    l.title.lines.forEach((line, i) => ctx.fillText(line, L.TEXT_X, y + i * l.title.lh));
    y += l.title.lines.length * l.title.lh + L.BLOCK_GAP;
    ctx.fillStyle = BRASS;
    ctx.font = font(L.ARTIST_WEIGHT, l.artist.size);
    l.artist.lines.forEach((line, i) => ctx.fillText(line, L.TEXT_X, y + i * l.artist.lh));

    // The hairline across the pane, the review under it, and whose words they are.
    if (l.desc) {
      ctx.beginPath();
      ctx.moveTo(L.ART_X, l.ruleY + 0.5);
      ctx.lineTo(L.ART_X + L.CONTENT_W, l.ruleY + 0.5);
      ctx.strokeStyle = RULE_COLOUR;
      ctx.stroke();
      let dy = l.ruleY + 1 + L.RULE_GAP;
      ctx.fillStyle = "#c2cad3";
      ctx.font = font(400, l.desc.size);
      l.desc.lines.forEach((line, i) => ctx.fillText(line, L.ART_X, dy + i * l.desc.lh));
      dy += l.desc.lines.length * l.desc.lh;
      if (l.srcText) {
        ctx.font = font(400, L.SRC_SIZE);
        ctx.fillText(l.srcText, L.ART_X, dy + L.SRC_GAP);
      }
    }
    // The genres (items 199, 212): translucent chips under the artist, in their rows.
    ctx.font = font(L.GENRE_WEIGHT, L.GENRE_SIZE);
    for (const c of l.chips) {
      roundRectPath(ctx, c.x, l.genreY + c.y, c.w, L.CHIP_H, L.CHIP_R);
      ctx.fillStyle = "rgba(255,255,255,.14)";
      ctx.fill();
      ctx.fillStyle = "#eef1f4";
      centred(ctx, c.text, c.x + c.w / 2, l.genreY + c.y + (L.CHIP_H - L.GENRE_SIZE) / 2);
    }
    if (l.badge) drawBadge(ctx, l.badge);
    // the duck tile: the card's bottom-right corner, on every card (item 204)
    if (logo) drawLogo(ctx, logo, l.logoX, l.logoY, L.LOGO_D);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/png");
    });
  }

  return { render };
})();
