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
- **Combat Tracker initiative**: `CONFIG.Combat.initiative` is set to each
  class's initiative die + misc modifier, so the Tracker's own Roll
  Initiative icon works correctly (rather than falling back to core's
  default formula, which doesn't match this system's data). Rolling
  initiative from the character sheet also syncs into the Tracker — adding
  the actor's token as a combatant first if it isn't one yet — so either
  button keeps the sheet and the Tracker in agreement.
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
  can cover a Minor use). The active combatant's three slots reset
  automatically when the Combat Tracker's turn or round advances (GM
  client only, to avoid every connected client racing to write the same
  update) — the manual Reset Actions button on the sheet still works
  independently, as a fallback for tables without an active GM client, or
  for resetting mid-turn if something comes up.
  `macros/create-starter-actions.js` bulk-creates the **full 34-action
  catalog** from Chapter 10. Five of them roll automatically when used —
  **Disarm**, **Grab**, **Suppressing an Enemy's Attack**, **Aiding an
  Attack Roll**, and **Aiding a Spellcraft Check** — resolved against
  either a fixed DC/Defence or the targeted token's real Ref Defence plus
  a bonus, sharing the same hit/miss/crit/fumble logic as weapon attacks.
  Any action's roll behaviour (Weapon Skill/Skill used, flat modifier,
  fixed target number, or defence bonus) is editable on its own item
  sheet under "Roll Type".
- **Creature Size** (Fine–Colossal), set on the character sheet's Main
  tab, now feeds two mechanics: a Break Threshold bonus for larger sizes
  (Large +5 up to Colossal +50), and the Grapple opposed-check size
  modifier (-20 Fine up to +20 Colossal).
- **Grapple** is now a real opposed roll — both the actor and their
  targeted token roll Unarmed skill + size modifier automatically, and
  the higher total wins (posted as two separate chat rolls so both sides
  are visible).
- **Block** rolls against whichever attack most recently targeted the
  blocking actor (tracked automatically via a flag whenever any weapon
  or action attack roll resolves against them — use Block right after
  that roll happens), with the book's cumulative -5-per-block-before-
  your-next-turn penalty applied automatically. That counter clears
  through the same turn-start reset as the action economy.
- **Break an Object** now rolls a Str check against a DC you set per use
  (the book's Break DC varies 5–80 by the object's size, listed in the
  action's own description as a quick reference).
- **The Magick system's casting infrastructure** (Chapter 8): spells now
  have a proper **Casting Time** (integrated with the same action economy
  as combat actions — casting spends the matching Primary/Secondary/
  Minor/All-Out slot), a **vs. Defence** field (Fortitude/Reflex/Will, or
  none for unopposed effects like buffs and heals), and up to **3 effect
  tiers** per spell (each with its own success threshold, effect text,
  and damage formula) to model spells with graduated outcomes — e.g. "DC
  20: full effect; otherwise: half effect" — without forcing every spell
  into a single flat success/fail. Spells aren't attacks, so casting
  doesn't get the natural-20/1 auto-success/fail treatment weapon attacks
  do, matching the book's "Spells are not attacks" rule. **High Arcana**
  is a checkbox (doubles Mana Cost when cast) rather than a 6th school,
  matching how the book actually presents it. No spells are pre-authored
  yet — this is infrastructure only; add spells as Items the same way you
  would weapons or actions.

### Not yet built (candidates for the next pass)

- Automatic damage application to a target's HP, and Break Gauge steps that
  trigger automatically off of Break Threshold being exceeded (currently the
  Break Gauge track is adjusted manually via the ▲/▼ buttons).
- Status-condition tracking (grabbed, grappled, prone, and the various
  conditions spells can inflict — blinded, silenced, petrified, etc.) —
  several rolls resolve correctly now, but nothing yet tracks or applies
  their resulting mechanical effects automatically.
- Counterattack and Activate Trap remain reference-card-only, since they
  trigger off a *different* creature's action rather than a single roll.
- There's no "object" entity in Foundry to attack automatically — Attack
  an Object still needs its Ref Defence entered manually (reference table
  in the action's description), same as Break an Object's DC.
- The actual spell catalog (~50-56 spells across 5 schools) isn't
  authored yet — only the casting infrastructure is built.
- "Cast defensively" (a -5 penalty per threatening creature, to avoid
  provoking a counterattack) isn't automated — there's no roll-time
  options dialog anywhere in this system yet, so this is a manual
  adjustment for now.
- Talent trees / Advanced Classes (Chapter 12).
- Performances (Bard, Chapter 9) and Technicks beyond a basic item type.
- Compendium packs (pre-built spells, technicks, equipment, bestiary).
- Active Effects integration for equipment/status bonuses.
- Airships, Aeons, and other advanced-chapter content.

### Known caveats

- The Combat Tracker auto-reset only fires from a connected **GM** client
  (deliberately, to avoid every connected player's client racing to write
  the same actor update). If no GM is connected when a turn advances, use
  the manual Reset Actions button instead.
- Adding or removing a combatant *mid-combat* can shift Foundry's internal
  turn index in a way that looks like a genuine turn change even when it
  isn't — this is a documented quirk of Foundry's own `updateCombat` hook,
  not something specific to this system. Worst case, it triggers an extra,
  harmless reset; it won't lose or corrupt anything.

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
