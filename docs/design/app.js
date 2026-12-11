const FX = {
  USD_SEK: 10.35,
  USD_LKR: 332.9,
  get SEK_LKR() { return this.USD_LKR / this.USD_SEK; },
};

const state = { currency: "SEK", range: "1Y" };

const THEMES = [
  { id: "banknote", label: "Banknote", paper: "#f2ede1", blue: "#1d5a6b" },
  { id: "ink", label: "Ink", paper: "#0f1614", blue: "#6fb6c4" },
  { id: "sage", label: "Sage", paper: "#e9ede3", blue: "#3f6152" },
  { id: "graphite", label: "Graphite", paper: "#ecefef", blue: "#365d6e" },
];

try {
  const savedTheme = localStorage.getItem("nanayam-theme");
  if (savedTheme && THEMES.some((theme) => theme.id === savedTheme)) {
    document.documentElement.setAttribute("data-theme", savedTheme);
  }

  const requestedTheme = new URLSearchParams(location.search).get("theme");
  if (requestedTheme && THEMES.some((theme) => theme.id === requestedTheme)) {
    document.documentElement.setAttribute("data-theme", requestedTheme);
  }

  const savedCurrency = localStorage.getItem("nanayam-currency");
  if (savedCurrency && ["SEK", "LKR", "USD"].includes(savedCurrency)) {
    state.currency = savedCurrency;
  }
} catch (error) {
  /* storage can be unavailable; the defaults stay */
}

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") || "ink";
}

function setTheme(id) {
  document.documentElement.setAttribute("data-theme", id);
  try {
    localStorage.setItem("nanayam-theme", id);
  } catch (error) {
    /* not fatal */
  }
  document.querySelectorAll("[data-theme-set]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.themeSet === id));
  });
}

function buildThemePicker(host) {
  host.classList.add("theme-picker");
  if (host.hasAttribute("data-compact")) {
    host.classList.add("compact");
    const label = document.createElement("span");
    label.className = "theme-label";
    label.textContent = "Palette";
    host.appendChild(label);
  }

  THEMES.forEach((theme) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.themeSet = theme.id;
    btn.title = theme.label;
    btn.setAttribute("aria-label", "Use the " + theme.label + " palette");
    btn.setAttribute("aria-pressed", String(currentTheme() === theme.id));
    btn.innerHTML =
      '<span class="theme-dot" style="background: linear-gradient(135deg, ' +
      theme.paper +
      " 0 50%, " +
      theme.blue +
      ' 50% 100%)"></span><span class="theme-name">' +
      theme.label +
      "</span>";
    btn.addEventListener("click", () => setTheme(theme.id));
    host.appendChild(btn);
  });
}

function sekTo(amountSek, currency) {
  if (currency === "SEK") return amountSek;
  if (currency === "USD") return amountSek / FX.USD_SEK;
  return amountSek * FX.SEK_LKR;
}

function toSek(amount, currency) {
  if (currency === "SEK") return amount;
  if (currency === "USD") return amount * FX.USD_SEK;
  return amount / FX.SEK_LKR;
}

function num(amount, decimals = 2) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

function fmt(amount, currency, decimals = 2) {
  const n = num(amount, decimals);
  if (currency === "SEK") return n + " kr";
  if (currency === "USD") return "$" + n;
  return "LKR " + n;
}

function fmtShort(amount) {
  const abs = Math.abs(amount);
  if (abs >= 1000000) return (amount / 1000000).toFixed(1) + "M";
  if (abs >= 1000) return Math.round(amount / 1000) + "k";
  return String(Math.round(amount));
}

function applyCurrency() {
  document.querySelectorAll("[data-sek]").forEach((el) => {
    const decimals = el.dataset.decimals ? Number(el.dataset.decimals) : 2;
    const value = sekTo(Number(el.dataset.sek), state.currency);
    el.textContent = el.dataset.bare === "true" ? num(value, decimals) : fmt(value, state.currency, decimals);
  });

  document.querySelectorAll(".converted[data-native]").forEach((el) => {
    const matches = el.dataset.currency === state.currency;
    el.hidden = matches;
    if (matches) return;
    const sek = toSek(Number(el.dataset.native), el.dataset.currency);
    el.textContent = "≈ " + fmt(sekTo(sek, state.currency), state.currency);
  });

  document.querySelectorAll("[data-cur-label]").forEach((el) => {
    el.textContent = state.currency;
  });

  document.querySelectorAll(".cur-switch button").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.cur === state.currency));
  });

  renderCharts();
}

function monthlySeries() {
  const count = 60;
  const start = 58000;
  const end = 181962;
  let seed = 11;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const values = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const trend = start + (end - start) * Math.pow(t, 1.16);
    const noise = (rnd() - 0.5) * 5200 * Math.sin(t * Math.PI);
    values.push(trend + noise);
  }
  values[count - 1] = end;

  const endDate = new Date(2026, 11, 9);
  const dates = values.map((_, i) => {
    const d = new Date(endDate.getFullYear(), endDate.getMonth() - (count - 1 - i), 1);
    return d;
  });

  const projectionValues = [];
  for (let i = 1; i <= 12; i += 1) {
    projectionValues.push(end + i * 2450 + (rnd() - 0.5) * 1100);
  }
  const projectionDates = projectionValues.map((_, i) => {
    return new Date(endDate.getFullYear(), endDate.getMonth() + 1 + i, 1);
  });

  return { dates, values, projectionDates, projectionValues };
}

function dailyMonthSeries() {
  const endDate = new Date(2026, 11, 9);
  const base = 180400;
  const values = [];
  const dates = [];
  let seed = 23;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - i);
    dates.push(d);
    values.push(base + (29 - i) * 86 + (rnd() - 0.5) * 1350);
  }
  values[values.length - 1] = 181962;
  return { dates, values, projectionDates: [], projectionValues: [] };
}

function sliceForRange(range) {
  const all = monthlySeries();
  if (range === "1M") return dailyMonthSeries();
  let n = all.values.length;
  if (range === "6M") n = 7;
  if (range === "1Y") n = 13;
  if (range === "5Y") n = 60;
  return {
    dates: all.dates.slice(all.dates.length - n),
    values: all.values.slice(all.values.length - n),
    projectionDates: all.projectionDates,
    projectionValues: all.projectionValues,
  };
}

function pathFrom(points) {
  return points.map((p, i) => (i === 0 ? "M" : "L") + p.x.toFixed(2) + " " + p.y.toFixed(2)).join(" ");
}

function renderNetWorth(svg) {
  const svgNS = "http://www.w3.org/2000/svg";
  const W = 780;
  const H = 300;
  const pad = { l: 62, r: 14, t: 16, b: 30 };
  const series = sliceForRange(state.range);

  const scaledActual = series.values.map((v) => sekTo(v, state.currency));
  const scaledProjection = series.projectionValues.map((v) => sekTo(v, state.currency));
  const combined = scaledActual.concat(scaledProjection);
  const dates = series.dates.concat(series.projectionDates);

  const min = Math.min(...combined) * 0.97;
  const max = Math.max(...combined) * 1.03;

  const xAt = (i) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, combined.length - 1);
  const yAt = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);

  const actualPoints = scaledActual.map((v, i) => ({ x: xAt(i), y: yAt(v) }));
  const projectionPoints = scaledProjection.map((v, i) => ({
    x: xAt(scaledActual.length - 1 + i),
    y: yAt(v),
  }));

  svg.innerHTML = "";
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");

  const title = document.createElementNS(svgNS, "title");
  title.textContent = `Net worth, ${state.range}, from ${fmtShort(combined[0])} to ${fmtShort(combined[combined.length - 1])} ${state.currency}`;
  svg.appendChild(title);

  for (let i = 0; i <= 3; i += 1) {
    const value = min + ((max - min) * i) / 3;
    const y = yAt(value);
    const line = document.createElementNS(svgNS, "line");
    line.setAttribute("x1", pad.l);
    line.setAttribute("x2", W - pad.r);
    line.setAttribute("y1", y);
    line.setAttribute("y2", y);
    line.setAttribute("class", "grid");
    svg.appendChild(line);

    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", pad.l - 8);
    label.setAttribute("y", y + 3);
    label.setAttribute("text-anchor", "end");
    label.textContent = fmtShort(value);
    svg.appendChild(label);
  }

  const area = document.createElementNS(svgNS, "path");
  area.setAttribute(
    "d",
    pathFrom(actualPoints) +
      ` L ${actualPoints[actualPoints.length - 1].x.toFixed(2)} ${H - pad.b}` +
      ` L ${actualPoints[0].x.toFixed(2)} ${H - pad.b} Z`
  );
  area.setAttribute("class", "area");
  svg.appendChild(area);

  const line = document.createElementNS(svgNS, "path");
  line.setAttribute("d", pathFrom(actualPoints));
  line.setAttribute("class", "line");
  svg.appendChild(line);

  if (projectionPoints.length) {
    const proj = document.createElementNS(svgNS, "path");
    proj.setAttribute(
      "d",
      pathFrom([actualPoints[actualPoints.length - 1]].concat(projectionPoints))
    );
    proj.setAttribute("class", "proj");
    svg.appendChild(proj);
  }

  const todayX = xAt(scaledActual.length - 1);
  const today = document.createElementNS(svgNS, "line");
  today.setAttribute("x1", todayX);
  today.setAttribute("x2", todayX);
  today.setAttribute("y1", pad.t);
  today.setAttribute("y2", H - pad.b);
  today.setAttribute("class", "today");
  svg.appendChild(today);

  const dot = document.createElementNS(svgNS, "circle");
  dot.setAttribute("cx", todayX);
  dot.setAttribute("cy", yAt(scaledActual[scaledActual.length - 1]));
  dot.setAttribute("r", 4);
  dot.setAttribute("class", "dot");
  svg.appendChild(dot);

  const axis = document.createElementNS(svgNS, "line");
  axis.setAttribute("x1", pad.l);
  axis.setAttribute("x2", W - pad.r);
  axis.setAttribute("y1", H - pad.b);
  axis.setAttribute("y2", H - pad.b);
  axis.setAttribute("class", "axis");
  svg.appendChild(axis);

  const labelCount = 5;
  for (let i = 0; i < labelCount; i += 1) {
    const index = Math.round((i * (dates.length - 1)) / (labelCount - 1));
    const d = dates[index];
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", xAt(index));
    label.setAttribute("y", H - 8);
    label.setAttribute("text-anchor", i === 0 ? "start" : i === labelCount - 1 ? "end" : "middle");
    label.textContent =
      d.toLocaleDateString("en-GB", { month: "short" }) + " '" + String(d.getFullYear()).slice(2);
    svg.appendChild(label);
  }
}

function renderCashflow(svg) {
  const svgNS = "http://www.w3.org/2000/svg";
  const W = 780;
  const H = 230;
  const pad = { l: 62, r: 14, t: 18, b: 28 };

  const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const income = [42500, 42500, 42500, 42500, 42500, 42500];
  const expense = [21450, 19830, 17600, 22140, 18290, 14327];

  const scaledIncome = income.map((v) => sekTo(v, state.currency));
  const scaledExpense = expense.map((v) => sekTo(v, state.currency));
  const maxIncome = Math.max(...scaledIncome);
  const maxExpense = Math.max(...scaledExpense);
  const span = maxIncome + maxExpense;
  const zeroY = pad.t + (maxIncome / span) * (H - pad.t - pad.b);
  const scale = (H - pad.t - pad.b) / span;

  svg.innerHTML = "";
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");

  const title = document.createElementNS(svgNS, "title");
  title.textContent = "Monthly cash flow, last six months";
  svg.appendChild(title);

  const baseline = document.createElementNS(svgNS, "line");
  baseline.setAttribute("x1", pad.l);
  baseline.setAttribute("x2", W - pad.r);
  baseline.setAttribute("y1", zeroY);
  baseline.setAttribute("y2", zeroY);
  baseline.setAttribute("class", "baseline");
  svg.appendChild(baseline);

  const groupWidth = (W - pad.l - pad.r) / months.length;
  const barWidth = Math.min(22, groupWidth / 4);

  months.forEach((month, i) => {
    const cx = pad.l + groupWidth * i + groupWidth / 2;

    const incomeBar = document.createElementNS(svgNS, "rect");
    incomeBar.setAttribute("x", cx - barWidth - 1);
    incomeBar.setAttribute("y", zeroY - scaledIncome[i] * scale);
    incomeBar.setAttribute("width", barWidth);
    incomeBar.setAttribute("height", scaledIncome[i] * scale);
    incomeBar.setAttribute("class", "bar-income");
    svg.appendChild(incomeBar);

    const expenseBar = document.createElementNS(svgNS, "rect");
    expenseBar.setAttribute("x", cx + 1);
    expenseBar.setAttribute("y", zeroY);
    expenseBar.setAttribute("width", barWidth);
    expenseBar.setAttribute("height", scaledExpense[i] * scale);
    expenseBar.setAttribute("class", "bar-expense");
    svg.appendChild(expenseBar);

    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", cx);
    label.setAttribute("y", H - 8);
    label.setAttribute("text-anchor", "middle");
    label.textContent = month;
    svg.appendChild(label);
  });

  const yLabels = [
    { value: maxIncome, y: zeroY - maxIncome * scale },
    { value: 0, y: zeroY },
    { value: -maxExpense, y: zeroY + maxExpense * scale },
  ];

  yLabels.forEach((item) => {
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", pad.l - 8);
    label.setAttribute("y", item.y + 3);
    label.setAttribute("text-anchor", "end");
    label.textContent = fmtShort(item.value);
    svg.appendChild(label);
  });
}

function renderCharts() {
  const netWorthEl = document.getElementById("networth-chart");
  if (netWorthEl) renderNetWorth(netWorthEl);

  const cashflowEl = document.getElementById("cashflow-chart");
  if (cashflowEl) renderCashflow(cashflowEl);
}

function drawGuilloche(svg) {
  const svgNS = "http://www.w3.org/2000/svg";
  const size = 400;
  const cx = size / 2;
  const cy = size / 2;

  svg.innerHTML = "";
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("aria-hidden", "true");

  const rings = [
    { radius: 186, wobble: 0.045, petals: 48, phase: 0 },
    { radius: 170, wobble: 0.05, petals: 40, phase: 0.3 },
    { radius: 154, wobble: 0.055, petals: 34, phase: 0.6 },
    { radius: 138, wobble: 0.05, petals: 28, phase: 0.9 },
    { radius: 122, wobble: 0.055, petals: 22, phase: 1.2 },
    { radius: 106, wobble: 0.05, petals: 16, phase: 1.5 },
  ];

  rings.forEach((ring) => {
    const steps = 2600;
    let d = "";
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * Math.PI * 2 + ring.phase;
      const radius = ring.radius * (1 + ring.wobble * Math.cos(ring.petals * t));
      const x = cx + radius * Math.cos(t);
      const y = cy + radius * Math.sin(t);
      d += (i === 0 ? "M" : "L") + x.toFixed(2) + " " + y.toFixed(2);
    }
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "0.65");
    path.setAttribute("opacity", "0.65");
    svg.appendChild(path);
  });
}

function openSlip() {
  const slip = document.getElementById("quick-add");
  const backdrop = document.querySelector(".slip-backdrop");
  if (!slip) return;
  slip.classList.add("open");
  if (backdrop) backdrop.classList.add("show");
  const firstField = slip.querySelector("input, select, button");
  if (firstField) firstField.focus();
}

function closeSlip() {
  const slip = document.getElementById("quick-add");
  const backdrop = document.querySelector(".slip-backdrop");
  if (!slip) return;
  slip.classList.remove("open");
  if (backdrop) backdrop.classList.remove("show");
}

function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function setUpFilters() {
  const rows = Array.from(document.querySelectorAll("[data-tx-row]"));
  if (!rows.length) return;

  const groups = Array.from(document.querySelectorAll("[data-tx-group]"));
  const search = document.getElementById("tx-search");
  const account = document.getElementById("tx-account");
  const chips = Array.from(document.querySelectorAll("[data-filter-type]"));

  let activeType = "all";

  const apply = () => {
    const query = search ? search.value.trim().toLowerCase() : "";
    const accountValue = account ? account.value : "all";

    rows.forEach((row) => {
      const matchesType = activeType === "all" || row.dataset.type === activeType;
      const matchesAccount = accountValue === "all" || row.dataset.account === accountValue;
      const matchesQuery = !query || row.textContent.toLowerCase().includes(query);
      row.hidden = !(matchesType && matchesAccount && matchesQuery);
    });

    groups.forEach((group) => {
      group.hidden = !group.querySelector("[data-tx-row]:not([hidden])");
    });
  };

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeType = chip.dataset.filterType;
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      apply();
    });
  });

  if (search) search.addEventListener("input", apply);
  if (account) account.addEventListener("change", apply);
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-theme-picker]").forEach(buildThemePicker);

  const rail = document.querySelector(".rail");
  if (rail && !rail.querySelector(".theme-picker")) {
    const host = document.createElement("div");
    host.setAttribute("data-theme-picker", "");
    host.setAttribute("data-compact", "");
    buildThemePicker(host);
    const foot = rail.querySelector(".rail-foot");
    rail.insertBefore(host, foot);
  }

  document.querySelectorAll("[data-guilloche]").forEach(drawGuilloche);

  document.querySelectorAll(".cur-switch button").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.currency = btn.dataset.cur;
      try {
        localStorage.setItem("nanayam-currency", state.currency);
      } catch (error) {
        /* not fatal */
      }
      applyCurrency();
    });
  });

  document.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.range = btn.dataset.range;
      document.querySelectorAll("[data-range]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      renderCharts();
    });
  });

  document.querySelectorAll("[data-open-slip]").forEach((btn) => {
    btn.addEventListener("click", openSlip);
  });

  document.querySelectorAll("[data-close-slip]").forEach((btn) => {
    btn.addEventListener("click", closeSlip);
  });

  const backdrop = document.querySelector(".slip-backdrop");
  if (backdrop) backdrop.addEventListener("click", closeSlip);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSlip();
  });

  document.querySelectorAll("[data-seg]").forEach((group) => {
    group.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        group.querySelectorAll("button").forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });
      });
    });
  });

  document.querySelectorAll("[data-template-form]").forEach((el) => {
    if (el.tagName === "FORM") {
      el.addEventListener("submit", (event) => {
        event.preventDefault();
        showToast(el.dataset.templateForm || "Saved in this template");
      });
      return;
    }
    el.addEventListener("click", (event) => {
      event.preventDefault();
      showToast(el.dataset.templateForm || "Action is disabled in this template");
    });
  });

  document.querySelectorAll("[data-focus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.querySelector(btn.dataset.focus);
      if (!target) return;
      target.focus();
      target.scrollIntoView({ block: "center" });
    });
  });

  document.querySelectorAll("[data-cat-kind]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.catKind;
      document.querySelectorAll("[data-cat-kind]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      document.querySelectorAll("#cat-tree > li").forEach((li) => {
        li.hidden = kind !== "all" && li.dataset.kind !== kind;
      });
    });
  });

  document.querySelectorAll(".swatches").forEach((group) => {
    group.querySelectorAll(".swatch-dot").forEach((dot) => {
      dot.addEventListener("click", () => {
        group.querySelectorAll(".swatch-dot").forEach((d) => {
          d.setAttribute("aria-pressed", String(d === dot));
        });
      });
    });
  });

  setUpFilters();
  applyCurrency();
});
