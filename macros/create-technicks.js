/**
 * Last Arc: Tactics Analogue — Create Technicks (Chapter 6)
 * -----------------------------------------------------------------------
 * Creates every technick from the rulebook as World Items, filed into a
 * "Technicks" folder in the Items sidebar — same pattern as this
 * folder's create-spell-compendium.js/create-starter-actions.js siblings
 * (and the Magick/Performances macros already delivered): run this FIRST,
 * before create-class-features.js, since that macro looks these up by
 * name rather than creating its own copies.
 *
 * This is the book's 67 Chapter 6 technicks, PLUS 8 new specific
 * "Weapon Proficiency (<group>)" technicks this system didn't have a way
 * to grant before: the book's own Chapter 6 list only has one generic,
 * repeatable "Weapon Proficiency" (pick a group each time you take it),
 * which has no field to record WHICH group a given copy is for. Several
 * classes' Starting Technicks (a fixed, no-choice grant — see
 * item-class-feature.mjs's Grants) name specific groups by name (e.g.
 * "Weapon Proficiency (axes)"), so those 8 — one per weapon group used
 * anywhere in the six base classes' Starting Technicks or Bonus Technick
 * lists (axes, bludgeons, bows, crossbows, knives, polearms, staves,
 * swords) — exist as their own distinct, non-repeatable Technicks
 * alongside the generic one, mirroring how "Armour Proficiency (light)/
 * (heavy)/(mystic)" already work in this system.
 *
 * Safe to re-run: every technick is matched by name first and reused
 * rather than duplicated, and the folder is reused if it already exists.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Create Technicks"), set
 *      Macro Type to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro. It reports how many were created/skipped in a
 *      chat message and the console (F12).
 *
 * Every technick's Action field is set to "Passive" unless the book's
 * own text says otherwise — only Dodge, Mounted Combat, and Naval
 * Combat are explicitly "once per turn, as a reaction", Channel is
 * explicitly a minor action, and Cleave is explicitly an all-out
 * action. Clicking a technick's Use button on the sheet spends that
 * action (posting a warning if it isn't available) the same way
 * casting a spell or using a performance does, then posts the
 * technick's own description to chat as a reminder — the mechanical
 * effect itself is never auto-resolved, since technicks cover too wide
 * a range of bespoke rules text for that. None of the 67 have an MP
 * cost printed in Chapter 6, so Mana Cost is left at 0 across the
 * board — set it by hand for any homebrew technick that should cost MP.
 *
 * Repeatable is checked for the 8 technicks the book explicitly says
 * "may be taken more than once" (Arcane Study, Bardic Study, Channel,
 * Extra Second Wind, Improved Initiative, Linguist, Skill Focus, Skill
 * Training, Weapon Proficiency) — Brawler I/II/III and Dual Wield
 * I/II/III are intentionally left unchecked, since those are separate
 * named technicks rather than one technick taken multiple times. The 8
 * new specific Weapon Proficiency (<group>) technicks are non-repeatable
 * (you either have that specific one or you don't).
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const ICON = "icons/svg/upgrade.svg";

  // name, description, prerequisite, actionType, repeatable
  const TECHNICKS = [
    ["Acrobatic Strike", "You gain a +2 bonus to any melee attacks made against a target that you successfully juked past in the current turn.", "Trained in Acrobatics", "passive", false],
    ["Agile Manoeuvres", "You may add your Agi, in place of Str, to Unarmed checks.", "", "passive", false],
    ["Arcane Study", "You may use spell scrolls to learn a number of spells equal to 1+Int modifier. This technick may be taken more than once, each time increasing the maximum number of spells you may learn by 1+Int modifier (minimum 1).", "Trained in Spellcraft", "passive", true],
    ["Armour Proficiency (heavy)", "You suffer no armour check penalty while wearing heavy armour.", "Armour Proficiency (light)", "passive", false],
    ["Armour Proficiency (light)", "You suffer no armour check penalty while wearing light armour.", "", "passive", false],
    ["Armour Proficiency (mystic)", "You suffer no armour check penalty while wearing mystic armour.", "", "passive", false],
    ["Bardic Study", "You may use orchestral scores to learn a number of performances equal to 1+Int modifier. This technick may be taken more than once, each time increasing the maximum number of performances you may learn by 1+Int modifier (minimum 1).", "Trained in any one Performance skill", "passive", true],
    ["Brawler I", "While holding no items, your unarmed damage increases by one die step (d3 to d4, d4 to d6, d6 to d8, d8 to d10, or d10 to d12) and you gain a +1 bonus to your Ref Defence. You lose this bonus while flat-footed. Additionally, you can now make unarmed counterattacks and your unarmed attacks no longer provoke counterattacks.", "", "passive", false],
    ["Brawler II", "While holding no items, your unarmed damage increases by an additional die step, and your reflex bonus increases to +2.", "Character Level 3, Brawler I", "passive", false],
    ["Brawler III", "While holding no items, your unarmed damage increases by an additional die step, and your reflex bonus increases to +3.", "Character Level 6, Brawler I, Brawler II", "passive", false],
    ["Bull Rush", "You may push a target, no more than 1 size category larger than you, back 1 square after a successful attack made with a charge.", "Strength 13", "passive", false],
    ["Channel", "Once per day, when at or below 1/2 your maximum MP, you may spend a minor action to restore an amount of MP equal to your Mnd score or 1/4 your maximum MP, whichever is greater. This technick may be taken more than once, but cannot be used more than once per encounter.", "Trained in Spellcraft", "minor", true],
    ["Cleave", "As an all-out action, you may make a single melee attack against a target and any targets adjacent to both you and the target. When used with a reach weapon, targets do not need to be adjacent to you, but must be at the same reach as the initial target. This attack cannot combo. May not be used with Lunge.", "Mighty Strikes, Strength 13", "allOut", false],
    ["Combat Casting", "While casting defensively, you now only take a single -5 penalty while threatened by multiple enemies.", "Trained in Spellcraft", "passive", false],
    ["Crush", "When you pin a target, you automatically deal unarmed, claw, or slam damage to the target.", "Pin", "passive", false],
    ["Deadly Aim", "When you aim at a target, your next ranged attack against the target deals +1 die of damage. This bonus is lost if your aim is disrupted. Does not stack with the Rapid Shot technick.", "Character Level 4, Precise Shot", "passive", false],
    ["Defence Up", "You gain a +1 bonus to all your defences.", "", "passive", false],
    ["Disruptive", "Increase the penalty to casting or performing within your threatened area from -5 to -10, or from -2 to -5.", "", "passive", false],
    ["Dodge", "Once per turn, as a reaction, while wearing light armour or no armour, you may make an Acrobatics check to avoid a successful attack roll made against you. Should your check beat the attack roll, it is treated as if it did not beat your Ref Defence.", "Agility 13", "reaction", false],
    ["Dodge Roll", "Whenever you successfully dodge an attack, you may immediately move into an adjacent, unoccupied space. This movement does not provoke counterattacks.", "Agility 13, Dodge", "passive", false],
    ["Dual Wield I", "Reduces penalties when attacking with 2 weapons from -10 to -5.", "Agility 15", "passive", false],
    ["Dual Wield II", "Reduces penalties when attacking with 2 weapons from -5 to -2.", "Agility 17, Character Level 6, Dual Wield I", "passive", false],
    ["Dual Wield III", "Take no penalty when attacking with 2 weapons.", "Agility 19, Character Level 11, Dual Wield I, Dual Wield II", "passive", false],
    ["Extra Second Wind", "You may take a second wind an additional time per day. This technick may be taken more than once, but you cannot take a second wind more than once per encounter.", "", "passive", true],
    ["Farshot", "Range penalties for short, medium, and long ranges are reduced by 1 step. (-10 to -5, -5 to -2, and -2 to 0).", "", "passive", false],
    ["Focused Shot", "Aiming a ranged weapon allows you to reroll your next ranged attack made that turn, keeping the second result, even if worse.", "Character Level 2", "passive", false],
    ["Hale and Hearty", "You may now use more than 1 second wind per encounter.", "Extra Second Wind", "passive", false],
    ["Heroic", "You gain an additional hero point per day.", "", "passive", false],
    ["HP Up", "Your max HP is increased by 5 + your character level.", "", "passive", false],
    ["Improved Charge", "You can now charge without moving in a straight line.", "Agility 13", "passive", false],
    ["Improved Disarm", "You gain a +5 bonus to disarm a target. Failed attempts to disarm a target no longer provoke counterattacks.", "Tactical Guard, Intelligence 13", "passive", false],
    ["Improved Initiative", "Decrease your initiative die by 1 step (d12 to d10, d10 to d8, d8 to d6, d6 to d4, d4 to d3). This technick may be taken more than once, though your initiative die cannot be reduced below a d3.", "", "passive", true],
    ["Improved Shield Bash", "You may now shield bash targets that are casting defensively, performing defensively, or juking. Additionally, you no longer cumulate block penalties from using shield bash.", "Shield Bash, Shield Proficiency", "passive", false],
    ["Linguist", "You learn a number of additional languages equal to 1 + your Int modifier (minimum 1). This technick may be taken more than once.", "Intelligence 13", "passive", true],
    ["Lunge", "Once per turn, you may increase the reach of your next melee attack by 1 square, taking a -2 penalty to your Ref Defence until the start of your next turn. This technick may not be used while charging, prone, or with a counterattack.", "", "passive", false],
    ["Mighty Strikes", "On your turn, before making an attack roll, you may choose to take up to a -1 penalty on all melee attacks, gaining an equal bonus toward your melee damage rolls. The penalty and bonus remain until the start of your next turn. At 4th level, and every 4 levels thereafter, the penalty and bonus limit increase by 1 (maximum -5/+5). Special: If you attack with a two-handed weapon, you instead add twice the number subtracted from your attack rolls to your damage rolls.", "Strength 13", "passive", false],
    ["Mounted Archery", "Reduce the penalty to ranged attack rolls made while mounted to -2, rather than -5 (or -5, rather than -10, if your mount is actively flying).", "Mounted Combat, Trained in Ranged, Trained in Ride", "passive", false],
    ["Mounted Combat", "Once per turn, as a reaction, you may attempt a Ride check to avoid a successful attack roll against your mount. Should your check beat the attack roll, it is treated as if it did not beat your mount's Ref Defence.", "Trained in Ride", "reaction", false],
    ["MP Up", "Your max MP is increased by 5 + your character level.", "Trained in Spellcraft", "passive", false],
    ["Naval Combat", "Once per turn, as a reaction, you may attempt a Pilot check to avoid a successful attack roll against your vessel. Should your check beat the attack roll, it is treated as if it did not beat your vessel's Ref Defence.", "Trained in Pilot", "reaction", false],
    ["Pin", "When you successfully grapple a target, they become pinned until the start of your next turn. A pinned creature becomes prone, flat-footed, and may only take a single minor action on their next turn. While pinning another creature, you are also treated as prone and flat-footed.", "", "passive", false],
    ["Pole Fighter", "While using a weapon with reach, you may attack adjacent enemies at a -2 penalty (rather than the normal -5).", "", "passive", false],
    ["Power Attack", "You may spend two minor actions in the same turn to deal +1 damage die on all melee attacks made until the end of your turn. Does not stack with the Rapid Strike technick.", "Strength 13", "passive", false],
    ["Powerful Charge", "Gain an additional +2 bonus on your attack roll while charging and deal extra damage equal to 1/2 your character level.", "", "passive", false],
    ["Precise Shot", "You can make ranged attacks into melee combat without suffering the normal -5 penalty.", "", "passive", false],
    ["Quick Draw", "You may now draw or sheath a weapon as a minor action. Additionally, you may draw a hidden weapon as a secondary action.", "", "passive", false],
    ["Quick Reload", "You can reload a ranged weapon, with capacity, as a minor action.", "", "passive", false],
    ["Rapid Counter", "You may make additional counterattacks each turn equal to your Agi modifier. Additionally, you may make counterattacks while flat-footed. You can still only make one attack for each triggered counterattack.", "", "passive", false],
    ["Rapid Shot", "When making a ranged attack, you may take a -2 penalty to the attack roll to deal +1 die of damage. This consumes 2 pieces of ammunition or 2 identical thrown weapons. Does not stack with the Deadly Aim technick. Special: If you do not have a Strength score of 13 or higher, increase the penalty to attacks to -5.", "", "passive", false],
    ["Rapid Strike", "When making a melee attack, you may take a -2 penalty to the attack roll to deal +1 die of damage. Does not stack with the Power Attack technick. This may not be used while charging. Special: If you do not have an Agility score of 13 or higher, increase the penalty to attacks to -5.", "", "passive", false],
    ["Running Attack", "You may use a primary action to attack at any point during your secondary action.", "Agility 13", "passive", false],
    ["Shake it Off", "You can now spend 2 minor actions to take a recovery action, instead of 3.", "Vitality 13", "passive", false],
    ["Shield Bash", "You may now make counterattacks with your shield, dealing an amount of blunt damage based on the shield's size (tiny, 1d4; small, 1d6; medium, 1d8; large, 1d10). Should the attack roll beat both the target's Ref and Fort Defence, the action that provoked the attack is disrupted and immediately ends. This secondary effect is a stun. Shield bashing adds to the cumulative block penalty.", "Shield Proficiency", "passive", false],
    ["Shield Proficiency", "You now ignore the -5 penalty when using shields. Additionally, reduce the cumulative block penalties to -5.", "", "passive", false],
    ["Skill Focus", "You gain a +5 bonus in a single skill in which you are trained. This technick may be taken more than once, each time choosing a different skill in which you are trained.", "", "passive", true],
    ["Skill Training", "Train one additional skill from your class skill list. This technick may be taken more than once, each time training a different class skill.", "", "passive", true],
    ["Tactical Guard", "Whenever you use a primary action to make a melee attack, you may choose to take up to a -1 penalty, gaining an equal bonus toward your Ref Defence. The penalty and bonus remain until the start of your next turn, but do not apply to attack rolls made to block or parry. At 4th level, and every 4 levels thereafter, the penalty and bonus limit increase by 1 (maximum -5/+5).", "Intelligence 13", "passive", false],
    ["Tactical Withdrawal", "You gain a +5 bonus to your Ref Defence against counterattacks.", "Agility 13, Dodge", "passive", false],
    ["Threshold Up", "You gain a +5 bonus to your Break Threshold.", "", "passive", false],
    ["Throw", "Whenever you use the Trip technick, you may also move the target 1 square beyond your reach, dealing blunt damage equal to your unarmed or natural attack damage.", "Trip", "passive", false],
    ["Trample", "While making a mounted charge, you may move through creatures 1 or more size categories smaller than your mount. Additionally, your mount may make an Unarmed check against the Ref Defence of all creatures you move through. If successful, the target takes 1d4 unaspected damage (increased by one die step for each size category larger than medium your mount is) and is knocked prone. Otherwise, the target takes half damage and is not knocked prone. Special: As a reaction, a target may fall prone in an adjacent square outside the path of your charge to instead take no damage.", "Mounted Combat, Trained in Ride", "passive", false],
    ["Trip", "When you successfully grapple a target, the target falls prone in its space. The target is no longer considered grappled.", "", "passive", false],
    ["Triple Crit", "Deal x3 weapon damage on critical hits made with ranged attacks.", "Character Level 8", "passive", false],
    ["Unseat", "Counterattacks with polearms, that beat both a mounted target's Ref and Fort Defence, dismount the target and knock them prone. Additionally, should the target attempt to stay in the saddle with a Ride check, your attack roll is the new DC.", "", "passive", false],
    ["Weapon Finesse", "You may use your Agi modifier instead of your Str modifier when calculating damage with light weapons, thrown weapons, unarmed attacks, and natural attacks.", "", "passive", false],
    ["Weapon Proficiency", "Select one weapon group. You ignore the -5 penalty on skill checks made with weapons of that group. Special: You may take this technick more than once, each time selecting a different weapon group.", "", "passive", true],
    ["Whirlwind Attack", "Whenever you use the Cleave technick, you may now choose to hit all creatures adjacent to you. Alternatively, if using a reach weapon, you may choose to hit all creatures that are 2 squares away from you.", "Cleave, Mighty Strikes, Strength 15", "passive", false],

    // ----- New: one specific, non-repeatable Weapon Proficiency per
    // group actually named in a base class's Starting Technicks or
    // Bonus Technick list (see this file's header comment). -----
    ["Weapon Proficiency (axes)", "You ignore the -5 penalty on skill checks made with axe-group weapons.", "", "passive", false],
    ["Weapon Proficiency (bludgeons)", "You ignore the -5 penalty on skill checks made with bludgeon-group weapons.", "", "passive", false],
    ["Weapon Proficiency (bows)", "You ignore the -5 penalty on skill checks made with bow-group weapons.", "", "passive", false],
    ["Weapon Proficiency (crossbows)", "You ignore the -5 penalty on skill checks made with crossbow-group weapons.", "", "passive", false],
    ["Weapon Proficiency (knives)", "You ignore the -5 penalty on skill checks made with knife-group weapons.", "", "passive", false],
    ["Weapon Proficiency (polearms)", "You ignore the -5 penalty on skill checks made with polearm-group weapons.", "", "passive", false],
    ["Weapon Proficiency (staves)", "You ignore the -5 penalty on skill checks made with staff-group weapons.", "", "passive", false],
    ["Weapon Proficiency (swords)", "You ignore the -5 penalty on skill checks made with sword-group weapons.", "", "passive", false]
  ];

  // ----- Folder: file every technick under "Technicks" -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const technicksFolder = await getOrCreateFolder("Technicks");

  const existingNames = new Set(game.items.filter(i => i.type === "technick").map(i => i.name));
  const toCreate = [];
  const skipped = [];

  for (const [name, description, prerequisite, actionType, repeatable] of TECHNICKS) {
    if (existingNames.has(name)) {
      skipped.push(name);
      continue;
    }
    toCreate.push({
      name,
      type: "technick",
      img: ICON,
      folder: technicksFolder.id,
      system: {
        description: `<p>${description}</p>`,
        prerequisite,
        manaCost: 0,
        actionType,
        repeatable
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const message = `<div class="last-arc-attack"><strong>Create Technicks</strong>`
    + `<div class="attack-note">Created ${created.length} technick${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Technicks folder in the Items sidebar — drag each onto a character's own Technicks tab, or run create-class-features.js to have a class's Starting Technicks grant the right ones automatically.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} technick item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Technicks:", { created: created.map(i => i.name), skipped });
})();
