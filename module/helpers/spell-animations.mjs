/**
 * Built-in JB2A animations for spells (Chapter 8). Every spell already has
 * its own optional Animation fields (see data/shared-fields.mjs's
 * animationSchema), but nobody wants to hand-enter 76 Sequencer paths —
 * so a spell whose own path is left blank falls back to a default here:
 * first its book name (SPELL_ANIMATIONS), then its damage type/school
 * (defaultForSpell's element and school tables), so homebrew spells get
 * something sensible too. A path typed on the spell's own sheet always
 * wins, and the whole fallback can be switched off with a world setting.
 *
 * Every path below is from JB2A's FREE pack (JB2A_DnD5e), so they all
 * resolve with only the free module installed; the Patreon pack is a
 * superset with the same paths. Projectile entries stop at the colour
 * (e.g. "jb2a.fire_bolt.orange") rather than naming a length — Sequencer
 * picks the 05ft/15ft/.../90ft file that best fits the actual distance.
 *
 * Entry shape:
 *  - file:   the Sequencer database path.
 *  - type:   "ranged" (caster -> target), "target" (plays on the target,
 *            or on the caster when nothing's targeted — for "You, or a
 *            single creature" buffs/heals), "self" (caster only), or
 *            "melee" (at caster, facing target). Same as animationSchema,
 *            plus "target".
 *  - impact: optional second file played on the target once a "ranged"
 *            effect lands (e.g. Fireball's bolt, then its explosion).
 *  - size:   optional width in grid squares (instead of native size).
 *  - area:   true to size a "self" burst to the spell's own circle Area
 *            (system.area.size squares out from the caster, both ways).
 */

export const SPELL_ANIMATION_SETTING_KEY = "spellAnimationDefaults";

export const SPELL_ANIMATIONS = {
  // ----- Black Magick -----
  "Aphasia": { file: "jb2a.markers.mute.dark_red.01", type: "target" },
  "Black Hole": { file: "jb2a.celestial_bodies.black_hole.001.8x8.outward.complete.blue", type: "self", area: true },
  "Corrode": { file: "jb2a.breath_weapons.acid.line.green", type: "ranged" },
  "Darkness": { file: "jb2a.darkness.black", type: "target", size: 3 },
  "Entomb": { file: "jb2a.markers.chain.standard.complete.02.red", type: "target" },
  "Expiry": { file: "jb2a.toll_the_dead.green.skull_smoke", type: "target" },
  "Infest": { file: "jb2a.condition.curse.01.002.red", type: "target" },
  "Maim": { file: "jb2a.energy_strands.range.standard.purple.01", type: "ranged", impact: "jb2a.condition.curse.01.001.red" },
  "Miasma": { file: "jb2a.markers.poison.dark_green.01", type: "target" },
  "Mire": { file: "jb2a.entangle.brown", type: "target", size: 2 },
  "Sap": { file: "jb2a.energy_strands.range.standard.purple.02", type: "ranged" },
  "Torpor": { file: "jb2a.icon.stun.purple", type: "target" },
  "Void": { file: "jb2a.overcharged_sphere.01.01.dark_purple", type: "ranged", impact: "jb2a.sphere_of_annihilation.200px.purple" },

  // ----- Blue Magick -----
  "Charm": { file: "jb2a.markers.heart.pink.01", type: "target" },
  "Fear": { file: "jb2a.markers.fear.dark_purple.01", type: "target" },
  "Gravity": { file: "jb2a.arms_of_hadar.dark_purple", type: "target", size: 2 },
  "Haste": { file: "jb2a.on_token_buff.001.001.blueteal", type: "target" },
  "Inertia": { file: "jb2a.markers.chain.spectral_standard.complete.02.blue", type: "target" },
  "Invisibility": { file: "jb2a.shimmer.01.blue", type: "target" },
  "Levitation": { file: "jb2a.energy_field.02.below.blue", type: "target" },
  "Metamorphosis": { file: "jb2a.magic_signs.circle.02.transmutation.complete.yellow", type: "target" },
  "Muddle": { file: "jb2a.dizzy_stars.200px.blueorange", type: "target" },
  "Phase": { file: "jb2a.misty_step.01.blue", type: "target" },
  "Polymorph": { file: "jb2a.butterflies.outward_burst", type: "target" },
  "Repose": { file: "jb2a.sleep.target.pink", type: "target" },
  "Teleport": { file: "jb2a.teleport.01.blue", type: "target" },

  // ----- Green Magick -----
  "Aqua Blast": { file: "jb2a.ranged.03.projectile.01.bluegreen", type: "ranged", impact: "jb2a.liquid.splash.blue" },
  "Boulder": { file: "jb2a.boulder.toss.02.01.stone.brown", type: "ranged" },
  "Cataclysm": { file: "jb2a.impact.ground_crack.01.orange", type: "self", area: true },
  "Entangle": { file: "jb2a.entangle.green", type: "target", size: 2 },
  "Overgrowth": { file: "jb2a.plant_growth.03.ring.4x4.complete.greenyellow", type: "self", size: 3 },
  "Quake": { file: "jb2a.impact.ground_crack.01.orange", type: "target", size: 3 },
  "Shockwave": { file: "jb2a.extras.tmfx.outpulse.cone.01.normal", type: "ranged" },
  "Succession": { file: "jb2a.aura_themed.01.outward.complete.wood.01.green", type: "self", area: true },
  "Tempest": { file: "jb2a.swirling_leaves.complete.01.green", type: "self" },
  "Tidal Wave": { file: "jb2a.water_splash.cone.01.blue", type: "ranged" },
  "Torrent": { file: "jb2a.water_splash.circle.01.blue", type: "self", area: true },
  "Whirlwind": { file: "jb2a.whirlwind.bluegrey", type: "target" },
  "Windburst": { file: "jb2a.extras.tmfx.outpulse.circle.01.normal", type: "self", area: true },
  "Wind Slash": { file: "jb2a.swirling_leaves.ranged.greenorange", type: "ranged" },

  // ----- Red Magick -----
  "Ark Blast": { file: "jb2a.static_electricity.03.blue", type: "self", area: true },
  "Blizzard": { file: "jb2a.sleet_storm.01.blue", type: "target", size: 3 },
  "Chain Lightning": { file: "jb2a.chain_lightning.primary.blue", type: "ranged" },
  "Ember": { file: "jb2a.fire_bolt.orange", type: "ranged" },
  "Fireball": { file: "jb2a.fireball.beam.orange", type: "ranged", impact: "jb2a.fireball.explosion.orange" },
  "Firestorm": { file: "jb2a.eruption.orange.01", type: "target", size: 3 },
  "Flamethrower": { file: "jb2a.breath_weapons.fire.cone.orange.01", type: "ranged" },
  "Frost Wave": { file: "jb2a.cone_of_cold.blue", type: "ranged" },
  "Galvanic Strike": { file: "jb2a.static_electricity.01.blue", type: "self" },
  "Gelid Strike": { file: "jb2a.aura_themed.01.orbit.complete.cold.01.blue", type: "self" },
  "Ice Blast": { file: "jb2a.ray_of_frost.blue", type: "ranged", impact: "jb2a.impact.frost.white.01" },
  "Icicle": { file: "jb2a.spell_projectile.ice_shard.blue", type: "ranged" },
  "Inferno": { file: "jb2a.explosion.01.orange", type: "self", area: true },
  "Lightning Bolt": { file: "jb2a.lightning_bolt.wide.blue", type: "ranged" },
  "Scorching Strike": { file: "jb2a.cast_generic.fire.01.orange", type: "self" },
  "Shock": { file: "jb2a.witch_bolt.blue", type: "ranged" },
  "Thunderstorm": { file: "jb2a.lightning_strike.blue", type: "target" },
  "Whiteout": { file: "jb2a.ice_spikes.radial.burst.white", type: "self", area: true },

  // ----- White Magick -----
  "Banish": { file: "jb2a.portals.vertical.ring.bright_yellow", type: "target" },
  "Barrier": { file: "jb2a.antilife_shell.blue_no_circle", type: "target" },
  "Cleanse": { file: "jb2a.healing_generic.03.burst.bluegreen", type: "target" },
  "Curatio": { file: "jb2a.healing_generic.400px.green", type: "target" },
  "Cure": { file: "jb2a.cure_wounds.200px.blue", type: "target" },
  "Dispel": { file: "jb2a.magic_signs.circle.02.abjuration.complete.dark_blue", type: "target" },
  "Faith": { file: "jb2a.bless.200px.intro.yellow", type: "target" },
  "Healing Wind": { file: "jb2a.healing_generic.burst.greenorange", type: "self", area: true },
  "Holy": { file: "jb2a.guiding_bolt.01.blueyellow", type: "ranged" },
  "Illuminate": { file: "jb2a.markers.light.complete.blue", type: "self" },
  "Luminescence": { file: "jb2a.spirit_guardians.blueyellow.ring", type: "self", area: true },
  "Mend": { file: "jb2a.particle_burst.01.star.bluepurple", type: "target" },
  "Protect": { file: "jb2a.shield.01.complete.01.blue", type: "target" },
  "Regen": { file: "jb2a.healing_generic.200px.green", type: "target" },
  "Revive": { file: "jb2a.healing_generic.400px.yellow", type: "target" },
  "Shell": { file: "jb2a.bubble.001.001.complete.blue", type: "target" },
  "Smite": { file: "jb2a.divine_smite.target.blueyellow", type: "target" },
  "Ward": { file: "jb2a.ward.rune.yellow.01", type: "target" }
};

// Homebrew/unlisted spells that deal damage: a projectile for a single
// target, a burst for a circle area. Keyed by LAST_ARC.damageTypes.
const ELEMENT_ANIMATIONS = {
  fire: { bolt: "jb2a.fire_bolt.orange", burst: "jb2a.explosion.01.orange" },
  ice: { bolt: "jb2a.ray_of_frost.blue", burst: "jb2a.ice_spikes.radial.burst.white" },
  lightning: { bolt: "jb2a.witch_bolt.blue", burst: "jb2a.static_electricity.03.blue" },
  earth: { bolt: "jb2a.boulder.toss.02.01.stone.brown", burst: "jb2a.impact.ground_crack.01.orange" },
  wind: { bolt: "jb2a.swirling_leaves.ranged.greenorange", burst: "jb2a.extras.tmfx.outpulse.circle.01.normal" },
  light: { bolt: "jb2a.guiding_bolt.01.blueyellow", burst: "jb2a.spirit_guardians.blueyellow.ring" },
  dark: { bolt: "jb2a.eldritch_blast.purple", burst: "jb2a.arms_of_hadar.dark_purple" }
};
const GENERIC_ELEMENT = { bolt: "jb2a.magic_missile.purple", burst: "jb2a.extras.tmfx.outpulse.circle.01.normal" };

// Homebrew/unlisted spells with no damage (buffs, heals, conditions):
// a school-coloured effect on whoever it's cast at.
const SCHOOL_ANIMATIONS = {
  black: "jb2a.condition.curse.01.001.red",
  blue: "jb2a.magic_signs.circle.02.enchantment.complete.pink",
  green: "jb2a.swirling_leaves.complete.01.green",
  red: "jb2a.cast_generic.fire.01.orange",
  white: "jb2a.healing_generic.200px.yellow"
};

/** World setting: whether blank-path spells use the defaults above. */
export function registerSpellAnimationSetting() {
  game.settings.register(game.system.id, SPELL_ANIMATION_SETTING_KEY, {
    name: "LASTARC.SettingSpellAnimationsName",
    hint: "LASTARC.SettingSpellAnimationsHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
}

/**
 * The built-in default for a spell (by name, else by damage type/area/
 * school), regardless of the setting or the spell's own path — the item
 * sheet uses this to show what a blank path will play.
 *
 * @param {Item} spell
 * @returns {{file: string, type: string, impact?: string, size?: number, area?: boolean}|null}
 */
export function defaultForSpell(spell) {
  if (spell?.type !== "spell") return null;
  const named = SPELL_ANIMATIONS[spell.name?.trim()];
  if (named) return named;

  const system = spell.system;
  const shape = system.area?.shape ?? "none";
  const dealsDamage = !!system.damage?.formula
    || ["tier1", "tier2", "tier3", "tier4", "tier5", "tier6"].some(k => system[k]?.damageFormula);
  const damageType = system.damage?.type || (dealsDamage ? "unaspected" : "");

  if (damageType) {
    const element = ELEMENT_ANIMATIONS[damageType] ?? GENERIC_ELEMENT;
    if (shape === "circle") return { file: element.burst, type: "self", area: true };
    return { file: element.bolt, type: "ranged" };
  }
  if (shape === "circle") return { file: GENERIC_ELEMENT.burst, type: "self", area: true };
  const school = SCHOOL_ANIMATIONS[system.school];
  return school ? { file: school, type: "target" } : null;
}

/**
 * What an item should actually play: its own Animation fields when a path
 * is set, else (spells only, setting on) its built-in default. Returned in
 * one shape for playItemAnimation, with `size` already resolved to grid
 * squares for area bursts (Enlarged Spell doubles the area, as it does
 * for the Place Template button).
 *
 * @param {Item} item
 * @returns {{file: string, type: string, scale: number, impact: string|null, size: number|null}|null}
 */
export function resolveItemAnimation(item) {
  const own = item?.system?.animation;
  const path = own?.path?.trim();
  if (path) return { file: path, type: own.type, scale: own.scale || 1, impact: null, size: null };

  if (item?.type !== "spell") return null;
  if (!game.settings.get(game.system.id, SPELL_ANIMATION_SETTING_KEY)) return null;
  const def = defaultForSpell(item);
  if (!def) return null;

  let size = def.size ?? null;
  if (def.area && item.system.area?.shape === "circle" && item.system.area.size > 0) {
    const radius = item.system.area.size * (item.system.highArcanaActive?.enlarged ? 2 : 1);
    size = radius * 2 + 1;
  }
  return { file: def.file, type: def.type, scale: 1, impact: def.impact ?? null, size };
}
