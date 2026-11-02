/**
 * Last Arc: Tactics Analogue — Build System Compendiums (maintainer tool)
 * -------------------------------------------------
 * Copies the content the other macros create in a world into this
 * system's own compendium packs (declared in system.json), keeping the
 * folder structure. Use it to refresh the packs that ship with the
 * system; GMs who install the system just open the compendiums and drag
 * content in, without running any macros.
 *
 * The packs are written into the system's own packs/ folder. On a
 * development install where the system folder is the git checkout,
 * commit packs/ afterwards.
 *
 * Each pack is emptied and rebuilt from the world folders listed in
 * PACKS below, so run it after the content macros, in a world where
 * nothing else has been added to those folders. Folder and document IDs
 * are kept, so links between items survive a rebuild.
 *
 * HOW TO USE:
 *  1. In a scratch world, run the content macros in this order:
 *     create-races, create-size-items, create-starter-classes,
 *     create-class-features, create-warrior-features, create-advanced-classes,
 *     create-summoner, create-technicks, create-starter-actions,
 *     create-magic-macro, create-performances-macro, create-equipment,
 *     create-general-equipment, create-artillery-items, create-bestiary-items,
 *     create-aetheryte-shards, create-last-resorts, create-zodiac,
 *     create-afflictions, create-traps-hazards, create-bestiary-actors,
 *     create-bestiary-v04, create-npc-codex, create-vehicle-actors.
 *  2. Create a new Script macro, paste this file in, and run it.
 *  3. Close Foundry and commit the packs/ folder.
 */

// Pack name -> the document type and the top-level world folders it collects.
const PACKS = {
  "races": { type: "Item", roots: ["Races", "Sizes"] },
  "classes": { type: "Item", roots: ["Classes", "Advanced Classes", "Class Features", "Talents"] },
  "technicks": { type: "Item", roots: ["Technicks", "Actions"] },
  "magic": { type: "Item", roots: ["Magic", "Performances"] },
  "equipment": { type: "Item", roots: ["Equipment", "Consumables & Resources", "Artillery", "Aeon Idols"] },
  "optional-rules": { type: "Item", roots: ["Aetheryte Shards", "Last Resorts", "Zodiac"] },
  "bestiary-items": { type: "Item", roots: ["Bestiary"] },
  "afflictions-hazards": { type: "Item", roots: ["Afflictions", "Traps and Hazards"] },
  "bestiary": { type: "Actor", roots: ["Bestiary"] },
  "npc-codex": { type: "Actor", roots: ["NPC Codex"] },
  "vehicles": { type: "Actor", roots: ["Vehicles"] }
};

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }
  const systemId = game.system.id;
  const report = [];

  // World folders: each named top-level folder of this type and everything under it.
  const collect = (spec) => {
    const roots = game.folders.filter(f => f.type === spec.type && !f.folder && spec.roots.includes(f.name));
    const folders = roots.flatMap(f => [f, ...f.getSubfolders(true)]);
    return { roots, folders, docs: folders.flatMap(f => f.contents) };
  };

  // Class items link their Class Features (and features their granted
  // Technicks) by world UUID ("Item.abc"). Point each link at the pack the
  // target is going into, so a class dragged from the compendium into
  // another world still finds its features.
  const packOf = new Map();
  for (const [name, spec] of Object.entries(PACKS)) {
    if (spec.type !== "Item") continue;
    for (const d of collect(spec).docs) packOf.set(d.id, name);
  }
  const relink = (uuid) => {
    const m = /^Item\.([A-Za-z0-9]{16})$/.exec(uuid ?? "");
    const target = m && packOf.get(m[1]);
    return target ? `Compendium.${systemId}.${target}.Item.${m[1]}` : uuid;
  };

  for (const [name, spec] of Object.entries(PACKS)) {
    const pack = game.packs.get(`${systemId}.${name}`);
    if (!pack) { report.push(`${name}: pack not found (is system.json up to date? restart Foundry after changing it)`); continue; }

    const { roots, folders, docs } = collect(spec);
    if (!roots.length) { report.push(`${pack.title}: no world folders named ${spec.roots.join(", ")}; left unchanged`); continue; }

    const wasLocked = pack.locked;
    if (wasLocked) await pack.configure({ locked: false });

    // Empty the pack.
    const existing = await pack.getIndex();
    if (existing.size) await pack.documentClass.deleteDocuments(existing.map(e => e._id), { pack: pack.collection });
    if (pack.folders.size) await Folder.deleteDocuments(pack.folders.map(f => f.id), { pack: pack.collection });

    // Folders first (keeping IDs), then documents with their folder references.
    await pack.importFolders(folders, { importParents: false });
    const data = docs.map(d => {
      const out = d.toCompendium(pack, { keepId: true });
      for (const key of ["featureUuids", "grantItemUuids"]) {
        if (Array.isArray(out.system?.[key])) out.system[key] = out.system[key].map(relink);
      }
      return out;
    });
    for (let i = 0; i < data.length; i += 100) {
      await pack.documentClass.createDocuments(data.slice(i, i + 100), { pack: pack.collection, keepId: true });
    }

    if (wasLocked) await pack.configure({ locked: true });
    report.push(`${pack.title}: ${docs.length} document(s) in ${folders.length} folder(s)`);
  }

  ChatMessage.create({
    content: `<div class="last-arc-attack"><strong>Build System Compendiums</strong>${report.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`,
    whisper: ChatMessage.getWhisperRecipients("GM")
  });
  ui.notifications.info("Last Arc: system compendiums rebuilt. Close Foundry before committing packs/.");
  console.log("Last Arc | Build System Compendiums:", report);
})();
