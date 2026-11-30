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
    if (performance.now() > 30_000 || location.pathname.startsWith("/admin") || sessionStorage.getItem("coody.swReload")) return;
    sessionStorage.setItem("coody.swReload", "1");
    location.reload();
  });
}
