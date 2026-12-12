// Shared by the React application and the separate pet webview.
const ANALOG_KEY = "flowmate-analog";
export const THEME_KEY = "flowmate-theme";
const THEME_EVENT = "flowmate-theme-changed";

export function readAnalog() {
  return localStorage.getItem(ANALOG_KEY) === "on";
}

/** @param {() => void} notify */
export function subscribeDisplay(notify) {
  const changed = (event) => {
    if (!event.key || event.key === ANALOG_KEY || event.key === THEME_KEY) notify();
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
