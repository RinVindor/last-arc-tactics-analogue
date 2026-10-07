/**
 * Character-sheet color theme (a purely cosmetic, per-client preference —
 * see the "sheetTheme" setting registered in last-arc-tactics-analogue.mjs).
 *
 * Every sheet in this system already reads its colors from the --la-*
 * custom properties defined on the window's own root element (see the
 * ".last-arc.sheet" block at the top of last-arc.css), and Foundry itself
 * already re-points those same variables for its own "Interface > Color
 * Scheme" setting via the ".last-arc.theme-dark" override block. Option 2
 * (FF Blue) follows that exact same pattern with one more override block,
 * ".last-arc.theme-ffblue" — a nod to the classic SNES-era Final Fantasy
 * menu look (deep navy panels, pale borders, gold highlights).
 *
 * Option 3 (Gilded Border) is a different kind of theme — it doesn't
 * touch the --la-* palette at all (it renders with the same colors as
 * Option 1/Default), it instead re-styles the window's own outer chrome
 * (the ".application" box Foundry itself draws, border/corners/header —
 * NOT this system's in-sheet ".sheet-header") with a thick rounded gold
 * frame, matched to a reference image the user supplied. See
 * ".last-arc.theme-gilded" in last-arc.css.
 *
 * Both are plain mutually-exclusive choices of the one "sheetTheme"
 * setting (not independently stackable toggles) — picking one clears
 * whichever class the other would have set.
 *
 * applySheetTheme() keeps those classes in sync with the current setting
 * value; it's called from each sheet's own _onRender (actor-sheet.mjs
 * covers Character/NPC/Beast via inheritance; vehicle-sheet.mjs and
 * item-sheet.mjs call it directly) since each sheet's root element
 * (this.element) is only reliably available once rendered.
 */

export const SHEET_THEME_SETTING_KEY = "sheetTheme";

export const SHEET_THEME_FFBLUE = "ffBlue";
export const SHEET_THEME_GILDED = "gilded";

export const SHEET_THEMES = {
  default: "LASTARC.SheetThemeDefault",
  [SHEET_THEME_FFBLUE]: "LASTARC.SheetThemeFfBlue",
  [SHEET_THEME_GILDED]: "LASTARC.SheetThemeGilded"
};

/**
 * Toggle the current theme's class(es) onto a sheet's root window element.
 * Safe to call on any element (actor or item sheet) — it's a no-op if
 * the element isn't there yet.
 *
 * Foundry positions windows with a CSS "transform" (for smooth GPU-
 * accelerated dragging), which leaves an already-open, already-composited
 * window's border stale after a plain class swap like this — Chromium
 * just doesn't always repaint it until something forces a real layout
 * pass (which is why resizing the window manually "fixes" it — see the
 * header comment on .theme-gilded in last-arc.css for the full story).
 * Reading offsetHeight right after toggling the class forces exactly
 * that reflow, so the Gilded Border theme's frame renders correctly
 * immediately rather than only after the player resizes the window.
 * @param {HTMLElement|null|undefined} element  A sheet's `this.element`.
 */
export function applySheetTheme(element) {
  if (!element) return;
  const theme = game.settings.get(game.system.id, SHEET_THEME_SETTING_KEY);
  element.classList.toggle("theme-ffblue", theme === SHEET_THEME_FFBLUE);
  element.classList.toggle("theme-gilded", theme === SHEET_THEME_GILDED);
  void element.offsetHeight;
}

/**
 * Re-applies the current theme to every currently-open last-arc sheet —
 * used as the setting's onChange so flipping the theme takes effect
 * immediately rather than only on that sheet's next unrelated re-render
 * (same reasoning as refreshBulkForCoinSettings in
 * last-arc-tactics-analogue.mjs).
 */
export function refreshSheetThemeForOpenSheets() {
  for (const app of foundry.applications.api.ApplicationV2.instances?.() ?? []) {
    if (app?.element?.classList?.contains("last-arc")) {
      applySheetTheme(app.element);
    }
  }
}
