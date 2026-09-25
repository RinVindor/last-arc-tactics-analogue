/**
 * Last Arc: Tactics Analogue — Update Poisons (Chapter 7: Equipage)
 * -----------------------------------------------------------------------
 * A small follow-up to "Create General Equipment" for anyone who ran
 * that macro BEFORE its Poison support (system.poison's types/
 * attackFormula/effectFormula/effectResource/removalDC, and Death Fog's
 * Area Template) existed — those 10 items are already Gear items in your
 * world with the right name/category, just missing the newer structured
 * fields this macro backfills. Matches by (type "gear", name) and
 * UPDATES the existing item in place (unlike every other macro in this
 * suite, which only ever creates — this one is meant to be re-run
 * safely any number of times, and does nothing to a poison it can't
 * find, so running it after "Create General Equipment" (which already
 * seeds these same fields on a fresh create) is a safe no-op.
 *
 * If you're setting this up for the first time, you don't need this —
 * just run "Create General Equipment" and skip this one entirely.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Update Poisons"), set Macro Type
 *      to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro. It reports how many were updated/not-found in a
 *      chat message and the console (F12).
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const UPDATES = [
  {
    "name": "Basilisk Venom",
    "system": {
      "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+15.</p><p>Should the poison's attack roll (d20+15) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge and their speed is reduced by 1/2 until the start of their next turn. If the target is 4 or more steps down the Break Gauge, they become petrified. Requires a DC 20 Medicine check to remove.</p>",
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
        "removalDC": 20
      }
    }
  },
  {
    "name": "Black Adder Venom",
    "system": {
      "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+15.</p><p>Should the poison's attack roll (d20+15) beat a target's Fort Defence, the target takes 2d6 unaspected damage and moves -1 persistent step on the Break Gauge. Otherwise, the target takes half damage and does not move down the Break Gauge. Requires a DC 20 Medicine check to remove.</p>",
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
        "removalDC": 20
      }
    }
  },
  {
    "name": "Black Lotus Extract",
    "system": {
      "description": "<p><strong>Type:</strong> Contact. <strong>Attack:</strong> d20+25.</p><p>Should the poison's attack roll (d20+25) beat a target's Fort Defence, the target takes 8d6 unaspected damage and moves -2 persistent steps on the Break Gauge. Otherwise, the target takes half damage and moves -1 persistent step on the Break Gauge. Requires a DC 30 Medicine check to remove.</p>",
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
        "removalDC": 30
      }
    }
  },
  {
    "name": "Dark Leaf Oil",
    "system": {
      "description": "<p><strong>Type:</strong> Ingested. <strong>Attack:</strong> d20+10.</p><p>Should the poison's attack roll (d20+10) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge. If the target is 4 or more steps down the Break Gauge, they are put to sleep. Requires a DC 15 Medicine check to remove.</p>",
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
        "removalDC": 15
      }
    }
  },
  {
    "name": "Deadly Nightshade",
    "system": {
      "description": "<p><strong>Type:</strong> Ingested. <strong>Attack:</strong> d20+25.</p><p>Should the poison's attack roll (d20+25) beat a target's Fort Defence, the target takes 6d6 unaspected damage and moves -1 persistent step on the Break Gauge. Otherwise, the target takes half damage and does not move down the Break Gauge. Requires a DC 30 Medicine check to remove.</p>",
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
        "removalDC": 30
      }
    }
  },
  {
    "name": "Death Fog",
    "system": {
      "description": "<p><strong>Type:</strong> Inhaled. <strong>Attack:</strong> d20+20.</p><p>Should the poison's attack roll (d20+20) beat a target's Fort Defence, the target takes 2d6 unaspected damage and moves -1 persistent step on the Break Gauge. Otherwise, the target takes half damage and does not move down the Break Gauge. Requires a DC 25 Medicine check to remove.</p>",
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
        "removalDC": 25
      },
      "area": {
        "shape": "circle",
        "size": 1
      }
    }
  },
  {
    "name": "Hag's Grasp",
    "system": {
      "description": "<p><strong>Type:</strong> Ingested/Injury. <strong>Attack:</strong> d20+15.</p><p>Should the poison's attack roll (d20+15) beat a target's Fort Defence, the target loses 4d6 MP and moves -1 persistent step on the Break Gauge. Otherwise, the target only lose half the MP and does not move down the Break Gauge. If the target is 4 or more steps down the Break Gauge, they become silenced. Requires a DC 25 Medicine check to remove.</p>",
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
        "removalDC": 25
      }
    }
  },
  {
    "name": "Kingsbane",
    "system": {
      "description": "<p><strong>Type:</strong> Ingested. <strong>Attack:</strong> d20+20.</p><p>Should the poison's attack roll (d20+20) beat a target's Fort Defence, the target moves -2 persistent steps on the Break Gauge. Otherwise, the target only moves -1 persistent step. If the target is 5 steps down the Break Gauge, they die. Requires a DC 20 Medicine check to remove.</p>",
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
        "removalDC": 20
      }
    }
  },
  {
    "name": "Manticore Venom",
    "system": {
      "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+10.</p><p>Should the poison's attack roll (d20+10) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge. If the target is 4 or more steps down the Break Gauge, they become blinded. Requires a DC 15 Medicine check to remove.</p>",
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
        "removalDC": 15
      }
    }
  },
  {
    "name": "Widow's Kiss",
    "system": {
      "description": "<p><strong>Type:</strong> Injury. <strong>Attack:</strong> d20+10.</p><p>Should the poison's attack roll (d20+10) beat a target's Fort Defence, the target moves -1 persistent step on the Break Gauge. If the target is 4 or more steps down the Break Gauge, they become paralysed. Requires a DC 15 Medicine check to remove.</p>",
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
        "removalDC": 15
      }
    }
  }
];

  const updated = [];
  const notFound = [];

  for (const entry of UPDATES) {
    const item = game.items.find(i => i.type === "gear" && i.name === entry.name && i.system.category === "poison");
    if (!item) {
      notFound.push(entry.name);
      continue;
    }
    await item.update({ system: entry.system });
    updated.push(entry.name);
  }

  const message = `<div class="last-arc-attack"><strong>Update Poisons</strong>`
    + `<div class="attack-note">Updated ${updated.length} poison${updated.length === 1 ? "" : "s"}${notFound.length ? `, ${notFound.length} not found (run "Create General Equipment" first)` : ""}.</div>`
    + `</div>`;

  ui.notifications.info(`Last Arc: updated ${updated.length} poison(s)${notFound.length ? `, ${notFound.length} not found` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Update Poisons:", { updated, notFound });
})();
