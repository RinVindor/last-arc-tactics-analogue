/**
 * Roll Options dialog: shown before weapon attacks, natural attacks,
 * spell casts, and performances so the player can add a situational
 * modifier and make the in-the-moment choices the book asks for —
 * casting/performing defensively (Rules Cyclopedia p.140 and p.156), and
 * shooting into melee (p.171) — with the threatening creatures and
 * adjacent allies already counted from the canvas (helpers/threat.mjs).
 *
 * Shift-click a roll button, or turn off the "Roll Options Dialog"
 * client setting, to skip the dialog and roll with the defaults it would
 * have shown.
 */

import {
  getActorToken,
  findThreateningTokens,
  alliesAdjacentToTarget,
  findFlankingAllies,
  defensivePenalty
} from "../helpers/threat.mjs";
import { zodiacRollMode, singleTarget } from "../helpers/zodiac.mjs";

export const ROLL_OPTIONS_SETTING_KEY = "rollOptionsDialog";

export function registerRollOptionsSetting() {
  game.settings.register(game.system.id, ROLL_OPTIONS_SETTING_KEY, {
    name: "LASTARC.SettingRollOptionsName",
    hint: "LASTARC.SettingRollOptionsHint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
}

const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

/** Detected threats trimmed or padded to a count the player typed in. */
function threatsForCount(detected, count) {
  if (count <= detected.length) return detected.slice(0, count);
  return [...detected, ...Array.from({ length: count - detected.length }, () => ({ name: "", disruptive: false }))];
}

/**
 * Work out the defaults for a roll, optionally show the dialog, and
 * return what to apply.
 *
 * @param {object} options
 * @param {Actor}  options.actor
 * @param {"attack"|"spell"|"perform"} options.kind
 * @param {string} options.title          Dialog title (usually the item name).
 * @param {boolean} [options.isRanged]    Attack only: offer the shooting-into-melee option.
 * @param {string} [options.method]       Perform only: instrument/dance/oratory.
 * @param {boolean} [options.skipDialog]  Roll with the defaults, no dialog.
 * @param {Array<{key: string, label: string, hint?: string, checked?: boolean, type?: "checkbox"|"number", value?: number, min?: number, max?: number}>} [options.extraOptions]
 *   Extra choices the caller resolves itself (charging, Cleave, Rapid
 *   Shot, Mighty Strikes' number...); their state comes back in `extra`
 *   (a boolean per checkbox, a number per number field).
 * @returns {Promise<null|{modifier: number, situational: number, defensively: boolean,
 *   defensivePenalty: number, threatCount: number, intoMelee: boolean, intoMeleePenalty: number,
 *   provokes: boolean, extra: Object<string, boolean|number>, notes: string[]}>}  null if the player cancelled.
 */
export async function getRollOptions({ actor, kind, title = "", isRanged = false, encircle = false, method = "instrument", skipDialog = false, extraOptions = [] } = {}) {
  const token = getActorToken(actor);
  const casting = kind === "spell" || kind === "perform";

  // ----- Defaults read from the scene and the sheet -----
  const detected = casting ? findThreateningTokens(token) : [];
  // No token on the scene: fall back to the sheet's manual count.
  const defaultCount = token ? detected.length : (actor.system.threateningEnemies ?? 0);
  // Grabbed (Grab action, p.161): "cannot fight, cast, or perform defensively".
  const grabbed = actor.statuses?.has("grabbed") ?? false;
  const defaultDefensively = !grabbed && (!!actor.system.actingDefensively || defaultCount > 0);

  const target = Array.from(game.user.targets)[0] ?? null;
  const adjacentAllies = (kind === "attack" && isRanged) ? alliesAdjacentToTarget(token, target) : [];
  const defaultIntoMelee = kind === "attack" && isRanged && (!!actor.system.rangedIntoMelee || adjacentAllies.length > 0);
  const intoMeleeValue = actor.system.rangedIntoMeleePenalty ?? -5;

  // Flanking (Chapter 10): melee only, +2 to the attack roll.
  const FLANK_BONUS = 2;
  // Encircle (Shikari): a bow or crossbow within point-blank range flanks too.
  const meleeAttack = kind === "attack" && (!isRanged || encircle);
  const flankingAllies = meleeAttack ? findFlankingAllies(token, target) : [];
  const defaultFlanking = flankingAllies.length > 0;

  const penaltyFor = (count) => defensivePenalty({ actor, kind, method, threats: threatsForCount(detected, count) });

  let choice = {
    situational: 0,
    defensively: defaultDefensively,
    threatCount: defaultCount,
    intoMelee: defaultIntoMelee,
    flanking: defaultFlanking,
    extra: Object.fromEntries(extraOptions.map(o => [o.key, o.type === "number" ? (Number(o.value) || 0) : !!o.checked]))
  };

  const showDialog = !skipDialog && game.settings.get(game.system.id, ROLL_OPTIONS_SETTING_KEY);
  if (showDialog) {
    const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
    const rows = [];
    rows.push(`
      <div class="form-group">
        <label>${i18n("LASTARC.RollOptionsSituational")}</label>
        <input type="number" name="situational" value="0" step="1" autofocus>
        <p class="hint">${i18n("LASTARC.RollOptionsSituationalHint")}</p>
      </div>`);

    if (casting) {
      const names = detected.map(t => escape(t.name) + (t.disruptive ? ` (${i18n("LASTARC.RollOptionsDisruptive")})` : "")).join(", ");
      const detectedLine = token
        ? (detected.length ? i18n("LASTARC.RollOptionsThreatsDetected", { names }) : i18n("LASTARC.RollOptionsNoThreatsDetected"))
        : i18n("LASTARC.RollOptionsNoToken");
      rows.push(`
        <div class="form-group">
          <label>${i18n("LASTARC.RollOptionsThreatCount")}</label>
          <input type="number" name="threatCount" value="${defaultCount}" min="0" step="1">
          <p class="hint">${detectedLine}</p>
        </div>
        <div class="form-group">
          <label><input type="checkbox" name="defensively" ${defaultDefensively ? "checked" : ""} ${grabbed ? "disabled" : ""}>
            ${i18n(kind === "spell" ? "LASTARC.RollOptionsCastDefensively" : "LASTARC.RollOptionsPerformDefensively")}</label>
          <p class="hint" data-role="defensive-preview"></p>
          ${grabbed ? `<p class="hint">${i18n("LASTARC.RollOptionsGrabbedNoDefensive")}</p>` : ""}
        </div>`);
    }

    if (kind === "attack" && isRanged) {
      const allyLine = adjacentAllies.length
        ? i18n("LASTARC.RollOptionsAlliesAdjacent", { names: adjacentAllies.map(t => escape(t.name)).join(", ") })
        : i18n(target ? "LASTARC.RollOptionsNoAlliesAdjacent" : "LASTARC.RollOptionsNoTarget");
      rows.push(`
        <div class="form-group">
          <label><input type="checkbox" name="intoMelee" ${defaultIntoMelee ? "checked" : ""}>
            ${i18n("LASTARC.RollOptionsIntoMelee", { penalty: signed(intoMeleeValue) })}</label>
          <p class="hint">${allyLine}</p>
        </div>`);
    }

    if (meleeAttack) {
      const flankLine = flankingAllies.length
        ? i18n("LASTARC.RollOptionsFlankingWith", { names: flankingAllies.map(t => escape(t.name)).join(", ") })
        : i18n(target ? "LASTARC.RollOptionsNotFlanking" : "LASTARC.RollOptionsNoTarget");
      rows.push(`
        <div class="form-group">
          <label><input type="checkbox" name="flanking" ${defaultFlanking ? "checked" : ""}>
            ${i18n("LASTARC.RollOptionsFlanking", { bonus: signed(FLANK_BONUS) })}</label>
          <p class="hint">${flankLine}</p>
        </div>`);
    }

    for (const o of extraOptions) {
      if (o.type === "number") {
        rows.push(`
        <div class="form-group">
          <label>${escape(o.label)}</label>
          <input type="number" name="extra-${escape(o.key)}" value="${Number(o.value) || 0}" step="1"${o.min !== undefined ? ` min="${o.min}"` : ""}${o.max !== undefined ? ` max="${o.max}"` : ""}>
          ${o.hint ? `<p class="hint">${escape(o.hint)}</p>` : ""}
        </div>`);
        continue;
      }
      rows.push(`
        <div class="form-group">
          <label><input type="checkbox" name="extra-${escape(o.key)}" ${o.checked ? "checked" : ""}> ${escape(o.label)}</label>
          ${o.hint ? `<p class="hint">${escape(o.hint)}</p>` : ""}
        </div>`);
    }

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: i18n("LASTARC.RollOptionsTitle", { name: title }) },
      classes: ["last-arc-roll-options"],
      content: `<div class="last-arc-roll-options-body">${rows.join("")}</div>`,
      rejectClose: false,
      buttons: [
        {
          action: "roll",
          label: i18n("LASTARC.RollOptionsRoll"),
          icon: "fa-solid fa-dice-d20",
          default: true,
          callback: (event, button) => {
            const els = button.form.elements;
            return {
              situational: parseInt(els.situational?.value, 10) || 0,
              defensively: !!els.defensively?.checked && !grabbed,
              threatCount: Math.max(0, parseInt(els.threatCount?.value, 10) || 0),
              intoMelee: !!els.intoMelee?.checked,
              flanking: !!els.flanking?.checked,
              extra: Object.fromEntries(extraOptions.map(o => {
                const el = els[`extra-${o.key}`];
                if (o.type !== "number") return [o.key, !!el?.checked];
                const n = parseInt(el?.value, 10) || 0;
                return [o.key, Math.max(o.min ?? -Infinity, Math.min(o.max ?? Infinity, n))];
              }))
            };
          }
        },
        { action: "cancel", label: i18n("Cancel"), icon: "fa-solid fa-xmark" }
      ],
      // Live preview of the defensive penalty as the count/checkbox change.
      render: (event, dialog) => {
        const root = dialog?.element ?? event?.target?.element;
        const form = root?.querySelector("form") ?? root;
        const preview = form?.querySelector("[data-role='defensive-preview']");
        if (!preview) return;
        const update = () => {
          const count = Math.max(0, parseInt(form.querySelector("[name='threatCount']")?.value, 10) || 0);
          const on = !!form.querySelector("[name='defensively']")?.checked && !grabbed;
          if (count === 0) preview.textContent = i18n("LASTARC.RollOptionsNotThreatened");
          else if (on) preview.textContent = i18n("LASTARC.RollOptionsDefensivePreview", { penalty: signed(penaltyFor(count)) });
          else preview.textContent = i18n("LASTARC.RollOptionsProvokesPreview");
        };
        form.addEventListener("input", update);
        form.addEventListener("change", update);
        update();
      }
    });
    if (!result || result === "cancel") return null;
    choice = result;
  }

  // ----- Resolve into numbers and chat-card notes -----
  const notes = [];
  let modifier = 0;

  if (choice.situational) {
    modifier += choice.situational;
    notes.push(game.i18n.format("LASTARC.RollNoteSituational", { value: signed(choice.situational) }));
  }

  let appliedDefensive = 0;
  let provokes = false;
  // The note about casting defensively or provoking, so Surecast can swap it.
  let castNote = null;
  if (casting && choice.threatCount > 0) {
    const threats = threatsForCount(detected, choice.threatCount);
    const names = threats.map(t => t.name).filter(Boolean).map(escape).join(", ");
    if (choice.defensively) {
      appliedDefensive = defensivePenalty({ actor, kind, method, threats });
      modifier += appliedDefensive;
      castNote = game.i18n.format(kind === "spell" ? "LASTARC.RollNoteCastDefensively" : "LASTARC.RollNotePerformDefensively", {
        penalty: signed(appliedDefensive),
        count: choice.threatCount,
        names: names ? ` (${names})` : ""
      });
      notes.push(castNote);
    } else {
      provokes = true;
      castNote = game.i18n.format("LASTARC.RollNoteProvokes", {
        count: choice.threatCount,
        names: names ? ` (${names})` : ""
      });
      notes.push(castNote);
    }
  }

  let appliedIntoMelee = 0;
  if (kind === "attack" && isRanged && choice.intoMelee) {
    appliedIntoMelee = intoMeleeValue;
    modifier += appliedIntoMelee;
    notes.push(appliedIntoMelee
      ? game.i18n.format("LASTARC.RollNoteIntoMelee", { penalty: signed(appliedIntoMelee) })
      : game.i18n.localize("LASTARC.RollNoteIntoMeleePreciseShot"));
  }

  let appliedFlanking = 0;
  if (meleeAttack && choice.flanking) {
    appliedFlanking = FLANK_BONUS;
    modifier += appliedFlanking;
    const names = flankingAllies.map(t => escape(t.name)).join(", ");
    notes.push(game.i18n.format("LASTARC.RollNoteFlanking", { bonus: signed(appliedFlanking), names: names ? ` (${names})` : "" }));
  }

  // Zodiac System (Chapter 17 optional rule): the second d20 is rolled
  // by rollD20Contested; noted here so the chat card says why.
  const zodiac = zodiacRollMode(actor, singleTarget());
  if (zodiac) {
    notes.push(game.i18n.format(zodiac.mode === "higher" ? "LASTARC.RollNoteZodiacHigher" : "LASTARC.RollNoteZodiacLower", {
      relation: game.i18n.localize(zodiac.relation === "compatible" ? "LASTARC.ZodiacCompatible" : "LASTARC.ZodiacIncompatible"),
      side: game.i18n.localize(zodiac.ally ? "LASTARC.ZodiacAlly" : "LASTARC.ZodiacEnemy"),
      sign: escape(zodiac.sign)
    }));
  }

  return {
    modifier,
    situational: choice.situational,
    defensively: casting && choice.defensively,
    defensivePenalty: appliedDefensive,
    threatCount: choice.threatCount,
    intoMelee: appliedIntoMelee !== 0 || (kind === "attack" && isRanged && choice.intoMelee),
    intoMeleePenalty: appliedIntoMelee,
    flanking: appliedFlanking !== 0,
    flankingBonus: appliedFlanking,
    provokes,
    extra: choice.extra ?? {},
    notes,
    castNote
  };
}

/** Chat-card HTML for the notes getRollOptions returned. */
export function rollOptionNotesHtml(options) {
  return (options?.notes ?? []).map(n => `<div class="attack-note">${n}</div>`).join("");
}

