/**
 * Chapter 17's Optional Rules (Rules Cyclopedia p.362-375): Aetheryte
 * Shards, Last Resorts, and the Zodiac System. Each is a world setting a
 * GM turns on in Foundry's own System Settings list, off by default —
 * the book presents all three as supplemental rules a table opts into
 * ("Once you've got the basics... down and are comfortable with
 * expanding your game").
 *
 * Turning a rule off never deletes anything: Shard infusions, learned
 * Last Resorts, and Star Sign items all stay on their items/actors, they
 * just stop applying (derived bonuses drop out, Use/Study/Infuse buttons
 * refuse) until the rule is turned back on.
 */

export const OPTIONAL_RULES = {
  aetheryteShards: "optionalAetheryteShards",
  lastResorts: "optionalLastResorts",
  zodiac: "optionalZodiac"
};

/**
 * Whether one of the Chapter 17 optional rules is on in this world.
 * Safe to call before settings are registered (returns false).
 * @param {"aetheryteShards"|"lastResorts"|"zodiac"} rule
 * @returns {boolean}
 */
export function optionalRuleEnabled(rule) {
  const key = OPTIONAL_RULES[rule];
  if (!key) return false;
  try {
    return !!game.settings.get(game.system.id, key);
  } catch (err) {
    return false;
  }
}

// Shard bonuses and Star Sign skill bonuses are derived data, so flipping
// a rule re-prepares every actor (and the items they carry) and re-renders
// open sheets — same approach as the Coin Bulk settings.
function refreshForOptionalRule() {
  for (const actor of game.actors) actor.prepareData();
  for (const app of foundry.applications.api.ApplicationV2.instances?.() ?? []) {
    if (app?.document) app.render();
  }
}

export function registerOptionalRuleSettings() {
  for (const [rule, key] of Object.entries(OPTIONAL_RULES)) {
    const suffix = rule.charAt(0).toUpperCase() + rule.slice(1);
    game.settings.register(game.system.id, key, {
      name: `LASTARC.SettingOptional${suffix}Name`,
      hint: `LASTARC.SettingOptional${suffix}Hint`,
      scope: "world",
      config: true,
      type: Boolean,
      default: false,
      requiresReload: false,
      onChange: refreshForOptionalRule
    });
  }
}
