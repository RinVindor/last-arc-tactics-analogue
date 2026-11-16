/**
 * Last Arc: Tactics Analogue — Ethos Profiles (Rules Cyclopedia, Chapter 4)
 * -------------------------------------------------
 * Creates the nine ethos profiles from p.56-57 as world "ethos" items in
 * an "Ethos" folder: Pure Good, Neutral Good, Corrupt Good, Pure
 * Neutral, Neutral, Corrupt Neutral, Pure Evil, Neutral Evil and
 * Corrupt Evil. Each item's name is the profile name the stat blocks
 * use, so dropping one on a sheet's Ethos slot (Main > Core tab) writes
 * the same text into the actor's ethos field.
 *
 * Safe to re-run: an ethos item whose name already exists is skipped.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

const ETHOS_PROFILES = [
  {
    name: "Pure Good", title: "The Paragon", abbr: "PG",
    text: "The classic hero, with a strong sense of justice and virtue. They seek to better the world through good deeds and chivalrous conduct. Benevolent, loyal, and trustworthy, these individuals take active steps to aid those in need, even when it is inconvenient or at their own expense. Pacifists and noble warriors alike may walk this righteous path."
  },
  {
    name: "Neutral Good", title: "The Everyman", abbr: "NG",
    text: "The reluctant hero, not guided by any sort of strong convictions or principles, often ambivalent to the world’s issues. However, they are good at heart and, when the chips are down, will ultimately do the right thing. While they do not necessarily seek to help those in need, they are not ones to turn a blind eye to the suffering others. Most average people are likely to start with this, as most individuals are good at heart."
  },
  {
    name: "Corrupt Good", title: "The Anti-Hero", abbr: "CG",
    text: "This may be a person that believes the ends justify the means, one who is not above using whatever methods are necessary to achieve the greater good. Alternatively, this could be a person of noble conduct plagued by personal vices. While their conduct may be less than savory, their ideals align with the common good. This may be a pious, yet decadent noble, or even a vigilante that takes the law into their own hands."
  },
  {
    name: "Pure Neutral", title: "The Romantic", abbr: "PN",
    text: "Neither good nor evil, these individuals live for the pursuit of beauty, passion, and ideals. They are pure of heart, but their gaze is usually inward, chasing love, artistry, and glory above all. While such motivations oft serve the greater good, they may just as likely compromise their quest in a moment of weakness. Traveling performers, embellishing tales of heroism, and gallant knights, fighting for honour and favour, may just fill this role."
  },
  {
    name: "Neutral", title: "The Bystander", abbr: "N",
    text: "People that carry on their day-to-day lives with little thought to ideological or philosophical leanings. Few characters, outside of maybe commoners, lack such conviction and identity. This ethos is more commonly found among beasts, as they operate on instinct alone."
  },
  {
    name: "Corrupt Neutral", title: "The Scoundrel", abbr: "CN",
    text: "Individuals that are out for themselves first and foremost. While they aren’t necessarily the type to go out of their way to harm innocents, they are certainly opportunists above all else, and will gladly take advantage of others when it suits them. Thieves, mercenaries, and other vagrants might find themselves aligned with this profile."
  },
  {
    name: "Pure Evil", title: "The Anti-Villain", abbr: "PE",
    text: "The road to hell is paved with good intentions. Characters of this ethos may be misguided or even delusional, believing their cause to be just. They may try to impose their vision for a better world onto others, caring little for what they take or destroy in the process, seeing it as a necessary evil. Among the most dangerous of profiles, as people with such fanaticism and warped morality will stop at nothing to bring about their desired change. Fallen and misguided heroes will oft walk this twisted path."
  },
  {
    name: "Neutral Evil", title: "The Schemer", abbr: "NE",
    text: "The patient one that lays their plans far in advance. Concerned with neither ideology nor principle, they are focused solely on bringing their evil designs to fruition. They play their cards close to the chest, concealing their true intentions from others. They may appear outwardly benevolent when needed, while exerting immense cruelty when no one is watching. Cultists, wicked advisors, and assassins may best align with this profile."
  },
  {
    name: "Corrupt Evil", title: "The Tyrant", abbr: "CE",
    text: "The true face of villainy, these selfish people are consumed by avarice and greed, knowing nothing but self-indulgence, cruelty, and malice. They seek to dominate others, preying upon the weak. They will destroy anyone who gets in their way with absolutely no pity and zero remorse. Dark lords, wicked sorcerers, and tyrannical kings occupy this dark place."
  }
];

(async () => {
  if (game.system.id !== "last-arc-tactics-analogue") {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }

  const folder = game.folders.find(f => f.type === "Item" && f.name === "Ethos" && !f.folder)
    ?? await Folder.create({ name: "Ethos", type: "Item", folder: null, sorting: "m" });

  const existing = new Set(game.items.filter(i => i.type === "ethos").map(i => i.name));
  const toCreate = [];
  const skipped = [];
  ETHOS_PROFILES.forEach((p, i) => {
    if (existing.has(p.name)) { skipped.push(p.name); return; }
    toCreate.push({
      name: p.name,
      type: "ethos",
      folder: folder.id,
      sort: (i + 1) * 100,
      system: {
        description: `<p><strong>${p.name}: ${p.title} (${p.abbr})</strong></p><p>${p.text}</p><p><em>Rules Cyclopedia, Chapter 4: Ethos (p.56-57).</em></p>`
      }
    });
  });

  const created = toCreate.length ? await Item.createDocuments(toCreate) : [];
  const message = `<div class="last-arc-attack"><strong>Create Ethos Profiles</strong>`
    + `<div class="attack-note">Created ${created.length} ethos profile${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Ethos folder in the Items sidebar. Drag one onto a sheet's Ethos slot (Main &gt; Core tab).</div></div>`;
  ui.notifications.info(`Last Arc: created ${created.length} Ethos item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
  console.log("Last Arc | Create Ethos Profiles:", { created: created.map(i => i.name), skipped });
})();
