/**
 * Last Arc: Tactics Analogue — Starter Actions
 * ---------------------------------------------
 * Creates a starter set of world-level "Action" items covering all five
 * action categories from Chapter 10 (Primary, Secondary, Minor, All-Out,
 * Reaction), so you have something to drag onto a character right away
 * instead of hand-authoring every action from scratch.
 *
 * This is a representative slice, not the full catalog — the book has
 * ~35 named actions total; these are 19 of the most commonly-used ones.
 * Others (Grab, Grapple, Attack an Object, the Aid Another variants,
 * Reload, Retrieve a Stored Item, etc.) can be added the same way by
 * extending the ACTIONS array below, or created by hand via the
 * Items sidebar → Create Item → Action.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates 19 world Items; check the
 *     Items sidebar afterward. Running it again will create duplicates,
 *     so delete the old set first if you want to re-run it.
 *  4. Drag any of them onto a character sheet's Actions tab (or onto
 *     the sheet generally) to add that action to the character.
 */

const ACTIONS = [
  // ----- Primary Actions -----
  {
    name: "Attack with a Weapon",
    category: "primary",
    provokesCounterattack: false,
    description: "Make a single attack against a target within your weapon's reach or range. You may attack with two weapons, each at a -10 penalty."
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
    provokesCounterattack: false,
    description: "Move up to your speed in a straight line (minimum 2 squares), then make a single melee attack: +2 to the attack, -2 to your Reflex Defence until your next turn. Cannot move through rough terrain or enemies, and this attack cannot combo."
  },
  {
    name: "Disarm",
    category: "primary",
    provokesCounterattack: false,
    description: "Make an attack roll against a target; they get +10 to Ref Defence (+15 if wielding a two-handed weapon). Deals no damage. On a success the target is disarmed. On a failure, no effect, and you provoke a counterattack."
  },
  {
    name: "Fight Defensively",
    category: "primary",
    provokesCounterattack: false,
    description: "Take a -5 penalty on all attack rolls this turn for a +2 bonus to Ref Defence until your next turn (+5 if you make no attacks at all, including counterattacks; you may only shift, not move your full speed, while doing so). If Trained in Acrobatics, these bonuses increase to +5 / +10."
  },

  // ----- Secondary Actions -----
  {
    name: "Move",
    category: "secondary",
    provokesCounterattack: false,
    description: "Move a number of squares up to your base speed (or your mount/vehicle's speed, if applicable)."
  },
  {
    name: "Draw or Sheathe a Weapon",
    category: "secondary",
    provokesCounterattack: false,
    description: "Draw or sheathe a weapon. Sheathing provokes a counterattack."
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
    provokesCounterattack: false,
    description: "Move 1 square without provoking a counterattack. Cannot shift while prone."
  },
  {
    name: "Disengage",
    category: "secondary",
    provokesCounterattack: false,
    description: "Move up to half your speed without provoking a counterattack. Cannot move into a threatened square this way."
  },

  // ----- Minor Actions -----
  {
    name: "Activate an Item",
    category: "minor",
    provokesCounterattack: false,
    description: "Activate an item, such as flipping a switch or lever."
  },
  {
    name: "Aim",
    category: "minor",
    provokesCounterattack: false,
    description: "Spend two consecutive minor actions (may be on separate turns) to designate a target in line of sight. Your next ranged attack against them ignores cover. Disrupted if you lose line of sight or take any other action (including reactions) before attacking. Area effects gain no benefit."
  },
  {
    name: "Second Wind",
    category: "minor",
    provokesCounterattack: false,
    description: "Heal HP equal to your Vitality score or 1/4 your max HP, whichever is higher. Only characters with Heroic levels may take a Second Wind."
  },
  {
    name: "Fall Prone",
    category: "minor",
    provokesCounterattack: false,
    description: "Move from standing to prone. An Acrobatics check lets you fall prone as a free action instead."
  },

  // ----- All-Out Actions -----
  {
    name: "Coup de Grace",
    category: "allOut",
    provokesCounterattack: false,
    description: "Instantly kill an adjacent, helpless creature (regardless of Hero Points) with a melee/ranged weapon, natural attack, or unarmed attack (requires the Brawler technick for unarmed). Cannot target objects, constructs, or vehicles. This death is absolute."
  },
  {
    name: "Sprint",
    category: "allOut",
    provokesCounterattack: false,
    description: "Move up to 4x your speed in a straight line. Flat-footed while sprinting; cannot move through rough terrain. Usable for a number of turns equal to your Vitality modifier per encounter (need not be consecutive) before requiring an increasing DC Vitality check; failure moves you -1 persistent step down the Break Gauge."
  },

  // ----- Reactions -----
  {
    name: "Block",
    category: "reaction",
    provokesCounterattack: false,
    description: "Requires a shield. When targeted by an attack, make an opposed attack roll; if you beat it, the incoming attack is treated as having failed to beat your Ref Defence. Each additional Block before your next turn carries a cumulative -5 penalty."
  },
  {
    name: "Counterattack",
    category: "reaction",
    provokesCounterattack: false,
    description: "Once per turn, while wielding a melee weapon, make a single melee attack against an enemy that moves out of a square you threaten. Several actions (casting a spell, drinking a potion, standing from prone, etc.) can provoke this. Forced movement never provokes a counterattack unless stated otherwise."
  },
  {
    name: "Activate Trap",
    category: "reaction",
    provokesCounterattack: false,
    description: "If an enemy moves into or out of a square containing a trap you can activate, you may trigger it in place of a counterattack."
  }
];

(async () => {
  const items = ACTIONS.map(a => ({
    name: a.name,
    type: "action",
    system: {
      category: a.category,
      provokesCounterattack: a.provokesCounterattack,
      description: a.description
    }
  }));

  const created = await Item.createDocuments(items);
  ui.notifications.info(`Last Arc: created ${created.length} starter Action items in the Items sidebar.`);
})();
