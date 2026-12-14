import { untrainedRefusal, untrainedNote, askTakeOption, takeCheck } from "../helpers/skill-rules.mjs";
import { brawlerRefBonus } from "../helpers/technicks.mjs";
import { hasRaceTrait } from "../helpers/hero-points.mjs";
import { revenantHit } from "../helpers/affliction-talents.mjs";
import { adrenalineRushActive, hasExtraPrimary, EXTRA_PRIMARY_FLAG, useJackOfAllTrades, skillSwap } from "../helpers/combat-talents.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { rollLastArcCheck } from "../dice.mjs";
import { PHYSICAL_TYPES, OFF_PERSON_DIVIDER_ID } from "./item.mjs";
import { CURRENCY_PERSONAL_KEY, getCoinBulkRate } from "../helpers/currencies.mjs";
import { getActiveRecurringEffects, RECURRING_FLAG } from "../helpers/recurring-effects.mjs";
import { damageAffinityFor, isImmuneToStatus } from "../helpers/status-immunity.mjs";
import { isIncorporeal } from "../helpers/additional-traits.mjs";
import { getInjurySummary, promptLethalBlow } from "../helpers/injuries.mjs";
import { getCreatureCategoryItem, getCreatureCategoryBenefits, resolveClassSkills } from "../helpers/creature-category.mjs";
import { starSignSkillBonus } from "../helpers/zodiac.mjs";
import { occupantVehiclePenalty } from "../helpers/vehicle-occupants.mjs";
import { LAST_RESORT_USED_FLAG } from "../helpers/last-resorts.mjs";
import { skillFieldBonus, askSituationalBonus, extraDR, persistentBreakOnNatural1, snipePenalty, hasFeature, confirmGearRule } from "../helpers/gear-rules.mjs";
import { checkActionLimit, actionLimitReason } from "../helpers/action-limits.mjs";
import { evasiveApplies, keepsAgiWhenFlatFooted, resetTalentUses, isRaging } from "../helpers/talents.mjs";
import { exposedDrIgnore, clemencyFor } from "../helpers/talent-marks.mjs";
import { redirectLinkedDamage, runAsGM } from "../helpers/summoning.mjs";
import { ridingMount, mountRider } from "../helpers/riding.mjs";
import { actionSpent } from "../helpers/movement.mjs";
import { sneakMovementRules } from "../helpers/movement-talents.mjs";
import { climbCheckRules, noteClimbPicked, climbDamageCard } from "../helpers/climbing.mjs";
import { breathPersistentSteps } from "../helpers/breath.mjs";
import { balanceDamageCard } from "../helpers/balancing.mjs";
import { climatePersistentSteps } from "../helpers/hazard-zones.mjs";
import { encumbranceOf, isFlatFooted as isFlatFootedActor, applySpeedPenalties } from "../helpers/encumbrance.mjs";
import { currentTurnKey } from "../helpers/counterattacks.mjs";
import { grabberCount, GRAB_STACK_SKILLS } from "../helpers/grab.mjs";
import { createSpellEffect, persistentSpellSteps, spellDR, erodeSpellDR } from "../helpers/spell-effects.mjs";
import { defenceFloor } from "../helpers/performance-effects.mjs";
import { refUsesMind, initiativeDieFormula, ignoresItemCondition, huntersMarkSkillRules } from "../helpers/class-features.mjs";
import { tryBerserkergang } from "../helpers/class-feature-actions.mjs";
import { killOutright, aidCheckRules, useAidCheck, disruptAim, loseWeapon } from "../helpers/combat-assist.mjs";
import { sufferDrainBlood, restHpRate, clearDrainBloodSteps, hamFistedOption, DRAIN_BLOOD_FLAG } from "../helpers/minor-rules.mjs";
import { clearPersistentKnockout, isPersistentKnockout, resetKnockout } from "../helpers/unconscious.mjs";
import { isNamed, hasItemNamed, itemKey } from "../helpers/item-keys.mjs";
import { removeDispelled } from "../helpers/dispel.mjs";
import { setItemGauge } from "../helpers/quick-talents.mjs";
import { attitudeCheckOptions, applyAttitudeModifier, resolveAttitudeChange } from "../helpers/attitudes.mjs";
import { sunlightBlocksRecovery } from "../helpers/light.mjs";
import { ironsideHolding, holdIronsideDamage, holdIronsideStatus } from "../helpers/advanced-talents.mjs";

/** A recovery action in progress: { count } minor actions spent so far. */
export const RECOVERY_FLAG = "recoveryProgress";

// Fallback used by LastArcActor#_prepareCharacterData when no "class"/
// "advancedClass" Item is embedded on the actor yet — the old Warrior
// entry from LAST_ARC.classes (config.mjs no longer feeds this at
// runtime; that table is now only seed data for a "create the standard
// classes" macro). Treated as a single implicit level-1 class so HP/MP
// don't collapse to (near) zero on a freshly created sheet or one not
// yet migrated.
const DEFAULT_CLASS = {
  level: 1,
  hitDie: { start: 30, perLevel: 6 },
  manaDie: { start: 6, perLevel: 2 },
  initiativeDie: "d10",
  defenceBonus: { reflex: 0, fortitude: 2, will: 1 }
};

/**
 * Extend the base Actor document to implement Last Arc: Tactics Analogue
 * derived-data calculations and dice-rolling behaviour.
 */
/**
 * GM relay for changes a player makes to a creature they don't own: a
 * player's attack on a GM's monster, Grab on an enemy, and so on.
 * Foundry only lets an owner update an actor, so these calls go to the
 * active GM's client (helpers/summoning.mjs#runAsGM), which runs the same
 * method there and sends back its result. Only the methods listed here
 * can be relayed.
 */
const RELAYED_ACTOR_METHODS = ["applyDamage", "applyHealing", "applyMpLoss", "applyMpRecovery", "applySpellEffect", "applyBerserkergang", "applyCoupDeGrace", "applyDisarm", "applyDrainBlood", "applyDispel", "applyItemGauge", "toggleStatusEffect", "setFlag", "unsetFlag"];

export const ACTOR_GM_OPS = {
  async actorCall({ targetUuid, method, args = [] }) {
    if (!RELAYED_ACTOR_METHODS.includes(method)) return null;
    const target = await fromUuid(targetUuid);
    if (!(target instanceof Actor)) return null;
    const result = await target[method](...args);
    // Only plain results travel back over the socket.
    return method.startsWith("apply") ? result : !!result;
  }
};

/** An actor the requesting user owns, which the relay checks permission against. */
function relaySource() {
  return canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor
    ?? game.user.character
    ?? game.actors?.find(a => a.isOwner)
    ?? null;
}

/** Run `method` on `actor` through the GM, for a user who doesn't own it. */
async function relayActorCall(actor, method, args) {
  const source = relaySource();
  if (!source) {
    ui.notifications?.warn(game.i18n.format("LASTARC.RelayNoPermission", { name: actor.name }));
    return null;
  }
  const result = await runAsGM("actorCall", { summonerUuid: source.uuid, targetUuid: actor.uuid, method, args });
  if (result !== null && result !== undefined) return result;
  // No GM answered: report nothing changed, in the shape callers read.
  if (method === "applyDamage") {
    const hp = actor.system.resources?.hp ?? {};
    return {
      rawAmount: args[0], damageReduction: 0, damageDealt: 0, hpBefore: hp.value, hpAfter: hp.value,
      tempBefore: hp.temp ?? 0, tempAfter: hp.temp ?? 0, absorbedByTemp: 0, beatsThreshold: false,
      gaugeShifted: false, lethalRisk: false, affinity: "normal", immune: false, relayFailed: true
    };
  }
  if (method === "applyHealing") {
    const hp = actor.system.resources?.hp?.value;
    return { rawAmount: args[0], hpBefore: hp, hpAfter: hp, hpHealed: 0, relayFailed: true };
  }
  if (method === "applyMpLoss" || method === "applyMpRecovery") {
    const mp = actor.system.resources?.mp?.value;
    return { rawAmount: args[0], mpBefore: mp, mpAfter: mp, mpLost: 0, mpRecovered: 0, relayFailed: true };
  }
  return result;
}

export default class LastArcActor extends Actor {

  /**
   * New characters, NPCs and beasts get token vision on, and characters a
   * linked token, unless the creation data says otherwise. Without vision
   * a token can't use Dark Vision, light levels or the stealth rules'
   * line of sight. (Play-test 2026-11-11.)
   * @override
   */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    if (!["character", "npc", "beast"].includes(this.type)) return allowed;
    const proto = data?.prototypeToken ?? {};
    const changes = {};
    if (proto.sight?.enabled === undefined) changes["prototypeToken.sight.enabled"] = true;
    if (this.type === "character" && proto.actorLink === undefined) changes["prototypeToken.actorLink"] = true;
    if (Object.keys(changes).length) this.updateSource(changes);
    return allowed;
  }

  /**
   * En Garde (Sabreur): the Combat Tracker's initiative formula reads
   * @initiative.die, so a Sabreur's die is rolled twice, keeping the better.
   * @override
   */
  getRollData() {
    const data = super.getRollData();
    const die = data?.initiative?.die;
    const formula = die ? initiativeDieFormula(this, die) : die;
    if (formula === die) return data;
    return { ...data, initiative: { ...data.initiative, die: formula } };
  }

  /**
   * Flags on a creature you don't own (the incoming-attack record a hit
   * leaves on its target, talent marks...) go through the GM relay.
   * @override
   */
  async setFlag(scope, key, value) {
    if (!this.isOwner) return relayActorCall(this, "setFlag", [scope, key, value]);
    return super.setFlag(scope, key, value);
  }

  /** @override */
  async unsetFlag(scope, key) {
    if (!this.isOwner) return relayActorCall(this, "unsetFlag", [scope, key]);
    return super.unsetFlag(scope, key);
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

    // "npc" and "beast" are both built on the "character" data model
    // (see data/actor-npc.mjs, data/actor-beast.mjs) and use exactly the
    // same attributes/Defences/HP-MP/skills/Break Gauge math — a GM
    // statblock is just a character presented compactly, not a
    // different engine — so all three types share this one method.
    if (this.type === "character" || this.type === "npc" || this.type === "beast") this._prepareCharacterData();

    // Dragonphase (Fomalhaut): resistant to the element of its last spell
    // (set by rollSpellCast in dice.mjs).
    const phase = this.getFlag(game.system.id, "dragonphase");
    if (phase && this.system.damageAffinities && (this.system.damageAffinities[phase] ?? "normal") === "normal") {
      this.system.damageAffinities[phase] = "resistant";
    }
  }

  /**
   * Charm (Chapter 8): "Should the creature ... be moved down the Break
   * Gauge by you or an ally, the effect ends." A higher gauge value is
   * further down; every path that moves it (damage over the Threshold,
   * gear, the sheet) is an update, so it's caught here.
   * @override
   */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;
    // A hit that dropped this actor to 0 HP (applyDamage's `downed`) being
    // given back by a reaction (every refund path marks lastDamage.reduced):
    // if HP is above 0 again, put the Break Gauge back where the hit alone
    // would have left it (less any step the refund also took back) and
    // lift the unconscious/prone it added.
    const sys = game.system.id;
    const downed = this.getFlag(sys, "lastDamage")?.downed;
    const refunding = foundry.utils.getProperty(changed, `flags.${sys}.lastDamage.reduced`) === true
      || foundry.utils.getProperty(changed, `flags.${sys}.lastDamage`)?.reduced === true;
    const newHp = foundry.utils.getProperty(changed, "system.resources.hp.value");
    if (downed && refunding && Number(newHp) > 0) {
      const current = this.system.breakGauge?.value ?? 0;
      const requested = foundry.utils.getProperty(changed, "system.breakGauge.value");
      const stepsBack = requested === undefined ? 0 : Math.max(0, current - Number(requested));
      foundry.utils.setProperty(changed, "system.breakGauge.value", Math.max(0, (downed.gaugeBefore ?? 0) - stepsBack));
      foundry.utils.setProperty(changed, `flags.${sys}.lastDamage.downed`, null);
      options.lastArcRevive = downed.statuses ?? [];
    }
    const next = foundry.utils.getProperty(changed, "system.breakGauge.value");
    if (next !== undefined && this.statuses?.has("charmed") && Number(next) > (this.system.breakGauge?.value ?? 0)) {
      options.lastArcEndCharm = true;
    }
    return allowed;
  }

  /** @override */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (options.lastArcRevive?.length && userId === game.user.id) {
      for (const statusId of options.lastArcRevive) {
        if (this.statuses?.has(statusId)) this.toggleStatusEffect(statusId, { active: false });
      }
    }
    if (options.lastArcEndCharm && userId === game.user.id && this.statuses?.has("charmed")) {
      this.toggleStatusEffect("charmed", { active: false });
    }
  }

  /**
   * A spell's buff or debuff as a timed Active Effect (helpers/spell-effects.mjs),
   * relayed through the GM for a creature the caster doesn't own.
   */
  async applySpellEffect(data) {
    if (!this.isOwner) return relayActorCall(this, "applySpellEffect", [data]);
    await createSpellEffect(this, data);
    return true;
  }

  /**
   * Berserkergang (Berserker): roll for a berserk rage. Runs on the
   * berserker's owner, through the GM when need be.
   * @returns {Promise<string|null>} the chat note
   */
  async applyBerserkergang() {
    if (!this.isOwner) return relayActorCall(this, "applyBerserkergang", []);
    return tryBerserkergang(this);
  }

  /**
   * Coup de Grace: this creature dies outright, regardless of hero points
   * (helpers/combat-assist.mjs). Through the GM when need be.
   */
  async applyCoupDeGrace() {
    if (!this.isOwner) return relayActorCall(this, "applyCoupDeGrace", []);
    return killOutright(this);
  }

  /**
   * Corrode / Mend: one of this creature's items moves on its Break Gauge
   * (helpers/quick-talents.mjs). Through the GM when need be.
   */
  async applyItemGauge(itemId, value) {
    if (!this.isOwner) return relayActorCall(this, "applyItemGauge", [itemId, value]);
    return setItemGauge(this, itemId, value);
  }

  /**
   * Dispelled: these spell effects and statuses end (helpers/dispel.mjs).
   * Through the GM when need be.
   * @param {{effectIds: string[], statuses: string[]}} data
   */
  async applyDispel(data) {
    if (!this.isOwner) return relayActorCall(this, "applyDispel", [data]);
    return removeDispelled(this, data);
  }

  /**
   * Drain Blood (Vampyrism): one persistent step down the Break Gauge, or
   * death at the bottom (helpers/minor-rules.mjs). Through the GM when need be.
   * @returns {Promise<{vit: number, died: boolean}|null>}
   */
  async applyDrainBlood() {
    if (!this.isOwner) return relayActorCall(this, "applyDrainBlood", []);
    return sufferDrainBlood(this);
  }

  /**
   * Disarmed: this creature's weapon drops (is unequipped), or is handed
   * over to an unarmed disarmer (helpers/combat-assist.mjs).
   * @returns {Promise<{name: string, data: object|null}|null>}
   */
  async applyDisarm(itemId, { take = false } = {}) {
    if (!this.isOwner) return relayActorCall(this, "applyDisarm", [itemId, { take }]);
    return loseWeapon(this, itemId, { take });
  }

  /**
   * Status Immunities (Chapter 16) gate: refuses to activate a status
   * this actor is immune to (see helpers/status-immunity.mjs), posting a
   * quiet chat note instead of silently no-opping so a GM/player isn't
   * left wondering why a toggle didn't take. Deactivating a status (or
   * one already active) always goes through untouched.
   * @override
   */
  async toggleStatusEffect(statusId, options = {}) {
    if (!this.isOwner) return relayActorCall(this, "toggleStatusEffect", [statusId, options]);
    // Ironside (Berserker): a harmful status waits until the end of their next turn.
    if (options.active !== false && ironsideHolding(this) && await holdIronsideStatus(this, statusId)) return undefined;
    if (options.active !== false && isImmuneToStatus(this, statusId)) {
      const label = game.i18n.localize(CONFIG.statusEffects.find(e => e.id === statusId)?.name ?? statusId);
      ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: this }),
        content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.StatusImmuneNote", { name: this.name, status: label })}</div></div>`
      });
      return undefined;
    }
    return super.toggleStatusEffect(statusId, options);
  }

  /* -------------------------------------------- */

  _prepareCharacterData() {
    const system = this.system;

    // ----- Race/Size/Ethos: each a singleton Item (see item-race.mjs/
    // item-size.mjs/item-ethos.mjs and LastArcCharacterSheet#_onDropItem),
    // rather than a fixed LAST_ARC.races/sizes dropdown. system.details.
    // race/size/ethos are overwritten here from whichever item is
    // currently embedded — see the comment on actor-character.mjs's own
    // schema.details for why those fields still exist at all.
    //
    // Class/Advanced Class are NOT singletons — multiclassing means any
    // number of each can be embedded, each leveled independently via its
    // own `level` field (see item-class.mjs and the Classes tab). Total
    // character level is the sum of every class-type item's own level;
    // system.details.class is a display-only "Warrior 3 / Sorcerer 2"
    // join of all of them. DEFAULT_CLASS is a single implicit level-1
    // class, used only when nothing's been dropped yet.
    const raceItem = this.items.find(i => i.type === "race") ?? null;
    const classItems = this.items.filter(i => i.type === "class" || i.type === "advancedClass");
    const sizeItem = this.items.find(i => i.type === "size") ?? null;
    const ethosItem = this.items.find(i => i.type === "ethos") ?? null;
    // Affliction (Chapter 15): +attributes that also raise the caps, and
    // natural DR by character level — see item-affliction.mjs.
    const afflictionItem = this.items.find(i => i.type === "affliction") ?? null;
    // Chapter 16 per-category mechanical benefits (Dragon/Celestial so
    // far — see LAST_ARC.creatureCategoryBenefits): categoryBenefits is
    // always fully populated with defaults, so every use below is safe
    // for an actor with no Creature Category item, or one whose category
    // has no benefits of its own, without its own null check.
    const categoryItem = getCreatureCategoryItem(this);
    const categoryBenefits = getCreatureCategoryBenefits(this);

    system.details.race = raceItem?.name ?? "";
    system.details.ethos = ethosItem?.name ?? "";
    if (sizeItem) system.details.size = sizeItem.system.sizeKey;

    // Each class-type item's own referenced Class Features (item-class-
    // feature.mjs) already resolved as a live array on i.system.features
    // (see LastArcItem#prepareDerivedData) — fold in the bonus fields of
    // whichever ones this item's OWN level has reached, so "levels
    // bestow certain things" actually applies automatically for features
    // that grant a flat numeric benefit. A feature above the class's
    // current level, or one that only grants a choice (bonus fields left
    // at 0), simply contributes nothing yet.
    const classEntries = classItems.length
      ? classItems.map(i => {
        const unlocked = (i.system.features ?? []).filter(f => (f.system.level ?? 1) <= (i.system.level ?? 1));
        const featureDefenceBonus = {};
        for (const key of Object.keys(LAST_ARC.defences)) {
          featureDefenceBonus[key] = unlocked.reduce((sum, f) => sum + (f.system.defenceBonus?.[key] ?? 0), 0);
        }
        return {
          name: i.name,
          type: i.type,
          ...i.system,
          featureHpBonus: unlocked.reduce((sum, f) => sum + (f.system.hpBonus ?? 0), 0),
          featureMpBonus: unlocked.reduce((sum, f) => sum + (f.system.mpBonus ?? 0), 0),
          featureTrainedSkillsBonus: unlocked.reduce((sum, f) => sum + (f.system.trainedSkillsBonus ?? 0), 0),
          // A "Talent" row of a class table ("Initiate: Talent (Level 3)",
          // "Archmage: Talent (3)") is one pick even where an older build
          // of the feature left talentPicksBonus at 0.
          featureTalentPicksBonus: unlocked.reduce((sum, f) => sum + (f.system.talentPicksBonus
            || (/^[^:]+: Talent \(/.test(f.name) ? 1 : 0)), 0),
          featureDefenceBonus
        };
      })
      : [DEFAULT_CLASS];

    system.details.class = classItems.length
      ? classItems.map(i => `${i.name} ${i.system.level}`).join(" / ")
      : "";

    const level = classEntries.reduce((sum, c) => sum + (c.level ?? 1), 0) || 1;
    // Nonheroic levels (Chapter 15, p.249) don't add to Defences, and a
    // character with no heroic levels gets no hero points.
    const nonheroicLevels = classEntries.filter(c => c.nonheroic).reduce((sum, c) => sum + (c.level ?? 1), 0);
    const onlyNonheroic = nonheroicLevels > 0 && nonheroicLevels >= level;
    // Multiclassing (Rules Cyclopedia, Levelling Up p.54): only the
    // starting class grants its starting HP/MP; every other class grants
    // its per-level amount for each of its levels. The starting class is
    // the first base Class item added to the actor (embedded items keep
    // creation order) — Advanced Classes can't be taken at 1st level.
    const startingClass = classEntries.find(c => c.type !== "advancedClass") ?? classEntries[0];
    system.details.level = level;

    // ----- Technicks (Chapter 6) — Tier 1 & 2 automation: technicks
    // that are flat, always-on bonuses (Tier 1) or that hook into a
    // mechanic this pass adds (Tier 2), matched by exact name since
    // Technick items carry no bonus fields of their own (see the
    // "Automation Feasibility — Technicks & Talents" doc for the full
    // breakdown of what is/isn't worth automating). Every other
    // technick remains purely descriptive text applied by hand at the
    // table. "Extra Second Wind" and "Improved Initiative" both call out
    // their own repeatability in the rulebook, so those count every
    // owned copy; the rest only ever matter as owned-or-not.
    const technickItems = this.items.filter(i => i.type === "technick");
    const countTechnick = (name) => technickItems.filter(t => isNamed(t, name)).length;
    const hasTechnick = (name) => countTechnick(name) > 0;

    // ----- Talents Tier 2 automation: same exact-name-match approach as
    // Technicks, for the 4 Talents whose mechanic already exists in this
    // codebase (see the "Automation Feasibility" doc) — Shield Expert
    // (Block's cumulative penalty step), Armour Training/Advanced Armour
    // Training (maxAgiBonusCap/Ref/DR, below), and Grit
    // (LastArcActor#takeSecondWind's heal amount).
    const talentItems = this.items.filter(i => i.type === "talent");
    const countTalent = (name) => talentItems.filter(t => isNamed(t, name)).length;
    const hasTalent = (name) => countTalent(name) > 0;

    // Talent Tree pick tracking (Chapter 3/12): each class-type item's
    // own unlocked Class Features (see classEntries above) may carry a
    // talentPicksBonus, summed here into a total "how many Talent Tree
    // picks has this character earned so far". Compared against how
    // many Talent items are actually embedded (one per pick actually
    // made) to produce an available/used/remaining display — see the
    // Classes sub-tab's Talents section. The pick itself (WHICH talent,
    // from WHICH tree, meeting WHICH prerequisites) is still made by
    // hand — same restraint as Technicks/Talents generally — this only
    // automates the count, not the choice.
    system.talentPicksAvailable = classEntries.reduce((sum, c) => sum + (c.featureTalentPicksBonus ?? 0), 0);
    system.talentPicksUsed = talentItems.length;
    system.talentPicksRemaining = system.talentPicksAvailable - system.talentPicksUsed;

    // Shield Proficiency (Chapter 6): "You now ignore the -5 penalty
    // when using shields. Additionally, reduce the cumulative block
    // penalties to -5" — i.e. the BASE (non-proficient) cumulative Block
    // penalty step is -10, Shield Proficiency brings it down to -5, and
    // Shield Expert (Chapter 3 talent) brings it down further to -2.
    // shieldSkillCheckPenalty is the flat -5 Shield Proficiency ignores,
    // applied to shield-based rolls (Block, Shield Bash) below.
    const hasShieldProficiency = hasTechnick("Shield Proficiency");
    system.shieldProficient = hasShieldProficiency;
    system.shieldSkillCheckPenalty = hasShieldProficiency ? 0 : -5;
    system.blockPenaltyStep = hasTalent("Shield Expert") ? -2 : (hasShieldProficiency ? -5 : -10);

    // Grit: "may be taken multiple times, granting an additional use
    // per day" — each copy is one more daily double-heal use.
    system.gritMaxPerDay = countTalent("Grit");

    const technickDefenceUpBonus = countTechnick("Defence Up");
    const technickHpBonus = hasTechnick("HP Up") ? 5 + level : 0;
    const technickMpBonus = hasTechnick("MP Up") ? 5 + level : 0;
    const technickBreakThresholdBonus = hasTechnick("Threshold Up") ? 5 : 0;
    const technickSecondWindMaxBonus = countTechnick("Extra Second Wind");
    const technickHasHaleAndHearty = hasTechnick("Hale and Hearty");
    const technickInitiativeStepDown = countTechnick("Improved Initiative");
    const technickHeroPointBonus = hasTechnick("Heroic") ? 1 : 0;

    // Two-Weapon Fighting penalty (Chapter 6): -10 base, reduced by
    // Dual Wield I/II/III (mutually-exclusive prerequisite chain in the
    // book, so the highest owned wins rather than stacking).
    let dualWieldPenalty = -10;
    if (hasTechnick("Dual Wield III")) dualWieldPenalty = 0;
    else if (hasTechnick("Dual Wield II")) dualWieldPenalty = -2;
    else if (hasTechnick("Dual Wield I")) dualWieldPenalty = -5;
    system.dualWieldPenalty = dualWieldPenalty;

    // Casting/Performing in a threatened area (Chapter 8, p.140) — the
    // sheet's tooltip preview for the manual threateningEnemies count.
    // The real roll-time penalty is worked out by the Roll Options dialog
    // (apps/roll-options-dialog.mjs + helpers/threat.mjs), which counts
    // threatening tokens on the canvas. Disruptive belongs to the
    // THREATENING creature ("increase the penalty to casting or
    // performing within your threatened area"), so it's applied per
    // threatener there, not from the caster's own technicks here.
    // Combat Casting caps casting at a single -5.
    const threatCount = system.threateningEnemies ?? 0;
    system.castingDefensivePenalty = threatCount <= 0
      ? 0
      : (hasTechnick("Combat Casting") ? -5 : -5 * threatCount);
    // Dance/Oratory rate; Perform Instrument is -5 per creature.
    system.performDefensivePenalty = threatCount <= 0 ? 0 : -2 * threatCount;

    // Ranged attack into melee (Chapter 10) — removed by Precise Shot.
    system.rangedIntoMeleePenalty = hasTechnick("Precise Shot") ? 0 : -5;

    // Mounted Archery (Chapter 6) — see actor-character.mjs's mounted/
    // mountFlying for why the mounted/flying state stays manual.
    const technickHasMountedArchery = hasTechnick("Mounted Archery");
    system.mountedRangedPenalty = system.mountFlying
      ? (technickHasMountedArchery ? -5 : -10)
      : (technickHasMountedArchery ? -2 : -5);

    // ----- Hero Points (Chapter 10, p.171): 1/day base, +1 at level 6,
    // 11, and 16 (capped at 4 from level alone), plus the Heroic
    // technick's +1 and the manual misc field. -----
    // Beasts (Chapter 16, p.277) "do not gain hero points" —
    // categoryBenefits.noHeroPoints suppresses the level-based formula
    // entirely, leaving only the manual misc field as a GM override/
    // escape hatch (never hard-zeroed, same non-destructive philosophy
    // as everywhere else in this system).
    const heroPointLevelBonus = [6, 11, 16].filter(threshold => level >= threshold).length;
    system.heroPoints.maxPerDay = (categoryBenefits.noHeroPoints || onlyNonheroic)
      ? Math.max(0, system.heroPoints.misc ?? 0)
      : 1 + heroPointLevelBonus + technickHeroPointBonus + (system.heroPoints.misc ?? 0);
    // Magnum Opus (Troubadour): temporary hero points for the encounter, used first.
    system.heroPoints.temp = Math.max(0, Number(this.getFlag(game.system.id, "tempHeroPoints")) || 0);
    system.heroPoints.remaining = Math.max(0, system.heroPoints.maxPerDay - system.heroPoints.usedToday) + system.heroPoints.temp;

    // Weapon Category proficiency (Chapter 7) — granted by either the
    // fixed "Weapon Proficiency (<category>)" technick, or by a copy of
    // the generic, repeatable "Weapon Proficiency" technick with that
    // category picked on its own weaponCategory field (see
    // item-technick.mjs). Folded into a derived effectiveProficient
    // alongside the manual schema field, same split as Second Wind
    // above — never overwriting the manual booleans directly.
    const technickWeaponCategories = new Set(
      technickItems
        .map(t => {
          const generic = isNamed(t, "Weapon Proficiency") ? t.system.weaponCategory : "";
          const named = Object.keys(LAST_ARC.weaponCategories).find(key => isNamed(t, `Weapon Proficiency (${key})`));
          return generic || named || null;
        })
        .filter(Boolean)
    );
    // Celestial (currently the only category with proficientWithEquipped
    // — see LAST_ARC.creatureCategoryBenefits) is "proficient with all
    // equipment they equip": every weapon/armour category with an
    // EQUIPPED item of that category counts as effectively proficient,
    // regardless of the manual checkbox or any technick.
    const equippedWeaponCategories = categoryBenefits.proficientWithEquipped
      ? new Set(this.items.filter(i => i.type === "weapon" && i.system.equipped).map(i => i.system.category))
      : new Set();
    const equippedArmorCategories = categoryBenefits.proficientWithEquipped
      ? new Set(this.items.filter(i => i.type === "armor" && i.system.equipped).map(i => i.system.category))
      : new Set();

    for (const key of Object.keys(LAST_ARC.weaponCategories)) {
      const target = system.weaponCategoryProficiencies[key];
      target.effectiveProficient = !!target.proficient || technickWeaponCategories.has(key) || equippedWeaponCategories.has(key);
    }

    // Armour Category proficiency (Chapter 7) — granted by "Armour
    // Proficiency (<category>)"; light/heavy/mystic only (shields use
    // their own separate, un-automated Shield Proficiency technick).
    for (const key of ["light", "heavy", "mystic"]) {
      const target = system.armorProficiencies[key];
      target.effectiveProficient = !!target.proficient || hasTechnick(`Armour Proficiency (${key})`) || equippedArmorCategories.has(key);
    }

    // ----- Attributes: `.value` is the player-entered BASE score;
    // `.racial` is this actor's single Race item's contribution (its
    // fixed adjustments, plus its freeAdjustment if this is the
    // attribute that free point was assigned to); `.total` is the sum,
    // clamped to the Race item's cap for that attribute if it set one;
    // `.mod` — used by every Defence/skill/HP/MP calc below — is floor
    // ((total - 10) / 2), i.e. computed from the RACIAL-ADJUSTED score,
    // not the raw base value. -----
    // Beast Size Modifiers (Chapter 16): "A beast's size affects its
    // Str, Vit, and Agi scores" — Beast-only, added on top of any
    // racial adjustment before the Race cap (if any) is applied. Read
    // straight off the dropped Size item's own fields now (see
    // item-size.mjs) rather than a config table keyed by sizeKey.
    const beastSizeMods = (this.type === "beast" && sizeItem) ? {
      str: sizeItem.system.attributeAdjustments.str,
      agi: sizeItem.system.attributeAdjustments.agi,
      vit: sizeItem.system.attributeAdjustments.vit,
      ref: sizeItem.system.reflexDefenceModifier,
      stealth: sizeItem.system.stealthModifier
    } : {};

    // Swarms, Packs, and Hordes (Chapter 16): "make the following
    // adjustments: ...double the base creature's HP... Skill checks
    // gain a +5 bonus... You may double these adjustments to create a
    // horde." A Swarm and a Pack use the exact same numbers, so
    // swarmTier just collapses to 0 (neither)/1 (Swarm or Pack)/2
    // (Horde, which doubles the Swarm/Pack adjustments again — HP x2
    // becomes x4, the flat Skill bonus +5 becomes +10). Everything this
    // system can't mechanically enforce (CR, footprint size, melee
    // hitting every square in reach, ranged becoming an area attack)
    // stays a GM/table-level reminder — see the Bestiary tab's own
    // hint text. system.swarmAreaDamageDiceBonus is read by dice.mjs's
    // rollSpellCast/rollPerformanceUse ("+2 dice of damage from area
    // attacks", doubled to +4 for a Horde).
    const swarmTier = (this.type === "beast")
      ? (system.beast.horde ? 2 : (system.beast.swarmOrPack ? 1 : 0))
      : 0;
    system.swarmTier = swarmTier;
    system.swarmAreaDamageDiceBonus = swarmTier === 2 ? 4 : (swarmTier === 1 ? 2 : 0);

    for (const key of Object.keys(LAST_ARC.attributes)) {
      const attr = system.attributes[key];
      const raceSystem = raceItem?.system;
      let raceAdjustment = raceSystem?.adjustments?.[key] ?? 0;
      if (raceSystem?.freeAdjustmentAttribute === key) raceAdjustment += raceSystem.freeAdjustment ?? 0;
      const sizeAdjustment = beastSizeMods[key] ?? 0;
      // Category adjustment: wherever the GM has assigned this
      // category's earned attribute points (Dragon's "2 every 4th
      // level" — see the Creature Category item sheet and
      // categoryAttributePoints below). 0 for every other category and
      // for any actor without a Creature Category item at all.
      const categoryAdjustment = categoryItem?.system.attributePointAllocations?.[key] ?? 0;
      const afflictionAdjustment = afflictionItem?.system.adjustments?.[key] ?? 0;
      const racial = raceAdjustment + sizeAdjustment + categoryAdjustment + afflictionAdjustment;
      let total = attr.value + racial;
      const cap = raceSystem?.caps?.[key];
      // "These adjustments increase the normal racial attribute caps."
      if (typeof cap === "number") total = Math.min(total, cap + afflictionAdjustment);
      // raceAdjustment/sizeAdjustment are kept separately (as well as
      // summed into racial, still used below) so the sheet can show them
      // as their own Racial/Size columns next to Score — see
      // context.attributes in actor-sheet.mjs. categoryAdjustment isn't
      // given its own column (it's Beast-only, and Dragon-only among
      // Beasts today) but is folded into racial/total/the Score tooltip
      // exactly the same way.
      attr.raceAdjustment = raceAdjustment;
      attr.sizeAdjustment = sizeAdjustment;
      attr.categoryAdjustment = categoryAdjustment;
      attr.afflictionAdjustment = afflictionAdjustment;
      attr.racial = racial;
      attr.total = total;
      attr.mod = Math.floor((total - 10) / 2);
      // The bonus actually applied to a raw attribute check (see
      // rollAttribute below) — kept distinct from attr.total above,
      // which is the racially-adjusted SCORE (used to derive attr.mod),
      // not a roll bonus. Shown as its own "Total" column on the sheet
      // next to Score/Ability Bonus/Misc.
      attr.checkTotal = attr.mod + (attr.misc ?? 0);
    }

    // Attribute points available/assigned (Dragon's "2 every 4th
    // level", currently the only category with attributePointsAmount >
    // 0) — derived purely for display on the Creature Category item
    // sheet (item-sheet.mjs reads this off item.actor.system), so the GM
    // can see how many are earned vs. already spent via
    // attributePointAllocations above. Never blocks or clamps the
    // allocations themselves; "assigned" can run ahead of "available" if
    // the GM over-assigns, same as this system's other reminder-only
    // bookkeeping.
    if (categoryBenefits.attributePointsAmount > 0) {
      const available = Math.floor(level / categoryBenefits.attributePointsPerLevels) * categoryBenefits.attributePointsAmount;
      const allocations = categoryItem?.system.attributePointAllocations ?? {};
      const assigned = Object.values(allocations).reduce((sum, n) => sum + (n ?? 0), 0);
      system.categoryAttributePoints = { available, assigned };
    } else {
      system.categoryAttributePoints = null;
    }

    // ----- Class Defence bonus (half-level rounded down, per Chapter 3) -----
    system.levelBonus = Math.floor(level / 2);

    // ----- Break Gauge penalty (Chapter 10): applies to all Defences,
    // attack rolls, skill checks, and attribute checks. -----
    const gaugeTier = LAST_ARC.breakGauge[system.breakGauge.value] ?? LAST_ARC.breakGauge[0];
    system.breakGauge.label = gaugeTier.label;
    system.breakGauge.broken = !!gaugeTier.broken;
    // "Vehicles apply their Break Gauge penalties to their occupants"
    // (p.166): use whichever is worse, the actor's own or the vehicle's
    // (helpers/vehicle-occupants.mjs). Everything below reads .penalty.
    const aboard = occupantVehiclePenalty(this);
    system.breakGauge.ownPenalty = gaugeTier.penalty;
    system.breakGauge.vehiclePenalty = aboard.penalty;
    system.breakGauge.vehicleName = aboard.vehicle?.name ?? "";
    // Damaged gear doesn't add to this: "armour condition penalties apply
    // to the armour's DR (minimum 0), while weapon penalties only apply to
    // the weapon's damage" (p.166) — see the armour DR loop below and
    // dice.mjs#rollWeaponDamage.
    // Roused Anger (Viking talent): "While raging, ignore Break Gauge
    // effects" — the actor's own gauge penalty doesn't apply.
    const rousedAnger = isRaging(this) && hasTalent("Roused Anger");
    system.breakGauge.penalty = Math.min(rousedAnger ? 0 : gaugeTier.penalty, aboard.penalty);
    // Adrenaline Rush (Gladiator): "treat your Break Gauge penalty as a
    // bonus" until the start of the gladiator's next turn.
    if (adrenalineRushActive(this) && system.breakGauge.penalty < 0) {
      system.breakGauge.penalty = -system.breakGauge.penalty;
      system.breakGauge.adrenalineRush = true;
    }
    // Which source set the final penalty, for the sheet's indicator.
    system.breakGauge.penaltySource = system.breakGauge.penalty >= gaugeTier.penalty ? "own" : "vehicle";

    // ----- Injury & Dismemberment (Chapter 10, p.164) — tallied from the
    // injury ActiveEffects helpers/injuries.mjs creates. Read below by
    // skills, Bulk, and speed, and by rollAttribute/shiftBreakGauge. -----
    const injuries = getInjurySummary(this);
    // Persistent steps from cursed gear (Bloodstring Lyre), for the encounter.
    injuries.persistentSteps += this.getFlag(game.system.id, "gearPersistentSteps") ?? 0;
    // Maim: persistent steps from a spell (helpers/spell-effects.mjs).
    injuries.persistentSteps += persistentSpellSteps(this);
    // Drain Blood (helpers/minor-rules.mjs), until eight hours of rest.
    injuries.persistentSteps += Number(this.getFlag(game.system.id, DRAIN_BLOOD_FLAG)) || 0;
    // Holding breath too long (helpers/breath.mjs), until the creature breathes again.
    injuries.persistentSteps += breathPersistentSteps(this);
    // Extreme heat or cold (helpers/hazard-zones.mjs), until an hour in normal conditions.
    injuries.persistentSteps += climatePersistentSteps(this);
    // Persistent steps from poisons still in the actor's system — they lift
    // when the recurring effect is removed or fades (dice.mjs#rollPoisonEffect).
    for (const effect of getActiveRecurringEffects(this)) {
      injuries.persistentSteps += effect.flags[game.system.id][RECURRING_FLAG]?.persistentSteps ?? 0;
    }
    system.injuries = injuries;

    // ----- Equipped armour: find the most-restrictive Max Agility Bonus
    // cap among all equipped pieces (Chapter 10), factoring in each
    // piece's own socketed Material adjustment. null = uncapped. -----
    const equippedArmor = this.items.filter(i => i.type === "armor" && i.system.equipped);

    // ----- Equipped Shield: which Weapon Skill resolves Block/Shield
    // Bash rolls (Chapter 7's Shield Sizes) — taken from the equipped
    // shield's own size-derived `skill` field (item-armor.mjs), with the
    // Heavy Shield's "Creatures with 15 Str may instead use the
    // 1-handed weapon skill" override applied here since that depends
    // on the WEARER's Str, not the shield. null if no shield is
    // equipped — see dice.mjs's "block" rollType for the fallback.
    const equippedShield = equippedArmor.find(piece => piece.system.category === "shield");
    let equippedShieldSkill = equippedShield?.system.skill || null;
    if (equippedShieldSkill === "twoHanded" && system.attributes.str.total >= 15) equippedShieldSkill = "oneHanded";
    system.equippedShieldSkill = equippedShieldSkill;
    // The shield's own bonus column (Chapter 7), added to Block rolls.
    system.equippedShieldBlockBonus = equippedShield?.system.blockBonus ?? 0;

    // Armour Training ("treat the max Agi bonus of light armour as 1
    // higher... If you are not proficient in the armour you are
    // wearing, this talent has no effect") — needs this piece's own
    // category proficiency, computed just above.
    const technickHasArmourTraining = hasTalent("Armour Training");
    let maxAgiBonusCap = null;
    for (const piece of equippedArmor) {
      const pieceCap = piece.system.maxAgiBonus;
      if (pieceCap === null || pieceCap === undefined) continue;
      let adjustedCap = pieceCap + (piece.system.materialMaxAgiBonusChange ?? 0);
      const pieceProficient = system.armorProficiencies[piece.system.category]?.effectiveProficient;
      if (piece.system.category === "light" && pieceProficient && technickHasArmourTraining) adjustedCap += 1;
      maxAgiBonusCap = (maxAgiBonusCap === null) ? adjustedCap : Math.min(maxAgiBonusCap, adjustedCap);
    }

    // ----- Armour Check Penalty (Chapter 5/7): summed across every
    // equipped body-armour piece (light/heavy/mystic — shields aren't
    // included, see LAST_ARC.armorCheckPenalty's own comment) whose
    // category this actor isn't proficient with. Applied below to every
    // Weapon Skill and the Chapter 5 skill-table subset in
    // LAST_ARC.armorCheckPenaltySkills.
    const armorCheckPenalty = equippedArmor.reduce((sum, piece) => {
      const category = piece.system.category;
      if (!(category in LAST_ARC.armorCheckPenalty)) return sum; // shields
      const proficient = system.armorProficiencies[category]?.effectiveProficient;
      return proficient ? sum : sum + LAST_ARC.armorCheckPenalty[category];
    }, 0);

    // ----- Bulk & Encumbrance (Chapter 10): max carried Bulk is 5 + Str
    // score, Overencumbered above 10 + Str score. An item counts toward
    // carried Bulk (its own effective Bulk — own Bulk stat, adjusted by
    // any socketed Material's Bulk Change — times its quantity) only
    // when its EFFECTIVE Divider is Personal (id "") and it isn't
    // sitting in a Magic Bag:
    //  - An uncontained item's effective Divider is just its own
    //    dividerId. Anything outside Personal ("Off Person" or a custom
    //    Divider) doesn't count — it isn't on the character's body.
    //  - A contained item's effective Divider is its Bag's dividerId
    //    (its own dividerId is ignored the whole time it's contained —
    //    a Bag's contents are wherever the Bag itself is), and it's
    //    additionally exempt whenever that Bag's "ignoresContentsBulk"
    //    toggle is on (the default — this build's "magic bag/pouch"
    //    reinterpretation of the book's flat "+N max Bulk" wording). A
    //    GM can flip that toggle off per-bag so an ordinary sack's
    //    contents still weigh the carrier down while it's Personal. -----
    const bagsById = new Map();
    for (const item of this.items) {
      if (item.type === "bag") bagsById.set(item.id, item);
    }
    let totalBulk = 0;
    for (const item of this.items) {
      if (!PHYSICAL_TYPES.includes(item.type)) continue;

      const bag = item.system.containerId ? bagsById.get(item.system.containerId) : null;
      if (item.system.containerId && !bag) continue; // stale container reference — don't count a limbo item
      const effectiveDivider = bag ? (bag.system.dividerId ?? "") : (item.system.dividerId ?? "");
      if (effectiveDivider !== "") continue; // not Personal
      if (bag && bag.system.ignoresContentsBulk) continue; // Magic bag

      const bulkPerUnit = item.system.effectiveBulk ?? item.system.bulk ?? 0;
      totalBulk += bulkPerUnit * (item.system.quantity ?? 1);
    }
    // Coins contribute to Personal Bulk too, on the same exemption rule
    // as items — only what's actually on the character's person (the
    // "personal" location) counts; Off Person's general bucket and its
    // own sub-dividers are exempt, same as an Off Person item. All
    // denominations are weighed equally (a copper counts the same as a
    // platinum), matching the usual d20 "N coins per unit of Bulk/weight"
    // convention — the GM sets N and the resulting Bulk via the "Coin
    // Bulk" world settings (see helpers/currencies.mjs#getCoinBulkRate).
    let coinCount = 0;
    for (const amount of Object.values(system.currency?.[CURRENCY_PERSONAL_KEY] ?? {})) {
      coinCount += Number(amount) || 0;
    }
    const { coinsPerBulk, bulkPerCoins } = getCoinBulkRate();
    totalBulk += (coinCount / coinsPerBulk) * bulkPerCoins;

    const strScore = system.attributes.str.total;
    system.bulkCarried = {
      total: Math.round(totalBulk * 100) / 100,
      max: 5 + strScore,
      overencumberedAt: 10 + strScore
    };
    // Severed Leg: "max bulk reduced by 1/2" (once per severed leg).
    for (let i = 0; i < injuries.severedLeg; i++) {
      system.bulkCarried.max = Math.floor(system.bulkCarried.max / 2);
    }
    system.bulkCarried.state = (system.bulkCarried.total > system.bulkCarried.overencumberedAt)
      ? "overencumbered"
      : (system.bulkCarried.total > system.bulkCarried.max ? "encumbered" : "normal");

    // ----- Encumbrance (Chapter 10, p.168-169): over-full Bulk, heavy
    // armour and the "encumbered" status (Gravity, Galeforce) each count
    // once; "a character that would become encumbered, while already
    // encumbered, instead becomes overencumbered". Encumbered: 3/4 speed,
    // no flying or hover. Overencumbered: speed 0 and flat-footed (see
    // helpers/talents.mjs#isFlatFooted). Heavy armour only counts for
    // characters: NPC and beast stat blocks already print the lower speed.
    system.encumbrance = encumbranceOf(this, { bulkState: system.bulkCarried.state, equippedArmor });

    // ----- Defences: 10 + level + attribute mod + class bonus + misc + Break Gauge -----
    // Reflex Defence's Agi contribution is capped by equipped armour's
    // Max Agility Bonus, if any (Chapter 10), and separately suppressed
    // entirely (but never turned into a bonus) while Flat-Footed
    // (Chapter 11's own definition) — including while Petrified or
    // Asleep, which are always Flat-Footed per their own Chapter 13
    // entries. "Prevents [a creature] from gaining their Agi Bonus (but
    // not penalty)" is conditional math (cap a positive value at 0,
    // leave a negative one alone) an ActiveEffect change can't express,
    // so it's handled here directly — same reasoning as Prone's
    // incoming-attack modifier in dice.mjs.
    const isFlatFooted = isFlatFootedActor(this);
    for (const [key, def] of Object.entries(LAST_ARC.defences)) {
      const target = system.defences[key];
      let attrMod = system.attributes[def.attribute].mod;
      if (key === "reflex" && maxAgiBonusCap !== null) attrMod = Math.min(attrMod, maxAgiBonusCap);
      // Divine Benison (Bishop) / Dark Pact (Warlock): Mnd in place of Agi, if higher.
      if (key === "reflex" && refUsesMind(this)) attrMod = Math.max(attrMod, system.attributes.mnd?.mod ?? attrMod);
      // Anticipation I (Footpad talent) keeps the Agi bonus while flat-footed.
      // flatFootedLoss: the Agi it took away, which a surprised defender
      // gets back against an attacker it noticed (helpers/stealth.mjs).
      if (key === "reflex") target.flatFootedLoss = 0;
      if (key === "reflex" && isFlatFooted && !keepsAgiWhenFlatFooted(this)) {
        target.flatFootedLoss = Math.max(0, attrMod);
        attrMod = Math.min(attrMod, 0);
      }
      // "If a character or creature is unconscious, their Agi modifier is
      // treated as a -5 for Ref Defence" / "their Mnd modifier is treated
      // as a -5 for Will Defence" (p.165).
      if ((key === "reflex" || key === "will") && this.statuses?.has("unconscious")) attrMod = -5;
      // Helpless (p.163): "a helpless target treats its Agi modifier as -5".
      if (key === "reflex" && this.statuses?.has("helpless")) attrMod = -5;
      // Class Defence bonuses don't stack when multiclassing (p.54): use
      // the highest bonus any one class (base or Advanced) grants to this
      // Defence. Unlocked Class Features' own defenceBonus (see above)
      // are separate grants, so those still add on top.
      const classBonus = Math.max(0, ...classEntries.map(c => c.defenceBonus?.[key] ?? 0))
        + classEntries.reduce((sum, c) => sum + (c.featureDefenceBonus?.[key] ?? 0), 0);
      target.attribute = def.attribute;
      target.attrMod = attrMod;
      target.levelBonus = level - nonheroicLevels;
      target.techBonus = technickDefenceUpBonus;
      target.classBonus = classBonus;
      // Per-class contributions, for the sheet's Class column tooltip.
      target.classSources = classEntries.map(c => ({
        name: c.name,
        base: c.defenceBonus?.[key] ?? 0,
        feature: c.featureDefenceBonus?.[key] ?? 0
      }));
      // Beast Size Modifiers (Chapter 16): "All beasts apply a size
      // modifier to their Ref Defence."
      const beastRefMod = (key === "reflex") ? (beastSizeMods.ref ?? 0) : 0;
      // Brawler I/II/III: +1/+2/+3 Ref while holding no items and not flat-footed.
      const brawlerRef = (key === "reflex") ? brawlerRefBonus(this, isFlatFooted) : 0;
      target.brawlerBonus = brawlerRef;
      target.total = 10 + (level - nonheroicLevels) + attrMod + classBonus + (target.misc ?? 0) + system.breakGauge.penalty + technickDefenceUpBonus + beastRefMod + brawlerRef;
    }

    // ----- Apply equipped armour bonuses to Defences (including each
    // piece's socketed Material), and sum Damage Reduction. Advanced
    // Armour Training ("When wearing light or heavy armour, you gain an
    // additional +1 to your Ref Defence and an additional +2 DR... If
    // you are not proficient in the armour you are wearing, this talent
    // has no effect") stacks per proficient light/heavy piece worn. -----
    const technickHasAdvancedArmourTraining = hasTalent("Advanced Armour Training");
    let armorDR = 0;
    for (const piece of equippedArmor) {
      const pieceProficient = system.armorProficiencies[piece.system.category]?.effectiveProficient;
      const grantsAdvancedTraining = technickHasAdvancedArmourTraining && pieceProficient
        && ["light", "heavy"].includes(piece.system.category);
      system.defences.reflex.total += (piece.system.defenceBonus.reflex ?? 0) + (piece.system.materialArmorRefBonus ?? 0)
        + (grantsAdvancedTraining ? 1 : 0);
      system.defences.fortitude.total += piece.system.defenceBonus.fortitude ?? 0;
      // "Armour condition penalties apply to the armour's DR (minimum 0)" (p.166).
      // Poor Equipment (Gladiator) ignores the penalty of the pieces chosen.
      const condition = ignoresItemCondition(this, piece) ? 0 : (LAST_ARC.breakGauge[piece.system.breakGauge?.value] ?? LAST_ARC.breakGauge[0]).penalty ?? 0;
      armorDR += Math.max(0, (piece.system.damageReduction ?? 0) + (piece.system.materialDrBonus ?? 0) + (piece.system.shardDrBonus ?? 0) + (grantsAdvancedTraining ? 2 : 0) + condition);
    }
    // Natural Armour (Chapter 16): "Beasts gain DR 5 at 4th level...
    // does not stack with DR granted by armour" — the higher of the
    // two applies, not both summed. Beast-only; naturalArmorDR is 0 for
    // every other actor type.
    let naturalArmorDR = 0;
    if (this.type === "beast") {
      const naturalArmorItem = this.items.find(i => i.type === "naturalArmor");
      if (naturalArmorItem) {
        naturalArmorDR = naturalArmorItem.system.dr ?? 0;
      } else {
        const tier = LAST_ARC.beastNaturalArmorByLevel.find(t => level >= t.level);
        naturalArmorDR = tier?.dr ?? 0;
      }
    }
    // Liches, werewolves and vampyres (Chapter 15) "gain natural DR,
    // treating their character level as their beast level".
    if (afflictionItem?.system.naturalDR) {
      const tier = LAST_ARC.beastNaturalArmorByLevel.find(t => level >= t.level);
      naturalArmorDR = Math.max(naturalArmorDR, tier?.dr ?? 0);
    }
    system.damageReduction.total = Math.max(0, Math.max(armorDR, naturalArmorDR) + (system.damageReduction.misc ?? 0));

    // ----- Hit Points: each class-type item contributes its own hit
    // die's start value once, plus its per-level increment for every
    // level beyond its own first, same as a standard d20 multiclass
    // table — summed across every class the character has taken. -----
    // A category with its own hpPerLevel formula (Beast baseline's
    // 5+Vit/level, p.277 — see LAST_ARC.creatureCategoryBenefits)
    // replaces the normal per-class hitDie summation entirely, same
    // pattern as mpPerLevel below: HP max becomes that formula's result
    // times the actor's total level, ignoring whatever Class items would
    // otherwise contribute (miscMax/technickHpBonus still apply on top).
    const vitMod = system.attributes.vit.mod;
    let hpMax = categoryBenefits.hpPerLevel
      ? categoryBenefits.hpPerLevel(vitMod) * level
      : classEntries.reduce((sum, c) => {
        const lvl = c.level ?? 1;
        const perLevel = Math.max(1, c.hitDie.perLevel + vitMod);
        const hp = c === startingClass
          ? c.hitDie.start + vitMod + perLevel * (lvl - 1)
          : perLevel * lvl;
        return sum + hp + (c.featureHpBonus ?? 0);
      }, 0);
    hpMax += (system.resources.hp.miscMax ?? 0) + technickHpBonus;
    // Swarm/Pack "double the base creature's HP" / Horde "double these
    // adjustments" (x4 total) — applied after every other HP bonus.
    if (swarmTier === 1) hpMax *= 2;
    else if (swarmTier === 2) hpMax *= 4;
    system.resources.hp.max = Math.max(1, hpMax);

    // Curse: Withering (Chapter 13): "may never have more than 1/2 its
    // max HP. This is not affected by temporary HP or effects such as
    // disease." — a cap on the derived max itself, not a flat modifier,
    // so it can't be expressed as an ActiveEffect change (see the
    // status's own registerStatusEffect comment in
    // last-arc-tactics-analogue.mjs) and is applied here instead, after
    // the normal max is computed but before clamping current HP to it.
    if (this.statuses?.has("cursedWithering")) {
      system.resources.hp.max = Math.max(1, Math.floor(system.resources.hp.max / 2));
    }
    system.resources.hp.value = Math.clamp(system.resources.hp.value, 0, system.resources.hp.max);

    // "Destroyed, no corpse" reminder (see LAST_ARC.creatureCategoryBenefits'
    // destroyedNoCorpse/destroyedTrigger): purely a flag for the sheet to
    // show a hint/badge once this actor meets its category's own
    // destroyed condition — "hpOnly" (Construct's own wording has no
    // Break Gauge alternative) or "hpOrGauge" (every other category with
    // this flag, the default). Same as every other death/dying moment in
    // this system, nothing is forced from here — no auto-defeated
    // status, no deletion — the GM still narrates it.
    system.destroyedNoCorpse = categoryBenefits.destroyedNoCorpse
      && (categoryBenefits.destroyedTrigger === "hpOnly"
        ? system.resources.hp.value <= 0
        : (system.resources.hp.value <= 0 || system.breakGauge.broken));

    // Fill percentages for the header's HP bar (see the sheet-tabs/
    // resource-bar CSS in last-arc.css) — purely cosmetic, not read
    // anywhere else. Both segments (real HP and the Temporary HP overlay
    // — see .resource-bar-hp::after) are scaled against the SAME total,
    // which is hp.max widened to fit hp.value + hp.temp whenever temp HP
    // pushes past max — not hp.max alone. Scaling both against hp.max
    // directly would leave zero room for the temp segment to ever show
    // at full HP (pct already at 100%, nothing left to give it), which
    // is exactly the bug this fixes: 60 temp HP on an already-full bar
    // was rendering as a 0%-wide segment. Using the widened total keeps
    // both segments proportionally visible and never over 100% combined.
    const hpBarTotal = Math.max(system.resources.hp.max, system.resources.hp.value + system.resources.hp.temp);
    system.resources.hp.pct = hpBarTotal > 0
      ? Math.round((system.resources.hp.value / hpBarTotal) * 100)
      : 0;
    system.resources.hp.tempPct = hpBarTotal > 0
      ? Math.round((system.resources.hp.temp / hpBarTotal) * 100)
      : 0;

    // ----- Mana Points (same per-class-item summation as HP above) -----
    // A category with its own mpPerLevel formula (Dragon/Celestial —
    // see LAST_ARC.creatureCategoryBenefits) replaces the normal per-
    // class manaDie summation entirely: MP becomes that formula's result
    // times the actor's total level, ignoring whatever Class items would
    // otherwise contribute (miscMax/technickMpBonus still apply on top,
    // same as for anyone else).
    const mndMod = system.attributes.mnd.mod;
    const mpMax = categoryBenefits.mpPerLevel
      ? categoryBenefits.mpPerLevel(mndMod) * level
      : classEntries.reduce((sum, c) => {
        const lvl = c.level ?? 1;
        const perLevel = Math.max(1, c.manaDie.perLevel + mndMod);
        const mp = c === startingClass
          ? c.manaDie.start + mndMod + perLevel * (lvl - 1)
          : perLevel * lvl;
        return sum + mp + (c.featureMpBonus ?? 0);
      }, 0);
    system.resources.mp.max = Math.max(0, mpMax + (system.resources.mp.miscMax ?? 0) + technickMpBonus);

    // Curse: Dim (Chapter 13): "may never have more than 1/2 its max
    // MP" — same reasoning as Withering above.
    if (this.statuses?.has("cursedDim")) {
      system.resources.mp.max = Math.floor(system.resources.mp.max / 2);
    }
    // Temporary MP (Self-Sacrifice) may hold MP above the maximum for a while.
    system.resources.mp.temp = Math.max(0, Number(this.getFlag(game.system.id, "tempMp")?.amount) || 0);
    system.resources.mp.value = Math.clamp(system.resources.mp.value, 0, system.resources.mp.max + system.resources.mp.temp);
    // Fill percentage for the header's MP bar — same as hp.pct above.
    system.resources.mp.pct = system.resources.mp.max > 0
      ? Math.round((system.resources.mp.value / system.resources.mp.max) * 100)
      : 0;

    // ----- Break Threshold: Fortitude Defence + size bonus + misc
    // (Chapter 10) — read straight off the dropped Size item now (see
    // item-size.mjs) rather than a config table keyed by sizeKey. -----
    // Beau Capriccio / Vigil's Overture: "allies may choose to use your
    // Perform check in place of their Will (Fort) Defence" (p.156-157).
    for (const key of ["will", "fortitude"]) {
      const floor = defenceFloor(this, key);
      if (Number.isFinite(floor) && floor > system.defences[key].total) system.defences[key].total = floor;
    }
    const sizeBonus = sizeItem?.system.breakThresholdBonus ?? 0;
    system.breakThreshold.sizeBonus = sizeBonus;
    system.breakThreshold.techBonus = technickBreakThresholdBonus;
    system.breakThreshold.total = system.defences.fortitude.total + sizeBonus + (system.breakThreshold.misc ?? 0) + technickBreakThresholdBonus;

    // ----- Tame (Ranger): "your pet may use your Will Defence in place of
    // its own, if higher" (helpers/pets.mjs). -----
    const petOwnerUuid = this.getFlag(game.system.id, "petOf");
    if (petOwnerUuid) {
      const owner = fromUuidSync(petOwnerUuid);
      const ownerWill = hasItemNamed(owner, "talent", "Tame") ? owner.system?.defences?.will?.total : null;
      if (typeof ownerWill === "number" && ownerWill > system.defences.will.total) {
        system.defences.will.total = ownerWill;
        system.defences.will.fromOwner = true;
      }
    }

    // Class-Skill restriction (Chapter 16 Beast baseline, p.277, plus
    // each category's own classSkills/classSkillsAdd override — see
    // LAST_ARC.creatureCategoryBenefits): resolves to null/null (every
    // key eligible) for anything that isn't a restricted Beast, so the
    // isClassSkill checks below are a no-op for Characters/NPCs and for
    // "classSkills: 'all'" categories like Celestial.
    const classSkillSets = resolveClassSkills(categoryBenefits);

    // Zodiac System (Chapter 17 optional rule): +2 to the Star Sign's
    // associated skills.
    const zodiacSkillBonus = starSignSkillBonus(this);

    // ----- Skills (including Break Gauge penalty, and Armour Check
    // Penalty for the subset of skills Chapter 5's table flags). -----
    for (const [key, skill] of Object.entries(LAST_ARC.skills)) {
      const target = system.skills[key];
      const attrMod = system.attributes[skill.attribute].mod;
      // A restricted Beast's Trained checkbox only mechanically applies
      // to a skill within its category's own class-skill list — checked
      // but ineligible is treated as untrained, never disabled outright
      // (the GM can still flip it; see actor-sheet.mjs's context.skills
      // isClassSkill for the sheet's own "not a class skill" indicator).
      const isClassSkill = !classSkillSets.skills || classSkillSets.skills.has(key);
      const trainedBonus = (target.trained && isClassSkill) ? LAST_ARC.trainedSkillBonus : 0;
      const armourPenalty = LAST_ARC.armorCheckPenaltySkills.includes(key) ? armorCheckPenalty : 0;
      // Beast Size Modifiers (Chapter 16): "All beasts apply a size
      // modifier to their... Stealth checks."
      const beastStealthMod = (key === "stealth") ? (beastSizeMods.stealth ?? 0) : 0;
      // Swarm/Pack "Skill checks gain a +5 bonus" / Horde +10.
      const swarmSkillBonus = swarmTier === 2 ? 10 : (swarmTier === 1 ? 5 : 0);
      target.attribute = skill.attribute;
      target.isClassSkill = isClassSkill;
      // Kept on derived data (rather than only folded into total) so the
      // sheet can explain, via a hover tooltip, why e.g. Stealth's Total
      // doesn't match "attribute mod + trained + misc" at a glance — see
      // context.skills in actor-sheet.mjs.
      target.sizeBonus = beastStealthMod;
      target.zodiacBonus = zodiacSkillBonus[key] ?? 0;
      // Skill check = d20 + 1/2 character level + attribute + trained +
      // misc (Chapter 5, p.58).
      target.total = system.levelBonus + attrMod + trainedBonus + (target.misc ?? 0) + system.breakGauge.penalty + armourPenalty + beastStealthMod + swarmSkillBonus + target.zodiacBonus
        + (injuries.checkPenalty[skill.attribute] ?? 0);
    }

    // ----- Skill fields (Chapter 5): each Lore field / Perform category is
    // its own skill. It starts from the base skill's untrained total (so
    // every general bonus to Lore or Perform still applies), then adds its
    // own Trained bonus, misc, and any gear bonus for that field. -----
    // Educated (Academic talent): "+5 bonus to all untrained Lore skills,
    // or a +2 if trained but not focused."
    const educated = hasTalent("Educated");
    const loreFocused = technickItems.some(t => itemKey(t).startsWith("skill-focus-lore"));
    system.skillFieldTotals = (system.skillFields ?? []).map((f, index) => {
      const base = system.skills[f.skill];
      if (!base) return { ...f, index, total: 0 };
      const baseTrained = (base.trained && base.isClassSkill) ? LAST_ARC.trainedSkillBonus : 0;
      const label = LAST_ARC.skillFields[f.skill]?.[f.field] ?? f.field;
      const total = base.total - baseTrained + (f.trained ? LAST_ARC.trainedSkillBonus : 0) + (f.misc ?? 0)
        + skillFieldBonus(this, f.skill, f.field)
        + ((educated && f.skill === "lore") ? (f.trained ? (loreFocused ? 0 : 2) : 5) : 0);
      return { ...f, index, label, total };
    });

    // Grabbed: "These penalties stack for each creature grabbing the
    // target" (p.161). The Grabbed status gives the first -2; each other
    // grabber on record (helpers/grab.mjs) adds another.
    const grabStack = -2 * Math.max(0, grabberCount(this) - 1);
    // ----- Weapon Skills (Chapter 5): non-proficient use applies a flat
    // penalty rather than a Trained bonus; also affected by Break Gauge
    // and Armour Check Penalty (every Weapon Skill is on that list). -----
    for (const [key, weaponSkill] of Object.entries(LAST_ARC.weaponSkills)) {
      const target = system.weaponSkills[key];
      const attrMod = system.attributes[weaponSkill.attribute].mod;
      // Same class-skill restriction as Skills above, applied to the
      // Proficient checkbox instead of Trained.
      const isClassSkill = !classSkillSets.weaponSkills || classSkillSets.weaponSkills.has(key);
      const proficiencyPenalty = (target.proficient && isClassSkill) ? 0 : LAST_ARC.nonProficientWeaponPenalty;
      target.attribute = weaponSkill.attribute;
      target.isClassSkill = isClassSkill;
      // Weapon Skills "follow the same rules as any other skill" (p.77),
      // half character level included.
      target.total = system.levelBonus + attrMod + proficiencyPenalty + (target.misc ?? 0) + system.breakGauge.penalty + armorCheckPenalty
        + (GRAB_STACK_SKILLS.includes(key) ? grabStack : 0);
    }

    // ----- Initiative & damage bonus -----
    // Improved Initiative (Chapter 6) steps the die down one notch per
    // owned copy (d12 -> d10 -> d8 -> d6 -> d4 -> d3), never past d3.
    // A category with its own initiativeDie (Beast baseline's flat d8,
    // p.277) replaces the classes' initiative die (below) before
    // any Improved Initiative stepping is applied.
    // A multiclassed character takes the higher of their base classes'
    // initiative dice (p.54 — Rogue d4 + Ranger d8 rolls d8). Advanced
    // Classes have no initiative die of their own in Chapter 12, so
    // they're left out.
    const INITIATIVE_DIE_STEPS = ["d12", "d10", "d8", "d6", "d4", "d3"];
    const classInitiativeIndices = classEntries
      .filter(c => c.type !== "advancedClass")
      .map(c => INITIATIVE_DIE_STEPS.indexOf(c.initiativeDie))
      .filter(i => i !== -1);
    const classInitiativeDie = classInitiativeIndices.length
      ? INITIATIVE_DIE_STEPS[Math.min(...classInitiativeIndices)]
      : DEFAULT_CLASS.initiativeDie;
    let initiativeDieIndex = INITIATIVE_DIE_STEPS.indexOf(categoryBenefits.initiativeDie ?? classInitiativeDie);
    if (initiativeDieIndex === -1) initiativeDieIndex = INITIATIVE_DIE_STEPS.indexOf("d10");
    initiativeDieIndex = Math.min(INITIATIVE_DIE_STEPS.length - 1, initiativeDieIndex + technickInitiativeStepDown);
    system.initiative.die = INITIATIVE_DIE_STEPS[initiativeDieIndex];
    system.initiative.total = (system.initiative.misc ?? 0);
    system.damageBonus = system.levelBonus + (system.damageBonusMisc ?? 0);

    // ----- Second Wind (Chapter 10) automated Technick contributions —
    // added as separate derived properties (never overwriting the
    // player-editable schema fields directly, same as Defences' misc-vs-
    // total split above) so re-saving the sheet can never bake the
    // Technick bonus permanently into the stored base value:
    //  - maxPerDayTotal: the schema's own maxPerDay (misc/manual — use it
    //    for anything this system doesn't auto-detect, e.g. homebrew or
    //    racial bonuses) plus 1 per owned "Extra Second Wind" technick.
    //  - effectiveUnlimitedPerEncounter: true once "Hale and Hearty" is
    //    owned, OR the manual unlimitedPerEncounter toggle is on.
    system.secondWind.maxPerDayTotal = (system.secondWind.maxPerDay ?? 1) + technickSecondWindMaxBonus;
    system.secondWind.effectiveUnlimitedPerEncounter = !!system.secondWind.unlimitedPerEncounter || technickHasHaleAndHearty;

    // ----- Action Economy availability (Chapter 10) -----
    // A slot is "available" as a given category if either its own named
    // slot is unused, or a higher, still-unused slot could downgrade
    // into it (Primary -> Secondary/Minor; Secondary -> Minor).
    const econ = system.actionEconomy;
    econ.primaryAvailable = !econ.primaryUsed;
    econ.secondaryAvailable = !econ.secondaryUsed || !econ.primaryUsed;
    econ.minorAvailable = !econ.minorUsed || !econ.secondaryUsed || !econ.primaryUsed;
    econ.allOutAvailable = !econ.primaryUsed && !econ.secondaryUsed && !econ.minorUsed;

    // ----- Slow (Chapter 13) — "movement is reduced by 1/2..., to a
    // minimum of 1 square." Applied last, directly to each of
    // system.speed's five movement types (the same raw fields Grabbed's
    // own ActiveEffect OVERRIDE already targets — see that status's own
    // registerStatusEffect comment), since a proportional floor-of-1
    // halving isn't expressible as an ActiveEffect change. Grabbed's
    // speed-0 overrides, if also active, have already been applied to
    // system.speed by Foundry before this runs, so a Grabbed-and-Slowed
    // character correctly stays at 0 rather than being pushed back up to
    // the floor. A movement type already at 0 (unused by this actor, or
    // zeroed by Grabbed) is left alone rather than floored up to 1.
    // -10 to Acrobatics/Athletics is a flat modifier and is handled by
    // real changes on the status itself.
    // Severed Leg (Chapter 10, p.164): "speed... reduced by 1/2" — once
    // per severed leg, applied before Slow so both stack.
    for (let i = 0; i < (system.injuries?.severedLeg ?? 0); i++) {
      for (const key of Object.keys(LAST_ARC.movementTypes)) {
        system.speed[key] = Math.floor(system.speed[key] / 2);
      }
    }

    // Encumbrance and Slow together (helpers/encumbrance.mjs): the
    // penalties add up rather than multiply.
    applySpeedPenalties(system.speed, Object.keys(LAST_ARC.movementTypes), {
      encumbranceLevel: system.encumbrance?.level ?? 0,
      slowed: !!this.statuses?.has("slowed")
    });

    // Riding (helpers/riding.mjs): "If you are mounted..., use the base
    // speed of the mount" — the mount's own speeds, after its own
    // Slow or injuries, in place of the rider's.
    const mount = (typeof game !== "undefined" && game.ready) ? ridingMount(this) : null;
    if (mount && mount !== this && mount.system?.speed) {
      for (const key of Object.keys(LAST_ARC.movementTypes)) system.speed[key] = mount.system.speed[key] ?? 0;
    }
  }

  /* -------------------------------------------- */
  /*  Rolls                                        */
  /* -------------------------------------------- */

  /**
   * Roll a raw attribute check: d20 + attribute modifier + Break Gauge penalty.
   * @param {string} attributeKey  e.g. "str"
   */
  async rollAttribute(attributeKey) {
    const attr = this.system.attributes[attributeKey];
    const label = game.i18n.localize(LAST_ARC.attributes[attributeKey]);
    // Aid Another's +2 (helpers/combat-assist.mjs), used up by this check.
    const aid = aidCheckRules(this, attributeKey);
    if (aid.length) await useAidCheck(this, aid);
    return rollLastArcCheck({
      actor: this,
      parts: ["@mod"],
      data: { mod: attr.mod + (attr.misc ?? 0) + this.system.breakGauge.penalty + (this.system.injuries?.checkPenalty?.[attributeKey] ?? 0) + (aid.length ? 2 : 0) },
      flavor: game.i18n.format("LASTARC.RollAttributeCheck", { attribute: label }) + (aid.length ? ` (Aid Another +2)` : "")
    });
  }

  /**
   * Roll a skill check: d20 + attribute modifier + trained bonus + misc.
   * @param {string} skillKey  e.g. "stealth"
   */
  async rollSkill(skillKey) {
    const skill = this.system.skills[skillKey];
    const label = game.i18n.localize(LAST_ARC.skills[skillKey].label);
    // Trained only (Chapter 5, p.60), then Take 10/20 out of combat (p.59).
    const trained = !!skill.trained && skill.isClassSkill !== false;
    // Legerdemain, Honeyed Words, Lay on Hands: another, higher skill in
    // its place (helpers/combat-talents.mjs). That skill's training counts.
    const swap = skillSwap(this, skillKey);
    const swapTrained = !!swap && !!this.system.skills?.[swap.skill]?.trained;
    const refused = untrainedRefusal(this, skillKey, trained || swapTrained);
    // Jack of All Trades: once per day, a check that needs training anyway.
    if (refused && !(await useJackOfAllTrades(this, label))) {
      ui.notifications?.warn(refused);
      return null;
    }
    const take = await askTakeOption(this, skillKey, label);
    if (take === null) return null;
    const untrained = untrainedNote(this, skillKey, trained);
    // Snipe (Chapter 5): right after a ranged attack this turn, offer the
    // -10 (Scout's Bow: -5) to stay hidden, pre-ticked.
    const extra = (skillKey === "stealth" && this.getFlag(game.system.id, "rangedAttackThisTurn"))
      ? [{ source: game.i18n.localize("LASTARC.Snipe"), value: snipePenalty(this), label: game.i18n.localize("LASTARC.SnipeLabel"), checked: true }]
      : [];
    // Sneaking after moving more than half your speed this turn (helpers/movement-talents.mjs).
    extra.push(...sneakMovementRules(this, skillKey));
    // Accelerated Climbing's -5, offered on a climb check (helpers/climbing.mjs).
    extra.push(...climbCheckRules(this, skillKey));
    // Aid Another's +2, offered pre-ticked (helpers/combat-assist.mjs).
    extra.push(...aidCheckRules(this, skillKey));
    // Ham-Fisted (Orc): intimidate with Str in place of Chr.
    extra.push(...hamFistedOption(this, skillKey));
    // Hunter's Mark (Shikari): the bonus on checks against the marked target.
    extra.push(...huntersMarkSkillRules(this));
    // Attitude (Persuasion and Deception against one targeted NPC or
    // beast): Deception's attitude modifier and Outwit; Persuasion's
    // Change Attitude, Barter and Intimidate (helpers/attitudes.mjs).
    const attitude = await attitudeCheckOptions(this, skillKey);
    extra.push(...attitude.rules);
    const situational = await askSituationalBonus(this, skillKey, label, extra);
    if (situational === null) return null;
    applyAttitudeModifier(attitude.context, situational);
    noteClimbPicked(this, situational.picked);
    await useAidCheck(this, situational.picked);
    const swapNote = swap ? `<div class="attack-note">${game.i18n.format("LASTARC.TalentSkillSwap", {
      talent: swap.talent, skill: game.i18n.localize(LAST_ARC.skills[swap.skill]?.label ?? swap.skill) })}</div>` : "";
    const flavor = game.i18n.format("LASTARC.RollSkillCheck", { skill: label }) + situational.note + (untrained ? `<div class="attack-note">${untrained}</div>` : "") + swapNote;
    const skillTotal = swap?.total ?? skill.total;
    const roll = take
      ? await takeCheck({ actor: this, take, total: skillTotal + situational.value, flavor })
      : await rollLastArcCheck({
        actor: this,
        parts: ["@total"],
        data: { total: skillTotal + situational.value },
        flavor,
        // Curse: Misfortune (Chapter 13) automatically forces a reroll-
        // keep-lower on "attack rolls and skill checks" — this is a real
        // named Skill check, so it's in scope (rollAttribute/
        // rollWeaponSkill/rollDefence below deliberately are not).
        misfortuneApplies: true
      });
    await resolveAttitudeChange(this, attitude.context, situational.picked, roll?.total);
    return roll;
  }

  /**
   * Roll one Lore field or Perform category (system.skillFields[index]).
   * @param {number} index
   */
  async rollSkillField(index) {
    const field = this.system.skillFieldTotals?.[index];
    if (!field) return null;
    const label = `${game.i18n.localize(LAST_ARC.skills[field.skill]?.label ?? field.skill)} (${field.label})`;
    // Trained only (Chapter 5, p.60), then Take 10/20 out of combat (p.59).
    const refused = untrainedRefusal(this, field.skill, !!field.trained);
    if (refused && !(await useJackOfAllTrades(this, label))) {
      ui.notifications?.warn(refused);
      return null;
    }
    const take = await askTakeOption(this, field.skill, label);
    if (take === null) return null;
    const untrained = untrainedNote(this, field.skill, !!field.trained);
    const situational = await askSituationalBonus(this, field.skill, label, aidCheckRules(this, field.skill));
    if (situational === null) return null;
    await useAidCheck(this, situational.picked);
    const flavor = game.i18n.format("LASTARC.RollSkillCheck", { skill: label }) + situational.note + (untrained ? `<div class="attack-note">${untrained}</div>` : "");
    if (take) return takeCheck({ actor: this, take, total: field.total + situational.value, flavor });
    const roll = await rollLastArcCheck({
      actor: this,
      parts: ["@total"],
      data: { total: field.total + situational.value },
      flavor,
      misfortuneApplies: true
    });
    // Bloodstring Lyre: a natural 1 on a Perform (Instrument) check.
    if (field.skill === "perform") {
      const source = await persistentBreakOnNatural1(this, field.field, roll?.dice?.[0]?.total);
      if (source) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="last-arc-attack"><div class="attack-note">${
        game.i18n.format("LASTARC.GearPersistentBreak", { item: source, name: this.name })}</div></div>` });
    }
    return roll;
  }

  /**
   * Roll a standalone Weapon Skill check (Chapter 5): d20 + attribute
   * modifier + proficiency penalty (if any) + misc + Break Gauge penalty.
   * Note: this is a plain check for reference (e.g. "what's my bonus?");
   * the special natural-1/natural-20 attack-resolution rules only apply
   * when actually attacking with a weapon Item — see dice.mjs's
   * rollWeaponAttack for that.
   * @param {string} weaponSkillKey  e.g. "oneHanded"
   */
  async rollWeaponSkill(weaponSkillKey) {
    const weaponSkill = this.system.weaponSkills[weaponSkillKey];
    const label = game.i18n.localize(LAST_ARC.weaponSkills[weaponSkillKey].label);
    return rollLastArcCheck({
      actor: this,
      parts: ["@total"],
      data: { total: weaponSkill.total },
      flavor: game.i18n.format("LASTARC.RollSkillCheck", { skill: label })
    });
  }

  /**
   * Roll one of the character's three Defences as a passive/opposed value,
   * or as an active d20 roll (e.g. for a Save-style prompt).
   * @param {string} defenceKey  e.g. "reflex"
   */
  async rollDefence(defenceKey) {
    const def = this.system.defences[defenceKey];
    const label = game.i18n.localize(LAST_ARC.defences[defenceKey].label);
    return rollLastArcCheck({
      actor: this,
      parts: ["@total"],
      data: { total: def.total - 10 - this.system.details.level }, // isolate the modifier portion
      flavor: game.i18n.format("LASTARC.RollDefenceCheck", { defence: label })
    });
  }

  /**
   * Roll initiative-die based combat initiative (class die + misc).
   */
  /**
   * Roll initiative-die based combat initiative (class die + misc).
   * Also syncs the result into the active Combat Tracker: if this
   * actor's token isn't already a combatant, it's added first (the
   * same effect as the token HUD's "Toggle Combat State"), mirroring
   * the sheet button's behaviour to the Tracker's own Roll Initiative
   * icon so either one keeps things in sync.
   */
  async rollLastArcInitiative() {
    const { die, misc } = this.system.initiative;
    // En Garde (Sabreur): roll the die twice, keep the better.
    const roll = await new Roll(`${initiativeDieFormula(this, die)} + @misc`, { misc }).evaluate();
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.localize("LASTARC.RollInitiative")
    });

    const combat = game.combat;
    if (combat) {
      let combatant = combat.getCombatantByActor(this.id);
      if (!combatant) {
        const token = this.getActiveTokens()[0];
        if (token) {
          await token.document.toggleCombatant(true);
          combatant = combat.getCombatantByActor(this.id);
        }
      }
      if (combatant) await combatant.update({ initiative: roll.total });
    }

    return roll;
  }

  /**
   * Move the character's Break Gauge position up or down by one step,
   * clamped to the 0–5 track (Chapter 10).
   * @param {number} delta  +1 to move up (recover), -1 to move down (break).
   */
  async shiftBreakGauge(delta) {
    const current = this.system.breakGauge.value;
    let next = Math.min(5, Math.max(0, current + delta));
    // Persistent steps from injuries (Chapter 10: "a recovery action will
    // not work if the Break Gauge penalty is persistent") — recovery can't
    // climb above them until the injury effect is removed.
    const persistentFloor = this.system.injuries?.persistentSteps ?? 0;
    if (delta < 0 && next < persistentFloor) {
      next = Math.min(current, persistentFloor);
      if (next === current) {
        ui.notifications?.warn(game.i18n.format("LASTARC.BreakGaugePersistentBlocked", { name: this.name }));
        return;
      }
    }
    if (next === current) return;
    return this.update({ "system.breakGauge.value": next });
  }

  /**
   * Apply a single instance of damage to this actor's HP (Chapter 10):
   * subtracts this actor's total Damage Reduction from the raw amount
   * (never below 0), then reduces current HP by what's left, clamped to
   * 0..max.
   *
   * Also implements the Break Threshold trigger (Chapter 10: "A single
   * instance of damage that beats one's Break Threshold moves them one
   * (-1) step down the Break Gauge. No matter how much damage is taken,
   * you only move -1 step down the Break Gauge, unless otherwise
   * stated."): if the post-DR amount meets or beats this actor's Break
   * Threshold, the Break Gauge worsens by exactly one step, however far
   * over the threshold the hit was.
   *
   * When a Break-Threshold-beating hit lands while the target is at,
   * or reduced to, 0 HP (`lethalRisk`), the death prompt card from
   * helpers/injuries.mjs is posted: the owner either spends a Hero Point
   * (unconscious + Injury & Dismemberment roll) or accepts death. The
   * system never kills a character without that click.
   *
   * Also wakes a Sleeping creature (Chapter 13: "Any damage wakes the
   * creature, unless the damage is from a poison or effect that was
   * applied to the target beforehand") — pass `wakesSleeper: false` for
   * that specific case (see dice.mjs's rollPoisonEffect, which always
   * does). Every other damage source wakes them by default.
   *
   * Damage Modifiers (Chapter 11): a `damageType` (one of LAST_ARC.
   * damageTypes) is checked against this actor's system.damageAffinities
   * *before* Damage Reduction. Immunity ("suffer no damage or effects
   * from sources to which they are immune") short-circuits entirely —
   * no HP change, no Break Gauge shift, nothing — since this system
   * doesn't separately track "secondary effects" of a hit to suppress.
   * Resistance halves the raw amount; Weakness multiplies it by 1.5;
   * "if a creature is both resistant and weak... apply weakness first"
   * nets an effective x0.75 when both apply. No `damageType` (the
   * default) skips this entirely, e.g. for poison/generic damage that
   * isn't one of the book's elemental/physical types.
   *
   * @param {number} rawAmount           The rolled damage total, before affinities/Damage Reduction.
   * @param {object} [options]
   * @param {boolean} [options.ignoreDR] Skip the Damage Reduction subtraction entirely.
   * @param {boolean} [options.wakesSleeper] Whether this damage wakes a Sleeping target if it deals any (default true).
   * @param {string|null} [options.damageType] A LAST_ARC.damageTypes key to check against system.damageAffinities.
   * @param {boolean} [options.area] Damage from an area effect (the Evasive talent halves it).
   * @returns {Promise<{rawAmount:number, damageReduction:number, damageDealt:number, hpBefore:number, hpAfter:number, tempBefore:number, tempAfter:number, absorbedByTemp:number, beatsThreshold:boolean, gaugeShifted:boolean, lethalRisk:boolean, affinity:string, immune:boolean}>}
   */
  async applyDamage(rawAmount, { ignoreDR = false, drIgnore = 0, thresholdShift = 0, wakesSleeper = true, damageType = null, ranged = false, forceWeak = false, thresholdBeforeDR = false, noLink = false, area = false } = {}) {
    if (!this.isOwner) return relayActorCall(this, "applyDamage", [rawAmount, { ignoreDR, drIgnore, thresholdShift, wakesSleeper, damageType, ranged, forceWeak, thresholdBeforeDR, noLink, area }]);
    // Ironside (Berserker): the damage waits until the end of their next turn.
    if (rawAmount > 0 && ironsideHolding(this)) {
      return holdIronsideDamage(this, rawAmount, { ignoreDR, drIgnore, thresholdShift, wakesSleeper, damageType, ranged, forceWeak, thresholdBeforeDR, noLink, area });
    }
    // Curse: Agony makes every hit "weak" (helpers/status-immunity.mjs).
    let affinity = damageAffinityFor(this, damageType);
    // A slayer weapon "treats" its quarry as weak (gear-rules.mjs#slayerApplies).
    if (forceWeak && affinity !== "immune") affinity = "weak";

    if (affinity === "immune") {
      const hp = this.system.resources.hp;
      return {
        rawAmount,
        damageReduction: 0,
        damageDealt: 0,
        hpBefore: hp.value,
        hpAfter: hp.value,
        tempBefore: hp.temp ?? 0,
        tempAfter: hp.temp ?? 0,
        absorbedByTemp: 0,
        beatsThreshold: false,
        gaugeShifted: false,
        lethalRisk: false,
        affinity,
        immune: true
      };
    }

    let adjustedAmount = rawAmount;
    if (affinity === "weak") adjustedAmount *= 1.5;
    if (affinity === "resistant") adjustedAmount *= 0.5;

    // Incorporeal (Chapter 16 Additional Trait): "takes 1/2 damage from
    // physical damage" — applied after Weakness/Resistance, before DR,
    // same ordering as everything else here.
    const PHYSICAL_DAMAGE_TYPES = ["slashing", "piercing", "bludgeoning"];
    if (isIncorporeal(this) && PHYSICAL_DAMAGE_TYPES.includes(damageType)) {
      adjustedAmount *= 0.5;
    }
    // Evasive (Footpad talent): half damage from an area effect that beat
    // this creature's Ref Defence, in light or no armour, and not while
    // denied its Agi to Ref (helpers/talents.mjs).
    const evasive = area && evasiveApplies(this);
    if (evasive) adjustedAmount *= 0.5;

    // Gear rules: extra DR at or below 1/4 HP, or against ranged weapons
    // (helpers/gear-rules.mjs#extraDR).
    // drIgnore: "ignore N DR" (Swordplay's counterattacks), never below 0.
    // Expose / Shear (Spellbreaker): physical / elemental damage ignores 5 DR per mark.
    drIgnore += exposedDrIgnore(this, damageType);
    // "Unaspected damage ignores DR" (Chapter 10, p.169).
    const skipDR = ignoreDR || damageType === "unaspected";
    // Protect, Shell, Ward, Barrier: DR against physical or elemental damage (helpers/spell-effects.mjs).
    const fromSpells = skipDR ? { value: 0, effects: [] } : spellDR(this, damageType);
    const dr = skipDR ? 0 : Math.max(0, (this.system.damageReduction?.total ?? 0) + extraDR(this, { ranged }).value + fromSpells.value - drIgnore);
    // "Regardless of DR, successful attacks will always deal a minimum of
    // 1 point of damage" / "damage reduction can never reduce damage
    // below 1" (p.163, 169): anything that still deals damage deals 1+.
    const roundedAmount = Math.round(adjustedAmount);
    const damageDealt = roundedAmount > 0 ? Math.max(1, roundedAmount - dr) : 0;
    // "Physical damage reduces this effect's DR by 5 if the damage exceeds your DR."
    if (fromSpells.effects.length) {
      const drNotes = await erodeSpellDR(this, fromSpells.effects, roundedAmount, dr);
      if (drNotes.length) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="last-arc-attack">${drNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
    }

    const hp = this.system.resources.hp;
    const hpMax = hp.max ?? hp.value;
    const hpBefore = hp.value;

    // Temporary HP (5E-style) absorbs damage first, before real HP is
    // touched — same convention D&D 5E uses, and the only way this
    // system's own "not affected by temporary HP" Curse comment (see
    // _prepareCharacterData) makes sense as a carve-out. Whatever's left
    // over after temp HP is exhausted comes off hp.value as normal.
    const tempBefore = hp.temp ?? 0;
    const absorbedByTemp = Math.min(tempBefore, damageDealt);
    const tempAfter = tempBefore - absorbedByTemp;
    // Life Link / Life Bond (Evoker) may move damage that would drop this
    // actor to 0 HP onto its summoner or elemental (helpers/summoning.mjs).
    const remainingDamage = noLink ? damageDealt - absorbedByTemp : await redirectLinkedDamage(this, damageDealt - absorbedByTemp);
    const hpAfter = Math.max(0, Math.min(hpMax, hpBefore - remainingDamage));

    // thresholdShift: "treat the target's Break Threshold as 10 lower" (Estoc's counterattacks).
    const threshold = (this.system.breakThreshold?.total ?? Infinity) + thresholdShift;
    // Mighty Charge checks the Threshold against the damage before DR.
    const thresholdDamage = thresholdBeforeDR ? Math.round(adjustedAmount) : damageDealt;
    const beatsThreshold = thresholdDamage > 0 && thresholdDamage >= threshold;
    // Undying Revenant (Vampyrism): holy or fire damage that beats the Threshold stops the next fast healing.
    await revenantHit(this, damageType, beatsThreshold);

    const updateData = {
      "system.resources.hp.value": hpAfter,
      "system.resources.hp.temp": tempAfter
    };

    let gaugeShifted = false;
    if (beatsThreshold) {
      const currentGauge = this.system.breakGauge.value;
      const nextGauge = Math.min(5, currentGauge + 1);
      if (nextGauge !== currentGauge) {
        updateData["system.breakGauge.value"] = nextGauge;
        gaugeShifted = true;
      }
    }

    // The last damage taken, for talents that change it after the fact
    // (Mana Wall, Palisade, Intercession, Negate Spell): enough to work
    // out what a halved or resisted hit would have dealt instead.
    const combat = game.combat;
    updateData[`flags.${game.system.id}.lastDamage`] = {
      adjusted: Math.round(adjustedAmount), dr, dealt: damageDealt, threshold, thresholdBeforeDR,
      hpBefore, tempBefore, hpLost: hpBefore - hpAfter, tempLost: absorbedByTemp, stepped: gaugeShifted, damageType, area,
      turnKey: combat?.started ? `${combat.id}.${combat.round}.${combat.turn}` : null, reduced: false
    };
    // Falling to 0 HP (Chapter 10, p.164): "you are immediately moved to
    // the bottom of the Break Gauge and fall unconscious", and falling
    // unconscious leaves you prone. Only on the hit that takes the last
    // HP; vehicles keep their own disabled rules.
    // A reaction that later gives the HP back (Block, Palisade...) undoes
    // this too: see `downed` and #_preUpdate.
    // Unstoppable (Berserker): "While raging, you do not fall unconscious
    // at 0 HP and are not immediately moved to the bottom of the Break
    // Gauge." resetActions limits the turn to a primary action.
    const unstoppable = isRaging(this) && this.items.some(i => i.type === "talent" && isNamed(i, "Unstoppable"));
    const droppedToZero = hpBefore > 0 && hpAfter <= 0 && ["character", "npc", "beast"].includes(this.type) && !unstoppable;
    if (droppedToZero) {
      const added = ["unconscious", "prone"].filter(id => !this.statuses?.has(id));
      updateData[`flags.${game.system.id}.lastDamage`].downed = {
        gaugeBefore: updateData["system.breakGauge.value"] ?? this.system.breakGauge.value,
        statuses: added
      };
      updateData["system.breakGauge.value"] = 5;
      await this.update(updateData);
      for (const statusId of added) await this.toggleStatusEffect(statusId, { active: true });
      // A new knockout counts its 10 turns to the wake check from 0.
      await resetKnockout(this);
    } else {
      await this.update(updateData);
    }

    if (damageDealt > 0 && wakesSleeper && this.statuses?.has("asleep")) {
      await this.toggleStatusEffect("asleep", { active: false });
    }
    // Charm (Chapter 8): "Should the creature be attacked, take damage, or
    // be moved down the Break Gauge by you or an ally, the effect ends."
    // Any damage ends it here (who dealt it isn't tracked); an attack
    // that misses is a GM call.
    if (damageDealt > 0 && this.statuses?.has("charmed")) {
      await this.toggleStatusEffect("charmed", { active: false });
    }
    // Climbing (Athletics, p.63): "Should you take damage while climbing,
    // you must make a new Athletics check" (helpers/climbing.mjs).
    if (damageDealt > 0 && this.statuses?.has("climbing")) await climbDamageCard(this);
    // Balancing (Acrobatics, p.60): "If you take damage while balancing,
    // you must immediately make another Acrobatics check" (helpers/balancing.mjs).
    if (damageDealt > 0 && this.statuses?.has("balancing")) await balanceDamageCard(this);

    const lethalRisk = beatsThreshold && (hpBefore <= 0 || hpAfter <= 0);
    if (lethalRisk) await promptLethalBlow(this);

    return {
      rawAmount,
      damageReduction: dr,
      damageDealt,
      hpBefore,
      hpAfter,
      tempBefore,
      tempAfter,
      absorbedByTemp,
      beatsThreshold,
      gaugeShifted,
      lethalRisk,
      affinity,
      evasive,
      immune: false
    };
  }

  /**
   * Drain a flat amount of this actor's MP (e.g. Scamp's Nocturne,
   * Chapter 9's bardic performance that drains an enemy's mana) — a
   * plain subtraction, clamped to 0, with no Damage Reduction or Break
   * Gauge interaction (the book only describes those for HP damage).
   *
   * @param {number} rawAmount  The rolled amount to remove.
   * @returns {Promise<{rawAmount:number, mpBefore:number, mpAfter:number, mpLost:number}>}
   */
  async applyMpLoss(rawAmount) {
    if (!this.isOwner) return relayActorCall(this, "applyMpLoss", [rawAmount]);
    const mp = this.system.resources.mp;
    const mpBefore = mp.value;
    const mpAfter = Math.max(0, mpBefore - Math.max(0, Math.round(rawAmount)));
    await this.update({ "system.resources.mp.value": mpAfter });
    return { rawAmount, mpBefore, mpAfter, mpLost: mpBefore - mpAfter };
  }

  /**
   * Apply healing to this actor's HP, clamped to max. Symmetric to
   * applyDamage, but with no Damage Reduction or Break Gauge
   * interaction — healing isn't damage, and the book never describes
   * either applying to it.
   *
   * Two Chapter 13 statuses hijack this entirely:
   *  - Zombify: "Whenever a zombified creature would be healed, they
   *    instead take an equal amount of unaspected damage." — redirected
   *    into applyDamage (ignoring Damage Reduction — this is a magical
   *    reversal, not a physical hit) rather than healing at all.
   *  - Disease: "always treats its current HP as its max HP" — read as
   *    healing simply never taking hold while diseased, so this is a
   *    no-op (and Zombify is checked first, since the book gives it the
   *    more drastic behavior if a creature were somehow both).
   * @param {number} rawAmount  The amount of HP to restore.
   * @returns {Promise<{rawAmount:number, hpBefore:number, hpAfter:number, hpHealed:number}>}
   */
  async applyHealing(rawAmount, { natural = false, ignoreZombify = false } = {}) {
    if (!this.isOwner) return relayActorCall(this, "applyHealing", [rawAmount, { natural, ignoreZombify }]);
    const hp = this.system.resources.hp;
    const hpBefore = hp.value;
    const amount = Math.max(0, Math.round(rawAmount));

    // Necrotic Healing (Necromancer): the caster's white magick ignores zombify.
    if (this.statuses?.has("zombified") && !ignoreZombify) {
      const result = await this.applyDamage(amount, { ignoreDR: true });
      return { rawAmount, hpBefore: result.hpBefore, hpAfter: result.hpAfter, hpHealed: result.hpAfter - result.hpBefore };
    }

    if (this.statuses?.has("diseased")) {
      return { rawAmount, hpBefore, hpAfter: hpBefore, hpHealed: 0 };
    }
    // Vampyrism: no recovery in direct sunlight (helpers/light.mjs).
    if (amount > 0 && sunlightBlocksRecovery(this)) {
      ui.notifications?.info(game.i18n.format("LASTARC.SunlightNoRecovery", { name: this.name }));
      return { rawAmount, hpBefore, hpAfter: hpBefore, hpHealed: 0 };
    }

    const hpAfter = Math.min(hp.max, hpBefore + amount);
    await this.update({ "system.resources.hp.value": hpAfter });
    // Healing from an outside source ends a failed wake check's
    // persistent condition (helpers/unconscious.mjs); resting doesn't.
    if (!natural && amount > 0) await clearPersistentKnockout(this);
    return { rawAmount, hpBefore, hpAfter, hpHealed: hpAfter - hpBefore };
  }

  /**
   * Restore a flat amount of this actor's MP, clamped to max. Symmetric
   * to applyMpLoss.
   * @param {number} rawAmount  The amount of MP to restore.
   * @returns {Promise<{rawAmount:number, mpBefore:number, mpAfter:number, mpRecovered:number}>}
   */
  async applyMpRecovery(rawAmount) {
    if (!this.isOwner) return relayActorCall(this, "applyMpRecovery", [rawAmount]);
    const mp = this.system.resources.mp;
    const mpBefore = mp.value;
    // Vampyrism: no recovery in direct sunlight (helpers/light.mjs).
    if (rawAmount > 0 && sunlightBlocksRecovery(this)) {
      ui.notifications?.info(game.i18n.format("LASTARC.SunlightNoRecovery", { name: this.name }));
      return { rawAmount, mpBefore, mpAfter: mpBefore, mpRecovered: 0 };
    }
    const mpAfter = Math.min(mp.max, mpBefore + Math.max(0, Math.round(rawAmount)));
    await this.update({ "system.resources.mp.value": mpAfter });
    return { rawAmount, mpBefore, mpAfter, mpRecovered: mpAfter - mpBefore };
  }

  /**
   * Take a Second Wind (Chapter 10, p.164-165): a minor action, usable
   * only while at or below half max HP, that heals max(Vit score, 1/4
   * max HP) HP, plus this actor's configured secondWind.bonusHp (see
   * that field's own comment in actor-character.mjs for how to reflect
   * talents/racial traits this system doesn't automatically detect).
   * Refuses (with a notification, taking no action and healing
   * nothing) if the actor is above half HP, has no daily uses left
   * (secondWind.maxPerDayTotal — the manual maxPerDay field plus 1 per
   * owned "Extra Second Wind" technick, see _prepareCharacterData), or
   * — while secondWind.effectiveUnlimitedPerEncounter is off (the manual
   * toggle, automatically true once "Hale and Hearty" is owned) and a
   * combat is active — has already used one this encounter.
   * @returns {Promise<{hpBefore:number, hpAfter:number, hpHealed:number}|null>}
   */
  async takeSecondWind() {
    const system = this.system;
    const hp = system.resources.hp;
    const sw = system.secondWind;

    // A failed wake check: "unable to take recovery actions" (p.164).
    if (isPersistentKnockout(this)) {
      ui.notifications?.warn(game.i18n.format("LASTARC.WakePersistentNoRecovery", { name: this.name }));
      return null;
    }
    // Ethercaste (Gnome, Tinker Gnome): "Gnomes may use a second wind even
    // when unconscious... they move +3 steps on the Break Gauge."
    const unconscious = !!this.statuses?.has("unconscious");
    const ethercaste = unconscious && hasRaceTrait(this, "Ethercaste");
    if (unconscious && !ethercaste) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindUnconscious", { name: this.name }));
      return null;
    }
    // Clemency (Paladin): an ally within 4 squares lets you take it above half HP, for extra HP.
    const clemency = clemencyFor(this);
    if (hp.value > Math.floor(hp.max / 2) && !clemency) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindTooHealthy", { name: this.name }));
      return null;
    }
    if (sw.usedToday >= sw.maxPerDayTotal) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindNoneLeftToday", { name: this.name }));
      return null;
    }
    if (game.combat && !sw.effectiveUnlimitedPerEncounter && sw.usedThisEncounter >= 1) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindNoneLeftEncounter", { name: this.name }));
      return null;
    }

    const spent = await this.spendAction("minor");
    if (!spent) {
      ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
        name: game.i18n.localize("LASTARC.SecondWind"),
        category: game.i18n.localize(LAST_ARC.actionCategories.minor)
      }));
      return null;
    }

    // "Vitality score" is the racially adjusted score, not the raw points.
    const vitScore = system.attributes.vit.total ?? system.attributes.vit.value;
    const quarterMax = Math.floor(hp.max / 4);
    let healAmount = Math.max(vitScore, quarterMax) + (sw.bonusHp ?? 0);
    // Resilient (Orc): "an additional amount of HP equal to 5 + 1/2 their level."
    const resilient = hasRaceTrait(this, "Resilient") ? 5 + Math.floor((Number(system.details.level) || 0) / 2) : 0;

    // Grit ("you may choose to heal twice the amount of HP... may be
    // taken multiple times, granting an additional use per day"): asked
    // each time a daily use remains (system.gritMaxPerDay, from owned
    // copies of the talent).
    const gritLeft = (system.gritMaxPerDay ?? 0) - (sw.gritUsedToday ?? 0);
    const gritAvailable = gritLeft > 0 && await confirmGearRule({
      source: "Grit",
      label: game.i18n.format("LASTARC.GritPrompt", { amount: healAmount * 2, normal: healAmount, left: gritLeft })
    });
    if (gritAvailable) healAmount *= 2;
    if (clemency) healAmount += clemency.bonus;
    healAmount += resilient;

    const result = await this.applyHealing(healAmount, { natural: true });
    const updateData = {
      "system.secondWind.usedToday": sw.usedToday + 1,
      "system.secondWind.usedThisEncounter": sw.usedThisEncounter + 1
    };
    if (gritAvailable) updateData["system.secondWind.gritUsedToday"] = sw.gritUsedToday + 1;
    await this.update(updateData);
    const raceNotes = [];
    if (resilient) raceNotes.push(game.i18n.format("LASTARC.RaceResilientNote", { hp: resilient }));
    if (ethercaste) {
      await this.shiftBreakGauge(-3);
      raceNotes.push(game.i18n.format("LASTARC.RaceEthercasteNote", { name: this.name }));
    }

    const content = `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.SecondWind")}</strong>`
      + `<div class="attack-note">${game.i18n.format("LASTARC.SecondWindHealed", {
          name: this.name, amount: result.hpHealed, hpAfter: result.hpAfter, hpMax: hp.max
        })}</div>${clemency ? `<div class="attack-note">${game.i18n.format("LASTARC.TalentClemency", { name: clemency.source, hp: clemency.bonus })}</div>` : ""}${
        raceNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });

    return result;
  }

  /**
   * Spend a Hero Point (Chapter 10, p.171): a free action to reroll a
   * d20, add 1d6 to a d20 result or a defence, or (see p.165) prevent
   * death by falling unconscious instead and rolling on the Injury and
   * Dismemberment table. This system doesn't automate any of those
   * effects (which one applies is picked in the moment) — it only
   * tracks the daily count against system.heroPoints.maxPerDay (the
   * level-based total, the Heroic technick, and the manual misc field —
   * see LastArcActor#_prepareCharacterData) and posts a chat reminder.
   * Refuses (with a notification, spending nothing) if none are left
   * today.
   * @returns {Promise<{remaining:number}|null>}
   */
  async spendHeroPoint({ freeAction = false } = {}) {
    const hp = this.system.heroPoints;
    if (hp.remaining <= 0) {
      ui.notifications?.warn(game.i18n.format("LASTARC.HeroPointsNoneLeft", { name: this.name }));
      return null;
    }
    // The Hero Point free action (reroll, +1d6, +1d6 defence, prevent
    // death) is "once per turn, even if it is not your turn" (p.171).
    // Only tracked during a running combat.
    const turnKey = freeAction ? currentTurnKey() : null;
    if (turnKey && this.getFlag(game.system.id, "heroPointTurn") === turnKey) {
      ui.notifications?.warn(game.i18n.format("LASTARC.HeroPointOncePerTurn", { name: this.name }));
      return null;
    }
    if (turnKey) await this.setFlag(game.system.id, "heroPointTurn", turnKey);

    let remaining;
    if (hp.temp > 0) {
      await this.setFlag(game.system.id, "tempHeroPoints", hp.temp - 1);
      remaining = hp.remaining - 1;
    } else {
      await this.update({ "system.heroPoints.usedToday": hp.usedToday + 1 });
      remaining = Math.max(0, hp.maxPerDay - (hp.usedToday + 1)) + (hp.temp ?? 0);
    }

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.HeroPoints")}</strong>`
        + `<div class="attack-note">${game.i18n.format("LASTARC.HeroPointSpent", { name: this.name, remaining })}</div>`
        // Curse: Misfortune — "cannot reroll d20 results"; the +1d6 and
        // fall-unconscious uses are still open.
        + (this.statuses?.has("cursedMisfortune")
          ? `<div class="attack-note">${game.i18n.localize("LASTARC.HeroPointMisfortune")}</div>` : "")
        + `</div>`
    });

    return { remaining };
  }

  /**
   * Rest & Recovery (Chapter 10, p.164-165): out-of-combat downtime
   * healing. Restores (Vit modifier + level) x hours HP and (Mnd
   * modifier + level) x hours MP; resting more than 8 hours within a
   * 24-hour period yields no additional benefit, so the hours actually
   * applied are capped at 8. An 8+ hour rest also restores all per-day
   * abilities this system tracks (currently: Second Wind's daily use
   * count).
   *
   * The book also denies HP recovery here to a character suffering a
   * persistent condition or status effect that directly impacts HP or
   * MP (disease, poison, etc.) — detected below via the Diseased and
   * Zombified statuses and any active recurring effect (poison).
   *
   * @param {number} hours  Hours spent resting.
   * @returns {Promise<{hpHealed:number, mpRecovered:number, hoursApplied:number, fullDay:boolean}>}
   */
  async restAndRecover(hours) {
    // "Resting for more than 8 hours within a 24-hour period yields no
    // additional benefit" (p.164): earlier rests in the last 24 hours of
    // world time count toward the 8. The rest that reaches 8 hours in
    // that window restores the per-day abilities.
    const now = Number(game.time?.worldTime) || 0;
    const restLog = (this.getFlag(game.system.id, "restLog") ?? []).filter(r => now - (Number(r.time) || 0) < 86400);
    const restedAlready = Math.min(8, restLog.reduce((sum, r) => sum + (Number(r.hours) || 0), 0));
    const requested = Math.max(0, Math.round(hours) || 0);
    const cappedHours = Math.max(0, Math.min(8 - restedAlready, requested));
    if (cappedHours > 0) await this.setFlag(game.system.id, "restLog", [...restLog, { time: now, hours: cappedHours }]);
    const dayCapped = cappedHours < Math.min(8, requested);
    const system = this.system;
    const level = system.details.level;
    const vitMod = system.attributes.vit.mod;
    const mndMod = system.attributes.mnd.mod;

    // Regeneration (Gawro): 1.5x HP from resting; Rejuvenation (Vampyrism)
    // x2, not stacking with it. Manaflow (High Elf): 1.5x MP.
    const hpRate = restHpRate(this);
    const mpRate = hasRaceTrait(this, "Manaflow") ? 1.5 : 1;
    const hpAmount = Math.max(0, Math.floor((vitMod + level) * cappedHours * hpRate));
    const mpAmount = Math.max(0, Math.floor((mndMod + level) * cappedHours * mpRate));

    // "Characters suffering from persistent conditions or status effects
    // that directly impact their HP or MP, such as disease, zombify,
    // poison, etc. gain no HP from resting" (Chapter 10) — MP recovery
    // isn't mentioned, so only the HP half is blocked here. Poison is
    // detected via any active recurring effect (see
    // helpers/recurring-effects.mjs) rather than a status id, since
    // that's what poison (and, later, Disease-as-a-recurring-effect/
    // spell-DoTs) actually is in this system.
    // Names of whatever is blocking HP recovery, for the chat card.
    const hpBlockers = [
      ...["diseased", "zombified"].filter(id => this.statuses?.has(id)).map(id =>
        game.i18n.localize(CONFIG.statusEffects.find?.(e => e.id === id)?.name ?? id)),
      ...getActiveRecurringEffects(this).map(e => e.name),
      // A failed wake check: "unable to recover HP naturally" (p.164).
      ...(isPersistentKnockout(this) ? [game.i18n.localize("LASTARC.WakePersistentName")] : [])
    ];
    const hasPersistentHpCondition = hpBlockers.length > 0;

    const hpResult = (hpAmount > 0 && !hasPersistentHpCondition)
      ? await this.applyHealing(hpAmount, { natural: true })
      : { hpHealed: 0, hpAfter: system.resources.hp.value };
    const mpResult = mpAmount > 0
      ? await this.applyMpRecovery(mpAmount)
      : { mpRecovered: 0, mpAfter: system.resources.mp.value };

    const fullDay = cappedHours > 0 && restedAlready + cappedHours >= 8;
    if (fullDay && (system.secondWind.usedToday > 0 || system.secondWind.gritUsedToday > 0)) {
      await this.update({ "system.secondWind.usedToday": 0, "system.secondWind.gritUsedToday": 0 });
    }
    if (fullDay && system.heroPoints.usedToday > 0) {
      await this.update({ "system.heroPoints.usedToday": 0 });
    }
    // Daily summon uses (each Aeon once per day, Astral Conduit, Astral
    // Flow — see helpers/summoning.mjs) come back after a full day's rest.
    if (fullDay && this.getFlag(game.system.id, "summonDaily")) {
      await this.unsetFlag(game.system.id, "summonDaily");
    }
    // Once-per-day talents (Focused Spell, Indomitable — helpers/talents.mjs).
    if (fullDay) await resetTalentUses(this, "day");
    // Drain Blood's persistent steps "only clear after eight hours of rest".
    if (fullDay) await clearDrainBloodSteps(this);
    // A Last Resort (Chapter 17) can be used once per day.
    if (fullDay && this.getFlag(game.system.id, LAST_RESORT_USED_FLAG)) {
      await this.unsetFlag(game.system.id, LAST_RESORT_USED_FLAG);
    }

    const content = `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.RestAndRecovery")}</strong>`
      + `<div class="attack-note">${game.i18n.format("LASTARC.RestRecovered", {
          name: this.name, hours: cappedHours, hp: hpResult.hpHealed, mp: mpResult.mpRecovered
        })}</div>`
      + ((hpAmount > 0 && hasPersistentHpCondition) ? `<div class="attack-note">${game.i18n.format("LASTARC.RestHpBlocked", {
          name: this.name, conditions: hpBlockers.join(", ")
        })}</div>` : "")
      + (dayCapped ? `<div class="attack-note">${game.i18n.format("LASTARC.RestDayCapped", { name: this.name, rested: restedAlready })}</div>` : "")
      + (fullDay ? `<div class="attack-note">${game.i18n.format("LASTARC.RestFullDay", { name: this.name })}</div>` : "")
      + `</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });

    return { hpHealed: hpResult.hpHealed, mpRecovered: mpResult.mpRecovered, hoursApplied: cappedHours, fullDay };
  }

  /**
   * Attempt to spend an action of the given category from this turn's
   * economy (Chapter 10). Applies the downgrade rules: a Primary action
   * can cover a Secondary or Minor use; a Secondary can cover a Minor
   * use (but never the reverse). An All-Out use consumes all three at
   * once, and is only available if none have been spent yet. Reactions
   * (Block, Counterattack, etc.) don't touch the economy at all.
   *
   * Statuses that stop the action (asleep, petrified, a paralysed turn,
   * Fear's lost turn; flat-footed for a reaction) refuse it with their
   * own warning — see helpers/action-limits.mjs.
   *
   * Any action other than a recovery step breaks a recovery action in
   * progress ("consecutive minor actions"); reactions don't.
   *
   * @param {"primary"|"secondary"|"minor"|"allOut"|"reaction"} category
   * @param {object} [options]
   * @param {boolean} [options.recovery]  This minor action is a recovery step.
   * @param {boolean} [options.movement]  Spent by the movement budget for more movement.
   * @param {boolean} [options.attack]  Spent on an attack (Running Attack keeps the move going).
   * @returns {Promise<boolean>}  Whether an action was actually available and spent.
   */
  async spendAction(category, options = {}) {
    const spent = await this._spendAction(category, options);
    // Movement (helpers/movement.mjs): a primary or secondary action ends
    // the move in progress; Pinning Shot ends on a primary action.
    if (spent && category !== "reaction") await actionSpent(this, category, options);
    return spent;
  }

  /** spendAction without the after-spend handlers. */
  async _spendAction(category, { recovery = false, aim = false, movement = false, attack = false } = {}) {
    const econ = this.system.actionEconomy;

    if (!checkActionLimit(this, category)) return false;
    // Aim (helpers/combat-assist.mjs): "taking any other action (including reactions)" disrupts it.
    if (!aim) await disruptAim(this);
    if (category === "reaction") return true;
    // A ridden mount shares its rider's action economy (Riding Mounts,
    // p.138): "Rider uses secondary action to move mount, thus consuming
    // the mount's secondary action" — and the other way around.
    const rider = mountRider(this);
    if (rider && rider !== this && rider.isOwner && rider.system?.actionEconomy) return rider.spendAction(category, { recovery, movement, attack });
    if (!recovery && this.getFlag(game.system.id, RECOVERY_FLAG)) await this.unsetFlag(game.system.id, RECOVERY_FLAG);

    if (category === "primary") {
      // Death Knell (helpers/combat-talents.mjs): an extra primary action this turn.
      if (econ.primaryUsed && hasExtraPrimary(this)) {
        await this.unsetFlag(game.system.id, EXTRA_PRIMARY_FLAG);
        return true;
      }
      if (econ.primaryUsed) return false;
      await this.update({ "system.actionEconomy.primaryUsed": true });
      return true;
    }

    if (category === "secondary") {
      if (!econ.secondaryUsed) {
        await this.update({ "system.actionEconomy.secondaryUsed": true });
        return true;
      }
      if (!econ.primaryUsed) {
        await this.update({ "system.actionEconomy.primaryUsed": true });
        return true;
      }
      return false;
    }

    if (category === "minor") {
      if (!econ.minorUsed) {
        await this.update({ "system.actionEconomy.minorUsed": true });
        return true;
      }
      if (!econ.secondaryUsed) {
        await this.update({ "system.actionEconomy.secondaryUsed": true });
        return true;
      }
      if (!econ.primaryUsed) {
        await this.update({ "system.actionEconomy.primaryUsed": true });
        return true;
      }
      return false;
    }

    if (category === "allOut") {
      if (econ.primaryUsed || econ.secondaryUsed || econ.minorUsed) return false;
      await this.update({
        "system.actionEconomy.primaryUsed": true,
        "system.actionEconomy.secondaryUsed": true,
        "system.actionEconomy.minorUsed": true
      });
      return true;
    }

    return false;
  }

  /**
   * Reset all three action economy slots — call at the start of the
   * character's turn. Also clears the Block cumulative-penalty counter,
   * since that resets "before the beginning of your next turn" too
   * (Chapter 10) — the same timing as the action economy reset.
   */
  /**
   * Recovery action (Chapter 10): three consecutive minor actions (two
   * with the Shake it Off technick) move the creature one step up the
   * Break Gauge. They can run across turns, and anything else the
   * creature does in between starts the count again (spendAction). Each
   * call is one of those minor actions; the last one moves the gauge.
   *
   * Refused while diseased ("cannot take recovery actions"), at the top
   * of the gauge, or when every remaining step is persistent (injuries:
   * "a recovery action will not work if the Break Gauge penalty is
   * persistent").
   * @returns {Promise<{count: number, required: number, recovered: boolean}|null>}
   */
  async takeRecoveryStep() {
    const i18n = (key, data) => game.i18n.format(key, data);
    const gauge = this.system.breakGauge?.value ?? 0;
    if (this.statuses?.has("diseased")) {
      ui.notifications?.warn(i18n("LASTARC.RecoveryDiseased", { name: this.name }));
      return null;
    }
    if (gauge <= 0) {
      ui.notifications?.warn(i18n("LASTARC.RecoveryAtTop", { name: this.name }));
      return null;
    }
    if (gauge <= (this.system.injuries?.persistentSteps ?? 0)) {
      ui.notifications?.warn(i18n("LASTARC.BreakGaugePersistentBlocked", { name: this.name }));
      return null;
    }

    const required = hasFeature(this, "Shake it Off") ? 2 : 3;
    const count = (this.getFlag(game.system.id, RECOVERY_FLAG)?.count ?? 0) + 1;
    const spent = await this.spendAction("minor", { recovery: true });
    if (!spent) {
      // A status refusal has already warned; otherwise it's the economy.
      if (!actionLimitReason(this, "minor")) {
        ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", {
          name: game.i18n.localize("LASTARC.RecoveryAction"),
          category: game.i18n.localize(LAST_ARC.actionCategories.minor)
        }));
      }
      return null;
    }

    const recovered = count >= required;
    if (recovered) {
      await this.unsetFlag(game.system.id, RECOVERY_FLAG);
      await this.shiftBreakGauge(-1);
    } else {
      await this.setFlag(game.system.id, RECOVERY_FLAG, { count });
    }
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      content: `<div class="last-arc-attack"><strong>${this.name}</strong> — ${game.i18n.localize("LASTARC.RecoveryAction")}<div class="attack-note">${
        recovered
          ? i18n("LASTARC.RecoveryDone", { name: this.name, label: game.i18n.localize(this.system.breakGauge.label) })
          : i18n("LASTARC.RecoveryProgress", { count, required })}</div></div>`
    });
    return { count, required, recovered };
  }

  async resetActions() {
    await this.unsetFlag(game.system.id, "blocksThisRound");
    // Charging and fighting defensively last until the start of your next turn.
    await this.unsetFlag(game.system.id, "charging");
    await this.unsetFlag(game.system.id, "fightingDefensively");
    await this.unsetFlag(game.system.id, "fightingDefensivelyNoAttack");
    await this.unsetFlag(game.system.id, "fightingDefensivelyBenefited");
    await this.unsetFlag(game.system.id, "squaresMovedThisTurn");
    // This turn's movement budget (helpers/movement.mjs).
    await this.unsetFlag(game.system.id, "movementTurn");
    await this.unsetFlag(game.system.id, "rangedAttackThisTurn");
    // Shift / Disengage movement that doesn't provoke counterattacks.
    await this.unsetFlag(game.system.id, "nonProvokingSquares");
    // Strafe and a Perform Dance check (Waltz, Rolling Flurry) last until
    // the start of your next turn (helpers/movement-talents.mjs).
    await this.unsetFlag(game.system.id, "strafing");
    await this.unsetFlag(game.system.id, "dancedTurn");
    Hooks.callAll("lastArcActionsReset", this);
    // Mighty Strikes lasts until the start of your next turn; Power
    // Attack only to the end of your turn (also cleared then).
    await this.unsetFlag(game.system.id, "mightyStrikes");
    await this.unsetFlag(game.system.id, "tacticalGuard");
    await this.unsetFlag(game.system.id, "powerAttack");
    const turnEffects = this.effects.filter(e => e.getFlag(game.system.id, "turnEffect")).map(e => e.id);
    if (turnEffects.length) await this.deleteEmbeddedDocuments("ActiveEffect", turnEffects);
    // Unstoppable (Berserker): raging at 0 HP or the bottom of the Break
    // Gauge, "you may only take a primary action each turn".
    const unstoppable = isRaging(this) && this.items.some(i => i.type === "talent" && isNamed(i, "Unstoppable"))
      && ((this.system.resources?.hp?.value ?? 1) <= 0 || (this.system.breakGauge?.value ?? 0) >= 5);
    return this.update({
      "system.actionEconomy.primaryUsed": false,
      "system.actionEconomy.secondaryUsed": unstoppable,
      "system.actionEconomy.minorUsed": unstoppable
    });
  }

  /**
   * Create a new sub-grouping within the "Off Person" tab — its own
   * horizontal-rule-separated block of items, alongside Off Person's own
   * general/unsorted bucket (e.g. "Camp", "My Horse", "Home Chest").
   * @param {string} [label]
   */
  async addDivider(label = "New Divider") {
    const dividers = this.system.dividers.map(d => ({ ...d }));
    dividers.push({ id: foundry.utils.randomID(), label });
    await this.update({ "system.dividers": dividers });
  }

  /**
   * Rename an existing Divider. A blank label is ignored rather than
   * saved, so clearing the text field by accident doesn't leave the
   * divider unlabeled.
   * @param {string} id
   * @param {string} label
   */
  async renameDivider(id, label) {
    if (!label) return;
    const dividers = this.system.dividers.map(d => (d.id === id ? { ...d, label } : d));
    await this.update({ "system.dividers": dividers });
  }

  /**
   * Delete a Divider (a sub-grouping within Off Person). Anything filed
   * under it (directly, or as a Bag whose contents were relying on the
   * Bag's own Divider) moves back to Off Person's own general bucket —
   * not all the way back to Personal, since it's still not on the
   * character's person — so nothing is left pointing at a Divider that
   * no longer exists.
   * @param {string} id
   */
  async deleteDivider(id) {
    const affected = this.items.filter(i => (i.system.dividerId ?? "") === id);
    if (affected.length) {
      await this.updateEmbeddedDocuments(
        "Item",
        affected.map(i => ({ _id: i.id, "system.dividerId": OFF_PERSON_DIVIDER_ID }))
      );
    }
    const dividers = this.system.dividers.filter(d => d.id !== id);
    await this.update({ "system.dividers": dividers });
  }
}
