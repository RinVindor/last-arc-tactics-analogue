/**
 * Last Arc: Tactics Analogue — Create Equipment (Chapter 7: Equipage)
 * -----------------------------------------------------------------------
 * Creates every piece of equipment from the Chapter 7 stat tables as
 * World Items: Weapons (Axes, Bludgeons, Bows, Crossbows, Knives,
 * Polearms, Staves, Swords), Ammunition (Arrows, Bolts), Shields, Armour
 * (Light/Heavy/Mystic), Instruments, Accessories, and Prosthetic Limbs —
 * 309 items in all. Everything is filed into an "Equipment" folder, with
 * one subfolder per category underneath it (Axes, Bludgeons, ... Shields,
 * Light Armour, Heavy Armour, Mystic Armour, Instruments, Accessories,
 * Prosthetics) — 17 subfolders total.
 *
 * Every item sets the Availability field (item-equipment-base.mjs) from
 * the book's own Common/Uncommon/.../Mythic rating, and a Crafting
 * recipe (Skill, DC, and up to 3 Material slots with quantities) parsed
 * from the book's own "Smithing: DC ##(materials)" / "Alchemy: DC
 * ##(materials)" line — both are now real, dedicated fields on every
 * equipment item's sheet (see the Object Statistics section), not just
 * text in the description. A one-of-a-kind Legendary/Mythic item whose
 * line reads "Smithing: N/A" / "Alchemy: N/A" is left with a blank
 * recipe (no Skill set) rather than a DC-less one, since the book means
 * it genuinely cannot be crafted at all.
 *
 * Safe to re-run: every item is matched by (type, name) first and reused
 * rather than duplicated, and every folder is reused if it already
 * exists.
 *
 * NOT covered by this macro (a deliberate scoping decision — none of
 * these map onto one of this system's existing physical-equipment item
 * types the way the categories above do): Potions, Magick Scrolls,
 * Orchestral Scores, Mounts, general "Items"/Resource gear, and the
 * crafting Resources (Mythril, Fae Wood, etc.) — the last of those
 * especially, since item-material.mjs's own numeric bonus fields
 * (durabilityBonus, atkBonus, damageDiceBonus, etc.) are this system's
 * own original invention, not something the book defines per-material,
 * so seeding them would mean inventing balance numbers rather than
 * transcribing the book's own. Ask if you'd like any of those covered
 * next.
 *
 * INTERPRETIVE CHOICES — the book's equipment tables don't map 1:1 onto
 * this system's item schemas in a few places; here's what this macro
 * does and why:
 *   - A weapon's Weapon Skill and handedness aren't printed directly —
 *     they're derived from its Size column per Chapter 7's own Weapon
 *     Sizes rule (Small = light/1-handed-or-light skill, Medium =
 *     1-handed, Large = 2-handed), except Bows and Crossbows, which are
 *     always set to handedness "two" / Weapon Skill "ranged" regardless
 *     of size (Bows explicitly "always require 2 hands to fire,
 *     regardless of size"; Crossbows follow the same real-world logic).
 *     Shields get the same Size-derived skill on their own new `skill`
 *     field (item-armor.mjs), per Chapter 7's Shield Sizes rule — Tiny
 *     is 2 sizes below a Medium wielder (mandatory light skill), Small
 *     is 1 size below (light shield, defaults to the 1-handed option),
 *     Medium is standard (1-handed), Large is heavy (2-handed; the
 *     wielder's own 15-Str override for Heavy Shields is applied
 *     dynamically at roll time in actor.mjs, since it depends on the
 *     wearer, not the shield).
 *   - Attack Attribute: melee weapons and Bows use Str (Bows explicitly
 *     "apply the wielder's Str modifier to damage"); Crossbows use Agi
 *     ("do not apply the wielder's Str to damage" — precision over
 *     power); Staves use Mnd, since they're the spellcaster's weapon and
 *     Mnd governs Spellcraft, rather than Str.
 *   - A couple of weapons print a dual damage type ("Piercing or
 *     Slashing") or literally "See Text" (a few unique Staves) — the
 *     item's `damage.type` is set to a sensible primary/default and a
 *     one-line note is added to Properties so the choice/exception isn't
 *     silently lost.
 *   - Shields print a "Block Bonus" column with no matching field
 *     anywhere on the armor data model (which only has Reflex/Fortitude
 *     Defence bonuses and Damage Reduction) — folded into the
 *     description as "Block Bonus: +N" rather than misapplied to
 *     Reflex Defence.
 *   - Instruments don't print a Category (string/wind/percussion/voice/
 *     other) column at all — inferred per-instrument from its name (a
 *     Lute/Harp/Lyre/Rebec/Sarangi is "string", a Horn/Flute/Cornette/
 *     Aulos is "wind", etc.).
 *   - Accessories print a "Slot" column (Neck, Finger, Waist, Feet,
 *     Head, Hands, Eyes, Wrist, Chest, Ears) that doesn't match this
 *     system's Category choices (ring/amulet/belt/cloak/boots/gloves/
 *     headwear/other) 1:1 — mapped where there's an obvious fit (Neck→
 *     amulet, Finger→ring, Waist→belt, Feet→boots, Head→headwear,
 *     Hands→gloves) and left as "other" where there isn't (Eyes, Wrist,
 *     Chest, Ears).
 *   - Prosthetics don't print a limb-type column — inferred from each
 *     item's own name ("Hand, Hook" → hand, "Leg, Peg" → leg, etc.).
 *
 * ALSO IN THIS UPDATE (not the macro itself, but what makes the above
 * possible): item-equipment-base.mjs gained `availability` and
 * `crafting` fields (shared by every equipment item type, shown on
 * every equipment item's sheet); item-armor.mjs gained a `skill` field
 * for shields; and the Block reaction (dice.mjs) now reads the actually
 * equipped shield's size-derived skill and this actor's Shield
 * Proficiency technick (base -10 cumulative block penalty, -5 with
 * Shield Proficiency, -2 with the Shield Expert talent; a flat -5 to
 * shield rolls without Shield Proficiency) instead of a hardcoded
 * "1-Handed" skill and a flat, proficiency-blind -5 step.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Create Equipment"), set
 *      Macro Type to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro. It reports how many were created/skipped in a
 *      chat message and the console (F12) — this is a big one (309
 *      items), so it may take a few seconds.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  // ----- Folders: "Equipment" parent, one subfolder per category -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const equipmentFolder = await getOrCreateFolder("Equipment");

  const ENTRIES = [
  {
    "folder": "Axes",
    "item": {
      "name": "Stone Hatchet",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>A primitive stone hatchet, commonly used by less civilized and sophisticated groups. When you roll a natural 1 on an attack roll, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6-1",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Handaxe",
      "type": "weapon",
      "system": {
        "description": "<p>This light, 1-handed axe makes for a very handy tool, as well as an easy-to-use weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Battleaxe",
      "type": "weapon",
      "system": {
        "description": "<p>A traditional and versatile war axe. Medium creatures may treat this weapon as either a 1-handed or 2-handed weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Broadaxe",
      "type": "weapon",
      "system": {
        "description": "<p>This large, 2-handed axe, while made primarily for chopping and hewing, is oft used in times of war by militia and conscripts.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Francisca",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"blockPenalty","value":-2}],
        "description": "<p>A deadly handaxe designed to shatter shields. Targets suffer a -2 penalty to block or parry this weapon. Additionally, when thrown, each explosive damage die generates 2 additional dice, rather than 1.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+1",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Orcish Tabar",
      "type": "weapon",
      "system": {
        "description": "<p>Used primarily by the Orcs, who favour large, powerful swings. While wielded in one hand, medium creatures double the damage bonus of the Mighty Strikes technick.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+1",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Earth Chopper",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"fae"}],
        "description": "<p>A powerful axe forged by the giants with the sole intent of destroying the faewood. Fae are treated as weak against this weapon’s damage.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Corrupted Fae Wood",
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
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+1",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Greataxe",
      "type": "weapon",
      "system": {
        "description": "<p>This massive 2-handed axe is favoured by strong warriors. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Bandit’s Bhuj",
      "type": "weapon",
      "system": {
        "description": "<p>An axe-knife fitted to a long haft, favoured by bandits and brigands. When you hit a flanked or flat-footed target, you may reroll all 1’s on damage dice, keeping the second result.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Beast Horn",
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
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Epsilon",
      "type": "weapon",
      "system": {
        "description": "<p>A wide headed axe, found in the exotic lands of Altaeria. When you use the Mighty Strikes technick, each explosive damage die generates 2 additional dice, rather than 1.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Orichalcum",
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
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Headsman’s Axe",
      "type": "weapon",
      "system": {
        "description": "<p>An axe forged for the sole purpose of execution. Should your attack roll beat both a target’s Ref and Fort Defence, there is a 10% chance (10 or less on d%) that the target is immediately reduced to 0 HP. This does not kill the target unless the damage beat the target’s Threshold. This is a death effect.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Adamantite",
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
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Ogre Killer",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"giant"}],
        "description": "<p>This large axe was forged by the fae to topple the giants threatening their realm. Giants are treated as weak against this weapon’s damage. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "Mythril",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+3",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Dwarven Warpick",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"construct"}],
        "description": "<p>A dwarven-made pickaxe, used to break down heavy, durable foes. Constructs are treated as weak against this weapon’s damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Adamantite",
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
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Crystal Parashu",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"elemental"}],
        "description": "<p>This enchanted battleaxe was imbued with the power of the djinn. Elementals are treated as weak against this weapon’s damage. Medium creatures may treat this weapon as either a 1-handed or 2-handed weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Crysteel",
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
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+3",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Acha de Armas",
      "type": "weapon",
      "system": {
        "description": "<p>This versatile long axe bears a large spike at its tip. When you use the Mighty Strikes technick, each explosive damage die generates 2 additional dice, rather than 1. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Berserker’s Labrys",
      "type": "weapon",
      "system": {
        "description": "<p>This cursed weapon is mighty and terrible, for any who wield it may not be able to discern friend from foe. You may combo when using the Cleave technick. Requires 15 Str to wield. Cursed Item: There is a 20% chance (20 or less on d%) that you become confused at the start of each turn. This ignores immunity. Characters with the Berserkergang class feature enter a berserk rage instead of becoming confused.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+4",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Golden Axe",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"beatRefFortDice","dice":2},{"kind":"altDamageType","damageType":"light"}],
        "description": "<p>This legendary axe is one of the 9 divine artefacts, passed down from the gods themselves. Golden Axe’s damage is treated as holy against targets either immune, resistant, or weak to holy damage. Additionally, should your attack roll beat the target’s Ref and Fort Defence, it deals +2 damage dice. Evil creatures may not utilize Golden Axe’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 36100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "axes",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+5",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Axes",
    "item": {
      "name": "Ragnarok",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakPerExplosion","when":"cleave"},{"kind":"altDamageType","damageType":"dark"}],
        "description": "<p>This legendary greataxe, forged from the fires of war and turmoil, spreads destruction on a massive scale. Ragnarok’s damage is treated as dark against targets either immune, resistant, or weak to dark damage. Additionally, when you use the Cleave technick, the target(s) is moved -1 step on the Break Gauge for each explosive die. Targets cannot be moved to the bottom of the Break Gauge by this effect, unless the damage beat their Threshold. This is a death effect. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 40900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "axes",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+5",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Goblin Club",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>This dinky little club is hardly effective, but extremely cheap. When you roll a natural 1 on an attack roll, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6-1",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Bronze Mace",
      "type": "weapon",
      "system": {
        "description": "<p>This simple light mace is both affordable and easy to use.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Iron Hammer",
      "type": "weapon",
      "system": {
        "description": "<p>A cheap and simple light hammer.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Sledgehammer",
      "type": "weapon",
      "system": {
        "description": "<p>A large, 2-handed hammer.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Flanged Mace",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"blockPenalty","value":-2}],
        "description": "<p>A war mace forged to break the enemy’s guard. Targets suffer a -2 penalty to block or parry this weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+1",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Warhammer",
      "type": "weapon",
      "system": {
        "description": "<p>A hammer forged for the purposes of battle. Medium creatures may treat this as either a 1-handed or 2-handed weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+1",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Oaken Club",
      "type": "weapon",
      "system": {
        "description": "<p>A large, spiked club made from sturdy oak.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Great Hammer",
      "type": "weapon",
      "system": {
        "description": "<p>A powerful 2-handed weapon, perfect for smashing enemies into dust. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Spiked Flail",
      "type": "weapon",
      "system": {
        "description": "<p>A spiked metal ball, fastened to the end of a chain. You may use the appropriate weapon skill in place of the Unarmed skill when using the Trip technick. Additionally, use this weapon’s damage in place of your unarmed damage when used with the Throw technick. Small creatures may treat this as either a 1-handed or 2-handed weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Coldsteel Cudgel",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"ice","status":"drenched"}],
        "description": "<p>This icy mace emits a piercing cold energy. This weapon’s damage is treated as cold against targets either immune, resistant, or weak to cold damage, or targets that are drenched.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+2",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Doom Flail",
      "type": "weapon",
      "system": {
        "description": "<p>A cursed flail that hits with great power. You may use the appropriate weapon skill in place of the Unarmed skill when using the Trip technick. Additionally, use this weapon’s damage in place of your unarmed damage when used with the Throw technick. Cursed Item: Should your attack miss or otherwise be negated, you must immediately reroll the attack against an ally in reach or yourself, if no ally is in reach.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Daemon Horn",
            "quantity": 2
          },
          "material2": {
            "name": "Daemon Tail",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d8+3",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Ore Hammer",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"fire","status":"oiled"}],
        "description": "<p>A large, dwarven hammer bearing searing red runes. This weapon’s damage is treated as fire against targets either immune, resistant, or weak to fire damage, or targets that are oiled.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Obsidian",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+3",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Gigas Mallet",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"blockPenalty","value":-2}],
        "description": "<p>This massive hammer packs the power of a giant in each hit. Targets suffer a -2 penalty to block or parry this weapon. Additionally, should your attack roll beat both a target’s Ref and Fort Defence, the Bull Rush technick may be applied to the attack, even without charging. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Gigas Heart",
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
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+3",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Bone Club",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"weaponDamageDice","value":-2}],
        "description": "<p>A cursed bone taken from the leg of an ancient and corrupted being. Should your attack roll beat both a target’s Ref and Fort Defence, the target becomes diseased and zombified. Cursed Item: This weapon deals -2 damage dice on all successful attacks.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Ancient Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material3": {
            "name": "Ectoplasm",
            "quantity": 1
          }
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+3",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Bec de Corbin",
      "type": "weapon",
      "system": {
        "description": "<p>This versatile long hammer has a sharp beak that concentratres the force of a blow. When you use the Mighty Strikes technick, each explosive damage die generates 2 additional dice, rather than 1. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+4",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Blunt or Piercing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Calamity Greatmaul",
      "type": "weapon",
      "system": {
        "description": "<p>This massive hammer bears a terrible curse that brings calamity to both wielder and victim alike. This weapon’s damage dice explode on the result of an 8 or higher. Requires 15 Str to wield. Cursed Item: This weapon automatically misses on the result of a natural 15 or less.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Adamantite",
            "quantity": 2
          },
          "material2": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+4",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Mjolnir",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"lightning","status":"drenched"}],
        "description": "<p>This legendary hammer is said to have been created by Altair, the Wreckager. Mjolnir’s damage is treated as electric against targets either immune, resistant, or weak to electric damage, or targets that are drenched. Additionally, Mjolnir may be treated as a thrown weapon, regardless of your size, and returns to your hand at the end of your turn. Lastly, when thrown, each explosive damage die generates 2 additional dice, rather than 1.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 36100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "bludgeons",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+5",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bludgeons",
    "item": {
      "name": "Sharur",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"light"}],
        "description": "<p>This legendary great mace is one of the 9 divine artefacts. Sharur’s is treated as holy against targets either immune, resistant, or weak to holy damage. Additionally, should your attack roll beat both a target’s Ref and Fort Defence, the target becomes flat-footed and may take no actions until the start of your next turn. This is a stun. Evil creatures may not utilize Sharur’s special qualities. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 40900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "bludgeons",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+5",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Bronze Knife",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>This cheap knife is common amongst beggars and peasants, as it is an extremely cheap weapon for self-defence. When you roll a natural 1 on an attack roll, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4-1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Dagger",
      "type": "weapon",
      "system": {
        "description": "<p>A simple, yet effective, dagger.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Field Khukuri",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"situationalSkill","skill":"survival","value":2,"label":"gathering materials with a survival kit"}],
        "description": "<p>An oddly curved knife favoured by hunters and scouts. This weapon may be used with a survival kit, granting you a +2 bonus toward Survival checks made to gather materials.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+1",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Poisoner’s Stiletto",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"poisonAttack","value":2}],
        "description": "<p>A long, narrow blade allows the dagger to be plunged deep into its victim, ensuring the poison’s efficacy. Poisons applied to this weapon gain a +2 bonus to their attack roll.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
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
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Mythril Dagger",
      "type": "weapon",
      "system": {
        "description": "<p>This ornate dagger was forged using mythril, making it extremely light and easy to wield. You suffer no penalty when using the Rapid Strike technick.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Thieves’ Jambiya",
      "type": "weapon",
      "system": {
        "description": "<p>A curved dagger, favoured by pickpockets and cutthroats. Whenever you attempt to steal from a target you damaged within the same turn, you may reroll your d%, keeping the second result.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Imp Knife",
      "type": "weapon",
      "system": {
        "description": "<p>This strange, red knife bears a wicked edge. Should your attack roll beat both a target’s Ref and Will Defence, the target becomes silenced.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+3",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Main-Gauche",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"parryBonus","value":2}],
        "description": "<p>An ornate parrying dagger, favoured by duellists. You gain a +2 bonus on attack rolls made to parry.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Mythril",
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
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Assassin’s Kard",
      "type": "weapon",
      "system": {
        "description": "<p>These shadowy blades are said to be the favoured weapons of a secret syndicate of assassins. Once per encounter, as a free action, you may choose to treat a target as flanked against all attacks made with this weapon until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Moondust",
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
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Sacrificial Dagger",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"weaponDamageDice","value":-2}],
        "description": "<p>The twisted blade of this sinister kris is corrupted by pure evil. All damage dealt by this weapon is unaspected. Additionally, it gains a bonus to damage rolls equal to the highest level creature this weapon has killed. Cursed Item: This weapon deals -2 damage dice on all successful attacks.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Daemon Horn",
            "quantity": 2
          },
          "material2": {
            "name": "Obsidian",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Sword Breaker",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"parryBreak","margin":5}],
        "description": "<p>This intricate dagger is forged with a number of deep serrations, allowing the user to catch and break a foes weapon. Whenever you parry a melee attack made with a weapon and beat the opponent’s attack roll by 5 or more, the opponent’s weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Misericorde",
      "type": "weapon",
      "system": {
        "description": "<p>The narrow blade of this stiletto was designed to easily bypass the gaps in armour. This weapon ignores all DR granted by armour against enemies that are flat-footed or otherwise denied their Agi to Ref Defence.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Adamantite",
            "quantity": 1
          },
          "material2": {
            "name": "Moondust",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Necromancer’s Athame",
      "type": "weapon",
      "system": {
        "description": "<p>This dark ceremonial dagger is imbued with sinister, necrotic energy. Should your attack roll beat both a target’s Ref and Fort Defence, the target becomes zombified.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 2
          },
          "material2": {
            "name": "Putrid Flesh",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Orichalcum Dirk",
      "type": "weapon",
      "system": {
        "description": "<p>This enchanted dagger appears to be forged with an ancient, long-lost metal. Should your attack roll beat both a target’s Ref and Fort Defence, there is a 15% chance (15 or less on d%) that the target becomes petrified.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Orichalcum",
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
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Gandring",
      "type": "weapon",
      "system": {
        "description": "<p>A wicked blade cured in the blood of a powerful daemon. It will turn on its wielder, should they fail to satiate its bloodlust. All humanoids are treated as weak to Gandring’s damage. Cursed Item: Failing to deal damage with Gandring by the end of your turn causes you to take 2d4+5 unaspected damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Knives",
    "item": {
      "name": "Carnwenhan",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"light"}],
        "description": "<p>A legendary dagger, said to be the counterpart to Caliburn, and one of the 9 divine artefacts. Carnwhenhan’s damage is treated as holy against targets either immune, resistant, or weak to holy damage. Additionally, should you spend a hero point to reroll or add to an attack roll, the hero point is refunded if the attack still misses. Evil creatures may not utilize Carnwhenhan’s special qualities.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "knives",
        "skill": "lightWeapon",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d4+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Garden Fork",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>Grandly nicknamed the “peasant’s lance,” these trusty pitchforks have defended countless fields, chickens, and occasionally—entire realms. Whenever you roll a natural 1 on an attack roll, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "polearms",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d6-1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Javelin",
      "type": "weapon",
      "system": {
        "description": "<p>A short spear made for throwing. May be treated as a thrown weapon regardless of your size.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "polearms",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d6",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Spear",
      "type": "weapon",
      "system": {
        "description": "<p>A simple polearm that grants the wielder reach. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Boar Spear",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"chargeCounter"}],
        "description": "<p>This short-hafted spear was designed to skewer charging beasts. You may make a counterattack against a creature that charges into your threatened area.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "polearms",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d6+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Knight’s Lance",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"chargeDieSize","faces":10,"mounted":true}],
        "description": "<p>A proper lance befitting a mounted champion. When making a mounted charge, this weapon’s damage dice become d10’s. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Brandestoc",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"reachAdjacentStep","value":1}],
        "description": "<p>A large polearm with as much blade as haft. When attacking adjacent targets, reduce the penalty to -2, or suffer no penalty if you have the Pole Fighter technick. This weapon requires 17 Str to be wielded 1-handed by medium creatures and may not be wielded by small creatures. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Trident",
      "type": "weapon",
      "system": {
        "description": "<p>This bronze short spear bears a three-pronged head. May be treated as a thrown weapon regardless of your size. When thrown, each explosive damage die generates 2 additional dice, rather than 1.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "polearms",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d6+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Flame Partisan",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"fire","status":"oiled"}],
        "description": "<p>This enchanted spear emits an aura of intense heat. This weapon’s damage is treated as fire against targets either immune, resistant, or weak to fire damage, or targets that are oiled. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Flame Crystal",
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
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Storm Spear",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"lightning","status":"drenched"}],
        "description": "<p>This enchanted spear sparks with electrical energy. This weapon’s damage is treated as electric against targets either immune, resistant, or weak to electric damage, or targets that are drenched. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Ice Lance",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"ice","status":"drenched"}],
        "description": "<p>An enchanted lance emanating an aura of bitter cold. This weapon’s damage is treated as cold against targets either immune, resistant, or weak to cold damage, or targets that are drenched. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Mythril Glaive",
      "type": "weapon",
      "system": {
        "description": "<p>This elegant polearm bears a curved mythril blade at its head. You suffer no penalty when using the Rapid Strike technick. This weapon requires 17 Str to be wielded 1-handed by medium creatures and may not be wielded by small creatures. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Mythril",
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
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Beastmaster’s Ankus",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"situationalSkill","skill":"persuasion","value":2,"label":"against a beast"}],
        "description": "<p>This shortspear bears a large hook, used to better train and command beasts. You gain a +2 bonus to Persuasion checks made against beasts. Additionally, as a reaction, if your pet is targeted by a fear or mind effect; you may make a Persuasion check, using the check in place of your pet’s Will Defence. The pet must be within line of sight of you to gain the benefit of this effect.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material2": {
            "name": "Mythril",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "polearms",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d6+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Daemon Spear",
      "type": "weapon",
      "system": {
        "description": "<p>This cursed spear feeds off the life force of its wielder in exchange for great power. This weapon grants you reach 2. Cursed Item: Whenever this weapon deals damage to a creature, you take 1d6 unaspected damage.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Daemon Tail",
            "quantity": 1
          },
          "material2": {
            "name": "Evil Eye",
            "quantity": 1
          },
          "material3": {
            "name": "Obsidian",
            "quantity": 1
          }
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Halberd",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"unseatAnyAttack"}],
        "description": "<p>A versatile polearm, bearing both axe and spear at its head. Should your attack roll beat both a target’s Ref and Fort Defence, the Unseat technick may be applied to the attack, even though it is not a counterattack. This weapon grants you reach 2. This weapon requires 17 Str to be wielded 1-handed by medium creatures and may not be wielded by small creatures.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Gae Bolg",
      "type": "weapon",
      "system": {
        "description": "<p>A long-lost spear of myth; said to have been wielded by a child hero, yet it requires immense strength to wield. Should your attack roll beat both a target’s Ref and Fort Defence, the target is weak to Gae Bolg’s damage. When this effect triggers, the damage ignores immunity and resistance. Medium creatures require a 17 Str to wield Gae Bolg 2-handed or 19 Str to wield 1-handed, while small creatures require a 17 Str to wield Gae Bolg 2-handed.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "polearms",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d6+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Ascalon",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"chargeDice","value":2,"mounted":true},{"kind":"slayer","category":"dragon"}],
        "description": "<p>This legendary lance is known as the mighty slayer of dragons. Dragons are treated as weak against Ascalon’s damage. Additionally, mounted charges deal +2 dice of damage. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Longinus",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakPerExplosion","when":"charge"},{"kind":"altDamageType","damageType":"light"}],
        "description": "<p>This legendary bident is one of the 9 divine relics. Longinus’ damage is treated as holy against targets either immune, resistant, or weak to holy damage. Additionally, when charging, the target is moved -1 step on the Break Gauge for each explosive die. Targets cannot be moved to the bottom of the Break Gauge by this effect, unless the damage beat their Threshold. This is a stun. This weapon grants you reach 2. This weapon requires 17 Str to be wielded 1-handed by medium creatures and may not be wielded by small creatures. Evil creatures may not utilize Longinus’ special qualities.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 36100,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Polearms",
    "item": {
      "name": "Gungnir",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"dark"}],
        "description": "<p>This dark, malevolent spear is said to be carried by the pale rider of death. Gungnir’s damage is treated as dark against targets either immune, resistant, or weak to dark damage. Additionally, should your attack roll beat both the target’s Ref and Will Defence, the target becomes cursed with withering. This weapon grants you reach 2.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 40900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "polearms",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d8+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Copper Sword",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>This shortsword is forged from copper, making it both very cheap and very weak. When you roll a natural 1 on an attack, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6-1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Steel Broadsword",
      "type": "weapon",
      "system": {
        "description": "<p>This short sword bears a much wider and sturdier blade than other weapons of its like.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Longsword",
      "type": "weapon",
      "system": {
        "description": "<p>A common but reliable sword, favoured by many for self-defence. Medium creatures may treat this as either a 1-handed or 2-handed weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Rapier",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"situationalSkill","skill":"deception","value":2,"label":"to feint"}],
        "description": "<p>A light thrusting sword favoured by duellists. You gain a +2 to Deception checks made to feint. Small creatures may treat this as either a 1-handed or light weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Claymore",
      "type": "weapon",
      "system": {
        "description": "<p>A large greatsword, favoured by warriors who want more slaughter per swing. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Gladius",
      "type": "weapon",
      "system": {
        "description": "<p>This short, bronze blade pairs perfectly with a shield, favoured by warriors who throw themselves into the thick of battle. When you block an attack with a shield, treat the attacker as flat-footed against the next attack you make against them with this weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Falchion",
      "type": "weapon",
      "system": {
        "description": "<p>A 1-handed slashing weapon built for powerful swings. While wielded in one hand, medium creatures double the damage bonus of the Mighty Strikes technick.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+1",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Mythril Blade",
      "type": "weapon",
      "system": {
        "description": "<p>This special elven blade is extremely light and quick. You takes no penalty when using the Rapid Strike technick.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Blood Sword",
      "type": "weapon",
      "system": {
        "description": "<p>This crimson blade feasts on the blood of the innocent, though it readily feeds on the wielder when unsatiated. When you damage another living creature with this weapon, you heal an amount of HP equal to the target’s Vit modifier (minimum 1). Medium creatures may treat this as either a 1-handed or 2-handed weapon. Cursed Item: When you roll a natural 1, you move –1 persistent step on the Break Gauge. This condition persists for the duration of the encounter.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Vampyre Fang",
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
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Zweihander",
      "type": "weapon",
      "system": {
        "description": "<p>A massive greatsword of epic size. Only the strongest of warriors may wade into battle with this fearsome blade. Requires 17 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Coral Sword",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"lightning","status":"drenched"}],
        "description": "<p>Made from fulgurite, this misnomer comes from the hilt’s odd shape. This weapon’s damage treated as electric against targets either immune, resistant, or weak to electric damage, or targets that are drenched.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Flametongue",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"fire","status":"oiled"}],
        "description": "<p>This special blade was forged in the shape of a dragon’s forked tongue and radiates intense heat. This weapon’s damage is treated as fire against targets either immune, resistant, or weak to fire damage, or targets that are oiled.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Ice Brand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"ice","status":"drenched"}],
        "description": "<p>This enchanted blade emanates a freezing aura of cold that cuts to the bone. This weapon’s damage is treated as cold against targets either immune, resistant, or weak to cold damage, or targets that are drenched.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Phantom Edge",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"undead"}],
        "description": "<p>A blade forged with the intent of extinguishing the horrific undead. Undead are treated as weak against damage from this weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Ectoplasm",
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
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Estoc",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"counterBreakThreshold","value":-10}],
        "description": "<p>A thrusting sword with a thick, triangular “blade”. Counterattacks treat the target’s Break Threshold as 10 lower. Additionally, small creatures may treat this as either as a 1-handed or light weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Dancing Sabre",
      "type": "weapon",
      "system": {
        "description": "<p>A deadly scimitar that pairs perfectly with the art of blade dancing. When you attack in the same turn you used the Perform Dance skill, each explosive damage die generates 2 additional dice, rather than 1. Additionally, small creatures may treat this as either a 1-handed or light weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Mythril",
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
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+3",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Flamberge",
      "type": "weapon",
      "system": {
        "description": "<p>A greatsword with a serpentine blade. Creatures moved down the Break Gauge by this weapon cannot start and finish a recovery action within the same turn. This effect persists until the creature reaches the top of the Break Gauge. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Adamantite",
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
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Fencing Sabre",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"counterExplodeDice","value":2}],
        "description": "<p>A duelling sword, great for exploiting openings. When making counterattacks, each explosive damage die generates 2 additional dice, rather than 1. Medium creatures may treat this as a light or 1-handed weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Mythril",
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
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Psycho Edge",
      "type": "weapon",
      "system": {
        "description": "<p>This bizarre bastard sword seems to drive its victims mad. Should your attack roll beat both the target’s Ref and Will Defence, the target becomes confused. Medium creatures may treat this as either a 1-handed or 2-handed weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Corrupted Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Double-Edge",
      "type": "weapon",
      "system": {
        "description": "<p>This cursed blade craves violence, be it against its victims or the wielder themselves. When you attack, each explosive damage die generates 2 additional dice, rather than 1. Requires 17 Str to wield. Cursed Item: When this weapon deals damage, you suffer an amount of unaspected damage equal to 1/4 the damage dealt.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "2 Adamantite",
            "quantity": 1
          },
          "material2": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+2",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Hell Sabre",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"celestial"}],
        "description": "<p>This accursed sword was cured in the corrupted blood of a powerful daemon. Celestials are treated as weak against damage from this weapon.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "2d6+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Dragon Slayer",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"dragon"}],
        "description": "<p>A mighty sword, forged to smite dragons. Dragons are treated as weak against damage from this weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Dragon Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Dragon Heart",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Daemonsbane",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"infernal"}],
        "description": "<p>A sword forged with the sole purpose of slaying daemons. Infernals are treated as weak against damage from this weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Adamantite",
            "quantity": 1
          },
          "material2": {
            "name": "Angel Feather",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Ancient Sword",
      "type": "weapon",
      "system": {
        "description": "<p>This long-forgotten weapon bears an eroded bronze blade. Should your attack roll beat both a target’s Ref and Fort Defence, there is a 15% chance (15 or less on d%) that the target becomes petrified.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 36100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Orichalcum",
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
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+4",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Runeblade",
      "type": "weapon",
      "system": {
        "description": "<p>A strange greatsword adorned with a number of magickal runes. Whenever you deal damage with both this weapon and a spell at the same time, the spell generates 2 additional damage dice per exploding die, rather than 1. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 40900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Crysteel",
            "quantity": 2
          },
          "material2": {
            "name": "Zodiac Stone",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+3",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Durandal",
      "type": "weapon",
      "system": {
        "description": "<p>Known as the treaty blade, this massive, indestructible sword was a gift to the Centaur from Lagryss as a symbol of their unbreakable support. No source of DR or resistance may reduce Durandal’s damage to less than half. Additionally, Durandal cannot be moved down the Break Gauge by any means. Requires 19 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 46000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d12+5",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Tyrfing",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"dark"}],
        "description": "<p>The corruptive power of this cursed sword preys upon pride and fear, slowly twisting the heart and mind of any foolish enough to take it up—until it consumes them entirely. Tyrfing’s damage ignores DR and is treated as dark against targets either immune, resistant, or weak to dark damage. Additionally, when you kill a creature with Tyrfing, you immediately gain a hero point. Requires 15 Str to wield. Cursed Item: Whenever Tyrfing grants you a hero point, roll 1d6. On the result of a 6, your ethos shifts 1 step toward corrupt evil. If you are already corrupt evil, you instead lose control of your character... forever.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 51400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "swords",
        "skill": "twoHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "2d10+5",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Swords",
    "item": {
      "name": "Caliburn",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"light"}],
        "description": "<p>This legendary blade was forged by the celestials themselves and is one of the 9 divine artefacts. Caliburn’s damage is treated as holy against targets that are immune, resistant, or weak to holy damage. Additionally, when you spend a hero point to reroll or add to an attack roll, the hero point is immediately refunded if the attack hits. Medium creatures may treat this as either a 1-handed or 2-handed weapon. Evil creatures may not utilize Caliburn’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 57100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "swords",
        "skill": "oneHanded",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "2d8+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type: Piercing or Slashing (wielder's/GM's choice).",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Wizard’s Wand",
      "type": "weapon",
      "system": {
        "description": "<p>A simple wand favoured by aspiring magick users.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4",
          "type": "fire",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Faerie Wand",
      "type": "weapon",
      "system": {
        "description": "<p>A magickal wand, imbued with the luck of the fae. Once per day, you may reroll your Spellcraft check, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4",
          "type": "slashing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Gaia Wand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"green","damageType":"physical","dice":1}],
        "description": "<p>This old wand carries within it the power of nature. When you cast a green magick spell that deals physical damage, it deals +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Fire Wand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"red","damageType":"fire","dice":1}],
        "description": "<p>A small wand infused with the power of fire. When you cast a red magick spell that deals fire damage, it deals +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 0,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4",
          "type": "fire",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Nimbus Wand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"red","damageType":"lightning","dice":1}],
        "description": "<p>A small wand charged with electrical energy. When you cast a red magick spell that deals electric damage, it deals +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4+1",
          "type": "lightning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Ice Wand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"red","damageType":"ice","dice":1}],
        "description": "<p>A small wand imbued with a seething cold energy. When you cast a red magick spell that deals cold damage, it deals +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4+1",
          "type": "ice",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Terra Rod",
      "type": "weapon",
      "system": {
        "description": "<p>A short staff imbued with the power of nature. When you cast a green magick spell that deals physical damage, you may reroll your damage dice, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Earth Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Pyrosceptre",
      "type": "weapon",
      "system": {
        "description": "<p>This golden sceptre is adorned with red gems that seethe with an intense heat. When you cast a red magick spell that deals fire damage, you may reroll your damage dice, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 1,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6",
          "type": "fire",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Thunder Rod",
      "type": "weapon",
      "system": {
        "description": "<p>This powerful rod crackles with an intense electrical charge. When you cast a red magick spell that deals electric damage, you may reroll your damage dice, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+1",
          "type": "lightning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Glacial Rod",
      "type": "weapon",
      "system": {
        "description": "<p>This silver sceptre emits a biting cold. When you cast a red magick spell that deals cold damage, you may reroll your damage dice, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+1",
          "type": "ice",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Bone Wand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"black","damageType":"dark","dice":1}],
        "description": "<p>This dark wand was crafted from the cursed bone of an ancient revenant. When you cast a black magick spell that deals dark damage, it deals +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Evil Eye",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4+2",
          "type": "dark",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Holy Wand",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"white","damageType":"light","dice":1}],
        "description": "<p>A wand enchanted with divine power. When you cast a white magick spell that deals holy damage, it deals +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material2": {
            "name": "Unicorn Horn",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4+2",
          "type": "light",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Sage’s Staff",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"green","damageType":"physical","perDie":1}],
        "description": "<p>A staff made from magickal, petrified wood. When you cast a green magick spell that deals physical damage, it deals +1 point of damage per damage die.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Chitin",
            "quantity": 1
          },
          "material2": {
            "name": "Earth Crystal",
            "quantity": 1
          },
          "material3": {
            "name": "Fae Wood",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Stardust Wand",
      "type": "weapon",
      "system": {
        "description": "<p>This strange wand appears to be otherworldly. Targets suffer a –2 penalty to their Will Defence against your blue magick spells.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Stardust",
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
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "light",
        "damage": {
          "formula": "3d4+3",
          "type": "ice",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Inferno Staff",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"red","damageType":"fire","perDie":1}],
        "description": "<p>A powerful staff infused with the fiery wrath of Sirius. When you cast a red magick spell that deals fire damage, it deals +1 point of damage per damage die.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "Obsidian",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 2,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+1",
          "type": "fire",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Storm Staff",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"red","damageType":"lightning","perDie":1}],
        "description": "<p>A special staff charged with the mighty power of the storm. When you cast a red magick spell that deals electric damage, it deals +1 point of damage per damage die.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Storm Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "Mythril",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+2",
          "type": "lightning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Aurora Staff",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"red","damageType":"ice","perDie":1}],
        "description": "<p>This staff radiates a chilling cold from a glowing blue crystal. When you cast a red magick spell that deals cold damage, it deals +1 point of damage per damage die.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "Mythril",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+2",
          "type": "ice",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Prism Rod",
      "type": "weapon",
      "system": {
        "description": "<p>An odd sceptre that allows one to better bend reality to their will. Targets suffer a –2 penalty to their Fort Defence against your blue magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Moondust",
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
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+2",
          "type": "lightning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Heretic’s Rod",
      "type": "weapon",
      "system": {
        "description": "<p>A dark sceptre favoured by apostates and cultists. When you cast a black magick spell that deals dark damage, you may reroll your damage dice, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material2": {
            "name": "Evil Eye",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+3",
          "type": "dark",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Empyrean Sceptre",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellBreakRecovery","school":"white","value":1}],
        "description": "<p>This golden sceptre pulses with a divine power, increasing a healer’s capabilities. If a white magick spell you cast would move a target up the Break Gauge, the target moves an aditional +1 step up the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Angel Feather",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 3,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+3",
          "type": "light",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Rune Sceptre",
      "type": "weapon",
      "system": {
        "description": "<p>An extremely rare and powerful arcane sceptre, said to greatly amplify any elemental spells channelled through it. When you cast a red magick spell that deals elemental damage, you may reroll 1’s on damage dice until the result of a 2 or higher is achieved. Ranged attacks may deal your choice of cold, electric, or fire damage.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Crysteel",
            "quantity": 1
          },
          "material2": {
            "name": "Zodiac Stone",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+3",
          "type": "unaspected",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type varies — see description.",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Daemon Staff",
      "type": "weapon",
      "system": {
        "description": "<p>This accursed staff grants great power to those willing to pay its price. When you deal dark damage with this weapon or a black magick spell, reroll all results of 1, until the result of a 2 or higher is achieved. Cursed Item: You take an amount of unaspected damage equal to the number of rerolls made this way.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "Daemon Tail",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+3",
          "type": "dark",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Bishop’s Crosier",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"white","damageType":"light","perDie":1}],
        "description": "<p>A holy staff adorned with celestial iconography. When you cast a white magick spell that deals holy damage, it deals +1 point of damage per damage die.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Angel Feather",
            "quantity": 1
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+3",
          "type": "light",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Summoner’s Lathi",
      "type": "weapon",
      "system": {
        "description": "<p>An ancient staff that holds a strong connection to the Primals. Aeons under your control may reroll Spellcraft checks, keeping the second result, even if worse. This weapon’s damage type changes to match the summoned Aeon’s affinity or non-Aeon elemental’s unarmed damage type, until unsummoned.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material2": {
            "name": "Zodiac Stone",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+4",
          "type": "bludgeoning",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Staff of the Magi",
      "type": "weapon",
      "system": {
        "description": "<p>A powerful staff reserved for only the greatest of mages. When casting a red magick spell, each explosive damage die generates 2 additional dice, rather than 1. Ranged attacks may deal your choice of cold, electric, or fire damage.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 31600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Crysteel",
            "quantity": 2
          },
          "material2": {
            "name": "Zodiac Stone",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 4,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+4",
          "type": "unaspected",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type varies — see description.",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Thyrsus",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellDamage","school":"green","dice":2,"situational":true,"label":"Casting outdoors? (+2 dice of damage)"}],
        "description": "<p>This legendary staff was cut from the sacred tree of Myrth by the very archdruids who make up its form. Whenever you cast a green magick spell that deals physical damage, each explosive damage die generates 2 additional dice, rather than 1. Additionally, while outdoors, your green spells deal +2 dice of damage. Ranged attacks may deal your choice of blunt, piercing, or slashing damage.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 36100,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+5",
          "type": "unaspected",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "Damage type varies — see description.",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Was-sceptre",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellTargetDefence","school":"black","defence":"fortitude","value":-2},{"kind":"altDamageType","damageType":"dark"}],
        "description": "<p>Also known as the sceptre of domination, this legendary artifact holds a terrible power over all forces of chaos and darkness. When you cast a non-white magick spell that deals damage, its damage is treated as dark against any target either immune, resistant, or weak to dark damage. Additionally, targets suffer a -2 to their Fort Defence against your black spells. Good creatures may not utilize the Was-Sceptre’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 40900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "staves",
        "skill": "oneHanded",
        "attackAttribute": "mnd",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "one",
        "damage": {
          "formula": "3d6+5",
          "type": "dark",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Staves",
    "item": {
      "name": "Nehushtan",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"spellTargetDefence","school":"white","defence":"will","value":-2},{"kind":"altDamageType","damageType":"light"}],
        "description": "<p>This legendary staff is said to be blessed by the Goddess herself and is one of the 9 divine artefacts. When you cast a non-black magick spell that deals damage, Nehushtan’s damage is treated as holy against target’s either immune, resistant, or weak to holy damage. Additionally, targets suffer a -2 to their Will Defence against your white magick spells. Evil creatures may not utilize Nehushtan’s special qualities.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 46000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "staves",
        "skill": "twoHanded",
        "attackAttribute": "mnd",
        "attackBonus": 5,
        "ranged": false,
        "handedness": "two",
        "damage": {
          "formula": "3d8+5",
          "type": "light",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Goblin Bow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>A pitiful excuse of a bow, stringed together by savage goblins. It is extremely weak and cheap but will do in a pinch. When you roll a natural 1 on an attack, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6-1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Short Bow",
      "type": "weapon",
      "system": {
        "description": "<p>A cheap and effective bow, suitable for beginners.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Longbow",
      "type": "weapon",
      "system": {
        "description": "<p>This reliable and effective bow is favoured by most archers and marksmen.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Great Bow",
      "type": "weapon",
      "system": {
        "description": "<p>A sizeable bow with an incredible draw weight. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Scout’s Bow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"stealthSnipe","value":-5}],
        "description": "<p>A small bow favoured by scouts and skirmishers, as it aids them in concealing their location. The wielder only suffers a -5 penalty to Stealth checks made to hide after making a ranged attack, rather than the normal -10.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
          "material1": {
            "name": "Moondust",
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
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Aevis Striker",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","fly":true}],
        "description": "<p>A bow designed to take down flying creatures. Creatures with a natural fly speed are treated as weak against damage from this weapon. This is true even if said creature loses their fly speed due to another effect.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 1,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Orcish Warbow",
      "type": "weapon",
      "system": {
        "description": "<p>A deadly bow created by orcs to cripple their prey. Creatures moved down the Break Gauge by this weapon cannot start and finish a recovery action within the same turn. This effect persists until the creature reaches the top of the Break Gauge. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "2 Beast Horn",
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
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Recurve Bow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"mountedRangedStep","value":1}],
        "description": "<p>A bow designed for mounted combat. Reduces ranged attack penalties while mounted by 1 step (-10 to -5, -5 to -2, or -2 to 0).</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 2,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Traitorous Bow",
      "type": "weapon",
      "system": {
        "description": "<p>A cursed bow that fills the mind of its wielder with paranoia and schemes. Cursed Item: Should you ever miss an attack, there is a 20% chance (20 or less on d%) you must immediately reroll your attack against the nearest ally in range.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Daemon Horn",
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
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "3d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Siege Bow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"blockPenalty","value":-2}],
        "description": "<p>A powerful great bow that packs immense force into each shot. When your attack roll beats both a target’s Ref and Fort Defence, the target is moved 2 squares directly away from you. Additionally, any attempts to negate the attack suffer a -2 penalty. Requires 15 Str to use.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 3,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Elven Bow",
      "type": "weapon",
      "system": {
        "description": "<p>A carefully crafted bow of elven make, designed for firing multiple arrows in rapid succession. You suffer no penalties when using the Rapid Shot technick.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material2": {
            "name": "Mythril",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Composite Bow",
      "type": "weapon",
      "system": {
        "description": "<p>A bow created using various materials and components, allowing for a greater arrow velocity. This bow doubles your Str modifier to damage.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 4,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Pinaka",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"ammoSaver","rapidShotMp":2,"volleyMp":12}],
        "description": "<p>A legendary bow that can fire a volley of arrows with a single shot. Its rival is the famed crossbow: Sarnga. You may spend 2 MP to reduce the ammunition needed to use the Rapid Shot technick to 1, or 12 MP to reduce the ammunition needed to use the Volley talent to 1.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Gandiva",
      "type": "weapon",
      "system": {
        "description": "<p>A legendary, indestructible bow said to be lost to time. No source of DR or resistance may reduce Gandiva’s damage to less than half. Additionally, Gandiva cannot be moved down the Break Gauge by any means.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Bows",
    "item": {
      "name": "Failnaught",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"critRange","attack":"ranged","value":1,"ammo":"Light Arrows"},{"kind":"rerollNatural1"}],
        "description": "<p>This legendary bow is one of the 9 divine artefacts. You don’t miss on a natural 1, instead rerolling until a natural 2 or higher is achieved. Additionally, when shooting a light arrow, your critical range is increased by 1 (19-20). This stacks with other abilities and items that increase your critical range. Requires 15 Str to wield. Evil creatures may not utilize Failnaught’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "bows",
        "skill": "ranged",
        "attackAttribute": "str",
        "attackBonus": 5,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": true,
          "bolt": false,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 0,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Slingbow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>A simple, sling power crossbow. When you roll a natural 1 on an attack, this weapon moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 50,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6-1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 1,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Hand Crossbow",
      "type": "weapon",
      "system": {
        "description": "<p>This small crossbow is easy to conceal, making it a favoured weapon for assassins and spies.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 5,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Crossbow",
      "type": "weapon",
      "system": {
        "description": "<p>A standard repeater crossbow.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 15,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Wallarmbrust",
      "type": "weapon",
      "system": {
        "description": "<p>A large, heavy crossbow.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 0,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 10,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Bolt-Thrower",
      "type": "weapon",
      "system": {
        "description": "<p>This small hand crossbow is able to fire in rapid succession without issue. You suffer no penalties when using the Rapid Shot technick.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 1,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 10,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Hunting Crossbow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"beast"}],
        "description": "<p>A crossbow built for the purpose of hunting game. Beasts are treated as weak against damage from this weapon.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 1,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 15,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Dwarven Crossbow",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"volleyStep","value":1}],
        "description": "<p>An advanced dwarven-made crossbow, able to fire a cluster of bolts in a single shot. You reduce the penalties to use the Volley talent by one step (-5 to -2, or -2 to 0).</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Orichalcum",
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
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 2,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10+1",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 20,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Arbalest",
      "type": "weapon",
      "system": {
        "description": "<p>A massive siege crossbow, retooled for mobile use. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 2,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d12",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 5,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Twin-Shot",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"twinShot"}],
        "description": "<p>A deadly hand crossbow favoured by assassins. When you make an attack with this weapon, roll twice. As long as one roll beats the target’s Ref Defence, you hit. Should both rolls hit, the attack deals +1 damage die. Each attack consumes both bolts.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 3,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d6+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 2,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Cranequin",
      "type": "weapon",
      "system": {
        "description": "<p>A powerful crossbow with a built-in crank mechanism.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 3,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "3d8+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 1,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Comitatus",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"volleyArea","width":2,"height":4}],
        "description": "<p>This ballista has been refashioned for mobile use. When using the Volley talent, you may target a 2x4 area, rather than the normal 2x2. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 3,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d12+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 5,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Gastraphetes",
      "type": "weapon",
      "system": {
        "description": "<p>This large, powerful crossbow can cripple targets with a single shot, its lengthy reload time a hinderance to follow-up shots. Should your ranged attack roll beat both the target’s Ref and Fort Defence, the target moves –1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 4,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10+2",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 1,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Wyrm Sniper",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"slayer","category":"dragon"}],
        "description": "<p>A massive crossbow built to take down mighty dragons. Dragons are treated as weak against damage from this weapon. Requires 15 Str to wield.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Dragon Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Dragon Heart",
            "quantity": 1
          },
          "material3": {
            "name": "Dragon Scale",
            "quantity": 1
          }
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 4,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d12+3",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 5,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Appleshot",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"stackingCrit","value":1}],
        "description": "<p>A famous crossbow used to overthrow a tyrant king, it is said to split its own bolts, able to hit the same spot repeatedly. Successful hits against a single target, that do not result in a critical hit, increase the critical range of Appleshot’s next attack against the same target by 1. This effect stacks with itself and lasts until a critical hit is achieved or a different target is attacked, whichever comes first.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 5,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d8+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 10,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Crossbows",
    "item": {
      "name": "Sarnga",
      "type": "weapon",
      "system": {
        "gearRules": [{"kind":"weakWhenAiming"}],
        "description": "<p>A legendary crossbow created to rival Pinaka—it focuses incredible power into a single shot. While aiming, your target is treated as weak against Sarnga’s damage.</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "crossbows",
        "skill": "ranged",
        "attackAttribute": "agi",
        "attackBonus": 5,
        "ranged": true,
        "handedness": "two",
        "damage": {
          "formula": "2d10+5",
          "type": "piercing",
          "explodeThreshold": 0,
          "explodeExtraDice": 1,
          "explodeExtraDiceActive": false
        },
        "range": {
          "value": 0,
          "units": "ft"
        },
        "properties": "",
        "equipped": false,
        "acceptedAmmo": {
          "arrow": false,
          "bolt": true,
          "bullet": false,
          "shot": false,
          "other": false
        },
        "capacity": 15,
        "loadedAmmoUuid": "",
        "loadedCount": 0,
        "selectedAmmoUuid": ""
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Wooden Arrows (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Basic arrows used for ranged attacks with bows.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 10,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "arrow",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Fire Arrows (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Deals fire damage to targets that are immune, resistant, or weak to fire damage, or targets that are oiled.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 40,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "arrow",
        "damageBonus": 0,
        "damageType": "fire"
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Shock Arrows (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Deals electric damage to targets that are immune, resistant, or weak to electric damage, or targets that are drenched.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 80,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "arrow",
        "damageBonus": 0,
        "damageType": "lightning"
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Ice Arrows (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Deals cold damage to targets that are immune, resistant, or weak to cold damage, or targets that are drenched.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 150,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "arrow",
        "damageBonus": 0,
        "damageType": "ice"
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Poisoned Arrows (10)",
      "type": "ammunition",
      "system": {
        "gearRules": [{"kind":"poisonAttack","value":2}],
        "description": "<p>Poisons applied to these arrows gain a +2 bonus to attack rolls.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 250,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Poison Fang",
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
        "category": "arrow",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Ensanguined Arrows (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>You’re healed an amount HP equal to the Vit modifier of each target you hit.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 350,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Vampyre Fang",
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
        "category": "arrow",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Assassin Arrows (10)",
      "type": "ammunition",
      "system": {
        "gearRules": [{"kind":"critRange","attack":"any","value":1}],
        "description": "<p>The critical range of your attacks increases by 1 (19-20).</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Cursed Bone",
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
        "category": "arrow",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Arrows",
    "item": {
      "name": "Light Arrows (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Deals holy damage to targets that are immune, resistant, or weak to holy damage.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 800,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Holy Water",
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
        "category": "arrow",
        "damageBonus": 0,
        "damageType": "light"
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Crossbow Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Basic bolts used for ranged attacks with crossbows.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 10,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Long Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Treat the target’s Break Threshold as 5 lower.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 40,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Lead Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Should your attack roll beat both the target’s Ref and Fort Defence, the target becomes slowed.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 80,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
          "material1": {
            "name": "Earth Crystal",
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
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Black Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Should your attack roll beat both the target’s Ref and Fort Defence, the target becomes blinded.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 150,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
          "material1": {
            "name": "Ectoplasm",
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
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Tranquil Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Should your attack roll beat both the target’s Ref and Fort Defence, the target becomes silenced.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 250,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Magick Root",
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
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Sapping Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Should your attack roll beat both the target’s Ref and Fort Defence, the target becomes paralysed.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 350,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Ectoplasm",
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
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Chaos Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Should your attack roll beat both the target’s Ref and Fort Defence, the target becomes confused.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Fae Wood",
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
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Bolts",
    "item": {
      "name": "Dark Bolts (10)",
      "type": "ammunition",
      "system": {
        "description": "<p>Deals dark damage to enemies that are immune, resistant, or weak to dark damage.</p>",
        "quantity": 1,
        "bulk": 0,
        "price": 800,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Cursed Bone",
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
        "category": "bolt",
        "damageBonus": 0,
        "damageType": ""
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Bronze Pelta",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"breakOnNatural1"}],
        "description": "<p>A light, crescent-shaped shield forged from bronze. When you roll a natural 1 on an attack, this shield moves -1 step on the Break Gauge.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "shield",
        "skill": "lightWeapon",
        "blockBonus": 0,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Targe",
      "type": "armor",
      "system": {
        "description": "<p>A round shield, larger than a buckler.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 300,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 0,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Heater Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockReroll","when":"oncePerEncounter","keep":"second"}],
        "description": "<p>This classic shield is a staple for soldiers and knights alike. Once per encounter, you may reroll a block attempt, keeping the second result, even if worse.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 0,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Orcish Madu",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"shieldBashDice","value":1},{"kind":"shieldBashType","damageType":"piercing"}],
        "description": "<p>Though tiny, this round shield is fitted with large horns or tusks. When using the Shield Bash technick, this shield deals +1 die of damage. Additionally, this shield deals piercing damage rather than blunt damage. Medium creatures may treat this as either a 1-handed or light shield.</p><p>Block Bonus: +1</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1300,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
          "material1": {
            "name": "Beast Horn",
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
        "category": "shield",
        "skill": "lightWeapon",
        "blockBonus": 1,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Aspis",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockReroll","when":"fightingDefensively","keep":"second"}],
        "description": "<p>A large round shield of ancient make, favoured by soldiers of old when using phalanx formations. When fighting defensively, you may reroll block attempts, keeping the second result, even if worse.</p><p>Block Bonus: +1</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 2100,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
          "material1": {
            "name": "Orichalcum",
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
        "category": "shield",
        "skill": "twoHanded",
        "blockBonus": 1,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Spiked Pavis",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"shieldBashDice","value":1},{"kind":"shieldBashType","damageType":"piercing"}],
        "description": "<p>This shield comes to a hard pointed spike on its bottom edge. When using the Shield Bash technick, this shield deals +1 die of damage. Additionally, this shield deals piercing damage rather than blunt damage.</p><p>Block Bonus: +1</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 1,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Duelling Buckler",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockNoPenaltyOnNatural","min":19}],
        "description": "<p>This little round shield is favoured by swashbucklers, duellists, and gladiators. Whenever you roll a natural 19 or 20 to block, you cumulate no block penalty.</p><p>Block Bonus: +2</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4300,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "shield",
        "skill": "lightWeapon",
        "blockBonus": 2,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Ecranche",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"noChargeBlockPenalty"},{"kind":"defenceVsUnseat","value":5},{"kind":"noShieldBashMounted"}],
        "description": "<p>A shield made specifically for mounted combat. You cumulate no block penalties while making a mounted charge. Additionally, you gain a +5 bonus to your Fort Defence against the Unseat technick. However, you may not use the Shield Bash technick while mounted. Medium creatures may treat this as either a 1-handed or light shield.</p><p>Block Bonus: +2</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 5700,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "shield",
        "skill": "lightWeapon",
        "blockBonus": 2,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "War-Door",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"fightDefensively","value":-2}],
        "description": "<p>This large tower shield helps protect the wielder from the worst of attacks. You suffer only a -2 penalty when fighting defensively, rather than the normal -5.</p><p>Block Bonus: +2</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 7300,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Adamantite",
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
        "category": "shield",
        "skill": "twoHanded",
        "blockBonus": 2,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Bone Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockBreakChance","chance":60},{"kind":"cursedTurnLoss","chance":15}],
        "description": "<p>A cursed shield assembled from skeletal remains. Successful blocks have 60% chance (60 or less on d%) of moving the attacker -1 step on the Break Gauge. This is a death effect. Cursed Item: At the start of each turn, there is a 15% chance (15 or less on d%) you become flat-footed and unable to take any actions until the start of your next turn.</p><p>Block Bonus: +2</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 9100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Cursed Bone",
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
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 2,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Ice Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockReroll","when":"damageType","keep":"higher","damageTypes":["ice"]},{"kind":"altDamageType","damageType":"ice","status":"drenched"}],
        "description": "<p>This enchanted shield is covered with magickal ice crystals. You may reroll block attempts against attacks and spells that deal cold damage, keeping the higher result. When using the Shield Bash technick, this shield’s damage is treated as cold against creatures either immune, resistant, or weak to cold damage, or targets that are drenched.</p><p>Block Bonus: +3</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 11100,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 3,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Storm Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockReroll","when":"damageType","keep":"higher","damageTypes":["lightning"]},{"kind":"altDamageType","damageType":"lightning","status":"drenched"}],
        "description": "<p>This magickal shield is imbued with a number of storm crystals. You may reroll block attempts against attacks and spells that deal electric damage, keeping the higher result. When using the Shield Bash technick, this shield’s damage is treated as electric against enemies immune, resistant, or weak to electric damage, or targets that are drenched.</p><p>Block Bonus: +3</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 13300,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 3,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Flame Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockReroll","when":"damageType","keep":"higher","damageTypes":["fire"]},{"kind":"altDamageType","damageType":"fire","status":"oiled"}],
        "description": "<p>Forged to resemble a burning flame, this shield is adorned with blazing crystals. You may reroll block attempts against attacks and spells that deal fire damage, keeping the higher result. When using the Shield Bash technick, this shield’s damage is treated as fire against enemies either immune, resistant, or weak to fire damage, or targets that are oiled.</p><p>Block Bonus: +3</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 15700,
        "containerId": "",
        "dividerId": "",
        "size": "small",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 3,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Mirror Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellEvasion","chance":20}],
        "description": "<p>This round shield has a magickal mirror on its face. You gain a 20% chance (20 or less on d%) to not be affected by a spell, including spells cast by allies. This percentage stacks with that provided from mirror mail.</p><p>Block Bonus: +4</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 18300,
        "containerId": "",
        "dividerId": "",
        "size": "tiny",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Mythril",
            "quantity": 2
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "shield",
        "skill": "lightWeapon",
        "blockBonus": 4,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Ogre Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"shieldBashDice","value":1},{"kind":"rerollNatural1"}],
        "description": "<p>This intimidating shield appears to grant the wielder greater strength when bashing. When using the Shield Bash technick, this shield deals +1 die of damage. Additionally, you may reroll natural 1s on block attempts, until a natural 2 or higher is achieved.</p><p>Block Bonus: +4</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 21100,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Giant Hide",
            "quantity": 1
          },
          "material2": {
            "name": "Gigas Heart",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "shield",
        "skill": "twoHanded",
        "blockBonus": 4,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Daemon Shield",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"damageDiceTaken","value":1},{"kind":"altDamageType","damageType":"dark"},{"kind":"blockReroll","when":"damageType","keep":"higher","damageTypes":["light"]},{"kind":"blockReflect","fraction":0.5}],
        "description": "<p>Forged using the heart of a daemon, this shield is a vessel of corruption. You may reroll block attempts against attacks and spells that deal holy damage, keeping the higher result. Successful blocks against melee attacks cause the attacker to suffer an amount of unaspected damage equal to half the damage they would have dealt to you. When using the Shield Bash technick, this shield’s damage is treated as dark against enemies immune, resistant, or weak to dark damage. Cursed Item: You suffer +1 die of damage from all sources.</p><p>Block Bonus: +4</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 24100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Daemon Flesh",
            "quantity": 2
          },
          "material2": {
            "name": "Evil Eye",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 4,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Svalinn",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"blockReroll","when":"damageType","keep":"higher","damageTypes":["ice","lightning","fire"]}],
        "description": "<p>This legendary shield, forged by a great battle between the Primals, protected the ancient races from destruction. You may reroll block attempts against attacks and spells that deal cold, electric, or fire damage, keeping the higher result. Additionally, Svalinn may be used to block attacks and spells that target any defence.</p><p>Block Bonus: +5</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 27300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "shield",
        "skill": "oneHanded",
        "blockBonus": 5,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Shields",
    "item": {
      "name": "Pridwen",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"altDamageType","damageType":"light"},{"kind":"blockReroll","when":"damageType","keep":"higher","damageTypes":["dark"]},{"kind":"startTempHp","value":10}],
        "description": "<p>This blessed kite shield is one of the 9 divine artefacts. You may reroll block attempts against attacks and spells that deal dark damage, keeping the higher result. Additionally, at the start of your turn, you gain 10 temporary HP. Damage is subtracted from this HP first, and remains until the start of your next turn. When using the Shield Bash technick, Pridwen’s damage is treated as holy against enemies immune, resistant, or weak to holy damage. Evil creatures may not utilize Pridwen’s special qualities.</p><p>Block Bonus: +5</p>",
        "quantity": 1,
        "bulk": 2,
        "price": 30700,
        "containerId": "",
        "dividerId": "",
        "size": "large",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "shield",
        "skill": "twoHanded",
        "blockBonus": 5,
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 0,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Quilted Doublet",
      "type": "armor",
      "system": {
        "description": "<p>A padded gambeson or aketon, commonly worn for day-to-day protection, as it is less burdensome on the wearer’s mobility and comfort.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 1,
          "fortitude": 0
        },
        "damageReduction": 2,
        "maxAgiBonus": 5,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Chromed Leather",
      "type": "armor",
      "system": {
        "description": "<p>A suit of treated leather armour, favoured by thieves and those who want a little more protection without sacrificing mobility.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 2,
        "maxAgiBonus": 4,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Leather Breastplate",
      "type": "armor",
      "system": {
        "description": "<p>A hardened leather chest piece.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 3,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Bronze Chestplate",
      "type": "armor",
      "system": {
        "description": "<p>This bronze plate offers the wearer decent protection at relatively low cost.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 4,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Ringmail",
      "type": "armor",
      "system": {
        "description": "<p>This leather breastplate is reinforced with metal rings for increased protection.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 5,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Wind Garb",
      "type": "armor",
      "system": {
        "description": "<p>A favorite among airship pilots, this coat insulates the wearer against storms. You gain resistance to electric damage.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 1,
          "fortitude": 0
        },
        "damageReduction": 6,
        "maxAgiBonus": 5,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Wooden Breastplate",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"defenceVsPoison","value":5}],
        "description": "<p>This chest piece is enchanted with sylvan magick. You gain a +5 bonus to your Fort Defence against poison.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 2700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Chitin",
            "quantity": 1
          },
          "material2": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 5,
        "maxAgiBonus": 4,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Brigandine",
      "type": "armor",
      "system": {
        "description": "<p>This cuirass is made with armoured plates layered over hardened leather. It gets its name from the bandits and brigands who favour its use.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 6,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Viking Coat",
      "type": "armor",
      "system": {
        "description": "<p>This lightly armoured coat offers a great deal of protection from the harsh cold. You gain resistance to cold damage, but become weak to fire damage.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 4900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Beast Fang",
            "quantity": 1
          },
          "material2": {
            "name": "Beast Mane",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 7,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Metal Jerkin",
      "type": "armor",
      "effects": [{"name":"Metal Jerkin","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.breakThreshold.misc","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>This chain coat offers a great deal of protection for light armour. You gain a +2 bonus to your Break Threshold.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 6300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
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
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 7,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Mythril Shirt",
      "type": "armor",
      "system": {
        "description": "<p>A chain shirt fashioned from mythril links. It is far lighter than other armour, while still offering a great deal of protection.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 7900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Mythril",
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
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 9,
        "maxAgiBonus": 4,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Black Garb",
      "type": "armor",
      "effects": [{"name":"Black Garb","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.stealth.misc","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>This shadowed leather armour is favoured by assassins and spies. You gain a +2 bonus to Stealth checks.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 9700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Moondust",
            "quantity": 1
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 1,
          "fortitude": 0
        },
        "damageReduction": 8,
        "maxAgiBonus": 6,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Gigas Chestplate",
      "type": "armor",
      "system": {
        "description": "<p>This large chestplate fortifies the wearer against powerful blows. You gain immunity to stuns.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 11700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Giant Hide",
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
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 10,
        "maxAgiBonus": 2,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Dancer’s Mail",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"skillField","skill":"perform","field":"dance","value":2}],
        "description": "<p>An arrangement of elegant light plates, interwoven with flowing finery. You gain a +2 bonus to Perform Dance checks.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 13900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Orichalcum",
            "quantity": 1
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 1,
          "fortitude": 0
        },
        "damageReduction": 9,
        "maxAgiBonus": 5,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Magick Armour",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"defenceVsSpell","defences":["reflex","fortitude","will"],"value":5,"requiresMp":true}],
        "description": "<p>An ornate suit of enchanted mail that feeds on the wearer’s magickal energy. You gain a +5 bonus to all defences against spells. However, at the start of each turn, you lose 1d6 MP. While at 0 MP, you lose this effect.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "Orichalcum",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 11,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Adamantite Breastplate",
      "type": "armor",
      "system": {
        "description": "<p>A breastplate forged from adamantite that offers a tremendous amount of protection to the wearer. This armour cannot be moved down the Break Gauge by any means.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 18900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Adamantite",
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
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 12,
        "maxAgiBonus": 2,
        "equipped": false
      }
    }
  },
  {
    "folder": "Light Armour",
    "item": {
      "name": "Divine Coat",
      "type": "armor",
      "system": {
        "description": "<p>This blessed coat is adorned with small plates of celestial armour. You gain resistance to dark damage and immunity to curses.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 21700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Angel Feather",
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
        "category": "light",
        "skill": "",
        "defenceBonus": {
          "reflex": 2,
          "fortitude": 0
        },
        "damageReduction": 10,
        "maxAgiBonus": 4,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Hide Armour",
      "type": "armor",
      "system": {
        "description": "<p>Layers of tanned hide threaded together to form a simple suit of armour.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 3,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Scale Armour",
      "type": "armor",
      "system": {
        "description": "<p>A suit of mail made up of large serpentine scales. You gain immunity to paralysis.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 3,
        "maxAgiBonus": 2,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Iron Cuirass",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"drVsRanged","value":2}],
        "description": "<p>A sturdy metal breastplate. You gain +2 DR against ranged attacks.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 4,
        "maxAgiBonus": 2,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Spiked Armour",
      "type": "armor",
      "system": {
        "description": "<p>An exotic suit of plate mail adorned with countless spikes. Any creature that deals damage to you with a melee attack suffers 2d6 points of piercing damage. This excludes weapons that grant Reach 2.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 2900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Beast Fang",
            "quantity": 2
          },
          "material2": {
            "name": "Beast Horn",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 5,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Chainmail",
      "type": "armor",
      "system": {
        "description": "<p>A full suit of chainmail armour, often seen on squires and foot soldiers. It provides a solid amount of defence.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 4500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 6,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Plate Armour",
      "type": "armor",
      "system": {
        "description": "<p>This iconic suit of armour is favoured by the most prestigious knights from across the realm.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 6500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 7,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Shielded Armour",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"explosionDiceTaken","damageClass":"physical","value":-1}],
        "description": "<p>This bulky armour is heavily fortified with additional plates. When you take physical damage, explosive dice generate -1 damage die per explosive die.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 8900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Adamantite",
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
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 8,
        "maxAgiBonus": 0,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Zombie Mail",
      "type": "armor",
      "system": {
        "description": "<p>This cursed set of armour is adorned with the necrotic flesh of the dead. You gain resistance to all physical damage. Cursed Item: At the start of each turn, there is a 20% chance (20 or less on d%) you become zombified. This ignores immunity, and the percentage stacks with that imposed by the skull ring.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 11700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Putrid Flesh",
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
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 3,
          "fortitude": 0
        },
        "damageReduction": 9,
        "maxAgiBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Ore Armour",
      "type": "armor",
      "system": {
        "description": "<p>A unique suit of dwarven-made armour, forged deep in the mountains of the north. You gain resistance to fire damage, but become weak to cold damage.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 14900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 10,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Mirror Mail",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellEvasion","chance":20}],
        "description": "<p>The reflective surface of this odd-looking armour can repel magick. You gain a 20% chance (20 or less on d%) to not be affected by a spell, including spells cast by allies. This percentage stacks with that provided from mirror shield.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 18500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "Mythril",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 11,
        "maxAgiBonus": 0,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Ancient Armour",
      "type": "armor",
      "system": {
        "description": "<p>An ancient suit of armour that gleams despite its age. You gain immunity to petrify.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 22500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Orichalcum",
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
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 4,
          "fortitude": 0
        },
        "damageReduction": 12,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Dragon Mail",
      "type": "armor",
      "system": {
        "description": "<p>Plate armour forged from the scales of a powerful dragon. You gain resistance to fire damage and become immune to fear effects.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 26900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Dragon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "Dragon Scale",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 13,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Daemon Mail",
      "type": "armor",
      "system": {
        "description": "<p>This accursed suit of plate armour was forged from the husk of a fallen daemon. You gain resistance to holy damage. Additionally, you ignores all Break Gauge penalties (though you still fall unconscious when you reach the bottom of the track). Cursed Item: While in combat, you suffer 1d6 unaspected damage at the start of each turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 31700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Daemon Flesh",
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 13,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Adamantite Plate",
      "type": "armor",
      "system": {
        "description": "<p>This suit of full plate, forged from adamantite, offers an enormous amount of protection. This armour cannot be moved down the Break Gauge by any means.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 36900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Adamantite",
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
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 14,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Valiant Mail",
      "type": "armor",
      "system": {
        "description": "<p>A holy set of full plate, forged for only the greatest of heroes. You gain resistance to dark damage. At the start of each turn, you gain 5 temporary MP. This MP is used first and remains until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 42500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Angel Feather",
            "quantity": 2
          },
          "material2": {
            "name": "Mythril",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 14,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Tyrant Mail",
      "type": "armor",
      "system": {
        "description": "<p>This infernal suit of armour is worn by only the most vile and corrupt champions. You gain resistance to holy damage. At the start of each turn, you may deal 5 unaspected damage to an ally within 6 squares and line of sight, gaining the same amount as temporary HP. Damage is subtracted from this HP first and remains until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 48500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Adamantite",
            "quantity": 2
          },
          "material2": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material3": {
            "name": "Daemon Horn",
            "quantity": 1
          }
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 14,
        "maxAgiBonus": 0,
        "equipped": false
      }
    }
  },
  {
    "folder": "Heavy Armour",
    "item": {
      "name": "Aegis Armour",
      "type": "armor",
      "system": {
        "description": "<p>This legendary armour is forged in the likeness of a seraph and is one of the 9 divine artefacts. You gain resistance to both dark and holy damage. Additionally, when you spend a hero point to increase a defence, the hero point is refunded if the roll failed to beat your defence. Evil creatures may not utilize the Aegis Armour’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 54900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "heavy",
        "skill": "",
        "defenceBonus": {
          "reflex": 5,
          "fortitude": 0
        },
        "damageReduction": 15,
        "maxAgiBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Wizard’s Robes",
      "type": "armor",
      "system": {
        "description": "<p>Classic magickal robes donned by many aspiring magick users.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 2,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Mage’s Habit",
      "type": "armor",
      "effects": [{"name":"Mage’s Habit","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.defences.reflex.misc","mode":2,"value":"1"},{"key":"system.defences.fortitude.misc","mode":2,"value":"1"},{"key":"system.defences.will.misc","mode":2,"value":"1"}]}],
      "system": {
        "description": "<p>Simple robes bolstered by minor protective magick. You gain a +1 bonus to all defences.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 3,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Enchanter’s Djellaba",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellcraftSchool","school":"blue","value":2}],
        "description": "<p>This extravagant robe has a strange, hypnotic effect. You gain a +2 bonus to Spellcraft checks made to cast blue magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Stardust",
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
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 4,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Druid’s Fleece",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellcraftSchool","school":"green","value":2}],
        "description": "<p>A magickal garb made of natural and bestial elements. You gain a +2 bonus to Spellcraft checks made to cast green magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Beast Mane",
            "quantity": 1
          },
          "material2": {
            "name": "Chitin",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 4,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Glimmering Robes",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"defenceVsSpell","defences":["reflex","fortitude","will"],"value":5}],
        "description": "<p>These ensorcelled robes seem to reflect magick. You gain a +5 bonus to all your defences against spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Mythril",
            "quantity": 1
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 5,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Cleric’s Chimere",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellcraftSchool","school":"white","value":2}],
        "description": "<p>Holy robes worn by Hieratium devotees. You gain a +2 bonus to Spellcraft checks made to cast white magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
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
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 5,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Sorcerer’s Kaftan",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellcraftSchool","school":"black","value":2}],
        "description": "<p>Dark robes, oft seen on acolytes of the infernals. You gain a +2 bonus to Spellcraft checks made to cast black magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 2700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Daemon Flesh",
            "quantity": 1
          },
          "material2": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 6,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Magus Robes",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"spellcraftSchool","school":"red","value":2}],
        "description": "<p>Robes of powerful, destructive sorcery. You gain a +2 bonus to all Spellcraft checks made to cast red magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Fire Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "Ice Crystal",
            "quantity": 2
          },
          "material3": {
            "name": "Storm Crystal",
            "quantity": 2
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 6,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Dragon Robes",
      "type": "armor",
      "system": {
        "description": "<p>These ornate robes bear the powerful imagery of the dragon lords of old. You gain resistance to fire damage, as well as immunity to sleep and paralysis.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 4900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Dragon Scale",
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
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 7,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Sage’s Surplice",
      "type": "armor",
      "system": {
        "description": "<p>Ancient robes donned by the sages of old. You gain resistance to cold, electric, and fire damage, and become immune to slow.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 6300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Ancient Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Beast Mane",
            "quantity": 1
          },
          "material3": {
            "name": "Chitin",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 7,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Dark Dalmatica",
      "type": "armor",
      "system": {
        "gearRules": [{"kind":"defenceVsSpell","defences":["will"],"school":"white","value":5}],
        "description": "<p>Robes adorned with occult iconography. You gain resistance to holy damage. Additionally, you gain a +5 bonus to your Will Defence against white magick.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 7900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Daemon Flesh",
            "quantity": 2
          },
          "material2": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 8,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Radiant Raiment",
      "type": "armor",
      "effects": [{"name":"Radiant Raiment Resistance","img":"icons/svg/aura.svg","transfer":true,"changes":[{"key":"system.damageAffinities.dark","mode":5,"value":"resistant"}]}],
      "system": {
        "gearRules": [{"kind":"defenceVsSpell","defences":["fortitude"],"school":"black","value":5}],
        "description": "<p>Robes imbued with the radiant power of the Goddess. You gain resistance to dark damage and gain a +5 bonus to your Fort Defence against black magick spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 9700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Angel Feather",
            "quantity": 2
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 8,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Death Mantle",
      "type": "armor",
      "system": {
        "description": "<p>Sinister robes of great necromantic power—adorned with the visage of the dead. You gain immunity to death effects and zombify. Good creatures may not utilize this armour’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 11700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Putrid Flesh",
            "quantity": 1
          },
          "material3": {
            "name": "Vampyre Fang",
            "quantity": 1
          }
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 9,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "High Summoner’s Vestments",
      "type": "armor",
      "system": {
        "description": "<p>Ceremonial robes donned by the flamens of the old gods. You gain the DR (if higher), immunities, resistances, and weaknesses of any elemental they summon, until it is unsummoned.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 13900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Zodiac Stone",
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
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 9,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Magister’s Houppelande",
      "type": "armor",
      "effects": [{"name":"Magister's Houppelande Resistance","img":"icons/svg/aura.svg","transfer":true,"changes":[{"key":"system.damageAffinities.fire","mode":5,"value":"resistant"},{"key":"system.damageAffinities.ice","mode":5,"value":"resistant"},{"key":"system.damageAffinities.lightning","mode":5,"value":"resistant"},{"key":"system.damageAffinities.earth","mode":5,"value":"resistant"},{"key":"system.damageAffinities.wind","mode":5,"value":"resistant"}]}],
      "system": {
        "gearRules": [{"kind":"defenceVsSpell","defences":["fortitude","will"],"value":5}],
        "description": "<p>Reserved for the most elite archmagi, these robes signify one’s status and power within the Aetherion Society. You gain resistance to all elemental damage, and gain a +5 bonus to Fort and Will Defence against spells.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16300,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Zodiac Stone",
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
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 9,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Nabrok",
      "type": "armor",
      "system": {
        "description": "<p>This vile cloak is layered in dark, necrotic flesh, scarred with the most profane and perverse symbols of the archfiends. You gain resistance to both dark and holy damage, and become immune to both toad and curses. At the start of each turn, you may reduce the MP of an ally within 6 squares and line of sight by 10, gaining the same amount as temporary MP. This MP is used first and remains until the start of your next turn. Good creatures may not utilize Nabrok’s special qualities.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 18900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 10,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Mystic Armour",
    "item": {
      "name": "Tarnkappe",
      "type": "armor",
      "system": {
        "description": "<p>Said to be the vestments of the greatest wizard in Val’daeran legend. You gain resistance to all elemental damage, and become immune to silence and blind. At the start of each turn, you gain 5 temporary MP. This MP is used first and remains until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 21700,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "mystic",
        "skill": "",
        "defenceBonus": {
          "reflex": 0,
          "fortitude": 0
        },
        "damageReduction": 10,
        "maxAgiBonus": null,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Crumhorn",
      "type": "instrument",
      "system": {
        "description": "<p>A crooked, rustic horn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "wind",
        "performBonus": 0,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Lute",
      "type": "instrument",
      "system": {
        "description": "<p>A simple string instrument, beloved by minstrels. You can make Perform Instrument checks while silenced.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "string",
        "performBonus": 0,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Piper’s Cornette",
      "type": "instrument",
      "system": {
        "description": "<p>A sheperd’s instrument, used to stave off beasts. Beasts in range of your bardic performances, whose Will Defence was beaten, cannot target you while you’re within 4 squares of a conscious ally. This effect lasts until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 1900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
          "material1": {
            "name": "Chitin",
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
        "category": "wind",
        "performBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Silver Harp",
      "type": "instrument",
      "system": {
        "description": "<p>An instrument used to pacify the spirits of the dead. You can make Perform Instrument checks while silenced. Additionally, undead in range of your bardic performances, whose Will Defence was beaten, cannot target you while you’re within 4 squares of a conscious ally. This effect lasts until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 3100,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Ectoplasm",
            "quantity": 2
          },
          "material2": {
            "name": "Mythril",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "string",
        "performBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Hurdy-Gurdy",
      "type": "instrument",
      "system": {
        "description": "<p>This hand-cranked instrument easily maintains a constant tune. You can make Perform Instrument checks while silenced. Additionally, as a secondary action, you may take 10 on the next Perform Instrument check you make within the same turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 4600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "string",
        "performBonus": 1,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Magian’s Sarangi",
      "type": "instrument",
      "system": {
        "description": "<p>The strings of this instrument thrum with magick. You can make Perform Instrument checks while silenced. Additionally, whenever you use a bardic performance, allies in range gain 2 temporary MP. This temporary MP is used first and lasts until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 6400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Ice Crystal",
            "quantity": 2
          },
          "material2": {
            "name": "Fire Crystal",
            "quantity": 2
          },
          "material3": {
            "name": "Storm Crystal",
            "quantity": 2
          }
        },
        "category": "string",
        "performBonus": 2,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Satyr’s Aulos",
      "type": "instrument",
      "system": {
        "description": "<p>A strange instrument with 2 horns, used by beastkin to beguile their victims. Enemies suffer a –2 penalty to their Will Defence against your bardic performances.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 8500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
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
        },
        "category": "wind",
        "performBonus": 2,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Bloodstring Lyre",
      "type": "instrument",
      "system": {
        "gearRules": [{"kind":"performHeal","method":"instrument","value":1},{"kind":"persistentBreakOnNatural1","method":"instrument"},{"kind":"performSilenced","method":"instrument"}],
        "description": "<p>Each haunting note from this instrument siphons life to weave melodies of sorrow and despair. You can make Perform Instrument checks while silenced. Additionally, you heal 1 HP for each creature affected by your bardic performance. This healing does not damage you while zombified. Cursed Item: When you roll a natural 1 on a Perform Instrument check, you move -1 persistent step on the Break Gauge. This condition persists for the duration of the encounter.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 10900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Vampyre Fang",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "string",
        "performBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Meister’s Rebec",
      "type": "instrument",
      "system": {
        "gearRules": [{"kind":"performDefensive","value":-2}],
        "description": "<p>These gilded instruments are reserved for true masters of the musical arts. You can make Perform Instrument checks while silenced. Additionally, while performing defensively, you only suffer a -2 penalty to Perform Instrument checks, rather than the normal -5.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 13600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 1
          },
          "material3": {
            "name": "Unicorn Horn",
            "quantity": 1
          }
        },
        "category": "string",
        "performBonus": 3,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Empyrean Flute",
      "type": "instrument",
      "system": {
        "description": "<p>A sacred instrument, said to ward off evil. Infernals in range of your bardic performances, whose Will Defence was beaten, cannot target you while you’re within 4 squares of a conscious ally. This effect lasts until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 16600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Angel Feather",
            "quantity": 1
          },
          "material2": {
            "name": "Holy Water",
            "quantity": 1
          },
          "material3": {
            "name": "Mythril",
            "quantity": 1
          }
        },
        "category": "wind",
        "performBonus": 4,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Torban of Truth",
      "type": "instrument",
      "system": {
        "description": "<p>The strings of this instrument never fall out of tune. You can make Perform Instrument checks while silenced. Additionally, you may reroll natural 1’s on Perform Instrument checks until a natural 2 or higher is achieved.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 19900,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 40,
          "material1": {
            "name": "Fae Wood",
            "quantity": 2
          },
          "material2": {
            "name": "Crysteel",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "string",
        "performBonus": 4,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Gjallarhorn",
      "type": "instrument",
      "system": {
        "description": "<p>The thundrous call of this legendary horn heralds victory. Allies affected by your bardic performance are no longer flat-footed if they have yet to act in combat. Additionally, during surprise attacks, affected allies may take a single action, or all of their actions if they act before every enemy. Lastly, enemies in range of your bardic peformances, whose Will Defence was beaten, cannot target you while you’re within 4 squares of a conscious ally. This effect lasts until the start of your next turn.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 23500,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "wind",
        "performBonus": 5,
        "equipped": false
      }
    }
  },
  {
    "folder": "Instruments",
    "item": {
      "name": "Dur da Bla",
      "type": "instrument",
      "system": {
        "description": "<p>This angelic harp summons an unseen choir, whose chorus echoes from beyond the veil. You can make Perform Instrument checks while silenced. Additionally, you may make two bardic performances while making a Perform Instrument check. This extra performance does not count against the Medley talent's performance limit.</p>",
        "quantity": 1,
        "bulk": 1,
        "price": 27400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "string",
        "performBonus": 5,
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Blessed Ankh",
      "type": "accessory",
      "effects": [{"name":"Blessed Ankh","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.resources.hp.miscMax","mode":2,"value":"10"}]}],
      "system": {
        "description": "<p>These old charms are oft given to soldiers by their loved ones before heading to war—in hopes they will safely return. Increases your maximum HP by +10.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Battle Harness",
      "type": "accessory",
      "effects": [{"name":"Battle Harness","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.breakThreshold.misc","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>Oft seen among low-ranking soldiers and mercenaries, the harness fortifies the wearer against heavy blows. You gain a +2 bonus to your Break Threshold.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 15,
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Bloodstone Pendant",
      "type": "accessory",
      "system": {
        "description": "<p>These stones are said to keep the blood of the wearer pure of contaminants and toxins. You gain immunity to poison.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 200,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Scholar’s Specs",
      "type": "accessory",
      "effects": [{"name":"Scholar’s Specs","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.lore.misc","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>These magick spectacles allow the wearer to glean more information from their surroundings. You gain a +2 bonus to Lore checks.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "alchemy",
          "dc": 15,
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Winged Boots",
      "type": "accessory",
      "system": {
        "description": "<p>These magick boots bear small seraph wings that grant the wearer a minor degree of levitation. You gain hover.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
          "material1": {
            "name": "Angel Feather",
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
        "category": "boots",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Malachite Ring",
      "type": "accessory",
      "system": {
        "description": "<p>This crystalline ore is said to be good for one’s vision. You gain immunity to blind.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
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
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Garnet Ring",
      "type": "accessory",
      "system": {
        "description": "<p>This deep red stone supposedly protects the wearer from debilitating physical ailments. You gain immunity to paralysis.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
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
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Citrine Charm",
      "type": "accessory",
      "system": {
        "description": "<p>This sunlit gem is oft worn by superstitious folks, fearing their prayers might go unheard. You gain immunity to silence.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Amethyst Armlet",
      "type": "accessory",
      "system": {
        "description": "<p>It is said that some oneirocritics can use amethyst stones to enter a dreamlike state without falling into a true slumber. You gain immunity to sleep.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Jade Amulet",
      "type": "accessory",
      "system": {
        "description": "<p>Said to be used by the monks of the far east to promote harmony in the body. You gain immunity to slow.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Opal Armlet",
      "type": "accessory",
      "system": {
        "description": "<p>It is widely believed that these iridescent stones can give an individual greater clarity of mind. You gain immunity to confusion.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Silver Spectacles",
      "type": "accessory",
      "system": {
        "description": "<p>These magick spectacles allow the wearer to see in pitch darkness. You gain Dark Vision.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Magick Ring",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"damageDiceAtHp","damageClass":"elemental","hp":"quarter","dice":1}],
        "description": "<p>These enchanted rings help magick users tap into their latent power. When you deal elemental damage, while at or below 1/4 your maximum HP, you deal +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
          "material1": {
            "name": "Magicite",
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
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Steel Gorget",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"drAtHp","hp":"quarter","value":5}],
        "description": "<p>This piece of armour guards the neck from vital strikes. While at or below 1/4 your maximum HP, you gain 5 DR. This stacks with all other DR.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Onyx Amulet",
      "type": "accessory",
      "system": {
        "description": "<p>It was once customary in Marakan culture to entomb the dead with onyx. You gain immunity to petrify.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Obsidian",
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
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Steel Bracers",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"damageDiceAtHp","damageClass":"physical","hp":"quarter","dice":1}],
        "description": "<p>These armoured bracers have ornate carvings of mighty beasts. When you deal physical damage, while at or below 1/4 your maximum HP, you deal +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "common",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Lucky Charm",
      "type": "accessory",
      "system": {
        "description": "<p>This strange token seems to give the wearer supernatural luck. When You roll a natural 20, you gain a temporary hero point. This remains until the end of the encounter.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1800,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Condemned Collar",
      "type": "accessory",
      "system": {
        "description": "<p>An iron choker used to suppress the magickal capabilities of captured spellcasters. Your maximum MP becomes 0 and you cannot gain temporary MP. This accessory cannot be removed without the corresponding key or a DC 20 disable check.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 1800,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Crysteel",
            "quantity": 3
          },
          "material2": {
            "name": "Magicite",
            "quantity": 3
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Power Bangle",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"damageDiceAtHp","damageClass":"physical","hp":"max","dice":1}],
        "description": "<p>An enchanted bangle that enhances the wearer’s physical might. When you deal physical damage, while at maximum HP, you deal +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Power Stone",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"damageDiceAtHp","damageClass":"elemental","hp":"max","dice":1}],
        "description": "<p>The magickal stone on this necklace enhances elemental effects. When you deal elemental damage, while at maximum HP, you deal +1 die of damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Aerialist Belt",
      "type": "accessory",
      "effects": [{"name":"Aerialist Belt","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.acrobatics.misc","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>These stylish belts are famously used by the acrobats of the Moltivan Circus. You gain a +2 bonus to Acrobatics checks.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 20,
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
        },
        "category": "belt",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Dark Lenses",
      "type": "accessory",
      "system": {
        "description": "<p>A special set of spectacles, said to have been invented by a pair of monster hunters. You gain Lifesense.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 20,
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Skull Ring",
      "type": "accessory",
      "system": {
        "description": "<p>This cursed ring emanates a sickening aura. If you are undead or zombified, you gain fast healing. This healing does not damage you. Cursed Item: At the start of each turn, you have a 20% chance (20 or less on d%) of becoming zombified. This ignores immunity and stacks with the percentage imposed by zombie mail.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Cursed Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Ectoplasm",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Aventurine Charm",
      "type": "accessory",
      "system": {
        "description": "<p>The shimmering stone set within the charm is said to have a calming effect. You gain immunity to fear effects.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Talisman of Wisdom",
      "type": "accessory",
      "effects": [{"name":"Talisman of Wisdom","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.resources.mp.miscMax","mode":2,"value":"15"}]}],
      "system": {
        "description": "<p>A magickal talisman of great power, it is oft seen as a symbol of status among the Aetherion Society. Increases your maximum MP by +15.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Magicite",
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Iron Boots",
      "type": "accessory",
      "system": {
        "description": "<p>A pair of large, cumbersome boots that weigh down the wearer. You cannot be moved by any means of forced movement, including teleportation. However, you become encumbered.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Adamantite",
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
        "category": "boots",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Pyromancer’s Ring",
      "type": "accessory",
      "system": {
        "description": "<p>These rings are favoured by mages that specialize in fire spells. When you deal fire damage to a target that is immune to fire damage, instead resolve the damage as if the target had resistance.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Fire Crystal",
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
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Cryomancer’s Ring",
      "type": "accessory",
      "system": {
        "description": "<p>These rings are favoured by mages that specialize in ice magic. When you deal cold damage to a target that is immune to cold damage, instead resolve the damage as if the target had resistance.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ice Crystal",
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
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Electromancer’s Ring",
      "type": "accessory",
      "system": {
        "description": "<p>These rings are favoured by mages that specialize in lightning magick. When you deal electric damage to a target that is immune to electric damage, instead resolve the damage as if the target had resistance.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 3600,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "Storm Crystal",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Pugilist Gloves",
      "type": "accessory",
      "effects": [{"name":"Pugilist Gloves","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.weaponSkills.unarmed.misc","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>These gloves are designed for hand-to-hand combat. You gain a +2 bonus on unarmed skill checks and attack rolls.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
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
        },
        "category": "gloves",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Agate Ring",
      "type": "accessory",
      "system": {
        "description": "<p>A large agate stone set in a thick adamantite band. The ring symbolizes steadfast defiance. You gain immunity to stuns.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Adamantite",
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
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Pentacle",
      "type": "accessory",
      "system": {
        "description": "<p>A vile, accursed symbol of the archfiends, those who bear it oft have deep ties to secret cults. When you deal dark damage to a target that is immune to dark damage, instead resolve the damage as if the target had resistance.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Daemon Heart",
            "quantity": 1
          },
          "material2": {
            "name": "Daemon Horn",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Crucifix",
      "type": "accessory",
      "system": {
        "description": "<p>A garland of rosary beads that hold the holy symbol of the Heiratium Order. When you deal holy damage to a target that is immune to holy damage, instead resolve the damage as if the target had resistance.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 4400,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Ancient Bone",
            "quantity": 1
          },
          "material2": {
            "name": "Angel Feather",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Lens of Truth",
      "type": "accessory",
      "system": {
        "description": "<p>This mysterious lens allows the wearer to see what is invisible to the naked eye. You gain Blindsense.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 5200,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Evil Eye",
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
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Divine Earrings",
      "type": "accessory",
      "system": {
        "description": "<p>This divine jewelry was said to be a gift from the Goddess herself. You gain Truespeech.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 5200,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Angel Feather",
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
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Wolfssegen",
      "type": "accessory",
      "system": {
        "description": "<p>This hat is made with the head and hide of a werewolf, granting the wearer safety from other afflictions. You gain immunity to curses.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 5200,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Beast Fang",
            "quantity": 2
          },
          "material2": {
            "name": "Vampyre Fang",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "headwear",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Embroidered Neck Scarf",
      "type": "accessory",
      "system": {
        "description": "<p>An elegant scarf of strange, magickal origin. Spells with an MP cost that exceed your current MP may instead be cast by spending an amount of GP equal to 10x the spell’s MP cost. Spells that exceed your maximum MP cannot be cast this way.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "alchemy",
          "dc": 25,
          "material1": {
            "name": "Moondust",
            "quantity": 1
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 1
          },
          "material3": {
            "name": "Stardust",
            "quantity": 1
          }
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Hunter’s Cowl",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"critRange","attack":"ranged","value":1}],
        "description": "<p>While appearing unremarkable, this hood hones the aim of the archer that wears it. Your critical range with ranged weapons is increased by 1 (19-20). This stacks with other abilities and items that increase their critical range.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Great Feather",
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
        "category": "headwear",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Vedic Amulet",
      "type": "accessory",
      "system": {
        "description": "<p>An amulet thought to be of a lost race of ancients, its mystical power prevents widespread disease. You gain immunity to disease.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Obsidian",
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
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Flame Pendant",
      "type": "accessory",
      "system": {
        "description": "<p>This golden medallion bears the relief of a flame. You gain resistance to fire damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 7000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Fire Crystal",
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
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Frost Pendant",
      "type": "accessory",
      "system": {
        "description": "<p>This golden medallion bears the relief of a snowflake. You gain resistance to cold damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 7000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Ice Crystal",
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
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Bolt Pendant",
      "type": "accessory",
      "system": {
        "description": "<p>This golden medallion bears the relief of a lighting bolt. You gain resistance to electric damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 7000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Magicite",
            "quantity": 1
          },
          "material2": {
            "name": "Storm Crystal",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Crystal Brooch",
      "type": "accessory",
      "system": {
        "description": "<p>This ornate brooch bears the likeness of an angel, guarding the wearer from evil. You gain resistance to dark damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 8000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Angel Feather",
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Obsidian Brooch",
      "type": "accessory",
      "system": {
        "description": "<p>This dark brooch seems to emanate a malevolent power. You gain resistance to holy damage.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 8000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Evil Eye",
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
        },
        "category": "other",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Tourmaline Ring",
      "type": "accessory",
      "system": {
        "description": "<p>These mystical stones are said to prevent the horrible effects of transmogrification. You gain immunity to toad.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 9000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "alchemy",
          "dc": 30,
          "material1": {
            "name": "Earth Crystal",
            "quantity": 1
          },
          "material2": {
            "name": "Fae Wood",
            "quantity": 1
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Jet Necklace",
      "type": "accessory",
      "system": {
        "description": "<p>This necklace bears a stone said to protect the wearer from the effects of undeath. You gain immunity to zombify.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 9000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "exotic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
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
        },
        "category": "amulet",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Seven-League Boots",
      "type": "accessory",
      "effects": [{"name":"Seven-League Boots","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.speed.land","mode":2,"value":"2"}]}],
      "system": {
        "description": "<p>A special pair of enchanted boots that allow the wearer to achieve tremendous feats of speed. Your movement speed is increased by 2 squares.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 11000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Magicite",
            "quantity": 2
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "boots",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Sage’s Ring",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"spellMpCost","value":5}],
        "description": "<p>These ancient rings are highly sought after by spellcasters wishing to take their power to greater heights. Reduces the MP cost of spells you cast by 5. This cannot reduce a spell’s MP cost to less than 1/2 its base cost.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 13000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 35,
          "material1": {
            "name": "Chitin",
            "quantity": 1
          },
          "material2": {
            "name": "Magicite",
            "quantity": 1
          },
          "material3": {
            "name": "Mythril",
            "quantity": 1
          }
        },
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Duelling Glove",
      "type": "accessory",
      "system": {
        "gearRules": [{"kind":"critRange","attack":"melee","value":1}],
        "description": "<p>A stylish glove, oft worn by flashy duellists. Your combo range with melee weapons is increased by 1 (19-20). This stacks with other abilities and items that increase their combo range.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 13000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "smithing",
          "dc": 35,
          "material1": {
            "name": "Crysteel",
            "quantity": 2
          },
          "material2": {
            "name": "Silk Thread",
            "quantity": 2
          },
          "material3": {
            "name": "",
            "quantity": 1
          }
        },
        "category": "gloves",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Goswhit",
      "type": "accessory",
      "system": {
        "description": "<p>The helmet of the legendary king that unified all of Lagryss, it fills the wearer with bravery and zeal. You gain immunity to all mind effects and fear effects.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 15000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "legendary",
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
        },
        "category": "headwear",
        "equipped": false
      }
    }
  },
  {
    "folder": "Accessories",
    "item": {
      "name": "Catholicon Ring",
      "type": "accessory",
      "system": {
        "description": "<p>A ring of immense power, it protects the wearer from nearly all ailments known to man. You gain immunity to all status effects, except for curses.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 20000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "epic",
        "crafting": {
          "skill": "alchemy",
          "dc": 40,
          "material1": {
            "name": "Phoenix Plume",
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
        "category": "ring",
        "equipped": false
      }
    }
  },
  {
    "folder": "Prosthetics",
    "item": {
      "name": "Hand, Hook",
      "type": "prosthetic",
      "system": {
        "gearRules": [{"kind":"severedArm","value":-2}],
        "description": "<p>A simple hook, oft associated with freebooters and buccaneers. When worn, reduces the penalties of a severed arm to -2, rather than -5. Additionally, treats your unarmed damage, with this hand, as piercing.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "limbType": "hand",
        "equipped": false
      }
    }
  },
  {
    "folder": "Prosthetics",
    "item": {
      "name": "Leg, Peg",
      "type": "prosthetic",
      "system": {
        "description": "<p>This wooden peg offers minimal stability, but is better than nothing. When worn, reduces the penalties of a severed leg to -2, rather than -5, as well as reduces the penalty to your base speed to 1/4 (2 squares for medium, 1 square for small), rather than 1/2.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 2000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "uncommon",
        "crafting": {
          "skill": "smithing",
          "dc": 25,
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
        },
        "limbType": "leg",
        "equipped": false
      }
    }
  },
  {
    "folder": "Prosthetics",
    "item": {
      "name": "Hand, Iron",
      "type": "prosthetic",
      "system": {
        "description": "<p>While no longer strictly made of iron, these prosthetic arms offer nearly all the articulation of the natural limb. When worn, removes the penalties of a severed arm.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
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
        },
        "limbType": "hand",
        "equipped": false
      }
    }
  },
  {
    "folder": "Prosthetics",
    "item": {
      "name": "Leg, Iron",
      "type": "prosthetic",
      "system": {
        "description": "<p>These prosthetic legs are now made of mythril for its lighter weight and ease of use. When worn, removes the penalties of a severed leg.</p>",
        "quantity": 1,
        "bulk": 0.1,
        "price": 6000,
        "containerId": "",
        "dividerId": "",
        "size": "medium",
        "breakGauge": {
          "value": 0
        },
        "durabilityMisc": 0,
        "breakDCMisc": 0,
        "objectRefDefenceMisc": 0,
        "materialUuid": "",
        "availability": "rare",
        "crafting": {
          "skill": "smithing",
          "dc": 30,
          "material1": {
            "name": "Mythril",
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
        "limbType": "leg",
        "equipped": false
      }
    }
  }
];

  const CATEGORY_ORDER = [...new Set(ENTRIES.map(e => e.folder))];
  const subfolders = {};
  for (const name of CATEGORY_ORDER) {
    subfolders[name] = await getOrCreateFolder(name, equipmentFolder.id);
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
    toCreate.push({ ...item, folder: subfolders[folder].id });
    countsByFolder[folder] = (countsByFolder[folder] ?? 0) + 1;
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const breakdown = Object.entries(countsByFolder)
    .map(([name, count]) => `${name}: ${count}`)
    .join(", ");

  const message = `<div class="last-arc-attack"><strong>Create Equipment</strong>`
    + `<div class="attack-note">Created ${created.length} item${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + (breakdown ? `<div class="attack-note">${breakdown}</div>` : "")
    + `<div class="attack-note">Filed into the Equipment folder (with a subfolder per category) in the Items sidebar — drag any onto a character or NPC sheet.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} equipment item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Equipment:", { created: created.map(i => i.name), skipped, countsByFolder });
})();
