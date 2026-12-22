# AGENTS.md

Guidance for AI coding agents and LLM reviewers working on this repository.
Read this before changing or reviewing code. `README.md` is the player-facing
feature list and "Known Limitations"; this file is about how the code works and
what the project expects.

## What this is

An unofficial, fan-made **Foundry VTT v14 game system** for *Last Arc: Tactics
Analogue* (a JRPG-inspired d20 tabletop RPG by Old World Studios). The goal is
to automate as much of the rulebook as possible so new players can enjoy the
game without memorising rules.

- Foundry **v14 only** (`system.json` compatibility min/verified/max = 14).
  Use v14 APIs: `foundry.abstract.TypeDataModel` data models, ApplicationV2
  sheets/apps, Region behaviors. Don't add v12/v13 fallbacks.
- Plain ES modules (`.mjs`), no build step, no bundler, no npm dependencies.
  Foundry loads `module/last-arc-tactics-analogue.mjs` directly.
- Optional integration: Item Piles (`module/helpers/item-piles-integration.mjs`).

## Rules source of truth

- The rulebook is **not** in the repo, on purpose. Never paste rulebook text
  (descriptions, flavour, tables copied verbatim) into code, comments, lang
  strings or packs. Short names, numbers and paraphrased mechanics are fine.
- The authoritative book is the **Last Arc: Tactics Analogue Rules Cyclopedia**.
  An older "Demo Version" PDF is superseded; if a code comment's page cite
  disagrees with the Cyclopedia, the Cyclopedia wins.
- Cite rules in comments by chapter and/or Cyclopedia page, e.g.
  `// Cast defensively: -5 Spellcraft per threatening creature (p.140).`
- Ambiguous rules have been ruled on by the maintainer. Known rulings:
  - Injury & Dismemberment d% chart: apply **only the single most severe**
    result the roll qualifies for, not every row.
  - Disruptive belongs to the *threatener* (raises its own penalty share), not
    the caster. Combat Casting = one penalty, taken as the worst single threatener.
  - Grabbed creatures cannot fight, cast or perform defensively.
  - Shooting into melee: -5 if the target is adjacent to one of the shooter's
    allies; Precise Shot removes it.
- If you are reviewing and believe a mechanic is wrong but can't see the book,
  say so as a question with the reasoning, rather than "fixing" it.

## Layout

| Path | What lives there |
| --- | --- |
| `system.json` | Manifest: document types, packs, compatibility. |
| `module/last-arc-tactics-analogue.mjs` | Entry point. `init`/`ready` hooks, CONFIG wiring, settings, combat hooks (`updateCombat` turn start/end), and the `game.lastArc` API object. |
| `module/data/` | `TypeDataModel` schemas, one per Actor/Item type (`actor-*.mjs`, `item-*.mjs`). Derived data (`prepareDerivedData`) lives here. |
| `module/documents/` | Document subclasses: `actor.mjs` (damage/healing, GM relay), `item.mjs`, `combat.mjs` (initiative, lowest acts first), `token.mjs`, `active-effect.mjs`. |
| `module/dice/` | Rolling: `core.mjs`, `attacks.mjs`, `damage.mjs`, `defence.mjs`, `spells.mjs`, `abilities.mjs`, `actions.mjs`, `poison.mjs`. `module/dice.mjs` re-exports. |
| `module/sheets/` | ApplicationV2 actor and item sheets. |
| `module/apps/` | Dialogs/menus: Roll Options dialog, summon menu, shape menu, currency settings. |
| `module/helpers/` | One file per rules subsystem (counterattacks, threat, cover-range, injuries, hero-points, riding, pets, spell-conditions, talents, etc.). `config.mjs` holds game constants (`LAST_ARC`). |
| `templates/` | Handlebars (`.hbs`) for sheets, partials and apps. |
| `lang/en.json` | All UI strings under the `LASTARC` namespace. |
| `css/last-arc.css` | Single stylesheet. |
| `macros/` | Script macros that **generate content** (classes, talents, spells, bestiary...) in a world, plus `build-compendiums.js` and `run-all-content-macros.js`. |
| `packs/` | Built LevelDB compendiums. Binary; never hand-edit. |
| `assets/` | Icons (game-icons.net, CC BY 3.0; credit new ones in `CREDITS.md`). |

## Conventions

- **Look up items by key, not name.** Talents, technicks, class features,
  classes and actions carry a stable key in
  `flags.last-arc-tactics-analogue.key`. Use the helpers in
  `module/helpers/item-keys.mjs` (`isNamed`, `itemsNamed`, `hasItemNamed`,
  `slugKey`) with the book name, e.g. `isNamed(item, "Rapid Counter")`. Never
  compare `item.name ===` directly; renamed or homebrew items rely on keys.
- **Players acting on creatures they don't own** go through the GM relay.
  Actor methods allowed over the relay are listed in `RELAYED_ACTOR_METHODS`
  in `module/documents/actor.mjs`; generic ops use `runAsGM` in
  `module/helpers/summoning.mjs` (system socket). Add a method to the
  allow-list rather than updating unowned documents from a player client.
- **Optional rules** are world settings; gate them with
  `optionalRuleEnabled("<key>")` from `module/helpers/optional-rules.mjs`.
- **Strings** go in `lang/en.json` under `LASTARC.*` and are read with
  `game.i18n.localize`/`format`. Several PRs are often open at once, so add
  new keys in a spot unlikely to collide (e.g. near related keys, not at the
  end of the file).
- **Constants** go in `LAST_ARC` (`module/helpers/config.mjs`), not inline magic numbers scattered across files.
- **New subsystems** get their own file in `module/helpers/` and are wired from
  the entry point or the relevant dice/document module. Keep the entry point a
  wiring file.
- Status conditions are Foundry status effects; timed effects tick from the
  `updateCombat` hooks in the entry point. Turn-start/end logic belongs there,
  not in sheet code.
- Comments explain the *rule* being implemented and why, with a page cite.
- When automation can't fully apply a rule, post a chat note for the GM and
  add the gap to README "Known Limitations".

## Content and compendiums

- Game content (classes, talents, spells, bestiary, gear) is authored in
  `macros/create-*.js`, not in `packs/`. To refresh packs: run
  `macros/run-all-content-macros.js` in a scratch world (optionally with
  `RUN_BUILD_COMPENDIUMS = true`), or run the content macros then
  `macros/build-compendiums.js`, close Foundry, and commit `packs/`.
- A change to content therefore usually touches a macro **and** needs the
  packs rebuilt by the maintainer in Foundry. Agents can't rebuild packs; say
  so in the PR.
- `packs/**` is marked binary in `.gitattributes`; Foundry's LOCK/LOG files are
  gitignored.

## Testing and verification

- There are **no automated tests, linter or CI**. Verification is done by the
  maintainer in a live Foundry v14 world.
- At minimum, make sure every changed `.mjs` parses:
  `node --check path/to/file.mjs` (works for ES modules with Node 20+), and that
  `lang/en.json` and `system.json` are valid JSON.
- Check imports/exports by hand: a missing named export breaks the whole
  system at load.
- In PRs, give a short "How to verify in Foundry" list (which actor, which
  button, what should appear in chat).

## Git and PRs

- Branch off `main`; one feature or fix batch per PR. Small, focused commits.
- Don't reformat unrelated code; diffs should be reviewable.
- Update `README.md` (features list and Known Limitations) when behaviour
  players see changes.
- Don't commit rulebook PDFs or extracted text.

## Reviewing (for outside LLM reviewers)

Useful things to check:

1. Rule accuracy against the Cyclopedia and the rulings above; flag guesses.
2. Item lookups by name instead of key.
3. Player-client code that updates documents it may not own (should relay via GM).
4. Hooks that run on every client and double-apply effects (most turn logic
   should run only on the active GM: `game.user.isActiveGM`).
5. Missing `await` on document updates or rolls; race conditions in combat hooks.
6. Strings hard-coded in templates/JS instead of `lang/en.json`.
7. Foundry API misuse for v14 (deprecated v1 Application APIs, old `data.data` paths).
8. README Known Limitations still accurate after the change.

Report findings with file path and line, severity, and a suggested fix.
