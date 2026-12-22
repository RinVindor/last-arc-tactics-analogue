# Last Arc: Tactics Analogue (Foundry VTT System)

A Foundry Virtual Tabletop system for *Last Arc: Tactics Analogue* by Old World
Studios. Built for Foundry **v14**. Developed and maintained by
Zachary "RinVindor" Ball under agreement with Old World Studios Inc.

> *Last Arc: Tactics Analogue* and its names, logos, rules text and art are TM
> and (c) Old World Studios Inc. See [LICENSE.txt](LICENSE.txt) for the terms
> that cover this system's code, and [CREDITS.md](CREDITS.md) for icon credits.

## Installation

In Foundry's **Game Systems** tab, choose **Install System** and paste this
manifest URL:

```
https://raw.githubusercontent.com/RinVindor/last-arc-tactics-analogue/main/system.json
```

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
- **Initiative** wired into the Combat Tracker using each class's initiative die,
  with the lowest result acting first and ties going to the higher Agi score.
  Everyone is flat-footed until their first turn. Creatures marked Surprised
  before the combat starts get one action (or none) on their first turn and
  stay flat-footed until their second. The GM's tracker menu has **Hold Turn**
  and **Act Now**, which change the order for the rest of the fight.
- **Action economy** — actions are items with per-turn tracking and automatic
  reset when turns advance.
- **Attacks & damage** — attack vs. target Defence, correct damage math, attack
  options, and Technicks applied on the attack via a Roll Options dialog.
- **Automatic damage application** with the **Break Gauge** auto-triggering. A hit
  always deals at least 1, unaspected damage ignores DR, and dropping to 0 HP
  moves a creature to the bottom of the Break Gauge, unconscious and prone.
  A player's attack on a creature they don't own is applied through the GM.
- **Damaged gear** — a weapon's Break Gauge penalty lowers its damage (minimum
  1) and armour's lowers its DR (minimum 0).
- **Block, Parry, Grapple** as real opposed/reactive rolls; Grabbed and Prone
  status conditions.
- **Counterattacks** — a chat card offers a Counterattack button to every
  threatening enemy when a creature leaves a threatened square or provokes
  (casting or performing in melee, ranged or unarmed attacks while threatened, Grab, Stand Up...), with the once-per-turn
  limit, Rapid Counter, Shift/Disengage, and counterattack-only gear applied.
- **Death, Hero Point saves, Injury & Dismemberment.** A creature knocked out at 0
  HP rolls a DC 10 Vit check every 10 of its turns to wake up (or
  `game.lastArc.rollWakeCheck(actor)` outside combat); a failed check makes the
  condition persistent until someone else heals it, and a natural 1 or a miss by 5 kills.
- **Hero Points** — every d20 card has Hero Point buttons to reroll (keeping the
  new result) or add an exploding 1d6, and the sheet's Hero Point button adds 1d6
  to a defence until your next turn. Once per turn in combat; Misfortune blocks the reroll.
- **Cover and range** — Cover and Improved Cover statuses add +5/+10 to Ref
  against attacks and spells (aiming ignores it) and stop counterattacks. Ranged
  attacks take -2/-5/-10 past point-blank range by the weapon's size, and thrown
  weapons use their own row. Area attacks that miss still deal half damage (none
  behind improved cover or with Evasive).
- **Status action limits** — asleep, petrified, a paralysed turn and Fear's lost
  turn refuse every action; flat-footed refuses reactions; grabbed creatures
  can't fight defensively; a toad can't cast, perform or use technicks.
- **Recovery actions** — the Break Gauge's Recover button spends one minor
  action per click; three in a row (two with Shake it Off) move one step up.
  Disease and persistent steps block it.

### Magick & Abilities
- **Spellcasting** with Spellcraft checks, MP costs, tiered effects, and High Arcana.
  Spells whose Special line gives higher-level targets +5 add it on their own
  (+2 with Goety for black magick or Overawe for blue).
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
- **Talent marks and damage over time** — Provoke, Expose, Shear and Condemn
  have Use buttons; Addle, Fascinate and Terrorise go on by themselves. Each shows
  as an effect on the marked creature. Lacerate and Pestilence (with Outbreak)
  deal their damage at the start of the victim's turn, Searing Flame turns a fire
  spell's gauge step into an Injury, and Doomfire is offered when casting fire.
  Channel is automated with Manafont and Divine Preservation, a polearm Lunge
  with Leaping Lance counts as a mounted charge (Dragon Piercer, Dragon Breaker),
  and Stab and Grab is an attack option (Mug I/II). Lancet, Clemency and Eternal
  Servitude heal on their own.
- **Pets** — the Tame talent's Use button tames the targeted beast: an all-out
  Persuasion check against its Will, stepping its attitude up to friendly (with
  the Beastmaster's Ankus and Child of Nature counted, and Wyrmtamer allowing
  dragons). Only one pet or summon at a time. A pet is kept as its own actor,
  rises to the companion level as its owner levels, and uses the owner's Will
  Defence when it is higher. The same button commands or releases it. Guardian
  Beast, Dragonheart, Wardscale and Dragon Surge are automated. With Familiar,
  buffs and penalties from outside (talent marks, effects made by hand) are
  copied between you and your pet, without stacking and without statuses.
- **Riding** — a Mount / Dismount button on the Tame menu and the Token HUD
  rides your pet or a mount you control (one size larger, adjacent): a
  secondary action, or Fast Mount for a minor action and DC 20 Ride, both
  provoking. Rider and mount share a space, the mount's speed, and one turn's
  actions (the mount's own turn is skipped), and moving either token moves
  both. The mounted ranged penalty and the size penalties of Reach Weapons &
  Mounts apply on their own. A mount going down or prone throws its rider
  (Soft Fall is rolled), and Unseat ends the ride. Mounted Combat is offered
  when the mount is hit, and works for a pet dragon in range with Wyrmtamer
  and Steady Wing.
- **Spell actions** — Abyssal Drain (with Dark Harvest), Mana Tap, Execration,
  Mana Wall, Spelleater, Dual Cast and Swift Spell have Use buttons on the
  Classes tab, and Counterspell is offered on counterattack cards, even
  against a defensive cast. A spell aimed at a creature can be reacted to like
  an attack: a shield can block a Ref spell, and Spelleater negates any.
- **Performance add-ons** — Medley (with Maestro) plays up to three
  performances on one check, Tenuto and Nightingale add a turn, Finale and
  Battle Voice are ticked on the roll dialog, Magnum Opus gives a temporary
  hero point, Prayer gives temporary HP and Divine Intervention offers a free
  second wind at 0 HP.
- **Talent counterattacks and guarding** — Riposte, Strikeback, Beat Rush,
  Counterstrike, Opportunist and Inquartata (after a rolled Dodge) are offered
  on counterattack cards, with the weapon each one needs, and Trompement has a
  Use button. Shield Ally lets you block for an adjacent creature (Intercession,
  Self-Sacrifice and Negate Spell apply), Deflect blocks an area for the
  creatures you target, and Palisade (with Bulwark and Rampart) cuts the damage
  allies took this turn.
- **Aeons & summoning** and **Beast Shape**.
- **Afflictions** (Lichdom, Lycanthropy, and more) with their talents.

### Equipment
- Weapons, armour, shields, gear, instruments, and more, each with **Object
  Statistics**.
- **Material system** — GM-customizable materials socketed by drag-and-drop.
- **Ammunition tracking** with Load/Unload actions and ammo damage types.
- **XP and levelling** — the sheet shows the XP needed for the next level and a
  Level Up button once it's reached, which advances a class and lists the
  talent, technick and attribute picks for that level. When a combat ends,
  the GM is offered the defeated enemies' XP (XP Reward, or 200 x CR), split
  between the player characters (`game.lastArc.awardXp(actors, total)` by hand).
- **Bulk & encumbrance**, bags as real containers, inventory dividers, and
  drag-to-trade between characters. More Bulk than 5 + Str, heavy armour (for
  characters without Armour Training) or the Encumbered status encumber: 3/4
  speed and no flying. Only more than 10 + Str Bulk overencumbers (speed 0,
  flat-footed).
- Conditional equipment bonuses applied as **Active Effects** while equipped.
- **Stable rules keys** — talents, technicks, class features, classes and actions are
  matched by a key (shown to the GM under the item name), so renaming an item keeps
  its automation. Type a book name in the key field to make a homebrew item count as it.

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
- Who a charmed creature fights for is up to the GM, and losing hover while encumbered is applied by hand.
- Total cover (no line of effect) is the GM's call, and range doesn't check line of sight. The Hero Point refunds on Caliburn, Carnwhenhan and the Aegis Armour are applied by hand.
- Counterattack prompts can't tell forced movement from a normal move, so a move only prompts on the mover's own turn, and only the square it started in is checked (not every square along the path).
- Counterattack triggers from class features and technicks that aren't listed above still aren't prompted: tick Counterattack on the attack by hand. Beat Rush's move, Volte's move and Deflect's cone are made by hand, and Counterspell doesn't check line of sight.
- Damage lands as soon as an attack hits, so reactions that cut it (Block, Mana Wall, Palisade, Shield Ally) give back HP afterwards rather than changing the roll.
- Performance durations aren't tracked: Tenuto's extra turn and Finale's doubled effects (other than damage and MP drain) are chat notes, and Divine Intervention lasts the encounter.
- Activate Trap only checks the square a mover started in and the one it ended in, and only on the mover's own turn, the same as counterattack prompts.
- Rage doesn't stop non-Str skill checks, and Battle Trance, Polka, Toughness and Adrenaline Rush are applied by hand.
- Status action limits don't stop token movement, and a Flamberge's "can't start and finish a recovery action in the same turn" is applied by hand.
- Combat Tracker action resets require a connected GM client.
- Perception against a surprise attack is the GM's call (untick Flat-Footed by hand), and Hold Turn and Act Now are for the GM; a reload during a combat forgets which turns already started, so a held turn could repeat its start-of-turn effects.

## Development

- Game constants live in `module/helpers/config.mjs`; schemas in `module/data/`,
  sheets in `module/sheets/`, templates in `templates/`.
- Content is generated by the macros in `macros/`. To rebuild the compendiums,
  run the content macros in a scratch world, then `macros/build-compendiums.js`
  (run order is in its header), and commit the resulting `packs/`.

## License

The system's code is (c) Zachary "RinVindor" Ball; see [LICENSE.txt](LICENSE.txt).
Game content belongs to Old World Studios Inc. Icons are from game-icons.net
under CC BY 3.0; see [CREDITS.md](CREDITS.md).
