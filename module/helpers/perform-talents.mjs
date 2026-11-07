/**
 * Talent automation, batch 3b: performance add-ons.
 *
 *  - Medley / Maestro (Bard, Troubadour): a Use button; an all-out action
 *    playing up to 3 bardic performances on one Perform Instrument check,
 *    at -5 for two and -10 for three (-2 and -5 with Maestro). Each one
 *    resolves on that same roll.
 *  - Tenuto / Nightingale (Bard, Troubadour): a Use button; a minor
 *    action (free with a Nightingale use, once per encounter for each
 *    copy) adding 1 turn to the next Perform Instrument performance this
 *    turn. Durations are kept by the table, so it's a note on that card.
 *  - Finale (Troubadour): ticked on a Perform Instrument check, once per
 *    encounter for each copy; the performance's damage or MP drain is
 *    doubled (other effects by the table), and it can't be played again
 *    this encounter. Not offered for performances whose check replaces a
 *    creature's Defence.
 *  - Battle Voice (Troubadour): ticked on a Perform Instrument check,
 *    once per encounter for each copy; no penalties apply to it.
 *  - Magnum Opus (Troubadour): a natural 19-20 on a Perform Instrument
 *    check gives a temporary hero point, used first, for the encounter.
 *  - Prayer (Bishop): allies an oratory performance affects gain your
 *    Bishop level in temporary HP until the start of your next turn.
 *  - Divine Intervention (Bishop): allies an oratory performance affects
 *    carry a mark for the encounter (performance durations aren't
 *    tracked); dropping to 0 HP, each may take a free second wind, once
 *    per day.
 */

import { hasTalent, countTalent, talentUsesSpent, spendTalentUse } from "./talents.mjs";
import { classLevelOf } from "./gear-rules.mjs";
import { currentTurnKey } from "./counterattacks.mjs";
import { onTarget, placeMark, marksOn, actorsInPlay, sameSide, chat, confirmPrompt, spendAction, MARK_FLAG } from "./talent-marks.mjs";
import { rollPerformanceUse } from "../dice.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const FINALE_FLAG = "finaleUsed";
const PRAYER_FLAG = "prayerTempHp";

const usesLeft = (actor, talent, key) => Math.max(0, countTalent(actor, talent) - talentUsesSpent(actor, key, "encounter"));

/** Whether this performance's check stands in for a creature's Defence (Finale has no effect then). */
function replacesDefence(performance) {
  const text = `${performance.system.description ?? ""} ${performance.system.special ?? ""}`;
  return /in place of (?:a|the|their|its|your)?\s*(?:creature.s|target.s|ally.s)?\s*(?:ref|fort|will|defence)/i.test(text);
}

/** Extra checkboxes on a Perform Instrument check's Roll Options. */
export function performOptions(actor, performance) {
  if (performance.system.method !== "instrument") return [];
  const options = [];
  const finale = usesLeft(actor, "Finale", "finale");
  if (finale && !replacesDefence(performance)) options.push({ key: "finale", label: i18n("LASTARC.TalentFinaleOption", { left: finale }), hint: i18n("LASTARC.TalentFinaleHint") });
  const voice = usesLeft(actor, "Battle Voice", "battleVoice");
  if (voice) options.push({ key: "battleVoice", label: i18n("LASTARC.TalentBattleVoiceOption", { left: voice }) });
  return options;
}

/** Spend the ticked Finale / Battle Voice uses. @returns {Promise<{finale: boolean, battleVoice: boolean, notes: string[]}>} */
export async function spendPerformOptions(actor, performance, extra) {
  const out = { finale: false, battleVoice: false, notes: [] };
  if (extra.finale && usesLeft(actor, "Finale", "finale")) {
    await spendTalentUse(actor, "finale", "encounter");
    const combatId = game.combat?.started ? game.combat.id : null;
    if (combatId) {
      const used = actor.getFlag(SYS(), FINALE_FLAG);
      const names = used?.combatId === combatId ? [...(used.names ?? [])] : [];
      await actor.setFlag(SYS(), FINALE_FLAG, { combatId, names: [...names, performance.name] });
    }
    out.finale = true;
    out.notes.push(i18n("LASTARC.TalentFinaleNote"));
  }
  if (extra.battleVoice && usesLeft(actor, "Battle Voice", "battleVoice")) {
    await spendTalentUse(actor, "battleVoice", "encounter");
    out.battleVoice = true;
    out.notes.push(i18n("LASTARC.TalentBattleVoiceNote"));
  }
  return out;
}

/** Finale: "you may not perform the same bardic performance(s) again for the duration of the encounter." */
export function finaleBlocked(actor, performance) {
  const used = actor.getFlag(SYS(), FINALE_FLAG);
  if (!used || !game.combat?.started || used.combatId !== game.combat.id) return null;
  return (used.names ?? []).includes(performance.name) ? i18n("LASTARC.TalentFinaleBlocked", { name: actor.name, performance: performance.name }) : null;
}

/** Tenuto: the next Perform Instrument performance this turn lasts 1 turn longer. */
export function tenutoNote(actor, method) {
  const flag = actor.getFlag(SYS(), "tenuto");
  if (!flag || method !== "instrument") return null;
  if (flag !== (currentTurnKey() ?? "none")) return null;
  actor.unsetFlag(SYS(), "tenuto");
  return i18n("LASTARC.TalentTenutoNote");
}

/** Allies a performance affected: the targets it reached, on the performer's side. */
function affectedAllies(actor, entries) {
  return entries.filter(e => e.outcome === "hit" && e.targetActor && e.targetActor !== actor && sameSide(actor, e.targetActor)).map(e => e.targetActor);
}

/** After a performance resolves: Magnum Opus, Prayer, Divine Intervention. */
export async function afterPerformResolved(actor, performance, { roll, entries = [], presetRoll = false } = {}) {
  const notes = [];
  const method = performance.system.method;
  if (method === "instrument" && !presetRoll && hasTalent(actor, "Magnum Opus") && (roll?.dice?.[0]?.total ?? 0) >= 19) {
    await actor.setFlag(SYS(), "tempHeroPoints", (Number(actor.getFlag(SYS(), "tempHeroPoints")) || 0) + 1);
    notes.push(i18n("LASTARC.TalentMagnumOpus", { name: actor.name }));
  }
  if (method !== "oratory") return notes;
  const allies = affectedAllies(actor, entries);
  if (hasTalent(actor, "Prayer")) {
    const amount = classLevelOf(actor, "Bishop");
    for (const ally of allies) {
      const before = ally.system.resources?.hp?.temp ?? 0;
      if (amount <= before) continue;
      await onTarget(actor, ally, { actorUpdate: {
        "system.resources.hp.temp": amount,
        [`flags.${SYS()}.${PRAYER_FLAG}`]: { amount: amount - before, sourceUuid: actor.uuid }
      } });
      notes.push(i18n("LASTARC.TalentTempHp", { talent: "Prayer", name: ally.name, amount }));
    }
  }
  if (hasTalent(actor, "Divine Intervention")) {
    for (const ally of allies) await placeMark(actor, ally, "divineIntervention", { name: `Divine Intervention (${actor.name})` });
    if (allies.length) notes.push(i18n("LASTARC.TalentDivineInterventionMarked", { names: allies.map(a => a.name).join(", ") }));
  }
  return notes;
}

/** Start of the performer's turn (GM side): Prayer's temporary HP runs out. */
export async function expirePrayer(source) {
  for (const actor of actorsInPlay()) {
    const grant = actor.getFlag(SYS(), PRAYER_FLAG);
    if (!grant || grant.sourceUuid !== source.uuid) continue;
    const temp = actor.system.resources?.hp?.temp ?? 0;
    await actor.update({ "system.resources.hp.temp": Math.max(0, temp - (Number(grant.amount) || 0)) });
    await actor.unsetFlag(SYS(), PRAYER_FLAG);
  }
}

/**
 * Divine Intervention: an ally under the Bishop's oratory dropped to 0 HP.
 * Asked on its owner's client (or the GM's); a free second wind heals it.
 */
export async function divineIntervention(actor, changed) {
  const hpNow = foundry.utils.getProperty(changed, "system.resources.hp.value");
  if (hpNow !== 0) return;
  const mark = marksOn(actor, "divineIntervention").find(e => {
    const src = fromUuidSync(e.getFlag(SYS(), MARK_FLAG)?.sourceUuid);
    return src && hasTalent(src, "Divine Intervention");
  });
  if (!mark) return;
  const asker = game.users.find(u => u.active && !u.isGM && actor.testUserPermission(u, "OWNER")) ?? game.users.activeGM;
  if (asker?.id !== game.user.id) return;
  if (talentUsesSpent(actor, "divineIntervention", "day") >= 1) return;
  if (!(await confirmPrompt("Divine Intervention", i18n("LASTARC.TalentDivineInterventionPrompt", { name: actor.name })))) return;
  await spendTalentUse(actor, "divineIntervention", "day");
  const hp = actor.system.resources.hp;
  const amount = Math.max(actor.system.attributes?.vit?.value ?? 0, Math.floor((hp.max ?? 0) / 4)) + (actor.system.secondWind?.bonusHp ?? 0);
  const result = await actor.applyHealing(amount);
  await chat(actor, "Divine Intervention", [i18n("LASTARC.TalentDivineIntervention", { name: actor.name, hp: result?.hpHealed ?? amount })]);
}

/* -------------------------------------------- */
/*  Use buttons                                  */
/* -------------------------------------------- */

async function useMedley(item) {
  const actor = item.actor;
  const perfs = actor.items.filter(i => i.type === "performance" && i.system.method === "instrument");
  if (perfs.length < 2) { ui.notifications?.warn(i18n("LASTARC.TalentMedleyNeedsTwo", { name: actor.name })); return null; }
  const boxes = perfs.map(p => `<label class="checkbox"><input type="checkbox" name="p-${p.id}"> ${escape(p.name)}</label>`).join("<br>");
  let picked;
  try {
    picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Medley" }, content: `<p>${i18n("LASTARC.TalentMedleyPick")}</p>${boxes}`,
      ok: { label: i18n("LASTARC.RollOptionsRoll"), callback: (evt, button) => perfs.filter(p => button.form.elements[`p-${p.id}`]?.checked) }
    });
  } catch (err) { return null; }
  if (!picked) return null;
  if (picked.length < 2 || picked.length > 3) { ui.notifications?.warn(i18n("LASTARC.TalentMedleyCount")); return null; }
  const maestro = hasTalent(actor, "Maestro");
  const penalty = picked.length === 2 ? (maestro ? -2 : -5) : (maestro ? -5 : -10);
  const note = i18n("LASTARC.TalentMedleyNote", { count: picked.length, penalty, names: picked.map(p => p.name).join(", ") });
  const roll = await rollPerformanceUse(picked[0], { actionOverride: "allOut", extraModifier: penalty, extraNote: note });
  if (!roll) return null;
  for (const p of picked.slice(1)) await rollPerformanceUse(p, { presetRoll: roll, actionOverride: "none", skipDialog: true, extraNote: note });
  return roll;
}

async function useTenuto(item) {
  const actor = item.actor;
  const free = usesLeft(actor, "Nightingale", "nightingale");
  let how = "minor";
  if (free) {
    try {
      how = await foundry.applications.api.DialogV2.wait({
        window: { title: "Tenuto" }, content: `<p>${i18n("LASTARC.TalentTenutoHow", { left: free })}</p>`, rejectClose: false,
        buttons: [{ action: "free", label: i18n("LASTARC.TalentTenutoFree"), default: true }, { action: "minor", label: i18n("LASTARC.TalentTenutoMinor") }]
      });
    } catch (err) { return null; }
    if (!how) return null;
  }
  if (how === "free") await spendTalentUse(actor, "nightingale", "encounter");
  else if (!(await spendAction(actor, "Tenuto", "minor"))) return null;
  await actor.setFlag(SYS(), "tenuto", currentTurnKey() ?? "none");
  return chat(actor, "Tenuto", [i18n(how === "free" ? "LASTARC.TalentTenutoReadyFree" : "LASTARC.TalentTenutoReady", { name: actor.name })]);
}

export const PERFORM_TALENT_USES = {
  "Medley": useMedley,
  "Tenuto": useTenuto
};
