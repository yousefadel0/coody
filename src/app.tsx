import { useEffect, useState } from "preact/hooks";
import { navigate, useRoute } from "./lib/router";
import { useToast } from "./lib/toast";
import { prefersReducedMotion } from "./lib/env";
import { InAppBanner } from "./components/InAppBanner";
import { Intro } from "./components/Intro";
import { Home } from "./pages/Home";
import { ToolPage } from "./pages/ToolPage";
import { DuoCorner } from "./duo/Duo";
import { duo } from "./duo/store";
import { Tour, TOUR_KEY } from "./duo/Tour";
import { PlusSheet, handleUnlockLink } from "./plus/PlusSheet";
import { freeLeft, isMetered, isPlus } from "./plus/state";
import { hostLines } from "./strings/host-lines.ar";
import { ar } from "./strings/ar";
import { lazy, Suspense } from "preact/compat";

// the admin page is a separate chunk: it never loads for normal visitors
const Admin = lazy(() => import("./plus/Admin"));
// what a seller's customer sees (/s/noor): the shop only, without كودي's own chatter
const ShopPage = lazy(() => import("./pages/ShopPage"));

const seenTour = () => {
  try {
    return !!localStorage.getItem(TOUR_KEY);
  } catch {
    return true;
  }
};

const INTRO_KEY = "coody.intro.v1";

/** The intro plays on the first visit to the home page only. DM deep links (/t/...) go straight to work. */
function shouldPlayIntro() {
  if (prefersReducedMotion()) return false;
  if (new URLSearchParams(location.search).has("intro")) return true;
  try {
    return location.pathname === "/" && !localStorage.getItem(INTRO_KEY);
  } catch {
    return false;
  }
}

export function App() {
  const path = useRoute();
  const [intro, setIntro] = useState(shouldPlayIntro);
  const [tour, setTour] = useState(false);
  const [fresh, setFresh] = useState(false);
  const msg = useToast();

  useEffect(() => {
    duo.start();
    handleUnlockLink();
    // the last free use of the week: a heads-up, never a wall
    const used = (e: Event) => {
      const tool = (e as CustomEvent).detail as string;
      if (isMetered(tool) && !isPlus() && freeLeft(tool) === 0) setTimeout(() => duo.dialogue(hostLines.plus.last), 7000);
    };
    addEventListener("coody:used", used);
    addEventListener("coody:new-version", () => setFresh(true));
    const replay = () => {
      if (location.pathname !== "/") return navigate("/"), setTimeout(() => setTour(true), 600);
      setTour(true);
    };
    addEventListener("coody:tour", replay);
    return () => removeEventListener("coody:tour", replay);
  }, []);
  // first visit to the home page: after the opening titles, كودي walks in and gives the tour
  useEffect(() => {
    if (!intro && path === "/" && !seenTour()) setTour(true);
  }, [intro]);

  if (path === "/admin")
    return (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    );
  const shop = path.match(/^\/s(?:\/([\w-]*))?\/?$/);
  if (shop)
    return (
      <Suspense fallback={null}>
        <ShopPage id={shop[1] ?? ""} />
      </Suspense>
    );
  const tool = path.match(/^\/t\/([\w-]+)\/?$/);
  const isHome = !tool;

  return (
    <>
      <div class="frame-edge" aria-hidden="true" />
      <div class="poster">
        <InAppBanner />
        {isHome ? (
          <Home
            ready={!intro}
            onReplayIntro={() => {
              window.scrollTo(0, 0);
              setIntro(true);
            }}
          />
        ) : (
          <ToolPage id={tool[1]} key={tool[1]} />
        )}
      </div>
      {intro && isHome && (
        <Intro
          onDone={() => {
            try {
              localStorage.setItem(INTRO_KEY, "1");
            } catch {
              /* private mode */
            }
            setIntro(false);
          }}
        />
      )}
      {!intro && <DuoCorner />}
      {tour && isHome && <Tour onDone={() => setTour(false)} />}
      <PlusSheet />
      {fresh && (
        <div class="fresh" role="status">
          {ar.update.text}
          <button type="button" onClick={() => location.reload()}>
            {ar.update.go}
          </button>
        </div>
      )}
      {msg && (
        <div class="toast" role="status" key={msg}>
          {msg}
        </div>
      )}
    </>
  );
}
