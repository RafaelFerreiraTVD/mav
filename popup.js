const $ = (id) => document.getElementById(id);
const DEFAULTS = {
  rules: [
    { pattern: "*.json", enabled: true },
    { pattern: "*test.go", enabled: true },
  ],
  hideViewed: false,
};
const PR_FILES = /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+\/(files|changes)/;

let rules = [];
let tabId = null;
let running = false;

const activePatterns = () => rules.filter((r) => r.enabled).map((r) => r.pattern);

function setStatus(text, kind = "") {
  $("status").textContent = text;
  $("status").className = kind;
}

function render() {
  const list = $("list");
  list.replaceChildren();
  if (rules.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No patterns yet. Add one below.";
    list.append(empty);
  }
  rules.forEach((rule, i) => {
    const row = $("rowTpl").content.firstElementChild.cloneNode(true);
    const toggle = row.querySelector(".switch");
    row.classList.toggle("off", !rule.enabled);
    row.querySelector("code span").textContent = rule.pattern;
    row.querySelector("code").title = rule.pattern;
    toggle.checked = rule.enabled;
    toggle.addEventListener("change", () => {
      rule.enabled = toggle.checked;
      saveRules();
    });
    row.querySelector(".del").addEventListener("click", () => {
      rules.splice(i, 1);
      saveRules();
    });
    list.append(row);
  });

  const on = activePatterns().length;
  $("count").textContent = rules.length ? `${on} of ${rules.length} on` : "";
  $("addBtn").disabled = $("pattern").value.trim() === "";
  $("run").disabled = running || tabId === null || on === 0;
}

function saveRules() {
  chrome.storage.sync.set({ rules });
  render();
}

function addPattern() {
  const pattern = $("pattern").value.trim();
  if (!pattern) return;
  const existing = rules.find((r) => r.pattern.toLowerCase() === pattern.toLowerCase());
  if (existing) existing.enabled = true;
  else rules.push({ pattern, enabled: true });
  $("pattern").value = "";
  saveRules();
  $("list").scrollTop = $("list").scrollHeight;
}

async function send(msg) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    // Tab was open before the extension (re)loaded, so it has no content script yet.
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return chrome.tabs.sendMessage(tabId, msg);
  }
}

async function run() {
  running = true;
  render();
  $("run").classList.add("busy");
  $("runLabel").textContent = "Working...";
  setStatus("Scrolling through the files...");

  try {
    const result = await send({ type: "mark", patterns: activePatterns() });
    if (result.error) setStatus(result.error, "warn");
    else if (result.busy) setStatus("Already running on this page.", "warn");
    else if (!result.marked && !result.already && !result.unknown) setStatus("No matching files found.", "warn");
    else {
      let msg = `Marked ${result.marked} file${result.marked === 1 ? "" : "s"}`;
      if (result.already) msg += ` · ${result.already} already viewed`;
      if (result.unknown) msg += ` · ${result.unknown} skipped`;
      setStatus(msg, "ok");
    }
  } catch (err) {
    setStatus(err.message, "warn");
  } finally {
    running = false;
    $("run").classList.remove("busy");
    $("runLabel").textContent = "Mark as Viewed";
    render();
  }
}

$("add").addEventListener("submit", (e) => {
  e.preventDefault();
  addPattern();
});
$("pattern").addEventListener("input", render);
$("run").addEventListener("click", run);
$("hideViewed").addEventListener("change", () => chrome.storage.sync.set({ hideViewed: $("hideViewed").checked }));

(async () => {
  const saved = await chrome.storage.sync.get(DEFAULTS);
  rules = saved.rules;
  $("hideViewed").checked = saved.hideViewed;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (PR_FILES.test(tab.url || "")) tabId = tab.id;
  else setStatus("Open a pull request's Files changed tab to mark files.", "warn");

  render();
  $("pattern").focus();
})();
