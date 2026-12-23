import { render } from "preact";
import "@fontsource/lalezar/arabic-400.css";
import "@fontsource/lalezar/latin-400.css";
import "@fontsource-variable/cairo/wght.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/mascot.css";
import "./styles/intro.css";
import "./styles/home.css";
import "./styles/tool.css";
import "./styles/viral.css";
import "./duo/duo.css";
import "./plus/plus.css";
import { App } from "./app";
import { upgradeLegacyHash } from "./lib/router";
import { initAnalytics } from "./lib/analytics";

upgradeLegacyHash();
initAnalytics();
render(<App />, document.getElementById("app")!);

// A new version was released: the browser installs it in the background and hands over control.
// If that happens right after opening (before you've done anything), reload once so you see the
// new Coody now instead of on your next visit. Never on /admin, never twice in one session.
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // already in the middle of something: offer it instead (a seller with the page open all day would never see it)
    if (performance.now() > 30_000 || sessionStorage.getItem("coody.swReload")) return void window.dispatchEvent(new Event("coody:new-version"));
    if (location.pathname.startsWith("/admin")) return;
    sessionStorage.setItem("coody.swReload", "1");
    location.reload();
  });
  // coming back to a page left open: look for a new version (at most every 20 minutes)
  let looked = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() - looked < 20 * 60_000) return;
    looked = Date.now();
    navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  });
}
