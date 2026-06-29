(() => {
  const $ = (sel) => document.querySelector(sel);
  const listEl = $("#gift-list");
  const extreme = $("#switch-extreme");
  const rand = $("#switch-random");
  const save = $("#btn-save");

  const DEFAULTS = {
    ENABLE_EXTREME_MODE: false,
    RANDOM_MODE: false,
    GIFTS: [
      { name: "popcorn <3", eligible: true },
      { name: "breakfast <3", eligible: true },
      { name: "Uber eats <3", eligible: true },
      { name: "Nails ~", eligible: true },
      { name: "Phone bill", eligible: true },
      { name: "shopping spree 💕", eligible: true },
    ],
    SELECTED_GIFT: "popcorn <3",
    CURSOR_TRACK: false,
    HIDE_PRICES: false
  };

  let state = JSON.parse(JSON.stringify(DEFAULTS));
  let extremeLocked = false;

  // Pre-load the latch before UI is interactive
  chrome.storage.session.get(['extremeTriggered'], (result) => {
    extremeLocked = !!result.extremeTriggered;
  });

  function setSwitch(el, on){ el.classList.toggle("on", !!on); el.setAttribute("aria-checked", !!on); }
  function getSwitch(el){ return el.classList.contains("on"); }
  function toggle(el){ setSwitch(el, !getSwitch(el)); }

  function showExtremeMsg() {
    let msg = document.getElementById("extreme-msg");
    if (msg) { msg.remove(); }
    msg = document.createElement("div");
    msg.id = "extreme-msg";
    msg.className = "row";
    msg.style.cssText = "color:#ffffff;font-size:12px;font-weight:600;justify-content:center;";
    msg.textContent = "Nuh uh, you wanted extreme you get it.";
    extreme.closest(".row").insertAdjacentElement("afterend", msg);
    setTimeout(() => msg.remove(), 3000);
  }

  extreme.addEventListener("click", () => {
    if (getSwitch(extreme) && extremeLocked) {
      showExtremeMsg();
      return;
    }
    toggle(extreme);
  });
  rand.addEventListener("click", () => toggle(rand));

  // Let clicking anywhere on a row toggle its switch
  document.querySelectorAll(".row").forEach(row => {
    const sw = row.querySelector(".switch");
    if (!sw) return;
    row.style.cursor = "pointer";
    row.addEventListener("click", (e) => {
      if (e.target.closest(".switch")) return;
      if (sw === extreme && getSwitch(extreme) && extremeLocked) {
        showExtremeMsg();
        return;
      }
      toggle(sw);
    });
  });

  function renderList(){
    listEl.innerHTML = "";
    state.GIFTS.forEach((g, idx) => {
      const li = document.createElement("li");
      li.className = "gift";
      li.innerHTML = `
        <input class="radio" type="radio" name="selectedGift" ${state.SELECTED_GIFT===g.name?"checked":""} data-idx="${idx}"/>
        <div>
          <div class="name">${g.name}</div>
          <div class="small">${g.eligible ? "Eligible for Random" : "Not eligible"}</div>
        </div>
        <input class="check" type="checkbox" ${g.eligible?"checked":""} data-idx="${idx}"/>
      `;
      listEl.appendChild(li);

      li.style.cursor = "pointer";
      li.addEventListener("click", (e) => {
        if (e.target.closest(".check")) return;
        const radio = li.querySelector(".radio");
        if (radio && !radio.checked) {
          radio.checked = true;
          radio.dispatchEvent(new Event("change"));
        }
      });
    });

    listEl.querySelectorAll(".radio").forEach(r => {
      r.addEventListener("change", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        state.SELECTED_GIFT = state.GIFTS[idx].name;
      });
    });
    listEl.querySelectorAll(".check").forEach(c => {
      c.addEventListener("change", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        state.GIFTS[idx].eligible = e.target.checked;
        renderList();
      });
    });
  }

  // Load from storage
  chrome.storage.sync.get(DEFAULTS, (cfg) => {
    // Merge with DEFAULTS
    state = Object.assign({}, DEFAULTS, cfg);
    // Reconcile GIFTS by name (fixed list)
    const fixed = Object.fromEntries(DEFAULTS.GIFTS.map(g => [g.name.toLowerCase(), { ...g }]));
    const stored = Array.isArray(cfg.GIFTS) ? cfg.GIFTS : [];
    stored.forEach(sg => {
      const key = (sg.name||"").toLowerCase();
      if (fixed[key]) fixed[key].eligible = !!sg.eligible;
    });
    state.GIFTS = Object.values(fixed);
    if (!state.GIFTS.find(g => g.name === state.SELECTED_GIFT)) {
      state.SELECTED_GIFT = DEFAULTS.SELECTED_GIFT;
    }
    setSwitch(extreme, !!state.ENABLE_EXTREME_MODE);
    setSwitch(rand, !!state.RANDOM_MODE);
    renderList();
  });

  // Save
  save.addEventListener("click", () => {
    state.ENABLE_EXTREME_MODE = getSwitch(extreme);
    state.RANDOM_MODE = getSwitch(rand);
    const toStore = {
      ENABLE_EXTREME_MODE: state.ENABLE_EXTREME_MODE,
      RANDOM_MODE: state.RANDOM_MODE,
      SELECTED_GIFT: state.SELECTED_GIFT,
      GIFTS: state.GIFTS.map(g => ({ name: g.name, eligible: g.eligible }))
    };
    chrome.storage.sync.set(toStore, () => {
      if (state.ENABLE_EXTREME_MODE) extremeLocked = true;
      save.textContent = "Saved";
      setTimeout(() => save.textContent = "Save & Apply", 900);
    });
  });
})();