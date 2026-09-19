/**
 * Last Arc: Tactics Analogue — Spell Compendium Source
 * ------------------------------------------------------
 * Creates the full spell catalog from Chapter 8 (74 spells across the
 * 5 schools) as world-level "Spell" Items, ready to drag into a
 * Compendium you create yourself.
 *
 * WHY A MACRO, NOT A PRE-BUILT COMPENDIUM FILE: Foundry compendium packs
 * are compiled into a binary LevelDB format using Foundry's own CLI
 * tooling — this system was built in a sandboxed environment with no
 * network access, so that tool couldn't be installed to produce a real
 * .ldb pack file directly. This macro gets you to the same end result
 * through Foundry's own supported workflow instead:
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar) and
 *     create a new Macro, type "Script", and paste this entire file in.
 *  2. In the Compendiums sidebar tab, click "Create Compendium", name it
 *     something like "Spells", and set its type to "Item".
 *  3. Run the macro. It creates 74 world Items in your Items sidebar
 *     (tagged so they're easy to find/select — see below).
 *  4. Select all of them in the Items sidebar (click the first, shift-
 *     click the last) and drag the selection into your new Compendium.
 *  5. Optionally delete the now-redundant world Items afterward — the
 *     Compendium copies now stand on their own.
 *  Running the macro again will create duplicates, so delete the world
 *  Items first (or just re-drag over the compendium — duplicates there
 *  are harmless, just tidy them up) if you re-run it.
 *
 * ON ACCURACY: most spells map cleanly onto this system's Casting Time /
 * vs. Defence / up-to-4-tier model. A handful of the book's more complex
 * spells (dual Ref-then-Fort checks, area-of-effect scaling by radius,
 * DC ladders longer than 4 steps) have been condensed to fit — the full
 * nuance is preserved in each spell's Description/Special text even
 * where the tiers above it are simplified. Read a spell's own card
 * before you rely on its tier automation blindly the first time.
 */

const SPELLS = [
  // ================= BLACK MAGICK =================
  {
    name: "Aphasia",
    school: "black",
    manaCost: 4,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "fortitude",
    description: "You cast shadowy, black tendrils around the throat of your victim, suppressing their ability to speak.",
    tier1: { label: "The target becomes silenced." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Black Hole",
    school: "black",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "fortitude",
    description: "You tear open a dark portal, unleashing an overwhelming abyss upon your foes.",
    tier1: { threshold: 20, label: "Targets take 2d6 dark damage and suffer a -10 penalty to their Break Threshold until the end of your next turn. If your check doesn't beat DC 20 but still beats the target's Fort Defence, they take half damage and only suffer -5 instead.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 3d6 dark damage.", damageFormula: "3d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 4d6 dark damage.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 5d6 dark damage.", damageFormula: "5d6" },
    special: "Targets that occupy more than one square within the area of effect take +1 die of damage. This is an area effect — target every enemy within 6 squares individually; the Foundry area-template auto-targeting hasn't been built yet."
  },
  {
    name: "Corrode",
    school: "black",
    manaCost: 24,
    castingTime: "allOut",
    target: "An unattended item within 6 squares and line of sight.",
    defenceType: "none",
    description: "You magickally erode an item, reducing its components to rusted metal and rotted wood.",
    tier1: { threshold: 20, label: "Should your check beat the item's break DC, it moves -1 step on the Break Gauge, plus an additional step per 5 points you beat the DC by. Common items only; can't move the item to the bottom of the Break Gauge." },
    tier2: { threshold: 25, label: "As DC 20, except it may affect items of uncommon availability or lower." },
    tier3: { threshold: 30, label: "As DC 20, except it may affect items of rare availability or lower." },
    tier4: { threshold: 35, label: "As DC 20, except it may affect items of exotic availability or lower." },
    tier5: { threshold: 40, label: "As DC 20, except it may affect items of epic availability or lower." },
    special: "Targets an item, not a creature, so this spell's vs. Defence is set to None; compare the roll to the item's own break DC manually."
  },
  {
    name: "Darkness",
    school: "black",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "fortitude",
    description: "You fill the eyes of your target with pitched darkness, robbing them of their ability to see.",
    tier1: { label: "The target becomes blinded." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Entomb",
    school: "black",
    manaCost: 34,
    castingTime: "allOut",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You encase your target in a stone prison, trapping them in a statue-like form.",
    tier1: { label: "The target becomes petrified." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Expiry",
    school: "black",
    manaCost: 24,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You impose undeath upon a foe, ensuring they receive no aid from their allies.",
    tier1: { label: "The target becomes zombified." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Infest",
    school: "black",
    manaCost: 10,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "fortitude",
    description: "You infect your target with noxious and virulent energy that can spread like a plague.",
    tier1: { threshold: 15, label: "Target takes 2d6 dark damage now, half that at the start of their next turn, and a quarter at the start of the turn after.", damageFormula: "2d6" },
    tier2: { threshold: 20, label: "As DC 15, except the target takes 3d6 dark damage.", damageFormula: "3d6" },
    tier3: { threshold: 25, label: "As DC 15, except the target takes 4d6 dark damage.", damageFormula: "4d6" },
    tier4: { threshold: 30, label: "As DC 15, except the target takes 5d6 dark damage.", damageFormula: "5d6" },
    special: "All creatures adjacent to the target whose defence was also beaten take half the damage (a quarter more at the start of their next turn). DR only applies to the initial damage."
  },
  {
    name: "Maim",
    school: "black",
    manaCost: 10,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You mutilate your enemy with crippling dark energy.",
    tier1: { label: "The target takes 4d6 dark damage. Each explosive damage die generates 2 additional dice rather than 1 (not automated — reroll manually per the explosive damage rule).", damageFormula: "4d6" },
    special: "If this spell moves the target one or more steps down the Break Gauge, that movement becomes persistent — only removable with intensive care or magickal healing that would move them back up."
  },
  {
    name: "Torpor",
    school: "black",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You deplete your target's physical and mental faculties, immobilizing them.",
    tier1: { label: "The target becomes paralysed." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Miasma",
    school: "black",
    manaCost: 24,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight (area effect on adjacent creatures too).",
    defenceType: "fortitude",
    description: "You blanket the nearby area with a ghastly, black fog, filling the lungs of your victims.",
    tier1: { threshold: 20, label: "Target and adjacent creatures take 4d6 dark damage and suffer -1 to all Defences until the start of your next turn; those who only beat half take half damage, no penalty.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, except it affects all creatures within 2 squares of the target.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except it affects all creatures within 3 squares of the target.", damageFormula: "4d6" },
    special: "This is an area effect."
  },
  {
    name: "Void",
    school: "black",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You envelop a creature in crushing darkness.",
    tier1: { threshold: 20, label: "Target takes 2d6 dark damage and may only take a single minor action on their next turn. If your check doesn't reach DC 20 but still beats their Fort Defence, they take half damage and act normally.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except the target takes 4d6 dark damage.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except the target takes 6d6 dark damage.", damageFormula: "6d6" },
    tier4: { threshold: 35, label: "As DC 20, except the target takes 8d6 dark damage.", damageFormula: "8d6" }
  },
  {
    name: "Mire",
    school: "black",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You corrupt your target with a sickening, terrible disease.",
    tier1: { label: "The target becomes diseased." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Sap",
    school: "black",
    manaCost: 16,
    castingTime: "primary",
    target: "One living creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You blast your enemy with enfeebling dark energy.",
    tier1: { label: "The target moves -1 step on the Break Gauge, plus an additional step per 10 points you beat their Fort Defence by. This is a death effect." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },

  // ================= BLUE MAGICK =================
  {
    name: "Charm",
    school: "blue",
    manaCost: 34,
    castingTime: "allOut",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "will",
    description: "You force another to turn on their allies and fight alongside you.",
    tier1: { threshold: 20, label: "Target becomes charmed — treats your allies as its allies and your enemies as its enemies, acting to the best of its abilities — for 2 turns." },
    tier2: { threshold: 25, label: "As DC 20, except the duration increases to 3 turns." },
    tier3: { threshold: 30, label: "As DC 20, except the duration increases to 4 turns." },
    tier4: { threshold: 35, label: "As DC 20, except the duration increases to 5 turns." },
    special: "Higher-level targets gain a +5 bonus to their defence. The effect ends if the creature is attacked, takes damage, or is moved down the Break Gauge by you or an ally. Charmed creatures are immune to mind effects. Doesn't affect summoned creatures. This is a mind effect. May be dispelled."
  },
  {
    name: "Fear",
    school: "blue",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "will",
    description: "You fill the heart of your enemy with absolute fear and dread, making them freeze in terror.",
    tier1: { threshold: 15, label: "The target can only take a single primary action on their next turn." },
    tier2: { threshold: 20, label: "As DC 15, except the target can only take a single secondary action on their next turn." },
    tier3: { threshold: 25, label: "As DC 15, except the target can only take a single minor action on their next turn." },
    tier4: { threshold: 30, label: "As DC 15, except the target can take no actions on its next turn and is treated as flat-footed until the start of your next turn." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell. This is a fear effect."
  },
  {
    name: "Gravity",
    school: "blue",
    manaCost: 10,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "fortitude",
    description: "You force a flying creature to the ground.",
    tier1: { threshold: 20, label: "The target becomes encumbered until the start of your next turn." },
    tier2: { threshold: 25, label: "As DC 20, but the duration is increased to 2 turns." },
    tier3: { threshold: 30, label: "As DC 20, but the duration is increased to 3 turns." },
    tier4: { threshold: 35, label: "As DC 20, but the duration is increased to 4 turns." },
    special: "If the target is actively flying, they must immediately land in the nearest available square(s) — this movement doesn't provoke counterattacks. Casting on a creature affected by Levitation instead ends that spell's effect. Higher-level targets gain a +5 bonus to their defence. May be dispelled."
  },
  {
    name: "Haste",
    school: "blue",
    manaCost: 4,
    castingTime: "secondary",
    target: "You, or a single creature within 12 squares and line of sight.",
    defenceType: "none",
    description: "You imbue yourself or an ally with enhanced speed and agility.",
    tier1: { threshold: 15, label: "Target's speed increases by 2 squares, and they gain a +2 bonus to Acrobatics and Athletics checks for the duration of the encounter." },
    tier2: { threshold: 20, label: "As DC 15, except the bonus increases to +3." },
    tier3: { threshold: 25, label: "As DC 15, except the bonus increases to +4." },
    tier4: { threshold: 30, label: "As DC 15, except the bonus increases to +5." },
    special: "Casting on a creature affected by Gravity instead ends that spell's effect. May be dispelled."
  },
  {
    name: "Inertia",
    school: "blue",
    manaCost: 6,
    castingTime: "secondary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "fortitude",
    description: "You force your enemy to feel overburdened, making it hard for them to move.",
    tier1: { label: "The target becomes slowed." },
    special: "Higher-level targets gain a +5 bonus to their defence. Casting on a creature affected by Haste instead ends that spell's effect."
  },
  {
    name: "Invisibility",
    school: "blue",
    manaCost: 10,
    castingTime: "primary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You are able to seemingly vanish people and objects into thin air, unable to be seen by those nearby.",
    tier1: { threshold: 20, label: "Target gains concealment from all creatures for the encounter. Actions other than moving, sneaking, or interacting with unattended objects immediately end the effect (GM discretion)." },
    tier2: { threshold: 25, label: "As DC 20, and target gains a +2 bonus to Stealth checks." },
    tier3: { threshold: 30, label: "As DC 20, and target gains a +5 bonus to Stealth checks." },
    tier4: { threshold: 35, label: "As DC 20, and target gains a +10 bonus to Stealth checks." },
    special: "May be dispelled."
  },
  {
    name: "Levitation",
    school: "blue",
    manaCost: 24,
    castingTime: "primary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You are able to both lift and suspend yourself in mid-air.",
    tier1: { threshold: 15, label: "Target gains hover and a fly speed equal to 3/4 their base speed for 2 turns." },
    tier2: { threshold: 20, label: "As DC 15, except the duration is increased to 3 turns." },
    tier3: { threshold: 25, label: "As DC 15, except the duration is increased to 4 turns." },
    tier4: { threshold: 30, label: "As DC 15, except the duration is increased to 5 turns." },
    special: "Casting on a creature affected by Gravity instead ends that spell's effect. May be dispelled."
  },
  {
    name: "Metamorphosis",
    school: "blue",
    manaCost: 16,
    castingTime: "primary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You alter the appearance of a creature or an item.",
    tier1: { threshold: 20, label: "Target gains a +2 bonus to the next Deception check to make a deceptive appearance, for creature or object." },
    tier2: { threshold: 25, label: "As DC 20, except the bonus increases to +5." },
    tier3: { threshold: 30, label: "As DC 20, except the bonus increases to +10." },
    special: "May be dispelled."
  },
  {
    name: "Muddle",
    school: "blue",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "will",
    description: "You cause your enemy to become bewildered, making them unable to discern between friend and foe.",
    tier1: { label: "The target becomes confused." },
    special: "Higher-level targets gain a +5 bonus to their defence. This is a mind effect."
  },
  {
    name: "Phase",
    school: "blue",
    manaCost: 24,
    castingTime: "primary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "will",
    description: "You are able to make the physical form immaterial and vice versa.",
    tier1: { threshold: 20, label: "Target becomes incorporeal for 2 turns." },
    tier2: { threshold: 25, label: "Target becomes incorporeal for 3 turns." },
    tier3: { threshold: 30, label: "Target becomes incorporeal for 4 turns." },
    tier4: { threshold: 35, label: "Target becomes incorporeal for 5 turns." },
    special: "vs. Defence only matters for an unwilling target (Will Defence) — willing targets/self don't need to beat anything. Casting on an incorporeal creature instead removes the trait for the spell's duration. May be dispelled."
  },
  {
    name: "Polymorph",
    school: "blue",
    manaCost: 34,
    castingTime: "allOut",
    target: "One living creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You turn a creature into a small frog, chicken, piglet, etc.",
    tier1: { label: "The target gains the toad status." },
    special: "Higher-level targets gain a +5 bonus to their defence. Casting on a creature with the toad status instead removes it."
  },
  {
    name: "Repose",
    school: "blue",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "will",
    description: "You make the target grow fatigued and tired, guiding them into a deep slumber.",
    tier1: { label: "The target is put to sleep." },
    special: "Higher-level targets gain a +5 bonus to their defence. This is a mind effect."
  },
  {
    name: "Teleport",
    school: "blue",
    manaCost: 24,
    castingTime: "allOut",
    target: "You, or one object or creature within 6 squares and line of sight.",
    defenceType: "fortitude",
    description: "You instantly transport an object or creature from one place to another.",
    tier1: { threshold: 20, label: "You can move a medium or smaller target up to 6 squares." },
    tier2: { threshold: 25, label: "You can move a large or smaller target up to 12 squares." },
    tier3: { threshold: 30, label: "You can move a huge or smaller target up to 18 squares." },
    tier4: { threshold: 35, label: "You can move a gargantuan or smaller target up to 24 squares." },
    tier5: { threshold: 40, label: "You can move a colossal or smaller target up to 30 squares." },
    special: "If the target contains other objects/creatures, or is carrying a rider, those move too. Only unwilling targets need to beat Fort Defence. Requires line of sight on the destination. Higher-level targets gain +5 to their defence."
  },

  // ================= GREEN MAGICK =================
  {
    name: "Aqua Blast",
    school: "green",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You shoot a concentrated stream of water at your opponent.",
    tier1: { label: "The target becomes drenched. If your check also beats their Fort Defence, they're knocked prone and moved 2 squares directly away from you, plus another 2 per 5 points you beat their Fort Defence by (max 6 squares)." }
  },
  {
    name: "Boulder",
    school: "green",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You manipulate the earth, creating a large boulder, before launching it at your foe.",
    tier1: { threshold: 15, label: "Target takes 2d6 blunt damage. If your check also beats their Fort Defence, they become flat-footed until the start of your next turn; beat Fort by 5+ and they're also knocked prone.", damageFormula: "2d6" },
    tier2: { threshold: 20, label: "As DC 15, except the target takes 3d6 blunt damage.", damageFormula: "3d6" },
    tier3: { threshold: 25, label: "As DC 15, except the target takes 4d6 blunt damage.", damageFormula: "4d6" },
    tier4: { threshold: 30, label: "As DC 15, except the target takes 5d6 blunt damage.", damageFormula: "5d6" },
    special: "The secondary effect of this spell is a stun."
  },
  {
    name: "Cataclysm",
    school: "green",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "reflex",
    description: "You unleash a massive force of world-breaking tremors, causing absolute destruction.",
    tier1: { threshold: 20, label: "Targets take 2d6 blunt damage (half if only beating Ref, not Fort). Beating both Ref and Fort makes them flat-footed; beating Fort by 5+ also knocks them prone.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except it affects all creatures within 2 squares of the target.", damageFormula: "2d6" },
    tier3: { threshold: 30, label: "As DC 20, except the target takes 3d6 blunt damage.", damageFormula: "3d6" },
    tier4: { threshold: 35, label: "As DC 20, except the target takes 4d6 blunt damage.", damageFormula: "4d6" },
    special: "This spell does not affect creatures with hover. The secondary effect is a stun."
  },
  {
    name: "Entangle",
    school: "green",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You bend the surrounding trees and plants to your will, making them ensnare your enemy.",
    tier1: { label: "Target's movement is reduced to 0 and they become flat-footed until the start of your next turn. As a secondary action, they may make an Unarmed check (grapple modifiers apply) against your original Spellcraft check to end the effect early — failing that check deals them 2d6 piercing damage." },
    special: "Doesn't affect creatures with hover; affected creatures can't gain hover either."
  },
  {
    name: "Overgrowth",
    school: "green",
    manaCost: 16,
    castingTime: "primary",
    target: "You (affects a 2-square radius around you).",
    defenceType: "none",
    description: "You cause a thorny briar to grow around you, impeding enemy movement.",
    tier1: { threshold: 20, label: "All squares within 2 squares of you become rough terrain for 2 turns; creatures moving into/through/out of that zone take 4d6 piercing damage.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, but the effect lasts 3 turns.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, but the effect lasts 4 turns.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, but the effect lasts 5 turns.", damageFormula: "4d6" },
    special: "Doesn't affect creatures with hover — if you gain hover, the effect ends. May be dispelled."
  },
  {
    name: "Quake",
    school: "green",
    manaCost: 24,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight (area effect on adjacent creatures too).",
    defenceType: "reflex",
    description: "You create a large area of seismic activity, disorienting creatures and damaging structures.",
    tier1: { threshold: 20, label: "Target and adjacent creatures take 4d6 blunt damage (half if only beating Ref). Beating both Ref and Fort makes them flat-footed; beating Fort by 5+ also knocks them prone.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, except it affects all creatures within 2 squares of the target.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except it affects all creatures within 3 squares of the target.", damageFormula: "4d6" },
    special: "This is an area effect."
  },
  {
    name: "Shockwave",
    school: "green",
    manaCost: 10,
    castingTime: "primary",
    target: "All creatures in a 6-square cone.",
    defenceType: "reflex",
    description: "You make the ground before you erupt with powerful tremors.",
    tier1: { label: "Targets take 4d6 blunt damage (half if only beating Ref). Beating both Ref and Fort makes them flat-footed; beating Fort by 5+ also knocks them prone.", damageFormula: "4d6" },
    special: "This is an area effect (6-square cone). Doesn't affect creatures with hover. The secondary effect is a stun."
  },
  {
    name: "Succession",
    school: "green",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "reflex",
    description: "You consume the nearby area with a sudden overgrowth of thorned vines and foliage.",
    tier1: { threshold: 20, label: "Targets take 2d6 piercing damage, speed reduced to 0, flat-footed until your next turn (half damage and no other effects if only half-beating). As a secondary action, a target may make an Unarmed check (grapple modifiers) vs. your original check to end this early — failing deals 2d6 piercing damage.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 3d6 piercing damage.", damageFormula: "3d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 4d6 piercing damage.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 5d6 piercing damage.", damageFormula: "5d6" },
    special: "Targets occupying more than one square in the area take +1 die of damage. Doesn't affect creatures with hover."
  },
  {
    name: "Tempest",
    school: "green",
    manaCost: 10,
    castingTime: "primary",
    target: "You (aura effect on adjacent creatures).",
    defenceType: "none",
    description: "You manifest a powerful vortice of wind around you.",
    tier1: { threshold: 20, label: "At the end of your turn, adjacent creatures take 4d6 slashing damage. Lasts 2 turns.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, but the effect lasts 3 turns.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, but the effect lasts 4 turns.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, but the effect lasts 5 turns.", damageFormula: "4d6" },
    special: "May be dispelled."
  },
  {
    name: "Tidal Wave",
    school: "green",
    manaCost: 10,
    castingTime: "primary",
    target: "All creatures within a 6-square cone.",
    defenceType: "reflex",
    description: "You call forth a mighty wave to push back the opposition.",
    tier1: { label: "Targets become drenched. If also beating Fort Defence, they're knocked prone and moved 2 squares directly away from you (plus 2 more per 5 points you beat Fort by, max 6 squares)." },
    special: "This is an area effect (6-square cone)."
  },
  {
    name: "Torrent",
    school: "green",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "reflex",
    description: "You call upon the mighty power of the seas, devastating all nearby foes with a massive torrential flood.",
    tier1: { label: "Targets become drenched and suffer -2 to skill checks/attack rolls until your next turn. If also beating Fort Defence, they're knocked prone and moved 2 squares directly away from you (plus 2 more per 5 points beaten, max 6 squares)." }
  },
  {
    name: "Whirlwind",
    school: "green",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "fortitude",
    description: "You create a torrent of powerful wind that envelops your enemy, lifting them off the ground.",
    tier1: { threshold: 20, label: "Target takes 4d6 slashing damage at the start of each of their turns, speed reduced to 0, and -5 to skill checks/attacks, for 2 turns. Falls prone when the effect ends; ends early if damaged by another source.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, but the effect lasts 3 turns.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, but the effect lasts 4 turns.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, but the effect lasts 5 turns.", damageFormula: "4d6" },
    special: "May be dispelled. This is a stun."
  },
  {
    name: "Windburst",
    school: "green",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "reflex",
    description: "You release a massive gale force wind, devastating all nearby enemies.",
    tier1: { threshold: 20, label: "Targets take 2d6 slashing damage (half if not beaten). If also beating Fort Defence, speed reduced by 2 squares until your next turn.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 3d6 slashing damage.", damageFormula: "3d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 4d6 slashing damage.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 5d6 slashing damage.", damageFormula: "5d6" }
  },
  {
    name: "Wind Slash",
    school: "green",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You sling a bladed gust of wind toward your opponent.",
    tier1: { threshold: 15, label: "Target takes 2d6 slashing damage. If also beating Fort Defence, speed reduced by 2 squares until your next turn.", damageFormula: "2d6" },
    tier2: { threshold: 20, label: "As DC 15, except the target takes 3d6 slashing damage.", damageFormula: "3d6" },
    tier3: { threshold: 25, label: "As DC 15, except the target takes 4d6 slashing damage.", damageFormula: "4d6" },
    tier4: { threshold: 30, label: "As DC 15, except the target takes 5d6 slashing damage.", damageFormula: "5d6" }
  },

  // ================= RED MAGICK =================
  {
    name: "Ark Blast",
    school: "red",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect, chains between up to 6 targets).",
    defenceType: "reflex",
    description: "You discharge a massive explosion of high voltage energy.",
    tier1: { threshold: 20, label: "Target takes 2d6 electric damage (half if not beaten). May chain to a second nearby target.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20 but may target up to 4 creatures total.", damageFormula: "2d6" },
    tier3: { threshold: 30, label: "As DC 20 but may target up to 5 creatures total.", damageFormula: "2d6" },
    tier4: { threshold: 35, label: "As DC 20 but may target up to 6 creatures total.", damageFormula: "2d6" },
    special: "Uses the same check against all targets; can't target the same creature twice or ever target the caster. When randomly selecting chain targets, prioritises drenched creatures or those weak to electric damage (even if farther), never targets creatures immune to electric, and ignores concealment."
  },
  {
    name: "Ember",
    school: "red",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You throw a small bolt of fire at your target.",
    tier1: { threshold: 15, label: "Target takes 2d6 fire damage (half if not beaten). Adjacent creatures whose Ref Defence is also beaten take half that damage; otherwise none.", damageFormula: "2d6" },
    tier2: { threshold: 20, label: "As DC 15, except targets take 3d6 fire damage.", damageFormula: "3d6" },
    tier3: { threshold: 25, label: "As DC 15, except targets take 4d6 fire damage.", damageFormula: "4d6" },
    tier4: { threshold: 30, label: "As DC 15, except targets take 5d6 fire damage.", damageFormula: "5d6" }
  },
  {
    name: "Fireball",
    school: "red",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight (area effect).",
    defenceType: "reflex",
    description: "You throw a flaming ball of energy from your hands that explodes on contact.",
    tier1: { threshold: 20, label: "Target takes 4d6 fire damage (half if not beaten). Adjacent creatures whose Ref Defence is also beaten take half that; otherwise none.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 6d6 fire damage.", damageFormula: "6d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 8d6 fire damage.", damageFormula: "8d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 10d6 fire damage.", damageFormula: "10d6" },
    special: "This spell only applies DR to the initial damage."
  },
  {
    name: "Firestorm",
    school: "red",
    manaCost: 24,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight (area effect).",
    defenceType: "reflex",
    description: "You call down a hail of fire and brimstone, laying waste to all below.",
    tier1: { threshold: 20, label: "Target and adjacent creatures take 4d6 fire damage (half if not beaten). Beating both Ref and Fort also deals half that damage again next turn and a quarter the turn after.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, except it affects all creatures within 2 squares of the target.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except it affects all creatures within 3 squares of the target.", damageFormula: "4d6" },
    special: "This spell only applies DR to the initial damage."
  },
  {
    name: "Flamethrower",
    school: "red",
    manaCost: 16,
    castingTime: "primary",
    target: "All creatures in a 6-square cone.",
    defenceType: "reflex",
    description: "You blast forth a cone of searing hot flame from your hands.",
    tier1: { label: "Targets take 4d6 fire damage (half if not beaten). Beating both Ref and Fort also deals half that damage again next turn and a quarter the turn after.", damageFormula: "4d6" },
    special: "This is an area effect (6-square cone). DR only applies to the initial damage."
  },
  {
    name: "Frost Wave",
    school: "red",
    manaCost: 16,
    castingTime: "primary",
    target: "All creatures in a 6-square cone.",
    defenceType: "reflex",
    description: "You unleash a torrent of icy winds from the palms of your hands.",
    tier1: { label: "Targets take 4d6 cold damage (half if not beaten). Beating both Ref and Fort also removes the target's minor action on their next turn.", damageFormula: "4d6" },
    special: "This is an area effect (6-square cone)."
  },
  {
    name: "Galvanic Strike",
    school: "red",
    manaCost: 10,
    castingTime: "secondary",
    target: "You (buffs your own melee attacks until your next turn).",
    defenceType: "none",
    description: "Your hands surge with electrical energy, delivering painful jolts of electricity to anyone you strike.",
    tier1: { threshold: 15, label: "Until the start of your next turn, your melee attacks deal +1d6 electric damage.", damageFormula: "1d6" },
    tier2: { threshold: 20, label: "As DC 15, except +2d6 electric damage.", damageFormula: "2d6" },
    tier3: { threshold: 25, label: "As DC 15, except +3d6 electric damage.", damageFormula: "3d6" },
    tier4: { threshold: 30, label: "As DC 15, except +4d6 electric damage.", damageFormula: "4d6" },
    special: "This spell's damage isn't altered by talents/technicks/other melee-damage abilities. Doesn't stack with Gelid Strike. Add the tier's bonus damage manually to your next melee attack's damage roll — it isn't applied automatically."
  },
  {
    name: "Gelid Strike",
    school: "red",
    manaCost: 10,
    castingTime: "secondary",
    target: "You (buffs your own melee attacks until your next turn).",
    defenceType: "none",
    description: "Your hand emits an intense cold, freezing anyone that is hit by your icy strike.",
    tier1: { threshold: 15, label: "Until the start of your next turn, your melee attacks deal +1d6 cold damage.", damageFormula: "1d6" },
    tier2: { threshold: 20, label: "As DC 15, except +2d6 cold damage.", damageFormula: "2d6" },
    tier3: { threshold: 25, label: "As DC 15, except +3d6 cold damage.", damageFormula: "3d6" },
    tier4: { threshold: 30, label: "As DC 15, except +4d6 cold damage.", damageFormula: "4d6" },
    special: "This spell's damage isn't altered by talents/technicks/other melee-damage abilities. Doesn't stack with Scorching Strike. Add the tier's bonus damage manually to your next melee attack's damage roll — it isn't applied automatically."
  },
  {
    name: "Ice Blast",
    school: "red",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "reflex",
    description: "You launch a large chunk of snow and ice at your enemy.",
    tier1: { threshold: 20, label: "Target takes 2d6 cold damage (half if not beaten). Beating both Ref and Fort also removes their minor action on their next turn.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except the target takes 4d6 cold damage.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except the target takes 6d6 cold damage.", damageFormula: "6d6" },
    tier4: { threshold: 35, label: "As DC 20, except the target takes 8d6 cold damage.", damageFormula: "8d6" }
  },
  {
    name: "Icicle",
    school: "red",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You shoot a shard of ice at your enemy.",
    tier1: { threshold: 15, label: "Target takes 1d6 cold damage (half if not beaten). Beating both Ref and Fort also removes their minor action on their next turn.", damageFormula: "1d6" },
    tier2: { threshold: 20, label: "As DC 15, except the target takes 2d6 cold damage.", damageFormula: "2d6" },
    tier3: { threshold: 25, label: "As DC 15, except the target takes 3d6 cold damage.", damageFormula: "3d6" },
    tier4: { threshold: 30, label: "As DC 15, except the target takes 4d6 cold damage.", damageFormula: "4d6" }
  },
  {
    name: "Inferno",
    school: "red",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "reflex",
    description: "You create a massive area of raging fire, consuming all in flame.",
    tier1: { threshold: 20, label: "Targets take 2d6 fire damage (half if not beaten). Beating both Ref and Fort also deals half that damage again next turn and a quarter the turn after.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 3d6 fire damage.", damageFormula: "3d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 4d6 fire damage.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 5d6 fire damage.", damageFormula: "5d6" },
    special: "Targets occupying more than one square in the area take +1 die of damage. DR only applies to the initial damage."
  },
  {
    name: "Lightning Bolt",
    school: "red",
    manaCost: 16,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight.",
    defenceType: "reflex",
    description: "You call down a powerful bolt of electricity, striking your target.",
    tier1: { threshold: 20, label: "Target takes 2d6 electric damage (half if not beaten). Beating both Ref and Fort also paralyses them.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except the target takes 4d6 electric damage.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except the target takes 6d6 electric damage.", damageFormula: "6d6" },
    tier4: { threshold: 35, label: "As DC 20, except the target takes 8d6 electric damage.", damageFormula: "8d6" }
  },
  {
    name: "Scorching Strike",
    school: "red",
    manaCost: 10,
    castingTime: "secondary",
    target: "You (buffs your own melee attacks until your next turn).",
    defenceType: "none",
    description: "Flame envelops your hands, causing terrible burns to any you strike.",
    tier1: { threshold: 15, label: "Until the start of your next turn, your melee attacks deal +1d6 fire damage.", damageFormula: "1d6" },
    tier2: { threshold: 20, label: "As DC 15, except +2d6 fire damage.", damageFormula: "2d6" },
    tier3: { threshold: 25, label: "As DC 15, except +3d6 fire damage.", damageFormula: "3d6" },
    tier4: { threshold: 30, label: "As DC 15, except +4d6 fire damage.", damageFormula: "4d6" },
    special: "This spell's damage isn't altered by talents/technicks/other melee-damage abilities. Doesn't stack with Galvanic Strike. Add the tier's bonus damage manually to your next melee attack's damage roll — it isn't applied automatically."
  },
  {
    name: "Shock",
    school: "red",
    manaCost: 6,
    castingTime: "primary",
    target: "One creature within 6 squares and line of sight.",
    defenceType: "reflex",
    description: "You zap your target with small electrical charges.",
    tier1: { threshold: 15, label: "Target takes 1d6 electric damage (half if not beaten). Beating both Ref and Fort also paralyses them.", damageFormula: "1d6" },
    tier2: { threshold: 20, label: "As DC 15, except the target takes 2d6 electric damage.", damageFormula: "2d6" },
    tier3: { threshold: 25, label: "As DC 15, except the target takes 3d6 electric damage.", damageFormula: "3d6" },
    tier4: { threshold: 30, label: "As DC 15, except the target takes 4d6 electric damage.", damageFormula: "4d6" }
  },
  {
    name: "Thunderstorm",
    school: "red",
    manaCost: 24,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight (area effect).",
    defenceType: "reflex",
    description: "You cause the clouds above to darken as they begin creating a large storm.",
    tier1: { threshold: 20, label: "Target and adjacent creatures take 4d6 electric damage (half if not beaten). Beating both Ref and Fort also paralyses them.", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, except it affects all creatures within 2 squares of the target.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except it affects all creatures within 3 squares of the target.", damageFormula: "4d6" },
    special: "This is an area effect."
  },
  {
    name: "Whiteout",
    school: "red",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "reflex",
    description: "You call forth a massive snowstorm, completely freezing the surrounding area.",
    tier1: { threshold: 20, label: "Targets take 2d6 cold damage (half if not beaten). Beating both Ref and Fort also removes their minor action on their next turn.", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 3d6 cold damage.", damageFormula: "3d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 4d6 cold damage.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 5d6 cold damage.", damageFormula: "5d6" },
    special: "Targets occupying more than one square in the area take +1 die of damage."
  },

  // ================= WHITE MAGICK =================
  {
    name: "Banish",
    school: "white",
    manaCost: 24,
    castingTime: "primary",
    target: "A single summoned creature within 6 squares and line of sight.",
    defenceType: "will",
    description: "You banish a summoned creature back from whence it came.",
    tier1: { label: "The target is immediately unsummoned." },
    special: "Higher-level targets gain a +5 bonus to their defence against this spell."
  },
  {
    name: "Barrier",
    school: "white",
    manaCost: 16,
    castingTime: "secondary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You create a powerful defensive barrier.",
    tier1: { threshold: 25, label: "Target gains DR 5 against elemental damage for the encounter. Stacks with existing DR, not with itself." },
    tier2: { threshold: 30, label: "As DC 25, except the DR is 10." },
    tier3: { threshold: 35, label: "As DC 25, except the DR is 15." },
    special: "Elemental damage that exceeds this DR reduces it by 5. Doesn't stack with Ward. May be dispelled."
  },
  {
    name: "Cleanse",
    school: "white",
    manaCost: 6,
    castingTime: "primary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You heal the sick, clearing them of their ailments.",
    tier1: { threshold: 15, label: "Target is cleared of all poison." },
    tier2: { threshold: 20, label: "As DC 15, also clears blind and silence." },
    tier3: { threshold: 25, label: "As DC 15, also clears blind, silence, slow, and paralysis." },
    tier4: { threshold: 30, label: "As DC 15, also clears blind, silence, slow, paralysis, confusion, disease, and sleep." },
    tier5: { threshold: 35, label: "As DC 15, also clears blind, silence, slow, paralysis, confusion, disease, sleep, petrify, toad, and zombify." },
    tier6: { threshold: 40, label: "As DC 15, also clears blind, silence, slow, paralysis, confusion, disease, sleep, petrify, toad, zombify, and curses." }
  },
  {
    name: "Curatio",
    school: "white",
    manaCost: 24,
    castingTime: "primary",
    target: "You, or a single living creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You restore a large amount of vitality to an injured creature.",
    tier1: { threshold: 20, label: "Target is healed HP equal to 3x your character level.", damageFormula: "3 * @details.level" },
    tier2: { threshold: 25, label: "Target is healed HP equal to 4x your character level.", damageFormula: "4 * @details.level" },
    tier3: { threshold: 30, label: "Target is healed HP equal to 5x your character level.", damageFormula: "5 * @details.level" }
  },
  {
    name: "Cure",
    school: "white",
    manaCost: 6,
    castingTime: "primary",
    target: "You, or a single living creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You restore the vitality of a nearby ally.",
    tier1: { threshold: 15, label: "Target is healed HP equal to 5 + your character level.", damageFormula: "5 + @details.level" },
    tier2: { threshold: 20, label: "Target is healed HP equal to 10 + your character level.", damageFormula: "10 + @details.level" },
    tier3: { threshold: 25, label: "Target is healed HP equal to 15 + your character level.", damageFormula: "15 + @details.level" },
    tier4: { threshold: 30, label: "Target is healed HP equal to 20 + your character level.", damageFormula: "20 + @details.level" }
  },
  {
    name: "Dispel",
    school: "white",
    manaCost: 10,
    castingTime: "primary",
    target: "You, or a single creature within 12 squares and line of sight.",
    defenceType: "will",
    description: "You purge ongoing magickal effects from allies or enemies.",
    tier1: { label: "Any and all currently-affecting effects that may be dispelled immediately end." },
    special: "When cast on an ally, their Will Defence is treated as 5 lower."
  },
  {
    name: "Faith",
    school: "white",
    manaCost: 10,
    castingTime: "secondary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You shield your ally with divine power.",
    tier1: { threshold: 15, label: "Target gains a +1 bonus to both Fort and Will Defence for the duration of the encounter." },
    tier2: { threshold: 20, label: "As DC 15, except the bonus is +2." },
    tier3: { threshold: 25, label: "As DC 15, except the bonus is +3." },
    tier4: { threshold: 30, label: "As DC 15, except the bonus is +4." },
    tier5: { threshold: 35, label: "As DC 15, except the bonus is +5." },
    special: "May be dispelled."
  },
  {
    name: "Healing Wind",
    school: "white",
    manaCost: 10,
    castingTime: "allOut",
    target: "All allies within 6 squares (area effect).",
    defenceType: "none",
    description: "You call upon a soothing breeze that mends wounds and restores vitality.",
    tier1: { threshold: 20, label: "Targets are healed HP equal to 5 + 1/4 your character level.", damageFormula: "5 + floor(@details.level / 4)" },
    tier2: { threshold: 25, label: "Targets are healed HP equal to 5 + 1/2 your character level.", damageFormula: "5 + floor(@details.level / 2)" },
    tier3: { threshold: 30, label: "Targets are healed HP equal to 5 + 3/4 your character level.", damageFormula: "5 + floor(@details.level * 3 / 4)" },
    tier4: { threshold: 35, label: "Targets are healed HP equal to 5 + your character level.", damageFormula: "5 + @details.level" },
    special: "This spell only gains half the benefit from Healer's Blessing talents."
  },
  {
    name: "Holy",
    school: "white",
    manaCost: 24,
    castingTime: "primary",
    target: "One creature within 12 squares and line of sight (area effect).",
    defenceType: "will",
    description: "You saturate the nearby area with holy light, weakening enemies caught within it.",
    tier1: { threshold: 20, label: "Target and adjacent creatures take 4d6 holy damage and suffer -2 to skill checks/attacks until your next turn (half damage, no penalty if not beaten).", damageFormula: "4d6" },
    tier2: { threshold: 25, label: "As DC 20, except it affects all creatures within 2 squares of the target.", damageFormula: "4d6" },
    tier3: { threshold: 30, label: "As DC 20, except it affects all creatures within 3 squares of the target.", damageFormula: "4d6" },
    special: "This is an area effect."
  },
  {
    name: "Illuminate",
    school: "white",
    manaCost: 4,
    castingTime: "secondary",
    target: "You (aura effect).",
    defenceType: "none",
    description: "You turn your weapon into a beacon, lighting up the immediate area.",
    tier1: { threshold: 15, label: "Until the end of the encounter, creatures within 4 squares of you lose concealment from lighting conditions; totally-concealed creatures instead only gain regular concealment." },
    tier2: { threshold: 20, label: "As DC 15, but the area increases to 6 squares." },
    tier3: { threshold: 25, label: "As DC 15, but the area increases to 8 squares." },
    tier4: { threshold: 30, label: "As DC 15, but the area increases to 10 squares." },
    tier5: { threshold: 35, label: "As DC 15, but the area increases to 12 squares." },
    special: "You may end this effect as a minor action. May be dispelled."
  },
  {
    name: "Luminescence",
    school: "white",
    manaCost: 34,
    castingTime: "allOut",
    target: "All enemies within 6 squares (area effect).",
    defenceType: "will",
    description: "You unleash a powerful wave of light that burns the unholy and corrupt.",
    tier1: { threshold: 20, label: "Targets take 2d6 holy damage and suffer a -10 penalty to their Break Threshold until the end of your next turn (half damage, -5 penalty if not beaten).", damageFormula: "2d6" },
    tier2: { threshold: 25, label: "As DC 20, except targets take 3d6 holy damage.", damageFormula: "3d6" },
    tier3: { threshold: 30, label: "As DC 20, except targets take 4d6 holy damage.", damageFormula: "4d6" },
    tier4: { threshold: 35, label: "As DC 20, except targets take 5d6 holy damage.", damageFormula: "5d6" },
    special: "Targets occupying more than one square in the area take +1 die of damage."
  },
  {
    name: "Mend",
    school: "white",
    manaCost: 16,
    castingTime: "allOut",
    target: "A single unattended item within 6 squares and line of sight.",
    defenceType: "none",
    description: "You magickally restore an item to its proper form.",
    tier1: { threshold: 20, label: "The target item moves +1 step on the Break Gauge." },
    tier2: { threshold: 25, label: "The target item moves +2 steps on the Break Gauge." },
    tier3: { threshold: 30, label: "The target item moves +3 steps on the Break Gauge." },
    tier4: { threshold: 35, label: "The target item moves +4 steps on the Break Gauge." },
    special: "You may target an attended item, adjusting its Ref Defence as necessary. Can't be used on destroyed items."
  },
  {
    name: "Protect",
    school: "white",
    manaCost: 4,
    castingTime: "secondary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You create a magickal forcefield that protects against physical damage.",
    tier1: { threshold: 15, label: "Target gains DR 2 against physical damage for the encounter. Stacks with existing DR, not with itself." },
    tier2: { threshold: 20, label: "As DC 15, except the DR is 3." },
    tier3: { threshold: 25, label: "As DC 15, except the DR is 4." },
    tier4: { threshold: 30, label: "As DC 15, except the DR is 5." },
    special: "Physical damage that exceeds this DR reduces it by 5. Doesn't stack with Shell. May be dispelled."
  },
  {
    name: "Regen",
    school: "white",
    manaCost: 16,
    castingTime: "primary",
    target: "You, or a single living creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You impart restorative power onto a creature that continues to heal them for a time.",
    tier1: { threshold: 20, label: "Target is healed HP equal to 5 + your character level now, half that at the start of their next turn, and a quarter the turn after.", damageFormula: "5 + @details.level" },
    tier2: { threshold: 25, label: "As DC 20, except the initial heal is 10 + your character level.", damageFormula: "10 + @details.level" },
    tier3: { threshold: 30, label: "As DC 20, except the initial heal is 15 + your character level.", damageFormula: "15 + @details.level" },
    tier4: { threshold: 35, label: "As DC 20, except the initial heal is 20 + your character level.", damageFormula: "20 + @details.level" },
    special: "May be dispelled."
  },
  {
    name: "Revive",
    school: "white",
    manaCost: 16,
    castingTime: "primary",
    target: "A single living, unconscious creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You revitalize an unconscious ally.",
    tier1: { threshold: 20, label: "Target is healed HP equal to your character level and moved +1 step on the Break Gauge.", damageFormula: "@details.level" },
    tier2: { threshold: 25, label: "As DC 20, except the target moves +2 steps on the Break Gauge.", damageFormula: "@details.level" },
    tier3: { threshold: 30, label: "As DC 20, except the target moves +3 steps on the Break Gauge.", damageFormula: "@details.level" },
    tier4: { threshold: 35, label: "As DC 20, except the target moves +4 steps on the Break Gauge.", damageFormula: "@details.level" },
    tier5: { threshold: 40, label: "As DC 20, except the target moves +5 steps on the Break Gauge.", damageFormula: "@details.level" }
  },
  {
    name: "Shell",
    school: "white",
    manaCost: 16,
    castingTime: "secondary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You create a powerful forcefield that mitigates physical damage.",
    tier1: { threshold: 25, label: "Target gains DR 5 against physical damage for the encounter. Stacks with existing DR, not with itself." },
    tier2: { threshold: 30, label: "As DC 25, except the DR is 10." },
    tier3: { threshold: 35, label: "As DC 25, except the DR is 15." },
    special: "Physical damage that exceeds this DR reduces it by 5. Doesn't stack with Protect. May be dispelled."
  },
  {
    name: "Smite",
    school: "white",
    manaCost: 10,
    castingTime: "primary",
    target: "A single creature within 6 squares and line of sight.",
    defenceType: "will",
    description: "You wield the holy power of light against the forces of darkness.",
    tier1: { label: "The target takes 4d6 holy damage. Each explosive damage die generates 2 additional dice rather than 1 (not automated — reroll manually per the explosive damage rule).", damageFormula: "4d6" },
    special: "If this spell moves the target one or more steps down the Break Gauge, that movement becomes persistent — only removable with intensive care or magickal healing that would move them back up."
  },
  {
    name: "Ward",
    school: "white",
    manaCost: 4,
    castingTime: "secondary",
    target: "You, or a single creature within 6 squares and line of sight.",
    defenceType: "none",
    description: "You create a small magickal barrier to guard against damage.",
    tier1: { threshold: 15, label: "Target gains DR 2 against elemental damage for the encounter. Stacks with existing DR, not with itself." },
    tier2: { threshold: 20, label: "As DC 15, except the DR is 3." },
    tier3: { threshold: 25, label: "As DC 15, except the DR is 4." },
    tier4: { threshold: 30, label: "As DC 15, except the DR is 5." },
    special: "Elemental damage that exceeds this DR reduces it by 5. Doesn't stack with Barrier. May be dispelled."
  }
];

(async () => {
  const items = SPELLS.map(s => ({
    name: s.name,
    type: "spell",
    system: {
      school: s.school,
      manaCost: s.manaCost ?? 1,
      castingTime: s.castingTime ?? "primary",
      range: s.range ?? "",
      target: s.target ?? "",
      defenceType: s.defenceType ?? "none",
      description: s.description ?? "",
      special: s.special ?? "",
      tier1: {
        threshold: s.tier1?.threshold ?? null,
        label: s.tier1?.label ?? "",
        damageFormula: s.tier1?.damageFormula ?? ""
      },
      tier2: {
        threshold: s.tier2?.threshold ?? null,
        label: s.tier2?.label ?? "",
        damageFormula: s.tier2?.damageFormula ?? ""
      },
      tier3: {
        threshold: s.tier3?.threshold ?? null,
        label: s.tier3?.label ?? "",
        damageFormula: s.tier3?.damageFormula ?? ""
      },
      tier4: {
        threshold: s.tier4?.threshold ?? null,
        label: s.tier4?.label ?? "",
        damageFormula: s.tier4?.damageFormula ?? ""
      },
      tier5: {
        threshold: s.tier5?.threshold ?? null,
        label: s.tier5?.label ?? "",
        damageFormula: s.tier5?.damageFormula ?? ""
      },
      tier6: {
        threshold: s.tier6?.threshold ?? null,
        label: s.tier6?.label ?? "",
        damageFormula: s.tier6?.damageFormula ?? ""
      },
      // highArcanaAvailable is left unset — every spell defaults to all
      // 6 High Arcana options available (the schema's own default), on
      // the theory that they're generic caster abilities rather than
      // spell-specific templates. Uncheck the ones that don't make
      // sense for a given spell (e.g. Multi-Spell on an area spell, or
      // Lingering Spell on one with no scaling duration) on that
      // spell's own item sheet after import.
      damage: { formula: s.damageFormula ?? "", type: s.damageType ?? "" }
    }
  }));

  const created = await Item.createDocuments(items);
  ui.notifications.info(`Last Arc: created ${created.length} spell Items in the Items sidebar. Select them all and drag into a Compendium to finish setting one up — see the comment at the top of this macro for the full steps.`);
})();
