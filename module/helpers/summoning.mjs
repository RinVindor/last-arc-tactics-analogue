import { LAST_ARC } from "./config.mjs";
import {
  AEONS, AEON_STATUS_IMMUNITIES, AEON_OTHER_IMMUNITIES, AEON_FALLBACK_SIZES, AEON_SPELL_ALIASES,
  getAeonStats, collectByLevel, aeonKeyForIdol, ultimateDiceForLevel, astralConduitUses,
  aeonDurationTurns, aeonMpCost, maxCompanionLevel
} from "./aeons.mjs";
import { getCreatureCategoryItem } from "./creature-category.mjs";
import { buildRecurringEffectData, applyRecurringEffect } from "./recurring-effects.mjs";
import { rollD20Contested, postD20Roll, rollExplodingDamage } from "../dice.mjs";
import { pickPlacement } from "./placement.mjs";
import { playEffectAt, footprintCenter } from "./animations.mjs";

/**
 * Summoning (Rules Cyclopedia): Summon Elemental (Conjurer talent, p.43),
 * Summon Wild (Animist, with the Druid's Call of the Wild) and Summon
 * Darkness (Occultist), which all work the same way with a different
 * pool of creatures,
 * Summon Aeon / Astral Conduit (Summoner, p.210), the Evoker talents that
 * change how a summon is commanded (Astral Rush I/II, p.210-211), Aeon
 * idols and shared rules (Chapter 13, p.218), and Companions and Summons
 * (Chapter 16, p.277).
 *
 * State lives in flags so it survives reloads and needs no schema change:
 *  - summoner.flags[sys].summon       the one active summon (or absent)
 *      { kind: "aeon"|"elemental", aeonKey?, actorId, name, sceneId,
 *        tokenIds: [], turnsRemaining: number|null, classLevel? }
 *  - summoner.flags[sys].summonDaily  daily usage, cleared by a full rest
 *      { aeons: { <aeonKey>: count }, conduitUsed, astralFlowUsed }
 *  - summoned actor.flags[sys].summoned
 *      { kind, summonerUuid, aeonKey?, classLevel?, attack? }
 *
 * The summoned creature is always its own temporary world Actor with a
 * linked token (an Aeon is built fresh at the summoner's current class
 * level; a non-Aeon elemental is a copy of the chosen bestiary Actor),
 * so damage, the Break Gauge, and "destroyed, leaving no corpse" all
 * work on one document, and unsummoning simply deletes it. Call of the
 * Wild's three beasts are unlinked tokens of one Actor, so each has its
 * own HP.
 *
 * The player picks where the summon appears on the map (helpers/
 * placement.mjs: within 4 squares and line of sight, unoccupied), and a
 * JB2A effect plays there through Sequencer when both are installed
 * (helpers/animations.mjs).
 *
 * Creating Actors and Tokens needs GM permission, so those steps are
 * relayed to the active GM's client over the system socket when a
 * player summons (see runAsGM / handleSocketMessage). Everything the
 * summoner owns (their MP, action economy, daily counters) is spent on
 * the player's own client first.
 */

const SYS = () => game.system.id;
const SOCKET = () => `system.${game.system.id}`;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

const SUMMONS_FOLDER_NAME = "Summons";

/* -------------------------------------------- */
/*  Queries                                      */
/* -------------------------------------------- */

export function getActiveSummon(actor) {
  return actor?.getFlag(SYS(), "summon") ?? null;
}

export function getSummonDaily(actor) {
  const daily = actor?.getFlag(SYS(), "summonDaily") ?? {};
  return { aeons: daily.aeons ?? {}, conduitUsed: daily.conduitUsed ?? 0, astralFlowUsed: !!daily.astralFlowUsed };
}

/** The summoner's Summoner advanced-class level (0 if none). */
export function getSummonerClassLevel(actor) {
  const cls = actor?.items.find(i => i.type === "advancedClass" && i.name === "Summoner");
  return cls ? (cls.system.level ?? 1) : 0;
}

function hasTalent(actor, name) {
  return !!actor?.items.some(i => i.type === "talent" && i.name === name);
}

/** Idol items on the actor, keyed by the Aeon they unlock. */
export function getIdols(actor) {
  const idols = {};
  for (const item of actor?.items ?? []) {
    const key = aeonKeyForIdol(item);
    if (key && !idols[key]) idols[key] = item;
  }
  return idols;
}

/**
 * Everything the character sheet needs for its Summoning panel, or null
 * when this actor can't summon at all (no Summon Elemental talent and no
 * Summoner class).
 */
export function getSummoningContext(actor) {
  const classLevel = getSummonerClassLevel(actor);
  const canSummonElemental = hasTalent(actor, "Summon Elemental");
  const creatureModes = Object.keys(CREATURE_SUMMONS).filter(mode => hasTalent(actor, CREATURE_SUMMONS[mode].talent));
  const active = getActiveSummon(actor);
  if (!classLevel && !creatureModes.length && !active) return null;

  const daily = getSummonDaily(actor);
  const conduitMax = astralConduitUses(classLevel);
  const idols = getIdols(actor);

  return {
    classLevel,
    canSummonAeon: classLevel > 0,
    canSummonElemental,
    creatureModes: creatureModes.map(mode => ({ mode, label: t(CREATURE_SUMMONS[mode].label) })),
    aeonMpCost: aeonMpCost(classLevel),
    durationTurns: aeonDurationTurns(actor),
    conduitMax,
    conduitRemaining: Math.max(0, conduitMax - daily.conduitUsed),
    hasAstralFlow: hasTalent(actor, "Astral Flow"),
    astralFlowUsed: daily.astralFlowUsed,
    commandCost: commandCostFor(actor),
    commandCostLabel: t(LAST_ARC.actionCategories[commandCostFor(actor)] ?? commandCostFor(actor)),
    aeons: Object.entries(idols).map(([key]) => ({
      key,
      name: AEONS[key].name,
      usedToday: (daily.aeons[key] ?? 0) > 0
    })),
    active: active ? {
      ...active,
      final: active.turnsRemaining === 0,
      hasDuration: active.turnsRemaining !== null && active.turnsRemaining !== undefined
    } : null
  };
}

/** Command cost (Companions p.277; Astral Rush I/II p.210-211). */
function commandCostFor(actor) {
  if (hasTalent(actor, "Astral Rush II")) return "minor";
  if (hasTalent(actor, "Astral Rush I")) return "secondary";
  return "primary";
}

/* -------------------------------------------- */
/*  Shared pre-checks and costs                  */
/* -------------------------------------------- */

function summonBlockedReason(actor) {
  if (actor.statuses?.has("silenced")) return t("LASTARC.SummonSilenced", { name: actor.name });
  if (getActiveSummon(actor)) return t("LASTARC.SummonAlreadyActive", { name: actor.name, summon: getActiveSummon(actor).name });
  return null;
}

/** The summoner's TokenDocument on the viewed scene (linked or not), if any. */
function summonerToken(actor) {
  const docs = actor.getActiveTokens(false, true);
  return docs.find(d => d.parent?.id === canvas.scene?.id) ?? docs[0] ?? null;
}

async function chat(actor, html) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${html}</div>`
  });
}

/* -------------------------------------------- */
/*  Summon Aeon                                  */
/* -------------------------------------------- */

/**
 * Summon an Aeon (Summon Aeon p.210 + Chapter 13 p.218). Pass an aeonKey
 * to skip the picker dialog.
 * @param {Actor} actor  The summoner.
 * @param {string} [aeonKey]
 */
export async function summonAeon(actor, aeonKey = null) {
  if (!actor) return null;
  const classLevel = getSummonerClassLevel(actor);
  if (!classLevel) {
    ui.notifications?.warn(t("LASTARC.SummonNotSummoner", { name: actor.name }));
    return null;
  }
  const blocked = summonBlockedReason(actor);
  if (blocked) { ui.notifications?.warn(blocked); return null; }

  const idols = getIdols(actor);
  if (!Object.keys(idols).length) {
    ui.notifications?.warn(t("LASTARC.SummonNoIdols", { name: actor.name }));
    return null;
  }

  const daily = getSummonDaily(actor);
  const conduitRemaining = Math.max(0, astralConduitUses(classLevel) - daily.conduitUsed);
  const cost = aeonMpCost(classLevel);
  const canAstralFlow = hasTalent(actor, "Astral Flow") && !daily.astralFlowUsed;

  let useAstralFlow = false;
  // Skip the picker when the sheet already named an Aeon, unless there's
  // an Astral Flow choice to offer.
  if (!aeonKey || !idols[aeonKey] || canAstralFlow) {
    const picked = await pickAeonDialog(actor, { idols, daily, conduitRemaining, cost, canAstralFlow, classLevel, preselect: aeonKey });
    if (!picked) return null;
    aeonKey = picked.aeonKey;
    useAstralFlow = picked.useAstralFlow;
  }
  const aeon = AEONS[aeonKey];

  // Each Aeon once per day; Astral Conduit adds extra summons of any Aeon.
  const baseUsed = (daily.aeons[aeonKey] ?? 0) > 0;
  if (baseUsed && conduitRemaining <= 0) {
    ui.notifications?.warn(t("LASTARC.SummonAeonUsedToday", { name: actor.name, aeon: aeon.name }));
    return null;
  }

  const mpCost = useAstralFlow ? 0 : cost;
  const mp = actor.system.resources.mp;
  if (mpCost > mp.value) {
    await chat(actor, `<div class="attack-outcome outcome-miss">${t("LASTARC.NotEnoughMana", { name: aeon.name, cost: mpCost, current: mp.value })}</div>`);
    return null;
  }

  const econ = actor.system.actionEconomy ?? {};
  if (econ.primaryUsed || econ.secondaryUsed || econ.minorUsed) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.SummonAeon"), category: t(LAST_ARC.actionCategories.allOut) }));
    return null;
  }

  // Where it appears (the first of a multi-Aeon summon; the rest beside it).
  const token = summonerToken(actor);
  const scale = LAST_ARC.sizeTokenScale[aeon.size] ?? { width: 1, height: 1 };
  const width = Math.max(1, Math.round(scale.width)), height = Math.max(1, Math.round(scale.height));
  const position = await choosePosition(token, { width, height, label: aeon.name });
  if (position === undefined) return null;

  const spent = await actor.spendAction("allOut");
  if (!spent) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.SummonAeon"), category: t(LAST_ARC.actionCategories.allOut) }));
    return null;
  }

  const newDaily = foundry.utils.deepClone(daily);
  newDaily.aeons[aeonKey] = (newDaily.aeons[aeonKey] ?? 0) + 1;
  if (baseUsed) newDaily.conduitUsed += 1;
  if (useAstralFlow) newDaily.astralFlowUsed = true;
  await actor.update({
    "system.resources.mp.value": mp.value - mpCost,
    [`flags.${SYS()}.summonDaily`]: newDaily
  });

  if (position) await playEffectAt("aeon", footprintCenter(position.x, position.y, width, height), { squares: Math.max(width, height), wait: 900 });
  const result = await runAsGM("materializeAeon", {
    summonerUuid: actor.uuid,
    aeonKey,
    classLevel,
    characterLevel: actor.system.details.level,
    turns: aeonDurationTurns(actor),
    sceneId: token?.parent?.id ?? canvas.scene?.id ?? null,
    tokenId: token?.id ?? null,
    position
  });

  const notes = [];
  notes.push(t("LASTARC.SummonAeonCard", { name: actor.name, aeon: aeon.name, title: aeon.title, level: classLevel }));
  notes.push(useAstralFlow ? t("LASTARC.SummonAstralFlowUsed") : t("LASTARC.SummonMpSpent", { cost: mpCost }));
  if (baseUsed) notes.push(t("LASTARC.SummonConduitUsed", { remaining: conduitRemaining - 1 }));
  notes.push(t("LASTARC.SummonDuration", { turns: aeonDurationTurns(actor) }));
  if (result?.missing?.length) notes.push(t("LASTARC.SummonMissingItems", { list: result.missing.join(", ") }));
  if (result?.placed === false) notes.push(t("LASTARC.SummonNotPlaced"));
  await chat(actor, `<strong>${t("LASTARC.SummonAeon")}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}`);
  return result;
}

async function pickAeonDialog(actor, { idols, daily, conduitRemaining, cost, canAstralFlow, classLevel, preselect = null }) {
  const options = Object.keys(idols).map(key => {
    const aeon = AEONS[key];
    const used = (daily.aeons[key] ?? 0) > 0;
    const disabled = used && conduitRemaining <= 0;
    const suffix = used ? ` — ${t("LASTARC.SummonUsesConduit")}` : "";
    return `<option value="${key}" ${disabled ? "disabled" : ""} ${key === preselect ? "selected" : ""}>${aeon.name} (${aeon.title})${suffix}</option>`;
  }).join("");

  const content = `
    <div class="form-group"><label>${t("LASTARC.SummonPickAeon")}</label>
      <select name="aeonKey">${options}</select></div>
    <p class="hint">${t("LASTARC.SummonAeonDialogHint", { cost, level: classLevel, turns: aeonDurationTurns(actor), conduit: conduitRemaining })}</p>
    ${canAstralFlow ? `<div class="form-group"><label><input type="checkbox" name="astralFlow"> ${t("LASTARC.SummonUseAstralFlow")}</label></div>` : ""}`;

  try {
    return await foundry.applications.api.DialogV2.prompt({
      window: { title: t("LASTARC.SummonAeon") },
      content,
      ok: {
        label: t("LASTARC.Summon"),
        callback: (evt, button) => ({
          aeonKey: button.form.elements.aeonKey.value,
          useAstralFlow: !!button.form.elements.astralFlow?.checked
        })
      }
    });
  } catch {
    return null;
  }
}

/* -------------------------------------------- */
/*  Summon Elemental / Wild / Darkness           */
/* -------------------------------------------- */

/** Whether the actor's ethos is evil (Summon Darkness: non-evil summoners lose 2 levels). */
function isEvil(actor) {
  return /evil/i.test(actor?.system?.details?.ethos ?? "");
}

/** The actor's level in an advanced class (0 if none). */
function advancedClassLevel(actor, name) {
  const cls = actor?.items.find(i => i.type === "advancedClass" && i.name === name);
  return cls ? (cls.system.level ?? 1) : 0;
}

/**
 * The three talents that summon a creature from the world's bestiary:
 * an all-out action, MP = 2x its level, its level capped by the
 * Companions and Summons table (p.278), one at a time.
 *  - Summon Elemental (Conjurer, p.43): elementals.
 *  - Summon Wild (Animist): beasts (and fae, with Fae Touched).
 *  - Summon Darkness (Occultist): undead or infernals; non-evil
 *    summoners' limit is 2 levels lower.
 */
export const CREATURE_SUMMONS = {
  elemental: {
    talent: "Summon Elemental", label: "LASTARC.SummonElemental", effect: "elemental",
    categories: () => ["elemental"], levelShift: () => 0
  },
  wild: {
    talent: "Summon Wild", label: "LASTARC.SummonWild", effect: "wild",
    categories: (actor) => hasTalent(actor, "Fae Touched") ? ["beast", "fae"] : ["beast"], levelShift: () => 0
  },
  darkness: {
    talent: "Summon Darkness", label: "LASTARC.SummonDarkness", effect: "darkness",
    categories: () => ["undead", "infernal"], levelShift: (actor) => isEvil(actor) ? 0 : -2
  }
};

/** The highest level this actor can summon with a mode. */
export function summonLevelCap(actor, mode, { callOfTheWild = false } = {}) {
  const spec = CREATURE_SUMMONS[mode];
  let cap = maxCompanionLevel(actor.system.details.level) + (spec?.levelShift(actor) ?? 0);
  // Call of the Wild: at least 5 levels below the limit (3 with Force of Nature).
  if (callOfTheWild) cap -= hasTalent(actor, "Force of Nature") ? 3 : 5;
  return Math.max(0, cap);
}

/** World beast Actors in a mode's creature categories, up to a level, excluding live summons. */
export function getSummonableCreatures(actor, mode, { callOfTheWild = false } = {}) {
  const spec = CREATURE_SUMMONS[mode];
  if (!spec) return [];
  const categories = spec.categories(actor);
  const maxLevel = summonLevelCap(actor, mode, { callOfTheWild });
  return game.actors
    .filter(a => a.type === "beast" && !a.getFlag(SYS(), "summoned"))
    .filter(a => categories.includes(getCreatureCategoryItem(a)?.system?.category))
    .filter(a => (a.system.details.level ?? 1) <= maxLevel)
    .sort((x, y) => (x.system.details.level - y.system.details.level) || x.name.localeCompare(y.name));
}

/** Kept for callers of the old name. */
export function getSummonableElementals(maxLevel) {
  return game.actors
    .filter(a => a.type === "beast" && !a.getFlag(SYS(), "summoned"))
    .filter(a => getCreatureCategoryItem(a)?.system?.category === "elemental")
    .filter(a => (a.system.details.level ?? 1) <= maxLevel)
    .sort((x, y) => (x.system.details.level - y.system.details.level) || x.name.localeCompare(y.name));
}

/** Call of the Wild (Beastcaller): once per encounter. */
export function callOfTheWildAvailable(actor) {
  if (!hasTalent(actor, "Call of the Wild")) return false;
  return getSummonDaily(actor).callOfTheWildCombat !== (game.combat?.id ?? "none");
}

/** A creature's footprint in squares, from its prototype token. */
function footprintOf(actor) {
  const proto = actor.prototypeToken ?? {};
  return { width: Math.max(1, Math.round(proto.width ?? 1)), height: Math.max(1, Math.round(proto.height ?? 1)) };
}

export async function summonElemental(actor, sourceActorId = null) {
  return summonCreature(actor, "elemental", sourceActorId);
}

/**
 * Summon a creature with Summon Elemental, Summon Wild or Summon
 * Darkness. Without a sourceActorId the player picks from a list; then
 * picks the spot on the map, and the cost is only spent once both are
 * chosen.
 * @param {Actor} actor  The summoner.
 * @param {"elemental"|"wild"|"darkness"} mode
 * @param {string|null} [sourceActorId]  The world Actor to summon a copy of.
 * @param {object} [options]
 * @param {boolean} [options.callOfTheWild]  Summon Wild: call 3 of the beast (Call of the Wild).
 * @param {boolean} [options.astralFlow]     Summon Elemental: use Astral Flow (no MP).
 */
export async function summonCreature(actor, mode, sourceActorId = null, { callOfTheWild = false, astralFlow = null } = {}) {
  if (!actor) return null;
  const spec = CREATURE_SUMMONS[mode];
  if (!spec) return null;
  if (!hasTalent(actor, spec.talent)) {
    ui.notifications?.warn(t("LASTARC.SummonNoTalentNamed", { name: actor.name, talent: spec.talent }));
    return null;
  }
  const blocked = summonBlockedReason(actor);
  if (blocked) { ui.notifications?.warn(blocked); return null; }
  if (callOfTheWild && (mode !== "wild" || !callOfTheWildAvailable(actor))) callOfTheWild = false;

  const candidates = getSummonableCreatures(actor, mode, { callOfTheWild });
  const maxLevel = summonLevelCap(actor, mode, { callOfTheWild });
  if (!candidates.length) {
    ui.notifications?.warn(t("LASTARC.SummonNoCreatures", { level: maxLevel, label: t(spec.label) }));
    return null;
  }

  const daily = getSummonDaily(actor);
  // Astral Flow only frees Summon Elemental.
  const canAstralFlow = mode === "elemental" && hasTalent(actor, "Astral Flow") && !daily.astralFlowUsed;

  let source = sourceActorId ? candidates.find(c => c.id === sourceActorId) : null;
  let useAstralFlow = canAstralFlow && !!astralFlow;
  if (!source) {
    const options = candidates.map(c => `<option value="${c.id}">${c.name} (${t("LASTARC.Level")} ${c.system.details.level}, ${2 * c.system.details.level} MP)</option>`).join("");
    let picked;
    try {
      picked = await foundry.applications.api.DialogV2.prompt({
        window: { title: t(spec.label) },
        content: `<div class="form-group"><label>${t("LASTARC.SummonPickCreature")}</label><select name="actorId">${options}</select></div>
          <p class="hint">${t("LASTARC.SummonCreatureDialogHint", { level: maxLevel })}</p>
          ${canAstralFlow ? `<div class="form-group"><label><input type="checkbox" name="astralFlow"> ${t("LASTARC.SummonUseAstralFlow")}</label></div>` : ""}`,
        ok: {
          label: t("LASTARC.Summon"),
          callback: (evt, button) => ({ actorId: button.form.elements.actorId.value, useAstralFlow: !!button.form.elements.astralFlow?.checked })
        }
      });
    } catch { return null; }
    if (!picked) return null;
    source = candidates.find(c => c.id === picked.actorId);
    useAstralFlow = picked.useAstralFlow;
  }
  if (!source) return null;

  const mpCost = useAstralFlow ? 0 : 2 * (source.system.details.level ?? 1);
  const mp = actor.system.resources.mp;
  if (mpCost > mp.value) {
    await chat(actor, `<div class="attack-outcome outcome-miss">${t("LASTARC.NotEnoughMana", { name: source.name, cost: mpCost, current: mp.value })}</div>`);
    return null;
  }
  const econ = actor.system.actionEconomy ?? {};
  if (econ.primaryUsed || econ.secondaryUsed || econ.minorUsed) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t(spec.label), category: t(LAST_ARC.actionCategories.allOut) }));
    return null;
  }

  // Where it appears: within 4 squares and line of sight, unoccupied.
  const token = summonerToken(actor);
  const { width, height } = footprintOf(source);
  const position = await choosePosition(token, { width, height, label: source.name });
  if (position === undefined) return null;

  const spent = await actor.spendAction("allOut");
  if (!spent) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t(spec.label), category: t(LAST_ARC.actionCategories.allOut) }));
    return null;
  }
  const update = { "system.resources.mp.value": mp.value - mpCost };
  const newDaily = { ...daily };
  if (useAstralFlow) newDaily.astralFlowUsed = true;
  if (callOfTheWild) newDaily.callOfTheWildCombat = game.combat?.id ?? "none";
  if (useAstralFlow || callOfTheWild) update[`flags.${SYS()}.summonDaily`] = newDaily;
  await actor.update(update);

  if (position) await playEffectAt(spec.effect, footprintCenter(position.x, position.y, width, height), { squares: Math.max(width, height), wait: 700 });

  // Call of the Wild beasts gain the Druid's class level to attacks,
  // checks, damage and defences, and DR of half of it (none with Force
  // of Nature).
  const druidLevel = advancedClassLevel(actor, "Druid");
  const bonus = callOfTheWild ? { level: druidLevel, dr: hasTalent(actor, "Force of Nature") ? 0 : Math.floor(druidLevel / 2) } : null;

  const result = await runAsGM("materializeCreature", {
    summonerUuid: actor.uuid,
    sourceActorId: source.id,
    mode,
    count: callOfTheWild ? 3 : 1,
    bonus,
    sceneId: token?.parent?.id ?? canvas.scene?.id ?? null,
    tokenId: token?.id ?? null,
    position
  });

  const notes = [
    t(callOfTheWild ? "LASTARC.SummonCallOfTheWildCard" : "LASTARC.SummonCreatureCard", { name: actor.name, summon: source.name }),
    useAstralFlow ? t("LASTARC.SummonAstralFlowUsed") : t("LASTARC.SummonMpSpent", { cost: mpCost })
  ];
  if (bonus) notes.push(t("LASTARC.SummonBonusCard", { level: bonus.level, dr: bonus.dr }));
  if (result?.placed === false) notes.push(t("LASTARC.SummonNotPlaced"));
  await chat(actor, `<strong>${t(spec.label)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}`);
  return result;
}

/**
 * Ask the player where the summon goes. Returns the top-left pixel
 * position, null when there's no summoner token on the viewed scene
 * (placed next to it automatically, or not at all), or undefined if the
 * player cancelled.
 */
async function choosePosition(token, { width = 1, height = 1, label = "" } = {}) {
  if (!token || token.parent?.id !== canvas.scene?.id) return null;
  const picked = await pickPlacement({ originDoc: token, range: 4, width, height, label });
  return picked ?? undefined;
}

/* -------------------------------------------- */
/*  Command / Unsummon / daily reset             */
/* -------------------------------------------- */

/**
 * Command the active summon to take its full turn of actions (Companions
 * p.277: otherwise a companion takes only a single primary action).
 * Costs a primary action, a secondary with Astral Rush I, a minor with
 * Astral Rush II.
 */
export async function commandSummon(actor) {
  const active = getActiveSummon(actor);
  if (!active) return false;
  const cost = commandCostFor(actor);
  const spent = await actor.spendAction(cost);
  if (!spent) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.SummonCommand"), category: t(LAST_ARC.actionCategories[cost]) }));
    return false;
  }
  await chat(actor, `<strong>${t("LASTARC.SummonCommand")}</strong><div class="attack-note">${t("LASTARC.SummonCommandCard", { name: actor.name, summon: active.name })}</div>`);
  return true;
}

/** Unsummon by choice: a minor action (Summon Elemental, p.43). */
export async function unsummon(actor, { spendAction = true } = {}) {
  const active = getActiveSummon(actor);
  if (!active) return false;
  if (spendAction) {
    const spent = await actor.spendAction("minor");
    if (!spent) {
      ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.Unsummon"), category: t(LAST_ARC.actionCategories.minor) }));
      return false;
    }
  }
  await runAsGM("dismiss", { summonerUuid: actor.uuid, reason: "manual" });
  return true;
}

export async function resetSummonDaily(actor) {
  await actor.unsetFlag(SYS(), "summonDaily");
}

// CONFIG.statusEffects is an array in v13 but an id-keyed object in v14.
function statusLabel(id) {
  const effects = CONFIG.statusEffects;
  const entry = Array.isArray(effects) ? effects.find(e => e.id === id) : effects?.[id];
  return t(entry?.name ?? id);
}

/* -------------------------------------------- */
/*  Aeon Ultimate                                */
/* -------------------------------------------- */

function tokenRect(doc) {
  const size = doc.parent?.grid?.size ?? canvas.grid.size;
  const x = Math.round(doc.x / size), y = Math.round(doc.y / size);
  return { x1: x, y1: y, x2: x + Math.max(1, Math.round(doc.width)) - 1, y2: y + Math.max(1, Math.round(doc.height)) - 1 };
}

/** Squares between two tokens' footprints (adjacent = 1). */
export function squaresBetween(docA, docB) {
  const a = tokenRect(docA), b = tokenRect(docB);
  const dx = Math.max(0, b.x1 - a.x2, a.x1 - b.x2);
  const dy = Math.max(0, b.y1 - a.y2, a.y1 - b.y2);
  return Math.max(dx, dy);
}

function enemyTokensWithin(originDoc, squares) {
  const scene = originDoc.parent;
  const own = originDoc.disposition;
  const D = CONST.TOKEN_DISPOSITIONS;
  const isEnemy = (doc) => {
    if (own === D.FRIENDLY) return doc.disposition === D.HOSTILE;
    if (own === D.HOSTILE) return doc.disposition === D.FRIENDLY;
    return false;
  };
  return scene.tokens.filter(doc => doc.id !== originDoc.id && doc.actor && isEnemy(doc)
    && !doc.hidden && squaresBetween(originDoc, doc) <= squares);
}

/**
 * Use an Aeon's Ultimate (Chapter 13): one attack roll against every
 * enemy within 6 squares (Ref Defence, or Fort for Cesspool) — full
 * damage on a hit, half on a miss — then the Aeon is unsummoned. Your
 * current targets are used instead when you have any.
 * @param {Item} item  The Aeon's Ultimate action item.
 */
export async function useAeonUltimate(item) {
  const aeonActor = item.actor;
  const info = aeonActor?.getFlag(SYS(), "summoned");
  const aeon = AEONS[info?.aeonKey];
  if (!aeon) return false;
  const ult = aeon.ultimate;
  const classLevel = info.classLevel ?? 1;

  const tokens = aeonActor.getActiveTokens(true, true).filter(d => d.parent?.id === canvas.scene?.id);
  const originToken = (ult.origin && tokens.find(d => d.name?.includes(ult.origin))) || tokens[0] || null;

  const targetedDocs = Array.from(game.user.targets).map(tk => tk.document).filter(d => d.actor && d.actorId !== aeonActor.id);
  const targetDocs = targetedDocs.length
    ? targetedDocs
    : (originToken ? enemyTokensWithin(originToken, 6) : []);

  const spent = await aeonActor.spendAction("allOut");
  if (!spent) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: item.name, category: t(LAST_ARC.actionCategories.allOut) }));
    return false;
  }

  const attackBonus = info.attack ?? 0;
  const roll = await rollD20Contested("1d20 + @attack", { attack: attackBonus }, aeonActor);
  const natural = roll.dice[0]?.total ?? null;
  const defenceKey = ult.defence;
  const defenceLabel = t(LAST_ARC.defences[defenceKey]?.label ?? defenceKey);

  const lines = [`<div class="last-arc-attack"><strong>${item.name}</strong> — ${t("LASTARC.AeonUltimate")}`];
  lines.push(`<div class="attack-note">${t("LASTARC.AeonUltimateTargets", { count: targetDocs.length, defence: defenceLabel, source: targetedDocs.length ? t("LASTARC.AeonUltimateFromTargets") : t("LASTARC.AeonUltimateFromArea") })}</div>`);
  lines.push(`</div>`);
  await postD20Roll(roll, { actor: aeonActor, flavor: lines.join("") });

  const hits = (def) => natural === 20 || (natural !== 1 && roll.total >= def);
  const results = [];

  if (ult.damageType !== null && ult.damageType !== undefined) {
    const dice = ultimateDiceForLevel(classLevel);
    const { roll: dmgRoll, total } = await rollExplodingDamage(`${dice}d6 + @level`, { level: classLevel },
      { actor: aeonActor, flavor: t("LASTARC.ExplodingDiceFor", { name: item.name }) });
    const typeLabel = t(LAST_ARC.damageTypes[ult.damageType] ?? ult.damageType);
    const half = Math.floor(total / 2);
    for (const doc of targetDocs) {
      const target = doc.actor;
      const def = target.system.defences?.[defenceKey]?.total ?? 0;
      const hit = hits(def);
      const amount = hit ? total : half;
      let note;
      try {
        const res = await target.applyDamage(amount, { damageType: ult.damageType });
        note = res.immune
          ? t("LASTARC.DamageImmune", { name: doc.name, type: typeLabel })
          : t("LASTARC.AeonUltimateDamageLine", { name: doc.name, outcome: hit ? t("LASTARC.OutcomeHit") : t("LASTARC.AeonUltimateHalf"), dealt: res.damageDealt, hp: res.hpAfter });
        if (res.gaugeShifted) note += ` ${t("LASTARC.AeonUltimateGauge")}`;
      } catch (err) {
        console.warn("Last Arc | Ultimate damage could not be applied:", err);
        note = t("LASTARC.AeonUltimateNoPermission", { name: doc.name, amount });
      }
      results.push(note);
    }
    await dmgRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: aeonActor }),
      flavor: `<div class="last-arc-attack"><strong>${item.name}</strong> — ${typeLabel} (${t("LASTARC.AeonUltimateTotal", { full: total, half })})`
        + results.map(r => `<div class="attack-note">${r}</div>`).join("") + `</div>`
    });
  } else {
    // Cesspool: conditions instead of damage.
    const statuses = collectByLevel(ult.statuses, classLevel);
    const poison = ult.poison ? game.items.find(i => i.type === "gear" && i.name === ult.poison && i.system.category === "poison") : null;
    for (const doc of targetDocs) {
      const target = doc.actor;
      const def = target.system.defences?.[defenceKey]?.total ?? 0;
      if (!hits(def)) { results.push(t("LASTARC.AeonUltimateResisted", { name: doc.name })); continue; }
      const applied = [];
      try {
        for (const id of statuses) {
          const res = await target.toggleStatusEffect(id, { active: true });
          if (res !== undefined) applied.push(statusLabel(id));
        }
        if (poison) {
          const eff = await applyRecurringEffect(target, buildRecurringEffectData({
            kind: "poison", sourceName: poison.name,
            attackFormula: poison.system.poison.attackFormula, defenceKey: "fortitude",
            effectFormula: poison.system.poison.effectFormula, effectResource: poison.system.poison.effectResource,
            effectText: poison.system.description, removalSkill: "medicine",
            removalDC: poison.system.poison.removalDC, fadeAfterConsecutiveMisses: 2
          }));
          if (eff) applied.push(poison.name);
        }
      } catch (err) {
        console.warn("Last Arc | Ultimate conditions could not be applied:", err);
      }
      results.push(t("LASTARC.AeonUltimateConditions", { name: doc.name, list: applied.join(", ") || "—" }));
    }
    if (ult.poison && !poison) results.push(t("LASTARC.AeonUltimatePoisonMissing", { poison: ult.poison }));
    await chat(aeonActor, `<strong>${item.name}</strong>${results.map(r => `<div class="attack-note">${r}</div>`).join("")}`);
  }

  const summoner = info.summonerUuid ? await fromUuid(info.summonerUuid) : null;
  if (summoner) await runAsGM("dismiss", { summonerUuid: summoner.uuid, reason: "ultimate" });
  return true;
}

/* -------------------------------------------- */
/*  GM-side: building and placing summons        */
/* -------------------------------------------- */

async function getSummonsFolder() {
  let folder = game.folders.find(f => f.type === "Actor" && f.name === SUMMONS_FOLDER_NAME && !f.folder);
  if (!folder) folder = await Folder.create({ name: SUMMONS_FOLDER_NAME, type: "Actor", sorting: "a" });
  return folder;
}

function worldItem(type, name) {
  return game.items.find(i => i.type === type && i.name === name) ?? null;
}

function cleanItemData(item, overrides = {}) {
  const data = item.toObject();
  delete data._id;
  delete data.folder;
  delete data.sort;
  return foundry.utils.mergeObject(data, overrides);
}

/** Embedded item data for an Aeon at a class level, plus a list of catalog items not found in the world. */
function buildAeonItems(aeonKey, classLevel, characterLevel, stats) {
  const aeon = AEONS[aeonKey];
  const items = [];
  const missing = [];

  // Level carrier, same trick as the bestiary macro: with zero class
  // items the engine collapses level to 1. Aeons use the summoner's
  // character level for every level-based effect (p.210).
  items.push({
    name: `Aeon ${characterLevel}`, type: "class",
    system: { level: Math.max(1, Math.min(20, characterLevel)), hitDie: { start: 0, perLevel: 0 }, manaDie: { start: 0, perLevel: 0 }, initiativeDie: "d8", defenceBonus: { reflex: 0, fortitude: 0, will: 0 } }
  });

  // Creature Category: Elemental (Aeons count as elementals, p.210).
  const category = game.items.find(i => i.type === "creatureCategory" && i.system.category === "elemental");
  items.push(category ? cleanItemData(category) : { name: "Elemental", type: "creatureCategory", system: { category: "elemental" } });
  if (!category) missing.push("Elemental (creature category)");

  // Size.
  const size = game.items.find(i => i.type === "size" && i.system.sizeKey === aeon.size);
  if (size) items.push(cleanItemData(size));
  else {
    const s = AEON_FALLBACK_SIZES[aeon.size];
    items.push({
      name: s.name, type: "size",
      system: {
        sizeKey: aeon.size, grappleModifier: s.grappleModifier, breakThresholdBonus: s.breakThresholdBonus,
        attributeAdjustments: { str: s.str, agi: s.agi, vit: s.vit, int: 0, mnd: 0, chr: 0 },
        reflexDefenceModifier: s.reflex, stealthModifier: s.stealth
      }
    });
  }

  // Natural armour carries the printed DR exactly (it overrides the
  // by-level beast default; DR misc can't go negative).
  items.push({ name: "Aeon Hide", type: "naturalArmor", system: { dr: stats.dr } });

  // Natural attack — damage dice/type from the Aeon's table; attack and
  // damage bonuses are calibrated afterwards.
  const atk = aeon.attack;
  const atkName = atk.count > 1 ? `${atk.name} (×${atk.count})` : atk.name;
  items.push({
    name: atkName, type: "naturalAttack",
    system: { attackType: atk.attackType, damageAttribute: "str", count: 1, misc: 0, attackMisc: 0, damageFormula: atk.dice, damageType: atk.damageType }
  });

  // Technicks.
  for (const full of collectByLevel(aeon.technicks, classLevel)) {
    const exact = worldItem("technick", full);
    const base = full.replace(/\s*\(.*\)$/, "");
    const src = exact ?? worldItem("technick", base);
    if (src) items.push(cleanItemData(src, { name: full }));
    else { items.push({ name: full, type: "technick", system: {} }); missing.push(full); }
  }

  // Spells.
  for (const full of collectByLevel(aeon.spells, classLevel)) {
    const base = full.replace(/\s*\(.*\)$/, "");
    const lookup = AEON_SPELL_ALIASES[base] ?? base;
    const src = worldItem("spell", lookup);
    if (src) items.push(cleanItemData(src, { name: full === base ? lookup : full.replace(base, lookup) }));
    else missing.push(full);
  }

  // Ultimate (automated) + reference cards for Aeon-specific abilities.
  items.push({
    name: `${aeon.ultimate.name} (Ultimate)`, type: "action",
    flags: { [SYS()]: { aeonUltimate: true } },
    system: {
      category: "allOut",
      description: `<p>${t("LASTARC.AeonUltimateDescription", { defence: t(LAST_ARC.defences[aeon.ultimate.defence]?.label ?? aeon.ultimate.defence) })}</p>`
    }
  });
  for (const ability of aeon.abilities) {
    items.push({ name: ability.name, type: "action", system: { category: "reaction", description: `<p>${ability.summary}</p>` } });
  }

  return { items, missing };
}

/**
 * Move every derived total onto the printed number by adjusting misc
 * fields (two passes: Agi is set first so the flat-footed Ref Defence
 * lands too, then everything that depends on it).
 */
async function calibrateAeonActor(actor, stats) {
  const sys = () => actor.system;
  // Flat-footed removes the Agi bonus from Ref Defence, so the printed
  // gap between the two IS the Agi modifier.
  const wantAgiMod = stats.ref - stats.refFlatFooted;
  for (let pass = 0; pass < 2; pass++) {
    const agiMod = sys().attributes.agi.mod;
    if (agiMod === wantAgiMod) break;
    await actor.update({ "system.attributes.agi.value": Math.max(1, sys().attributes.agi.value + 2 * (wantAgiMod - agiMod)) });
  }

  for (let pass = 0; pass < 2; pass++) {
    const s = sys();
    const update = {};
    const adjust = (path, current, target, currentMisc) => {
      if (current !== target) update[path] = (currentMisc ?? 0) + (target - current);
    };
    adjust("system.resources.hp.miscMax", s.resources.hp.max, stats.hp, s.resources.hp.miscMax);
    adjust("system.resources.mp.miscMax", s.resources.mp.max, stats.mp, s.resources.mp.miscMax);
    adjust("system.defences.reflex.misc", s.defences.reflex.total, stats.ref, s.defences.reflex.misc);
    adjust("system.defences.fortitude.misc", s.defences.fortitude.total, stats.fort, s.defences.fortitude.misc);
    adjust("system.defences.will.misc", s.defences.will.total, stats.will, s.defences.will.misc);
    adjust("system.skills.perception.misc", s.skills.perception.total, stats.perception, s.skills.perception.misc);
    adjust("system.skills.spellcraft.misc", s.skills.spellcraft.total, stats.spellcraft, s.skills.spellcraft.misc);
    adjust("system.weaponSkills.unarmed.misc", s.weaponSkills.unarmed.total, stats.unarmed, s.weaponSkills.unarmed.misc);
    if (!Object.keys(update).length) break;
    await actor.update(update);
  }

  // Attack: the printed Attack bonus sits above the Unarmed skill.
  const attackItem = actor.items.find(i => i.type === "naturalAttack");
  if (attackItem) {
    const strMod = actor.system.attributes.str.mod ?? 0;
    await attackItem.update({
      "system.attackMisc": stats.attack - (actor.system.weaponSkills.unarmed.total ?? 0),
      "system.misc": stats.damageBonus - strMod
    });
  }

  await actor.update({
    "system.resources.hp.value": actor.system.resources.hp.max,
    "system.resources.mp.value": actor.system.resources.mp.max,
    "system.breakGauge.value": 0
  });
}

function ownershipFrom(summoner) {
  const ownership = foundry.utils.deepClone(summoner.ownership ?? {});
  ownership.default = Math.min(ownership.default ?? 0, CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED);
  return ownership;
}

/** Free top-left grid positions for `count` tokens of width x height near an anchor token, within `range` squares. */
function findFreeSpots(scene, anchorDoc, width, height, count, range = 4) {
  const size = scene.grid.size;
  const occupied = scene.tokens.map(d => tokenRect(d));
  const anchor = tokenRect(anchorDoc);
  const fits = (x, y) => {
    const r = { x1: x, y1: y, x2: x + width - 1, y2: y + height - 1 };
    if (r.x1 < 0 || r.y1 < 0 || (r.x2 + 1) * size > scene.dimensions.width || (r.y2 + 1) * size > scene.dimensions.height) return false;
    return !occupied.some(o => !(r.x2 < o.x1 || r.x1 > o.x2 || r.y2 < o.y1 || r.y1 > o.y2));
  };
  const spots = [];
  for (let ring = 1; ring <= range && spots.length < count; ring++) {
    for (let y = anchor.y1 - ring - height + 1; y <= anchor.y2 + ring && spots.length < count; y++) {
      for (let x = anchor.x1 - ring - width + 1; x <= anchor.x2 + ring && spots.length < count; x++) {
        const r = { x1: x, y1: y, x2: x + width - 1, y2: y + height - 1 };
        const gap = Math.max(Math.max(0, r.x1 - anchor.x2, anchor.x1 - r.x2), Math.max(0, r.y1 - anchor.y2, anchor.y1 - r.y2));
        if (gap !== ring) continue;
        if (!fits(x, y)) continue;
        spots.push({ x: x * size, y: y * size });
        occupied.push(r);
      }
    }
  }
  return spots;
}

async function placeSummonTokens(actor, summoner, { sceneId, tokenId, names = [null], position = null, link = true }) {
  const scene = game.scenes.get(sceneId);
  const anchorDoc = scene?.tokens.get(tokenId) ?? null;
  if (!scene || !anchorDoc) return { tokenIds: [], placed: false };

  const proto = (await actor.getTokenDocument()).toObject();
  const width = Math.max(1, Math.round(proto.width)), height = Math.max(1, Math.round(proto.height));
  // The player's chosen spot first; any others beside it (or, without a
  // chosen spot, around the summoner).
  let spots;
  if (position) {
    const pseudo = { x: position.x, y: position.y, width, height, parent: scene };
    spots = [position, ...findFreeSpots(scene, pseudo, width, height, names.length - 1)];
  } else {
    spots = findFreeSpots(scene, anchorDoc, width, height, names.length);
  }
  const docs = names.map((n, i) => {
    const spot = spots[i] ?? { x: anchorDoc.x, y: anchorDoc.y };
    return foundry.utils.mergeObject(foundry.utils.deepClone(proto), {
      x: spot.x, y: spot.y, actorLink: link, disposition: anchorDoc.disposition,
      name: n ? `${actor.name} (${n})` : actor.name
    });
  });
  const created = await scene.createEmbeddedDocuments("Token", docs);

  // Companions share their controller's initiative (p.277).
  const combat = game.combats.find(c => c.scene?.id === scene.id && c.combatants.some(cb => cb.tokenId === anchorDoc.id));
  if (combat) {
    const summonerCombatant = combat.combatants.find(cb => cb.tokenId === anchorDoc.id);
    await combat.createEmbeddedDocuments("Combatant", created.map(tk => ({
      tokenId: tk.id, sceneId: scene.id, actorId: actor.id, initiative: summonerCombatant?.initiative ?? null
    })));
  }
  return { tokenIds: created.map(tk => tk.id), placed: spots.length >= names.length };
}

const GM_OPS = {
  async materializeAeon({ summonerUuid, aeonKey, classLevel, characterLevel, turns, sceneId, tokenId, position = null }) {
    const summoner = await fromUuid(summonerUuid);
    const aeon = AEONS[aeonKey];
    if (!summoner || !aeon) return null;
    const stats = getAeonStats(aeonKey, classLevel);
    const { items, missing } = buildAeonItems(aeonKey, classLevel, characterLevel, stats);
    const folder = await getSummonsFolder();

    const statusImmunities = Object.fromEntries([...AEON_STATUS_IMMUNITIES, ...aeon.extraStatusImmunities].map(id => [id, true]));
    const damageAffinities = { ...aeon.damageAffinities };
    const actor = await Actor.create({
      name: aeon.name,
      type: "beast",
      img: "icons/svg/fire.svg",
      folder: folder.id,
      ownership: ownershipFrom(summoner),
      prototypeToken: { actorLink: true, name: aeon.name, ...(LAST_ARC.sizeTokenScale[aeon.size] ?? {}) },
      system: {
        attributes: { str: { value: 10 }, agi: { value: 10 }, vit: { value: 10 }, int: { value: 10 }, mnd: { value: 10 }, chr: { value: 10 } },
        speed: { land: aeon.speed.land, fly: aeon.speed.fly, swim: aeon.speed.swim },
        statusImmunities,
        statusImmunitiesOther: AEON_OTHER_IMMUNITIES + (aeon.hover ? "; Hover" : ""),
        damageAffinities,
        details: { biography: `<p><strong>${aeon.name}, ${aeon.title}</strong> — summoned by ${summoner.name} at Summoner level ${classLevel}. Reach ${aeon.reach}. Rules Cyclopedia p.${aeon.page}.</p>` }
      },
      flags: {
        [SYS()]: {
          summoned: { kind: "aeon", aeonKey, summonerUuid, classLevel, attack: stats.attack },
          spellDieUpgrade: aeon.spellDieUpgrade ?? null
        }
      },
      items
    });

    await calibrateAeonActor(actor, stats);

    const placement = await placeSummonTokens(actor, summoner, { sceneId, tokenId, names: aeon.multiSummon ?? [null], position });
    await summoner.setFlag(SYS(), "summon", {
      kind: "aeon", aeonKey, actorId: actor.id, name: aeon.name, sceneId, tokenIds: placement.tokenIds,
      turnsRemaining: turns, classLevel
    });
    return { actorId: actor.id, missing, placed: placement.placed };
  },

  async materializeElemental(data) {
    return GM_OPS.materializeCreature({ ...data, mode: "elemental" });
  },

  /**
   * A copy of a world creature as the summon. Several (Call of the Wild)
   * are unlinked tokens of one Actor, each with its own HP; `bonus`
   * gives it a level bonus to attacks, checks, damage and defences plus
   * DR, as an Active Effect (natural attack damage directly).
   */
  async materializeCreature({ summonerUuid, sourceActorId, mode = "elemental", count = 1, bonus = null, sceneId, tokenId, position = null }) {
    const summoner = await fromUuid(summonerUuid);
    const source = game.actors.get(sourceActorId);
    if (!summoner || !source) return null;
    const folder = await getSummonsFolder();
    const data = source.toObject();
    delete data._id;
    data.folder = folder.id;
    data.ownership = ownershipFrom(summoner);
    const linked = count <= 1;
    data.prototypeToken = { ...(data.prototypeToken ?? {}), actorLink: linked };
    foundry.utils.setProperty(data, `flags.${SYS()}.summoned`, { kind: mode, summonerUuid, sourceActorId });
    if (bonus?.level) {
      for (const item of data.items ?? []) {
        if (item.type === "naturalAttack") foundry.utils.setProperty(item, "system.misc", (item.system?.misc ?? 0) + bonus.level);
      }
      data.effects = [...(data.effects ?? []), summonBonusEffect(bonus, summoner)];
    }
    const actor = await Actor.create(data);
    await actor.update({
      "system.resources.hp.value": actor.system.resources.hp.max,
      "system.resources.mp.value": actor.system.resources.mp.max,
      "system.breakGauge.value": 0
    });
    const names = count > 1 ? Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)) : [null];
    const placement = await placeSummonTokens(actor, summoner, { sceneId, tokenId, names, position, link: linked });
    await summoner.setFlag(SYS(), "summon", {
      kind: mode, actorId: actor.id, name: actor.name, sceneId, tokenIds: placement.tokenIds, turnsRemaining: null
    });
    return { actorId: actor.id, placed: placement.placed };
  },

  async dismiss({ summonerUuid, reason = "manual" }) {
    const summoner = await fromUuid(summonerUuid);
    const active = summoner ? getActiveSummon(summoner) : null;
    if (!active) return false;
    const actor = game.actors.get(active.actorId);

    for (const scene of game.scenes) {
      const ids = scene.tokens.filter(tk => tk.actorId === active.actorId).map(tk => tk.id);
      if (!ids.length) continue;
      if (scene.id === canvas.scene?.id) {
        for (const tk of scene.tokens.filter(d => ids.includes(d.id))) {
          const w = Math.max(1, Math.round(tk.width)), h = Math.max(1, Math.round(tk.height));
          playEffectAt("unsummon", footprintCenter(tk.x, tk.y, w, h, scene.grid.size), { squares: Math.max(w, h) });
        }
      }
      for (const combat of game.combats.filter(c => c.scene?.id === scene.id)) {
        const cIds = combat.combatants.filter(cb => ids.includes(cb.tokenId)).map(cb => cb.id);
        if (cIds.length) await combat.deleteEmbeddedDocuments("Combatant", cIds);
      }
      await scene.deleteEmbeddedDocuments("Token", ids);
    }
    if (actor) await actor.delete();
    await summoner.unsetFlag(SYS(), "summon");

    const reasonKey = {
      manual: "LASTARC.UnsummonManual",
      duration: "LASTARC.UnsummonDuration",
      destroyed: "LASTARC.UnsummonDestroyed",
      ultimate: "LASTARC.UnsummonUltimate"
    }[reason] ?? "LASTARC.UnsummonManual";
    await chat(summoner, `<div class="attack-note">${t(reasonKey, { name: summoner.name, summon: active.name })}</div>`);
    return true;
  }
};

/* -------------------------------------------- */
/*  GM relay                                     */
/* -------------------------------------------- */

const pending = new Map();

/** Run a GM-only summoning step here if GM, else ask the active GM's client to. */
export async function runAsGM(op, data) {
  if (game.user.isGM) return GM_OPS[op](data);
  if (!game.users.activeGM) {
    ui.notifications?.error(t("LASTARC.SummonNeedsGM"));
    return null;
  }
  const requestId = foundry.utils.randomID();
  return new Promise((resolve) => {
    pending.set(requestId, resolve);
    game.socket.emit(SOCKET(), { scope: "summoning", op, data, requestId, userId: game.user.id });
    setTimeout(() => {
      if (pending.has(requestId)) {
        pending.delete(requestId);
        ui.notifications?.error(t("LASTARC.SummonGMTimeout"));
        resolve(null);
      }
    }, 20000);
  });
}

export function registerSummoningSocket() {
  game.socket.on(SOCKET(), async (msg) => {
    if (msg?.scope === "summoning-result") {
      const resolve = pending.get(msg.requestId);
      if (resolve && msg.userId === game.user.id) { pending.delete(msg.requestId); resolve(msg.result); }
      return;
    }
    if (msg?.scope !== "summoning" || !game.user.isActiveGM || !GM_OPS[msg.op]) return;
    // Only act for the summoner's own owner.
    const summoner = msg.data?.summonerUuid ? await fromUuid(msg.data.summonerUuid) : null;
    const requester = game.users.get(msg.userId);
    let result = null;
    if (summoner && requester && summoner.testUserPermission(requester, "OWNER")) {
      try { result = await GM_OPS[msg.op](msg.data); } catch (err) { console.error("Last Arc | Summoning relay failed:", err); }
    }
    game.socket.emit(SOCKET(), { scope: "summoning-result", requestId: msg.requestId, userId: msg.userId, result });
  });
}

/* -------------------------------------------- */
/*  Hooks (registered from the system entry)     */
/* -------------------------------------------- */

/**
 * Start of the summoner's turn: count the Aeon's duration down (5 + Mnd
 * turns, p.210) and unsummon it once it has run out.
 */
export async function tickSummonDuration(actor) {
  const active = getActiveSummon(actor);
  if (!active || active.turnsRemaining === null || active.turnsRemaining === undefined) return;
  if (active.turnsRemaining <= 0) {
    await GM_OPS.dismiss({ summonerUuid: actor.uuid, reason: "duration" });
    return;
  }
  await actor.setFlag(SYS(), "summon", { ...active, turnsRemaining: active.turnsRemaining - 1 });
}

/**
 * Summoned creatures are destroyed at 0 HP or the bottom of the Break
 * Gauge (Summon Elemental, p.43; Elementals, p.239).
 */
export async function checkSummonDestroyed(actor) {
  const info = actor?.getFlag(SYS(), "summoned");
  if (!info) return;
  const s = actor.system;
  if (s.resources.hp.value > 0 && !s.breakGauge.broken) return;
  const summoner = info.summonerUuid ? await fromUuid(info.summonerUuid) : null;
  const active = summoner ? getActiveSummon(summoner) : null;
  const baseId = actor.isToken ? actor.token?.actorId : actor.id;
  if (!active || active.actorId !== baseId) return;
  // One of several unlinked tokens (Call of the Wild): just that one goes.
  const tokenDoc = actor.isToken ? actor.token : null;
  const remaining = (active.tokenIds ?? []).filter(id => id !== tokenDoc?.id);
  if (tokenDoc && remaining.length) {
    const scene = tokenDoc.parent;
    const w = Math.max(1, Math.round(tokenDoc.width)), h = Math.max(1, Math.round(tokenDoc.height));
    playEffectAt("unsummon", footprintCenter(tokenDoc.x, tokenDoc.y, w, h, scene.grid.size), { squares: Math.max(w, h) });
    for (const combat of game.combats.filter(c => c.scene?.id === scene.id)) {
      const cIds = combat.combatants.filter(cb => cb.tokenId === tokenDoc.id).map(cb => cb.id);
      if (cIds.length) await combat.deleteEmbeddedDocuments("Combatant", cIds);
    }
    await scene.deleteEmbeddedDocuments("Token", [tokenDoc.id]);
    await summoner.setFlag(SYS(), "summon", { ...active, tokenIds: remaining });
    await chat(summoner, `<div class="attack-note">${t("LASTARC.UnsummonOneDestroyed", { summon: tokenDoc.name, remaining: remaining.length })}</div>`);
    return;
  }
  await GM_OPS.dismiss({ summonerUuid: summoner.uuid, reason: "destroyed" });
}

/**
 * The level bonus Call of the Wild (and similar) gives a summoned
 * creature: +level to attacks (every weapon skill), checks (every skill),
 * and defences, plus DR.
 */
function summonBonusEffect(bonus, summoner) {
  const L = String(bonus.level ?? 0);
  const changes = [
    ...["reflex", "fortitude", "will"].map(d => ({ key: `system.defences.${d}.misc`, mode: 2, value: L })),
    ...Object.keys(LAST_ARC.weaponSkills).map(k => ({ key: `system.weaponSkills.${k}.misc`, mode: 2, value: L })),
    ...Object.keys(LAST_ARC.skills).map(k => ({ key: `system.skills.${k}.misc`, mode: 2, value: L }))
  ];
  if (bonus.dr) changes.push({ key: "system.damageReduction.misc", mode: 2, value: String(bonus.dr) });
  return { name: t("LASTARC.SummonBonusEffect", { name: summoner.name }), img: "icons/svg/upgrade.svg", changes };
}

/**
 * Let another module of this system add GM-side operations to the relay
 * (helpers/shapeshift.mjs does, for Beast Shape).
 */
export function registerGMOps(ops) {
  Object.assign(GM_OPS, ops);
}

export const summoningApi = {
  summonAeon, summonElemental, summonCreature, commandSummon, unsummon, resetSummonDaily,
  getActiveSummon, getSummonDaily, getSummoningContext, AEONS
};
