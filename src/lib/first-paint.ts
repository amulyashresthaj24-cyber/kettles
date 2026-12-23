/**
 * Runs before the first paint, so a saved Light or Analog choice never flashes
 * the default dark theme. AppShell takes over once it mounts.
 *
 * The marketing pages have their own display and never use Analog. Keep the
 * pattern in step with `isMarketingPage` in AppShell. Storage keys are the ones
 * in public/pet/display.js.
 */
export const FIRST_PAINT_SCRIPT = `try{var d=document.documentElement;d.dataset.theme=localStorage.getItem("flowmate-theme")==="light"?"light":"dark";if(localStorage.getItem("flowmate-analog")==="on"&&!/^\\/($|legal|features\\/?$|pricing\\/?$)/.test(location.pathname))d.setAttribute("data-analog","")}catch(e){}`;
