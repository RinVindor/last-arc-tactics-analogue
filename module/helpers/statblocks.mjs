/**
 * Build NPC and creature actors from stat block data (NPC Codex,
 * Bestiary). Used by macros/create-npc-codex.js and
 * macros/create-bestiary-v04.js, which hold only the data and call
 * game.lastArc.createStatBlockActors(entries, options).
 *
 * Each actor is created with everything it carries, matched by name
 * against the world's Items (match or skip: nothing is invented):
 * race, affliction, technicks, talents, class features, equipped gear,
 * spells, performances, creature category, temperament and natural
 * attacks. A synthetic "class" item makes the derived level equal the
 * printed level. Then helpers/calibrate.mjs sets each misc field so HP,
 * MP, Defences, Break Threshold, DR, skills and weapon damage land on
 * the printed numbers, and natural attacks get their printed dice and
 * bonuses.
 */

import { calibrateToPrinted } from "./calibrate.mjs";
import { hasAdditionalTrait } from "./additional-traits.mjs";

const CATEGORY_NAME = {
  beast: "Beast", beastkin: "Beastkin", celestial: "Celestial", construct: "Construct", dragon: "Dragon",
  elemental: "Elemental", fae: "Fae", giant: "Giant", infernal: "Infernal", undead: "Undead"
};
const TEMPERAMENT_NAME = { aggressive: "Aggressive", territorial: "Territorial", defensive: "Defensive", timid: "Timid", helpful: "Helpful" };

// Chapter 16 size table. Attribute and Stealth adjustments stay at 0
// because printed stat blocks already show final scores; Reflex,
// Break Threshold and grapple are flat terms the engine adds.
const SIZE_TABLE = {
  Fine: { key: "fine", ref: 10, threshold: 0, grapple: -20, bulk: 0.01 },
  Diminutive: { key: "diminutive", ref: 5, threshold: 0, grapple: -15, bulk: 0.25 },
  Tiny: { key: "tiny", ref: 2, threshold: 0, grapple: -10, bulk: 0.5 },
  Small: { key: "small", ref: 1, threshold: 0, grapple: -5, bulk: 0.75 },
  Medium: { key: "medium", ref: 0, threshold: 0, grapple: 0, bulk: 1 },
  Large: { key: "large", ref: -1, threshold: 5, grapple: 5, bulk: 2 },
  Huge: { key: "huge", ref: -2, threshold: 10, grapple: 10, bulk: 5 },
  Gargantuan: { key: "gargantuan", ref: -5, threshold: 20, grapple: 15, bulk: 10 },
  Colossal: { key: "colossal", ref: -10, threshold: 50, grapple: 20, bulk: 20 }
};

// Immunities the system has no checkbox for, kept as text.
const OTHER_IMMUNITIES = /death effects?|fear effects?|mind effects?|stuns?|curses?|status effects?/i;

const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

// Names compare case-insensitively with curly apostrophes made straight,
// since the content macros write some names with ’ and stat blocks with '.
const nameKey = (s) => String(s ?? "").replace(/[‘’]/g, "'").trim().toLowerCase();

function indexByName(types) {
  const map = new Map();
  for (const i of game.items.filter(i => types.includes(i.type))) {
    const key = nameKey(i.name);
    if (!map.has(key)) map.set(key, i);
  }
  return map;
}

function cloneItem(doc, overrides = {}) {
  const data = doc.toObject();
  delete data._id; delete data.folder; delete data.sort; delete data.ownership;
  if (overrides.name) data.name = overrides.name;
  if (overrides.system) foundry.utils.mergeObject(data.system, overrides.system);
  return data;
}

/**
 * Look a name up exactly, then without a trailing "(...)", a rank
 * ("Advolution 1", "Dosado +1"), or a footnote mark, and with British/
 * American spellings of "Specialisation".
 */
function lookup(index, name) {
  const n = nameKey(name).replace(/\*+$/, "");
  const tries = [n, n.replace(/\s*\([^)]*\)\s*$/, ""), n.replace(/\s*[+-]?\d+\s*$/, ""), n.replace(/isation\b/, "ization"), n.replace(/ization\b/, "isation")];
  for (const t of tries) { const hit = index.get(t); if (hit) return hit; }
  return null;
}

/**
 * @param {object[]} entries  Stat block data (see the macros for the shape).
 * @param {object} options
 * @param {"npc"|"beast"} options.kind
 * @param {string} options.folderName  Top-level Actors folder.
 * @param {string} options.source      Shown on each biography, e.g. "NPC Codex".
 * @returns {Promise<object>} A report of what was created and what couldn't be matched.
 */
export async function createStatBlockActors(entries, { kind, folderName, source }) {
  const report = { created: [], skipped: [], notFound: {}, notes: {} };
  const miss = (actor, what, name) => ((report.notFound[actor] ??= {})[what] ??= []).push(name);

  async function folder(name, parentId = null) {
    return game.folders.find(f => f.type === "Actor" && f.name === name && (f.folder?.id ?? null) === parentId)
      ?? Folder.create({ name, type: "Actor", folder: parentId, sorting: "a" });
  }
  const root = await folder(folderName);
  const subFolders = {};

  const idx = {
    race: indexByName(["race"]), affliction: indexByName(["affliction"]),
    technick: indexByName(["technick"]), talent: indexByName(["talent"]), feature: indexByName(["classFeature"]),
    spell: indexByName(["spell"]), performance: indexByName(["performance"]),
    gear: indexByName(["weapon", "armor", "gear", "instrument", "accessory", "prosthetic", "ammunition", "bag"]),
    category: indexByName(["creatureCategory"]), temperament: indexByName(["temperament"]),
    additional: indexByName(["additionalTrait"])
  };
  const naturalByType = new Map(game.items.filter(i => i.type === "naturalAttack").map(i => [i.system.attackType, i]));
  const existing = new Set(game.actors.map(a => a.name));

  for (const e of entries) {
    if (existing.has(e.name)) { report.skipped.push(e.name); continue; }
    const items = [];
    const isBeast = kind === "beast";

    // ----- Level: one synthetic class item carrying the printed level and initiative die -----
    const classLabel = isBeast ? `${CATEGORY_NAME[e.category] ?? "Beast"} ${e.level}` : (e.classes ?? []).map(c => `${c.name} ${c.level}`).join(" / ");
    items.push({
      name: classLabel || `Level ${e.level}`,
      type: "class",
      system: {
        description: `<p>Generated from the ${escape(source)} stat block so this actor's level is ${e.level}. Its hit, mana and Defence numbers are inert; calibration sets the printed totals.</p>`,
        level: e.level, trainedSkills: 0,
        hitDie: { start: 0, perLevel: 0 }, manaDie: { start: 0, perLevel: 0 },
        initiativeDie: e.init || "d10",
        defenceBonus: { reflex: 0, fortitude: 0, will: 0 }
      }
    });

    // ----- Size (beasts) / race and affliction (NPCs) -----
    const attrAdjust = { str: 0, agi: 0, vit: 0, int: 0, mnd: 0, chr: 0 };
    if (isBeast) {
      const s = SIZE_TABLE[e.size] ?? SIZE_TABLE.Medium;
      items.push({ name: e.size, type: "size", system: {
        description: "<p>Generated from a stat block. Attribute and Stealth adjustments are 0 because the printed scores are already final.</p>",
        sizeKey: s.key, grappleModifier: s.grapple, breakThresholdBonus: s.threshold,
        attributeAdjustments: { str: 0, agi: 0, vit: 0, int: 0, mnd: 0, chr: 0 },
        reflexDefenceModifier: s.ref, stealthModifier: 0, bulkMultiplier: s.bulk
      } });
      const cat = idx.category.get((CATEGORY_NAME[e.category] ?? "").toLowerCase());
      if (cat) items.push(cloneItem(cat)); else miss(e.name, "creature category", CATEGORY_NAME[e.category]);
      const temp = idx.temperament.get((TEMPERAMENT_NAME[e.temperament] ?? "").toLowerCase());
      if (temp) items.push(cloneItem(temp)); else if (e.temperament) miss(e.name, "temperament", e.temperament);
    } else {
      const race = e.race ? idx.race.get(e.race.toLowerCase()) : null;
      if (race) {
        items.push(cloneItem(race));
        for (const k of Object.keys(attrAdjust)) attrAdjust[k] += race.system.adjustments?.[k] ?? 0;
      } else if (e.race) miss(e.name, "race", e.race);
      if (e.affliction) {
        const aff = idx.affliction.get(e.affliction.toLowerCase());
        if (aff) {
          items.push(cloneItem(aff));
          for (const k of Object.keys(attrAdjust)) attrAdjust[k] += aff.system.adjustments?.[k] ?? 0;
        } else miss(e.name, "affliction", e.affliction);
      }
    }

    // ----- Abilities, traits, technicks, talents, features, gear, spells, performances -----
    for (const a of e.abilities ?? []) {
      items.push({ name: a.name, type: "action", system: { category: "primary", rollType: "none", description: `<p>${escape(a.text)}</p>` } });
    }
    const chips = { language: e.languages ?? [], sense: e.senses ?? [] };
    for (const [category, names] of Object.entries(chips)) {
      for (const n of names) items.push({ name: n, type: "trait", system: { description: "", category } });
    }
    for (const [category, text] of [["immunity", e.immunity], ["resistance", e.resistance], ["weakness", e.weakness]]) {
      for (const n of String(text ?? "").split(/,\s*/).map(s => s.replace(/\*+/g, "").trim()).filter(Boolean)) {
        items.push({ name: n, type: "trait", system: { description: "", category } });
      }
    }
    if (e.incorporeal) {
      const inc = idx.additional.get("incorporeal");
      if (inc) items.push(cloneItem(inc)); else miss(e.name, "additional trait", "Incorporeal");
    }
    // Other additional traits printed on the stat block (e.g. Hover).
    for (const n of e.additionalTraits ?? []) {
      const t = idx.additional.get(nameKey(n));
      if (t) items.push(cloneItem(t)); else miss(e.name, "additional trait", n);
    }
    if (e.fastHealing) {
      const fh = idx.additional.get("fast healing");
      if (fh) items.push(cloneItem(fh, { system: { description: `<p>Printed rate: Fast Healing ${e.fastHealing}.</p>` } }));
      else miss(e.name, "additional trait", "Fast Healing");
    }
    for (const t of e.technicks ?? []) {
      const name = typeof t === "string" ? t : t.name;
      const doc = lookup(idx.technick, name);
      if (doc) items.push(cloneItem(doc, typeof t === "string" ? {} : { name: `${t.name} (${t.note})` }));
      else miss(e.name, "technick", typeof t === "string" ? t : `${t.name} (${t.note})`);
    }
    for (const n of e.talents ?? []) { const d = lookup(idx.talent, n); if (d) items.push(cloneItem(d)); else miss(e.name, "talent", n); }
    for (const n of e.classFeatures ?? []) { const d = lookup(idx.feature, n); if (d) items.push(cloneItem(d)); else miss(e.name, "class feature", n); }
    for (const n of e.equipped ?? []) {
      const d = lookup(idx.gear, n);
      if (d) items.push(cloneItem(d, { system: "equipped" in d.system ? { equipped: true } : {} }));
      else miss(e.name, "equipment", n);
    }
    for (const n of e.spells ?? []) { const d = lookup(idx.spell, n); if (d) items.push(cloneItem(d)); else miss(e.name, "spell", n); }
    for (const n of e.performances ?? []) { const d = lookup(idx.performance, n); if (d) items.push(cloneItem(d)); else miss(e.name, "performance", n); }

    // Natural attacks: dice and bonuses are set after calibration, below.
    for (const na of e.naturalAttacks ?? []) {
      const template = naturalByType.get(na.type);
      if (template) items.push(cloneItem(template, { name: na.name, system: { count: na.count, damageAttribute: "str", damageFormula: na.dice } }));
      else miss(e.name, "natural attack", na.type);
    }

    // ----- Actor data -----
    const otherImmunities = String(e.immunity ?? "").split(/,\s*/).filter(w => OTHER_IMMUNITIES.test(w)).join(", ");
    const bio = [
      `<p><strong>${escape(e.ethos)} ${escape(e.size)} ${isBeast ? escape(CATEGORY_NAME[e.category] ?? "") : escape([e.race, e.affliction, classLabel].filter(Boolean).join(", "))}</strong>. CR ${e.cr}, ${e.xp} XP.</p>`,
      e.space ? `<p><strong>Space:</strong> ${escape(e.space)}</p>` : "",
      (e.highArcana ?? []).length ? `<p><strong>High Arcana:</strong> ${e.highArcana.map(escape).join(", ")}</p>` : "",
      e.loot ? `<p><strong>Loot:</strong> ${escape(e.loot)}</p>` : "",
      e.steal ? `<p><strong>Steal:</strong> ${escape(e.steal)}</p>` : "",
      `<p><em>Rules Cyclopedia, ${escape(source)} (p.${e.page}).</em></p>`
    ].join("");

    const sub = isBeast ? (CATEGORY_NAME[e.category] ?? "Other") : null;
    if (sub && !subFolders[sub]) subFolders[sub] = await folder(sub, root.id);

    const data = {
      name: e.name,
      type: isBeast ? "beast" : "npc",
      folder: sub ? subFolders[sub].id : root.id,
      system: {
        attributes: Object.fromEntries(Object.entries(e.attributes).map(([k, v]) => [k, { value: v - (attrAdjust[k] ?? 0) }])),
        details: { size: (SIZE_TABLE[e.size] ?? SIZE_TABLE.Medium).key, ethos: e.ethos ?? "", biography: bio },
        npc: { cr: String(e.cr), xpReward: e.xp ?? 0, passivePerception: e.pp ?? 10, steal: e.steal ?? "" },
        speed: e.speed,
        damageAffinities: e.damageAffinities ?? {},
        statusImmunities: Object.fromEntries((e.statusImmunities ?? []).map(id => [id, true])),
        statusImmunitiesOther: otherImmunities,
        // Lore fields / Perform categories (Chapter 5); calibrated below.
        skillFields: (e.skillFields ?? []).map(f => ({ skill: f.skill, field: f.field, trained: false, misc: 0 }))
      },
      items
    };
    // Printed DR lower or higher than a beast's by-level natural armour: override it.
    if (isBeast && typeof e.dr === "number" && !(e.equipped ?? []).length) {
      items.push({ name: "Natural Armour", type: "naturalArmor", system: { description: "<p>Printed DR from the stat block.</p>", dr: e.dr } });
    }

    const [actor] = await Actor.createDocuments([data]);
    if (!actor) continue;

    // ----- Attributes: correct any cap or adjustment drift to the printed totals -----
    const attrFix = {};
    for (const [k, want] of Object.entries(e.attributes)) {
      const have = actor.system.attributes[k]?.total;
      if (typeof have === "number" && have !== want) attrFix[`system.attributes.${k}.value`] = actor.system.attributes[k].value + (want - have);
    }
    if (Object.keys(attrFix).length) await actor.update(attrFix);

    // ----- Calibrate to the printed numbers -----
    const skills = { ...(e.skills ?? {}) };
    if (e.spellcraft && skills.spellcraft === undefined) skills.spellcraft = e.spellcraft;
    // A printed Perform field (e.g. "Perform (Dance) +17") is calibrated on
    // its own; the base row only takes the header value when there is none.
    if (e.perform && skills.perform === undefined && !(e.skillFields ?? []).some(f => f.skill === "perform")) skills.perform = e.perform;
    const weaponAttack = (e.attacks ?? []).find(a => !a.variant && a.kind === "melee" && !(e.naturalAttacks ?? []).some(n => n.name === a.name)
      && actor.items.some(i => i.type === "weapon" && nameKey(i.name) === nameKey(a.name)));
    const result = await calibrateToPrinted(actor, {
      hp: e.hp, mp: e.mp,
      defences: { reflex: e.ref, fortitude: e.fort, will: e.will },
      threshold: e.threshold ?? undefined,
      dr: e.dr,
      skills, weaponSkills: e.weaponSkills ?? {},
      skillFields: (e.skillFields ?? []).map(f => f.total),
      damage: weaponAttack ? { weapon: weaponAttack.name, flat: weaponAttack.flat } : undefined
    });
    if (result.notes.length) report.notes[e.name] = result.notes;

    // ----- Natural attacks: printed attack bonus and flat damage -----
    const naUpdates = [];
    for (const na of e.naturalAttacks ?? []) {
      const item = actor.items.find(i => i.type === "naturalAttack" && i.name === na.name);
      if (!item) continue;
      // Same attribute the damage roll uses: an incorporeal creature
      // swaps in Agi when it's higher than Str (dice.mjs#rollNaturalAttack).
      const str = actor.system.attributes.str?.mod ?? 0;
      const agi = actor.system.attributes.agi?.mod ?? -Infinity;
      const attrMod = (hasAdditionalTrait(actor, "incorporeal") && agi > str) ? agi : str;
      naUpdates.push({ _id: item.id, "system.misc": na.flat - attrMod, "system.attackMisc": na.bonus - (actor.system.weaponSkills.unarmed?.total ?? 0) });
    }
    if (naUpdates.length) await actor.updateEmbeddedDocuments("Item", naUpdates);

    report.created.push(e.name);
  }
  return report;
}

/** Post a GM-whispered summary of a createStatBlockActors report. */
export function postStatBlockReport(title, report) {
  const missing = Object.entries(report.notFound).map(([actor, kinds]) =>
    `${escape(actor)}: ${Object.entries(kinds).map(([k, v]) => `${k} ${v.map(escape).join(", ")}`).join("; ")}`);
  const lines = [
    `Created ${report.created.length} actor(s)${report.skipped.length ? `, skipped ${report.skipped.length} already present` : ""}.`,
    missing.length ? `${missing.length} actor(s) reference items not in this world (skipped, not invented). Run the content macros first, then re-run this one on a fresh folder if needed. Full list in the console (F12).` : ""
  ].filter(Boolean);
  ChatMessage.create({
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${lines.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`,
    whisper: ChatMessage.getWhisperRecipients("GM")
  });
  ui.notifications.info(`Last Arc: ${title}: created ${report.created.length} actor(s).`);
  console.log(`Last Arc | ${title}:`, report);
}
