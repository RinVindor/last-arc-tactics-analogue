/**
 * Last Arc: Tactics Analogue — Afflictions (Rules Cyclopedia, Chapter 15)
 * -------------------------------------------------
 * Creates the three afflictions from p.249-255 — Lichdom, Lycanthropy
 * and Vampyrism — in an "Afflictions" folder:
 *  - one "affliction" item each, to drop on a character or NPC sheet's
 *    Affliction slot (Main > Core tab). Its attribute adjustments are
 *    applied and raise the racial caps; natural DR by character level is
 *    switched on for liches and vampyres; immunities and weaknesses are
 *    transferred Active Effects on the item.
 *  - the manifestations, aspects and gifts as Talent items in the
 *    Lichdom, Lycanthropy and Vampyrism trees ("selected in place of
 *    class talents"), plus the Archlich, Pack Alpha and Vampyre Lord
 *    forms gained by taking all three.
 *  - the Dark Reliquary, as a Gear item.
 *
 * Damage types use this system's names: cold is Ice, holy is Light.
 * Immunities this system doesn't track as a checkbox (fear effects,
 * death effects, stun) are listed in each description.
 *
 * Werewolves only gain natural DR in werewolf form, so the Lycanthropy
 * item leaves it off; tick "Natural DR" on the item while transformed.
 *
 * Safe to re-run: items are matched by name and type and skipped if present.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

const OVERRIDE = 5; // CONST.ACTIVE_EFFECT_MODES.OVERRIDE

const AFFLICTIONS = [
  {
    name: "Lichdom",
    adjustments: { int: 2, mnd: 2, chr: 2 },
    naturalDR: true,
    immune: ["ice", "dark"],
    weak: ["light"],
    statuses: ["diseased", "petrified", "poison", "asleep", "zombified", "cursedLycanthropy", "cursedVampyrism"],
    description: [
      "<p>A dark power the most malevolent necromancers seek willingly, binding their soul to a reliquary in pursuit of immortality. Liches are among the most feared undead in the world. <em>Not contagious.</em></p>",
      "<p><strong>The Ritual:</strong> the necromancer needs a ritual circle, a Dark Reliquary of their own making (imbued with the Seal of Anima), a death mantle, and a necromancer's athame. They make a Spellcraft check: DC 25 gives a 25% chance of success, DC 30 50%, DC 35 75%, DC 40 99% (roll d% equal or under). Missing DC 25, or rolling over the chance, means the ritual fails and the necromancer dies.</p>",
      "<ul>",
      "<li><strong>Attributes:</strong> +2 Int, Mnd and Chr, raising the racial caps.</li>",
      "<li><strong>Transpiritation:</strong> when destroyed, after 24 hours the lich may possess a non-afflicted humanoid corpse within 12 squares of its reliquary, taking the corpse's Str, Agi, Vit and racial traits, healing 1/4 max HP and moving +3 steps on the Break Gauge. A lich that had Versatile or Skilled loses a technick or trained skill of its choice (not a prerequisite). It may wait in the reliquary indefinitely. Each manifestation cuts the wait by 8 hours.</li>",
      "<li><strong>Immunities:</strong> cold, dark, disease, fear effects, petrify, poison, sleep, zombify, and the curses of lycanthropy and vampyrism. Natural DR, using character level as beast level.</li>",
      "<li><strong>Weaknesses:</strong> weak to holy damage. Treated as undead for abilities and effects.</li>",
      "</ul>",
      "<p><em>Rules Cyclopedia, Lichdom (p.250-251).</em></p>"
    ].join("")
  },
  {
    name: "Lycanthropy",
    adjustments: { str: 2, vit: 2, mnd: 2 },
    naturalDR: false,
    immune: [],
    weak: [],
    statuses: ["cursedLycanthropy", "cursedVampyrism"],
    description: [
      "<p>A curse that ravages the body and instils a feral instinct, forcing its victims into werewolf form under the full moon. Many succumb to the hunt; a rare few tame the beast within.</p>",
      "<ul>",
      "<li><strong>Attributes:</strong> +2 Str, Vit and Mnd, raising the racial caps.</li>",
      "<li><strong>Call of the Moon:</strong> on full-moon nights there's a 75% chance (d%) of transforming and losing control until morning, dropping held items and bursting out of clothes and armour (not destroyed). In werewolf form: natural DR (character level as beast level), a bite and two claws dealing damage as a creature one size larger, and pounce (all natural attacks at the end of a charge). No Int-based skill or ability checks while transformed.</li>",
      "<li><strong>Twin Moons:</strong> the greater moon is full for 3 nights every 28 days, the lesser for 1 night every 17 days. Every 476 days they align in the Red Eclipse, when no werewolf can resist the call.</li>",
      "<li><strong>Accursed Bite:</strong> a bite that beats both Ref and Fort Defence gives a 25% chance (d%) of the curse of lycanthropy, +25% per werewolf aspect. If not removed before the next full moon, the curse becomes the affliction, and the creature becomes immune to both curses.</li>",
      "<li><strong>Pack Mentality:</strong> wolves, dire wolves, wargs, werewolves and other lupine creatures won't attack unless provoked. +5 to Persuasion to improve their attitude.</li>",
      "<li><strong>Predatory Senses:</strong> low-light vision and scent in both forms; dark vision instead if you already had low-light vision.</li>",
      "</ul>",
      "<p>Natural DR is off on this item because it only applies in werewolf form; tick it while transformed.</p>",
      "<p><em>Rules Cyclopedia, Lycanthropy (p.252-253).</em></p>"
    ].join("")
  },
  {
    name: "Vampyrism",
    adjustments: { str: 2, agi: 2, vit: 2, int: 2, mnd: 2, chr: 2 },
    naturalDR: true,
    immune: ["ice", "dark"],
    weak: ["light", "fire"],
    statuses: ["confused", "diseased", "paralysed", "poison", "toad", "zombified", "cursedLycanthropy", "cursedVampyrism"],
    description: [
      "<p>An affliction of body and soul that condemns its bearers to an eternity sustained by the blood of the living. Most see it as a curse; a twisted few see it as a gift, though its powers always carry a price.</p>",
      "<ul>",
      "<li><strong>Attributes:</strong> +2 to every attribute, raising the racial caps.</li>",
      "<li><strong>Senses:</strong> dark vision.</li>",
      "<li><strong>Create Spawn:</strong> a vampyre that drives a living humanoid to the bottom of the Break Gauge with Drain Blood may give it their own blood. The victim doesn't die but gains the curse of vampyrism and transforms over three days; if not removed, it becomes the affliction and immunity to both curses. Spawn obey their master until released or the master is destroyed. One spawn at a time; spawn can't make spawn. Summon Darkness can call a spawn. Spawn follow companion rules.</li>",
      "<li><strong>Drain Blood:</strong> all-out action against a helpless living creature in an adjacent square: it moves -1 persistent step on the Break Gauge, and you heal HP equal to its Vit score and move +1 step. Usable at once on a creature you've pinned if you have the Pin technick. A creature driven to the bottom this way dies. The persistent steps only clear after eight hours of rest.</li>",
      "<li><strong>Rejuvenation:</strong> double HP from resting; lost limbs and injuries return in 1d10+1 days. Doesn't stack with the Regeneration racial trait.</li>",
      "<li><strong>Immunities:</strong> cold, confusion, dark, death effects, disease, fear effects, paralysis, poison, stun, toad, zombify, and the curses of lycanthropy and vampyrism. Natural DR, using character level as beast level.</li>",
      "<li><strong>Weaknesses:</strong> weak to holy and fire damage. No HP or MP recovery of any kind in direct sunlight. Reduced to 0 HP or the bottom of the Break Gauge by holy damage, or by a weapon that treats undead as weak, the vampyre is destroyed; otherwise it falls unconscious, even if the damage beat its Break Threshold. Treated as undead for abilities and effects.</li>",
      "</ul>",
      "<p><em>Rules Cyclopedia, Vampyrism (p.254-255).</em></p>"
    ].join("")
  }
];

// [name, tree, prerequisites, description]
const TALENTS = [
  ["Deathless Countenance", "Lichdom", "",
    "Your skin decays to the look of a long-dead corpse. You gain resistance to all physical damage, but no benefit while incorporeal."],
  ["Death Sentence", "Lichdom", "",
    "All-out action: Spellcraft check against the Will Defence of a living creature within 6 squares and line of sight. On a success it becomes doomed. Can't be used again for 1d4+1 turns. Higher-level targets get +5 Will Defence against it."],
  ["Vengeful Spirit", "Lichdom", "",
    "Once per day, when reduced to 0 HP or the bottom of the Break Gauge, you aren't destroyed: you become incorporeal, gain temporary HP equal to half your max HP, and ignore Break Gauge penalties. You get one primary action per turn, and may spend it to possess an adjacent humanoid corpse (see Transpiritation). If you haven't possessed one after 5 + Mnd modifier turns, you're destroyed."],
  ["Archlich", "Lichdom", "Deathless Countenance, Death Sentence, Vengeful Spirit",
    "Gained automatically by a lich with all three manifestations. Lifesense and a fly speed equal to base speed. Higher-level targets only get +2 against Death Sentence. You may try to possess a living humanoid within 12 squares of your reliquary: Spellcraft against its Will Defence; on a success it moves -1 step on the Break Gauge plus one per 5 points you beat it by, and can't act until the end of your next turn. If that drops it to the bottom, you possess it. Mind effect. During Vengeful Spirit you get a primary and a secondary action, and may possess an unconscious creature as a primary action. A living host that dies or falls unconscious expels you. You may release a host as an all-out action."],
  ["Carnophage", "Lycanthropy", "",
    "When your werewolf form's natural attacks beat a living creature's Break Threshold, the condition becomes persistent until intensive care (p.68), and you heal HP equal to the target's Vit score."],
  ["Controlled Shift", "Lycanthropy", "",
    "Shift into werewolf form as a primary action, keeping accessories and armour. You can still lose control under a full moon, but the chance drops to 50%."],
  ["Shadowclaw", "Lycanthropy", "",
    "In werewolf form, add your full level to natural attack damage instead of half your level."],
  ["Pack Alpha", "Lycanthropy", "Carnophage, Controlled Shift, Shadowclaw",
    "Gained by a werewolf with all three aspects. Once per day, as an all-out action in werewolf form, summon 1d3+1 werewolves within 6 squares and line of sight. They add half your level to all defences, skill checks, attack rolls and damage rolls, and stay for the day or until you revert. Your natural attacks deal +1 die for each allied werewolf adjacent to your target. Another alpha in the region must be beaten in single combat, both in werewolf form, to take or keep the title."],
  ["Supernatural Horror", "Vampyrism", "",
    "Reroll melee attacks against living humanoids, keeping the higher result."],
  ["Undying Revenant", "Vampyrism", "",
    "You gain fast healing, but lose it until the end of your next turn whenever holy or fire damage beats your Break Threshold."],
  ["Vampyric Seduction", "Vampyrism", "",
    "Secondary action: Persuasion check against the Will Defence of a living humanoid within 12 squares and line of sight. On a success you decide what it does on its next turn; it chooses how. Mind effect. Can't be used again for 1d4+1 turns."],
  ["Vampyre Lord", "Vampyrism", "Supernatural Horror, Undying Revenant, Vampyric Seduction",
    "Gained by a vampyre with all three gifts. As an all-out action, take the form of a vampyre lord: hover and a fly speed equal to base speed, a bite and two claws dealing damage as a creature one size larger, and full level added to natural attack damage. On transforming, make a Persuasion check to intimidate every enemy within 6 squares and line of sight; those you beat are flat-footed and can't act until the start of your next turn. Fear effect. Not usable while bound as a spawn."]
];

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const root = await getOrCreateFolder("Afflictions");
  const talentsFolder = await getOrCreateFolder("Affliction Talents", root.id);
  const toCreate = [];
  const skipped = [];
  const exists = (name, type) => game.items.some(i => i.name === name && i.type === type);

  for (const a of AFFLICTIONS) {
    if (exists(a.name, "affliction")) { skipped.push(a.name); continue; }
    const changes = [
      ...a.immune.map(t => ({ key: `system.damageAffinities.${t}`, mode: OVERRIDE, value: "immune" })),
      ...a.weak.map(t => ({ key: `system.damageAffinities.${t}`, mode: OVERRIDE, value: "weak" })),
      ...a.statuses.map(s => ({ key: `system.statusImmunities.${s}`, mode: OVERRIDE, value: "true" }))
    ];
    toCreate.push({
      name: a.name,
      type: "affliction",
      img: "icons/svg/skull.svg",
      folder: root.id,
      system: { description: a.description, adjustments: a.adjustments, naturalDR: a.naturalDR },
      effects: [{
        name: `${a.name} Immunities and Weaknesses`,
        img: "icons/svg/aura.svg",
        transfer: true,
        changes
      }]
    });
  }

  for (const [name, tree, prerequisites, text] of TALENTS) {
    if (exists(name, "talent")) { skipped.push(name); continue; }
    toCreate.push({
      name,
      type: "talent",
      folder: talentsFolder.id,
      system: {
        description: `<p>${text}</p><p><em>Rules Cyclopedia, ${tree} (p.249-255).</em></p>`,
        prerequisites,
        talentTree: tree,
        sourceClass: ""
      }
    });
  }

  if (exists("Dark Reliquary", "gear")) {
    skipped.push("Dark Reliquary");
  } else {
    toCreate.push({
      name: "Dark Reliquary",
      type: "gear",
      img: "icons/svg/skull.svg",
      folder: root.id,
      system: {
        category: "general",
        bulk: 0.1,
        availability: "epic",
        description: "<p>A personal trinket twisted by necromancy into the eternal vessel of a lich's soul. While it endures, its master can't truly die. Each prospective lich must craft their own. The recipe also costs 5,000 gp.</p><p><em>Rules Cyclopedia, Dark Reliquary (p.250).</em></p>",
        crafting: {
          skill: "alchemy",
          dc: 25,
          material1: { name: "Cursed Bone", quantity: 1 },
          material2: { name: "Ectoplasm", quantity: 1 },
          material3: { name: "Gigas Heart", quantity: 1 }
        }
      }
    });
  }

  const created = toCreate.length ? await Item.createDocuments(toCreate) : [];

  const message = `<div class="last-arc-attack"><strong>Create Afflictions</strong>`
    + `<div class="attack-note">Created ${created.length} item(s)${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Afflictions folder. Drop an affliction onto a sheet's Affliction slot (Main &gt; Core tab); its talents go on the Classes tab like any other.</div></div>`;
  ui.notifications.info(`Last Arc: created ${created.length} affliction item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
  console.log("Last Arc | Create Afflictions:", { created: created.map(i => i.name), skipped });
})();
