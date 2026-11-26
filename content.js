// Runs on github.com: marks files matching the popup's patterns as Viewed on request,
// and hides Viewed files while the "Hide viewed files" setting is on.
(() => {
  // After an extension reload the old copy of this script lingers in open tabs; retire it.
  const token = {};
  window.__prvInstance = token;
  const live = () => window.__prvInstance === token;

  const PR_FILES = /\/pull\/\d+\/(files|changes)/;
  const PATH_LIKE = /^(?=.*[A-Za-z])\S*[./]\S*$/;
  const VIEWED_LABEL = /^((not )?viewed|(un)?mark (file )?as viewed)$/i;
  const HIDDEN = "prv-hidden";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // GitHub pads file names with zero-width and bidi marks; drop them before matching.
  const isInvisible = (n) =>
    (n >= 0x200b && n <= 0x200f) || (n >= 0x202a && n <= 0x202e) || (n >= 0x2066 && n <= 0x2069);
  const clean = (s) =>
    [...(s || "")].filter((c) => !isInvisible(c.codePointAt(0))).join("").trim();

  // "*" matches anything (slashes included) across the whole path; no "*" means "contains".
  function matcherFor(patterns) {
    const tests = patterns.map((raw) => {
      const p = raw.trim().toLowerCase();
      if (!p.includes("*")) return (path) => path.includes(p);
      const esc = p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
      const re = new RegExp("^" + esc.join(".*") + "$");
      return (path) => re.test(path);
    });
    return (path) => tests.some((t) => t(path.toLowerCase()));
  }

  function toast(text) {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText =
      "position:fixed;bottom:24px;right:24px;z-index:2147483647;padding:10px 14px;" +
      "border-radius:8px;background:#1f2328;color:#fff;font:13px/1.4 -apple-system,sans-serif;" +
      "box-shadow:0 4px 12px rgba(0,0,0,.3)";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  // Classic UI: input.js-reviewed-checkbox. New React UI: a toggle labelled "Viewed".
  function viewedControls() {
    const classic = [...document.querySelectorAll("input.js-reviewed-checkbox")];
    const react = [...document.querySelectorAll('button, [role="checkbox"], input[type="checkbox"]')].filter(
      (el) =>
        !el.classList.contains("js-reviewed-checkbox") &&
        VIEWED_LABEL.test(clean(el.getAttribute("aria-label") || el.textContent))
    );
    return [...classic, ...react];
  }

  // true / false, or null when the control exposes no state (we never click those).
  function viewedState(el) {
    if (el instanceof HTMLInputElement) return el.checked;
    for (const attr of ["aria-pressed", "aria-checked"]) {
      const v = el.getAttribute(attr);
      if (v === "true" || v === "false") return v === "true";
    }
    const label = clean(el.getAttribute("aria-label"));
    if (/^unmark/i.test(label)) return true;
    if (/^(mark|not viewed)/i.test(label)) return false;
    return null;
  }

  function pathText(box, el) {
    const attr = box.querySelector("[data-file-path]");
    if (attr) return attr.getAttribute("data-file-path");
    for (const n of box.querySelectorAll("a, h3, h4, code, span, div")) {
      if (n.contains(el) || el.contains(n)) continue;
      const t = clean(n.textContent);
      if (PATH_LIKE.test(t)) return t;
    }
    return null;
  }

  // { path, box } for a Viewed control: box is the whole file block, used for hiding.
  function locate(el, controls) {
    const tagged = el.closest("[data-tagsearch-path]");
    if (tagged) return { path: tagged.getAttribute("data-tagsearch-path"), box: tagged };
    const header = el.closest(".file-header[data-path]");
    if (header) return { path: header.getAttribute("data-path"), box: header.closest(".file") || header };

    // React UI: the smallest ancestor holding a path-shaped text is the header; the largest
    // holding no other Viewed control (and no page chrome) is the file block.
    let path = null;
    let box = null;
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.matches("main, nav") || n.querySelector('h1, nav, [role="tree"]')) break;
      if (controls.some((c) => c !== el && n.contains(c))) break;
      box = n;
      if (!path) path = pathText(n, el);
    }
    return path ? { path, box } : null;
  }

  async function mark(patterns) {
    const matches = matcherFor(patterns);
    const done = new Set();
    let marked = 0;
    let unknown = 0;

    async function markRendered() {
      const controls = viewedControls();
      for (const el of controls) {
        const file = locate(el, controls);
        if (!file || !matches(file.path) || done.has(file.path)) continue;
        done.add(file.path);
        const state = viewedState(el);
        if (state === null) unknown++;
        if (state !== false) continue;
        el.click();
        marked++;
        await sleep(150);
      }
    }

    function scrollerFor(el) {
      for (let n = el && el.parentElement; n; n = n.parentElement) {
        const oy = getComputedStyle(n).overflowY;
        if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight) return n;
      }
      return document.scrollingElement;
    }

    await markRendered();

    // Both UIs render files lazily, so walk the page to make every file header exist once.
    const scroller = scrollerFor(viewedControls()[0]);
    const start = scroller.scrollTop;
    scroller.scrollTop = 0;
    for (let i = 0; i < 1000; i++) {
      await sleep(350);
      await markRendered();
      const before = scroller.scrollTop;
      scroller.scrollTop = before + scroller.clientHeight * 0.8;
      if (scroller.scrollTop === before) break;
    }
    scroller.scrollTop = start;

    const result = { marked, already: done.size - marked - unknown, unknown };
    let msg = `Marked ${marked} file(s) as Viewed; ${result.already} already viewed.`;
    if (unknown) msg += ` ${unknown} skipped: could not read their Viewed state.`;
    toast(msg);
    return result;
  }

  // ---- Hide viewed files ----

  let hideViewed = false;
  let timer = null;

  function applyHide() {
    const want = new Set();
    if (hideViewed && PR_FILES.test(location.pathname)) {
      const controls = viewedControls();
      for (const el of controls) {
        if (viewedState(el) !== true) continue;
        const file = locate(el, controls);
        if (file) want.add(file.box);
      }
    }
    for (const n of document.querySelectorAll("." + HIDDEN)) if (!want.has(n)) n.classList.remove(HIDDEN);
    for (const n of want) if (!n.classList.contains(HIDDEN)) n.classList.add(HIDDEN);
  }

  const observer = new MutationObserver(() => schedule());
  function schedule() {
    if (!live()) return observer.disconnect();
    clearTimeout(timer);
    timer = setTimeout(applyHide, 250);
  }

  function setHide(on) {
    hideViewed = on;
    observer.disconnect();
    if (on) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["aria-pressed", "aria-checked"],
      });
    }
    applyHide();
  }

  const style = document.createElement("style");
  style.textContent = `.${HIDDEN} { display: none !important; }`;
  document.documentElement.appendChild(style);

  // A classic checkbox's checked state is not an attribute, so the observer misses it.
  document.addEventListener("change", () => hideViewed && schedule(), true);
  document.addEventListener("click", () => hideViewed && schedule(), true);

  chrome.storage.sync.get({ hideViewed: false }).then((v) => setHide(v.hideViewed));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (live() && area === "sync" && changes.hideViewed) setHide(changes.hideViewed.newValue);
  });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!live() || msg.type !== "mark") return;
    if (!PR_FILES.test(location.pathname)) {
      reply({ error: "Open a pull request's Files changed tab first." });
      return;
    }
    if (window.__prvRunning) {
      reply({ busy: true });
      return;
    }
    window.__prvRunning = true;
    mark(msg.patterns)
      .then(reply)
      .finally(() => (window.__prvRunning = false));
    return true;
  });
})();
