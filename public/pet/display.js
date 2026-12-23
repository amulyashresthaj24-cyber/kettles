// Shared by the React application and the separate pet webview.
const ANALOG_KEY = "flowmate-analog";
const STILL_KEY = "flowmate-analog-still";
const CAT_KEY = "flowmate-analog-cat-tucked";
export const THEME_KEY = "flowmate-theme";
const THEME_EVENT = "flowmate-theme-changed";

export function readAnalog() {
  return localStorage.getItem(ANALOG_KEY) === "on";
}

/** Analog only: the kettle holds still. */
export function readStill() {
  return localStorage.getItem(STILL_KEY) === "on";
}

/** @param {boolean} still */
export function setStill(still) {
  if (still) localStorage.setItem(STILL_KEY, "on");
  else localStorage.removeItem(STILL_KEY);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Analog only: the sidebar cat is tucked away, all but its ears and eyes. */
export function readCatTucked() {
  return localStorage.getItem(CAT_KEY) === "on";
}

/** @param {boolean} tucked */
export function setCatTucked(tucked) {
  if (tucked) localStorage.setItem(CAT_KEY, "on");
  else localStorage.removeItem(CAT_KEY);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** @param {() => void} notify */
export function subscribeDisplay(notify) {
  const changed = (event) => {
    if (!event.key || [ANALOG_KEY, THEME_KEY, STILL_KEY, CAT_KEY].includes(event.key)) notify();
  };
  window.addEventListener(THEME_EVENT, notify);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(THEME_EVENT, notify);
    window.removeEventListener("storage", changed);
  };
}

/** @param {boolean} analog @param {{analogMascot?: string, activeMascot?: string} | null | undefined} prefs */
export function resolvePetMascot(analog, prefs) {
  if (analog && prefs?.analogMascot !== "usual") return "cat";
  const selected = prefs?.activeMascot;
  if (selected === "female" || selected === "sprite2") return "female";
  return selected === "custom" ? "custom" : "kettle";
}

/** @param {boolean} enabled */
export function setAnalog(enabled) {
  if (enabled) localStorage.setItem(ANALOG_KEY, "on");
  else localStorage.removeItem(ANALOG_KEY);
  window.dispatchEvent(new Event(THEME_EVENT));
}
