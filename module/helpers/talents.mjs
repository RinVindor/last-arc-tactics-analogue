/**
 * Talent automation (Chapter 3/12 Talent Trees): the talents whose
 * effect is a plain number on a roll or stat the system already
 * computes. Each one is matched by the talent item's exact name, the
 * same way technicks are (see LastArcActor#_prepareCharacterData).
 * Everything else a talent says stays as description text applied by
 * hand at the table.
 *
 * Weapon attacks and damage: Dead Shot, Expert Shot, Eagle Eye Shot,
 * Deadly Range, Ambuscade, Opening Shot, Backstab, Debilitating Injury,
 * Low Blow, Double Hand, Mana Burn.
 * Defence: Anticipation I (actor.mjs), Evasive (LastArcActor#applyDamage).
 * Spells: Penetrating Spell, Healer's Blessing I/II, Benediction,
 * Seraph's Pact, Trial of Faith, Divine Favour, Enfeeble, Thunderclap,
 * Galeforce, Geoburst, Focused Spell, Spell Mastery, Mana Shield,
 * Amplification, Verdant Force I/II.
 * Skills and uses: Educated (actor.mjs), Indomitable (talent Use button).
 * Marks on targets, damage over time, Channel, Leaping Lance, Stab and
 * Grab, Lancet and Clemency: helpers/talent-marks.mjs.
 * Short-lived states (talent state ActiveEffects): Rage with Tireless,
 * Heavy Handed, Brutal Assault, Frenzy I/II, Gorefeast and Roused
 * Anger; Effusion I/II; Dual Weapon / Polearm Flourish I/II; Samba;
 * Con Anima / Con Brio; Infernal Strike I/II, Chivalry, Fealty, Dark
 * Fervour and Hellblade.
 */

import { LAST_ARC } from "./config.mjs";
import { classLevelOf } from "./gear-rules.mjs";
import { isFlatFooted } from "./encumbrance.mjs";
import { grantTempHp, expireTempHp } from "./temp-hp.mjs";
import { hasItemNamed, itemsNamed, isNamed } from "./item-keys.mjs";
import { effectiveHandedness } from "./weapon-size.mjs";

const SYS = () => game.system.id;

/** Flag holding per-day and per-encounter talent uses: {day: {key: n}, encounter: {key: n}}. */
export const TALENT_USES_FLAG = "talentUses";
/** Flag holding temporary HP a talent granted "until the start of your next turn". */
export const TALENT_TEMP_HP_FLAG = "talentTempHp";

/** Whether the actor owns a talent item with exactly this name. */
export function hasTalent(actor, name) {
  return hasItemNamed(actor, "talent", name);
}

/** How many copies of a talent the actor owns (talents that "may be taken more than once"). */
export function countTalent(actor, name) {
  return itemsNamed(actor, "talent", name).length;
}

/* -------------------------------------------- */
/*  Uses per day / per encounter                 */
/* -------------------------------------------- */

/** Uses of `key` already spent this day/encounter. */
export function talentUsesSpent(actor, key, per = "day") {
  return Number(actor?.getFlag(SYS(), TALENT_USES_FLAG)?.[per]?.[key]) || 0;
}

/** Spend one use of `key` this day/encounter. */
export async function spendTalentUse(actor, key, per = "day") {
  const uses = foundry.utils.deepClone(actor.getFlag(SYS(), TALENT_USES_FLAG) ?? {});
  uses[per] ??= {};
  uses[per][key] = (Number(uses[per][key]) || 0) + 1;
  await actor.setFlag(SYS(), TALENT_USES_FLAG, uses);
}

/** Give back one spent use of `key` (Reprise). @returns {Promise<boolean>} whether one was spent */
export async function refundTalentUse(actor, key, per = "day") {
  const uses = foundry.utils.deepClone(actor.getFlag(SYS(), TALENT_USES_FLAG) ?? {});
  if (!(Number(uses[per]?.[key]) > 0)) return false;
  uses[per][key] = Number(uses[per][key]) - 1;
  await actor.setFlag(SYS(), TALENT_USES_FLAG, uses);
  return true;
}

/** Clear every talent use of one kind: "day" after a full rest, "encounter" when a combat starts or ends. */
export async function resetTalentUses(actor, per) {
  const uses = actor?.getFlag(SYS(), TALENT_USES_FLAG);
  if (!uses?.[per] || !Object.keys(uses[per]).length) return;
  await actor.update({ [`flags.${SYS()}.${TALENT_USES_FLAG}.-=${per}`]: null });
}

/* -------------------------------------------- */
/*  Flat-footed, flanking and armour             */
/* -------------------------------------------- */

/** Whether the actor can't act at all, or has 0 speed (Anticipation I's exception). */
function cannotActOrMove(actor) {
  const s = actor?.statuses;
  if (["petrified", "asleep"].some(id => s?.has(id))) return true;
  if (actor?.getFlag(SYS(), "paralysisFlatFooted")) return true;
  const speed = actor?.system?.speed ?? {};
  return ["land", "burrow", "climb", "fly", "swim"].every(k => !(Number(speed[k]) > 0));
}

/**
 * Anticipation I (Footpad): "You retain your Agi to your Ref Defence
 * even when you are caught flat-footed. If you cannot take any actions
 * or your speed is reduced to 0, this talent has no effect."
 */
export function keepsAgiWhenFlatFooted(actor) {
  return hasTalent(actor, "Anticipation I") && !cannotActOrMove(actor);
}

/** Whether the actor is flat-footed (or asleep/petrified) and loses its Agi to Ref. */
export function isDeniedAgi(actor) {
  return isFlatFooted(actor) && !keepsAgiWhenFlatFooted(actor);
}

/** Every equipped body-armour piece (not shields) is light, or there is none. */
export function inLightOrNoArmour(actor) {
  return !actor?.items?.some(i => i.type === "armor" && i.system.equipped && i.system.category !== "shield" && i.system.category !== "light");
}

/**
 * Evasive (Footpad): "While wearing light or no armour, you only take
 * half damage from area effects that beat your Ref Defence... no benefit
 * when you are flat-footed, or otherwise denied your Agi." An area that
 * misses already deals nothing in this system, so only the halving is
 * automated.
 */
export function evasiveApplies(actor) {
  return hasTalent(actor, "Evasive") && inLightOrNoArmour(actor) && !isDeniedAgi(actor);
}

/* -------------------------------------------- */
/*  Weapon attacks                               */
/* -------------------------------------------- */

/** A bow or crossbow (Dead Shot, Pinning Shot, the Shikari talents). */
export function isBowOrCrossbow(weapon) {
  return ["bows", "crossbows"].includes(weapon?.system?.category);
}

/**
 * Dead Shot (Archer): "When attacking with a bow or crossbow, you may
 * add your Agi modifier (minimum +1) to damage. This does not stack
 * with your Str modifier when using bows, using whichever is higher."
 * @returns {number|null} The modifier to use instead of `current`, or null.
 */
export function deadShotMod(actor, weapon, current = 0) {
  if (!hasTalent(actor, "Dead Shot") || !isBowOrCrossbow(weapon)) return null;
  const agi = Math.max(1, actor.system.attributes?.agi?.mod ?? 0);
  return agi > current ? agi : null;
}

/**
 * Opening Shot (Assassin): "Ranged attacks against a creature that
 * hasn't acted yet in combat ignore its DR." True in the first round
 * for a combatant whose turn comes later than the current one, or for
 * any combatant before the combat has started.
 */
export function hasNotActedYet(token) {
  const combat = game.combat;
  if (!combat || !token) return false;
  const tokenId = token.document?.id ?? token.id;
  const combatant = combat.combatants.find(c => c.tokenId === tokenId);
  if (!combatant) return false;
  if (!combat.started) return true;
  if (combat.round > 1) return false;
  const index = combat.turns.findIndex(c => c.id === combatant.id);
  return index > combat.turn;
}

/**
 * Backstab (Cutthroat): "When using your Light weapon skill against a
 * single target that is flanked, flat-footed, or otherwise denied their
 * Agi to Ref Defence, each explosive damage die generates 2 additional
 * dice, rather than 1." Ambuscade (Sniper) gives ranged attacks the
 * same benefit while undetected or with high ground. Flanking isn't
 * tracked, so the attack dialog asks for it.
 */
export function backstabApplies({ actor, weapon, ranged = false, singleTarget = true, flanked = false, hidden = false, targetActor = null }) {
  if (!singleTarget || !targetActor) return false;
  const viaLight = hasTalent(actor, "Backstab") && !ranged && weapon?.system?.skill === "lightWeapon"
    && (flanked || isDeniedAgi(targetActor));
  const viaAmbuscade = hasTalent(actor, "Ambuscade") && ranged && hidden;
  return viaLight || viaAmbuscade;
}

/**
 * The narrowest critical/combo threshold a talent gives this attack:
 * Deadly Range (ranged, undetected or high ground) and Eagle Eye Shot
 * (ranged, after aiming) both crit on 19-20.
 * @returns {{threshold: number, sources: string[]}}
 */
export function talentCritThreshold(actor, { ranged = false, hidden = false, aiming = false } = {}) {
  const sources = [];
  if (ranged && hidden && hasTalent(actor, "Deadly Range")) sources.push("Deadly Range");
  if (ranged && aiming && hasTalent(actor, "Eagle Eye Shot")) sources.push("Eagle Eye Shot");
  return { threshold: sources.length ? 19 : 20, sources };
}

/* -------------------------------------------- */
/*  Spells                                       */
/* -------------------------------------------- */

/** Whether a spell tier heals ("is healed an amount of HP..."). */
export function tierHeals(tier) {
  return /\bhealed\b/i.test(tier?.label ?? "");
}

/**
 * Healer's Blessing I/II (Cleric): white magick that heals "heals the
 * target +1 HP per character level" (+2 with II).
 * @returns {number} HP per character level.
 */
export function healersBlessingPerLevel(actor) {
  if (hasTalent(actor, "Healer's Blessing II")) return 2;
  if (hasTalent(actor, "Healer's Blessing I")) return 1;
  return 0;
}

/**
 * Talent bonuses to a Spellcraft casting check. Verdant Force II
 * (Shapeshifter): "In Beast Shape, add half your class level to your
 * own Spellcraft modifier for green magick."
 * @returns {{value: number, sources: string[]}}
 */
export function spellcraftTalentBonus(actor, school) {
  let value = 0; const sources = [];
  if (school === "green" && inBeastShape(actor) && hasTalent(actor, "Verdant Force II")) {
    const bonus = Math.floor(classLevelOf(actor, "Druid") / 2);
    if (bonus) { value += bonus; sources.push(`Verdant Force II +${bonus}`); }
  }
  return { value, sources };
}

/** Whether this actor is a Beast Shape form (helpers/shapeshift.mjs). */
export function inBeastShape(actor) {
  return !!actor?.getFlag(SYS(), "shapeOf");
}

/**
 * Verdant Force I (Shapeshifter): "No penalty for casting defensively
 * while in Beast Shape."
 */
export function noCastDefensivelyPenalty(actor) {
  return inBeastShape(actor) && hasTalent(actor, "Verdant Force I");
}

/**
 * Talent riders on a spell that beats a target's Ref and Fort Defence:
 * Thunderclap (red magick, electric: flat-footed until the start of
 * your next turn, a stun), Galeforce (green magick, slashing: treated
 * as encumbered until the start of your next turn) and Geoburst (green
 * magick, blunt: the oil status).
 * @returns {Array<{talent: string, status: string, turns: number}>}
 */
export function spellRiderTalents(actor, school, damageType) {
  const riders = [];
  if (school === "red" && damageType === "lightning" && hasTalent(actor, "Thunderclap")) riders.push({ talent: "Thunderclap", status: "flatFooted", turns: 1 });
  if (school === "green" && damageType === "slashing" && hasTalent(actor, "Galeforce")) riders.push({ talent: "Galeforce", status: "encumbered", turns: 1 });
  if (school === "green" && damageType === "bludgeoning" && hasTalent(actor, "Geoburst")) riders.push({ talent: "Geoburst", status: "oiled", turns: 0 });
  return riders;
}

/**
 * Focused Spell (Arcanist): "Once per day, when casting a spell, you may
 * add +5 to your Spellcraft check. You may elect to do this after your
 * initial skill check." Spell Mastery (Archmage) makes it once per
 * encounter instead.
 * @returns {{per: string}|null} The use period, or null if no use is left.
 */
export function focusedSpellAvailable(actor) {
  if (!hasTalent(actor, "Focused Spell")) return null;
  const per = hasTalent(actor, "Spell Mastery") ? "encounter" : "day";
  return talentUsesSpent(actor, "focusedSpell", per) < 1 ? { per } : null;
}

/**
 * Mana Shield / Amplification (Thaumaturge): "take up to -1 Spellcraft
 * per 5 MP spent (max -5)". The cap is shared when both are used.
 */
export function manaTradeCap(mpCost) {
  return Math.max(0, Math.min(5, Math.floor((Number(mpCost) || 0) / 5)));
}

/**
 * Trial of Faith / Divine Favour (Devotee): a natural 1 / natural 20 on
 * a Spellcraft check made when casting a spell "immediately gain an
 * amount of MP equal to your character level". MP stops at its maximum.
 * @returns {Promise<string|null>} Chat note, or null.
 */
export async function castNaturalMp(actor, natural) {
  const talent = natural === 1 ? "Trial of Faith" : (natural === 20 ? "Divine Favour" : null);
  if (!talent || !hasTalent(actor, talent)) return null;
  const mp = actor.system.resources.mp;
  const gain = Math.max(0, Math.min(actor.system.details?.level ?? 0, (mp.max ?? mp.value) - mp.value));
  if (gain > 0) await actor.update({ "system.resources.mp.value": mp.value + gain });
  return game.i18n.format("LASTARC.TalentMpGain", { talent, name: actor.name, mp: gain });
}

/* -------------------------------------------- */
/*  Temporary HP until the start of your turn    */
/* -------------------------------------------- */

/**
 * Give temporary HP that lasts until the start of the actor's next turn
 * (Seraph's Pact). Temporary HP doesn't stack: the higher amount stays.
 * What's left of it is taken away again when that turn starts
 * (expireTalentTempHp).
 */
export async function grantTurnTempHp(actor, amount, source) {
  amount = Math.max(0, Math.floor(Number(amount) || 0));
  if (!amount) return null;
  const result = await grantTempHp(actor, amount, TALENT_TEMP_HP_FLAG, { source });
  if (!result.granted) return game.i18n.format("LASTARC.TalentTempHpNone", { talent: source, name: actor.name, amount, temp: result.before });
  return game.i18n.format("LASTARC.TalentTempHp", { talent: source, name: actor.name, amount });
}

/** Start of the actor's turn: talent temporary HP from its last turn runs out. */
export async function expireTalentTempHp(actor) {
  await expireTempHp(actor, TALENT_TEMP_HP_FLAG);
}

/* -------------------------------------------- */
/*  Talent states (Rage, Effusion, Flourish...)  */
/* -------------------------------------------- */

/**
 * A talent state is an ActiveEffect on the actor carrying this flag:
 * {key, turns, ...data}. `turns` counts down at the start of each of the
 * actor's own turns and the state ends at 0, so turns 1 = "until the
 * start of your next turn". Every state ends when the combat ends.
 */
export const TALENT_STATE_FLAG = "talentState";

const STATE_IMG = {
  rage: "icons/svg/explosion.svg",
  effusion: "icons/svg/fire.svg",
  dualFlourish: "icons/svg/sword.svg",
  polearmFlourish: "icons/svg/sword.svg",
  samba: "icons/svg/sound.svg",
  conAnima: "icons/svg/shield.svg",
  infernalStrike: "icons/svg/blood.svg",
  chivalry: "icons/svg/holy-shield.svg"
};

/** The actor's active talent state effect of this key, or null. */
export function talentState(actor, key) {
  return actor?.effects?.find(e => !e.disabled && e.getFlag?.(SYS(), TALENT_STATE_FLAG)?.key === key) ?? null;
}

/** The state's data ({key, turns, ...}), or null. */
export function talentStateData(actor, key) {
  return talentState(actor, key)?.getFlag(SYS(), TALENT_STATE_FLAG) ?? null;
}

/** Whether the actor is raging (the Barbarian's Rage talent). */
export function isRaging(actor) {
  return !!talentState(actor, "rage");
}

/** Start (or refresh) a talent state; a running one of the same key is replaced. */
export async function setTalentState(actor, key, { name, turns = 1, changes = [], data = {} } = {}) {
  const existing = talentState(actor, key);
  if (existing) await existing.delete();
  const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: name ?? key,
    img: STATE_IMG[key] ?? "icons/svg/aura.svg",
    changes,
    flags: { [SYS()]: { [TALENT_STATE_FLAG]: { ...data, key, turns } } }
  }]);
  return effect;
}

/** Start of the actor's turn: count every talent state down, and end the ones that run out. */
export async function tickTalentStates(actor) {
  const states = actor?.effects?.filter(e => e.getFlag?.(SYS(), TALENT_STATE_FLAG)) ?? [];
  for (const effect of states) {
    const data = effect.getFlag(SYS(), TALENT_STATE_FLAG);
    const turns = (Number(data.turns) || 1) - 1;
    if (turns > 0) {
      await effect.setFlag(SYS(), TALENT_STATE_FLAG, { ...data, turns });
      continue;
    }
    // "Until the end of your next turn" (Battle Trance): lasts through this turn.
    if (data.untilEnd) {
      await effect.setFlag(SYS(), TALENT_STATE_FLAG, { ...data, turns: 0, ending: true });
      continue;
    }
    await effect.delete();
    if (data.key === "rage") await afterRage(actor);
  }
}

/** End of the actor's turn: states lasting "until the end of your next turn" end. */
export async function endOfTurnTalentStates(actor) {
  const ids = actor?.effects?.filter(e => e.getFlag?.(SYS(), TALENT_STATE_FLAG)?.ending).map(e => e.id) ?? [];
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/** The combat ended: every talent state ends with it (Rage's step lasts only for the encounter anyway). */
export async function endTalentStates(actor) {
  const ids = actor?.effects?.filter(e => e.getFlag?.(SYS(), TALENT_STATE_FLAG)).map(e => e.id) ?? [];
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/**
 * Rage ends: "you move -1 persistent step on the Break Gauge for the
 * duration of the encounter" — unless the actor has Tireless. Uses the
 * same encounter-long persistent step the cursed-gear rules use, which
 * the combat's end clears.
 */
async function afterRage(actor) {
  let note;
  // Unstoppable: kept up at 0 HP only while raging. When the rage ends
  // at 0 HP the creature falls as it would have (Chapter 10, p.164).
  if (hasTalent(actor, "Unstoppable") && (actor.system.resources?.hp?.value ?? 1) <= 0 && ["character", "npc", "beast"].includes(actor.type)) {
    await actor.update({ "system.breakGauge.value": 5 });
    for (const id of ["unconscious", "prone"]) if (!actor.statuses?.has(id)) await actor.toggleStatusEffect(id, { active: true });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Unstoppable</strong><div class="attack-note">${
      game.i18n.format("LASTARC.TalentUnstoppableEnds", { name: actor.name })}</div></div>` });
  }
  if (hasTalent(actor, "Tireless")) {
    note = game.i18n.format("LASTARC.TalentRageEndTireless", { name: actor.name });
  } else {
    const flag = SYS();
    await actor.setFlag(flag, "gearPersistentSteps", (actor.getFlag(flag, "gearPersistentSteps") ?? 0) + 1);
    await actor.update({ "system.breakGauge.value": Math.min(5, (actor.system.breakGauge?.value ?? 0) + 1) });
    note = game.i18n.format("LASTARC.TalentRageEnd", { name: actor.name });
  }
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Rage</strong><div class="attack-note">${note}</div></div>` });
}

/**
 * Talent combo/critical ranges on a melee attack:
 * Frenzy I/II (while raging) 19-20 / 18-20, Effusion I/II (after
 * casting red magick) 19-20 / 18-20, Dual Weapon Flourish I/II (dual
 * wielding, after a Perform Dance check) and Polearm Flourish I/II
 * (with a polearm, after a Perform Dance check) 19-20 / 18-20.
 * @returns {{threshold: number, sources: string[]}}
 */
export function talentComboThreshold(actor, weapon) {
  let threshold = 20; const sources = [];
  const take = (value, source) => { sources.push(source); threshold = Math.min(threshold, value); };
  if (isRaging(actor)) {
    if (hasTalent(actor, "Frenzy II")) take(18, "Frenzy II");
    else if (hasTalent(actor, "Frenzy I")) take(19, "Frenzy I");
  }
  if (talentState(actor, "effusion")) take(hasTalent(actor, "Effusion II") ? 18 : 19, hasTalent(actor, "Effusion II") ? "Effusion II" : "Effusion I");
  if (talentState(actor, "dualFlourish") && actor.system?.dualWielding) {
    take(hasTalent(actor, "Dual Weapon Flourish II") ? 18 : 19, hasTalent(actor, "Dual Weapon Flourish II") ? "Dual Weapon Flourish II" : "Dual Weapon Flourish I");
  }
  if (talentState(actor, "polearmFlourish") && weapon?.system?.category === "polearms") {
    take(hasTalent(actor, "Polearm Flourish II") ? 18 : 19, hasTalent(actor, "Polearm Flourish II") ? "Polearm Flourish II" : "Polearm Flourish I");
  }
  return { threshold, sources };
}

/**
 * Talent riders on melee weapon damage while a state is active.
 * Rage: ignore 5 DR. Heavy Handed: x2 Str with a 1-handed weapon while
 * raging. Samba: + Chr to melee damage. Infernal Strike / Chivalry: the
 * paid die.
 * @returns {{drIgnore: number, doubleStr: boolean, flat: number, dice: string[], sources: string[]}}
 */
export function meleeStateDamage(actor, weapon) {
  const out = { drIgnore: 0, doubleStr: false, flat: 0, dice: [], sources: [] };
  if (weapon?.system?.ranged) return out;
  if (isRaging(actor)) {
    out.drIgnore += 5; out.sources.push("Rage");
    if (hasTalent(actor, "Heavy Handed") && effectiveHandedness(weapon, actor) === "one") { out.doubleStr = true; out.sources.push("Heavy Handed"); }
  }
  const samba = talentStateData(actor, "samba");
  if (samba) { out.flat += Number(samba.bonus) || 0; out.sources.push(`Samba +${samba.bonus}`); }
  for (const key of ["infernalStrike", "chivalry"]) {
    const paid = talentStateData(actor, key);
    if (paid?.die) { out.dice.push(`1${paid.die}`); out.sources.push(`${key === "chivalry" ? "Chivalry" : "Infernal Strike"} +1${paid.die}`); }
  }
  return out;
}

/** After a red magick spell (Effusion I/II): combo range until the start of your next turn. */
export async function afterSpellCast(actor, spell) {
  if (spell?.system?.school === "red" && hasTalent(actor, "Effusion I")) {
    await setTalentState(actor, "effusion", { name: hasTalent(actor, "Effusion II") ? "Effusion II" : "Effusion I", turns: 1 });
  }
}

/**
 * After a Perform check. Dance: Dual Weapon Flourish / Polearm Flourish
 * (combo range until your next turn), and Samba ("as a minor action...
 * a bonus to all melee damage rolls equal to your Chr modifier until the
 * start of your next turn", offered as a prompt). Instrument: Con Anima
 * (resistance to physical damage until your next turn; Con Brio may
 * pick magickal damage instead).
 * @returns {Promise<string[]>} Chat notes.
 */
export async function afterPerformCheck(actor, method) {
  const notes = [];
  if (method === "dance") {
    if (hasTalent(actor, "Dual Weapon Flourish I")) {
      await setTalentState(actor, "dualFlourish", { name: hasTalent(actor, "Dual Weapon Flourish II") ? "Dual Weapon Flourish II" : "Dual Weapon Flourish I" });
      notes.push(game.i18n.localize("LASTARC.TalentFlourishDual"));
    }
    if (hasTalent(actor, "Polearm Flourish I")) {
      await setTalentState(actor, "polearmFlourish", { name: hasTalent(actor, "Polearm Flourish II") ? "Polearm Flourish II" : "Polearm Flourish I" });
      notes.push(game.i18n.localize("LASTARC.TalentFlourishPolearm"));
    }
    const chr = actor.system.attributes?.chr?.mod ?? 0;
    if (hasTalent(actor, "Samba") && chr > 0 && !actor.system.actionEconomy?.minorUsed
        && await confirmPrompt("Samba", game.i18n.format("LASTARC.TalentSambaPrompt", { bonus: chr }))) {
      if (await actor.spendAction("minor")) {
        await setTalentState(actor, "samba", { name: "Samba", data: { bonus: chr } });
        notes.push(game.i18n.format("LASTARC.TalentSamba", { name: actor.name, bonus: chr }));
      }
    }
  }
  if (method === "instrument" && hasTalent(actor, "Con Anima")) {
    let kind = "physical";
    if (hasTalent(actor, "Con Brio") && await confirmPrompt("Con Brio", game.i18n.localize("LASTARC.TalentConBrioPrompt"))) kind = "magickal";
    const types = kind === "physical" ? PHYSICAL_DAMAGE : MAGICKAL_DAMAGE;
    const changes = types
      .filter(t => (actor.system.damageAffinities?.[t] ?? "normal") !== "immune")
      .map(t => ({ key: `system.damageAffinities.${t}`, mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: "resistant" }));
    await setTalentState(actor, "conAnima", { name: kind === "physical" ? "Con Anima" : "Con Brio", changes, data: { kind } });
    notes.push(game.i18n.format(kind === "physical" ? "LASTARC.TalentConAnima" : "LASTARC.TalentConBrio", { name: actor.name }));
  }
  return notes;
}

const PHYSICAL_DAMAGE = ["slashing", "piercing", "bludgeoning"];
const MAGICKAL_DAMAGE = ["fire", "ice", "lightning", "earth", "wind", "light", "dark"];

async function confirmPrompt(title, label) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${foundry.utils.escapeHTML(label)}</p>` });
  } catch (err) {
    return false;
  }
}

/**
 * Gorefeast (Viking): "While raging, hits grant temporary HP equal to
 * the target's level (with Cleave: half the combined levels of
 * everything hit), lasting to the start of your next turn."
 */
export async function gorefeast(actor, hitActors, cleave = false) {
  if (!hitActors.length || !isRaging(actor) || !hasTalent(actor, "Gorefeast")) return null;
  const levels = hitActors.map(a => Number(a.system?.details?.level) || 0);
  const amount = cleave ? Math.floor(levels.reduce((x, y) => x + y, 0) / 2) : Math.max(...levels);
  return grantTurnTempHp(actor, amount, "Gorefeast");
}

/* -------------------------------------------- */
/*  Talent Use button                            */
/* -------------------------------------------- */

/**
 * Talents with a Use button on the sheet, keyed by talent name.
 * - Indomitable (Defender): once per day per copy, minor action, +4
 *   steps on the Break Gauge.
 * - Rage (Barbarian): once per encounter, minor action, for 5 + Vit
 *   modifier turns.
 * - Infernal Strike I/II (Reaver) and Chivalry/Fealty (Templar): free
 *   action, pay HP / MP for +1d4 to +1d12 melee damage until the start
 *   of your next turn. No use limit.
 */
export const USABLE_TALENTS = {
  "Indomitable": { key: "indomitable", per: "day", action: "minor", copies: true },
  "Rage": { key: "rage", per: "encounter", action: "minor" },
  "Infernal Strike I": { key: "infernalStrike", per: null, action: null },
  "Chivalry": { key: "chivalry", per: null, action: null },
  // Batch 3a (helpers/talent-marks.mjs): each checks its own target and
  // spends its own action. Provoke and Expose/Shear can't be used again
  // on your next turn.
  "Provoke": { key: "provoke", per: null, action: null, custom: true },
  "Expose": { key: "expose", per: null, action: null, custom: true },
  "Shear": { key: "shear", per: null, action: null, custom: true },
  "Condemn": { key: "condemn", per: null, action: null, custom: true },
  // Tame (helpers/pets.mjs): tame the targeted beast, or command / release the pet.
  "Tame": { key: "tame", per: null, action: null, custom: true },
  // Ironside (helpers/advanced-talents.mjs).
  "Ironside": { key: "ironside", per: null, action: null, custom: true },
  // Batch 3b: spell actions (helpers/spell-talents.mjs), performance
  // add-ons (helpers/perform-talents.mjs), Trompement and blocking for
  // others (helpers/guard-talents.mjs). Each tracks its own uses.
  ...Object.fromEntries(["Abyssal Drain I", "Mana Tap", "Execration", "Mana Wall", "Spelleater", "Dual Cast I", "Swift Spell",
    "Medley", "Tenuto", "Trompement", "Shield Ally", "Deflect", "Palisade",
    // Talents round 4 (helpers/combat-talents.mjs).
    "Blood Rite", "Adrenaline Rush", "Nature's Wrath", "Elusive Jump",
    // Affliction talents (helpers/affliction-talents.mjs).
    "Death Sentence", "Vampyric Seduction",
    // Movement talents (helpers/movement-talents.mjs).
    "Waltz", "Blitz", "Strafe", "Accomplice", "Conspirator", "Fallback",
    // Stealth talents (helpers/stealth.mjs).
    "Vanish",
    // Shikari bow talents (helpers/bow-talents.mjs).
    "Deflecting Shot"].map(name => [name, { key: name, per: null, action: null, custom: true }]))
};

const PAID_DIE_STEPS = ["d4", "d6", "d8", "d10", "d12"];

/** Uses left of a usable talent, or null if it has no Use button. */
export function usableTalentInfo(actor, name) {
  const spec = USABLE_TALENTS[name];
  if (!spec) return null;
  if (!spec.per) return { ...spec, max: null, left: null };
  const max = spec.copies ? countTalent(actor, name) : 1;
  return { ...spec, max, left: Math.max(0, max - talentUsesSpent(actor, spec.key, spec.per)) };
}

/** Use a talent's button effect from the sheet. */
export async function useTalent(item) {
  const actor = item?.actor;
  const info = usableTalentInfo(actor, item?.name);
  if (!info) return null;
  if (info.custom) {
    const { ADVANCED_TALENT_USES } = await import("./advanced-talents.mjs");
    if (ADVANCED_TALENT_USES[item.name]) return ADVANCED_TALENT_USES[item.name](item);
    // Imported here, not at the top: talent-marks.mjs imports this file.
    const { MARK_TALENT_USES } = await import("./talent-marks.mjs");
    const { SPELL_TALENT_USES } = await import("./spell-talents.mjs");
    const { PERFORM_TALENT_USES } = await import("./perform-talents.mjs");
    const { GUARD_TALENT_USES } = await import("./guard-talents.mjs");
    const { COMBAT_TALENT_USES } = await import("./combat-talents.mjs");
    const use = MARK_TALENT_USES[item.name] ?? SPELL_TALENT_USES[item.name] ?? PERFORM_TALENT_USES[item.name] ?? GUARD_TALENT_USES[item.name]
      ?? COMBAT_TALENT_USES[item.name] ?? (await import("./affliction-talents.mjs")).AFFLICTION_TALENT_USES[item.name]
      ?? (await import("./movement-talents.mjs")).MOVEMENT_TALENT_USES[item.name]
      ?? (await import("./stealth.mjs")).STEALTH_TALENT_USES[item.name]
      ?? (await import("./bow-talents.mjs")).BOW_TALENT_USES[item.name];
    return use?.(item) ?? null;
  }
  if (info.per && info.left <= 0) {
    ui.notifications?.warn(game.i18n.format("LASTARC.TalentNoUsesLeft", { talent: item.name, name: actor.name }));
    return null;
  }
  if (isNamed(item, "Rage") && isRaging(actor)) {
    ui.notifications?.warn(game.i18n.format("LASTARC.TalentAlreadyRaging", { name: actor.name }));
    return null;
  }

  // Infernal Strike / Chivalry: pick the die first, so cancelling spends nothing.
  let paid = null;
  if (info.key === "infernalStrike" || info.key === "chivalry") {
    paid = await pickPaidDie(actor, info.key);
    if (!paid) return null;
  }

  if (info.action && !(await actor.spendAction(info.action))) {
    ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
      name: item.name, category: game.i18n.localize(LAST_ARC.actionCategories[info.action] ?? info.action)
    }));
    return null;
  }
  if (info.per) await spendTalentUse(actor, info.key, info.per);

  const notes = [];
  if (isNamed(item, "Indomitable")) {
    const before = actor.system.breakGauge.value;
    for (let i = 0; i < 4; i++) await actor.shiftBreakGauge(-1);
    notes.push(game.i18n.format("LASTARC.TalentIndomitable", { name: actor.name, steps: before - actor.system.breakGauge.value }));
  } else if (isNamed(item, "Rage")) {
    const turns = Math.max(1, 5 + (actor.system.attributes?.vit?.mod ?? 0));
    await setTalentState(actor, "rage", { name: "Rage", turns });
    notes.push(game.i18n.format("LASTARC.TalentRageStart", { name: actor.name, turns }));
  } else if (paid) {
    const resource = info.key === "chivalry" ? "mp" : "hp";
    const pool = actor.system.resources[resource];
    await actor.update({ [`system.resources.${resource}.value`]: pool.value - paid.cost });
    await setTalentState(actor, info.key, { name: item.name, data: { die: paid.die } });
    notes.push(game.i18n.format(resource === "hp" ? "LASTARC.TalentPaidHp" : "LASTARC.TalentPaidMp", { name: actor.name, cost: paid.cost, die: paid.die }));
    // Dark Fervour (Reaver): "Whenever you spend HP on a fell knight
    // feature or talent, recover MP equal to half your class level."
    if (resource === "hp" && hasTalent(actor, "Dark Fervour")) {
      const mp = actor.system.resources.mp;
      const gain = Math.max(0, Math.min(Math.floor(classLevelOf(actor, "Fell Knight") / 2), (mp.max ?? mp.value) - mp.value));
      if (gain) await actor.update({ "system.resources.mp.value": mp.value + gain });
      notes.push(game.i18n.format("LASTARC.TalentMpGain", { talent: "Dark Fervour", name: actor.name, mp: gain }));
    }
  }
  if (info.per) {
    notes.push(game.i18n.format(info.per === "day" ? "LASTARC.TalentUsesLeft" : "LASTARC.TalentUsesLeftEncounter", { left: info.left - 1, max: info.max }));
  }
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${item.name}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/**
 * Infernal Strike: "spend 2 HP for +1d4... Spend 2 more HP per step to
 * raise the die (max +1d12)"; Infernal Strike II makes it 1 HP and 1 HP
 * per step. Chivalry is the same with MP; Fealty makes it 1 MP per step.
 * @returns {Promise<{die: string, cost: number}|null>}
 */
async function pickPaidDie(actor, key) {
  const cheap = key === "chivalry" ? hasTalent(actor, "Fealty") : hasTalent(actor, "Infernal Strike II");
  const per = cheap ? 1 : 2;
  const resource = key === "chivalry" ? "mp" : "hp";
  const have = actor.system.resources[resource]?.value ?? 0;
  const options = PAID_DIE_STEPS.map((die, i) => ({ die, cost: per * (i + 1) }));
  const affordable = options.filter(o => o.cost < have || (resource === "mp" && o.cost <= have));
  if (!affordable.length) {
    ui.notifications?.warn(game.i18n.format("LASTARC.TalentCantAfford", { name: actor.name }));
    return null;
  }
  const label = resource === "hp" ? "HP" : "MP";
  let picked;
  try {
    picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: key === "chivalry" ? "Chivalry" : "Infernal Strike" },
      content: `<p>${game.i18n.localize("LASTARC.TalentPickDie")}</p><select name="die">${
        affordable.map(o => `<option value="${o.die}">+1${o.die} (${o.cost} ${label})</option>`).join("")}</select>`,
      ok: { label: game.i18n.localize("LASTARC.Use"), callback: (evt, button) => button.form.elements.die.value }
    });
  } catch (err) {
    return null;
  }
  return affordable.find(o => o.die === picked) ?? null;
}
