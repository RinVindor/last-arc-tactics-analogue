/**
 * Last Arc: Tactics Analogue — Create General Equipment (Chapter 7: Equipage)
 * -----------------------------------------------------------------------
 * Creates the rest of the Chapter 7 stat tables not covered by "Create
 * Equipment" (which handles Weapons/Armour/Shields/Instruments/
 * Accessories/Prosthetics/Ammunition): General Equipment (10 kits/tools,
 * plus the Light Source table's Candle, Torch and Lantern, p.246, which
 * print no price or Bulk, so both are 0 for the GM to set),
 * Resource Items (45 crafting ingredients), Spell Scrolls (76, across the
 * 5 Magick colors), Orchestral Scores (15), Potions (20), and Poisons
 * (10) — 176 items in all. Mounts are NOT covered (a live creature/
 * companion, not an inventory item — out of scope here per request).
 *
 * Everything is filed into a "Consumables & Resources" folder, with one
 * subfolder per category underneath it (General Equipment, Resources,
 * Potions, Poisons, Orchestral Scores, Spell Scrolls), and Spell Scrolls
 * itself gets a further 5 subfolders, one per Magick color (Black/Blue/
 * Green/Red/White).
 *
 * ITEM TYPES USED — none of these categories are physical equipment in
 * the item-equipment-base.mjs sense (no Object Statistics/size/Material
 * socket makes sense for a potion or a lump of ore), so:
 *   - General Equipment, Potions, Poisons, Orchestral Scores, and Spell
 *     Scrolls are all created as "gear" items (item-gear.mjs), the
 *     system's catch-all physical-item type, distinguished by their
 *     `category` field ("general"/"potion"/"poison"/"score"/"scroll").
 *   - Resource Items are created as "material" items (item-material.mjs)
 *     using its `gatherDC` and `crafting` fields — NOT socketed onto
 *     other items or given any of that type's numeric bonus fields
 *     (durabilityBonus, atkBonus, etc.), which are this system's own
 *     invention for GM-created "what does Mythril actually do" materials
 *     and don't apply to the book's own raw named ingredients.
 *
 * Every gear item sets Availability and a Crafting recipe (Skill, DC, up
 * to 3 Material slots) the same way "Create Equipment" does, parsed from
 * the book's own "Smithing: DC ##(materials)" / "Alchemy: DC
 * ##(materials)" lines (an "N/A" line is left as a blank/no recipe, since
 * the book means it genuinely cannot be crafted). Resource Items instead
 * set Gather DC (the book's own "Gather" column) alongside the same
 * Crafting recipe shape, for the handful of higher-tier Resources that
 * are themselves synthesized from other Resources (e.g. Adamantite from
 * Mythril + Orichalcum).
 *
 * POISONS (Chapter 7's own "Poisons" table) get full structured
 * mechanics, not just descriptive text — see item-gear.mjs's `poison`
 * field, which module/dice.mjs's applyPoisonToTarget/
 * rollAppliedPoisonAttack read at apply-time to build a recurring
 * effect (see module/helpers/recurring-effects.mjs):
 *   - `poison.types` — which of the 4 delivery methods (Injury/Contact/
 *     Ingested/Inhaled) apply, parsed straight from the book's own
 *     "Type" column (several poisons carry more than one, e.g. Hag's
 *     Grasp is Ingested/Injury — both are toggled on).
 *   - `poison.attackFormula` — the book's own "d20+##" potency roll.
 *   - `poison.effectFormula`/`effectResource` — the damage/MP-loss dice
 *     parsed out of the effect text where the poison deals any (e.g.
 *     Black Adder Venom's "2d6", Hag's Grasp's "4d6 MP"); left blank for
 *     a Break-Gauge/status-only poison (e.g. Basilisk Venom).
 *   - `poison.removalDC` — the book's own "Requires a DC ## Medicine
 *     check to remove" line.
 *   - Death Fog (the one Inhaled poison in this table) also gets
 *     `area: {shape: "circle", size: 1}` — the book prints no range for
 *     Inhaled poisons, so this defaults to a 1-square burst at the point
 *     placed, same as the item sheet's own default; edit as needed.
 *   Every poison's full effect text (including each one's own
 *   "Otherwise, half damage/effect on a miss" clause, where printed) is
 *   still preserved in its description in full. The miss clause, Break
 *   Gauge steps (persistent) and the "4+ steps down → status" rider are
 *   automated via poison.missEffect / breakGaugeSteps / gaugeStatus;
 *   one-off riders (e.g. Basilisk Venom's half speed) are still by hand.
 *
 * SCOPING DECISIONS — Spell Scrolls, Orchestral Scores, and Poisons all
 * have real book mechanics beyond "an item with a description":
 *   - Scrolls/Scores: used with the Arcane Study / Bardic Study technick
 *     to permanently learn the named spell/performance, and are consumed
 *     on use. That's a "study to learn, then consume" subsystem this
 *     system doesn't have yet (item-class-feature.mjs's own
 *     grantItemUuids/grantFeatureItems() mechanism is the closest
 *     existing thing, but it's built specifically for level-triggered
 *     class-feature grants, not player-initiated item consumption) — out
 *     of scope for this macro. Each scroll/score's description spells out
 *     exactly what studying and consuming it does, in full, so a GM can
 *     run it manually (or a future macro/button could automate it later).
 *   - Poisons now DO have real automation (see above) — applying one to
 *     a weapon, rolling its attack/effect, and (for Injury) triggering
 *     automatically on a weapon hit are all wired up. Still manual: the
 *     Medicine check to remove an active poison (surfaced as a reminder
 *     only), and the "half on a miss" clause noted above.
 * Ask if you'd like any of these turned into further automation.
 *
 * Safe to re-run: every item is matched by (type, name) first and reused
 * rather than duplicated, and every folder is reused if it already
 * exists. Re-running this macro does NOT retroactively update poison
 * items you already created with an earlier version of this macro (it
 * only creates what's missing) — see "Update Poisons" (a separate, small
 * macro) if you already ran this before the Poison fields existed.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Create General Equipment"), set
 *      Macro Type to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro. It reports how many were created/skipped in a
 *      chat message and the console (F12).
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  // ----- Folders: "Consumables & Resources" parent, nested subfolders -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const rootFolder = await getOrCreateFolder("Consumables & Resources");

  const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
  const iconSlug = name => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // Resources share icons by the word in their name that says what they are.
  const RESOURCE_ICONS = [
    [/bone/i, "bone"], [/crystal|magicite|zodiac stone/i, "crystal"], [/fang/i, "fang"],
    [/feather|plume/i, "feather"], [/heart/i, "heart"], [/horn/i, "horn"], [/scale|chitin/i, "scale"],
    [/herb|bulb/i, "herb"], [/root/i, "root"], [/wood/i, "wood"], [/dust/i, "dust"],
    [/eye/i, "eye"], [/holy water/i, "holy-water"], [/flesh|tail|ectoplasm/i, "flesh"]
  ];
  function gearIcon(folder, item) {
    switch (folder[0]) {
      case "General Equipment": return `${ICON_DIR}/gear/${iconSlug(item.name)}.svg`;
      case "Orchestral Scores": return `${ICON_DIR}/gear/score.svg`;
      case "Poisons": return `${ICON_DIR}/gear/poison.svg`;
      case "Potions": return `${ICON_DIR}/gear/potion.svg`;
      case "Spell Scrolls": return `${ICON_DIR}/gear/scroll.svg`;
      case "Resources": {
        const match = RESOURCE_ICONS.find(([re]) => re.test(item.name));
        return `${ICON_DIR}/resource/${match?.[1] ?? "default"}.svg`;
      }
    }
    return undefined;
  }

  const ENTRIES = [
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Candle",
      "type": "gear",
      "img": "icons/svg/light.svg",
      "system": {
        "description": "<p>Light Source (p.246): visibility 1 square, 4 hours.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 0,
        "containerId": "",
        "dividerId": "",
        "category": "light",
        "availability": "common",
        "light": { "radius": 1, "hours": 4, "lit": false, "burnLeft": 0 }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Torch",
      "type": "gear",
      "img": "icons/svg/light.svg",
      "system": {
        "description": "<p>Light Source (p.246): visibility 4 squares, 2 hours.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 0,
        "containerId": "",
        "dividerId": "",
        "category": "light",
        "availability": "common",
        "light": { "radius": 4, "hours": 2, "lit": false, "burnLeft": 0 }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Lantern",
      "type": "gear",
      "img": "icons/svg/light.svg",
      "system": {
        "description": "<p>Light Source (p.246, Lamp/Lantern): visibility 6 squares, 12 hours.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 0,
        "containerId": "",
        "dividerId": "",
        "category": "light",
        "availability": "common",
        "light": { "radius": 6, "hours": 12, "lit": false, "burnLeft": 0 }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Adventurer's Pack",
      "type": "gear",
      "system": {
        "description": "<p>This bag contains all of the necessary tools and items an adventurer would need for travel, that being a canteen, rope, flint and steel, etc.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "common",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Alchemy Kit",
      "type": "gear",
      "system": {
        "description": "<p>This small box contains everything an alchemist needs to practice their craft. Required to use the Alchemy skill. Failing an Alchemy check by 5 or more while using this item moves it -1 step on the the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 350,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "uncommon",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Bait",
      "type": "gear",
      "system": {
        "description": "<p>This enticing mixture makes animals more agreeable. When used, beasts are treated as 1 step friendlier when making a Persuasion check. This item is consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "common",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Magick Bag",
      "type": "gear",
      "system": {
        "description": "<p>This bag is far more spacious on the inside than it would appear. Grants +10 bulk while in your inventory.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 5000,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "epic",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Magick Pouch",
      "type": "gear",
      "system": {
        "description": "<p>This small pouch is able to hold a surprising number of items for its size. Grants +5 bulk while in your inventory.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "exotic",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Medical Kit",
      "type": "gear",
      "system": {
        "description": "<p>This box contains all the neccesary components needed to treat a multitude of injuries and ailments. Required to use the Medicine skill. Has 5 uses before needing to be replaced.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 250,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "rare",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Smith's Tools",
      "type": "gear",
      "system": {
        "description": "<p>Tools of the trade, required by any smith hoping to forge arms and armour. Required to use the Smithing skill. Failing a Smithing check by 5 or more while using this item moves it -1 step on the the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 300,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "common",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Survival Kit",
      "type": "gear",
      "system": {
        "description": "<p>This pack contains a number of items and supplies one would need for exploring the wilds. Required for some aspects of the Survival skill.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "common",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Tent",
      "type": "gear",
      "system": {
        "description": "<p>A large tent, fit for a small party of adventurers. Provides up to 4 characters with appropriate shelter needed to gain natural healing while in the wild.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "common",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "General Equipment"
    ],
    "item": {
      "name": "Thieves' Tools",
      "type": "gear",
      "system": {
        "description": "<p>Any thief worth his weight in stolen goods has a set of these. Required to use the Disable skill. Failing a Disable check by 5 or more while using this item moves it -1 step on the the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "general",
        "availability": "common",
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Adamantite",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 35,
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Mythril",
            "quantity": 1
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Ancient Bone",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 35,
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Cursed Bone",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Dragon Bone",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Poison Bulb",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 20,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Chitin",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Earth Crystal",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 20,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Fire Crystal",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 20,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Ice Crystal",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 20,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Storm Crystal",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 20,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Crysteel",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Adamantite",
            "quantity": 1
          },
          "material2": {
            "name": "Obsidian",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Ectoplasm",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Evil Eye",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Beast Fang",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Vampyre Fang",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Poison Fang",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Angel Feather",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Great Feather",
            "quantity": 1
          },
          "material2": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Great Feather",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Daemon Flesh",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Putrid Flesh",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Daemon Heart",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Dragon Heart",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Gigas Heart",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Magick Herb",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 15,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Giant Hide",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Beast Horn",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Daemon Horn",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Unicorn Horn",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Magicite",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 15,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Beast Mane",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Moondust",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Mythril",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 25,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Obsidian",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 25,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Orichalcum",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 30,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Phoenix Plume",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Fae Wood",
            "quantity": 3
          },
          "material2": {
            "name": "Fire Crystal",
            "quantity": 3
          },
          "material3": {
            "name": "Great Feather",
            "quantity": 3
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Magick Root",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 15,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Beast Scale",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Dragon Scale",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Stardust",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Zodiac Stone",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Earth Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Fire Crystal",
            "quantity": 1
          },
          "material3": {
            "name": "Ice Crystal",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Daemon Tail",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Silk Thread",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Holy Water",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": null,
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Magicite",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Fae Wood",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 25,
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Corrupted Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Resources"
    ],
    "item": {
      "name": "Corrupted Fae Wood",
      "type": "material",
      "system": {
        "description": "",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "gatherDC": 20,
        "crafting": {
          "skill": "",
          "dc": null,
          "material1": {
            "name": "",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Health Potion",
      "type": "gear",
      "system": {
        "description": "<p>Restores 10 HP upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Hi-Potion",
      "type": "gear",
      "system": {
        "description": "<p>Restores 40 HP upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 150,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Herb",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Mega-Potion",
      "type": "gear",
      "system": {
        "description": "<p>Restores 160 HP upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 450,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magick Herb",
            "quantity": 3
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Ether",
      "type": "gear",
      "system": {
        "description": "<p>Restores 5 MP upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Hi-Ether",
      "type": "gear",
      "system": {
        "description": "<p>Restores 20 MP upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 300,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magicite",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Mega-Ether",
      "type": "gear",
      "system": {
        "description": "<p>Restores 80 MP upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 900,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Magicite",
            "quantity": 3
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Elixir",
      "type": "gear",
      "system": {
        "description": "<p>Restores all HP, MP, and moves to the top of the Break Gauge. This includes persistent conditions.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 15000,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Phoenix Plume",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Ambrosia",
      "type": "gear",
      "system": {
        "description": "<p>Removes zombify and all curses upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1500,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Panacea",
      "type": "gear",
      "system": {
        "description": "<p>Removes blind, silence, and all poisons upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Ammonia Salt",
      "type": "gear",
      "system": {
        "description": "<p>Restores 1/4 maximum HP and moves +1 step on the Break Gauge. Only works on unconscious creatures.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Pistoja Powder",
      "type": "gear",
      "system": {
        "description": "<p>Removes petrify upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 80,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Golden Sap",
      "type": "gear",
      "system": {
        "description": "<p>Removes silence upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Antidote",
      "type": "gear",
      "system": {
        "description": "<p>Removes all poisons upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Elfwort",
      "type": "gear",
      "system": {
        "description": "<p>Removes blind upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Philter",
      "type": "gear",
      "system": {
        "description": "<p>Removes sleep upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Handkercher",
      "type": "gear",
      "system": {
        "description": "<p>Removes oil and drench upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Silk Thread",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Moonwort",
      "type": "gear",
      "system": {
        "description": "<p>Removes paralysis and slow upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Snowdrop",
      "type": "gear",
      "system": {
        "description": "<p>Removes confusion upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Remedy",
      "type": "gear",
      "system": {
        "description": "<p>Removes disease upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Potions"
    ],
    "item": {
      "name": "Mandrake Root",
      "type": "gear",
      "system": {
        "description": "<p>Removes toad upon use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "potion",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Basilisk Venom",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+15.</p><p>Should the poison's attack roll (d20+15) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge and their speed is reduced by 1/2 until the start of their next turn. If the target is 4 or more steps down the Break Gauge, they become petrified. Requires a DC 20 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Poison Fang",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": true,
            "contact": false,
            "ingested": false,
            "inhaled": false
          },
          "attackFormula": "1d20+15",
          "effectFormula": "",
          "effectResource": "hp",
          "removalDC": 20,
          "missEffect": "none",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "petrified",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Black Adder Venom",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+15.</p><p>Should the poison's attack roll (d20+15) beat a target's Fort Defence, the target takes 2d6 unaspected damage and moves -1 persistent step on the Break Gauge. Otherwise, the target takes half damage and does not move down the Break Gauge. Requires a DC 20 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Poison Fang",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": true,
            "contact": false,
            "ingested": false,
            "inhaled": false
          },
          "attackFormula": "1d20+15",
          "effectFormula": "2d6",
          "effectResource": "hp",
          "removalDC": 20,
          "missEffect": "half",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Black Lotus Extract",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Contact. <strong>Attack:</strong> d20+25.</p><p>Should the poison's attack roll (d20+25) beat a target's Fort Defence, the target takes 8d6 unaspected damage and moves -2 persistent steps on the Break Gauge. Otherwise, the target takes half damage and moves -1 persistent step on the Break Gauge. Requires a DC 30 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3000,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Poison Bulb",
            "quantity": 3
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": false,
            "contact": true,
            "ingested": false,
            "inhaled": false
          },
          "attackFormula": "1d20+25",
          "effectFormula": "8d6",
          "effectResource": "hp",
          "removalDC": 30,
          "missEffect": "half",
          "breakGaugeSteps": 2,
          "breakGaugePersistent": true,
          "gaugeStatus": "",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Dark Leaf Oil",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Ingested. <strong>Attack:</strong> d20+10.</p><p>Should the poison's attack roll (d20+10) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge. If the target is 4 or more steps down the Break Gauge, they are put to sleep. Requires a DC 15 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Poison Bulb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": false,
            "contact": false,
            "ingested": true,
            "inhaled": false
          },
          "attackFormula": "1d20+10",
          "effectFormula": "",
          "effectResource": "hp",
          "removalDC": 15,
          "missEffect": "none",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "asleep",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Deadly Nightshade",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Ingested. <strong>Attack:</strong> d20+25.</p><p>Should the poison's attack roll (d20+25) beat a target's Fort Defence, the target takes 6d6 unaspected damage and moves -1 persistent step on the Break Gauge. Otherwise, the target takes half damage and does not move down the Break Gauge. Requires a DC 30 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material2": {
            "name": "Poison Bulb",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": false,
            "contact": false,
            "ingested": true,
            "inhaled": false
          },
          "attackFormula": "1d20+25",
          "effectFormula": "6d6",
          "effectResource": "hp",
          "removalDC": 30,
          "missEffect": "half",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Death Fog",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Inhaled. <strong>Attack:</strong> d20+20.</p><p>Should the poison's attack roll (d20+20) beat a target's Fort Defence, the target takes 2d6 unaspected damage and moves -1 persistent step on the Break Gauge. Otherwise, the target takes half damage and does not move down the Break Gauge. Requires a DC 25 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Poison Bulb",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": false,
            "contact": false,
            "ingested": false,
            "inhaled": true
          },
          "attackFormula": "1d20+20",
          "effectFormula": "2d6",
          "effectResource": "hp",
          "removalDC": 25,
          "missEffect": "half",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "",
          "gaugeStatusAt": 4
        },
        "area": {
          "shape": "circle",
          "size": 1
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Hag's Grasp",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Ingested/Injury. <strong>Attack:</strong> d20+15.</p><p>Should the poison's attack roll (d20+15) beat a target's Fort Defence, the target loses 4d6 MP and moves -1 persistent step on the Break Gauge. Otherwise, the target only lose half the MP and does not move down the Break Gauge. If the target is 4 or more steps down the Break Gauge, they become silenced. Requires a DC 25 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Poison Bulb",
            "quantity": 1
          },
          "material2": {
            "name": "Magicite",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": true,
            "contact": false,
            "ingested": true,
            "inhaled": false
          },
          "attackFormula": "1d20+15",
          "effectFormula": "4d6",
          "effectResource": "mp",
          "removalDC": 25,
          "missEffect": "half",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "silenced",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Kingsbane",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Ingested. <strong>Attack:</strong> d20+20.</p><p>Should the poison's attack roll (d20+20) beat a target's Fort Defence, the target moves -2 persistent steps on the Break Gauge. Otherwise, the target only moves -1 persistent step. If the target is 5 steps down the Break Gauge, they die. Requires a DC 20 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Poison Bulb",
            "quantity": 1
          },
          "material2": {
            "name": "Poison Fang",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": false,
            "contact": false,
            "ingested": true,
            "inhaled": false
          },
          "attackFormula": "1d20+20",
          "effectFormula": "",
          "effectResource": "hp",
          "removalDC": 20,
          "missEffect": "half",
          "breakGaugeSteps": 2,
          "breakGaugePersistent": true,
          "gaugeStatus": "dead",
          "gaugeStatusAt": 5
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Manticore Venom",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+10.</p><p>Should the poison's attack roll (d20+10) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge. If the target is 4 or more steps down the Break Gauge, they become blinded. Requires a DC 15 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Poison Fang",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": true,
            "contact": false,
            "ingested": false,
            "inhaled": false
          },
          "attackFormula": "1d20+10",
          "effectFormula": "",
          "effectResource": "hp",
          "removalDC": 15,
          "missEffect": "none",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "blinded",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Poisons"
    ],
    "item": {
      "name": "Widow's Kiss",
      "type": "gear",
      "system": {
        "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+10.</p><p>Should the poison's attack roll (d20+10) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge. If the target is 4 or more steps down the Break Gauge, they become paralysed. Requires a DC 15 Medicine check to remove.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "category": "poison",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Poison Fang",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "poison": {
          "types": {
            "injury": true,
            "contact": false,
            "ingested": false,
            "inhaled": false
          },
          "attackFormula": "1d20+10",
          "effectFormula": "",
          "effectResource": "hp",
          "removalDC": 15,
          "missEffect": "none",
          "breakGaugeSteps": 1,
          "breakGaugePersistent": true,
          "gaugeStatus": "paralysed",
          "gaugeStatusAt": 4
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Champion's Virelai",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Champion's Virelai</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 40,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Beast Scale",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Knight's Paeon",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Knight's Paeon</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 40,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Beast Mane",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Savage Scherzo",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Savage Scherzo</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 40,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Poison Fang",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Chanter's Etude",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Chanter's Etude</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 120,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Valor Minne",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Valor Minne</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 120,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Mythril",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Vigil's Overture",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Vigil's Overture</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 120,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Beast Horn",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Corrival's Requiem",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Corrival's Requiem</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 360,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Putrid Flesh",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Mage's Ballad",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Mage's Ballad</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 360,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Vagrant's Threnody",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Vagrant's Threnody</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 360,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Arrow Aubade",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Arrow Aubade</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1080,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Great Feather",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Jack Tar Chantey",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Jack Tar Chantey</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1080,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Dragon Bone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Mourning Elegy",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Mourning Elegy</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1080,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Beau Capriccio",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Beau Capriccio</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3240,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Gigas Heart",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Knave's Madrigal",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Knave's Madrigal</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3240,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Orchestral Scores"
    ],
    "item": {
      "name": "Scamp's Nocturne",
      "type": "gear",
      "system": {
        "description": "<p>Learn the bardic performance <strong>Scamp's Nocturne</strong>, via the Bardic Study technick. Studying a score takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3240,
        "containerId": "",
        "dividerId": "",
        "category": "score",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Aphasia",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Aphasia</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Darkness",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Darkness</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Vampyre Fang",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Torpor",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Torpor</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Vampyre Fang",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Mire",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Mire</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Putrid Flesh",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Sap",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Sap</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Corrode",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Corrode</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Ancient Bone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Expiry",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Expiry</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Entomb",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Entomb</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Ancient Bone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Infest",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Infest</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Putrid Flesh",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Maim",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Maim</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Void",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Void</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Daemon Flesh",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Miasma",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Miasma</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Black Magick Scrolls"
    ],
    "item": {
      "name": "Black Hole",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Black Hole</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Evil Eye",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Haste",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Haste</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Beast Mane",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Inertia",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Inertia</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Silk Thread",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Gravity",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Gravity</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Great Feather",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Invisibility",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Invisibility</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Fear",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Fear</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Chitin",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Metamorphosis",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Metamorphosis</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Beast Scale",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Muddle",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Muddle</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Repose",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Repose</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Levitation",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Levitation</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Phase",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Phase</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Teleport",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Teleport</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Charm",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Charm</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Evil Eye",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Blue Magick Scrolls"
    ],
    "item": {
      "name": "Polymorph",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Polymorph</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Dragon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Boulder",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Boulder</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Earth Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Shockwave",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Shockwave</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Giant Hide",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Quake",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Quake</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Gigas Heart",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Cataclysm",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Cataclysm</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Entangle",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Entangle</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Overgrowth",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Overgrowth</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Magick Root",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Succession",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Succession</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Wind Slash",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Wind Slash</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Tempest",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Tempest</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Great Feather",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Whirlwind",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Whirlwind</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Great Feather",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Windburst",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Windburst</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Aqua Blast",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Aqua Blast</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Tidal Wave",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Tidal Wave</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Green Magick Scrolls"
    ],
    "item": {
      "name": "Torrent",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Torrent</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Ember",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Ember</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Scorching Strike",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Scorching Strike</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Flamethrower",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Flamethrower</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Fireball",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Fireball</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 3
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Firestorm",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Firestorm</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Obsidian",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Inferno",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Inferno</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Shock",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Shock</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Galvanic Strike",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Galvanic Strike</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Chain Lightning",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Chain Lightning</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Lightning Bolt",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Lightning Bolt</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 3
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Thunderstorm",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Thunderstorm</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Mythril",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Ark Blast",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Ark Blast</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Icicle",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Icicle</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Gelid Strike",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Gelid Strike</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Frost Wave",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Frost Wave</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Ice Blast",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Ice Blast</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 3
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Blizzard",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Blizzard</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "Red Magick Scrolls"
    ],
    "item": {
      "name": "Whiteout",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Whiteout</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Protect",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Protect</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Shell",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Shell</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Ward",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Ward</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Barrier",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Barrier</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Cleanse",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Cleanse</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Dispel",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Dispel</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magick Root",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Banish",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Banish</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Angel Feather",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Cure",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Cure</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 60,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magick Herb",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Healing Wind",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Healing Wind</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magick Root",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Regen",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Regen</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Unicorn Horn",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Curatio",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Curatio</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Magick Herb",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Illuminate",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Illuminate</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Faith",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Faith</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Mend",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Mend</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Mythril",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Revive",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Revive</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 540,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Phoenix Plume",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Smite",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Smite</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 180,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Holy",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Holy</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1620,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Holy Water",
            "quantity": 2
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  },
  {
    "folder": [
      "Spell Scrolls",
      "White Magick Scrolls"
    ],
    "item": {
      "name": "Luminescence",
      "type": "gear",
      "system": {
        "description": "<p>Learn the spell <strong>Luminescence</strong>, via the Arcane Study technick. Studying a scroll takes a number of minutes equal to 10 minus your Int modifier (minimum 1). Consumed when used.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4860,
        "containerId": "",
        "dividerId": "",
        "category": "scroll",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Angel Feather",
            "quantity": 1
          },
          "material2": {
            "name": "",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        }
      }
    }
  }
];

  // Resolve each entry's folder path (array of segment names) to a folder id,
  // creating and caching folders (including nested ones) as needed.
  const folderCache = new Map(); // "A>B>C" -> Folder
  async function resolveFolder(pathSegments) {
    const key = pathSegments.join(">");
    if (folderCache.has(key)) return folderCache.get(key);
    let parentId = rootFolder.id;
    let folder = rootFolder;
    let builtKey = "";
    for (const segment of pathSegments) {
      builtKey = builtKey ? `${builtKey}>${segment}` : segment;
      if (folderCache.has(builtKey)) {
        folder = folderCache.get(builtKey);
      } else {
        folder = await getOrCreateFolder(segment, parentId);
        folderCache.set(builtKey, folder);
      }
      parentId = folder.id;
    }
    folderCache.set(key, folder);
    return folder;
  }

  const existingKeys = new Set(game.items.map(i => `${i.type}::${i.name}`));
  const toCreate = [];
  const skipped = [];
  const countsByFolder = {};

  for (const { folder, item } of ENTRIES) {
    const key = `${item.type}::${item.name}`;
    if (existingKeys.has(key)) {
      skipped.push(item.name);
      continue;
    }
    const targetFolder = await resolveFolder(folder);
    toCreate.push({ ...item, img: item.img ?? gearIcon(folder, item), folder: targetFolder.id });
    const topLabel = folder.join(" > ");
    countsByFolder[topLabel] = (countsByFolder[topLabel] ?? 0) + 1;
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const breakdown = Object.entries(countsByFolder)
    .map(([name, count]) => `${name}: ${count}`)
    .join(", ");

  const message = `<div class="last-arc-attack"><strong>Create General Equipment</strong>`
    + `<div class="attack-note">Created ${created.length} item${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + (breakdown ? `<div class="attack-note">${breakdown}</div>` : "")
    + `<div class="attack-note">Filed into the Consumables & Resources folder (with a subfolder per category) in the Items sidebar — drag any onto a character or NPC sheet.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create General Equipment:", { created: created.map(i => i.name), skipped, countsByFolder });
})();
