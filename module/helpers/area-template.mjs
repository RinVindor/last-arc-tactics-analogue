/**
 * Area of Effect template placement (Chapter 8/9 area-effect spells and
 * performances) — draws a MeasuredTemplate on the active scene, sized
 * from an item's system.area (shape/size in squares), with a mouse-driven
 * preview the player drags into position before confirming.
 *
 * The interactive placement workflow below (an unsaved
 * MeasuredTemplateDocument wrapped in a live MeasuredTemplate placeable,
 * added to the layer's own preview container, positioned by mouse and
 * rotated by mouse wheel, confirmed with a left-click release or
 * cancelled with a right click) is adapted directly from dnd5e's own
 * AbilityTemplate class (module/canvas/ability-template.mjs, fetched
 * from the dnd5e repo and confirmed to target
 * `foundry.canvas.placeables.MeasuredTemplate`, i.e. current-generation
 * Foundry) rather than reconstructed from memory — canvas placement code
 * is far more version-sensitive than this system's data models, and an
 * earlier pass at this file (using `canvas.grid.getSnappedPoint` and an
 * `author` document field, both taken from the API reference site
 * without cross-checking real shipping code) would have been wrong: the
 * template document's owning-user field is still `user`, and snapping
 * goes through the placeable's own `getSnappedPosition()` while placing
 * and the layer's `getSnappedPoint()` on final confirm, not the raw grid.
 *
 * On confirm, this also auto-targets every token whose centre point
 * falls inside the placed shape (replacing whatever was targeted
 * before). The hit-test — `template.shape.contains(tokenCenter.x -
 * template.x, tokenCenter.y - template.y)` — mirrors the one real,
 * shipping module found doing exactly this (Boneyard Template Tools,
 * fetched from its GitHub repo rather than guessed at): a
 * MeasuredTemplate placeable's own `.shape` is a PIXI shape drawn in
 * LOCAL coordinates (centred on its own origin), so a world-space point
 * has to be re-centred on the template's x/y before `.contains()` means
 * anything.
 *
 * Applying the result as the user's targets uses `canvas.tokens.
 * setTargets(ids)`, not the older `game.user.updateTokenTargets(ids)`
 * this file originally called (copied from Boneyard Template Tools,
 * whose own compatibility range tops out at Foundry v11): a real
 * Foundry core change (issue #10613, "V13 Prototype 2") made
 * `User#updateTokenTargets` internal and moved the public call onto
 * the layer instead — confirmed as a hard break, not a guess, once the
 * old call threw "game.user.updateTokenTargets is not a function" in
 * the console. This system only targets Foundry v14 (system.json's
 * compatibility.minimum), so there's no older-Foundry fallback here —
 * just the one call.
 */

const SHAPE_TO_TEMPLATE_TYPE = {
  circle: "circle",
  cone: "cone",
  ray: "ray"
};

/**
 * Every token on the canvas whose centre point falls inside a template
 * shape (already-drawn PIXI shape in local/untranslated coordinates,
 * per this file's own header comment).
 * @param {PIXI.Circle|PIXI.Polygon|PIXI.Rectangle} shape
 * @param {number} originX  The template's own x (world coordinates).
 * @param {number} originY  The template's own y (world coordinates).
 * @returns {Token[]}
 */
function getTokensInShape(shape, originX, originY) {
  return canvas.tokens.placeables.filter(token => {
    const center = token.center;
    return shape.contains(center.x - originX, center.y - originY);
  });
}

/**
 * Replace the current user's targets with exactly the given tokens
 * (Foundry v14's `TokensLayer#setTargets` — see this file's header
 * comment).
 * @param {Token[]} tokens
 */
function setUserTargets(tokens) {
  canvas.tokens.setTargets(tokens.map(t => t.id));
}

class LastArcAreaTemplate extends foundry.canvas.placeables.MeasuredTemplate {

  #moveTime = 0;
  #initialLayer;
  #events;

  /**
   * Build an (unsaved) preview template from a spell/performance item's
   * system.area, wrapped in a placeable ready for drawPreview().
   * @param {Item} item
   * @returns {LastArcAreaTemplate}
   */
  static fromItem(item) {
    const area = item.system.area;
    const gridDistance = canvas.scene.grid.distance || 5;

    // Enlarged Spell (High Arcana, Chapter 8) doubles the spell's
    // targeted area. Only spells carry highArcanaActive — always
    // undefined/falsy on a performance, so this simply never triggers there.
    const enlarged = item.type === "spell" && item.system.highArcanaActive?.enlarged;
    const squares = enlarged ? area.size * 2 : area.size;

    const templateShape = SHAPE_TO_TEMPLATE_TYPE[area.shape] ?? "circle";
    const templateData = {
      t: templateShape,
      user: game.user.id,
      distance: squares * gridDistance,
      direction: 0,
      x: 0,
      y: 0,
      fillColor: game.user.color
    };

    if (templateShape === "cone") {
      templateData.angle = CONFIG.MeasuredTemplate.defaults.angle;
    } else if (templateShape === "ray") {
      templateData.width = gridDistance;
    }

    const cls = CONFIG.MeasuredTemplate.documentClass;
    const templateDoc = new cls(templateData, { parent: canvas.scene });
    return new this(templateDoc);
  }

  /**
   * Draw this template's preview and switch to the Templates layer.
   * @returns {Promise<MeasuredTemplateDocument|null>}
   */
  drawPreview() {
    const initialLayer = canvas.activeLayer;
    this.draw();
    this.layer.activate();
    this.layer.preview.addChild(this);
    return this.activatePreviewListeners(initialLayer);
  }

  /**
   * @param {CanvasLayer} initialLayer
   * @returns {Promise<MeasuredTemplateDocument|null>}
   */
  activatePreviewListeners(initialLayer) {
    return new Promise(resolve => {
      this.#initialLayer = initialLayer;
      this.#events = {
        cancel: this._onCancelPlacement.bind(this),
        confirm: this._onConfirmPlacement.bind(this),
        move: this._onMovePlacement.bind(this),
        rotate: this._onRotatePlacement.bind(this),
        resolve
      };

      canvas.stage.on("mousemove", this.#events.move);
      canvas.stage.on("mouseup", this.#events.confirm);
      canvas.app.view.oncontextmenu = this.#events.cancel;
      canvas.app.view.onwheel = this.#events.rotate;
    });
  }

  _finishPlacement() {
    this.layer.clearPreviewContainer();
    canvas.stage.off("mousemove", this.#events.move);
    canvas.stage.off("mouseup", this.#events.confirm);
    canvas.app.view.oncontextmenu = null;
    canvas.app.view.onwheel = null;
    this.#initialLayer?.activate();
  }

  _onMovePlacement(event) {
    event.stopPropagation();
    const now = Date.now();
    if (now - this.#moveTime <= 20) return;
    const center = event.data.getLocalPosition(this.layer);
    const updates = this.getSnappedPosition(center);
    this.document.updateSource(updates);
    this.refresh();
    this.#moveTime = now;
  }

  _onRotatePlacement(event) {
    // A circular burst has no facing — nothing to rotate.
    if (this.document.t === "circle") return;
    if (event.ctrlKey) event.preventDefault();
    event.stopPropagation();
    const delta = canvas.grid.type > CONST.GRID_TYPES.SQUARE ? 30 : 15;
    const snap = event.shiftKey ? delta : 5;
    this.document.updateSource({ direction: this.document.direction + snap * Math.sign(event.deltaY) });
    this.refresh();
  }

  async _onConfirmPlacement(event) {
    this._finishPlacement();
    const destination = canvas.templates.getSnappedPoint({ x: this.document.x, y: this.document.y });
    this.document.updateSource(destination);

    // Auto-target (see this file's header comment): computed from this
    // still-live preview placeable's own shape/position, rather than
    // waiting on the persisted copy's placeable to materialise on the
    // Templates layer, which isn't guaranteed to exist yet the instant
    // createEmbeddedDocuments below resolves.
    const targeted = getTokensInShape(this.shape, this.document.x, this.document.y);
    setUserTargets(targeted);
    if (targeted.length) {
      ui.notifications?.info(game.i18n.format("LASTARC.AreaTemplateTargeted", {
        count: targeted.length,
        names: targeted.map(t => t.name).join(", ")
      }));
    }

    const created = await canvas.scene.createEmbeddedDocuments("MeasuredTemplate", [this.document.toObject()]);
    this.#events.resolve(created[0] ?? null);
  }

  async _onCancelPlacement(event) {
    event?.preventDefault?.();
    this._finishPlacement();
    this.#events.resolve(null);
  }
}

/**
 * Place an area-of-effect template for a spell or performance item,
 * using its system.area {shape, size (in squares)}. No-ops with a
 * warning if the item has no area configured, or there's no active
 * scene to draw on.
 *
 * @param {Item} item  A "spell" or "performance" Item with a system.area field.
 * @returns {Promise<MeasuredTemplateDocument|null>}
 */
export async function placeAreaTemplate(item) {
  const area = item.system.area;
  if (!area || area.shape === "none" || area.size <= 0) {
    ui.notifications?.warn(game.i18n.format("LASTARC.NoAreaConfigured", { name: item.name }));
    return null;
  }

  if (!canvas?.ready || !canvas.scene) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.NoActiveScene"));
    return null;
  }

  const template = LastArcAreaTemplate.fromItem(item);
  return template.drawPreview();
}
