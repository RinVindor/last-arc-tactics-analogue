# Last Arc: Tactics Analogue (Unofficial Foundry VTT System)

An **unofficial**, fan-made Foundry Virtual Tabletop system for *Last Arc: Tactics
Analogue* by Old World Studios. Built for Foundry **v13–v14**.

This is not affiliated with, endorsed by, or sponsored by Old World Studios Inc.
or Succubus Publishing. All game content, terminology, and rules belong to their
respective owners; this package only provides the software plumbing (data
model, sheet, dice) to play the game at the table — it does not reproduce the
rulebook's text.

## Current scope (v0.1.0 — "core mechanic + character sheet")

This is an intentionally minimal first slice, meant to be playable and to serve
as the foundation for everything else:

- **Character Actor** with the six attributes (Str/Agi/Vit/Int/Mnd/Chr) and
  auto-calculated modifiers.
- **Derived Defences** (Reflex / Fortitude / Will), Hit Points, and Mana Points,
  calculated from attributes, class, and level per the core rules.
- **Skills** (all 16 attribute-linked skills) with a Trained toggle and
  one-click d20 rolls.
- **Weapon Skills** (Chapter 5): the 5 distinct attack-resolution skills
  (1-Handed, 2-Handed, Light Weapon, Ranged, Unarmed) — separate from the
  Skills list above, with a Proficient toggle (non-proficient use applies
  a flat -5 penalty rather than a Trained bonus). Weapon items now
  correctly resolve attacks against one of these 5, not the general
  Skills list.
- **Base classes & races** as selectable dropdowns, driving HP/MP progression,
  Defence bonuses, and initiative die.
- **Core d20 mechanic**: every roll button posts a `1d20 + modifiers` roll to
  chat.
- **Basic inventory**: Weapon, Armour, Gear, Spell, and Technick items, with
  attack/damage rolling and equip toggles for weapons/armour.
- **Attack resolution**: attacking with a weapon rolls `1d20 + weapon skill`
  against your targeted token's Reflex Defence, auto-detects natural 20
  (critical hit — doubles damage dice on ranged weapons, flags a free Melee
  Combo on melee) and natural 1 (automatic miss), and auto-rolls damage on
  a hit.
- **Correct damage math**: melee weapons add the linked attribute's modifier
  (doubled for two-handed weapons); ranged weapons don't.
- **The Break Gauge**: the 6-step condition track from Chapter 10, with
  click-to-adjust controls on the sheet. Moving down applies its penalty
  (0 / -1 / -2 / -5 / -10 / Broken) automatically to every Defence, skill
  check, and attribute check.
- **Break Threshold** and **Damage Reduction** are calculated and shown on
  the sheet (armour contributes DR; Break Threshold = Fortitude Defence + misc).
- **Weapon Skills** (Chapter 5): the 5 attack-resolution skills (1-Handed,
  2-Handed, Light Weapon, Ranged, Unarmed) — distinct from the general
  Skills list, with a Proficient toggle (a -5 penalty applies if unchecked,
  rather than a Trained bonus). Weapon items correctly roll against one of
  these 5, not the general Skills list.
- **The Action Economy** (Chapter 10): actions are their own Item type —
  drag one from the sidebar/a compendium onto a character (or use the
  bundled starter macro, see below) to add it to their Actions tab. Each
  action's category (Primary/Secondary/Minor/All-Out/Reaction) determines
  which slot it spends when used, with the book's downgrade rules applied
  automatically (a Primary can cover a Secondary or Minor use; a Secondary
  can cover a Minor use). A manual Reset button clears the three slots at
  the start of a turn — this isn't yet hooked into Foundry's Combat Tracker.
  `macros/create-starter-actions.js` bulk-creates 19 ready-to-drag actions
  spanning all 5 categories, pulled from the book's own examples.

### Not yet built (candidates for the next pass)

- Automatic damage application to a target's HP, and Break Gauge steps that
  trigger automatically off of Break Threshold being exceeded (currently the
  Break Gauge track is adjusted manually via the ▲/▼ buttons).
- Automatic action-economy reset tied to Foundry's Combat Tracker (currently
  manual, via the Reset Actions button).
- The remaining special actions from Chapter 10 not in the starter set
  (Grab, Grapple, Attack/Break an Object, the Aid Another variants, Reload,
  Retrieve a Stored Item, etc.) and their opposed-check/status-condition
  mechanics (grabbed, grappled, prone) — these can be added as more Action
  items, but aren't mechanically automated (no dice rolling tied to them yet
  beyond spending the action slot and posting a reference card).
- Talent trees / Advanced Classes (Chapter 12).
- The full Magick system (spell schools, casting rules, Chapter 8).
- Performances (Bard, Chapter 9) and Technicks beyond a basic item type.
- Compendium packs (pre-built spells, technicks, equipment, bestiary).
- Active Effects integration for equipment/status bonuses.
- Airships, Aeons, and other advanced-chapter content.

## Installation (manual, for development/testing)

1. Copy this folder into your Foundry `Data/systems/` directory as
   `last-arc-tactics-analogue`.
2. Restart Foundry (or refresh the Setup screen).
3. Create a new World and select **Last Arc: Tactics Analogue** as its system.

## Project layout

```
system.json                     Manifest
module/last-arc-tactics-analogue.mjs   Entry point: registers everything
module/helpers/config.mjs       Game constants (attributes, skills, classes, races)
module/data/                    DataModel classes (Actor & Item schemas)
module/documents/               Actor/Item document subclasses (derived data, rolls)
module/sheets/                  ApplicationV2 sheet classes
module/dice.mjs                 Core d20 roll helper
templates/                      Handlebars templates
lang/en.json                    Localization strings
css/last-arc.css                Sheet styling
macros/create-starter-actions.js  Paste into a Foundry Macro to bulk-create starter Action items
```

## Extending this system

The data model and config are intentionally centralized in
`module/helpers/config.mjs` — add new skills, classes, or races there first,
then wire up any new fields in the corresponding `module/data/*.mjs` schema
and template.

## Technical notes

**Form submission workaround (`_processSubmitData` in both sheet classes):**
on Foundry v14 (confirmed on build 14.367), the default `submitOnChange`
form-submission pipeline was found to intermittently receive a stale,
already-detached `<form>` element reference after a re-render — silently
persisting an empty/orphaned form instead of the live one, with no error.
Both `LastArcCharacterSheet` and `LastArcItemSheet` override
`_processSubmitData` to bypass the default pipeline: they read the live
form directly from `this.element` and call `document.update()` themselves.
If a future Foundry release fixes this upstream, these overrides should be
safe to remove — the constructor/schema code they call
(`foundry.applications.ux.FormDataExtended`) is stable, documented API.
