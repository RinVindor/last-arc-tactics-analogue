/**
 * Last Arc: Tactics Analogue — Test Characters
 * ---------------------------------------------
 * Makes the actors the play-test guide uses ("Play-test guide: movement,
 * stealth and terrain"), filed in an Actors folder called
 * "Test Characters":
 *
 *  - Rogue PC        character, speed 6, trained in Stealth, Acrobatics,
 *                    Athletics and Perception; Dagger, 2 Torches, a
 *                    Candle and every movement/stealth action.
 *  - Seer PC         character, Dark Vision, Lantern, Short Bow with
 *                    arrows, Survival Kit, trained in Perception,
 *                    Survival and Athletics, same actions.
 *  - Ally NPC        npc, Friendly.
 *  - Enemy A         npc, Hostile, Medium, with a Steal list and some
 *                    carried gear and coin (for both pickpocket settings).
 *  - Enemy B         npc, Hostile, Huge (for the 2-sizes pass-through rule).
 *  - Flyer           npc, Hostile, Fly speed 8.
 *  - Climber-Swimmer npc, Hostile, Climb and Swim speed 6 (no-check tests).
 *
 * BEFORE RUNNING: run these macros first so the items exist in the world
 * (this macro copies them from world Items, then from Item compendiums):
 *   create-starter-actions.js, create-general-equipment.js,
 *   create-equipment.js, create-size-items.js
 * Anything it can't find is listed in the chat card at the end. Dark
 * Vision is made on the spot if no trait item by that name exists.
 *
 * The two PCs are owned by every non-GM user, so a player window can
 * test the player-side rules.
 *
 * Safe to re-run: an actor that already exists in the folder is left
 * alone (delete it first to rebuild it), except that token vision is
 * turned on for every actor in the folder and their placed tokens.
 *
 * HOW TO USE: Macros directory > Create Macro > type "Script" > paste
 * this whole file > Execute (as the GM).
 */
(async () => {
  if (!game.user.isGM) return ui.notifications.warn("Only the GM can run the test characters macro.");

  const FOLDER_NAME = "Test Characters";
  const OWNER = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
  const FRIENDLY = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
  const HOSTILE = CONST.TOKEN_DISPOSITIONS.HOSTILE;
  const missing = new Set();

  const ACTIONS = [
    "Move", "Charge", "Sprint", "Shift", "Disengage", "Crawl",
    "Sneak", "Notice Targets", "Create Diversion", "Pickpocket"
  ];

  /* ---------- Folder ---------- */
  let folder = game.folders.find(f => f.type === "Actor" && f.name === FOLDER_NAME && !f.folder);
  if (!folder) folder = await Folder.create({ name: FOLDER_NAME, type: "Actor", sorting: "a" });

  /* ---------- Finding items ---------- */
  const norm = (s) => String(s ?? "").trim().toLowerCase();
  let packIndexes = null;
  async function loadIndexes() {
    if (packIndexes) return packIndexes;
    packIndexes = [];
    for (const pack of game.packs.filter(p => p.documentName === "Item")) {
      try { packIndexes.push({ pack, index: await pack.getIndex({ fields: ["type"] }) }); }
      catch (err) { console.warn(`Test characters: couldn't read ${pack.collection}`, err); }
    }
    return packIndexes;
  }

  /** A plain copy of the item called `name` (world first, then compendiums), or null. */
  async function findItem(name, types) {
    const ok = (t) => !types || types.includes(t);
    const world = game.items.find(i => norm(i.name) === norm(name) && ok(i.type));
    if (world) return world.toObject();
    for (const { pack, index } of await loadIndexes()) {
      const entry = index.find(e => norm(e.name) === norm(name) && ok(e.type));
      if (entry) return (await pack.getDocument(entry._id)).toObject();
    }
    return null;
  }

  /** Copies of the named items, ready to embed. `changes` per name are merged in. */
  async function gather(list) {
    const out = [];
    for (const spec of list) {
      const { name, types, changes, fallback } = typeof spec === "string" ? { name: spec } : spec;
      let data = await findItem(name, types);
      if (!data && fallback) data = foundry.utils.deepClone(fallback);
      if (!data) { missing.add(name); continue; }
      delete data._id;
      delete data.folder;
      delete data.sort;
      delete data.ownership;
      delete data._stats;
      if (changes) foundry.utils.mergeObject(data, changes);
      out.push(data);
    }
    return out;
  }

  const actionSpecs = ACTIONS.map(name => ({ name, types: ["action"] }));
  const darkVision = {
    name: "Dark Vision",
    types: ["trait"],
    fallback: {
      name: "Dark Vision",
      type: "trait",
      img: "icons/svg/eye.svg",
      system: { category: "sense", description: "<p>Can see in darkness.</p>" }
    }
  };

  /* ---------- Actor building ---------- */
  const players = game.users.filter(u => !u.isGM);
  const playerOwnership = Object.fromEntries(players.map(u => [u.id, OWNER]));

  function trained(...keys) {
    return Object.fromEntries(keys.map(k => [k, { trained: true, misc: 0 }]));
  }

  function token({ disposition, link, size = 1, vision = true }) {
    return {
      disposition,
      actorLink: link,
      width: size,
      height: size,
      sight: { enabled: vision, range: 0 }
    };
  }

  const SPECS = [
    {
      name: "Rogue PC",
      type: "character",
      ownership: { default: 0, ...playerOwnership },
      prototypeToken: token({ disposition: FRIENDLY, link: true, vision: true }),
      system: {
        attributes: { str: { value: 10 }, agi: { value: 16 }, vit: { value: 12 }, int: { value: 12 }, mnd: { value: 12 }, chr: { value: 12 } },
        skills: trained("stealth", "acrobatics", "athletics", "perception", "deception"),
        weaponCategoryProficiencies: { knives: { proficient: true } },
        speed: { land: 6 },
        currency: { personal: { gp: 25 } }
      },
      items: [
        ...actionSpecs,
        { name: "Dagger", types: ["weapon"], changes: { system: { equipped: true } } },
        { name: "Torch", types: ["gear"], changes: { system: { quantity: 2 } } },
        { name: "Candle", types: ["gear"] }
      ]
    },
    {
      name: "Seer PC",
      type: "character",
      ownership: { default: 0, ...playerOwnership },
      prototypeToken: token({ disposition: FRIENDLY, link: true, vision: true }),
      system: {
        attributes: { str: { value: 10 }, agi: { value: 14 }, vit: { value: 12 }, int: { value: 12 }, mnd: { value: 16 }, chr: { value: 10 } },
        skills: trained("perception", "survival", "athletics"),
        weaponCategoryProficiencies: { bows: { proficient: true } },
        speed: { land: 6 }
      },
      items: [
        ...actionSpecs,
        darkVision,
        { name: "Lantern", types: ["gear"] },
        { name: "Survival Kit", types: ["gear"] },
        { name: "Short Bow", types: ["weapon"], changes: { system: { equipped: true } } },
        { name: "Wooden Arrows (10)", types: ["ammunition"] }
      ]
    },
    {
      name: "Ally NPC",
      type: "npc",
      prototypeToken: token({ disposition: FRIENDLY, link: false }),
      system: {
        attributes: { str: { value: 12 }, agi: { value: 12 }, vit: { value: 12 } },
        skills: trained("perception"),
        speed: { land: 6 },
        npc: { passivePerception: 12 }
      },
      items: [
        { name: "Lantern", types: ["gear"] },
        { name: "Dagger", types: ["weapon"], changes: { system: { equipped: true } } }
      ]
    },
    {
      name: "Enemy A",
      type: "npc",
      prototypeToken: token({ disposition: HOSTILE, link: false }),
      system: {
        attributes: { str: { value: 12 }, agi: { value: 12 }, vit: { value: 12 } },
        skills: trained("perception", "stealth"),
        speed: { land: 6 },
        currency: { personal: { gp: 40 } },
        npc: { passivePerception: 12, steal: "Survival Kit (20%), Torch (50%), 25gp (95%)" }
      },
      items: [
        { name: "Dagger", types: ["weapon"], changes: { system: { equipped: true } } },
        { name: "Survival Kit", types: ["gear"] },
        { name: "Torch", types: ["gear"], changes: { system: { quantity: 3 } } }
      ]
    },
    {
      name: "Enemy B",
      type: "npc",
      prototypeToken: token({ disposition: HOSTILE, link: false, size: 3 }),
      system: {
        attributes: { str: { value: 16 }, agi: { value: 10 }, vit: { value: 16 } },
        skills: trained("perception", "stealth"),
        speed: { land: 8 },
        npc: { passivePerception: 10 }
      },
      items: [
        { name: "Huge", types: ["size"] }
      ]
    },
    {
      name: "Flyer",
      type: "npc",
      prototypeToken: token({ disposition: HOSTILE, link: false }),
      system: {
        attributes: { agi: { value: 14 } },
        speed: { land: 4, fly: 8 },
        npc: { passivePerception: 12 }
      },
      items: []
    },
    {
      name: "Climber-Swimmer",
      type: "npc",
      prototypeToken: token({ disposition: HOSTILE, link: false }),
      system: {
        attributes: { str: { value: 14 } },
        speed: { land: 6, climb: 6, swim: 6 },
        npc: { passivePerception: 10 }
      },
      items: []
    }
  ];

  /* ---------- Make them ---------- */
  const made = [];
  const skipped = [];
  for (const spec of SPECS) {
    if (game.actors.find(a => a.name === spec.name && a.folder?.id === folder.id)) {
      skipped.push(spec.name);
      continue;
    }
    const items = await gather(spec.items);
    const data = {
      name: spec.name,
      type: spec.type,
      folder: folder.id,
      system: spec.system,
      prototypeToken: { name: spec.name, ...spec.prototypeToken },
      items
    };
    if (spec.ownership) data.ownership = spec.ownership;
    try {
      const actor = await Actor.create(data);
      // Start at full HP and MP now that the maximums are worked out.
      const res = actor.system.resources ?? {};
      const update = {};
      if (Number.isFinite(res.hp?.max)) update["system.resources.hp.value"] = res.hp.max;
      if (Number.isFinite(res.mp?.max)) update["system.resources.mp.value"] = res.mp.max;
      if (Object.keys(update).length) await actor.update(update);
      made.push(spec.name);
    } catch (err) {
      console.error(`Test characters: couldn't make ${spec.name}`, err);
      missing.add(`${spec.name} (actor failed, see console)`);
    }
  }

  /* ---------- Vision on, even for ones made earlier ---------- */
  // Turns token vision on for every actor in the folder and for their
  // tokens already placed on any scene, so re-running fixes old copies too.
  let visionFixed = 0;
  const folderActors = game.actors.filter(a => a.folder?.id === folder.id);
  for (const actor of folderActors) {
    if (!actor.prototypeToken?.sight?.enabled) {
      await actor.update({ "prototypeToken.sight.enabled": true });
      visionFixed++;
    }
  }
  const ids = new Set(folderActors.map(a => a.id));
  for (const scene of game.scenes) {
    const updates = scene.tokens
      .filter(t => ids.has(t.actorId) && !t.sight?.enabled)
      .map(t => ({ _id: t.id, "sight.enabled": true }));
    if (updates.length) {
      await scene.updateEmbeddedDocuments("Token", updates);
      visionFixed += updates.length;
    }
  }

  /* ---------- Report ---------- */
  const li = (arr) => arr.map(n => `<li>${foundry.utils.escapeHTML(n)}</li>`).join("");
  let html = `<h3>Test Characters</h3>`;
  if (made.length) html += `<p>Made:</p><ul>${li(made)}</ul>`;
  if (skipped.length) html += `<p>Already there (left alone):</p><ul>${li(skipped)}</ul>`;
  if (missing.size) html += `<p><strong>Not found</strong> (run the macros listed at the top of this one, then delete and rebuild):</p><ul>${li([...missing])}</ul>`;
  if (visionFixed) html += `<p>Turned token vision on for ${visionFixed} actor(s) or placed token(s).</p>`;
  if (!players.length) html += `<p>No player users exist yet, so the PCs aren't owned by anyone but the GM.</p>`;
  ChatMessage.create({ content: html, whisper: ChatMessage.getWhisperRecipients("GM") });
  ui.notifications.info(`Test characters: ${made.length} made, ${skipped.length} already there, ${missing.size} missing.`);
})();
