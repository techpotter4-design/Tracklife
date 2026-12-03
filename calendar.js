
(() => {
  "use strict";

  /* =====================================================
     LIFETRACK CALENDAR — APPLICATION CONTROLLER
     Supabase table: life_calendar_events
     ===================================================== */

  const $ = (id) => document.getElementById(id);

  const db = window.lifeTrackSupabase;
  const TABLE = "life_calendar_events";

  const state = {
    user: null,
    plan: "standard",
    events: [],
    tasks: [],
    view: "month",
    cursor: new Date(),
    selected: new Date(),
    chart: null,
    busy: false,
    premiumVerified: false,
    reminderTimer: null,
    remindersSeen: new Set()
  };

  const CATEGORY_NAMES = {
    personal: "Personal",
    work: "Work",
    study: "Study",
    health: "Health",
    family: "Family",
    finance: "Finance",
    travel: "Travel",
    other: "Other"
  };

  const COLOR_VALUES = {
    "#6657e8": "violet",
    "#2787d8": "blue",
    "#18a67a": "mint",
    "#e39a35": "amber",
    "#dc5c72": "rose",
    "#8b6abf": "violet"
  };

  const COLOR_HEX = {
    violet: "#6657e8",
    blue: "#2787d8",
    mint: "#18a67a",
    amber: "#e39a35",
    rose: "#dc5c72"
  };

  const PLAN_RANK = {
    standard: 1,
    advanced: 2,
    pro: 3,
    premium: 3
  };

  const pad = (n) => String(n).padStart(2, "0");

  const dateKey = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const startOfDay = (d) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const addDays = (d, n) => {
    const result = new Date(d);
    result.setDate(result.getDate() + n);
    return result;
  };

  const startOfWeek = (d) => {
    const result = startOfDay(d);
    result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
    return result;
  };

  const sameDay = (a, b) => dateKey(a) === dateKey(b);

  const monthLabel = (d) =>
    d.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric"
    });

  const formatDate = (d, options = {
    weekday: "short",
    month: "short",
    day: "numeric"
  }) => new Date(d).toLocaleDateString(undefined, options);

  const formatTime = (d) =>
    new Date(d).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });

  const localInput = (d) =>
    `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const durationHours = (a, b) =>
    Math.max(0, (new Date(b) - new Date(a)) / 3600000);

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const eventStart = (event) => new Date(event.starts_at);
  const eventEnd = (event) => new Date(event.ends_at);

  const planName = (plan) => {
    if (plan === "pro" || plan === "premium") return "Premium";
    if (plan === "advanced") return "Advanced";
    return "Standard";
  };

  const allowed = (required) =>
    (PLAN_RANK[state.plan] || 1) >= (PLAN_RANK[required] || 1);

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function toast(message, type = "normal") {
    const element = $("calendar-toast");
    if (!element) {
      console.log(message);
      return;
    }

    element.textContent = message;
    element.dataset.type = type;
    element.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 3500);
  }

  function showApp() {
    const loading = $("calendar-loading");
    const shell = $("calendar-shell");

    if (loading) loading.hidden = true;
    if (shell) shell.classList.add("ready");
  }

  function showError(message) {
    showApp();
    toast(message, "error");
    console.error("[LifeTrack Calendar]", message);
  }

  function showFeature(required, title, description) {
    setText(
      "calendar-feature-title",
      title || `${planName(required)} feature`
    );

    setText(
      "calendar-feature-copy",
      description ||
        `This feature requires ${planName(required)}. Your current plan is ${planName(state.plan)}.`
    );

    setText("calendar-current-plan", planName(state.plan));
    setText("calendar-required-plan", planName(required));

    const dialog = $("calendar-feature-dialog");

    if (dialog && typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      toast(`Upgrade to ${planName(required)} to access this feature.`);
    }
  }

  /* =====================================================
     THEME
     ===================================================== */

  function initializeTheme() {
    const toggle = $("calendar-theme-toggle");

    try {
      const saved =
        localStorage.getItem("lifetrack-theme") ||
        localStorage.getItem("theme");

      if (
        saved === "dark" ||
        (!saved && window.matchMedia?.("(prefers-color-scheme: dark)").matches)
      ) {
        document.body.classList.add("dark-theme");
      }
    } catch (error) {
      console.warn("Theme preference unavailable.", error);
    }

    if (!toggle) return;

    toggle.addEventListener("click", () => {
      document.body.classList.toggle("dark-theme");

      try {
        localStorage.setItem(
          "lifetrack-theme",
          document.body.classList.contains("dark-theme") ? "dark" : "light"
        );
      } catch (error) {
        console.warn("Could not save theme preference.", error);
      }

      renderInsights();
    });
  }

  /* =====================================================
     SIDEBAR AND ACCOUNT
     ===================================================== */

  function initializeNavigation() {
    const sidebar = $("sidebar");
    const overlay = $("sidebar-overlay");
    const menu = $("menu-toggle");

    const closeSidebar = () => {
      sidebar?.classList.remove("open");
      overlay?.classList.remove("show");
      menu?.setAttribute("aria-expanded", "false");
    };

    menu?.addEventListener("click", () => {
      const open = !sidebar.classList.contains("open");

      sidebar.classList.toggle("open", open);
      overlay?.classList.toggle("show", open);
      menu.setAttribute("aria-expanded", String(open));
    });

    overlay?.addEventListener("click", closeSidebar);

    sidebar?.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeSidebar);
    });

    const user = state.user || {};

    const email = user.email || "Your account";

    const displayName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      email.split("@")[0] ||
      "Your account";

    setText("sidebar-user-name", displayName);
    setText("profile-avatar", displayName.charAt(0).toUpperCase());
    setText("topbar-avatar", displayName.charAt(0).toUpperCase());

    setText("sidebar-user-plan", `${planName(state.plan)} plan`);
    setText("subscription-plan", planName(state.plan));
    setText("plan-status", "ACTIVE");

    const expiry = user.subscription?.ends_at;

    setText(
      "subscription-expiry",
      expiry
        ? `Ends ${new Date(expiry).toLocaleDateString()}`
        : "Active subscription"
    );
  }

  /* =====================================================
     CONNECTION STATUS
     ===================================================== */

  function initializeConnection() {
    const dot = $("sync-dot");
    const label = $("connection-label");

    const update = () => {
      const online = navigator.onLine;

      if (dot) {
        dot.style.background = online ? "#18a67a" : "#e39a35";
      }

      if (label) {
        label.textContent = online ? "Connected" : "Offline";
      }
    };

    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    update();
  }

  /* =====================================================
     DATA LOADING
     ===================================================== */

  async function loadEvents() {
    const { data, error } = await db
      .from(TABLE)
      .select("*")
      .order("starts_at", { ascending: true })
      .limit(1000);

    if (error) {
      if (error.code === "PGRST205" || error.code === "42P01") {
        throw new Error(
          "Calendar storage is unavailable. Check the Supabase migration and Data API exposure."
        );
      }

      throw new Error(`Could not load calendar events: ${error.message}`);
    }

    state.events = data || [];
  }

  async function loadTasks() {
    const { data, error } = await db
      .from("lifetrack_tasks")
      .select(
        "id,title,description,task_date,due_time,priority,status,category"
      )
      .order("task_date", { ascending: true })
      .limit(1000);

    if (error) {
      console.warn("Task deadlines could not be loaded:", error);
      state.tasks = [];
      return false;
    }

    state.tasks = data || [];
    return true;
  }

  async function loadData() {
    await loadEvents();

    const tasksAvailable = await loadTasks();

    renderAll();

    if (!tasksAvailable) {
      toast(
        "Calendar loaded. Task deadlines are unavailable; check task-table permissions.",
        "warning"
      );
    }

    await verifyPremiumInsights();
  }

  /* =====================================================
     RECURRING EVENTS
     ===================================================== */

  function expandEvents(from, to) {
    const results = [];

    state.events.forEach((event) => {
      const base = eventStart(event);
      const finish = eventEnd(event);
      const frequency = event.recurrence_frequency || "none";

      if (frequency === "none") {
        if (finish >= from && base < to) {
          results.push({
            ...event,
            _occurrence: base,
            _occurrenceEnd: finish,
            _series: false
          });
        }

        return;
      }

      const until = event.recurrence_until
        ? new Date(`${event.recurrence_until}T23:59:59`)
        : addDays(base, 365);

      const limit = new Date(
        Math.min(until.getTime(), to.getTime())
      );

      let cursor = new Date(base);
      let guard = 0;

      if (frequency === "daily" && cursor < from) {
        const skip = Math.max(
          0,
          Math.floor((from - cursor) / 86400000) - 1
        );

        cursor = addDays(cursor, skip);
      }

      if (frequency === "weekly" && cursor < from) {
        const skip = Math.max(
          0,
          Math.floor((from - cursor) / (7 * 86400000)) - 1
        );

        cursor = addDays(cursor, skip * 7);
      }

      if (frequency === "monthly" && cursor < from) {
        const months =
          (from.getFullYear() - cursor.getFullYear()) * 12 +
          from.getMonth() -
          cursor.getMonth();

        const skip = Math.max(0, months - 1);
        const day = base.getDate();

        cursor = new Date(
          base.getFullYear(),
          base.getMonth() + skip,
          1
        );

        cursor.setDate(
          Math.min(
            day,
            new Date(
              cursor.getFullYear(),
              cursor.getMonth() + 1,
              0
            ).getDate()
          )
        );
      }

      while (cursor <= limit && guard++ < 500) {
        const occurrenceEnd = new Date(
          cursor.getTime() + (finish.getTime() - base.getTime())
        );

        if (occurrenceEnd >= from) {
          results.push({
            ...event,
            _occurrence: new Date(cursor),
            _occurrenceEnd: occurrenceEnd,
            _series: true
          });
        }

        if (frequency === "daily") {
          cursor.setDate(cursor.getDate() + 1);
        } else if (frequency === "weekly") {
          cursor.setDate(cursor.getDate() + 7);
        } else if (frequency === "monthly") {
          const day = base.getDate();

          cursor.setDate(1);
          cursor.setMonth(cursor.getMonth() + 1);

          cursor.setDate(
            Math.min(
              day,
              new Date(
                cursor.getFullYear(),
                cursor.getMonth() + 1,
                0
              ).getDate()
            )
          );
        } else {
          break;
        }
      }
    });

    return results;
  }

  /* =====================================================
     DATE RANGES AND FILTERS
     ===================================================== */

  function visibleRange() {
    if (state.view === "week") {
      const start = startOfWeek(state.selected);
      return [start, addDays(start, 7)];
    }

    if (state.view === "day") {
      const start = startOfDay(state.selected);
      return [start, addDays(start, 1)];
    }

    if (state.view === "agenda") {
      const start = new Date(
        state.cursor.getFullYear(),
        state.cursor.getMonth(),
        1
      );

      return [
        start,
        new Date(
          state.cursor.getFullYear(),
          state.cursor.getMonth() + 1,
          1
        )
      ];
    }

    const first = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth(),
      1
    );

    const last = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth() + 1,
      0
    );

    const start = startOfWeek(first);
    const end = addDays(startOfWeek(last), 7);

    return [start, end];
  }

  function getItems(from, to, applyFilters = true) {
    const source = $("filter-source")?.value || "all";
    const category = $("filter-category")?.value || "all";

    const search = (
      $("calendar-search")?.value || ""
    ).trim().toLowerCase();

    const hideCompleted = $("hide-completed")?.checked || false;

    let items = [];

    if (source !== "tasks") {
      items = items.concat(
        expandEvents(from, to).map((event) => ({
          ...event,
          _kind: "event",
          _date: event._occurrence
        }))
      );
    }

    if (source !== "events") {
      const taskItems = state.tasks
        .filter((task) => {
          if (!task.task_date) return false;

          if (hideCompleted && task.status === "completed") {
            return false;
          }

          const date = new Date(`${task.task_date}T12:00:00`);

          return date >= from && date < to;
        })
        .map((task) => ({
          ...task,
          _kind: "task",
          _date: new Date(`${task.task_date}T12:00:00`)
        }));

      items = items.concat(taskItems);
    }

    if (applyFilters) {
      items = items.filter((item) => {
        if (
          category !== "all" &&
          (item.category || "other") !== category
        ) {
          return false;
        }

        if (search) {
          const searchable = [
            item.title,
            item.description,
            item.location,
            item.category
          ].join(" ").toLowerCase();

          if (!searchable.includes(search)) return false;
        }

        return true;
      });
    }

    return items.sort((a, b) => {
      const difference = a._date - b._date;

      if (difference !== 0) return difference;

      return String(a.due_time || "").localeCompare(
        String(b.due_time || "")
      );
    });
  }

  /* =====================================================
     ITEM HELPERS
     ===================================================== */

  function itemTitle(item) {
    return item.title || "Untitled event";
  }

  function itemTime(item) {
    if (item._kind === "task") {
      return item.due_time
        ? item.due_time.slice(0, 5)
        : "Deadline";
    }

    return item.all_day
      ? "All day"
      : formatTime(item._occurrence);
  }

  function itemMeta(item) {
    if (item._kind === "task") {
      return `Task deadline · ${item.priority || "Normal"} priority`;
    }

    const category = CATEGORY_NAMES[item.category] || "Event";

    return [
      category,
      item.location,
      item._series ? "Recurring" : ""
    ].filter(Boolean).join(" · ");
  }

  function itemColor(item) {
    if (item._kind === "task") return "task";
    if (item.is_time_block) return "block";
    return `color-${item.color || "violet"}`;
  }

  function findConflicts(items) {
    const timed = items
      .filter((item) => item._kind === "event" && !item.all_day)
      .sort((a, b) => a._occurrence - b._occurrence);

    const conflicts = new Set();

    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        if (timed[j]._occurrence >= timed[i]._occurrenceEnd) break;

        if (
          timed[j]._occurrence < timed[i]._occurrenceEnd &&
          timed[i]._occurrence < timed[j]._occurrenceEnd
        ) {
          conflicts.add(timed[i].id);
          conflicts.add(timed[j].id);
        }
      }
    }

    return conflicts;
  }

  /* =====================================================
     MAIN RENDERING
     ===================================================== */

  function renderAll() {
    renderHeader();
    renderMonth();
    renderTimeline();
    renderAgenda();
    renderSelectedDay();
    renderUpcoming();
    renderStats();
    renderCapacity();
    renderInsights();

    const [from, to] = visibleRange();
    const visible = getItems(from, to);

    const empty = $("calendar-empty-filter");

    if (empty) empty.hidden = visible.length > 0;

    setText(
      "calendar-record-count",
      `${state.events.length} saved events · ${state.tasks.length} task deadlines`
    );

    setText(
      "calendar-timezone-note",
      `Times shown in ${Intl.DateTimeFormat().resolvedOptions().timeZone || "your local time zone"}.`
    );
  }

  function renderHeader() {
    let label = monthLabel(state.cursor);

    if (state.view === "week") {
      const start = startOfWeek(state.selected);
      const end = addDays(start, 6);

      label = `${formatDate(start, { month: "short", day: "numeric" })} – ${formatDate(end, {
        month: "short",
        day: "numeric",
        year: "numeric"
      })}`;
    }

    if (state.view === "day") {
      label = formatDate(state.selected, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
      });
    }

    setText("calendar-period-label", label);

    document.querySelectorAll("[data-calendar-view]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.calendarView === state.view
      );
    });

    const month = $("calendar-month-view");
    const timeline = $("calendar-timeline-view");
    const agenda = $("calendar-agenda-view");

    if (month) month.hidden = state.view !== "month";

    if (timeline) {
      timeline.hidden = !["week", "day"].includes(state.view);
    }

    if (agenda) agenda.hidden = state.view !== "agenda";
  }

  /* =====================================================
     MONTH VIEW
     ===================================================== */

  function renderMonth() {
    const grid = $("month-grid");
    if (!grid) return;

    grid.innerHTML = "";

    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    weekdays.forEach((day) => {
      const heading = document.createElement("div");
      heading.className = "calendar-weekday";
      heading.textContent = day;
      grid.append(heading);
    });

    const first = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth(),
      1
    );

    const start = startOfWeek(first);
    const end = addDays(start, 42);

    const items = getItems(start, end);
    const conflicts = findConflicts(items);

    for (let i = 0; i < 42; i++) {
      const day = addDays(start, i);

      const dayItems = items.filter((item) =>
        sameDay(item._date, day)
      );

      const cell = document.createElement("div");

      cell.className = [
        "calendar-day",
        day.getMonth() !== state.cursor.getMonth() ? "other-month" : "",
        sameDay(day, new Date()) ? "