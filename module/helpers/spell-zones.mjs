/**
 * Spell zones on the map: Overgrowth (green magick, Chapter 8) as a
 * Region, and the "Damaging Zone" Region behaviour it uses, which the GM
 * can also put on any region by hand (a briar patch, a caltrop field).
 *
 * Overgrowth: "You cause a thorny briar to grow around you, impeding
 * enemy movement... DC 20: All squares within 2 squares of you are
 * treated as rough terrain for 2 turns. Creatures moving into, through,
 * or out of this zone take 4d6 piercing damage. DC 25: ...3 turns. DC 30:
 * ...4 turns. DC 35: ...5 turns. Special: This spell does not affect
 * creatures with hover. Should you gain hover, the effect ends. May be
 * dispelled."
 *
 * After a successful cast, the GM's client draws a Region over every
 * square within 2 squares of the caster with Foundry's Modify Movement
 * Cost (rough for everything but flying) and a Damaging Zone (4d6
 * piercing, once per move that goes into, through or out of it). It is
 * deleted at the start of the caster's turn when its turns run out.
 *
 * Rulings (defaults offered to the user 2026-11-10):
 *  - The caster can move through their own briar unharmed.
 *  - Flying (or the Hover trait) avoids both the rough terrain and the
 *    damage.
 *  - Dispelling it, or the caster gaining hover, is the GM deleting the
 *    region.
 */

import { runAsGM, registerGMOps } from "./summoning.mjs";
import { getActorToken } from "./threat.mjs";
import { hasAdditionalTrait } from "./additional-traits.mjs";
import { rollExplodingDamage } from "../dice.mjs";
import { LAST_ARC } from "./config.mjs";

const SYS = "last-arc-tactics-analogue";
export const DAMAGE_ZONE_BEHAVIOR = "damageZone";
const ZONE_FLAG = "spellZone";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** Spells that make a zone: how big, what it does. */
const ZONE_SPELLS = {
  overgrowth: { radius: 2, damage: "4d6", type: "piercing", rough: true, defaultTurns: 2, color: "#3d7a2a" }
};

const NOT_ON_GROUND = new Set(["fly", "blink", "displace"]);

function zoneSpell(spell) {
  return ZONE_SPELLS[String(spell?.name ?? "").trim().toLowerCase()] ?? null;
}

/** Whether a spell puts a zone on the map. */
export function isZoneSpell(spell) {
  return !!zoneSpell(spell);
}

/** "for 2 turns" / "lasts for 3 turns" in the reached tier. */
function zoneTurns(label, fallback) {
  const match = String(label ?? "").match(/for (\d+) turns?/i);
  return match ? Number(match[1]) : fallback;
}

/* -------------------------------------------- */
/*  The Damaging Zone behaviour                  */
/* -------------------------------------------- */

function behaviorClass() {
  const Base = foundry.data?.regionBehaviors?.RegionBehaviorType;
  if (!Base) return null;
  const { StringField, BooleanField } = foundry.data.fields;
  const REGION_EVENTS = CONST.REGION_EVENTS ?? {};
  const MOVE_IN = REGION_EVENTS.TOKEN_MOVE_IN ?? "tokenMoveIn";
  const MOVE_WITHIN = REGION_EVENTS.TOKEN_MOVE_WITHIN ?? "tokenMoveWithin";
  const MOVE_OUT = REGION_EVENTS.TOKEN_MOVE_OUT ?? "tokenMoveOut";
  return class DamageZoneBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["LASTARC.DamageZoneBehavior"];

    static defineSchema() {
      return {
        damage: new StringField({ required: true, blank: false, initial: "4d6" }),
        damageType: new StringField({
          required: true, blank: false, initial: "piercing",
          choices: () => Object.fromEntries(Object.entries(LAST_ARC.damageTypes).map(([k, label]) => [k, i18n(label)]))
        }),
        ignoresHover: new BooleanField({ initial: true }),
        exempt: new StringField({ required: false, blank: true, initial: "" })
      };
    }

    static events = {
      [MOVE_IN]: onZoneMove,
      [MOVE_WITHIN]: onZoneMove,
      [MOVE_OUT]: onZoneMove
    };
  };
}

const hurtMoves = new Set();

/** Region event: a move into, through or out of the zone hurts once. */
async function onZoneMove(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const movement = event.data?.movement;
  const actor = tokenDoc?.actor;
  if (!actor) return;
  if (["config", "paste", "undo"].includes(movement?.method)) return;
  const behaviorId = this.parent?.id ?? "";
  const key = `${movement?.id ?? foundry.utils.randomID()}.${behaviorId}.${tokenDoc.id}`;
  if (hurtMoves.has(key)) return;
  hurtMoves.add(key);
  if (hurtMoves.size > 400) hurtMoves.delete(hurtMoves.values().next().value);
  if (this.exempt && (this.exempt === actor.uuid || this.exempt === tokenDoc.actor?.uuid)) return;
  if (this.ignoresHover) {
    const action = movement?.passed?.waypoints?.at(-1)?.action ?? tokenDoc.movementAction;
    if (NOT_ON_GROUND.has(action) || hasAdditionalTrait(actor, "hover")) return;
  }
  const name = this.parent?.parent?.name ?? i18n("LASTARC.DamageZoneType");
  const { roll, total } = await rollExplodingDamage(this.damage, {}, { flavor: name });
  const result = await actor.applyDamage(total, { damageType: this.damageType, area: true });
  await ChatMessage.create({
    speaker: { alias: name },
    rolls: [roll],
    content: `<div class="last-arc-attack"><strong>${escape(name)}</strong><div class="attack-note">${i18n("LASTARC.DamageZoneHit", {
      name: escape(actor.name), rolled: total, dealt: result?.damageDealt ?? total, type: i18n(LAST_ARC.damageTypes[this.damageType] ?? this.damageType) })}</div></div>`
  });
}

/* -------------------------------------------- */
/*  Placing and removing a spell's zone          */
/* -------------------------------------------- */

/** Movement Cost difficulties: rough for every action but flying and teleports. */
function roughDifficulties() {
  const out = {};
  for (const [key, config] of Object.entries(CONFIG.Token?.movement?.actions ?? {})) {
    out[key] = (NOT_ON_GROUND.has(key) || config?.teleport) ? 1 : 2;
  }
  if (!Object.keys(out).length) out.walk = 2;
  return out;
}

export const SPELL_ZONE_GM_OPS = {
  async createSpellZone({ sceneId, data }) {
    const scene = game.scenes.get(sceneId);
    if (!scene || !data) return null;
    const [region] = await scene.createEmbeddedDocuments("Region", [data]);
    return region?.uuid ?? null;
  },
  async deleteSpellZone({ regionUuid }) {
    const region = await fromUuid(regionUuid);
    if (region?.documentName !== "Region") return false;
    await region.delete();
    return true;
  }
};

/**
 * After a successful cast: draw the spell's zone around the caster.
 * @returns {Promise<string|null>} a chat note
 */
export async function placeSpellZone({ caster, spell, tier }) {
  const def = zoneSpell(spell);
  const token = getActorToken(caster);
  if (!def || !token || !canvas?.scene) return null;
  const size = canvas.grid.size;
  const doc = token.document;
  const turns = zoneTurns(tier?.label, def.defaultTurns);
  const behaviors = [{
    type: DAMAGE_ZONE_BEHAVIOR,
    name: i18n("LASTARC.DamageZoneType"),
    system: { damage: def.damage, damageType: def.type, ignoresHover: true, exempt: caster.uuid }
  }];
  if (def.rough) behaviors.unshift({ type: "modifyMovementCost", name: i18n("LASTARC.SpellZoneRough"), system: { difficulties: roughDifficulties() } });
  const data = {
    name: i18n("LASTARC.SpellZoneName", { spell: spell.name, name: caster.name }),
    color: def.color,
    shapes: [{
      type: "rectangle",
      x: doc.x - def.radius * size,
      y: doc.y - def.radius * size,
      width: (doc.width + 2 * def.radius) * size,
      height: (doc.height + 2 * def.radius) * size
    }],
    behaviors,
    flags: { [SYS]: { [ZONE_FLAG]: { caster: caster.uuid, spell: spell.name, turnsLeft: turns } } }
  };
  const uuid = await runAsGM("createSpellZone", { sceneId: canvas.scene.id, data });
  if (!uuid) return null;
  return i18n("LASTARC.SpellZonePlaced", { spell: escape(spell.name), turns });
}

/** Start of the caster's turn (GM side): their zones count down, and go when they run out. */
export async function tickSpellZones(actor) {
  if (!game.user.isGM) return;
  for (const scene of game.scenes ?? []) {
    for (const region of scene.regions ?? []) {
      const zone = region.getFlag?.(SYS, ZONE_FLAG);
      if (!zone || zone.caster !== actor.uuid) continue;
      const turnsLeft = (Number(zone.turnsLeft) || 0) - 1;
      if (turnsLeft <= 0) {
        await region.delete();
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.SpellZoneEnds", { spell: escape(zone.spell), name: escape(actor.name) })}</div></div>`
        });
      } else {
        await region.setFlag(SYS, ZONE_FLAG, { ...zone, turnsLeft });
      }
    }
  }
}

/** Combat over: spell zones go with it. */
export async function endEncounterSpellZones() {
  if (!game.user.isGM) return;
  for (const scene of game.scenes ?? []) {
    const ids = (scene.regions ?? []).filter(r => r.getFlag?.(SYS, ZONE_FLAG)).map(r => r.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  }
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerSpellZoneHooks() {
  Hooks.once("init", () => {
    const Behavior = behaviorClass();
    if (Behavior && CONFIG.RegionBehavior) {
      CONFIG.RegionBehavior.dataModels[DAMAGE_ZONE_BEHAVIOR] = Behavior;
      CONFIG.RegionBehavior.typeLabels ??= {};
      CONFIG.RegionBehavior.typeLabels[DAMAGE_ZONE_BEHAVIOR] = "LASTARC.DamageZoneType";
      CONFIG.RegionBehavior.typeIcons ??= {};
      CONFIG.RegionBehavior.typeIcons[DAMAGE_ZONE_BEHAVIOR] = "fa-solid fa-seedling";
    }
    registerGMOps(SPELL_ZONE_GM_OPS);
  });
}
