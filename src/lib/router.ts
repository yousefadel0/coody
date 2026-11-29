import { useEffect, useState } from "preact/hooks";

const NAV = "coody:nav";

/** Old v1 links used hashes (#pdf). Turn them into clean deep links (/t/pdf) once, on load. */
export function upgradeLegacyHash() {
  const id = location.hash.replace(/^#\/?/, "").split("?")[0];
  if (/^(pdf|photos|merge)$/.test(id) && location.pathname === "/") {
    history.replaceState(null, "", `/t/${id}${location.search}`);
  }
}

function commit(path: string, replace: boolean) {
  if (replace) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAV));
}

export function navigate(path: string, { replace = false } = {}) {
  if (path === location.pathname + location.search) return;
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !reduce) {
    doc.startViewTransition(() => {
      commit(path, replace);
      window.scrollTo(0, 0);
      return new Promise<void>((r) => setTimeout(r, 30)); // let Preact paint the new page
    });
  } else {
    commit(path, replace);
    window.scrollTo(0, 0);
  }
}

export function useRoute(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const sync = () => setPath(location.pathname);
    addEventListener("popstate", sync);
    addEventListener(NAV, sync);
    return () => {
      removeEventListener("popstate", sync);
      removeEventListener(NAV, sync);
    };
  }, []);
  return path;
}

/** onClick for <a href> that keeps it an SPA navigation (and still works with ctrl/middle click). */
export function linkClick(e: MouseEvent) {
  const a = (e.currentTarget as HTMLAnchorElement) || null;
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  e.preventDefault();
  navigate(url.pathname + url.search);
}
