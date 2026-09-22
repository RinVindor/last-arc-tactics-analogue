/**
 * Last Arc: Tactics Analogue — Create Magic (Chapter 8)
 *
 * Creates all 76 named spells from the rulebook (Black, Blue, Green, Red
 * and White Magick) as World Items, filed into a "Magic" folder with one
 * subfolder per school, ready to drag onto any spellcaster's Magick tab.
 * Safe to re-run — it skips any spell that already exists (matched by
 * name) instead of creating a duplicate, and reuses folders that already
 * exist instead of making new ones.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Create Magic"), set Macro Type
 *      to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro. It will report how many were created/skipped in
 *      a chat message and in the console (F12).
 *
 * Every spell's Area Template field (the "squares" field on the item's
 * own sheet, used by the Place Area Template button) is set whenever its
 * own Target text describes a multi-creature square burst or cone — "All
 * enemies/allies/creatures within/in N square(s) [cone]" — not only when
 * the book's Special text literally says "This is an area effect."
 * Everything else (every single-target "One creature within N squares"
 * spell) is left at shape "none": that N is its reach, not an area to
 * template, so it's carried in Target's own text instead. High Arcana
 * availability defaults to all 6 options on every spell (the book's own
 * restrictions — Multi-Spell single-target only, Lingering Spell scaling-
 * duration only, etc. — are still shown as chat-card reminders when used,
 * per the existing High Arcana system) — untick any that shouldn't apply
 * to a given spell on its own item sheet.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const ICON = "icons/svg/book.svg";

  const SCHOOL_LABELS = {
    black: "Black Magick",
    blue: "Blue Magick",
    green: "Green Magick",
    red: "Red Magick",
    white: "White Magick"
  };

  const SPELLS = [
    {
      name: "Aphasia",
      school: "black",
      manaCost: 4,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 bonus to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target becomes silenced.", damageFormula: "" },
      ]
    },
    {
      name: "Black Hole",
      school: "black",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "fortitude",
      area: { shape: "circle", size: 6 },
      damageType: "dark",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat a target's Fort Defence, the target takes 2d6 dark damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat a target's Fort Defence, the target takes 3d6 dark damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat a target's Fort Defence, the target takes 4d6 dark damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat a target's Fort Defence, the target takes 5d6 dark damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Corrode",
      school: "black",
      manaCost: 24,
      castingTime: "allOut",
      target: "An unattended item within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "You may choose to target an attended item, adjusting its Ref Defence as necessary (see page 163).",
      tiers: [
        { threshold: 20, label: "Should your check beat the item's break DC, it moves -1 step on the Break Gauge, as well as an additional step for every 5 points by which your check beat the DC. This only affects common items and may not move the item to the bottom of the Break Gauge.", damageFormula: "" },
        { threshold: 25, label: "Should your check beat the item's break DC, it moves -1 step on the Break Gauge, as well as an additional step for every 5 points by which your check beat the DC. This may affect items of uncommon availability or lower, and may not move the item to the bottom of the Break Gauge.", damageFormula: "" },
        { threshold: 30, label: "Should your check beat the item's break DC, it moves -1 step on the Break Gauge, as well as an additional step for every 5 points by which your check beat the DC. This may affect items of rare availability or lower, and may not move the item to the bottom of the Break Gauge.", damageFormula: "" },
        { threshold: 35, label: "Should your check beat the item's break DC, it moves -1 step on the Break Gauge, as well as an additional step for every 5 points by which your check beat the DC. This may affect items of exotic availability or lower, and may not move the item to the bottom of the Break Gauge.", damageFormula: "" },
        { threshold: 40, label: "Should your check beat the item's break DC, it moves -1 step on the Break Gauge, as well as an additional step for every 5 points by which your check beat the DC. This may affect items of epic availability or lower, and may not move the item to the bottom of the Break Gauge.", damageFormula: "" },
      ]
    },
    {
      name: "Darkness",
      school: "black",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 bonus to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target becomes blinded.", damageFormula: "" },
      ]
    },
    {
      name: "Entomb",
      school: "black",
      manaCost: 34,
      castingTime: "allOut",
      target: "One creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 bonus to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target becomes petrified.", damageFormula: "" },
      ]
    },
    {
      name: "Expiry",
      school: "black",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 bonus to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target becomes zombified.", damageFormula: "" },
      ]
    },
    {
      name: "Infest",
      school: "black",
      manaCost: 10,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "dark",
      special: "All creatures adjacent to the target, whose defence was beaten by your check, take 1/2 the damage. Any creature damaged this way takes 1/4 the damage at the start of their next turn. This spell only applies DR to the initial damage.",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Fort Defence, the target takes 2d6 dark damage. At the beginning of the target's next turn, they take 1/2 the damage dealt. At the start of their following turn, 1/4 the damage dealt.", damageFormula: "2d6" },
        { threshold: 20, label: "Should your check beat the target's Fort Defence, the target takes 3d6 dark damage. At the beginning of the target's next turn, they take 1/2 the damage dealt. At the start of their following turn, 1/4 the damage dealt.", damageFormula: "3d6" },
        { threshold: 25, label: "Should your check beat the target's Fort Defence, the target takes 4d6 dark damage. At the beginning of the target's next turn, they take 1/2 the damage dealt. At the start of their following turn, 1/4 the damage dealt.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Fort Defence, the target takes 5d6 dark damage. At the beginning of the target's next turn, they take 1/2 the damage dealt. At the start of their following turn, 1/4 the damage dealt.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Maim",
      school: "black",
      manaCost: 10,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "dark",
      special: "If the target is moved one or more steps down the Break Gauge by this spell, the condition becomes persistent and can only be removed with intensive care or magickal healing that would move the target up the Break Gauge.",
      tiers: [
        { threshold: null, label: "The target takes 4d6 dark damage. Each explosive damage die generates 2 additional dice, rather than 1.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Miasma",
      school: "black",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "dark",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the Fort Defence of the target, and any creatures adjacent to the target, they take 4d6 dark damage and suffer a –1 penalty to all defences until the start of your next turn. Otherwise, creatures take half damage and suffer no defence penalty.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the Fort Defence of the target, and any creatures within 2 squares of the target, they take 4d6 dark damage and suffer a –1 penalty to all defences until the start of your next turn. Otherwise, creatures take half damage and suffer no defence penalty.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the Fort Defence of the target, and any creatures within 3 squares of the target, they take 4d6 dark damage and suffer a –1 penalty to all defences until the start of your next turn. Otherwise, creatures take half damage and suffer no defence penalty.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Mire",
      school: "black",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target becomes diseased.", damageFormula: "" },
      ]
    },
    {
      name: "Sap",
      school: "black",
      manaCost: 16,
      castingTime: "primary",
      target: "One living creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target moves -1 step on the Break Gauge, as well as an additional step for every 10 points your check beat their Fort Defence. This is a death effect.", damageFormula: "" },
      ]
    },
    {
      name: "Torpor",
      school: "black",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target becomes paralysed.", damageFormula: "" },
      ]
    },
    {
      name: "Void",
      school: "black",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "dark",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Fort Defence, the target takes 2d6 dark damage and may only take a single minor action on their next turn. Otherwise, the target takes only half damage and may take actions as normal.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the target's Fort Defence, the target takes 4d6 dark damage and may only take a single minor action on their next turn. Otherwise, the target takes only half damage and may take actions as normal.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Fort Defence, the target takes 6d6 dark damage and may only take a single minor action on their next turn. Otherwise, the target takes only half damage and may take actions as normal.", damageFormula: "6d6" },
        { threshold: 35, label: "Should your check beat the target's Fort Defence, the target takes 8d6 dark damage and may only take a single minor action on their next turn. Otherwise, the target takes only half damage and may take actions as normal.", damageFormula: "8d6" },
      ]
    },
    {
      name: "Charm",
      school: "blue",
      manaCost: 34,
      castingTime: "allOut",
      target: "One creature within 12 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell. Should the creature be attacked, take damage, or be moved down the Break Gauge by you or an ally, the effect ends. Charmed creatures are immune to mind effects. This spell does not affect summoned creatures. This is a mind effect. May be dispelled.",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Will Defence, the target becomes charmed, treating your allies as its allies and your enemies as its enemies, acting to the best of their abilities for 2 turns.", damageFormula: "" },
        { threshold: 25, label: "Should your check beat the target's Will Defence, the target becomes charmed, treating your allies as its allies and your enemies as its enemies, acting to the best of their abilities for 3 turns.", damageFormula: "" },
        { threshold: 30, label: "Should your check beat the target's Will Defence, the target becomes charmed, treating your allies as its allies and your enemies as its enemies, acting to the best of their abilities for 4 turns.", damageFormula: "" },
        { threshold: 35, label: "Should your check beat the target's Will Defence, the target becomes charmed, treating your allies as its allies and your enemies as its enemies, acting to the best of their abilities for 5 turns.", damageFormula: "" },
      ]
    },
    {
      name: "Fear",
      school: "blue",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell. This is a fear effect.",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Will Defence, the target can only take a single primary action on their next turn.", damageFormula: "" },
        { threshold: 20, label: "Should your check beat the target's Will Defence, the target can only take a single secondary action on their next turn.", damageFormula: "" },
        { threshold: 25, label: "Should your check beat the target's Will Defence, the target can only take a single minor action on their next turn.", damageFormula: "" },
        { threshold: 30, label: "Should your check beat the target's Will Defence, the target can take no actions on its next turn and is treated as flat-footed until the start of your next turn.", damageFormula: "" },
      ]
    },
    {
      name: "Gravity",
      school: "blue",
      manaCost: 10,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "If the target is actively flying, they must immediately land in the nearest available square(s). This movement does not provoke counterattacks. Casting this spell on a creature affected by the Levitation spell instead ends the spell's effect. Higher-level targets gain a +5 to their defence against this spell. May be dispelled.",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Fort Defence, the target becomes encumbered until the start of your next turn.", damageFormula: "" },
        { threshold: 25, label: "Should your check beat the target's Fort Defence, the target becomes encumbered for 2 turns.", damageFormula: "" },
        { threshold: 30, label: "Should your check beat the target's Fort Defence, the target becomes encumbered for 3 turns.", damageFormula: "" },
        { threshold: 35, label: "Should your check beat the target's Fort Defence, the target becomes encumbered for 4 turns.", damageFormula: "" },
      ]
    },
    {
      name: "Haste",
      school: "blue",
      manaCost: 4,
      castingTime: "secondary",
      target: "You, or a single creature within 12 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Casting this spell on a slowed creature instead removes the slow status. May be dispelled.",
      tiers: [
        { threshold: 15, label: "Target's speed is increased by 2 squares and target gains a +2 bonus to Acrobatics and Athletics checks for the duration of the encounter.", damageFormula: "" },
        { threshold: 20, label: "Target's speed is increased by 2 squares and target gains a +3 bonus to Acrobatics and Athletics checks for the duration of the encounter.", damageFormula: "" },
        { threshold: 25, label: "Target's speed is increased by 2 squares and target gains a +4 bonus to Acrobatics and Athletics checks for the duration of the encounter.", damageFormula: "" },
        { threshold: 30, label: "Target's speed is increased by 2 squares and target gains a +5 bonus to Acrobatics and Athletics checks for the duration of the encounter.", damageFormula: "" },
      ]
    },
    {
      name: "Inertia",
      school: "blue",
      manaCost: 6,
      castingTime: "secondary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell. Additionally, casting this spell on a creature affected by the Haste spell instead ends the spell's effect.",
      tiers: [
        { threshold: null, label: "The target becomes slowed.", damageFormula: "" },
      ]
    },
    {
      name: "Invisibility",
      school: "blue",
      manaCost: 10,
      castingTime: "primary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "May be dispelled.",
      tiers: [
        { threshold: 20, label: "Target gains concealment from all creatures for the duration of the encounter. Actions other than moving, sneaking, or interacting with unattended objects (subject to GM discretion) immediately end this spell's effects.", damageFormula: "" },
        { threshold: 25, label: "Target gains concealment from all creatures for the duration of the encounter, and gains a +2 bonus to Stealth checks. Actions other than moving, sneaking, or interacting with unattended objects (subject to GM discretion) immediately end this spell's effects.", damageFormula: "" },
        { threshold: 30, label: "Target gains concealment from all creatures for the duration of the encounter, and gains a +5 bonus to Stealth checks. Actions other than moving, sneaking, or interacting with unattended objects (subject to GM discretion) immediately end this spell's effects.", damageFormula: "" },
        { threshold: 35, label: "Target gains concealment from all creatures for the duration of the encounter, and gains a +10 bonus to Stealth checks. Actions other than moving, sneaking, or interacting with unattended objects (subject to GM discretion) immediately end this spell's effects.", damageFormula: "" },
      ]
    },
    {
      name: "Levitation",
      school: "blue",
      manaCost: 24,
      castingTime: "primary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Casting this spell on a creature affected by the Gravity spell instead ends the spell's effect. May be dispelled.",
      tiers: [
        { threshold: 15, label: "Target gains hover and a fly speed equal to 3/4 their base speed for 2 turns.", damageFormula: "" },
        { threshold: 20, label: "Target gains hover and a fly speed equal to 3/4 their base speed for 3 turns.", damageFormula: "" },
        { threshold: 25, label: "Target gains hover and a fly speed equal to 3/4 their base speed for 4 turns.", damageFormula: "" },
        { threshold: 30, label: "Target gains hover and a fly speed equal to 3/4 their base speed for 5 turns.", damageFormula: "" },
      ]
    },
    {
      name: "Metamorphosis",
      school: "blue",
      manaCost: 16,
      castingTime: "primary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "May be dispelled.",
      tiers: [
        { threshold: 20, label: "The target gains a +2 bonus to the next Deception check to make a deceptive appearance, whether for creature or object.", damageFormula: "" },
        { threshold: 25, label: "The target gains a +5 bonus to the next Deception check to make a deceptive appearance, whether for creature or object.", damageFormula: "" },
        { threshold: 30, label: "The target gains a +10 bonus to the next Deception check to make a deceptive appearance, whether for creature or object.", damageFormula: "" },
      ]
    },
    {
      name: "Muddle",
      school: "blue",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell. This is a mind effect.",
      tiers: [
        { threshold: null, label: "The target becomes confused.", damageFormula: "" },
      ]
    },
    {
      name: "Phase",
      school: "blue",
      manaCost: 24,
      castingTime: "primary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Should you cast this spell on an unwilling target, the check must beat the target's Will Defence. Additionally, casting this spell on an incorporeal creature instead causes the target to lose the incorporeal trait for the duration of the spell. May be dispelled.",
      tiers: [
        { threshold: 20, label: "Target becomes incorporeal for 2 turns.", damageFormula: "" },
        { threshold: 25, label: "Target becomes incorporeal for 3 turns.", damageFormula: "" },
        { threshold: 30, label: "Target becomes incorporeal for 4 turns.", damageFormula: "" },
        { threshold: 35, label: "Target becomes incorporeal for 5 turns.", damageFormula: "" },
      ]
    },
    {
      name: "Polymorph",
      school: "blue",
      manaCost: 34,
      castingTime: "allOut",
      target: "One living creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell. Casting this spell on a creature affected by toad instead removes the toad status.",
      tiers: [
        { threshold: null, label: "The target gains the toad status.", damageFormula: "" },
      ]
    },
    {
      name: "Repose",
      school: "blue",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell. This is a mind effect.",
      tiers: [
        { threshold: null, label: "The target is put to sleep.", damageFormula: "" },
      ]
    },
    {
      name: "Teleport",
      school: "blue",
      manaCost: 24,
      castingTime: "allOut",
      target: "You, or one object or creature within 6 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "If an object you target contains other objects or creatures inside, they are teleported as well. If a creature you target is carrying a rider, the rider is teleported as well. Should you cast this spell on an unwilling target, the check must beat the target's Fort Defence. You must have line of sight on the destination. Higher-level targets gain a +5 to their defence against this spell.",
      tiers: [
        { threshold: 20, label: "You can move a medium or smaller target up to 6 squares.", damageFormula: "" },
        { threshold: 25, label: "You can move a large or smaller target up to 12 squares.", damageFormula: "" },
        { threshold: 30, label: "You can move a huge or smaller target up to 18 squares.", damageFormula: "" },
        { threshold: 35, label: "You can move a gargantuan or smaller target up to 24 squares.", damageFormula: "" },
        { threshold: 40, label: "You can move a colossal or smaller target up to 30 squares.", damageFormula: "" },
      ]
    },
    {
      name: "Aqua Blast",
      school: "green",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: null, label: "The target becomes drenched. Should your check beat both the target's Ref and Fort Defence, they are also knocked prone and moved 2 squares directly away from you, as well as an additional 2 squares for every 5 points by which your check beat their Fort Defence (maximum 6 squares).", damageFormula: "" },
      ]
    },
    {
      name: "Boulder",
      school: "green",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "bludgeoning",
      special: "The secondary effect of this spell is a stun.",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Ref Defence, the target takes 2d6 blunt damage. Should your check beat both the target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "2d6" },
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 3d6 blunt damage. Should your check beat both the target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "3d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 4d6 blunt damage. Should your check beat both the target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 5d6 blunt damage. Should your check beat both the target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Cataclysm",
      school: "green",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "bludgeoning",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage. This spell does not affect creatures with hover. The secondary effect of this spell is a stun.",
      tiers: [
        { threshold: 20, label: "Should your check beat a target's Ref Defence, the target takes 2d6 blunt damage. Otherwise, they take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become flat-footed. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat a target's Ref Defence, the target takes 3d6 blunt damage. Otherwise, they take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become flat-footed. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat a target's Ref Defence, the target takes 4d6 blunt damage. Otherwise, they take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become flat-footed. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat a target's Ref Defence, the target takes 5d6 blunt damage. Otherwise, they take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become flat-footed. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Entangle",
      school: "green",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "piercing",
      special: "This spell does not affect creatures with hover. Creatures cannot gain hover while affected by this spell.",
      tiers: [
        { threshold: null, label: "The target's movement is reduced to 0 and they become flat-footed until the start of your next turn. As a secondary action, the target may make an Unarmed check (applying grapple modifiers) against your initial Spellcraft check to end the effect. Should the target attempt to end the effect and fail, they take 2d6 piercing damage.", damageFormula: "" },
      ]
    },
    {
      name: "Overgrowth",
      school: "green",
      manaCost: 16,
      castingTime: "primary",
      target: "You",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "piercing",
      special: "This spell does not affect creatures with hover. Should you gain hover, the effect ends. May be dispelled.",
      tiers: [
        { threshold: 20, label: "All squares within 2 squares of you are treated as rough terrain for 2 turns. Creatures moving into, through, or out of this zone take 4d6 piercing damage.", damageFormula: "4d6" },
        { threshold: 25, label: "All squares within 2 squares of you are treated as rough terrain for 3 turns. Creatures moving into, through, or out of this zone take 4d6 piercing damage.", damageFormula: "4d6" },
        { threshold: 30, label: "All squares within 2 squares of you are treated as rough terrain for 4 turns. Creatures moving into, through, or out of this zone take 4d6 piercing damage.", damageFormula: "4d6" },
        { threshold: 35, label: "All squares within 2 squares of you are treated as rough terrain for 5 turns. Creatures moving into, through, or out of this zone take 4d6 piercing damage.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Quake",
      school: "green",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "bludgeoning",
      special: "This spell does not affect creatures with hover. The secondary effect of this spell is a stun.",
      tiers: [
        { threshold: 20, label: "Should your check beat the Ref Defence of the target, and any creatures adjacent to the target, they take 4d6 blunt damage. Otherwise, creatures take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the Ref Defence of the target, and any creatures within 2 squares of the target, they take 4d6 blunt damage. Otherwise, creatures take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the Ref Defence of the target, and any creatures within 3 squares of the target, they take 4d6 blunt damage. Otherwise, creatures take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes flat-footed until the start of your next turn. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Shockwave",
      school: "green",
      manaCost: 10,
      castingTime: "primary",
      target: "All creatures in a 6 square cone",
      defenceType: "reflex",
      area: { shape: "cone", size: 6 },
      damageType: "bludgeoning",
      special: "This spell does not affect creatures with hover. The secondary effect of this spell is a stun.",
      tiers: [
        { threshold: null, label: "Should your check beat a target's Ref Defence, the target takes 4d6 blunt damage. Otherwise, they take half damage. Additionally, should the check beat both a target's Ref and Fort Defence, they become flat-footed. If you beat the target's Fort Defence by 5 or more, they are also knocked prone.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Succession",
      school: "green",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "piercing",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage. This spell does not affect creatures with hover.",
      tiers: [
        { threshold: 20, label: "Should your check beat a target's Ref Defence, the target takes 2d6 piercing damage, has their speed reduced to 0, and becomes flat-footed until the start of your next turn. Otherwise, they take half damage, do not have their speed reduced, and do not become flat-footed. As a secondary action, the target may make an Unarmed check (applying grapple modifiers) against your initial Spellcraft check to end the effect. Should the target attempt to end the effect and fail, they take 2d6 piercing damage.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat a target's Ref Defence, the target takes 3d6 piercing damage, has their speed reduced to 0, and becomes flat-footed until the start of your next turn. Otherwise, they take half damage, do not have their speed reduced, and do not become flat-footed. As a secondary action, the target may make an Unarmed check (applying grapple modifiers) against your initial Spellcraft check to end the effect. Should the target attempt to end the effect and fail, they take 2d6 piercing damage.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat a target's Ref Defence, the target takes 4d6 piercing damage, has their speed reduced to 0, and becomes flat-footed until the start of your next turn. Otherwise, they take half damage, do not have their speed reduced, and do not become flat-footed. As a secondary action, the target may make an Unarmed check (applying grapple modifiers) against your initial Spellcraft check to end the effect. Should the target attempt to end the effect and fail, they take 2d6 piercing damage.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat a target's Ref Defence, the target takes 5d6 piercing damage, has their speed reduced to 0, and becomes flat-footed until the start of your next turn. Otherwise, they take half damage, do not have their speed reduced, and do not become flat-footed. As a secondary action, the target may make an Unarmed check (applying grapple modifiers) against your initial Spellcraft check to end the effect. Should the target attempt to end the effect and fail, they take 2d6 piercing damage.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Tempest",
      school: "green",
      manaCost: 10,
      castingTime: "primary",
      target: "You",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "slashing",
      special: "May be dispelled.",
      tiers: [
        { threshold: 20, label: "At the end of your turn, adjacent creatures take 4d6 slashing damage. This effect lasts for 2 turns.", damageFormula: "4d6" },
        { threshold: 25, label: "At the end of your turn, adjacent creatures take 4d6 slashing damage. This effect lasts for 3 turns.", damageFormula: "4d6" },
        { threshold: 30, label: "At the end of your turn, adjacent creatures take 4d6 slashing damage. This effect lasts for 4 turns.", damageFormula: "4d6" },
        { threshold: 35, label: "At the end of your turn, adjacent creatures take 4d6 slashing damage. This effect lasts for 5 turns.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Tidal Wave",
      school: "green",
      manaCost: 10,
      castingTime: "primary",
      target: "All creatures within a 6 square cone",
      defenceType: "reflex",
      area: { shape: "cone", size: 6 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: null, label: "The target becomes drenched. Additionally, should your check beat both a target's Ref and Fort Defence, they are knocked prone and moved 2 squares directly away from you, as well as an additional 2 squares for every 5 points by which your check beat the target's Fort Defence (maximum 6 squares).", damageFormula: "" },
      ]
    },
    {
      name: "Torrent",
      school: "green",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: null, label: "The target becomes drenched and suffers a -2 penalty to all skill checks and attack rolls until the start of your next turn. Additionally, should your check beat both a target's Ref and Fort Defence, they are knocked prone and moved 2 squares directly away from you, as well as an additional 2 squares for every 5 points by which your check beat the target's Fort Defence (maximum 6 squares).", damageFormula: "" },
      ]
    },
    {
      name: "Whirlwind",
      school: "green",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "fortitude",
      area: { shape: "none", size: 0 },
      damageType: "slashing",
      special: "Can be dispelled. This is a stun.",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Fort Defence, the target takes 4d6 slashing damage at the start of each of their turns, their movement speed is reduced to 0 squares, and they take a -5 penalty to all skill checks and attack rolls for 2 turns. The target falls prone when this effect ends. If the target takes damage from another source, other than this spell or themselves, this effect ends.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the target's Fort Defence, the target takes 4d6 slashing damage at the start of each of their turns, their movement speed is reduced to 0 squares, and they take a -5 penalty to all skill checks and attack rolls for 3 turns. The target falls prone when this effect ends. If the target takes damage from another source, other than this spell or themselves, this effect ends.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Fort Defence, the target takes 4d6 slashing damage at the start of each of their turns, their movement speed is reduced to 0 squares, and they take a -5 penalty to all skill checks and attack rolls for 4 turns. The target falls prone when this effect ends. If the target takes damage from another source, other than this spell or themselves, this effect ends.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat the target's Fort Defence, the target takes 4d6 slashing damage at the start of each of their turns, their movement speed is reduced to 0 squares, and they take a -5 penalty to all skill checks and attack rolls for 5 turns. The target falls prone when this effect ends. If the target takes damage from another source, other than this spell or themselves, this effect ends.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Windburst",
      school: "green",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "slashing",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat the Ref Defence of a target, the target takes 2d6 slashing damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the Ref Defence of a target, the target takes 3d6 slashing damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat the Ref Defence of a target, the target takes 4d6 slashing damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat the Ref Defence of a target, the target takes 5d6 slashing damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Wind Slash",
      school: "green",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "slashing",
      special: "",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Ref Defence, the target takes 2d6 slashing damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "2d6" },
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 3d6 slashing damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "3d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 4d6 slashing damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 5d6 slashing damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target's movement speed is reduced by 2 squares until the start of your next turn.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Ark Blast",
      school: "red",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "lightning",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat the Ref Defence of a target, the target takes 2d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the Ref Defence of a target, the target takes 3d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat the Ref Defence of a target, the target takes 4d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat the Ref Defence of a target, the target takes 5d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Blizzard",
      school: "red",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "ice",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the Ref Defence of the target, and any creatures adjacent to the target, they take 4d6 cold damage. Otherwise, creatures take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the Ref Defence of the target, and any creatures within 2 squares of the target, they take 4d6 cold damage. Otherwise, creatures take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the Ref Defence of the target, and any creatures within 3 squares of the target, they take 4d6 cold damage. Otherwise, creatures take half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Chain Lightning",
      school: "red",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "lightning",
      special: "This spell uses the same check against all targets and cannot target the same creature more than once in a single cast, nor can it ever target the caster. Additionally, when this spell randomly selects targets, it prioritizes creatures that are drenched or weak to electric damage, even if another creature is closer, and cannot target creatures immune to electric damage. Lastly, when this spell randomly selects targets, this spell ignores concealment.",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 4d6 electric damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed. Lastly, whenever the check beats a target's Ref Defence, this spell randomly targets the closest creature within 2 squares of the spell's last target. No more than 3 creatures can be targeted in a single cast.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 4d6 electric damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed. Lastly, whenever the check beats a target's Ref Defence, this spell randomly targets the closest creature within 2 squares of the spell's last target. This spell may target up to 4 creatures in a single cast.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 4d6 electric damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed. Lastly, whenever the check beats a target's Ref Defence, this spell randomly targets the closest creature within 2 squares of the spell's last target. This spell may target up to 5 creatures in a single cast.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat the target's Ref Defence, the target takes 4d6 electric damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed. Lastly, whenever the check beats a target's Ref Defence, this spell randomly targets the closest creature within 2 squares of the spell's last target. This spell may target up to 6 creatures in a single cast.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Ember",
      school: "red",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "fire",
      special: "",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Ref Defence, the target takes 2d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "2d6" },
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 3d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "3d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 4d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 5d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Fireball",
      school: "red",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "fire",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 4d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 6d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "6d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 8d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "8d6" },
        { threshold: 35, label: "Should your check beat the target's Ref Defence, the target takes 10d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat the Ref Defence of any creatures adjacent to the target, they take half that damage. Otherwise, they take no damage.", damageFormula: "10d6" },
      ]
    },
    {
      name: "Firestorm",
      school: "red",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "fire",
      special: "This spell only applies DR to the initial damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat the Ref Defence of the target, and any creatures adjacent to the target, they take 4d6 fire damage. Otherwise, creatures take only half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the Ref Defence of the target, and any creatures within 2 squares of the target, they take 4d6 fire damage. Otherwise, creatures take only half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the Ref Defence of the target, and any creatures within 3 squares of the target, they take 4d6 fire damage. Otherwise, creatures take only half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Flamethrower",
      school: "red",
      manaCost: 16,
      castingTime: "primary",
      target: "All creatures in a 6 square cone",
      defenceType: "reflex",
      area: { shape: "cone", size: 6 },
      damageType: "fire",
      special: "This spell only applies DR to the initial damage.",
      tiers: [
        { threshold: null, label: "Should your check beat the Ref Defence of a target, the target takes 4d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Frost Wave",
      school: "red",
      manaCost: 16,
      castingTime: "primary",
      target: "All creatures in a 6 square cone",
      defenceType: "reflex",
      area: { shape: "cone", size: 6 },
      damageType: "ice",
      special: "",
      tiers: [
        { threshold: null, label: "Should your check beat the Ref Defence of a target, the target takes 4d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Galvanic Strike",
      school: "red",
      manaCost: 10,
      castingTime: "secondary",
      target: "You",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "lightning",
      special: "This spell's damage is not altered by talents, technicks, or other abilities that augment melee damage. Does not stack with the Gelid Strike spell.",
      tiers: [
        { threshold: 15, label: "Until the start of your next turn, your melee attacks deal +1d6 electric damage.", damageFormula: "1d6" },
        { threshold: 20, label: "Until the start of your next turn, your melee attacks deal +2d6 electric damage.", damageFormula: "2d6" },
        { threshold: 25, label: "Until the start of your next turn, your melee attacks deal +3d6 electric damage.", damageFormula: "3d6" },
        { threshold: 30, label: "Until the start of your next turn, your melee attacks deal +4d6 electric damage.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Gelid Strike",
      school: "red",
      manaCost: 10,
      castingTime: "secondary",
      target: "You",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "ice",
      special: "This spell's damage is not altered by talents, technicks, or other abilities that augment melee damage. Does not stack with the Scorching Strike spell.",
      tiers: [
        { threshold: 15, label: "Until the start of your next turn, your melee attacks deal +1d6 cold damage.", damageFormula: "1d6" },
        { threshold: 20, label: "Until the start of your next turn, your melee attacks deal +2d6 cold damage.", damageFormula: "2d6" },
        { threshold: 25, label: "Until the start of your next turn, your melee attacks deal +3d6 cold damage.", damageFormula: "3d6" },
        { threshold: 30, label: "Until the start of your next turn, your melee attacks deal +4d6 cold damage.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Ice Blast",
      school: "red",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "ice",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 2d6 cold damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 4d6 cold damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 6d6 cold damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "6d6" },
        { threshold: 35, label: "Should your check beat the target's Ref Defence, the target takes 8d6 cold damage. Otherwise, the target takes only half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "8d6" },
      ]
    },
    {
      name: "Icicle",
      school: "red",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "ice",
      special: "",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Ref Defence, the target takes 1d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "1d6" },
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 2d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 3d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 4d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Inferno",
      school: "red",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "fire",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage. This spell only applies DR to the initial damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat a target's Ref Defence, the target takes 2d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat a target's Ref Defence, the target takes 3d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat a target's Ref Defence, the target takes 4d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat a target's Ref Defence, the target takes 5d6 fire damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Lightning Bolt",
      school: "red",
      manaCost: 16,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "lightning",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 2d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 4d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 6d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "6d6" },
        { threshold: 35, label: "Should your check beat the target's Ref Defence, the target takes 8d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref and Fort Defence, the target becomes paralysed.", damageFormula: "8d6" },
      ]
    },
    {
      name: "Scorching Strike",
      school: "red",
      manaCost: 10,
      castingTime: "secondary",
      target: "You",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "fire",
      special: "This spell's damage is not altered by talents, technicks, or other abilities that augment melee damage. Does not stack with the Galvanic Strike spell.",
      tiers: [
        { threshold: 15, label: "Until the start of your next turn, your melee attacks deal +1d6 fire damage.", damageFormula: "1d6" },
        { threshold: 20, label: "Until the start of your next turn, your melee attacks deal +2d6 fire damage.", damageFormula: "2d6" },
        { threshold: 25, label: "Until the start of your next turn, your melee attacks deal +3d6 fire damage.", damageFormula: "3d6" },
        { threshold: 30, label: "Until the start of your next turn, your melee attacks deal +4d6 fire damage.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Shock",
      school: "red",
      manaCost: 6,
      castingTime: "primary",
      target: "One creature within 6 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "lightning",
      special: "",
      tiers: [
        { threshold: 15, label: "Should your check beat the target's Ref Defence, the target takes 1d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref Defence and Fort Defence, the target becomes paralysed.", damageFormula: "1d6" },
        { threshold: 20, label: "Should your check beat the target's Ref Defence, the target takes 2d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref Defence and Fort Defence, the target becomes paralysed.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat the target's Ref Defence, the target takes 3d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref Defence and Fort Defence, the target becomes paralysed.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat the target's Ref Defence, the target takes 4d6 electric damage. Otherwise, the target takes half damage. Additionally, should your check beat both the target's Ref Defence and Fort Defence, the target becomes paralysed.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Thunderstorm",
      school: "red",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "reflex",
      area: { shape: "none", size: 0 },
      damageType: "lightning",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the Ref Defence of the target and any creatures adjacent to the target, they take 4d6 electric damage. Otherwise, creatures take only half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become paralysed.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the Ref Defence of the target and any creatures within 2 squares of the target, they take 4d6 electric damage. Otherwise, creatures take only half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become paralysed.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the Ref Defence of the target and any creatures within 3 squares of the target, they take 4d6 electric damage. Otherwise, creatures take only half damage. Additionally, should your check beat both a target's Ref and Fort Defence, they become paralysed.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Whiteout",
      school: "red",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "reflex",
      area: { shape: "circle", size: 6 },
      damageType: "ice",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat a target's Ref Defence, the target takes 2d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat a target's Ref Defence, the target takes 3d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat a target's Ref Defence, the target takes 4d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat a target's Ref Defence, the target takes 5d6 cold damage. Otherwise, the target takes half damage. Additionally, should your check beat both a target's Ref and Fort Defence, the target loses their minor action on their next turn.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Banish",
      school: "white",
      manaCost: 24,
      castingTime: "primary",
      target: "A single summoned creature within 6 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Higher-level targets gain a +5 to their defence against this spell.",
      tiers: [
        { threshold: null, label: "The target is immediately unsummoned.", damageFormula: "" },
      ]
    },
    {
      name: "Barrier",
      school: "white",
      manaCost: 16,
      castingTime: "secondary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Elemental damage reduces this effect's DR by 5 if the damage exceeds your DR. Does not stack with the Ward spell. May be dispelled.",
      tiers: [
        { threshold: 25, label: "The target gains DR 5 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 30, label: "The target gains DR 10 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 35, label: "The target gains DR 15 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
      ]
    },
    {
      name: "Cleanse",
      school: "white",
      manaCost: 6,
      castingTime: "primary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: 15, label: "The target is cleared of all poison.", damageFormula: "" },
        { threshold: 20, label: "The target is cleared of poison, blind, and silence.", damageFormula: "" },
        { threshold: 25, label: "The target is cleared of poison, blind, silence, slow, and paralysis.", damageFormula: "" },
        { threshold: 30, label: "The target is cleared of poison, blind, silence, slow, paralysis, confusion, disease, and sleep.", damageFormula: "" },
        { threshold: 35, label: "The target is cleared of poison, blind, silence, slow, paralysis, confusion, disease, sleep, petrify, toad, and zombify.", damageFormula: "" },
        { threshold: 40, label: "The target is cleared of poison, blind, silence, slow, paralysis, confusion, disease, sleep, petrify, toad, zombify, and curses.", damageFormula: "" },
      ]
    },
    {
      name: "Curatio",
      school: "white",
      manaCost: 24,
      castingTime: "primary",
      target: "You, or a single living creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: 20, label: "The target is healed an amount of HP equal to 3x your character level.", damageFormula: "3 * @details.level" },
        { threshold: 25, label: "The target is healed an amount of HP equal to 4x your character level.", damageFormula: "4 * @details.level" },
        { threshold: 30, label: "The target is healed an amount of HP equal to 5x your character level.", damageFormula: "5 * @details.level" },
      ]
    },
    {
      name: "Cure",
      school: "white",
      manaCost: 6,
      castingTime: "primary",
      target: "You, or a single living creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: 15, label: "The target is healed an amount of HP equal to 5 + your character level.", damageFormula: "5 + @details.level" },
        { threshold: 20, label: "The target is healed an amount of HP equal to 10 + your character level.", damageFormula: "10 + @details.level" },
        { threshold: 25, label: "The target is healed an amount of HP equal to 15 + your character level.", damageFormula: "15 + @details.level" },
        { threshold: 30, label: "The target is healed an amount of HP equal to 20 + your character level.", damageFormula: "20 + @details.level" },
      ]
    },
    {
      name: "Dispel",
      school: "white",
      manaCost: 10,
      castingTime: "primary",
      target: "You, or a single creature within 12 squares and within line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "When cast on an ally, their Will Defence is treated as 5 lower.",
      tiers: [
        { threshold: null, label: "Any and all effects currently affecting the target, that may be dispelled, immediately end.", damageFormula: "" },
      ]
    },
    {
      name: "Faith",
      school: "white",
      manaCost: 10,
      castingTime: "secondary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "May be dispelled.",
      tiers: [
        { threshold: 15, label: "The target gains a +1 bonus to both their Fort and Will Defence for the duration of the encounter.", damageFormula: "" },
        { threshold: 20, label: "The target gains a +2 bonus to both their Fort and Will Defence for the duration of the encounter.", damageFormula: "" },
        { threshold: 25, label: "The target gains a +3 bonus to both their Fort and Will Defence for the duration of the encounter.", damageFormula: "" },
        { threshold: 30, label: "The target gains a +4 bonus to both their Fort and Will Defence for the duration of the encounter.", damageFormula: "" },
        { threshold: 35, label: "The target gains a +5 bonus to both their Fort and Will Defence for the duration of the encounter.", damageFormula: "" },
      ]
    },
    {
      name: "Healing Wind",
      school: "white",
      manaCost: 10,
      castingTime: "allOut",
      target: "All allies within 6 squares",
      defenceType: "none",
      area: { shape: "circle", size: 6 },
      damageType: "",
      special: "This spell only gains 1/2 the benefit from the Healer's Blessing talents.",
      tiers: [
        { threshold: 20, label: "Targets are healed an amount of HP equal to 5 + 1/4 your character level.", damageFormula: "5 + floor(@details.level / 4)" },
        { threshold: 25, label: "Targets are healed an amount of HP equal to 5 + 1/2 your character level.", damageFormula: "5 + floor(@details.level / 2)" },
        { threshold: 30, label: "Targets are healed an amount of HP equal to 5 + 3/4 your character level.", damageFormula: "5 + floor((@details.level * 3) / 4)" },
        { threshold: 35, label: "Targets are healed an amount of HP equal to 5 + your character level.", damageFormula: "5 + @details.level" },
      ]
    },
    {
      name: "Holy",
      school: "white",
      manaCost: 24,
      castingTime: "primary",
      target: "One creature within 12 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "light",
      special: "",
      tiers: [
        { threshold: 20, label: "Should your check beat the Will Defence of the target and any creatures adjacent to the target, they take 4d6 holy damage, and suffer a –2 penalty to all skill checks and attack rolls until the start of your next turn. Otherwise, creatures take half damage and suffer no skill or attack penalties.", damageFormula: "4d6" },
        { threshold: 25, label: "Should your check beat the Will Defence of the target and any creatures within 2 squares of the target, they take 4d6 holy damage, and suffer a –2 penalty to all skill checks and attack rolls until the start of your next turn. Otherwise, creatures take half damage and suffer no skill or attack penalties.", damageFormula: "4d6" },
        { threshold: 30, label: "Should your check beat the Will Defence of the target and any creatures within 3 squares of the target, they take 4d6 holy damage, and suffer a –2 penalty to all skill checks and attack rolls until the start of your next turn. Otherwise, creatures take half damage and suffer no skill or attack penalties.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Illuminate",
      school: "white",
      manaCost: 4,
      castingTime: "secondary",
      target: "You",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "As a minor action, you may end this effect. May be dispelled.",
      tiers: [
        { threshold: 15, label: "Until the end of the encounter, all creatures that remain within 4 squares of you lose concealment due to lighting conditions, while creatures with total concealment instead only gain concealment.", damageFormula: "" },
        { threshold: 20, label: "Until the end of the encounter, all creatures that remain within 6 squares of you lose concealment due to lighting conditions, while creatures with total concealment instead only gain concealment.", damageFormula: "" },
        { threshold: 25, label: "Until the end of the encounter, all creatures that remain within 8 squares of you lose concealment due to lighting conditions, while creatures with total concealment instead only gain concealment.", damageFormula: "" },
        { threshold: 30, label: "Until the end of the encounter, all creatures that remain within 10 squares of you lose concealment due to lighting conditions, while creatures with total concealment instead only gain concealment.", damageFormula: "" },
        { threshold: 35, label: "Until the end of the encounter, all creatures that remain within 12 squares of you lose concealment due to lighting conditions, while creatures with total concealment instead only gain concealment.", damageFormula: "" },
      ]
    },
    {
      name: "Luminescence",
      school: "white",
      manaCost: 34,
      castingTime: "allOut",
      target: "All enemies within 6 squares",
      defenceType: "will",
      area: { shape: "circle", size: 6 },
      damageType: "light",
      special: "Targets that occupy more than one square within the area of effect take +1 die of damage.",
      tiers: [
        { threshold: 20, label: "Should your check beat a target's Will Defence, the target takes 2d6 holy damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "2d6" },
        { threshold: 25, label: "Should your check beat a target's Will Defence, the target takes 3d6 holy damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "3d6" },
        { threshold: 30, label: "Should your check beat a target's Will Defence, the target takes 4d6 holy damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "4d6" },
        { threshold: 35, label: "Should your check beat a target's Will Defence, the target takes 5d6 holy damage and suffers a –10 penalty to their Break Threshold until the end of your next turn. Otherwise, targets take half damage and only suffer a –5 penalty to their Break Threshold.", damageFormula: "5d6" },
      ]
    },
    {
      name: "Mend",
      school: "white",
      manaCost: 16,
      castingTime: "allOut",
      target: "A single unattended item within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "You may choose to target an attended item, adjusting its Ref Defence as necessary (see page 163). This spell cannot be used on items that have been destroyed.",
      tiers: [
        { threshold: 20, label: "The target item moves +1 step on the Break Gauge.", damageFormula: "" },
        { threshold: 25, label: "The target item moves +2 steps on the Break Gauge.", damageFormula: "" },
        { threshold: 30, label: "The target item moves +3 steps on the Break Gauge.", damageFormula: "" },
        { threshold: 35, label: "The target item moves +4 steps on the Break Gauge.", damageFormula: "" },
      ]
    },
    {
      name: "Protect",
      school: "white",
      manaCost: 4,
      castingTime: "secondary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Physical damage reduces this effect's DR by 5 if the damage exceeds your DR. Does not stack with the Shell spell. May be dispelled.",
      tiers: [
        { threshold: 15, label: "The target gains DR 2 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 20, label: "The target gains DR 3 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 25, label: "The target gains DR 4 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 30, label: "The target gains DR 5 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
      ]
    },
    {
      name: "Regen",
      school: "white",
      manaCost: 16,
      castingTime: "primary",
      target: "You, or a single living creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "May be dispelled.",
      tiers: [
        { threshold: 20, label: "The target is healed an amount of HP equal to 5 + your character level. Additionally, the target heals 1/2 that amount at the start of their next turn and 1/4 that amount at the start of their following turn.", damageFormula: "5 + @details.level" },
        { threshold: 25, label: "The target is healed an amount of HP equal to 10 + your character level. Additionally, the target heals 1/2 that amount at the start of their next turn and 1/4 that amount at the start of their following turn.", damageFormula: "10 + @details.level" },
        { threshold: 30, label: "The target is healed an amount of HP equal to 15 + your character level. Additionally, the target heals 1/2 that amount at the start of their next turn and 1/4 that amount at the start of their following turn.", damageFormula: "15 + @details.level" },
        { threshold: 35, label: "The target is healed an amount of HP equal to 20 + your character level. Additionally, the target heals 1/2 that amount at the start of their next turn and 1/4 that amount at the start of their following turn.", damageFormula: "20 + @details.level" },
      ]
    },
    {
      name: "Revive",
      school: "white",
      manaCost: 16,
      castingTime: "primary",
      target: "A single living, unconscious creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "",
      tiers: [
        { threshold: 20, label: "The target is healed an amount of HP equal to your character level and is moved +1 step on the Break Gauge.", damageFormula: "@details.level" },
        { threshold: 25, label: "The target is healed an amount of HP equal to your character level and is moved +2 steps on the Break Gauge.", damageFormula: "@details.level" },
        { threshold: 30, label: "The target is healed an amount of HP equal to your character level and is moved +3 steps on the Break Gauge.", damageFormula: "@details.level" },
        { threshold: 35, label: "The target is healed an amount of HP equal to your character level and is moved +4 steps on the Break Gauge.", damageFormula: "@details.level" },
        { threshold: 40, label: "The target is healed an amount of HP equal to your character level and is moved +5 steps on the Break Gauge.", damageFormula: "@details.level" },
      ]
    },
    {
      name: "Shell",
      school: "white",
      manaCost: 16,
      castingTime: "secondary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Physical damage reduces this effect's DR by 5 if the damage exceeds your DR. Does not stack with the Protect spell. May be dispelled.",
      tiers: [
        { threshold: 25, label: "The target gains DR 5 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 30, label: "The target gains DR 10 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 35, label: "The target gains DR 15 against physical damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
      ]
    },
    {
      name: "Smite",
      school: "white",
      manaCost: 10,
      castingTime: "primary",
      target: "A single creature within 6 squares and line of sight",
      defenceType: "will",
      area: { shape: "none", size: 0 },
      damageType: "light",
      special: "If the target is moved one or more steps down the Break Gauge by this spell, the condition becomes persistent and can only be removed with intensive care or magickal healing that would move the target up the Break Gauge.",
      tiers: [
        { threshold: null, label: "The target takes 4d6 holy damage. Each explosive damage die generates 2 additional dice, rather than 1.", damageFormula: "4d6" },
      ]
    },
    {
      name: "Ward",
      school: "white",
      manaCost: 4,
      castingTime: "secondary",
      target: "You, or a single creature within 6 squares and line of sight",
      defenceType: "none",
      area: { shape: "none", size: 0 },
      damageType: "",
      special: "Elemental damage reduces this effect's DR by 5 if the damage exceeds your DR. Does not stack with the Barrier spell. May be dispelled.",
      tiers: [
        { threshold: 15, label: "The target gains DR 2 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 20, label: "The target gains DR 3 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 25, label: "The target gains DR 4 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
        { threshold: 30, label: "The target gains DR 5 against elemental damage for the duration of the encounter. This may stack with existing DR but not with itself.", damageFormula: "" },
      ]
    },
  ];

  // ----- Folders: "Magic" parent, one subfolder per school -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const magicFolder = await getOrCreateFolder("Magic");
  const schoolFolders = {};
  for (const [key, label] of Object.entries(SCHOOL_LABELS)) {
    schoolFolders[key] = await getOrCreateFolder(label, magicFolder.id);
  }

  const existingNames = new Set(game.items.filter(i => i.type === "spell").map(i => i.name));
  const toCreate = [];
  const skipped = [];

  const allHighArcana = { adamant: true, distant: true, enlarged: true, intensified: true, lingering: true, multi: true };

  for (const s of SPELLS) {
    if (existingNames.has(s.name)) {
      skipped.push(s.name);
      continue;
    }

    const tierFields = {};
    s.tiers.slice(0, 6).forEach((t, i) => {
      tierFields[`tier${i + 1}`] = { threshold: t.threshold, label: t.label, damageFormula: t.damageFormula };
    });

    toCreate.push({
      name: s.name,
      type: "spell",
      img: ICON,
      folder: schoolFolders[s.school]?.id ?? null,
      system: {
        school: s.school,
        highArcanaAvailable: allHighArcana,
        manaCost: s.manaCost,
        castingTime: s.castingTime,
        range: "",
        target: s.target,
        area: s.area,
        defenceType: s.defenceType,
        special: s.special,
        damage: { formula: "", type: s.damageType },
        ...tierFields
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const message = `<div class="last-arc-attack"><strong>Create Magic</strong>`
    + `<div class="attack-note">Created ${created.length} spell${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Magic folder (one subfolder per school) in the Items sidebar — drag each onto a spellcaster's Magick tab.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} spell item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Magic:", { created: created.map(i => i.name), skipped });
})();
