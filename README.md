# Last Arc: Tactics Analogue (Unofficial Foundry VTT System)

An **unofficial**, fan-made Foundry Virtual Tabletop system for *Last Arc: Tactics
Analogue* by Old World Studios. Built for Foundry **v14**.

> Not affiliated with, endorsed by, or sponsored by Old World Studios Inc. or
> Succubus Publishing. All game content, terminology, and rules belong to their
> respective owners. This package provides the software plumbing (data model,
> sheets, dice) to play at the table — it does not reproduce the rulebook's text.

## Major Features

### Characters
- **Actor types:** Character, NPC, Beast, and Vehicle.
- **Attributes, Defences, HP & MP** — six attributes with auto-calculated
  modifiers; Reflex/Fortitude/Will, HP, and MP derived from class, race, and level.
- **Skills & Weapon Skills** — all 16 skills (with Lore/Perform fields) plus the
  5 weapon skills, each with one-click d20 rolls.
- **Classes & races** — base, advanced (with entry requirements), and nonheroic
  classes; talent trees and talent picks tracked as classes level up.
- **Creature size, Break Threshold, Damage Reduction, Max Agility Bonus.**

### Combat
- **Initiative** wired into the Combat Tracker using each class's initiative die.
- **Action economy** — actions are items with per-turn tracking and automatic
  reset when turns advance.
- **Attacks & damage** — attack vs. target Defence, correct damage math, attack
  options, and Technicks applied on the attack via a Roll Options dialog.
- **Automatic damage application** with the **Break Gauge** auto-triggering.
- **Block, Parry, Grapple** as real opposed/reactive rolls; Grabbed and Prone
  status conditions.
- **Counterattacks** — a chat card offers a Counterattack button to every
  threatening enemy when a creature leaves a threatened square or provokes
  (casting or performing in melee, Grab, Stand Up...), with the once-per-turn
  limit, Rapid Counter, Shift/Disengage, and counterattack-only gear applied.
- **Death, Hero Point saves, Injury & Dismemberment.**
- **Status action limits** — asleep, petrified, a paralysed turn and Fear's lost
  turn refuse every action; flat-footed refuses reactions; grabbed creatures
  can't fight defensively; a toad can't cast, perform or use technicks.
- **Recovery actions** — the Break Gauge's Recover button spends one minor
  action per click; three in a row (two with Shake it Off) move one step up.
  Disease and persistent steps block it.

### Magick & Abilities
- **Spellcasting** with Spellcraft checks, MP costs, tiered effects, and High Arcana.
- **Spell conditions** — Silence, Sleep, Toad, Paralysis and the rest land on each
  target hit, "beat both Ref and Fort" riders check every named Defence,
  "until the start of your next turn" and "for N turns" statuses count down on
  the caster's turns, and Cleanse strips what its tier lists. Charm, Gravity's
  encumbrance and Phase's incorporeality are statuses too: charm breaks on damage
  or a Break Gauge drop, and a phased creature takes half physical damage.
- **Technicks, Performances, Last Resorts, Aetheryte Shards, Star Signs.**
- **Talent automation** — talents that are plain numbers apply on their own:
  Backstab, Dead Shot, Expert Shot, Opening Shot, Low Blow, Evasive,
  Anticipation I, Penetrating Spell, Healer's Blessing, Enfeeble, Thunderclap
  and more. Flanking, Double Hand, Mana Burn, Mana Shield and Amplification are
  ticked on the roll dialog, Focused Spell is offered after the roll when +5
  would change the result, and Indomitable has a Use button on the Classes tab.
- **Rage and other talent states** — Rage, Infernal Strike and Chivalry have Use
  buttons on the Classes tab and show as effects on the token while they last.
  Rage ignores 5 DR on melee attacks and adds a persistent Break Gauge step when it
  ends (none with Tireless). It also powers Frenzy, Heavy Handed, Brutal Assault,
  Gorefeast and Roused Anger. Effusion starts after red magick, and the
  Flourishes, Samba and Con Anima start after a Perform check.
- **Aeons & summoning** and **Beast Shape**.
- **Afflictions** (Lichdom, Lycanthropy, and more) with their talents.

### Equipment
- Weapons, armour, shields, gear, instruments, and more, each with **Object
  Statistics**.
- **Material system** — GM-customizable materials socketed by drag-and-drop.
- **Ammunition tracking** with Load/Unload actions and ammo damage types.
- **Bulk & encumbrance**, bags as real containers, inventory dividers, and
  drag-to-trade between characters.
- Conditional equipment bonuses applied as **Active Effects** while equipped.

### Game Master Tools
- **Bestiary & NPC Codex** — creatures and NPCs calibrated to their printed stat
  blocks, plus bestiary building blocks.
- **Traps & Hazards** and **Vehicles**. A trap sits on its holder's token; when an
  enemy moves into or out of that square, the holder's owner gets an Activate Trap
  button that triggers it in place of a counterattack.
- **Optional Rules** toggled as world settings.
- **11 compendium packs** under *Last Arc: Rules* and *Last Arc: Gamemaster*.

## Installation

1. Copy this folder into Foundry's `Data/systems/` directory as
   `last-arc-tactics-analogue`.
2. Restart Foundry (or refresh the Setup screen).
3. Create a world using **Last Arc: Tactics Analogue**.

## Known Limitations

- Area spells, performances, Volley, Barrage and Bombard resolve against every token in their area; a Bombard's +1 die against creatures larger than one square is applied by hand.
- Spells' conditions apply automatically only for statuses the system models; Whirlwind's prone-on-end stays as chat text, and pushes and Gravity's forced landing are moved by hand.
- Encumbered is a marker status with no automatic penalty, and who a charmed creature fights for is up to the GM.
- Counterattack prompts can't tell forced movement from a normal move, so a move only prompts on the mover's own turn, and only the square it started in is checked (not every square along the path).
- Counterattack triggers from class features and technicks (Counterstrike, Riposte, Strikeback, Opportunist, Guardian Beast...) aren't prompted: tick Counterattack on the attack by hand.
- Activate Trap only checks the square a mover started in and the one it ended in, and only on the mover's own turn, the same as counterattack prompts.
- Rage doesn't stop non-Str skill checks, and Battle Trance, Polka, Toughness and Adrenaline Rush are applied by hand.
- Status action limits don't stop token movement, and a Flamberge's "can't start and finish a recovery action in the same turn" is applied by hand.
- Combat Tracker action resets require a connected GM client.

## Development

- Game constants live in `module/helpers/config.mjs`; schemas in `module/data/`,
  sheets in `module/sheets/`, templates in `templates/`.
- Content is generated by the macros in `macros/`. To rebuild the compendiums,
  run the content macros in a scratch world, then `macros/build-compendiums.js`
  (run order is in its header), and commit the resulting `packs/`.
