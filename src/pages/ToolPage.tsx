import type { ComponentChildren, ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { TOOLS, findTool, toolRoute, type ToolDef, type ToolProps } from "../tools";
import { linkClick, navigate } from "../lib/router";
import { track } from "../lib/analytics";
import { duo } from "../duo/store";
import { DuoStrip } from "../duo/Duo";
import { Mascot } from "../components/Mascot";
import { ToolIcon } from "../components/ToolIcon";

const IG_URL = "https://www.instagram.com/c0ody/";

let firstPage = true;

/** /t/<id>: looks the tool up in the registry and lazy-loads its code. */
export function ToolPage({ id }: { id: string }) {
  const tool = findTool(id);
  const [Comp, setComp] = useState<ComponentType<ToolProps> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!tool) return;
    document.title = `${tool.titleAr} | كودي`;
    track("tool_open", { tool: tool.id });
    // the duo welcomes you: "جيت عشان «الجروب»؟" when you land here from a DM link, else the tool intro
    const fromOutside = firstPage && !document.referrer.startsWith(location.origin);
    firstPage = false;
    const hello = setTimeout(() => (fromOutside ? duo.arrival(tool.titleAr) : duo.toolIntro(tool.id)), 700);
    // left without trying anything after 20 s? they tease you on the home page
    const since = Date.now();
    let used = false;
    const markUsed = () => (used = true);
    addEventListener("coody:activity", markUsed);
    if (tool.status !== "ready" || !tool.load) return;
    let alive = true;
    tool
      .load()
      .then((m) => alive && setComp(() => m.default))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      clearTimeout(hello);
      removeEventListener("coody:activity", markUsed);
      if (!used && Date.now() - since > 20_000) sessionStorage.setItem("coody.leftEmpty", "1");
      document.title = "كودي | البرمجة على قد العقل";
    };
  }, [id]);

  if (!tool) {
    return (
      <ToolFrame>
        <div class="tool-empty">
          <Mascot mood="thinking" size={180} />
          <h1 class="display">الصفحة دي مش موجودة</h1>
          <a class="btn" href="/" onClick={linkClick}>
            ارجع للأدوات
          </a>
        </div>
      </ToolFrame>
    );
  }

  return (
    <ToolShell tool={tool}>
      {tool.status !== "ready" ? (
        <div class="tool-empty">
          <Mascot mood="idea" size={180} />
          <p class="lead">{ar.home.soonToast}</p>
          <a class="btn" href="/" onClick={linkClick}>
            ارجع للأدوات
          </a>
        </div>
      ) : failed ? (
        <div class="tool-empty">
          <Mascot mood="error" size={180} />
          <p class="lead">معرفتش أحمّل الأداة. اتأكد من النت وجرّب تاني.</p>
          <button class="btn" onClick={() => location.reload()}>
            {ar.tool.tryAgain}
          </button>
        </div>
      ) : Comp ? (
        <Comp tool={tool} />
      ) : (
        <div class="tool-loading" aria-busy="true">
          <Mascot mood="thinking" size={150} />
        </div>
      )}
    </ToolShell>
  );
}

function ToolFrame({ children }: { children: ComponentChildren }) {
  return <div class="tool">{children}</div>;
}

export function ToolShell({ tool, children }: { tool: ToolDef; children: ComponentChildren }) {
  return (
    <div class="tool">
      <div class="tool-top">
      <header class="toolbar">
        <a
          class="icon-btn"
          href="/"
          aria-label={ar.tool.back}
          onClick={(e) => {
            // came from home? go back in history so scroll position is kept
            if (history.length > 1 && document.referrer.startsWith(location.origin)) {
              e.preventDefault();
              history.back();
            } else linkClick(e);
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </a>
        <span class="toolbar-icon">
          <ToolIcon id={tool.icon} size={40} />
        </span>
        <h1 class="toolbar-title display">{tool.titleAr}</h1>
        {tool.episode && <span class="ticket toolbar-ep">{t(ar.tool.episode, { n: tool.episode })}</span>}
      </header>
      <DuoStrip hint={tool.promiseAr ?? tool.shortAr} />
      </div>
      <div class="tool-main">{children}</div>
      <footer class="tool-footer">
        {tool.colabUrl && (
          <a class="colab-card term" href={tool.colabUrl} target="_blank" rel="noopener" onClick={() => track("colab_click", { tool: tool.id })}>
            <div class="term-bar">
              <i />
              <i />
              <i />
              <span>{tool.id}.ipynb</span>
            </div>
            <div class="colab-body">
              <span class="colab-prompt ltr">&gt;&gt;&gt;</span>
              <span>
                <b class="display">{ar.tool.colab}</b>
                <small>{ar.tool.colabSub}</small>
              </span>
              <span class="colab-arrow" aria-hidden="true">
                ←
              </span>
            </div>
          </a>
        )}
        <p class="privacy-line">🔒 {ar.tool.privacy}</p>
        <MoreFromCoody current={tool.id} />
        <div class="tool-footer-links">
          <a href="/" onClick={linkClick} class="link-btn">
            كل الأدوات
          </a>
          <a href={IG_URL} target="_blank" rel="noopener" class="link-btn" onClick={() => track("follow_click", { from: tool.id })}>
            {t(ar.tool.follow, { handle: "" })}
            <bdi dir="ltr">{ar.brand.handle}</bdi>
          </a>
        </div>
      </footer>
    </div>
  );
}

/** "عايز تعرف كودي بيعمل إيه تاني؟" + follow + a teaser for another tool (newest you're not on). */
function MoreFromCoody({ current }: { current: string }) {
  const next = TOOLS.filter((x) => x.status === "ready" && x.id !== current).sort((a, b) => (b.episode ?? 0) - (a.episode ?? 0))[0];
  return (
    <div class="card more-card">
      <p class="card-title">{ar.tool.moreTitle}</p>
      <a class="btn btn--olive" href={IG_URL} target="_blank" rel="noopener" onClick={() => track("follow_click", { from: `${current}-more` })}>
        {t(ar.tool.moreFollow, { handle: "" })}
        <bdi dir="ltr">{ar.brand.handle}</bdi>
      </a>
      {next && (
        <a class="more-next" href={toolRoute(next.id)} onClick={linkClick}>
          <ToolIcon id={next.icon} size={44} />
          <span>{t(ar.tool.tryAlso, { tool: next.titleAr })}</span>
          <span aria-hidden="true">←</span>
        </a>
      )}
    </div>
  );
}

// keep navigate exported for tools that want to jump between each other
export { navigate };
