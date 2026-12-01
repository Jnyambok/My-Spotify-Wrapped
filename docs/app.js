// My listening year: renders docs/data.json (written by export/export_data.py).

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]; // weekday_number 1..7
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ACCENT = "#15803d";
const NEUTRAL_BAR = "#e7e7e9";
const GRID = "rgba(23, 23, 23, 0.06)";
const MUTED = "#737373";
const MONO = "'Geist Mono', ui-monospace, monospace";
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
    if (child == null) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function initials(name) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words[1] ? words[1][0] : "")).toUpperCase();
}

// One time format everywhere: 8h 01m, or 42m under an hour
function fmtTime(min) {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

function fmtDate(iso, opts = { day: "numeric", month: "short", year: "numeric" }) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", opts);
}

const pct = (x) => `${Math.round(x * 100)}%`;

// Record-side numbering, the page's signature: A1-A5, B1-B5, C1...
function sideLabel(rank) {
  const side = String.fromCharCode(65 + Math.floor((rank - 1) / 5));
  return `${side}${((rank - 1) % 5) + 1}`;
}

function setPressed(group, button) {
  group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
}

// ---------- cursor light ----------

function setupGlow() {
  const glow = document.querySelector(".glow");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  if (!glow || reduce || !finePointer) return; // stays still on touch and reduced motion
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

// ---------- hero ----------

function renderHero(d) {
  const t = d.totals;
  const topArtist = d.top_artists[0];
  const topTrack = d.top_tracks[0];
  const shareOfTop = topArtist.minutes_played / (t.hours_played * 60);

  $("period").textContent = `${fmtDate(t.window_start, { month: "short", year: "numeric" })} – ${fmtDate(t.window_end, { month: "short", year: "numeric" })}`;

  $("hero-lede").textContent =
    `Every song I played from ${fmtDate(t.window_start)} to ${fmtDate(t.window_end)}, ` +
    `taken from my own Spotify data export and modelled with dbt. ` +
    `${topArtist.artist_name} took ${pct(shareOfTop)} of it.`;

  const stats = [
    ["Listened", `${nf.format(Math.round(t.hours_played))} h`],
    ["Plays", nf.format(t.plays)],
    ["Artists", nf.format(t.artists)],
    ["Days in a row", nf.format(t.longest_streak_days)],
  ];
  $("hero-stats").replaceChildren(...stats.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v))));

  $("sleeve-title").textContent = topTrack.track_name;
  $("sleeve-artist").textContent = topTrack.artist_name;
  $("label-plays").textContent = `${topTrack.full_plays} plays`;
  $("record-caption").textContent = `Most played · ${fmtTime(topTrack.minutes_played)} of it`;
}

// ---------- top tracks ----------

function renderTracks(d, n) {
  $("tracks-body").replaceChildren(
    ...d.top_tracks.slice(0, n).map((r) =>
      el("tr", { class: r.track_rank === 1 ? "first" : "" },
        el("td", {}, el("span", { class: "side-no" }, sideLabel(r.track_rank))),
        el("td", {}, el("div", { class: "track-name", title: r.track_name }, r.track_name)),
        el("td", {}, el("div", { class: "artist-name", title: r.artist_name }, r.artist_name)),
        el("td", { class: "r num" }, nf.format(r.full_plays)),
        el("td", { class: "r time" }, fmtTime(r.minutes_played))
      )
    )
  );
}

function setupTracksToggle(d) {
  const group = $("tracks-toggle");
  group.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      setPressed(group, b);
      renderTracks(d, Number(b.dataset.n));
    })
  );
  renderTracks(d, 10);
}

// ---------- artist panel ----------

function renderArtistPanel(d) {
  const select = $("artist-select");
  const top10 = d.top_artists.slice(0, 10);
  select.replaceChildren(...top10.map((a) => el("option", { value: a.artist_name }, a.artist_name)));

  const show = (name) => {
    const a = d.top_artists.find((x) => x.artist_name === name);
    $("artist-avatar").textContent = initials(name);
    $("artist-sub").textContent = `#${a.artist_rank} · ${fmtTime(a.minutes_played)} · ${a.tracks} tracks · ${pct(a.skip_rate)} skipped`;
    const tracks = d.artist_tracks.filter((t) => t.artist_name === name);
    $("artist-tracks").replaceChildren(
      ...tracks.map((t) => el("li", {}, el("span", { title: t.track_name }, t.track_name), el("b", {}, `${t.full_plays} plays`)))
    );
  };
  select.addEventListener("change", () => show(select.value));
  show(top10[0].artist_name);
}

// ---------- stream activity (small bars, accent on the peak only) ----------

let activityChart;

function activitySeries(d, view) {
  if (view === "weekday") {
    const sums = Array(7).fill(0);
    d.daily.forEach((r) => (sums[r.weekday_number - 1] += r.minutes_played));
    const order = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
    return { labels: order.map((i) => WEEKDAYS[i]), names: order.map((i) => WEEKDAY_NAMES[i]), values: order.map((i) => sums[i] / 60) };
  }
  if (view === "hour") {
    const sums = Array(24).fill(0);
    d.heatmap.forEach((r) => (sums[r.hour] += r.minutes_played));
    const labels = sums.map((_, h) => String(h).padStart(2, "0"));
    return { labels, names: labels.map((h) => `${h}:00`), values: sums.map((m) => m / 60) };
  }
  const labels = d.monthly.map((m) => fmtDate(m.month, { month: "short" }));
  return { labels, names: d.monthly.map((m) => fmtDate(m.month, { month: "long", year: "numeric" })), values: d.monthly.map((m) => m.hours_played) };
}

function renderActivity(d, view) {
  const s = activitySeries(d, view);
  const peak = s.values.indexOf(Math.max(...s.values));
  const what = { weekday: "by weekday", hour: "by hour of day", month: "by month" }[view];
  $("activity-sub").textContent = `Hours listened ${what}, busiest ${s.names[peak]}`;

  if (activityChart) activityChart.destroy();
  activityChart = new Chart($("activity-chart"), {
    type: "bar",
    data: {
      labels: s.labels,
      datasets: [{
        data: s.values,
        backgroundColor: s.values.map((_, i) => (i === peak ? ACCENT : NEUTRAL_BAR)),
        borderRadius: 4,
        borderSkipped: false,
        maxBarThickness: 24,
      }],
    },
    options: {
      maintainAspectRatio: false,
      animation: { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: (c) => s.names[c[0].dataIndex], label: (c) => `${c.parsed.y.toFixed(1)} h` } },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: MUTED, font: { family: MONO, size: 10 }, maxRotation: 0, autoSkipPadding: 8 } },
        y: { display: false, beginAtZero: true },
      },
    },
  });
}

function setupActivityToggle(d) {
  const group = $("activity-toggle");
  group.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      setPressed(group, b);
      renderActivity(d, b.dataset.view);
    })
  );
  renderActivity(d, "weekday");
}

// ---------- skip time: one stacked bar plus a list ----------

function renderSkips(d) {
  const colors = { "Over 90 s": ACCENT, "30-90 s": "#a3a3a3", "Under 30 s": "#d4d4d8" };
  const labels = { "Over 90 s": "More than 90 s", "30-90 s": "30 to 90 s", "Under 30 s": "Less than 30 s" };
  $("skip-bar").replaceChildren(
    ...d.skip_buckets.map((b) => el("span", { style: `width:${b.share * 100}%;background:${colors[b.bucket]}`, title: `${labels[b.bucket]}: ${nf.format(b.plays)} plays` }))
  );
  $("skip-list").replaceChildren(
    ...d.skip_buckets.map((b) =>
      el("li", {}, el("span", { class: "dot", style: `background:${colors[b.bucket]}` }), labels[b.bucket], el("b", {}, pct(b.share)))
    )
  );
}

// ---------- also in rotation ----------

function renderRotation(d) {
  $("rotation").replaceChildren(
    ...d.top_artists.slice(1, 6).map((a) =>
      el("li", {},
        el("div", { class: "avatar" }, initials(a.artist_name)),
        el("div", { class: "who" }, el("div", { class: "name" }, a.artist_name), el("p", { class: "meta mono" }, `${nf.format(a.full_plays)} full plays`)),
        el("b", {}, fmtTime(a.minutes_played))
      )
    )
  );
}

// ---------- heatmap ----------

function renderHeatmap(d) {
  const max = Math.max(...d.heatmap.map((r) => r.minutes_played));
  const nodes = [];
  for (const wd of [2, 3, 4, 5, 6, 7, 1]) { // Mon..Sun rows
    nodes.push(el("div", { class: "day" }, WEEKDAYS[wd - 1]));
    for (let h = 0; h < 24; h++) {
      const r = d.heatmap.find((x) => x.weekday_number === wd && x.hour === h);
      const t = r.minutes_played / max;
      nodes.push(el("div", {
        class: "cell",
        title: `${WEEKDAY_NAMES[wd - 1]} ${String(h).padStart(2, "0")}:00 · ${fmtTime(r.minutes_played)} · ${nf.format(r.plays)} plays`,
        style: t > 0 ? `background: rgba(21, 128, 61, ${(0.06 + 0.94 * Math.pow(t, 1.1)).toFixed(3)})` : "",
      }));
    }
  }
  $("heatmap").replaceChildren(...nodes);
  $("heat-hours").replaceChildren(
    el("span", {}),
    ...Array.from({ length: 24 }, (_, h) => el("span", {}, h % 6 === 0 ? String(h).padStart(2, "0") : ""))
  );

  const peak = d.heatmap.reduce((a, b) => (b.minutes_played > a.minutes_played ? b : a));
  $("heat-peak").textContent =
    `Busiest hour of the week: ${WEEKDAY_NAMES[peak.weekday_number - 1]} at ${String(peak.hour).padStart(2, "0")}:00, ${fmtTime(peak.minutes_played)} across the year`;
}

// ---------- obsessions ----------

function renderObsessions(d) {
  const list = $("obsessions-list");
  if (!d.obsessions.length) {
    list.replaceChildren(el("li", { class: "sub" }, "No song crossed the line this year"));
    return;
  }
  list.replaceChildren(
    ...d.obsessions.map((o) =>
      el("li", { class: "obsession" },
        el("span", { class: "rank" }, String(o.obsession_rank).padStart(2, "0")),
        el("div", {},
          el("div", { class: "t", title: o.track_name }, o.track_name),
          el("div", { class: "a" }, o.artist_name)),
        el("div", { class: "bar-col" },
          el("div", { class: "bar", title: `${pct(o.share_in_peak)} of its plays for the year` },
            el("span", { style: `width:${o.share_in_peak * 100}%` })),
          el("div", { class: "when mono" },
            `${fmtDate(o.peak_window_start, { day: "numeric", month: "short" })} – ${fmtDate(o.peak_window_end, { day: "numeric", month: "short" })} · ${pct(o.share_in_peak)} of the year's plays`)),
        el("div", { class: "fig" }, el("b", {}, o.peak_4_week_plays), el("span", {}, "plays in 4 weeks"))
      )
    )
  );
}

// ---------- month by month: the main chart ----------

function renderMonthly(d) {
  const values = d.monthly.map((m) => m.hours_played);
  const peak = values.indexOf(Math.max(...values));
  const pm = d.monthly[peak];
  $("months-sub").textContent =
    `Hours listened each month. Peak: ${fmtDate(pm.month, { month: "long", year: "numeric" })}, ${Math.round(pm.hours_played)} h, mostly ${pm.top_artist}`;

  const ctx = $("monthly-chart").getContext("2d");
  const fill = ctx.createLinearGradient(0, 0, 0, 320);
  fill.addColorStop(0, "rgba(21, 128, 61, 0.14)");
  fill.addColorStop(1, "rgba(21, 128, 61, 0)");

  new Chart(ctx, {
    type: "line",
    data: {
      labels: d.monthly.map((m) => fmtDate(m.month, { month: "short", year: "2-digit" })),
      datasets: [{
        data: values,
        borderColor: ACCENT,
        borderWidth: 2,
        backgroundColor: fill,
        fill: true,
        cubicInterpolationMode: "monotone",
        pointRadius: values.map((_, i) => (i === peak ? 5 : 0)),
        pointHoverRadius: 5,
        pointBackgroundColor: ACCENT,
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
      }],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (c) => fmtDate(d.monthly[c[0].dataIndex].month, { month: "long", year: "numeric" }),
            label: (c) => `${c.parsed.y} h listened`,
            afterLabel: (c) => {
              const m = d.monthly[c.dataIndex];
              return `Top artist: ${m.top_artist}\n${pct(m.skip_rate)} skipped`;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: MUTED, font: { family: MONO, size: 11 } } },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: GRID },
          ticks: { color: MUTED, font: { family: MONO, size: 11 }, callback: (v) => `${v} h`, maxTicksLimit: 5 },
        },
      },
    },
    plugins: [{
      // Label the peak point with its top artist
      id: "peakLabel",
      afterDatasetsDraw(chart) {
        const pt = chart.getDatasetMeta(0).data[peak];
        if (!pt) return;
        const c = chart.ctx;
        c.save();
        c.font = `500 12px ${MONO}`;
        c.fillStyle = "#171717";
        c.textAlign = "center";
        c.fillText(`${Math.round(pm.hours_played)} h · ${pm.top_artist}`, pt.x, pt.y - 14);
        c.restore();
      },
    }],
  });
}

// ---------- stats ----------

function renderFacts(d) {
  const t = d.totals;
  const w = d.wrapped;
  const lib = d.library;
  const change = w.last_12_months_hours / w.wrapped_2025_hours - 1;
  const stats = [
    {
      k: "Last 12 months",
      v: `${nf.format(Math.round(w.last_12_months_hours))} h`,
      d: [el("span", { class: "up" }, `${change >= 0 ? "+" : ""}${pct(change)}`), ` vs Spotify's 2025 Wrapped (${nf.format(Math.round(w.wrapped_2025_hours))} h). Different periods, so a comparison`],
    },
    {
      k: "Days with music",
      v: t.days_listened === t.days_in_window ? `All ${t.days_in_window}` : `${t.days_listened}`,
      d: [t.days_listened === t.days_in_window
        ? `${fmtDate(t.longest_streak_start, { day: "numeric", month: "short" })} to ${fmtDate(t.longest_streak_end, { day: "numeric", month: "short" })}, without a gap`
        : `of ${t.days_in_window} days. Longest run: ${t.longest_streak_days} days`],
    },
    { k: "Daily average", v: fmtTime((t.hours_played * 60) / t.days_in_window), d: [`${nf.format(Math.round(t.plays / t.days_in_window))} plays a day`] },
    { k: `Liked songs never played`, v: `${lib.never_played}`, d: [`of ${nf.format(lib.liked_songs)} liked. ${lib.played_10_plus} got 10 or more plays`] },
  ];
  $("facts").replaceChildren(
    ...stats.map((s) => el("div", { class: "stat" }, el("div", { class: "k" }, s.k), el("div", { class: "v" }, s.v), el("div", { class: "d" }, ...s.d)))
  );
}

function renderUpdated(d) {
  const when = new Date(d.exported_at);
  const day = when.toLocaleDateString("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "long", year: "numeric" });
  const time = when.toLocaleTimeString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
  $("updated").textContent = `Updated ${day}, ${time} Nairobi · latest play ${fmtDate(d.totals.window_end)}`;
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
    $("hero-lede").textContent = "The data file didn't load. Run export/export_data.py, then reload";
    return;
  }

  if (window.Chart) {
    Chart.defaults.font.family = "'Instrument Sans', system-ui, sans-serif";
    Chart.defaults.color = MUTED;
  }
  renderHero(d);
  setupTracksToggle(d);
  renderArtistPanel(d);
  renderSkips(d);
  renderRotation(d);
  renderHeatmap(d);
  renderObsessions(d);
  renderFacts(d);
  renderUpdated(d);
  if (window.Chart) {
    setupActivityToggle(d);
    renderMonthly(d);
  }
}

main();
