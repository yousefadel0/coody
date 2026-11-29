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
import { App } from "./app";
import { upgradeLegacyHash } from "./lib/router";
import { initAnalytics } from "./lib/analytics";

upgradeLegacyHash();
initAnalytics();
render(<App />, document.getElementById("app")!);
