// My Listening Year: renders docs/data.json (written by export/export_data.py).

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]; // weekday_number 1..7
const ACCENT = "#16a34a";
const ACCENT_SOFT = "#e3ebe6";
const nf = new Intl.NumberFormat("en-GB");

// ---------- helpers ----------

const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "style") node.style.cssText = v;
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function hashString(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// No album art in the export, so each name gets a stable gradient + initials.
function gradientFor(name) {
  const h = hashString(name);
  const hue = 95 + (h % 90); // greens through teals
  const hue2 = (hue + 35 + (h % 40)) % 360;
  return `linear-gradient(135deg, hsl(${hue} 62% 42%), hsl(${hue2} 58% 30%))`;
}

function initials(name) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "♪";
  return (words[0][0] + (words[1] ? words[1][0] : "")).toUpperCase();
}

function tile(name, cls = "tile") {
  return el("div", { class: cls, style: `background:${gradientFor(name)}` }, initials(name));
}

function fmtMinutes(min) {
  if (min >= 60) {
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    return `${h}h ${String(m).padStart(2, "0")}m`;
  }
  return `${Math.round(min)}m`;
}

function fmtDate(iso, opts = { day: "numeric", month: "short", year: "numeric" }) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", opts);
}

const pct = (x) => `${Math.round(x * 100)}%`;

// ---------- cursor glow ----------

function setupGlow() {
  const glow = document.querySelector(".glow");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  if (!glow || reduce || !finePointer) return; // stays still on touch / reduced motion
  let frame = null;
  window.addEventListener("pointermove", (e) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      glow.style.setProperty("--x", `${e.clientX}px`);
      glow.style.setProperty("--y", `${e.clientY}px`);
      frame = null;
    });
  });
}

// ---------- sections ----------

function renderHero(d) {
  const t = d.totals;
  const topArtist = d.top_artists[0];
  const cover = $("hero-cover");
  cover.style.background = gradientFor(topArtist.artist_name);
  cover.textContent = initials(topArtist.artist_name);

  $("hero-lede").textContent =
    `Every song I played between ${fmtDate(t.window_start)} and ${fmtDate(t.window_end)}, ` +
    `pulled from my own Spotify data export and modelled with dbt. ` +
    `${topArtist.artist_name} ran away with it.`;

  const meta = $("hero-meta");
  meta.replaceChildren(
    el("span", {}, `${nf.format(Math.round(t.hours_played))} hours`),
    el("span", {}, `${nf.format(t.plays)} plays`),
    el("span", {}, `${nf.format(t.artists)} artists`),
    el("span", {}, `${nf.format(t.tracks)} tracks`)
  );

  $("hero-pills").replaceChildren(
    el("span", { class: "pill solid" }, `${t.longest_streak_days}-day listening streak`),
    el("span", { class: "pill" }, `${nf.format(t.full_plays)} full plays`)
  );
}

function renderTracks(d, n) {
  const body = $("tracks-body");
  body.replaceChildren(
    ...d.top_tracks.slice(0, n).map((r) =>
      el("tr", { class: r.track_rank === 1 ? "top" : "" },
        el("td", { class: "num" }, r.track_rank),
        el("td", {}, el("div", { class: "track-cell" }, tile(r.track_name), el("span", {}, r.track_name))),
        el("td", { class: "artist-cell" }, r.artist_name),
        el("td", { class: "r" }, nf.format(r.full_plays)),
        el("td", { class: "r" }, fmtMinutes(r.minutes_played))
      )
    )
  );
}

function setupTracksToggle(d) {
  const buttons = [...$("tracks-toggle").querySelectorAll("button")];
  buttons.forEach((b) =>
    b.addEventListener("click", () => {
      buttons.forEach((x) => x.classList.toggle("on", x === b));
      renderTracks(d, Number(b.dataset.n));
    })
  );
  renderTracks(d, 10);
}

function renderArtistPanel(d) {
  const select = $("artist-select");
  const top10 = d.top_artists.slice(0, 10);
  select.replaceChildren(...top10.map((a) => el("option", { value: a.artist_name }, a.artist_name)));

  const show = (name) => {
    const a = d.top_artists.find((x) => x.artist_name === name);
    const cover = $("artist-cover");
    cover.style.background = gradientFor(name);
    cover.textContent = initials(name);
    $("artist-sub").textContent =
      `#${a.artist_rank} · ${fmtMinutes(a.minutes_played)} · ${a.tracks} tracks · skips ${pct(a.skip_rate)}`;
    const tracks = d.artist_tracks.filter((t) => t.artist_name === name);
    $("artist-tracks").replaceChildren(
      ...tracks.map((t) => el("li", {}, el("span", {}, t.track_name), el("b", {}, `${t.full_plays} plays`)))
    );
  };
  select.addEventListener("change", () => show(select.value));
  show(top10[0].artist_name);
}

let activityChart;

function activitySeries(d, view) {
  if (view === "weekday") {
    const sums = Array(7).fill(0);
    d.daily.forEach((r) => (sums[r.weekday_number - 1] += r.minutes_played));
    // Mon..Sun order reads better
    const order = [1, 2, 3, 4, 5, 6, 0];
    return {
      labels: order.map((i) => WEEKDAYS[i]),
      values: order.map((i) => sums[i] / 60),
      sub: "Hours listened by weekday",
    };
  }
  if (view === "hour") {
    const sums = Array(24).fill(0);
    d.heatmap.forEach((r) => (sums[r.hour] += r.minutes_played));
    return {
      labels: sums.map((_, h) => String(h).padStart(2, "0")),
      values: sums.map((m) => m / 60),
      sub: "Hours listened by hour of day",
    };
  }
  return {
    labels: d.monthly.map((m) => fmtDate(m.month, { month: "short" })),
    values: d.monthly.map((m) => m.hours_played),
    sub: "Hours listened by month",
  };
}

function renderActivity(d, view) {
  const s = activitySeries(d, view);
  const max = Math.max(...s.values);
  const peak = s.values.indexOf(max);
  $("activity-sub").textContent = `${s.sub} · busiest: ${s.labels[peak]}`;
  const colors = s.values.map((_, i) => (i === peak ? ACCENT : ACCENT_SOFT));

  if (activityChart) activityChart.destroy();
  activityChart = new Chart($("activity-chart"), {
    type: "bar",
    data: {
      labels: s.labels,
      datasets: [{ data: s.values, backgroundColor: colors, borderRadius: 8, borderSkipped: false, maxBarThickness: 30 }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => `${c.parsed.y.toFixed(1)} hours` } },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: "#7b8780", font: { size: 10 }, maxRotation: 0, autoSkip: true } },
        y: { display: false, beginAtZero: true },
      },
    },
  });
}

function setupActivityToggle(d) {
  const buttons = [...$("activity-toggle").querySelectorAll("button")];
  buttons.forEach((b) =>
    b.addEventListener("click", () => {
      buttons.forEach((x) => x.classList.toggle("on", x === b));
      renderActivity(d, b.dataset.view);
    })
  );
  renderActivity(d, "weekday");
}

function renderSkips(d) {
  const colors = { "Over 90 s": ACCENT, "30-90 s": "#86d39f", "Under 30 s": "#1f2a24" };
  const labels = { "Over 90 s": "More than 90 s", "30-90 s": "30 to 90 s", "Under 30 s": "Less than 30 s" };
  new Chart($("skip-chart"), {
    type: "doughnut",
    data: {
      labels: d.skip_buckets.map((b) => labels[b.bucket]),
      datasets: [{ data: d.skip_buckets.map((b) => b.plays), backgroundColor: d.skip_buckets.map((b) => colors[b.bucket]), borderWidth: 0 }],
    },
    options: {
      cutout: "62%",
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${nf.format(c.parsed)} plays` } } },
    },
  });
  $("skip-legend").replaceChildren(
    ...d.skip_buckets.map((b) =>
      el("li", {}, el("span", { class: "dot", style: `background:${colors[b.bucket]}` }), labels[b.bucket], el("b", {}, pct(b.share)))
    )
  );
}

function renderRotation(d) {
  $("rotation").replaceChildren(
    ...d.top_artists.slice(1, 6).map((a) =>
      el("li", {},
        el("div", { class: "who" }, tile(a.artist_name),
          el("div", {}, el("div", { class: "name" }, a.artist_name), el("div", { class: "muted" }, `${nf.format(a.full_plays)} full plays`))),
        el("b", {}, fmtMinutes(a.minutes_played))
      )
    )
  );
}

function renderHeatmap(d) {
  const max = Math.max(...d.heatmap.map((r) => r.minutes_played));
  const grid = $("heatmap");
  const nodes = [];
  // Mon..Sun rows
  for (const wd of [2, 3, 4, 5, 6, 7, 1]) {
    nodes.push(el("div", { class: "day" }, WEEKDAYS[wd - 1]));
    for (let h = 0; h < 24; h++) {
      const r = d.heatmap.find((x) => x.weekday_number === wd && x.hour === h);
      const t = r.minutes_played / max;
      const cell = el("div", {
        class: "cell",
        title: `${WEEKDAYS[wd - 1]} ${String(h).padStart(2, "0")}:00 · ${fmtMinutes(r.minutes_played)} · ${nf.format(r.plays)} plays`,
        style: t > 0 ? `background: rgba(22, 163, 74, ${0.08 + 0.92 * Math.pow(t, 0.8)})` : "",
      });
      nodes.push(cell);
    }
  }
  grid.replaceChildren(...nodes);
  $("heat-hours").replaceChildren(
    el("span", {}),
    ...Array.from({ length: 24 }, (_, h) => el("span", {}, h % 3 === 0 ? String(h).padStart(2, "0") : ""))
  );
}

function renderObsessions(d) {
  const list = $("obsessions-list");
  if (!d.obsessions.length) {
    list.replaceChildren(el("p", { class: "muted" }, "No obsessions this year."));
    return;
  }
  list.replaceChildren(
    ...d.obsessions.map((o) =>
      el("div", { class: "obsession" },
        el("div", { class: "rank" }, `#${o.obsession_rank}`),
        el("div", { class: "t" }, o.track_name),
        el("div", { class: "a" }, o.artist_name),
        el("div", { class: "big" }, `${o.peak_4_week_plays} plays`),
        el("div", { class: "small" },
          `in 4 weeks from ${fmtDate(o.peak_window_start, { day: "numeric", month: "short" })}, ` +
          `${pct(o.share_in_peak)} of its plays all year`)
      )
    )
  );
}

function renderMonthly(d) {
  const peak = Math.max(...d.monthly.map((m) => m.hours_played));
  new Chart($("monthly-chart"), {
    type: "bar",
    data: {
      labels: d.monthly.map((m) => fmtDate(m.month, { month: "short", year: "2-digit" })),
      datasets: [{
        data: d.monthly.map((m) => m.hours_played),
        backgroundColor: d.monthly.map((m) => (m.hours_played === peak ? ACCENT : "#bfe5cc")),
        borderRadius: 10, borderSkipped: false, maxBarThickness: 44,
      }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `${c.parsed.y} hours`,
            afterLabel: (c) => {
              const m = d.monthly[c.dataIndex];
              return `Top artist: ${m.top_artist}\nSkipped: ${pct(m.skip_rate)}`;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: "#7b8780", font: { size: 11 } } },
        y: { beginAtZero: true, border: { display: false }, grid: { color: "#eef2ef" }, ticks: { color: "#7b8780", callback: (v) => `${v}h` } },
      },
    },
    plugins: [{
      // Top artist under each bar's value
      id: "topArtist",
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.font = "600 10px 'Plus Jakarta Sans', sans-serif";
        ctx.fillStyle = "#55605a";
        ctx.textAlign = "center";
        meta.data.forEach((bar, i) => {
          if (bar.width < 26) return; // too narrow to label (phones)
          const name = d.monthly[i].top_artist;
          const short = name.length > 9 ? name.slice(0, 8) + "…" : name;
          ctx.fillText(short, bar.x, bar.y - 6);
        });
        ctx.restore();
      },
    }],
  });
}

function renderFacts(d) {
  const t = d.totals;
  const w = d.wrapped;
  const lib = d.library;
  const change = (w.last_12_months_hours / w.wrapped_2025_hours - 1);
  const facts = [
    {
      k: "Spotify's 2025 Wrapped",
      v: `${nf.format(Math.round(w.wrapped_2025_hours))} h`,
      d: `vs ${nf.format(Math.round(w.last_12_months_hours))} h in my last 12 months (${change >= 0 ? "+" : ""}${pct(change)}). Different periods, so a comparison, not a check.`,
    },
    {
      k: "Days with music",
      v: `${t.days_listened} / ${t.days_in_window}`,
      d: `Longest streak: ${t.longest_streak_days} days in a row, ${fmtDate(t.longest_streak_start, { day: "numeric", month: "short" })} to ${fmtDate(t.longest_streak_end, { day: "numeric", month: "short" })}.`,
    },
    {
      k: "Liked but never played",
      v: `${lib.never_played} of ${nf.format(lib.liked_songs)}`,
      d: `Liked songs with no full play in the year. ${lib.played_10_plus} liked songs got 10+ plays.`,
    },
    {
      k: "Daily average",
      v: fmtMinutes((t.hours_played * 60) / t.days_in_window),
      d: `${nf.format(Math.round(t.plays / t.days_in_window))} plays a day, ${pct(1 - t.full_plays / t.plays)} of them skipped inside 30 seconds.`,
    },
  ];
  $("facts").replaceChildren(
    ...facts.map((f) => el("div", { class: "fact" }, el("div", { class: "k" }, f.k), el("div", { class: "v" }, f.v), el("div", { class: "d" }, f.d)))
  );
}

function renderUpdated(d) {
  const when = new Date(d.exported_at);
  const day = when.toLocaleDateString("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "long", year: "numeric" });
  const time = when.toLocaleTimeString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
  $("updated").textContent = `Last updated on ${day} at ${time} (Nairobi) · latest play ${fmtDate(d.totals.window_end)}`;
}

// ---------- boot ----------

async function main() {
  setupGlow();
  let d;
  try {
    const res = await fetch("data.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    d = await res.json();
  } catch (err) {
    $("hero-lede").textContent = "Couldn't load data.json. Run export/export_data.py first.";
    return;
  }

  Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
  renderHero(d);
  setupTracksToggle(d);
  renderArtistPanel(d);
  setupActivityToggle(d);
  renderSkips(d);
  renderRotation(d);
  renderHeatmap(d);
  renderObsessions(d);
  renderMonthly(d);
  renderFacts(d);
  renderUpdated(d);
}

main();
