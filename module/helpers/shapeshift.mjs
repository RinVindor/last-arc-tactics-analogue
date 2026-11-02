/**
 * Beast Shape (Animist talent; the Druid's Wild Magick, Advolution and
 * Shapeshifter talents build on it).
 *
 *  - Learning a form: a primary action, a Spellcraft check against the
 *    Will Defence of a small or medium beast within 6 squares (+5 to its
 *    Defence if it's a higher level). Up to 1 + Int modifier forms; a new
 *    one past that replaces an old one. Advolution adds tiny and large
 *    (rank 1), then diminutive and huge (rank 2); Fae Touched adds fae.
 *  - Transforming: a primary action costing 2x the beast's level in MP,
 *    for 5 + Vit modifier turns. You use the beast's stats, with your HP
 *    and MP added to its own, +1 to defences, skills, attacks and damage
 *    per level you're above it, and its level for DR.
 *  - Reverting: a primary action, at the end of the duration, or at once
 *    when knocked out or killed. You lose the HP and MP the form gave you;
 *    if that drops you to 0 HP you fall unconscious.
 *
 * The form is a temporary world Actor (a copy of the learned beast, in
 * the Summons folder, owned like the character). The character's own
 * token switches to that Actor and its image and size, so the combatant,
 * its place in initiative and the token's position all carry over; on
 * reverting it switches back and the form Actor is deleted.
 *
 * State, in flags:
 *  - character.flags[sys].beastForms  [{ actorId, name, img, level, size }]
 *  - character.flags[sys].beastShape  { formActorId, sceneId, tokenId,
 *      original: { actorId, name, src, width, height }, gainedHp, gainedMp, turnsRemaining }
 *  - form.flags[sys].shapeOf          { characterUuid, sourceActorId }
 */

import { LAST_ARC } from "./config.mjs";
import { runAsGM, registerGMOps, squaresBetween } from "./summoning.mjs";
import { getCreatureCategoryItem } from "./creature-category.mjs";
import { hasFeature, featureRank, addDice } from "./gear-rules.mjs";
import { playEffectAt, footprintCenter } from "./animations.mjs";
import { rollD20Contested, postD20Roll } from "../dice.mjs";

const SYS = () => game.system.id;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

async function chat(actor, html) {
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack">${html}</div>` });
}

/* -------------------------------------------- */
/*  Queries                                      */
/* -------------------------------------------- */

/** The character behind a form Actor, or the actor itself. */
export async function shapeOwner(actor) {
  const info = actor?.getFlag(SYS(), "shapeOf");
  return info ? (await fromUuid(info.characterUuid)) : actor;
}

export function getBeastForms(actor) {
  return actor?.getFlag(SYS(), "beastForms") ?? [];
}

export function getActiveShape(actor) {
  return actor?.getFlag(SYS(), "beastShape") ?? null;
}

/** Sizes the actor can learn: small/medium, + tiny/large (Advolution 1), + diminutive/huge (Advolution 2). */
export function allowedFormSizes(actor) {
  const rank = featureRank(actor, "Advolution");
  const sizes = ["small", "medium"];
  if (rank >= 1) sizes.push("tiny", "large");
  if (rank >= 2) sizes.push("diminutive", "huge");
  return sizes;
}

/** Creature categories the actor can learn: beasts, and fae with Fae Touched. */
export function allowedFormCategories(actor) {
  return hasFeature(actor, "Fae Touched") ? ["beast", "fae"] : ["beast"];
}

export function maxBeastForms(actor) {
  return Math.max(1, 1 + (actor.system.attributes?.int?.mod ?? 0));
}

export function shapeDuration(actor) {
  return Math.max(1, 5 + (actor.system.attributes?.vit?.mod ?? 0));
}

/** The character's token on the viewed scene, if any. */
function characterToken(actor) {
  const docs = actor.getActiveTokens(false, true);
  return docs.find(d => d.parent?.id === canvas.scene?.id) ?? docs[0] ?? null;
}

/** Everything the Beast Shape menu and sheet panel show, or null if the actor can't shapeshift. */
export function getShapeContext(actor) {
  if (!actor) return null;
  const active = getActiveShape(actor);
  if (!hasFeature(actor, "Beast Shape") && !active) return null;
  const forms = getBeastForms(actor).map((f, index) => ({
    ...f, index,
    mpCost: 2 * (f.level ?? 1),
    sizeLabel: t(LAST_ARC.sizes[f.size] ?? f.size ?? ""),
    missing: !game.actors.get(f.actorId)
  }));
  return {
    forms,
    maxForms: maxBeastForms(actor),
    duration: shapeDuration(actor),
    sizes: allowedFormSizes(actor).map(s => t(LAST_ARC.sizes[s] ?? s)).join(", "),
    active: active ? { ...active, formName: game.actors.get(active.formActorId)?.name ?? "" } : null
  };
}

/* -------------------------------------------- */
/*  Learning a form                              */
/* -------------------------------------------- */

/**
 * Learn the form of the targeted beast: a primary action and a
 * Spellcraft check against its Will Defence.
 */
export async function learnBeastForm(actor) {
  if (!actor || !hasFeature(actor, "Beast Shape")) {
    ui.notifications?.warn(t("LASTARC.ShapeNoTalent", { name: actor?.name ?? "" }));
    return null;
  }
  const target = Array.from(game.user.targets)[0] ?? null;
  const beast = target?.actor;
  if (!beast) { ui.notifications?.warn(t("LASTARC.ShapeTargetBeast")); return null; }
  const category = getCreatureCategoryItem(beast)?.system?.category ?? null;
  if (beast.type !== "beast" || !allowedFormCategories(actor).includes(category)) {
    ui.notifications?.warn(t("LASTARC.ShapeNotABeast", { name: target.name }));
    return null;
  }
  const size = beast.system.details?.size ?? "medium";
  if (!allowedFormSizes(actor).includes(size)) {
    ui.notifications?.warn(t("LASTARC.ShapeWrongSize", { name: target.name, sizes: allowedFormSizes(actor).join(", ") }));
    return null;
  }
  const own = characterToken(actor);
  if (own && own.parent?.id === target.document.parent?.id && squaresBetween(own, target.document) > 6) {
    ui.notifications?.warn(t("LASTARC.ShapeTooFar", { name: target.name }));
    return null;
  }
  const sourceActorId = target.document.actorId;
  if (!game.actors.get(sourceActorId)) { ui.notifications?.warn(t("LASTARC.ShapeNoSource", { name: target.name })); return null; }

  const spent = await actor.spendAction("primary");
  if (!spent) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.ShapeLearn"), category: t(LAST_ARC.actionCategories.primary) }));
    return null;
  }

  // Higher-level targets gain +5 to their Will Defence.
  const level = beast.system.details?.level ?? 1;
  const will = (beast.system.defences?.will?.total ?? 10) + (level > (actor.system.details?.level ?? 1) ? 5 : 0);
  const roll = await rollD20Contested("1d20 + @total", { total: actor.system.skills?.spellcraft?.total ?? 0 }, actor);
  const success = roll.total >= will;
  await postD20Roll(roll, {
    actor,
    flavor: `<div class="last-arc-attack"><strong>${t("LASTARC.ShapeLearn")}</strong><div class="attack-target">${t("LASTARC.ShapeLearnVs", { target: target.name, will })}</div>`
      + `<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${t(success ? "LASTARC.ShapeLearned" : "LASTARC.ShapeNotLearned", { name: target.name })}</div></div>`
  });
  if (!success) return false;

  const forms = [...getBeastForms(actor)];
  if (forms.some(f => f.actorId === sourceActorId)) return true;
  const entry = { actorId: sourceActorId, name: beast.name, img: target.document.texture?.src ?? beast.img, level, size };
  if (forms.length >= maxBeastForms(actor)) {
    const options = forms.map((f, i) => `<option value="${i}">${foundry.utils.escapeHTML(f.name)}</option>`).join("");
    let replace = null;
    try {
      replace = await foundry.applications.api.DialogV2.prompt({
        window: { title: t("LASTARC.ShapeReplaceTitle") },
        content: `<p>${t("LASTARC.ShapeReplacePrompt", { max: maxBeastForms(actor), name: beast.name })}</p><div class="form-group"><select name="index">${options}</select></div>`,
        ok: { label: t("LASTARC.ShapeReplace"), callback: (evt, button) => Number(button.form.elements.index.value) }
      });
    } catch { replace = null; }
    if (replace === null || replace === undefined) return true;
    forms.splice(replace, 1, entry);
  } else {
    forms.push(entry);
  }
  await actor.setFlag(SYS(), "beastForms", forms);
  return true;
}

export async function forgetBeastForm(actor, index) {
  const forms = [...getBeastForms(actor)];
  if (index < 0 || index >= forms.length) return;
  forms.splice(index, 1);
  await actor.setFlag(SYS(), "beastForms", forms);
}

/* -------------------------------------------- */
/*  Transforming and reverting                   */
/* -------------------------------------------- */

/** Take a learned form: a primary action costing 2x the beast's level in MP. */
export async function takeBeastForm(actor, index) {
  if (!actor) return null;
  if (getActiveShape(actor)) { ui.notifications?.warn(t("LASTARC.ShapeAlreadyTransformed", { name: actor.name })); return null; }
  const form = getBeastForms(actor)[index];
  const source = form ? game.actors.get(form.actorId) : null;
  if (!source) { ui.notifications?.warn(t("LASTARC.ShapeNoSource", { name: form?.name ?? "?" })); return null; }
  const token = characterToken(actor);
  if (!token) { ui.notifications?.warn(t("LASTARC.ShapeNoToken", { name: actor.name })); return null; }

  const cost = 2 * (source.system.details?.level ?? 1);
  const mp = actor.system.resources.mp;
  if (cost > mp.value) {
    await chat(actor, `<div class="attack-outcome outcome-miss">${t("LASTARC.NotEnoughMana", { name: form.name, cost, current: mp.value })}</div>`);
    return null;
  }
  const spent = await actor.spendAction("primary");
  if (!spent) {
    ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.BeastShape"), category: t(LAST_ARC.actionCategories.primary) }));
    return null;
  }
  await actor.update({ "system.resources.mp.value": mp.value - cost });

  const w = Math.max(1, Math.round(token.width)), h = Math.max(1, Math.round(token.height));
  await playEffectAt("transform", footprintCenter(token.x, token.y, w, h, token.parent.grid.size), { squares: Math.max(w, h), wait: 900 });
  const result = await runAsGM("beginShape", {
    summonerUuid: actor.uuid,
    sourceActorId: source.id,
    sceneId: token.parent.id,
    tokenId: token.id,
    turns: shapeDuration(actor)
  });
  if (result) {
    const tk = token.parent.tokens.get(token.id);
    if (tk) playEffectAt("transformPuff", footprintCenter(tk.x, tk.y, Math.max(1, Math.round(tk.width)), Math.max(1, Math.round(tk.height)), tk.parent.grid.size), { squares: Math.max(tk.width, tk.height) });
  }
  const notes = [
    t("LASTARC.ShapeTakenCard", { name: actor.name, form: form.name }),
    t("LASTARC.SummonMpSpent", { cost }),
    t("LASTARC.SummonDuration", { turns: shapeDuration(actor) })
  ];
  if (result?.levelBonus) notes.push(t("LASTARC.ShapeLevelBonus", { bonus: result.levelBonus }));
  if (result?.wildMagick) notes.push(t("LASTARC.ShapeWildMagick"));
  if (result?.natureBlessing) notes.push(t("LASTARC.ShapeNatureBlessing"));
  await chat(actor, `<strong>${t("LASTARC.BeastShape")}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}`);
  return result;
}

/**
 * Revert to the character's own form. Called with the character or the
 * form Actor; `spendAction` (a primary action, taken by the form) only
 * for a voluntary revert.
 */
export async function revertBeastForm(actor, { reason = "manual", spendAction = true } = {}) {
  const character = await shapeOwner(actor);
  const active = getActiveShape(character);
  if (!character || !active) return false;
  if (spendAction) {
    const form = game.actors.get(active.formActorId) ?? character;
    const spent = await form.spendAction("primary");
    if (!spent) {
      ui.notifications?.warn(t("LASTARC.NoActionAvailable", { name: t("LASTARC.ShapeRevert"), category: t(LAST_ARC.actionCategories.primary) }));
      return false;
    }
  }
  const scene = game.scenes.get(active.sceneId);
  const tk = scene?.tokens.get(active.tokenId);
  if (tk && scene.id === canvas.scene?.id) {
    playEffectAt("revert", footprintCenter(tk.x, tk.y, Math.max(1, Math.round(tk.width)), Math.max(1, Math.round(tk.height)), scene.grid.size), { squares: Math.max(tk.width, tk.height) });
  }
  return runAsGM("endShape", { summonerUuid: character.uuid, reason });
}

/* -------------------------------------------- */
/*  GM-side                                      */
/* -------------------------------------------- */

function cleanItem(item) {
  const data = item.toObject();
  delete data._id;
  return data;
}

registerGMOps({
  async beginShape({ summonerUuid, sourceActorId, sceneId, tokenId, turns }) {
    const character = await fromUuid(summonerUuid);
    const source = game.actors.get(sourceActorId);
    const scene = game.scenes.get(sceneId);
    const token = scene?.tokens.get(tokenId);
    if (!character || !source || !token) return null;

    const folder = game.folders.find(f => f.type === "Actor" && f.name === "Summons" && !f.folder)
      ?? await Folder.create({ name: "Summons", type: "Actor", sorting: "a" });
    const data = source.toObject();
    delete data._id;
    data.folder = folder.id;
    data.name = `${character.name} (${source.name})`;
    const ownership = foundry.utils.deepClone(character.ownership ?? {});
    ownership.default = Math.min(ownership.default ?? 0, CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED);
    data.ownership = ownership;
    data.prototypeToken = { ...(data.prototypeToken ?? {}), actorLink: true, name: data.name };
    foundry.utils.setProperty(data, `flags.${SYS()}.shapeOf`, { characterUuid: character.uuid, sourceActorId });

    // +1 to defences, skills, attacks and damage per level above the beast.
    const levelBonus = Math.max(0, (character.system.details?.level ?? 1) - (source.system.details?.level ?? 1));
    const savageBite = hasFeature(character, "Savage Bite");
    for (const item of data.items ?? []) {
      if (item.type !== "naturalAttack") continue;
      if (levelBonus) foundry.utils.setProperty(item, "system.misc", (item.system?.misc ?? 0) + levelBonus);
      // Savage Bite: natural attacks deal +1 die in Beast Shape.
      if (savageBite && item.system?.damageFormula) item.system.damageFormula = addDice(item.system.damageFormula, 1);
    }
    if (levelBonus) {
      const L = String(levelBonus);
      data.effects = [...(data.effects ?? []), {
        name: t("LASTARC.ShapeLevelBonusEffect", { bonus: levelBonus }), img: "icons/svg/upgrade.svg",
        changes: [
          ...["reflex", "fortitude", "will"].map(d => ({ key: `system.defences.${d}.misc`, mode: 2, value: L })),
          ...Object.keys(LAST_ARC.weaponSkills).map(k => ({ key: `system.weaponSkills.${k}.misc`, mode: 2, value: L })),
          ...Object.keys(LAST_ARC.skills).map(k => ({ key: `system.skills.${k}.misc`, mode: 2, value: L }))
        ]
      }];
    }
    // Wild Magick (Druid): green magick (white too, with Fae Touched), and
    // your class features and talents, while transformed.
    const wildMagick = hasFeature(character, "Wild Magick");
    if (wildMagick) {
      const schools = hasFeature(character, "Fae Touched") ? ["green", "white"] : ["green"];
      for (const item of character.items) {
        if ((item.type === "spell" && schools.includes(item.system.school)) || item.type === "talent") data.items.push(cleanItem(item));
      }
    }

    const form = await Actor.create(data);
    // Your HP and MP are added to the beast's; the Break Gauge carries over
    // (Nature's Blessing: +3 steps and status effects cleared, curses aside).
    const gainedHp = form.system.resources.hp.max;
    const gainedMp = form.system.resources.mp.max;
    const natureBlessing = hasFeature(character, "Nature's Blessing");
    const ch = character.system;
    await form.update({
      "system.resources.hp.miscMax": (form.system.resources.hp.miscMax ?? 0) + ch.resources.hp.max,
      "system.resources.mp.miscMax": (form.system.resources.mp.miscMax ?? 0) + ch.resources.mp.max,
      "system.actionEconomy": foundry.utils.deepClone(ch.actionEconomy ?? {}),
      "system.breakGauge.value": natureBlessing ? Math.max(0, (ch.breakGauge?.value ?? 0) - 3) : (ch.breakGauge?.value ?? 0)
    });
    await form.update({
      "system.resources.hp.value": ch.resources.hp.value + gainedHp,
      "system.resources.mp.value": ch.resources.mp.value + gainedMp
    });
    for (const status of character.statuses ?? []) {
      if (natureBlessing && !String(status).startsWith("cursed")) continue;
      await form.toggleStatusEffect(status, { active: true });
    }

    const proto = source.prototypeToken;
    const original = { actorId: token.actorId, name: token.name, src: token.texture?.src ?? null, width: token.width, height: token.height };
    await token.update({
      actorId: form.id, actorLink: true, name: form.name,
      "texture.src": proto?.texture?.src ?? source.img,
      width: proto?.width ?? token.width, height: proto?.height ?? token.height
    });
    for (const combat of game.combats.filter(c => c.scene?.id === scene.id)) {
      const updates = combat.combatants.filter(cb => cb.tokenId === token.id).map(cb => ({ _id: cb.id, actorId: form.id }));
      if (updates.length) await combat.updateEmbeddedDocuments("Combatant", updates);
    }
    await character.setFlag(SYS(), "beastShape", {
      formActorId: form.id, sceneId, tokenId, original, gainedHp, gainedMp, turnsRemaining: turns
    });
    return { formActorId: form.id, levelBonus, wildMagick, natureBlessing };
  },

  async endShape({ summonerUuid, reason = "manual" }) {
    const character = await fromUuid(summonerUuid);
    const active = character ? getActiveShape(character) : null;
    if (!active) return false;
    const form = game.actors.get(active.formActorId);
    const scene = game.scenes.get(active.sceneId);
    const token = scene?.tokens.get(active.tokenId);

    // You lose the HP and MP the form gave you; 0 HP leaves you unconscious.
    const update = {};
    let unconscious = false;
    if (form) {
      const hp = Math.max(0, form.system.resources.hp.value - (active.gainedHp ?? 0));
      const mp = Math.max(0, form.system.resources.mp.value - (active.gainedMp ?? 0));
      update["system.resources.hp.value"] = Math.min(character.system.resources.hp.max, hp);
      update["system.resources.mp.value"] = Math.min(character.system.resources.mp.max, mp);
      update["system.breakGauge.value"] = form.system.breakGauge?.value ?? character.system.breakGauge.value;
      update["system.actionEconomy"] = foundry.utils.deepClone(form.system.actionEconomy ?? {});
      unconscious = hp <= 0;
    }
    await character.update(update);
    if (unconscious) await character.toggleStatusEffect("unconscious", { active: true });

    if (token) {
      const o = active.original ?? {};
      await token.update({
        actorId: o.actorId ?? character.id, actorLink: true, name: o.name ?? character.name,
        "texture.src": o.src ?? character.prototypeToken?.texture?.src ?? character.img,
        width: o.width ?? 1, height: o.height ?? 1
      });
      for (const combat of game.combats.filter(c => c.scene?.id === scene.id)) {
        const updates = combat.combatants.filter(cb => cb.tokenId === token.id).map(cb => ({ _id: cb.id, actorId: o.actorId ?? character.id }));
        if (updates.length) await combat.updateEmbeddedDocuments("Combatant", updates);
      }
    }
    await character.unsetFlag(SYS(), "beastShape");
    if (form) await form.delete();

    const reasonKey = {
      manual: "LASTARC.ShapeRevertManual",
      duration: "LASTARC.ShapeRevertDuration",
      knockedOut: "LASTARC.ShapeRevertKnockedOut"
    }[reason] ?? "LASTARC.ShapeRevertManual";
    await chat(character, `<div class="attack-note">${t(reasonKey, { name: character.name })}${unconscious ? ` ${t("LASTARC.ShapeRevertUnconscious", { name: character.name })}` : ""}</div>`);
    return true;
  }
});

/* -------------------------------------------- */
/*  Hooks (registered from the system entry)     */
/* -------------------------------------------- */

/** Start of the form's turn: count the duration down, and revert when it runs out. */
export async function tickBeastShape(actor) {
  if (!actor?.getFlag(SYS(), "shapeOf")) return;
  const character = await shapeOwner(actor);
  const active = getActiveShape(character);
  if (!active) return;
  if ((active.turnsRemaining ?? 0) <= 0) {
    await revertBeastForm(character, { reason: "duration", spendAction: false });
    return;
  }
  await character.setFlag(SYS(), "beastShape", { ...active, turnsRemaining: active.turnsRemaining - 1 });
}

/** Knocked out or killed in Beast Shape: revert at once. */
export async function checkBeastShapeDown(actor) {
  if (!actor?.getFlag(SYS(), "shapeOf")) return;
  const down = actor.system.resources.hp.value <= 0 || actor.statuses?.has("unconscious") || actor.statuses?.has("dead");
  if (down) await revertBeastForm(actor, { reason: "knockedOut", spendAction: false });
}

export const shapeshiftApi = { learnBeastForm, takeBeastForm, revertBeastForm, forgetBeastForm, getShapeContext };
