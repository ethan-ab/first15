// Local imports never leave this page. Rebuild only the report when switching.
const gallery = JSON.parse(document.getElementById("catalog").textContent);
const host = document.getElementById("playground");
const blank = host.cloneNode(true);
const repo = "https://github.com/ethan-ab/first15";
let active;
function switchLaunch(report, selected) {
  active?.dispose();
  host.replaceChildren(...blank.cloneNode(true).childNodes);
  const el = (selector) => host.querySelector(selector);
  el("#info span").textContent = "";
  el(".actions").insertAdjacentHTML(
    "afterbegin",
    `
    <a class="github" href="${repo}" target="_blank" rel="noopener" aria-label="First15 on GitHub">GitHub <i data-icon="external"></i></a>
    <button id="analyze" class="boxed"><i data-icon="plus"></i>Analyze<span> your own</span></button>`,
  );
  active = mountReport(report);
  const heading = el("h1");
  const picker = document.createElement("button");
  picker.id = "picker";
  picker.setAttribute("aria-haspopup", "dialog");
  picker.title = "Switch launch";
  picker.textContent = heading.textContent.trim();
  heading.replaceChildren(picker);
  picker.onclick = () => {
    active.show(`<h2 id="detailTitle">Choose a launch</h2>
      <p class="hint">Fictional examples · Select a launch and press play to see how its quotes spread.</p>
      <div id="examples"></div>
      <button class="boxed" id="own">Analyze your own launch</button>`);
    gallery.forEach((s, i) => {
      const option = document.createElement("button");
      option.className = "example";
      option.setAttribute("aria-pressed", i === selected);
      const name = document.createElement("span");
      name.textContent = s.launch.title.split(" — ")[0];
      const detail = document.createElement("small");
      detail.textContent = s.quotes.length + " quotes · " + Math.ceil(s.quotes.at(-1).delay / 60) + " min";
      option.append(name, detail);
      option.onclick = () => {
        if (i === selected) {
          el("dialog").close();
          return;
        }
        history.replaceState(null, "", "#" + s.launch.handle);
        switchLaunch(s, i);
        el("#picker").focus({ preventScroll: true });
      };
      el("#examples").append(option);
    });
    el("#own").onclick = importPanel;
  };
  el("#analyze").onclick = importPanel;
}
function importPanel() {
  active.show(`<h2 id="detailTitle">Analyze your launch</h2>
    <p>Open a First15 JSON snapshot. Your file stays in this tab.</p>
    <input id="snapshot" type="file" accept=".json,application/json" hidden>
    <button class="boxed" id="openFile">Choose JSON file</button>
    <a class="spec" href="${repo}/blob/main/docs/input.md" target="_blank" rel="noopener">File format ↗</a>
    <div role="alert" id="fileError"></div>
    <section class="live"><h3>Start with an X link</h3>
    <p>Paste a launch URL to generate a command for your terminal. Live collection requires Node.js 22+ and X API access. X may charge for reads.</p>
    <label for="postUrl">X post URL</label>
    <input type="url" id="postUrl" placeholder="https://x.com/handle/status/…" autocomplete="off">
    <div role="status" id="urlStatus"></div>
    <div id="commandBox" hidden><pre id="command"></pre><button id="copyCmd" class="boxed">Copy command</button>
    <p>Set X_BEARER_TOKEN in your terminal, run the command, then open the HTML report or import its JSON above.</p></div>
    <a class="spec" href="${repo}#fetch-from-x" target="_blank" rel="noopener">Read the setup guide ↗</a></section>`);
  const el = (selector) => host.querySelector(selector);
  const input = el("#snapshot");
  el("#openFile").onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const alert = el("#fileError");
    try {
      if (file.size > 10000000) throw new Error("Choose a JSON file smaller than 10 MB.");
      const raw = JSON.parse(await file.text());
      const report = { ...normalize(raw), demo: raw.demo === true };
      if (!input.isConnected || !el("dialog").open) return;
      history.replaceState(null, "", "#local");
      switchLaunch(report, -1);
      el("#picker").focus({ preventScroll: true });
    } catch (error) {
      alert.textContent =
        error instanceof SyntaxError
          ? "That file is not valid JSON. Check the file format and try again."
          : error.message;
      input.value = "";
    }
  };
  const link = el("#postUrl");
  link.oninput = () => {
    const match =
      /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d{1,19})\/?(?:[?#].*)?$/i.exec(
        link.value.trim(),
      );
    el("#urlStatus").textContent = link.value && !match ? "Enter the full link to an X post." : "";
    el("#commandBox").hidden = !match;
    el("#copyCmd").textContent = "Copy command";
    if (match)
      el("#command").textContent =
        "npx --package=https://codeload.github.com/ethan-ab/first15/tar.gz/refs/tags/v0.2.0 first15 analyze https://x.com/" +
        match[1] +
        "/status/" +
        match[2] +
        " --out launch.html --json-out launch.json";
  };
  el("#copyCmd").onclick = async (e) => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(el("#command").textContent);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select the command above to copy";
    }
  };
}
const initial = Math.max(
  0,
  gallery.findIndex((s) => "#" + s.launch.handle === location.hash),
);
switchLaunch(gallery[initial], initial);
