// Keep the select as the source of truth for programmatic resets and change events.
function syncPicker(select) {
  const root = select.parentElement;
  root.querySelector(".pickerValue").textContent = select.selectedOptions[0].textContent;
  root.querySelectorAll('[role="option"]').forEach((row, i) => {
    row.setAttribute("aria-selected", i === select.selectedIndex);
  });
}

function installPicker(select, signal) {
  const root = select.parentElement;
  const title = select.getAttribute("aria-label");
  const id = select.id + "-options";
  root.insertAdjacentHTML("beforeend", `
    <button type="button" class="pickerButton" role="combobox" aria-controls="${id}"
      aria-haspopup="listbox" aria-expanded="false">
      <span class="pickerValue"></span>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
        <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <div id="${id}" role="listbox" class="pickerList" hidden></div>`);
  const button = root.querySelector(".pickerButton");
  const list = root.querySelector(".pickerList");
  button.setAttribute("aria-label", title);
  list.setAttribute("aria-label", title);
  const rows = Array.from(select.options, (option, i) => {
    const row = document.createElement("div");
    row.id = id + "-" + i;
    row.setAttribute("role", "option");
    row.textContent = option.textContent;
    row.onpointermove = (event) => {
      if (event.pointerType === "mouse") activate(i);
    };
    row.onclick = () => choose(i);
    list.append(row);
    return row;
  });
  select.hidden = true;
  syncPicker(select);
  let active = -1, prefix = "", typedAt = 0;
  function activate(index, reveal = false) {
    if (index === active) return;
    rows[active]?.classList.remove("active");
    active = index;
    const row = rows[index];
    row.classList.add("active");
    button.setAttribute("aria-activedescendant", row.id);
    if (reveal) {
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }
  function open() {
    button.focus({ preventScroll: true });
    const rect = button.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    list.hidden = false;
    list.style.maxHeight = "";
    const above = below < list.scrollHeight + 20 && rect.top > below;
    list.classList.toggle("above", above);
    list.style.maxHeight = Math.max(48, (above ? rect.top : below) - 16) + "px";
    list.classList.remove("alignLeft");
    if (list.getBoundingClientRect().left < 8) list.classList.add("alignLeft");
    button.setAttribute("aria-expanded", "true");
    activate(select.selectedIndex, true);
  }
  function close() {
    if (list.hidden) return;
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-activedescendant");
    rows[active]?.classList.remove("active");
    active = -1;
    prefix = "";
  }
  function choose(index) {
    const changed = index !== select.selectedIndex;
    select.selectedIndex = index;
    syncPicker(select);
    close();
    if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  button.onclick = () => list.hidden ? open() : close();
  list.onmousedown = (e) => e.preventDefault();
  document.addEventListener("pointerdown", (event) => {
    if (!root.contains(event.target)) close();
  }, { signal });
  document.addEventListener("focusin", (event) => {
    if (!root.contains(event.target)) close();
  }, { signal });
  window.addEventListener("resize", close, { signal });
  button.onkeydown = (event) => {
    const key = event.key;
    if (key === "Tab") {
      close();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.isComposing) return;
    if (key === "Escape" && !list.hidden) close();
    else if (key === "Enter" || key === " ") {
      if (!event.repeat) list.hidden ? open() : choose(active);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      if (list.hidden) open();
      else activate(Math.max(0, Math.min(rows.length - 1, active + (key === "ArrowDown" ? 1 : -1))), true);
    } else if (key === "Home" || key === "End") {
      if (list.hidden) open();
      activate(key === "Home" ? 0 : rows.length - 1, true);
    } else if (key.length === 1 && !event.altKey) {
      if (list.hidden) open();
      const ch = key.toLowerCase();
      prefix = event.timeStamp - typedAt < 650 && prefix !== ch ? prefix + ch : ch;
      typedAt = event.timeStamp;
      for (let i = prefix.length === 1 ? 1 : 0; i <= rows.length; i++) {
        const index = (active + i) % rows.length;
        if (rows[index].textContent.toLowerCase().startsWith(prefix)) {
          activate(index, true);
          break;
        }
      }
    } else return;
    event.preventDefault();
  };
}
