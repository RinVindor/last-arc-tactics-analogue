/**
 * Last Arc: Tactics Analogue — Starter Actions
 * ---------------------------------------------
 * Creates a full set of world-level "Action" items covering the Chapter
 * 10 action catalog (Primary, Secondary, Minor, All-Out, and Reaction),
 * so you have a complete, ready-to-drag set instead of hand-authoring
 * every action from scratch.
 *
 * A handful of these have clean, formulaic rolls behind them and are
 * configured to auto-roll when used (Disarm, Grab, Suppressing an
 * Enemy's Attack, Aiding an Attack Roll, Aiding a Spellcraft Check) —
 * everything else is a reference card (spends the right action-economy
 * slot and posts its rules text to chat, but doesn't roll anything,
 * since their resolution is either an opposed/variable-DC check, a
 * prerequisite-gated maneuver, or a stance rather than a single roll).
 *
 * A NOTE ON THE ATTACK-ROLL ENTRIES (Disarm, Grab, Suppress, Aid Attack):
 * these default to the "1-Handed" weapon skill, since a generic action
 * item isn't tied to a specific weapon the way a Weapon item is. If your
 * character is using a different weapon type when they take one of
 * these, open the action's sheet first and change "Weapon Skill" to
 * match (or duplicate the action once per weapon type you use).
 *
 * Safe to re-run: every action is matched by name first and reused
 * rather than duplicated, and the folder is reused if it already exists.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates world Items, filed into an
 *     "Actions" folder in the Items sidebar, and reports how many were
 *     created/skipped in a chat message and the console (F12).
 *  4. Drag any of them onto a character sheet's Actions tab (or onto
 *     the sheet generally) to add that action to the character.
 */

const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
const ACTION_ICONS = {
  "Attack with a Weapon": "attack",
  "Attack with an Improvised Weapon": "attack",
  "Cast a Spell": "cast",
  "Charge": "charge",
  "Disarm": "disarm",
  "Fight Defensively": "defensive",
  "Grab": "grab",
  "Grapple": "grapple",
  "Drag": "grab",
  "Disable a Trap": "skill-check",
  "Break an Object": "break",
  "Attack an Object": "attack-object",
  "Draw a Hidden Weapon": "hidden-weapon",
  "Use Item from Inventory": "use-item",
  "Perform a Skill Check": "skill-check",
  "Suppressing an Enemy's Attack": "suppress",
  "Aiding an Attack Roll": "aid",
  "Aiding a Spellcraft Check": "aid",
  "Aid Another (Skill/Attribute Check)": "aid",
  "Move": "move",
  "Draw or Sheathe a Weapon": "draw-weapon",
  "Standing Up": "stand",
  "Shift": "shift",
  "Disengage": "disengage",
  "Juke": "move",
  "Interacting with an Item": "interact",
  "Retrieve a Stored Item": "retrieve",
  "Crawl": "crawl",
  "Reload": "reload",
  "Activate an Item": "activate",
  "Aim": "aim",
  "Second Wind": "second-wind",
  "Fall Prone": "prone",
  "Coup de Grace": "coup-de-grace",
  "Drain Blood": "coup-de-grace",
  "Feint": "skill-check",
  "Escape Bonds": "skill-check",
  "First Aid": "skill-check",
  "Intensive Care": "skill-check",
  "Treat Status": "skill-check",
  "Increase Speed": "skill-check",
  "Pickpocket": "skill-check",
  "Sneak": "skill-check",
  "Notice Targets": "skill-check",
  "Create Diversion": "skill-check",
  "Sprint": "sprint",
  "Block": "block",
  "Counterattack": "counterattack",
  "Activate Trap": "trap"
};

const ACTIONS = [
  // ================= PRIMARY ACTIONS =================
  {
    name: "Attack with a Weapon",
    category: "primary",
    description: "Make a single attack against a target within your weapon's reach or range. You may attack with two weapons, each at a -10 penalty."
  },
  {
    name: "Attack with an Improvised Weapon",
    category: "primary",
    description: "Make a single attack with an item not normally considered a weapon. The GM will be the final authority on allowing improvised weapons, their requirements for use, and the damage they deal."
  },
  {
    name: "Cast a Spell",
    category: "primary",
    provokesCounterattack: true,
    description: "Cast a spell that requires a primary action. Casting in a threatened area provokes a counterattack unless you cast defensively."
  },
  {
    name: "Charge",
    category: "primary",
    description: "Move up to your speed in a straight line (minimum 2 squares), then make a single melee attack: +2 to the attack, -2 to your Reflex Defence until your next turn. Cannot move through rough terrain or enemies, and this attack cannot combo."
  },
  {
    name: "Disarm",
    category: "primary",
    rollType: "attack",
    checkKey: "oneHanded",
    targetNumberBonus: 10,
    description: "Make an attack roll against a target; they get +10 to Ref Defence (+15 if wielding a two-handed weapon — adjust Defence Bonus above if so). Deals no damage. If successful, the target is disarmed; if you disarmed them with an unarmed attack you may take their weapon, otherwise it falls in their square. On a failure, no effect, and you provoke a counterattack."
  },
  {
    name: "Fight Defensively",
    category: "primary",
    description: "Take a -5 penalty on all attack rolls this turn for a +2 bonus to Ref Defence until your next turn (+5 if you make no attacks at all, including counterattacks; you may only shift, not move your full speed, while doing so). If Trained in Acrobatics, these bonuses increase to +5 / +10. Doesn't apply to opposed rolls made to block/parry."
  },
  {
    name: "Grab",
    category: "primary",
    provokesCounterattack: true,
    rollType: "attack",
    checkKey: "unarmed",
    checkModifier: -5,
    appliesStatus: "grabbed",
    description: "Attempt to grab a target within your reach (unarmed check at -5, unless you have the Pin or Trip technicks). Deals no damage and provokes a counterattack (unless you have Brawler). Only against a creature up to one size larger than you. If successful, the target's speed becomes 0 and they take -2 to attacks (excluding unarmed/light weapons); stacks per grabber. A grabbed creature can't fight, cast, or perform defensively — this last part isn't auto-enforced, so it's a manual reminder for the table. As a primary action, a creature can break free from a number of grabs equal to their Str modifier (min 1) — removing the Grabbed condition is manual too, via the token's status icon."
  },
  {
    name: "Grapple",
    category: "primary",
    rollType: "opposedGrapple",
    appliesStatus: "grabbed",
    description: "Requires the Pin or Trip technick. After a successful Grab, both you and the target make opposed grapple checks (unarmed skill + size modifiers). If you win, you may immediately resolve a technick/ability requiring the target to be grappled (mechanically the same as Grabbed in this system — the book gives it no additional baseline penalty). If you lose, the target isn't grappled but remains grabbed. You may attempt a grapple on an already-grabbed target without another Grab."
  },
  {
    name: "Drag",
    category: "secondary",
    description: "Make an opposed Str check against a creature you have grabbed. If successful, move yourself and it: 1 square if it's 1 size larger than you, 1/2 your base speed if the same size, 3/4 your base speed if 1 size smaller, your full base speed if 2 or more sizes smaller."
  },
  {
    name: "Disable a Trap",
    category: "allOut",
    description: "Target the token holding a trap and make a Disable check (trained only) against its DC. Meeting the DC disarms it, or resets a disarmed trap. Failing a disarm by 5 or more springs the trap on you; failing a reset by 5 or more breaks it. Failing by 4 or less, you believe you succeeded: the GM sees the real result."
  },
  {
    name: "Break an Object",
    category: "primary",
    rollType: "attributeCheck",
    checkKey: "str",
    description: "Make a Str check against the break DC of an unattended object. Meeting the DC moves it -1 step down the Break Gauge, plus an additional -1 step per 5 points you beat the DC by. Break DC by size: Fine 5, Diminutive/Tiny 10, Small/Medium 15, Large/Huge 25/30, Gargantuan 40, Colossal 80 — set the DC above before rolling."
  },
  {
    name: "Attack an Object",
    category: "primary",
    description: "Attack an unattended stationary/moving object, or an item held by another creature. Damage is dealt normally; if it beats the object's durability, the object moves -1 step down the Break Gauge (5 steps down = disabled/destroyed, GM's discretion). Ref Defence: unattended stationary = 5 + size mod; unattended moving = 10 + size mod; worn/held = 10 + size mod + holder's level + holder's Agi mod."
  },
  {
    name: "Draw a Hidden Weapon",
    category: "primary",
    description: "Draw a hidden weapon. Make a Stealth check against the target's Passive Perception to keep it hidden from sight. With the Quick Draw technick, this is a secondary action."
  },
  {
    name: "Use Item from Inventory",
    category: "primary",
    provokesCounterattack: true,
    description: "Use an item directly from your inventory, such as a potion or poison. Provokes a counterattack."
  },
  {
    name: "Perform a Skill Check",
    category: "primary",
    description: "Perform a skill check as a primary action."
  },
  {
    name: "Suppressing an Enemy's Attack",
    category: "primary",
    rollType: "attack",
    checkKey: "oneHanded",
    targetNumber: 10,
    description: "Make an attack roll against an enemy, treating their Ref Defence as 10. Deals no damage and cannot be negated. If successful, the target suffers a -2 penalty to their next attack."
  },
  {
    name: "Aiding an Attack Roll",
    category: "primary",
    rollType: "attack",
    checkKey: "oneHanded",
    targetNumber: 15,
    description: "Make an attack against a target, treating their Ref Defence as 15. Deals no damage and cannot be negated. If successful, you give an ally a +2 bonus to their next attack against that target until the start of your next turn."
  },
  {
    name: "Aiding a Spellcraft Check",
    category: "primary",
    rollType: "skillCheck",
    checkKey: "spellcraft",
    targetNumber: 20,
    description: "Make a DC 20 Spellcraft check; you must be within 6 squares and line of sight of the ally you're aiding. If successful, you give them a +2 bonus to their next Spellcraft check made to cast a spell, until the start of your next turn."
  },
  {
    name: "Aid Another (Skill/Attribute Check)",
    category: "primary",
    description: "Assist an ally's skill or attribute check by making the same check against the same DC -10 (or, at the GM's discretion, a different but related skill). If successful, they gain a +2 bonus to their own check."
  },

  // ================= SECONDARY ACTIONS =================
  {
    name: "Move",
    category: "secondary",
    description: "Move a number of squares up to your base speed (or your mount/vehicle's speed, if applicable)."
  },
  {
    name: "Sneak",
    category: "secondary",
    description: "Made with your move, no extra action. You need cover or concealment to begin. One Stealth check (-5 after moving more than half your speed, -10 after more than your speed) against the Passive Perception of every creature that isn't your ally: you are hidden from each one you beat, and it doesn't see your token until it notices you (a Perception check when you come into its sight, or the Notice Targets action). Attacking or casting reveals you. Improved Stealth and Camouflage are applied."
  },
  {
    name: "Create Diversion",
    category: "secondary",
    description: "Deception check against the Will Defence of every creature that isn't your ally and can see you. If it beats them all, you sneak as part of this action (you still need cover or concealment) even though they were aware of you."
  },
  {
    name: "Draw or Sheathe a Weapon",
    category: "secondary",
    description: "Draw or sheathe a weapon. Sheathing provokes a counterattack. With the Quick Draw technick, this is a minor action."
  },
  {
    name: "Standing Up",
    category: "secondary",
    provokesCounterattack: true,
    description: "Move from prone to standing. Provokes a counterattack. If Trained in Acrobatics, a DC 15 check lets you do this as a minor action instead."
  },
  {
    name: "Shift",
    category: "secondary",
    description: "Move 1 square without provoking a counterattack. Cannot shift while prone."
  },
  {
    name: "Juke",
    category: "secondary",
    description: "As part of your movement, a successful Acrobatics check allows you to move without provoking a counterattack."
  },
  {
    name: "Disengage",
    category: "secondary",
    description: "Move up to half your speed without provoking a counterattack. Cannot move into a threatened square this way."
  },
  {
    name: "Interacting with an Item",
    category: "secondary",
    provokesCounterattack: true,
    description: "Pick up an item/weapon in your square, move an object, open a door, or use a held item. Provokes a counterattack."
  },
  {
    name: "Retrieve a Stored Item",
    category: "secondary",
    provokesCounterattack: true,
    description: "Retrieve an item stored in a pack or other closed container. Provokes a counterattack."
  },
  {
    name: "Crawl",
    category: "secondary",
    description: "Move 1 square while prone."
  },
  {
    name: "Reload",
    category: "secondary",
    description: "Reload ranged weapons with capacity."
  },

  // ================= MINOR ACTIONS =================
  {
    name: "Activate an Item",
    category: "minor",
    description: "Activate an item, such as flipping a switch or lever."
  },
  {
    name: "Aim",
    category: "minor",
    description: "Spend two consecutive minor actions (may be on separate turns) to designate a target in line of sight. Your next ranged attack against them ignores cover. Disrupted if you lose line of sight or take any other action (including reactions) before attacking. Area effects gain no benefit."
  },
  {
    name: "Second Wind",
    category: "minor",
    description: "Heal HP equal to your Vitality score or 1/4 your max HP, whichever is higher. Only characters with Heroic levels may take a Second Wind."
  },
  {
    name: "Fall Prone",
    category: "minor",
    description: "Move from standing to prone. An Acrobatics check lets you fall prone as a free action instead."
  },
  {
    name: "Increase Speed",
    category: "minor",
    description: "Ride (trained only), while mounted, once per turn. DC 20 Ride check (no Take 10): your mount's speed rises by 2 squares until the start of your next turn, +2 more for every 5 points over the DC. On a failure the mount moves -1 step on the Break Gauge; failing by 10 or more, the mount throws you off: you fall prone and take falling damage. As part of a sprint the extra speed is x4, but the mount moves -1 step on the Break Gauge afterwards."
  },

  // ================= ALL-OUT ACTIONS =================
  {
    name: "Coup de Grace",
    category: "allOut",
    description: "Instantly kill an adjacent, helpless creature (regardless of Hero Points) with a melee/ranged weapon, natural attack, or unarmed attack (requires the Brawler technick for unarmed). Cannot target objects, constructs, or vehicles. This death is absolute."
  },
  {
    name: "Feint",
    category: "primary",
    description: "Deception check against a target within your reach, opposed by its Perception (-5 against non-humanoids). If it fails to beat yours, it's flat-footed against your next attack on it before the end of your next turn. Battuta: two minor actions with a sword or knife. Ruse and Trompement are offered after a successful feint."
  },
  {
    name: "Pickpocket",
    category: "primary",
    description: "Stealth check against the Passive Perception +5 of a target within your reach (+5 for each earlier attempt on it in the last 24 hours; Rob Blind +2). Fail by 4 or less: nothing taken and it doesn't notice. Fail by 5 or more: nothing taken and it's alerted. Success: by the world setting, d% on its Steal list (the book) or a random item it carries that could be lifted. Swindle, Grand Scheme, Larceny, Cutpurse, Treasure Hunter and Thieves' Jambiya are applied."
  },
  {
    name: "Notice Targets",
    category: "primary",
    description: "Perception check to find creatures hiding from you that you can see: each one you match or beat with your check (opposed by its Stealth, -5 if it has concealment or cover, -10 if total, and -5 for every 10 squares away) is revealed to you. Retrying against ones you missed is a minor action. Keen Scent ignores cover and concealment within 10 squares; Wide Scan lets you reroll."
  },
  {
    name: "Escape Bonds",
    category: "allOut",
    description: "Acrobatics check to slip free: a net (DC 15, all-out action), rope or chains (DC 20, 1 minute) or manacles (DC 25, 1 minute). Trained in Acrobatics: +10 DC to escape a net as a primary action, or other bonds in 5 turns. Success ends the Helpless status."
  },
  {
    name: "First Aid",
    category: "allOut",
    description: "Requires a medical kit. DC 15 Medicine check on an adjacent wounded creature (DC 25 as a primary action, +5 on yourself): heals 2x your level, +2 per 5 over the DC (max +10), and ends Injuries. On a failure, the creature takes damage equal to its Break Threshold, and dies if that takes it to 0 HP. Once per day per creature."
  },
  {
    name: "Intensive Care",
    category: "allOut",
    description: "8 hours of care (can be done while resting). DC 20 Medicine check, +5 per extra patient (up to six): removes persistent conditions (Injuries, a failed wake check). Once per 24 hours per creature; not on yourself. Target every patient first."
  },
  {
    name: "Treat Status",
    category: "allOut",
    description: "Requires a medical kit. 8 hours (can be done while resting). DC 20 Medicine check, +5 per extra patient (up to five): clears every status that isn't a curse. Target every patient first."
  },
  {
    name: "Drain Blood",
    category: "allOut",
    description: "Vampyrism only. Drink from a helpless living creature in an adjacent square (or one you've pinned with the Pin technick). It moves -1 persistent step on the Break Gauge, cleared only by eight hours of rest; you heal HP equal to its Vit score and move +1 step. A creature driven to the bottom of the Break Gauge this way dies."
  },
  {
    name: "Sprint",
    category: "allOut",
    description: "Move up to 4x your speed in a straight line. Flat-footed while sprinting; cannot move through rough terrain. Usable for a number of turns equal to your Vitality modifier per encounter (need not be consecutive) before requiring an increasing DC Vitality check; failure moves you -1 persistent step down the Break Gauge."
  },

  // ================= REACTIONS =================
  {
    name: "Block",
    category: "reaction",
    rollType: "block",
    checkKey: "oneHanded",
    description: "Requires a shield. When targeted by an attack, make an opposed attack roll with your shield; if you beat it, the incoming attack is treated as having failed to beat your Ref Defence. Each additional Block before your next turn carries a cumulative -5 penalty (applied automatically). Rolls against whichever attack most recently targeted you — use this right after that attack is rolled."
  },
  {
    name: "Counterattack",
    category: "reaction",
    description: "Once per turn, while wielding a melee weapon, make a single melee attack against an enemy that moves out of a square you threaten. Several actions (casting a spell, drinking a potion, standing from prone, etc.) can provoke this. Forced movement never provokes a counterattack unless stated otherwise."
  },
  {
    name: "Activate Trap",
    category: "reaction",
    description: "If an enemy moves into or out of a square containing a trap you can activate, you may trigger it in place of a counterattack."
  }
];

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  // ----- Folder: file every starter action under "Actions" -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const actionsFolder = await getOrCreateFolder("Actions");

  const existingNames = new Set(game.items.filter(i => i.type === "action").map(i => i.name));
  const toCreate = [];
  const skipped = [];

  for (const a of ACTIONS) {
    if (existingNames.has(a.name)) {
      skipped.push(a.name);
      continue;
    }
    toCreate.push({
      name: a.name,
      type: "action",
      img: `${ICON_DIR}/action/${ACTION_ICONS[a.name] ?? "attack"}.svg`,
      folder: actionsFolder.id,
      system: {
        category: a.category,
        provokesCounterattack: a.provokesCounterattack ?? false,
        description: a.description,
        rollType: a.rollType ?? "none",
        checkKey: a.checkKey ?? "",
        checkModifier: a.checkModifier ?? 0,
        targetNumber: a.targetNumber ?? null,
        targetNumberBonus: a.targetNumberBonus ?? 0,
        appliesStatus: a.appliesStatus ?? "none"
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const message = `<div class="last-arc-attack"><strong>Create Starter Actions</strong>`
    + `<div class="attack-note">Created ${created.length} action${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Actions folder in the Items sidebar — drag any onto a character sheet's Actions tab (or onto the sheet generally) to add it.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} starter Action item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Starter Actions:", { created: created.map(i => i.name), skipped });
})();
