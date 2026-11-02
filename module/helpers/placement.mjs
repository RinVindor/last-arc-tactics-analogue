/**
 * Pick where a summoned creature appears: a highlighted footprint follows
 * the mouse over the map, green where the book allows it ("an unoccupied
 * area within 4 squares and line of sight") and red where it doesn't.
 * Left-click places it, right-click or Escape cancels.
 *
 * Purely client-side; the creature itself is made on the GM's client
 * (helpers/summoning.mjs) from the chosen top-left corner.
 */

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** Grid-square rectangle of a footprint whose top-left is at pixel (x, y). */
function rectAt(x, y, width, height, size) {
  const gx = Math.round(x / size), gy = Math.round(y / size);
  return { x1: gx, y1: gy, x2: gx + width - 1, y2: gy + height - 1 };
}

function docRect(doc, size) {
  return rectAt(doc.x, doc.y, Math.max(1, Math.round(doc.width)), Math.max(1, Math.round(doc.height)), size);
}

/** Squares between two rectangles (touching = 1, overlapping = 0). */
function gap(a, b) {
  const dx = Math.max(0, b.x1 - a.x2, a.x1 - b.x2);
  const dy = Math.max(0, b.y1 - a.y2, a.y1 - b.y2);
  return Math.max(dx, dy);
}

/** Whether a wall blocks sight between two points (no check if the API isn't there). */
function sightBlocked(a, b) {
  try {
    const backend = CONFIG.Canvas?.polygonBackends?.sight;
    if (!backend?.testCollision) return false;
    return !!backend.testCollision(a, b, { type: "sight", mode: "any" });
  } catch {
    return false;
  }
}

/**
 * Why a footprint can't go here, or null if it can.
 * @returns {string|null}
 */
function invalidReason(rect, { scene, originDoc, range, size }) {
  if (rect.x1 < 0 || rect.y1 < 0 || (rect.x2 + 1) * size > scene.dimensions.width || (rect.y2 + 1) * size > scene.dimensions.height) {
    return t("LASTARC.PlaceOffMap");
  }
  for (const doc of scene.tokens) {
    if (doc.hidden && !game.user.isGM) continue;
    if (gap(rect, docRect(doc, size)) === 0) return t("LASTARC.PlaceOccupied");
  }
  if (originDoc) {
    const origin = docRect(originDoc, size);
    if (gap(rect, origin) > range) return t("LASTARC.PlaceTooFar", { range });
    const from = { x: (origin.x1 + origin.x2 + 1) * size / 2, y: (origin.y1 + origin.y2 + 1) * size / 2 };
    const to = { x: (rect.x1 + rect.x2 + 1) * size / 2, y: (rect.y1 + rect.y2 + 1) * size / 2 };
    if (sightBlocked(from, to)) return t("LASTARC.PlaceNoSight");
  }
  return null;
}

/**
 * Let the player pick a spot on the current scene.
 * @param {object} options
 * @param {TokenDocument|null} options.originDoc  The summoner's token (range and sight are measured from it).
 * @param {number} [options.range]   Squares from the summoner's footprint.
 * @param {number} [options.width]   Footprint in squares.
 * @param {number} [options.height]
 * @param {string} [options.label]   What's being placed, for the prompt.
 * @returns {Promise<{x: number, y: number}|null>}  Top-left pixel position, or null if cancelled.
 */
export function pickPlacement({ originDoc = null, range = 4, width = 1, height = 1, label = "" } = {}) {
  if (!canvas?.ready || !canvas.scene) return Promise.resolve(null);
  const scene = canvas.scene;
  const size = canvas.grid.size;
  const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
  const ctx = { scene, originDoc: originDoc?.parent?.id === scene.id ? originDoc : null, range, size };

  const graphics = new PIXI.Graphics();
  (canvas.controls ?? canvas.interface ?? canvas.stage).addChild(graphics);
  const view = canvas.app.view;
  const notice = ui.notifications?.info(t("LASTARC.PlacePrompt", { name: label, range }), { permanent: true });

  let current = null;
  const snap = () => {
    const p = canvas.mousePosition ?? { x: 0, y: 0 };
    // The mouse sits in the footprint's middle square.
    const x1 = Math.floor(p.x / size) - Math.floor((w - 1) / 2);
    const y1 = Math.floor(p.y / size) - Math.floor((h - 1) / 2);
    return { x: x1 * size, y: y1 * size };
  };
  const draw = () => {
    current = snap();
    const reason = invalidReason(rectAt(current.x, current.y, w, h, size), ctx);
    current.reason = reason;
    graphics.clear();
    const color = reason ? 0xcc3333 : 0x33aa55;
    graphics.lineStyle(3, color, 0.9).beginFill(color, 0.25).drawRect(current.x, current.y, w * size, h * size).endFill();
    // Range outline around the summoner.
    if (ctx.originDoc) {
      const o = docRect(ctx.originDoc, size);
      graphics.lineStyle(2, 0xffffff, 0.35).drawRect((o.x1 - range) * size, (o.y1 - range) * size, (o.x2 - o.x1 + 1 + 2 * range) * size, (o.y2 - o.y1 + 1 + 2 * range) * size);
    }
  };

  return new Promise((resolve) => {
    const finish = (value) => {
      view.removeEventListener("pointermove", onMove, true);
      view.removeEventListener("pointerdown", onDown, true);
      view.removeEventListener("contextmenu", onContext, true);
      window.removeEventListener("keydown", onKey, true);
      graphics.destroy();
      if (notice) ui.notifications?.remove?.(notice);
      resolve(value);
    };
    const onMove = () => draw();
    const onDown = (event) => {
      if (event.button === 2) { event.preventDefault(); event.stopImmediatePropagation(); finish(null); return; }
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      draw();
      if (current.reason) { ui.notifications?.warn(current.reason); return; }
      finish({ x: current.x, y: current.y });
    };
    const onContext = (event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      finish(null);
    };
    view.addEventListener("pointermove", onMove, true);
    view.addEventListener("pointerdown", onDown, true);
    view.addEventListener("contextmenu", onContext, true);
    window.addEventListener("keydown", onKey, true);
    draw();
  });
}
