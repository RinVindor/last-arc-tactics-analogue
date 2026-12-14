/**
 * Advanced class talents that needed their own systems (Chapter 12):
 *
 *  - Galvanic, Gelid and Scorching Strike (the spells themselves): until
 *    the start of your next turn, melee weapon hits deal the reached
 *    tier's dice of the spell's element as a separate roll, which no
 *    melee damage talent changes. Only one runs at a time.
 *  - Battle Trance (Battlemage): a melee combo while one of those runs
 *    extends it to the end of your next turn, and Effusion with it.
 *  - Ironside (Berserker): once per encounter, as a reaction, damage and
 *    negative statuses are held and land at the end of your next turn
 *    (the hit that triggered it included); harmful effects already on
 *    them are paused until then.
 *  - Sacrosanctity (Bishop): statuses Cleanse removes can't come back on
 *    that creature until the start of the caster's next turn.
 *  - Necrotic Healing (Necromancer): heal buttons for undead and
 *    zombified creatures a healing white magick spell hits (zombify is
 *    ignored).
 *  - Banish and Control Summon (Battlemage): Banish unsummons the
 *    summoned creature it hits; once per encounter, Control Summon takes
 *    control of it instead.
 */

import { hasTalent, talentUsesSpent, spendTalentUse, setTalentState, talentState, talentStateData, TALENT_STATE_FLAG, tierHeals } from "./talents.mjs";
import { currentTurnKey } from "./counterattacks.mjs";
import { checkActionLimit } from "./action-limits.mjs";
import { isNamed } from "./item-keys.mjs";
import { LAST_ARC } from "./config.mjs";
import { actorsInPlay, isUndeadSummon } from "./talent-marks.mjs";
import { getCreatureCategoryItem } from "./creature-category.mjs";
import { runAsGM, registerGMOps, getActiveSummon } from "./summoning.mjs";
import { getActorToken } from "./threat.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

async function chat(actor, title, notes) {
  if (!notes.length) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${title ? `<strong>${escape(title)}</strong>` : ""}${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

function ownTurn(actor) {
  const c = game.combat?.combatant;
  return !!c && (c.actor === actor || c.actor?.id === actor?.id);
}

/* -------------------------------------------- */
/*  Strike spells and Battle Trance              */
/* -------------------------------------------- */

const STRIKE_SPELLS = /^(galvanic|gelid|scorching) strike$/i;
const STRIKE_KEY = "strikeSpell";

/** Whether this spell is Galvanic, Gelid or Scorching Strike. */
export function isStrikeSpell(spell) {
  return STRIKE_SPELLS.test(String(spell?.name ?? "").trim());
}

/** After casting a strike spell: its dice ride on melee hits until the start of your next turn. */
export async function startStrikeSpell(actor, spell, reachedTier) {
  if (!isStrikeSpell(spell) || !reachedTier?.damageFormula) return null;
  const damageType = spell.system.damage?.type || null;
  await setTalentState(actor, STRIKE_KEY, {
    name: spell.name, turns: 1,
    data: { spell: spell.name, formula: reachedTier.damageFormula, damageType }
  });
  const label = damageType ? game.i18n.localize(LAST_ARC.damageTypes[damageType] ?? damageType) : "";
  return chat(actor, spell.name, [i18n("LASTARC.StrikeSpellStart", { name: escape(actor.name), formula: reachedTier.damageFormula, type: label })]);
}

/** A melee weapon hit while a strike spell runs: its separate damage roll. */
export async function strikeSpellDamage(actor, target) {
  const data = talentStateData(actor, STRIKE_KEY);
  const targetActor = target?.actor ?? null;
  if (!data?.formula || !targetActor) return null;
  const { applyExplodingModifier, damageResultNotes } = await import("../dice/damage.mjs");
  const roll = await new Roll(applyExplodingModifier(data.formula)).evaluate();
  const result = await targetActor.applyDamage(roll.total, { damageType: data.damageType });
  const label = data.damageType ? game.i18n.localize(LAST_ARC.damageTypes[data.damageType] ?? data.damageType) : "";
  const { recordIncomingDamage } = await import("../dice/core.mjs");
  await recordIncomingDamage(actor, targetActor, result);
  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: [i18n("LASTARC.StrikeSpellDamage", { spell: escape(data.spell) }), ...damageResultNotes(targetActor, result, label)].join(" — ")
  });
}

/** Battle Trance: a melee combo while a strike spell runs extends it (and Effusion) to the end of your next turn. */
export async function battleTrance(actor) {
  if (!hasTalent(actor, "Battle Trance")) return null;
  const strike = talentState(actor, STRIKE_KEY);
  if (!strike) return null;
  const notes = [];
  for (const effect of [strike, talentState(actor, "effusion")].filter(Boolean)) {
    const data = effect.getFlag(SYS(), TALENT_STATE_FLAG);
    await effect.setFlag(SYS(), TALENT_STATE_FLAG, { ...data, turns: 1, untilEnd: true, ending: false });
    notes.push(i18n("LASTARC.TalentBattleTrance", { name: escape(actor.name), effect: escape(effect.name) }));
  }
  return chat(actor, "Battle Trance", notes);
}

/* -------------------------------------------- */
/*  Ironside                                     */
/* -------------------------------------------- */

const IRONSIDE_FLAG = "ironside";

/** Statuses Ironside holds back: the harmful ones, plus prone and grabbed. */
function harmfulStatus(statusId) {
  return LAST_ARC.statusImmunityIds.includes(statusId) || ["prone", "grabbed"].includes(statusId);
}

/** Whether Ironside is holding this actor's damage right now. */
export function ironsideHolding(actor) {
  return !!actor?.getFlag?.(SYS(), IRONSIDE_FLAG);
}

/** applyDamage while Ironside holds: note the damage for later (documents/actor.mjs). */
export async function holdIronsideDamage(actor, rawAmount, options) {
  const held = actor.getFlag(SYS(), IRONSIDE_FLAG);
  await actor.setFlag(SYS(), IRONSIDE_FLAG, { ...held, damage: [...(held.damage ?? []), { amount: rawAmount, options }] });
  await chat(actor, "Ironside", [i18n("LASTARC.TalentIronsideHeld", { name: escape(actor.name), amount: Math.round(rawAmount) })]);
  const hp = actor.system.resources.hp;
  return {
    rawAmount, damageReduction: 0, damageDealt: 0, hpBefore: hp.value, hpAfter: hp.value,
    tempBefore: hp.temp ?? 0, tempAfter: hp.temp ?? 0, absorbedByTemp: 0, beatsThreshold: false,
    gaugeShifted: false, lethalRisk: false, affinity: null, immune: true, held: true
  };
}

/** toggleStatusEffect while Ironside holds: a harmful status waits (documents/actor.mjs). */
export async function holdIronsideStatus(actor, statusId) {
  if (!harmfulStatus(statusId) || actor.statuses?.has(statusId)) return false;
  const held = actor.getFlag(SYS(), IRONSIDE_FLAG);
  if ((held.statuses ?? []).includes(statusId)) return true;
  await actor.setFlag(SYS(), IRONSIDE_FLAG, { ...held, statuses: [...(held.statuses ?? []), statusId] });
  const label = game.i18n.localize(CONFIG.statusEffects.find(e => e.id === statusId)?.name ?? statusId);
  await chat(actor, "Ironside", [i18n("LASTARC.TalentIronsideStatusHeld", { name: escape(actor.name), status: escape(label) })]);
  return true;
}

/**
 * The harmful effects on an actor Ironside pauses: harmful statuses,
 * poisons and diseases (recurring effects), and spell debuffs.
 */
function harmfulEffectsOn(actor) {
  return actor.effects.filter(e => {
    if (e.disabled) return false;
    const flags = e.flags?.[SYS()] ?? {};
    if (flags[TALENT_STATE_FLAG]) return false;
    if ([...(e.statuses ?? [])].some(harmfulStatus)) return true;
    if (flags.recurringEffect) return true;
    if (flags.spellEffect && (e.changes ?? []).some(c => Number(c.value) < 0)) return true;
    return false;
  });
}

/** Ironside's Use button: hold the hit just taken and everything else until the end of your next turn. */
async function useIronside(item) {
  const actor = item.actor;
  if (!game.combat?.started) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsCombat", { talent: item.name })); return null; }
  if (ironsideHolding(actor) || talentUsesSpent(actor, "ironside", "encounter") >= 1) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: item.name, name: actor.name }));
    return null;
  }
  if (!checkActionLimit(actor, "reaction")) return null;
  if (!(await actor.spendAction("reaction"))) return null;
  await spendTalentUse(actor, "ironside", "encounter");
  const held = { ownTurn: ownTurn(actor), damage: [], statuses: [] };
  const notes = [i18n("LASTARC.TalentIronside", { name: escape(actor.name) })];
  // The hit that prompted it: undo it now and hold it with the rest.
  const incoming = actor.getFlag(SYS(), "incomingAttack");
  const d = incoming?.damage;
  if (d && !d.undone && (!incoming.turnKey || incoming.turnKey === currentTurnKey())) {
    const { undoIncomingDamage } = await import("../dice/core.mjs");
    await undoIncomingDamage(actor, incoming);
    held.damage.push({ amount: d.raw || d.dealt || 0, options: { damageType: incoming.damageType ?? null, ranged: !!incoming.ranged, ignoreDR: !d.raw } });
    notes.push(i18n("LASTARC.TalentIronsideUndo", { name: escape(actor.name), dealt: d.dealt ?? 0 }));
  }
  // Harmful effects already on them are paused too, until Ironside ends.
  held.paused = harmfulEffectsOn(actor).map(e => e.id);
  if (held.paused.length) {
    await actor.updateEmbeddedDocuments("ActiveEffect", held.paused.map(_id => ({ _id, disabled: true })));
    notes.push(i18n("LASTARC.TalentIronsidePaused", { name: escape(actor.name), count: held.paused.length }));
  }
  await actor.setFlag(SYS(), IRONSIDE_FLAG, held);
  return chat(actor, item.name, notes);
}

/** End of the actor's turn (GM side): what Ironside held lands, once its next turn is over. */
export async function endOfTurnIronside(actor, { force = false } = {}) {
  const held = actor?.getFlag(SYS(), IRONSIDE_FLAG);
  if (!held) return;
  if (held.ownTurn && !force) { await actor.setFlag(SYS(), IRONSIDE_FLAG, { ...held, ownTurn: false }); return; }
  await actor.unsetFlag(SYS(), IRONSIDE_FLAG);
  const notes = [i18n("LASTARC.TalentIronsideEnds", { name: escape(actor.name) })];
  // The paused effects that are still there take hold again.
  const paused = (held.paused ?? []).filter(id => actor.effects.get(id));
  if (paused.length) await actor.updateEmbeddedDocuments("ActiveEffect", paused.map(_id => ({ _id, disabled: false })));
  for (const { amount, options } of held.damage ?? []) {
    const result = await actor.applyDamage(amount, options ?? {});
    notes.push(i18n("LASTARC.TalentIronsideDamage", { name: escape(actor.name), dealt: result?.damageDealt ?? 0 }));
  }
  for (const id of held.statuses ?? []) await actor.toggleStatusEffect(id, { active: true });
  if (held.statuses?.length) notes.push(i18n("LASTARC.TalentIronsideStatuses", { name: escape(actor.name), count: held.statuses.length }));
  await chat(actor, "Ironside", notes);
}

/* -------------------------------------------- */
/*  Sacrosanctity                                */
/* -------------------------------------------- */

const SACRO_FLAG = "sacrosanctity";

/** Cleanse removed these statuses from `target`: Sacrosanctity keeps them off (spell-conditions.mjs). */
export async function sacrosanctity(caster, spell, target, removed) {
  if (!removed.length || !isNamed(spell, "Cleanse") || !hasTalent(caster, "Sacrosanctity") || !game.combat?.started) return null;
  const current = target.getFlag(SYS(), SACRO_FLAG);
  const statuses = [...new Set([...(current?.casterUuid === caster.uuid ? current.statuses : []), ...removed])];
  await target.setFlag(SYS(), SACRO_FLAG, { casterUuid: caster.uuid, statuses });
  return i18n("LASTARC.TalentSacrosanctity", { name: escape(target.name), count: removed.length });
}

/** Whether Sacrosanctity keeps this status off the actor (helpers/status-immunity.mjs). */
export function sacrosanctityBlocks(actor, statusId) {
  const flag = actor?.getFlag?.(SYS(), SACRO_FLAG);
  return !!flag && (flag.statuses ?? []).includes(statusId === "disease" ? "diseased" : statusId);
}

/** Start of the caster's turn, or the combat's end: the immunities it gave end. */
export async function endSacrosanctity(caster, { all = false } = {}) {
  for (const a of actorsInPlay()) {
    const flag = a.getFlag(SYS(), SACRO_FLAG);
    if (flag && (all || flag.casterUuid === caster?.uuid)) await a.unsetFlag(SYS(), SACRO_FLAG);
  }
}

/* -------------------------------------------- */
/*  Necrotic Healing                             */
/* -------------------------------------------- */

const NECROTIC_FLAG = "necroticHealing";

function isUndead(actor) {
  return getCreatureCategoryItem(actor)?.system?.category === "undead" || isUndeadSummon(actor);
}

/**
 * After a healing white magick spell (dice/spells.mjs): a card with heal
 * buttons for each undead or zombified creature it hit.
 */
export async function offerNecroticHealing(caster, spell, reachedTier, hits, total) {
  if (spell?.system?.school !== "white" || !tierHeals(reachedTier) || !hasTalent(caster, "Necrotic Healing")) return null;
  const targets = hits.map(h => h.targetActor).filter(a => a && (isUndead(a) || a.statuses?.has("zombified")));
  if (!targets.length || !(total > 0)) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    content: `<div class="last-arc-attack"><strong>Necrotic Healing</strong><div class="attack-note">${
      i18n("LASTARC.TalentNecroticHealingOffer", { spell: escape(spell.name), hp: total })}</div></div>`,
    flags: { [SYS()]: { [NECROTIC_FLAG]: { casterUuid: caster.uuid, amount: total, targets: targets.map(a => a.uuid), done: [] } } }
  });
}

async function necroticHeal(message, targetUuid) {
  const data = message.getFlag(SYS(), NECROTIC_FLAG);
  const target = fromUuidSync(targetUuid);
  if (!data || !target || data.done.includes(targetUuid)) return;
  const result = await target.applyHealing(data.amount, { ignoreZombify: true });
  if (message.isOwner) await message.setFlag(SYS(), NECROTIC_FLAG, { ...data, done: [...data.done, targetUuid] });
  const caster = fromUuidSync(data.casterUuid);
  await chat(caster, "Necrotic Healing", [i18n("LASTARC.TalentNecroticHealingDone", { name: escape(target.name), hp: result?.hpHealed ?? 0 })]);
}

/* -------------------------------------------- */
/*  Banish and Control Summon                    */
/* -------------------------------------------- */

/** The summoner of a summoned creature, and whether it is their main summon. */
function summonInfo(targetActor) {
  const info = targetActor?.getFlag(SYS(), "summoned");
  const summoner = info?.summonerUuid ? fromUuidSync(info.summonerUuid) : null;
  if (!summoner) return null;
  const active = getActiveSummon(summoner);
  const main = !!active && (active.actorId === targetActor.id || active.actorId === targetActor.baseActor?.id);
  const minion = (summoner.getFlag(SYS(), "minions") ?? []).find(m => m.actorId === targetActor.id || m.actorId === targetActor.baseActor?.id) ?? null;
  return { summoner, main, minion };
}

/** Who controls this summon instead of its summoner (Control Summon), if anyone. */
export function summonControlledBy(summonActor) {
  const flag = summonActor?.getFlag?.(SYS(), "controlledBy");
  return flag?.casterUuid ? fromUuidSync(flag.casterUuid) : null;
}

/** Whether the summoner's own summon was taken from them (helpers/summoning.mjs). */
export function summonTakenFrom(summoner) {
  const active = getActiveSummon(summoner);
  const actor = active ? game.actors?.get(active.actorId) : null;
  return actor ? summonControlledBy(actor) : null;
}

/** After Banish hits (dice/spells.mjs): unsummon each summoned target, or take control of one. */
export async function afterBanish(caster, spell, hits) {
  if (!isNamed(spell, "Banish")) return;
  for (const { targetActor } of hits) {
    const info = summonInfo(targetActor);
    if (!info || info.summoner === caster) continue;
    let control = false;
    if (info.main && !summonControlledBy(targetActor) && hasTalent(caster, "Control Summon")
        && talentUsesSpent(caster, "controlSummon", "encounter") < 1) {
      control = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Control Summon" },
        content: `<p>${escape(i18n("LASTARC.TalentControlSummonPrompt", { name: targetActor.name }))}</p>`
      }).catch(() => false);
    }
    if (control) await spendTalentUse(caster, "controlSummon", "encounter");
    await runAsGM("banishSummon", {
      summonerUuid: caster.uuid, targetSummonerUuid: info.summoner.uuid,
      minionActorId: info.main ? null : (info.minion?.actorId ?? null), control
    });
  }
}

/** GM side: Banish and Control Summon. */
const ADVANCED_GM_OPS = {
  async banishSummon({ summonerUuid, targetSummonerUuid, minionActorId = null, control = false }) {
    const caster = await fromUuid(summonerUuid);
    const summoner = await fromUuid(targetSummonerUuid);
    if (!caster || !summoner) return false;
    if (minionActorId) return runAsGM("dismissMinion", { summonerUuid: summoner.uuid, actorId: minionActorId });
    const active = getActiveSummon(summoner);
    if (!active) return false;
    if (!control) {
      return runAsGM("dismiss", { summonerUuid: summoner.uuid, reason: "banish" });
    }
    // Control Summon: your own summon goes first.
    if (getActiveSummon(caster)) await runAsGM("dismiss", { summonerUuid: caster.uuid, reason: "manual" });
    const summon = game.actors.get(active.actorId);
    if (!summon) return false;
    const ownership = foundry.utils.deepClone(caster.ownership ?? {});
    ownership.default = Math.min(ownership.default ?? 0, CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED);
    await summon.update({ ownership, [`flags.${SYS()}.controlledBy`]: { casterUuid: caster.uuid } });
    const disposition = getActorToken(caster)?.document?.disposition;
    if (disposition !== undefined) {
      for (const scene of game.scenes) {
        const updates = scene.tokens.filter(tk => tk.actorId === summon.id).map(tk => ({ _id: tk.id, disposition }));
        if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
      }
    }
    const pet = caster.getFlag(SYS(), "pet");
    await chat(caster, "Control Summon", [
      i18n("LASTARC.TalentControlSummon", { name: escape(caster.name), summon: escape(active.name), summoner: escape(summoner.name) }),
      ...(pet ? [i18n("LASTARC.TalentControlSummonPet", { pet: escape(pet.name) })] : [])
    ]);
    return true;
  }
};

/* -------------------------------------------- */
/*  Use buttons and hooks                        */
/* -------------------------------------------- */

export const ADVANCED_TALENT_USES = {
  "Ironside": useIronside
};

export function registerAdvancedTalentHooks() {
  registerGMOps(ADVANCED_GM_OPS);
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYS(), NECROTIC_FLAG);
    if (!data) return;
    const caster = fromUuidSync(data.casterUuid);
    if (!caster?.isOwner) return;
    const content = html.querySelector?.(".message-content") ?? html;
    for (const uuid of data.targets) {
      if (data.done.includes(uuid)) continue;
      const target = fromUuidSync(uuid);
      if (!target) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button";
      button.textContent = i18n("LASTARC.TalentNecroticHealingButton", { name: target.name, hp: data.amount });
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await necroticHeal(message, uuid);
      });
      content?.appendChild?.(button);
    }
  });
}
