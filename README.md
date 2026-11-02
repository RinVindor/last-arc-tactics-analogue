# Last Arc: Tactics Analogue (Unofficial Foundry VTT System)

An **unofficial**, fan-made Foundry Virtual Tabletop system for *Last Arc: Tactics
Analogue* by Old World Studios. Built for Foundry **v14**.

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
  none for unopposed effects like buffs and heals), up to **6 effect
  tiers** per spell (each with its own success threshold, effect text,
  and damage formula) to model spells with graduated outcomes — e.g. "DC
  20: full effect; otherwise: half effect" — without forcing every spell
  into a single flat success/fail (6 slots covers even Cleanse's DC
  15–40 ladder, the longest in the book), and a **Special** text field
  for rules that don't fit the tier model (e.g. Black Hole's "targets in
  more than one square take +1 die of damage"). Spells aren't attacks,
  so casting doesn't get the natural-20/1 auto-success/fail treatment
  weapon attacks do, matching the book's "Spells are not attacks" rule.
  `macros/create-magic-macro.js` bulk-creates the **full 76-spell
  catalog** from Chapter 8 as world Items, filed by school; the
  system's **Spells & Performances** compendium ships the same spells
  once the packs are built (see Compendium packs below). Most spells map cleanly onto the tier/
  vs.-Defence model; a handful of the book's more complex ones (dual
  Ref-then-Fort checks, area effects that scale by radius) have their
  secondary condition folded into the tier's own label text rather than
  fully automated. Worth a skim of a given spell's own card before
  relying on its automation blindly the first time you cast it.
- **High Arcana, properly modelled as 6 distinct named options**
  (Adamant/Distant/Enlarged/Intensified/Lingering/Multi-Spell — Chapter
  8), not a generic doubling checkbox. Each spell's own item sheet has a
  row of 6 checkboxes controlling which options are offered for *that*
  spell (all 6 by default; uncheck ones that don't fit — e.g. Multi-
  Spell only works on single-target spells, Lingering Spell only on
  ones with a scaling duration). Whichever ones are checked there show
  up as a row of single-letter toggles (A/D/E/I/L/M) right on the
  spell's own line in the character sheet's Magick tab, letting the
  player pick which one is active for their next cast — clicking one
  automatically un-clicks any other, enforcing the book's "cannot be
  stacked" rule. Activating any of the 6 doubles the spell's Mana Cost.
  Two have an automated mechanical effect — **Adamant** ignores the
  Break Gauge penalty on that Spellcraft check; **Intensified** doubles
  the reached tier's damage dice — the other four (range/area/duration/
  extra targets) aren't things this system tracks as real numbers yet,
  so those surface as a reminder line in the cast's chat card instead
  of being enforced automatically.
- **Status conditions: Grabbed, Prone** (Chapter 10), using Foundry's
  native status effect / Active Effect system (so they show as proper
  icons on tokens, toggleable via the Token HUD like any other
  condition). **Grabbed** sets Speed to 0 and applies -2 to 1-Handed/
  2-Handed/Ranged attacks (not Unarmed/Light Weapon, per the book) —
  Grapple applies this same status rather than a separate "Grappled",
  since the book gives Grappled no baseline penalty beyond also being
  Grabbed (it's really just a prerequisite flag other technicks check
  for). **Prone** applies -5 to the prone character's own melee attacks,
  *and* adjusts incoming attacks against them (+5 easier for melee
  attackers, -5 harder for ranged) — this second part is handled
  directly in the attack-resolution code, since it depends on the
  *attacker's* weapon type, not something a status effect on the prone
  actor alone can express. The Grab and Grapple actions apply Grabbed to
  the target automatically on a successful roll. Removing a condition is
  manual, via the token's status icon (there's no "break free"
  automation). A **quick condition toggle row** now sits at the top of
  the Actions tab, above the action-economy tracker — a single button
  that swaps between "Fall Prone" and "Stand Up" depending on the
  actor's current status, with no roll or target needed. It's built from
  a small array in the sheet code, so adding more toggle pairs later is
  just adding another entry, not new plumbing.
- **Object Statistics on every piece of equipment** (Chapter 10): weapons,
  armour/shields, and the 4 new item types below all now track their own
  Size (driving a size-based Durability/Break DC/Reflex Modifier baseline
  — see `LAST_ARC.objectSizes`), their own Break Gauge position, and misc
  adjustments layered on top — so an individual sword or suit of armour
  can be attacked/broken as its own object, not just abstractly.
- **The Material system** — a from-scratch, GM-customizable mechanic
  (the book itself has no universal "what does Mythril do" rule; its
  named materials are crafting-recipe ingredients that produce a
  separately, fully-statted item, not a modifier applied to any base
  item — see the Technical Notes below for the full reasoning). A new
  **Material** item type has bonus fields covering Durability/Break DC/
  object Ref Defence, Bulk, Cost, weapon Attack/Damage/extra dice/
  Capacity, and armour Ref/DR/Max Agility Bonus, plus free-text Special
  — every field defaults to 0/blank, so a GM fills in only what's
  relevant to a given material. **Drag a Material item onto any piece of
  equipment's own item sheet** (a dedicated Material Socket drop zone)
  to apply its bonuses live — editing the Material afterward updates
  every item it's socketed into, since it's a reference, not a copy.
  Dragging one in **from a Compendium** imports a real copy first (onto
  the same actor, or into the world if there isn't one) before socketing
  it, since `prepareDerivedData` resolves the socket synchronously and
  can't reliably reach into a lazy-loaded compendium — world/actor-
  sourced drops are unaffected and stay true live references. Socketed
  bonuses are folded automatically into weapon attack/damage rolls and
  into an actor's Defences/DR when the piece is equipped.
- **4 new equipment item types**: Instrument (with a Perform-check
  bonus), Accessory, Prosthetic Limb, and Ammunition (with an optional
  damage bonus/type override) — all get the Object Statistics and
  Material Socket above. Ammunition isn't yet linked to a specific
  ranged weapon automatically (see Not Yet Built).
- **Max Agility Bonus** (Chapter 10) — a previously-missing mechanic:
  heavier armour can cap how much of a wearer's Agi modifier applies to
  their Reflex Defence. Now tracked per armour piece (and adjustable by
  a socketed Material), with the most restrictive cap among all equipped
  pieces applied automatically.
- **Ammunition tracking, matching Bows vs. Crossbows/Firearms** (Chapter
  10 — bows have no listed Capacity in the book; crossbows/firearms do).
  A weapon now has 5 accepted-ammo checkboxes (Arrow/Bolt/Bullet/Shot/
  Other) and a Capacity field. **Capacity 0** (bows): a live dropdown of
  every compatible Ammunition item on the actor sits directly left of
  the Attack/Damage icons — pick one per shot, nothing persists between
  shots. **Capacity > 0** (crossbows/firearms): the same spot instead
  shows either the loaded ammo and its count ("Bolts 3/5") with an
  Unload button, or — once empty — a reload dropdown and Load button.
  Loading draws up to Capacity from that ammo's on-hand quantity (less
  if there isn't enough) and refuses if already loaded; Unloading
  returns whatever's left and clears the magazine — matching the book's
  treatment of removing/swapping loaded ammo as its own distinct
  process from firing. Firing consumes one round (from the magazine, or
  from the selected ammo's own quantity for bows) and folds that ammo's
  damage bonus/type into the resulting damage roll automatically.
- **Load/Unload spend a Secondary action** (Chapter 10 — "Reloading a
  crossbow is a secondary action"; no Quick Reload talent exists yet in
  this system to reduce that to a Minor action). Both refuse with a
  warning, and spend nothing, if no Secondary (or a downgradable
  Primary) is available this turn.
- **Ammo Damage Type actually overrides the roll**, not just a flavor
  note: a fired Ammunition's Damage Type, when set, fully replaces the
  weapon's own damage type for that specific damage roll's effective
  type (shown in the chat card, with a note that it was overridden).
- **Automatic HP damage application and Break Gauge auto-trigger**
  (Chapter 10). Weapon and (opposed-Defence) spell damage rolls that
  have a target now apply automatically to that target's HP, after
  subtracting their total Damage Reduction, and report the result in
  the same chat card. If that single instance of post-DR damage meets
  or beats the target's Break Threshold, their Break Gauge
  automatically worsens by exactly one step (never more than one, no
  matter how far over the threshold the hit was, per the book). If the
  target is at/reduced to 0 HP when this happens, the chat card flags
  it as needing a Hero Point check (page 170) — that save itself, and
  the Injury & Dismemberment roll, aren't automated and still need to
  be resolved manually. See `LastArcActor#applyDamage`.
- The Material system's `damageDiceBonus` field (e.g. "+1d6") is appended
  to the weapon's damage formula as plain text, not parsed/validated —
  a malformed entry there will just produce a Roll formula error when
  that weapon's damage is rolled.
- Equipment Break Gauge (the new per-item one) isn't yet tied to the
  Break/Attack an Object actions from the previous pass — those still
  need a DC entered manually rather than reading an item's own computed
  Break DC automatically.
- **Aeons and summoning** (Rules Cyclopedia: Summon Elemental p.43,
  Summoner p.210-211, Chapter 13 Aeons p.217-235, Companions p.277).
  Run `macros/create-summoner.js` to get the **Summoner** Advanced Class,
  the **Evoker** talent tree, and the 8 **Aeon Idols** (gear). A
  character with the Summoner class, or the Summon Elemental talent, gets
  a **Summoning panel** on the Actions tab:
  - **Summon Aeon** (one button per idol carried): checks silence and the
    one-summon limit, spends an all-out action and 5 x Summoner level MP
    (or nothing with Astral Flow, offered once per day), and enforces
    each Aeon once per day plus Astral Conduit's extra uses (1 at 2nd
    level, +1 every even level). The Aeon is built on the spot as a
    linked "beast" Actor in a **Summons** folder at the summoner's class
    level, and its sheet lands exactly on the book's table for that
    level: HP/MP, all three Defences (and flat-footed Ref), DR,
    Perception/Spellcraft/Unarmed, its attack bonus and damage. It gets
    the Elemental category (can't be knocked prone), the Aeon immunity
    list, its own resistances/weaknesses, speeds, size, and the spells
    and technicks it has at that level, copied from the Items sidebar.
    The player clicks where it appears on the map (see below), and it
    joins combat on the summoner's initiative. Pleiades summons the
    Maiden and the Pythoness as two tokens sharing one HP/MP pool.
  - **Duration**: 5 + Mnd modifier of the summoner's turns, counted down
    at the start of each of the summoner's turns; the Aeon is unsummoned
    when it runs out, at 0 HP, or at the bottom of the Break Gauge.
  - **Ultimate**: an action on the Aeon's sheet. One attack roll (the
    Aeon's printed Attack) against every enemy token within 6 squares
    (or your targets), full damage on a hit and half otherwise (6d6/8d6/
    10d6 + Summoner level by level), applied with DR and affinities, and
    then the Aeon is unsummoned. Betelgeuse's Cesspool applies slowed,
    diseased, blinded (+silenced at 6, +paralysed at 10) and the Death
    Fog poison instead.
  - **Affinity spells**: when an Aeon casts a spell of its school that
    deals its damage type (e.g. Sirius and red fire spells), the damage
    dice roll d8s instead of d6s.
  - **Command** gives the summon its full turn of actions (a primary
    action; secondary with Astral Rush I, minor with Astral Rush II).
    **Unsummon** is a minor action. Daily uses reset on a full 8-hour
    rest, or with the panel's reset link.
  - **Summon Elemental**, **Summon Wild** (Animist) and **Summon
    Darkness** (Occultist) list the matching creatures in the Actors
    sidebar (elementals; beasts, and fae with Fae Touched; undead and
    infernals, 2 levels lower for a non-evil summoner) up to the
    Companions and Summons level limit, cost 2 MP per level, and place
    a copy that is deleted when unsummoned or destroyed. **Call of the
    Wild** (once per encounter) calls three of a beast at least 5 levels
    under the limit (3 with Force of Nature), each its own token with
    +Druid level to attacks, checks, damage and defences and half that
    in DR.
  - **Summon menu**: one window (from the panel or the token HUD's hat
    button) with every summon the character can make, with portraits,
    levels and MP, plus Command and Unsummon. After picking a summon, a
    highlighted footprint follows the mouse: green within 4 squares,
    unoccupied and in line of sight, red otherwise; left-click places
    it, right-click or Esc cancels (nothing is spent until it's
    placed). With **Sequencer** and **JB2A** (the free pack is enough)
    a summoning circle plays there first: conjuration for Aeons and
    elementals, growing plants for Summon Wild, necromancy for Summon
    Darkness, and a puff of smoke when a summon leaves.
- **Beast Shape** (Animist talent; Druid). A Beast Shape panel and menu
  (also the token HUD's paw button) list the learned forms. **Learn a
  form**: target a small or medium beast within 6 squares (tiny/large
  and diminutive/huge with Advolution, fae with Fae Touched) and roll
  Spellcraft against its Will (+5 if higher level); up to 1 + Int
  modifier forms. **Transform** (a primary action, 2 MP per beast level,
  5 + Vit modifier turns): the character's token becomes a copy of the
  beast with the character's HP and MP added on, +1 to defences, skills,
  attacks and damage per level above it; Wild Magick keeps green magick
  and talents, Savage Bite adds a natural attack die, Nature's Blessing
  clears statuses and moves +3 up the Break Gauge. The token keeps its
  place and initiative. **Revert** (a primary action, when the duration
  runs out, or at once when knocked out) takes the gained HP and MP
  away again, leaving the character unconscious at 0 HP. A
  transmutation circle and smoke play with Sequencer and JB2A.
  - Players can summon: creating the summoned Actor and token is relayed
    to the connected GM's client.
  - **Evoker and Conjurer talents**: Guardian Force (+2 Ref within 4
    squares of your elemental or Aeon, applied to attacks against you),
    Focus Mettle and Focus Aggression (menu buttons: a minor action and a
    DC 20 Spellcraft check, once per turn, until your next turn), Astral
    Surge, Life Link and Life Bond (damage that would drop one of you to
    0 HP moves to the other), and Mana Cede (an Aeon short on MP for a
    spell draws the rest from you).
  - **Necromancer**: Living Dead (target a dead creature within 4
    squares: it rises in its square as your undead, immune to dark and
    weak to holy, at full HP and MP), Army of Darkness (a menu checkbox:
    once per encounter, for MP equal to your class level, your hosts —
    zombies up to ghasts and draugr by rank — rise beside the summon,
    each its own token with your class level to attacks, checks, damage
    and defences and half in DR; Command all undead, and Unsummon any
    group), and Soul Hunter (target a living creature just killed: a
    ghost, or a banshee at rank 2, rises in its square for the
    encounter, up to half your class level at once). The hosts are
    copied from the world's Zombie, Skeleton, Ghoul, Draugr, Ghast, Ghost
    and Banshee Actors.
  - **Blood Pact** lets Summon Darkness call infernals 2 levels above
    the limit and costs 1d6 HP at the start of each of your turns while
    one is out (unsummoning it if that drops you to 0 HP); Blood Frenzy
    gives the infernal the HP lost to attacks and checks.
  - **Once per encounter**: Run Wild, Death March, Stampede and Astral
    Surge spend their action and are tracked in the Summon menu (the
    movement and charges themselves are up to the players).
  - Still adjudicated at the table: Ferocious Guardian, Condemn,
    Massacre, Eternal Servitude, Triumph of Death, Pestilence, Outbreak,
    the Summoner's Lathi and High Summoner's Vestments, and Aeon traits
    like Pharyngeal Jaw, Earth Shield, Arcane Supremacy and Dragonphase
    (each Aeon's sheet lists these as reference cards).
- **Bulk & Encumbrance, and Bags as real containers** (Chapter 10). Every
  physical item (weapon, armour, gear, instrument, accessory, prosthetic,
  ammunition, material, bag) now has its own per-unit Bulk stat; a
  stack's contribution is Bulk × Quantity. The Main tab shows an
  actor's total carried Bulk against the book's formula (max 5 + Str
  score, Overencumbered above 10 + Str score — the Overencumbered
  state is flagged on the sheet, but this build doesn't yet auto-apply
  its flat-footed/speed-0 penalty; that's still a manual table call).
  **Bags** are a new Item type with their own Bulk capacity: drag any
  item onto a bag's own sheet, or use the new "→ Bag" dropdown on an
  item's row in Weapons/Armour/Gear/Instruments/Accessories/
  Prosthetics/Ammunition/Resources, to store it inside — refused with a
  warning if it wouldn't fit the bag's remaining capacity. A stored
  item is hidden from its normal section and listed nested under its
  bag instead (with a one-click "take out"). Each Bag has its own
  **Magic toggle** (on by default, a small wand icon marks a Magic bag
  in the Bags list): on, its contents **don't count against its
  carrier's own Bulk total at all** — this build's reinterpretation of
  the book's magic bags/pouches (written there as a flat +5/+10 to your
  own max Bulk) as real containers, so "pull an item out of your bag"
  is a meaningful action rather than just bookkeeping; off, it's an
  ordinary sack — it still has its own capacity for what fits inside,
  but stored items keep counting toward the carrier's Bulk normally, so
  a GM can decide per-bag whether that "doesn't weigh you down" effect
  is reserved for actual magic items or not. Bags can't be nested
  inside other bags. Convention for Bulk values: the book's "Light bulk
  (1/10)" items (potions, scrolls, prosthetics, accessories, etc.) use
  0.1; ammunition's "every 10 units... weighs 1/10 bulk" is 0.01 per
  single unit. The "Materials" section is renamed **"Resources"** — Materials (the
  Chapter 10 socketing system) live there today, with room for other
  resource-type items in a future pass.
- **Inventory Dividers** — the Inventory tab now has two fixed tabs above
  the item sections: **Personal** (everything from before this pass
  lives here by default, and it's the only one that counts toward your
  carried Bulk or can be equipped) and **Off Person** (not on your
  character — exempt from Bulk, and nothing filed there can be
  equipped; its equip toggles are hidden, and the equip action itself
  refuses with a warning as a backstop). The Off Person tab shows a
  flat, type-agnostic list — its own general/unsorted bucket first,
  then any number of player-created **dividers** underneath, each its
  own block separated by a horizontal rule, with a pencil icon to
  rename it (via a small dialog prompt) and a × to delete it (its
  contents fall back to Off Person's general bucket, nothing is lost).
  Click **+ Add Divider** (at the bottom of the Off Person tab) to
  create another one (e.g. "Camp", "Party Cart", "Bank Vault"). Every
  item row across Weapons/Armour/Gear/Instruments/Accessories/
  Prosthetics/Ammunition/Resources, and every Bag, has a second
  "→ divider" dropdown next to the existing "→ Bag" one, offering
  Personal, Off Person, and each of its sub-groupings, so an item can
  be filed anywhere independent of which bag (if any) it's in. A bag's
  own divider always wins for anything stored inside it — an item's own
  divider is only used once it's taken back out. Equipping an item and
  then moving it to a bag now correctly unequips it first (previously a
  bug let an equipped item sit "equipped" inside a bag). Every physical
  item row (and bag) is now a real drag source: with the Inventory tab
  open, **switch to Personal or Off Person and drag the item in from
  anywhere on the sheet** to file it under whichever of those two is
  currently showing — no need to land precisely on the tab itself, the
  whole sheet counts while that tab is open. It can't target one
  specific sub-divider this way yet, so use the "→ divider" dropdown
  afterward for that. Dragging an Item onto the sheet from a compendium
  or the Items sidebar still lands it in whichever top-level tab is
  currently open, same as before.
- **Trading items between characters** — drag an item from one
  character sheet and drop it onto a *different* character's sheet
  (both need to be open, and you need permission to edit both — same
  as any other cross-actor drop) to give it to them: after a "Give
  {item} from {A} to {B}?" confirmation, it's removed from the giving
  character and a fresh copy is created on the receiving one (landing
  in whichever of their Personal/Off Person tabs was open when it
  landed). This replaces Foundry's default behaviour of just leaving a
  duplicate behind on the giving character. Trading the whole stack at
  once is all this pass supports — splitting off part
  of a stacked Quantity isn't available yet. If the drop doesn't go
  through, it's almost always a permissions issue (you need edit access
  to both characters) rather than a bug — you'll get a notification
  either way.
- **Roll Options dialog** (Rules Cyclopedia: Spells in Melee p.140,
  Performing in Melee p.156, Threatened Area p.162, Reach and Shooting
  into Melee p.171, Grabbed under the Grab action p.161). Weapon attacks,
  natural attacks, spell casts, and performances now open a small
  dialog before rolling, with:
  - a **situational modifier** for anything the GM calls for (cover,
    flanking, a spell's effect), shown on the chat card;
  - **Cast / Perform defensively**, with the number of **threatening
    creatures counted from the scene**: every active enemy (Friendly vs
    Hostile disposition; Neutral and hidden tokens never count) that is
    wielding an equipped melee weapon, has a natural attack, or has
    Brawler I, and whose reach covers your token. Reach is 1, or the
    "reach N" written on an equipped melee weapon, or the creature's own
    footprint for larger creatures (a 2x2 creature has reach 2). The
    count is editable. The penalty is -5 per threatener for Spellcraft,
    and -5 (Instrument) or -2 (Dance/Oratory) for Perform. A threatener
    with **Disruptive** raises its own share to -10 (or -5), and the
    caster's **Combat Casting** turns the total into a single penalty
    (the worst one any one threatener imposes). The option is pre-checked
    whenever something threatens you; leaving it unchecked posts a
    "provokes a counterattack" reminder naming the threateners instead.
    **Grabbed** creatures can't pick it (Chapter 10).
  - **Shooting into melee** (ranged weapons only), pre-checked when one
    of your allies is standing next to your target. Precise Shot still
    removes the penalty.

  The dialog opens before any action or Mana is spent, so cancelling
  costs nothing. **Shift-click** a roll button to skip it and roll with
  the defaults it would have shown, or turn it off per player under
  Configure Settings > "Roll Options Dialog". With no token on the
  scene, the sheet's manual "Enemies Threatening Me" count and the
  Casting/Performing Defensively and Ranged Into Melee toggles are used
  as the defaults instead.

- **Death, the Hero Point save, and Injury & Dismemberment** (Chapter
  10, p.164/170). When a hit beats a character's Break Threshold while
  they're at or reduced to 0 HP, a "Death's Door" card is posted to chat.
  Its owner (or the GM) picks **Spend Hero Point** (only offered while
  one is left today) or **Accept Death**. Spending one drops the
  character to 0 HP at the bottom of the Break Gauge, Unconscious and
  Prone, then rolls a d% on the Injury & Dismemberment chart. Only the
  most severe row the roll qualifies for is applied, as an Active
  Effect on the Effects tab:
  - **Injury**: one persistent Break Gauge step; recovery can't climb
    past it until the effect is deleted (intensive care).
  - **Severed Leg**: -5 on Agi checks and Agi skills, speed and max
    Bulk halved (cannot charge is a reminder).
  - **Severed Arm**: -5 on Str and Agi checks and skills, 2-handed
    weapon attacks are refused, reloading takes one action step longer.
  Disabling an injury effect (e.g. for a prosthesis) suspends it.
  Accepting death applies the Defeated status and marks the combatant
  defeated. Nothing is killed without a click. The 10-turn Vit check to
  regain consciousness is still manual.

- **Optional Rules** (Chapter 17, p.362-375). Each is a world setting in
  System Settings, off by default. Turning one off keeps everything on
  the sheets; it just stops applying.
  - **Aetheryte Shards**: shard Gear items get an **Infuse** button that
    rolls Alchemy against the shard's DC and uses the shard up. On a
    success, a Stellar shard sets a weapon's attack bonus or an
    instrument's Perform bonus, a Solar shard sets a weapon's damage
    bonus (the higher of the shard and a Material's bonus applies), and a
    Lunar shard adds +2 DR to armour in its DR bracket, never past Light
    12 / Heavy 15 / Mystic 10. Equipment sheets show the infusion levels
    for manual edits. A staff's Spellcraft bonus isn't modelled, so
    Stellar shards there stay manual.
  - **Last Resorts**: relic Gear items get a **Study** button. It checks
    level (5th/10th/15th for 1/2/3 known), asks to confirm if the
    character has no talent in the relic's tree, offers to replace one
    at the limit, and copies the Last Resort onto the sheet. Last Resorts
    are listed on the Technicks tab. **Use** enforces once per day (reset
    by a full day's rest or the reset button) and 1/4 HP or less (with a
    confirm to override, e.g. for Phenomena), spends the action, and
    rolls damage for the character's level, including the "2 dice per
    explosion" ones. Other effects are in the description.
  - **Zodiac System**: a Star Sign slot on character and NPC sheets. The
    sign's three skills get +2. Attacks, spells and performances against
    a single targeted token with a compatible or incompatible sign roll
    twice and keep the higher or lower result (ally vs enemy by token
    disposition), noted on the chat card. NPC attitudes are left to the
    GM.

- **Afflictions** (Chapter 15, p.249-255). Lichdom, Lycanthropy and
  Vampyrism are an Affliction item, one per actor, in a slot on
  character and NPC sheets. It adds its attribute bonuses (raising the
  racial caps by the same amount) and, for liches and vampyres, natural
  DR from the Beast table by character level. Immunities, weaknesses
  and immunity to both curses come from the item's Active Effects.
  Manifestations, aspects and gifts are Talents in the Lichdom,
  Lycanthropy and Vampyrism trees, so the Chapter 17 relics for those
  trees pass their talent check. Transformation, Drain Blood,
  Transpiritation and the like are in the descriptions, not automated.

- **Traps and Hazards** (Chapter 14, p.242-245). Traps and hazards are
  Gear items with a **Trigger** button. It rolls the attack against
  each targeted token's Defence (or hits automatically), rolls damage
  once with the right exploding-dice rule, and applies full damage, or
  half on a miss where the book says so. The dialog takes an extra
  attack bonus (consecutive turns in a hazard, a flat-footed target)
  and lets you change the damage (falling distance). Secondary effects
  are listed on the chat card for the GM to apply.

- **NPC Codex and the rest of the Bestiary** (Chapters 15-16). Two
  macros add the 34 NPC Codex characters and the 33 v.04 creatures the
  original bestiary macro didn't have. Both call
  `game.lastArc.createStatBlockActors`, which matches each actor's race,
  affliction, technicks, talents, class features, gear, spells and
  performances by name against the world's Items (skipping, never
  inventing, anything missing), then calibrates HP, MP, Defences, Break
  Threshold, DR, skills, weapon damage and natural attacks to the
  printed stat block. Creature abilities are reference Action items in
  rules shorthand; descriptions and flavour text aren't included.

- **Skill fields** (Chapter 5). Lore and Perform are "a number of
  separate skills": under each, **Add field** adds one of the book's
  fields (Arcane, Mystic, Occult, Social, Terrestrial; Dance,
  Instrument, Oratory) or a custom one. Each field has its own Trained
  box, misc and roll button; it starts from the base skill's untrained
  total, so general Lore/Perform bonuses still apply. Performances roll
  the actor's Perform field for their method when there is one.

- **Gear rules** (Chapter 7). Conditional equipment bonuses live in
  each item's `system.gearRules` list (editable as JSON on the item
  sheet) and are applied by the roll code: crit/combo range,
  Spellcraft and damage by school, MP cost, Defences against spells or
  poison, extra dice at full or 1/4 HP, DR at 1/4 HP or against ranged
  weapons, cursed weapons' fewer dice, Golden Axe's extra dice,
  weapons that hamper Block, breaking on a natural 1, poison strength,
  defensive Perform penalties and the hook prosthetic. Situational ones
  (outdoors, against beasts, feinting, gathering) are offered as
  checkboxes on the roll. 119 items carry rules; see
  `module/helpers/gear-rules.mjs`. Rules tied to an action are applied
  by that action: mounted charges (Ascalon, Knight's Lance, Longinus),
  Cleave (Ragnarok), Volley and Rapid Shot (Dwarven Crossbow, Pinaka),
  fighting defensively (War-Door), reach weapons against adjacent
  targets (Brandestoc), Unseat (Halberd, Ecranche), Parry (Main-Gauche,
  Sword Breaker), Shield Bash (Ogre Shield, Orcish Madu, Spiked Pavis,
  Daemon Shield), Appleshot's stacking crit range, Failnaught with
  Light Arrows, Twin-Shot's two rolls, Sarnga while aiming, Poisoned
  Arrows' poison bonus, Scout's Bow on a Snipe Stealth check, Shielded
  Armour and the Daemon Shield's curse on incoming damage, the
  Bloodstring Lyre, Mirror Shield and Mirror Mail against spells, the
  Empyrean Sceptre on healing white magick, and every weapon "treated
  as holy/dark/fire... against targets immune, resistant, or weak" to
  that type (or drenched/oiled). Slayer weapons treat their creature
  category (dragons, undead, beasts... from the creature's category
  item) or anything with a fly speed as weak to their damage.

- **Block, Parry and shields.** A successful Block or Parry undoes the
  damage the blocked attack dealt (it's rolled when the attack hits).
  Shields add their own effects: rerolls on a failed block (Aspis while
  fighting defensively, Heater Shield once per encounter, the elemental
  shields and Svalinn, Pridwen and the Daemon Shield against their
  damage types, and the Ogre Shield on natural 1s), no added penalty (
  Duelling Buckler on 19-20, Ecranche on a mounted charge), and effects
  on the attacker (Bone Shield's 60% Break Gauge step, the Daemon
  Shield's half damage back). At the start of each turn Pridwen grants
  10 temporary HP and the Bone Shield's curse may cost the turn. Using
  the Fight Defensively action gives +5 Ref (+10 trained in Acrobatics)
  until your next turn. Healing spells whose result moves the target up
  the Break Gauge now move it.

- **Attack options** (Chapters 6 and 10). The weapon attack's Roll
  Options dialog offers the choices the actor can make: Charging (+2,
  +4 with Powerful Charge; -2 Ref until your next turn; can't combo;
  with the sheet's Mounted toggle, the Mounted Charge talent's +1 die
  and mounted-charge weapons apply), Fighting defensively (-5 to hit,
  +2 Ref, +5 if trained in Acrobatics), Cleave, Rapid Shot and Volley
  when the actor has them, and Counterattack for Unseat with a
  polearm. Cleave and Volley roll once against every selected target;
  Rapid Shot and Volley use 2 and 5 ammunition. Swords and knives get
  a Parry button for characters with the Parry class feature, and
  shields a Shield Bash button for characters with the Shield Bash
  technick; both react to the attack that last targeted the character,
  the same way Block does.

- **Technicks on the attack** (Chapter 6). The same dialog offers the
  technicks the actor has: Rapid Strike (-2, or -5 under 13 Agi, for +1
  die), Power Attack (spends two minor actions the first time each turn
  for +1 die on melee attacks until the end of the turn), Mighty Strikes
  (a number: that penalty to melee attacks for the same damage, double
  with a two-handed weapon, until your next turn), Lunge (-2 Ref until
  your next turn), Whirlwind Attack (Cleave against every creature
  adjacent, or 2 squares away with a reach weapon, picked from the
  map), Aiming (Deadly Aim +1 die unless using Rapid Shot; Focused Shot
  offers a reroll on a miss), and Barrage with Volley (+2 dice, can
  crit). Mighty Charge checks a mounted charge against the Break
  Threshold before DR.

### Not yet built (candidates for the next pass)

- "Can't fight, cast, or perform defensively while Grabbed" isn't
  enforced — there's no action-blocking hook in this system, so a
  Grabbed character can still technically use any action; this is a
  manual table reminder for now. Fall Prone is also still reference-only
  (self-targeted, no roll/target to hook the automatic status-application
  onto) — toggle Prone on your own token via the Token HUD after using it.
- The various conditions spells can inflict (blinded, silenced,
  petrified, etc.) aren't modelled — only Grabbed/Prone are.
- Counterattack and Activate Trap remain reference-card-only, since they
  trigger off a *different* creature's action rather than a single roll.
- There's no "object" entity in Foundry to attack automatically — Attack
  an Object still needs its Ref Defence entered manually (reference table
  in the action's description), same as Break an Object's DC.
- The counterattack a non-defensive cast or performance provokes is a
  chat reminder only; the threateners still roll it by hand. Artillery
  attacks keep their own dialog and don't get the situational modifier
  field yet.
- Area-of-effect targeting (cones/circles/lines) isn't built — spells
  marked "area effect" or "cone" above still need you to target/apply
  each affected creature by hand. Scoped for a future pass: auto-target
  every token inside a placed template, with the template placed after
  a successful Spellcraft check.
- Performances (Bard, Chapter 9) and Technicks beyond a basic item type.
- Compendium packs for equipment, technicks, and a bestiary (spells now
  have their own — see above — but these others don't yet).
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

## Compendium packs

The system declares 11 compendium packs, grouped in the Compendium
sidebar under **Last Arc: Rules** (Races & Sizes; Classes, Features &
Talents; Technicks & Actions; Spells & Performances; Equipment; Optional
Rules) and **Last Arc: Gamemaster** (Bestiary; NPC Codex; Vehicles;
Afflictions, Traps & Hazards; Bestiary Building Blocks). Once built, a
GM drags content straight in, with no macros to run.

The packs are filled from the content macros with
`macros/build-compendiums.js`: in a scratch world, run the content
macros (the order is in that file's header), then run it. It empties
each pack and copies the matching world folders in, keeping folder
structure and IDs. It also points each class's Class Feature links (and
each feature's granted Technicks) at the compendium copies, so a class
dragged from the pack into any world shows its features; the system loads
the Classes pack when a world uses it. With the system folder linked to
this repository, the packs land in `packs/`; close Foundry, then commit
them. The individual macros still work on their own for adding content
straight to a world.

**Nonheroic class** (Chapter 15, p.249). Character and NPC sheets have an
**Add Nonheroic Class** button on the Classes tab, and
`create-starter-classes.js` also makes a world/compendium Nonheroic class.
It's 3 + Vit HP a level, no MP, d10 initiative, trained in 4 + Int, with
a Starting Technicks choice. A class item's **Nonheroic** box (Numbers
tab) keeps its levels out of Defences, and a character whose levels are
all nonheroic gets no hero points. Talents and the single attribute
increase every 4th level are left to the GM.

**Advanced Class requirements** count the character's levels in their
other classes (the level needed to enter), and a required skill like
`lore` is met by any trained Lore field; `lore (occult)` asks for that
field.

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
macros/create-bestiary-items.js  Paste into a Foundry Macro to bulk-create the Chapter 16 Bestiary item library (Temperaments, Creature Categories, Additional Traits, Natural Attacks, Natural Armour), nested under a Bestiary folder
macros/create-summoner.js  Paste into a Foundry Macro to create the Summoner Advanced Class, the Evoker talent tree, and the 8 Aeon Idols
macros/create-advanced-classes.js  Paste into a Foundry Macro to create the other 17 Rules Cyclopedia Advanced Classes (Chapter 12) with their class features and talent trees
macros/create-size-items.js  Paste into a Foundry Macro to bulk-create the 9 Chapter 10 Size items (Fine through Colossal), filed into a Sizes folder
macros/create-races.js  Paste into a Foundry Macro to bulk-create the 15 Chapter 2 Race items (Rules Cyclopedia v.04), with flat racial Defence/Stealth bonuses as Active Effects, filed into a Races folder
macros/create-aetheryte-shards.js  Paste into a Foundry Macro to bulk-create the 15 Chapter 17 Aetheryte Shards (Stellar/Solar/Lunar, five tiers each), filed into an Aetheryte Shards folder
macros/create-last-resorts.js  Paste into a Foundry Macro to bulk-create the 52 Chapter 17 Last Resorts and the 52 Relics that teach them, filed into a Last Resorts folder
macros/create-zodiac.js  Paste into a Foundry Macro to bulk-create the 13 Chapter 17 Star Signs (the 1d12 chart plus Ophiuchus), filed into a Zodiac folder
macros/create-afflictions.js  Paste into a Foundry Macro to bulk-create the 3 Chapter 15 Afflictions, their 12 talents, and the Dark Reliquary, filed into an Afflictions folder
macros/update-equipment-bonuses.js  For worlds that already ran create-equipment.js: sets every weapon's Atk Bonus and every shield's block bonus from the Chapter 7 tables, sets every item's gear rules, and adds the flat equipment bonuses (Blessed Ankh, Black Garb, Mage's Habit, etc.) as Active Effects that apply while equipped
macros/build-compendiums.js  Maintainer tool: copies the content the other macros create in a world into this system's compendium packs, keeping folders and IDs
macros/create-npc-codex.js  Paste into a Foundry Macro to create the 34 Chapter 15 NPC Codex characters as NPC actors, calibrated to their printed stat blocks, in an NPC Codex folder (run the other content macros first)
macros/create-bestiary-v04.js  Paste into a Foundry Macro to create the 33 v.04 Bestiary creatures missing from create-bestiary-actors.js, calibrated to their printed stat blocks, in the Bestiary folders
macros/create-traps-hazards.js  Paste into a Foundry Macro to bulk-create the 15 Chapter 14 example traps and the natural hazards (heat, cold, fire, smoke, storms, falling), filed into a Traps and Hazards folder
```

## Extending this system

The data model and config are intentionally centralized in
`module/helpers/config.mjs` — add new skills, classes, or races there first,
then wire up any new fields in the corresponding `module/data/*.mjs` schema
and template.

## Technical notes

**Item-to-item drag-and-drop (the Material Socket):** unlike `ActorSheetV2`,
which gets automatic drag-and-drop handling for free, `ItemSheetV2` has
*no* automatic drop support — dropping a Material item onto another
item's own sheet required manually wiring up Foundry's `DragDrop`
controller class (`foundry.applications.ux.DragDrop`), bound in
`_onRender`, with the drop payload read via
`foundry.applications.ux.TextEditor.implementation.getDragEventData()`
and resolved to a real Item via `Item.implementation.fromDropData()`.
See `LastArcItemSheet` in `module/sheets/item-sheet.mjs` if extending
this pattern elsewhere.

**`CONFIG.statusEffects` shape differs between v13 and v14:** it's an
array in v13, but an object keyed by status id in v14. The
`registerStatusEffect` helper in the system's main entry point handles
both shapes, so Grabbed/Prone register correctly either way —
worth knowing if you add more status effects later.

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

**Scroll position on re-render:** both sheets declare `scrollable: [".sheet-body"]`
on their `PARTS` entry, which tells ApplicationV2 to preserve that
element's scroll offset across the re-renders that happen on every field
save. Without this, editing a field mid-scroll snaps the sheet back to
the top every time.

**Spell effect tiers are capped at 4** (`tier1`-`tier4` fixed fields
rather than a true dynamic array), which was enough to model every
multi-tier spell found while researching Chapter 8 (including Black
Hole's 4-tier DC 20/25/30 progression). If a spell genuinely needs more
than 4, either consolidate tiers or fold the extra nuance into the
Special text field; converting to a dynamic array (with its own add/
remove-row UI) is the natural upgrade path if 4 turns out to be too few
in practice.
