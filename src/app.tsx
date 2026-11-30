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
  const msg = useToast();

  useEffect(() => {
    duo.start();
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
      {msg && (
        <div class="toast" role="status" key={msg}>
          {msg}
        </div>
      )}
    </>
  );
}
