/**
 * Sides: who counts as an ally or an enemy, for every rule that asks
 * (flanking, threat, counterattacks, Aid, Confusion, Counterspell, area
 * effects on "all enemies"/"all allies", willing targets, Zodiac...).
 *
 * Foundry's token disposition is the side, with the GM's rulings
 * (2026-11-09):
 *  - Friendly and Hostile are the two sides.
 *  - Neutral is nobody's ally and nobody's enemy (bystanders).
 *  - Secret tokens keep a hidden real side, set on the token's settings
 *    (Identity tab, "Secret token's side"), Hostile unless the GM
 *    changes it. They still look secret on the canvas.
 *  - Charm (Chapter 8, p.143): "treating your allies as its allies and
 *    your enemies as its enemies". A charmed creature counts as being on
 *    its caster's side. Its real disposition never changes, so nothing
 *    has to be restored when the charm ends; the border turns pink
 *    while it lasts (LastArcToken). A charm the GM put on by hand,
 *    with no caster recorded, leaves the creature on its own side.
 *
 * Everything takes a Token, a TokenDocument, or a plain
 * { document: { disposition, flags }, actor } (counterattacks' "where
 * it used to be" ghost).
 */

const SYS = () => game.system.id;
/** The caster of a timed spell status (helpers/spell-conditions.mjs TIMED_STATUS_FLAG). */
const TIMED_STATUS_FLAG = "spellTimedStatuses";

export const SECRET_SIDE_FLAG = "secretSide";
/** Border colour for a charmed creature. */
export const CHARMED_BORDER_COLOR = 0xff66cc;

/** The two sides. 0 is "no side" (Neutral). */
export const SIDE = { FRIENDLY: 1, NONE: 0, HOSTILE: -1 };

function docOf(subject) {
  return subject?.document ?? subject ?? null;
}

function actorOf(subject) {
  return subject?.actor ?? docOf(subject)?.actor ?? null;
}

/** A side from a disposition (and, for Secret, the token's hidden side). */
function sideFromDisposition(doc) {
  const D = CONST.TOKEN_DISPOSITIONS;
  const d = doc?.disposition;
  if (d === D.FRIENDLY) return SIDE.FRIENDLY;
  if (d === D.HOSTILE) return SIDE.HOSTILE;
  if (d === D.SECRET) {
    const set = doc.getFlag?.(SYS(), SECRET_SIDE_FLAG) ?? doc.flags?.[SYS()]?.[SECRET_SIDE_FLAG];
    if (set === "friendly") return SIDE.FRIENDLY;
    if (set === "none") return SIDE.NONE;
    return SIDE.HOSTILE;
  }
  return SIDE.NONE;
}

/** The caster that charmed this actor, if one was recorded. */
export function charmCaster(actor) {
  if (!actor?.statuses?.has("charmed")) return null;
  const uuid = actor.getFlag?.(SYS(), TIMED_STATUS_FLAG)?.charmed?.caster;
  if (!uuid) return null;
  try { return fromUuidSync(uuid) ?? null; } catch (err) { return null; }
}

/** A token of an actor, preferably on the viewed scene. */
function tokenOfActor(actor) {
  if (!actor) return null;
  if (actor.isToken) return actor.token ?? null;
  const active = actor.getActiveTokens?.(true, true) ?? [];
  return active[0] ?? actor.prototypeToken ?? null;
}

/**
 * The side a token is on: SIDE.FRIENDLY, SIDE.HOSTILE or SIDE.NONE.
 * @param {Token|TokenDocument|object} subject
 * @returns {number}
 */
export function sideOf(subject, depth = 0) {
  const doc = docOf(subject);
  if (!doc) return SIDE.NONE;
  if (depth < 3) {
    const caster = charmCaster(actorOf(subject));
    if (caster && caster !== actorOf(subject)) {
      const casterToken = tokenOfActor(caster.documentName === "Actor" ? caster : caster.actor);
      if (casterToken) return sideOf(casterToken, depth + 1);
    }
  }
  return sideFromDisposition(doc);
}

/** Whether two creatures are on the same side (Neutral is nobody's ally). */
export function areAllies(a, b) {
  const sa = sideOf(a);
  return sa !== SIDE.NONE && sa === sideOf(b);
}

/** Whether two creatures are on opposing sides (Neutral is nobody's enemy). */
export function areEnemies(a, b) {
  const sa = sideOf(a);
  const sb = sideOf(b);
  return sa !== SIDE.NONE && sb !== SIDE.NONE && sa !== sb;
}

/** The token of an actor on the viewed scene (controlled first), or null. */
function sceneToken(actor) {
  if (!actor || !canvas?.ready) return null;
  return canvas.tokens?.controlled?.find(t => t.actor?.id === actor.id)
    ?? actor.getActiveTokens?.(true, false)?.[0]
    ?? null;
}

/** areAllies for two actors, by their tokens on the scene. False without tokens. */
export function actorsAllied(a, b) {
  const ta = sceneToken(a);
  const tb = sceneToken(b);
  return !!ta && !!tb && areAllies(ta, tb);
}

/** areEnemies for two actors, by their tokens on the scene. False without tokens. */
export function actorsOpposed(a, b) {
  const ta = sceneToken(a);
  const tb = sceneToken(b);
  return !!ta && !!tb && areEnemies(ta, tb);
}

/** The placeables on the viewed scene allied to a token (not the token itself). */
export function alliesOf(token, { includeSelf = false } = {}) {
  return (canvas?.tokens?.placeables ?? []).filter(t => t.actor && (t === token ? includeSelf : areAllies(token, t)));
}

/** The placeables on the viewed scene opposed to a token. */
export function enemiesOf(token) {
  return (canvas?.tokens?.placeables ?? []).filter(t => t.actor && t !== token && areEnemies(token, t));
}

/* -------------------------------------------- */
/*  Canvas: the Secret side picker, charmed      */
/*  border                                       */
/* -------------------------------------------- */

/**
 * Add "Secret token's side" under the Disposition field of the token
 * (and prototype token) settings. It's a plain flag field, so the
 * settings form saves it.
 */
function addSecretSidePicker(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const select = root?.querySelector?.('select[name="disposition"]');
  if (!select || root.querySelector(`[name="flags.${SYS()}.${SECRET_SIDE_FLAG}"]`)) return;
  const doc = app.document ?? app.token ?? null;
  const current = doc?.getFlag?.(SYS(), SECRET_SIDE_FLAG) ?? doc?.flags?.[SYS()]?.[SECRET_SIDE_FLAG] ?? "hostile";
  const L = (k) => game.i18n.localize(k);
  const options = [["hostile", "LASTARC.SidesSecretHostile"], ["friendly", "LASTARC.SidesSecretFriendly"], ["none", "LASTARC.SidesSecretNone"]]
    .map(([v, k]) => `<option value="${v}" ${v === current ? "selected" : ""}>${L(k)}</option>`).join("");
  const group = document.createElement("div");
  group.className = "form-group";
  group.innerHTML = `<label>${L("LASTARC.SidesSecretLabel")}</label><div class="form-fields"><select name="flags.${SYS()}.${SECRET_SIDE_FLAG}">${options}</select></div><p class="hint">${L("LASTARC.SidesSecretHint")}</p>`;
  (select.closest(".form-group") ?? select).after(group);
}

/** Redraw tokens whose charmed status changed, so the border colour follows. */
function refreshCharmBorder(effect) {
  if (!effect.statuses?.has("charmed")) return;
  const actor = effect.parent;
  for (const t of actor?.getActiveTokens?.() ?? []) t.renderFlags?.set?.({ refreshBorder: true });
}

/**
 * The token placeable: a charmed creature's border shows pink while
 * the charm lasts, unless the token is selected.
 */
export function defineLastArcToken() {
  const Base = CONFIG.Token.objectClass;
  if (!Base || Base.lastArcSides) return;
  class LastArcToken extends Base {
    static lastArcSides = true;
    _getBorderColor(options) {
      if (!this.controlled && this.actor?.statuses?.has("charmed") && !this.document.isSecret) return CHARMED_BORDER_COLOR;
      return super._getBorderColor(options);
    }
  }
  CONFIG.Token.objectClass = LastArcToken;
}

export function registerSideHooks() {
  Hooks.once("init", () => defineLastArcToken());
  Hooks.on("renderTokenConfig", addSecretSidePicker);
  Hooks.on("renderPrototypeTokenConfig", addSecretSidePicker);
  Hooks.on("createActiveEffect", refreshCharmBorder);
  Hooks.on("deleteActiveEffect", refreshCharmBorder);
}
