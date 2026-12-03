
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
        sameDay(day, new Date()) ? "today" : "",
        sameDay(day, state.selected) ? "selected" : ""
      ].filter(Boolean).join(" ");

      const number = document.createElement("span");
      number.className = "day-number";
      number.textContent = day.getDate();
      cell.append(number);

      const eventContainer = document.createElement("div");
      eventContainer.className = "day-events";

      dayItems.slice(0, 3).forEach((item) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `calendar-event ${itemColor(item)}`;
        button.textContent = itemTitle(item);
        button.title = `${itemTitle(item)} — ${itemMeta(item)}`;

        if (conflicts.has(item.id)) {
          button.classList.add("conflict");
        }

        button.addEventListener("click", (event) => {
          event.stopPropagation();

          if (item._kind === "event") {
            openEvent(item.id);
          } else {
            toast("This deadline is managed in Tasks.");
          }
        });

        eventContainer.append(button);
      });

      if (dayItems.length > 3) {
        const more = document.createElement("span");
        more.className = "more-events";
        more.textContent = `+${dayItems.length - 3} more`;
        eventContainer.append(more);
      }

      cell.append(eventContainer);

      cell.addEventListener("click", () => {
        state.selected = day;
        state.cursor = new Date(day);
        renderAll();
      });

      grid.append(cell);
    }
  }

  /* =====================================================
     WEEK AND DAY TIMELINE
     ===================================================== */

  function renderTimeline() {
    const container = $("calendar-timeline-view");
    if (!container) return;

    container.innerHTML = "";

    const start = state.view === "day"
      ? startOfDay(state.selected)
      : startOfWeek(state.selected);

    const count = state.view === "day" ? 1 : 7;

    for (let i = 0; i < count; i++) {
      const day = addDays(start, i);
      const section = document.createElement("section");
      section.className = "timeline-day";

      const heading = document.createElement("h3");
      heading.className = "timeline-day-label";
      heading.textContent = formatDate(day, {
        weekday: "long",
        month: "short",
        day: "numeric"
      });

      section.append(heading);

      const items = getItems(day, addDays(day, 1));

      const list = document.createElement("div");
      list.className = "timeline-day-items";

      if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "calendar-empty-state";
        empty.textContent = "Nothing scheduled for this day.";
        list.append(empty);
      }

      items.forEach((item) => {
        list.append(createItemElement(item, "timeline-entry"));
      });

      section.append(list);
      container.append(section);
    }
  }

  /* =====================================================
     AGENDA VIEW
     ===================================================== */

  function renderAgenda() {
    const container = $("calendar-agenda-view");
    if (!container) return;

    container.innerHTML = "";

    const [from, to] = visibleRange();
    const items = getItems(from, to);

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "calendar-empty-state";
      empty.textContent = "No scheduled activities in this period.";
      container.append(empty);
      return;
    }

    const groups = new Map();

    items.forEach((item) => {
      const key = dateKey(item._date);

      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    });

    groups.forEach((group, key) => {
      const section = document.createElement("section");
      section.className = "agenda-group";

      const heading = document.createElement("h3");
      heading.className = "agenda-date";
      heading.textContent = formatDate(new Date(`${key}T12:00:00`), {
        weekday: "long",
        month: "long",
        day: "numeric"
      });

      const list = document.createElement("div");
      list.className = "agenda-items";

      group.forEach((item) => {
        list.append(createItemElement(item, "agenda-entry"));
      });

      section.append(heading, list);
      container.append(section);
    });
  }

  function createItemElement(item, className) {
    const wrapper = document.createElement("article");
    wrapper.className = `${className} ${itemColor(item)}`;

    const title = document.createElement("strong");
    title.textContent = itemTitle(item);

    const time = document.createElement("span");
    time.textContent = itemTime(item);

    const meta = document.createElement("small");
    meta.textContent = itemMeta(item);

    wrapper.append(title, time, meta);

    if (item._kind === "event") {
      wrapper.tabIndex = 0;
      wrapper.setAttribute("role", "button");

      wrapper.addEventListener("click", () => openEvent(item.id));

      wrapper.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openEvent(item.id);
        }
      });
    }

    return wrapper;
  }

  /* =====================================================
     SELECTED DAY AND UPCOMING EVENTS
     ===================================================== */

  function renderSelectedDay() {
    setText(
      "selected-day-title",
      formatDate(state.selected, {
        weekday: "long",
        month: "long",
        day: "numeric"
      })
    );

    setText("selected-day-caption", "Your selected schedule");

    const list = $("selected-day-list");
    if (!list) return;

    list.innerHTML = "";

    const items = getItems(
      startOfDay(state.selected),
      addDays(startOfDay(state.selected), 1)
    );

    setText("selected-day-count", `${items.length} activities`);

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "calendar-empty-state";
      empty.textContent = "No activities scheduled for this day.";
      list.append(empty);
      return;
    }

    items.forEach((item) => {
      list.append(createItemElement(item, "selected-event"));
    });
  }

  function renderUpcoming() {
    const list = $("upcoming-list");
    if (!list) return;

    list.innerHTML = "";

    const today = startOfDay(new Date());
    const end = addDays(today, 14);

    const items = getItems(today, end)
      .sort((a, b) => a._date - b._date)
      .slice(0, 8);

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "calendar-empty-state";
      empty.textContent = "No upcoming activities.";
      list.append(empty);
      return;
    }

    items.forEach((item) => {
      const element = createItemElement(item, "upcoming-event");

      const date = document.createElement("span");
      date.className = "upcoming-date";
      date.textContent = formatDate(item._date, {
        month: "short",
        day: "numeric"
      });

      element.prepend(date);
      list.append(element);
    });
  }

  /* =====================================================
     STATISTICS AND CAPACITY
     ===================================================== */

  function renderStats() {
    const start = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth(),
      1
    );

    const end = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth() + 1,
      1
    );

    const events = expandEvents(start, end);

    const tasks = state.tasks.filter((task) => {
      if (!task.task_date) return false;

      const date = new Date(`${task.task_date}T12:00:00`);
      return date >= start && date < end;
    });

    const hours = events
      .filter((event) => !event.all_day)
      .reduce(
        (total, event) =>
          total + durationHours(
            event._occurrence,
            event._occurrenceEnd
          ),
        0
      );

    setText("stat-month-events", events.length);
    setText("stat-task-count", tasks.length);
    setText("stat-hours", `${hours.toFixed(1)}h`);
    setText("stat-conflicts", findConflicts(events).size);
  }

  function renderCapacity() {
    const selectedEvents = getItems(
      startOfDay(state.selected),
      addDays(startOfDay(state.selected), 1)
    ).filter((item) => item._kind === "event" && !item.all_day);

    const hours = selectedEvents.reduce(
      (total, item) =>
        total + durationHours(item._occurrence, item._occurrenceEnd),
      0
    );

    const fill = $("capacity-fill");

    if (fill) {
      fill.style.width = `${Math.min(100, (hours / 24) * 100)}%`;
    }

    setText("capacity-hours", `${hours.toFixed(1)} hours scheduled`);

    setText(
      "capacity-note",
      `${Math.max(0, 24 - hours).toFixed(1)} hours remain outside scheduled events.`
    );

    const lock = $("capacity-lock");
    if (lock) lock.hidden = allowed("advanced");
  }

  /* =====================================================
     INSIGHTS
     ===================================================== */

  async function verifyPremiumInsights() {
    if (!allowed("pro")) {
      state.premiumVerified = false;
      renderInsights();
      return;
    }

    const { data, error } = await db.rpc(
      "can_view_premium_calendar_insights"
    );

    state.premiumVerified = !error && data === true;

    if (error) {
      console.warn("Premium entitlement verification failed:", error);
    }

    renderInsights();
  }

  function renderInsights() {
    const lock = $("insights-lock");

    if (lock) {
      lock.hidden = state.premiumVerified;
    }

    const chart = $("calendar-insights-chart");
    const fallback = $("chart-fallback");

    if (!state.premiumVerified) {
      if (state.chart) {
        state.chart.destroy();
        state.chart = null;
      }

      if (fallback) fallback.hidden = false;
      return;
    }

    const start = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth(),
      1
    );

    const end = new Date(
      state.cursor.getFullYear(),
      state.cursor.getMonth() + 1,
      1
    );

    const events = expandEvents(start, end);

    const daily = new Map();
    const categories = new Map();

    events.forEach((event) => {
      const key = dateKey(event._occurrence);

      daily.set(key, (daily.get(key) || 0) + 1);

      const category = event.category || "other";
      categories.set(
        category,
        (categories.get(category) || 0) + 1
      );
    });

    const busiest = [...daily.entries()]
      .sort((a, b) => b[1] - a[1])[0];

    const topCategory = [...categories.entries()]
      .sort((a, b) => b[1] - a[1])[0];

    const totalHours = events
      .filter((event) => !event.all_day)
      .reduce(
        (sum, event) =>
          sum + durationHours(
            event._occurrence,
            event._occurrenceEnd
          ),
        0
      );

    const conflicts = findConflicts(events).size;

    setText(
      "insight-busiest",
      busiest
        ? formatDate(new Date(`${busiest[0]}T12:00:00`), {
            weekday: "short",
            month: "short",
            day: "numeric"
          })
        : "--"
    );

    setText(
      "insight-busiest-note",
      busiest ? `${busiest[1]} scheduled activities` : "No activity recorded"
    );

    setText(
      "insight-category",
      topCategory
        ? CATEGORY_NAMES[topCategory[0]] || topCategory[0]
        : "--"
    );

    setText(
      "insight-category-note",
      topCategory ? `${topCategory[1]} events` : "No category data"
    );

    setText(
      "insight-free",
      `${Math.max(0, 24 * new Date(
        state.cursor.getFullYear(),
        state.cursor.getMonth() + 1,
        0
      ).getDate() - totalHours).toFixed(1)}h`
    );

    setText("insight-free-note", "Estimated unscheduled hours");
    setText("insight-conflict", conflicts);
    setText("insight-conflict-note", "Overlapping scheduled events");

    if (fallback) fallback.hidden = true;

    if (!chart || typeof Chart === "undefined") {
      if (fallback) {
        fallback.hidden = false;
        fallback.textContent = "Chart.js is unavailable. The summary figures are still available.";
      }
      return;
    }

    if (state.chart) state.chart.destroy();

    const labels = [...categories.keys()].map(
      (category) => CATEGORY_NAMES[category] || category
    );

    const values = [...categories.values()];

    state.chart = new Chart(chart, {
      type: "doughnut",
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: [
            "#6657e8",
            "#2787d8",
            "#18a67a",
            "#e39a35",
            "#dc5c72",
            "#8b6abf"
          ],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom"
          }
        }
      }
    });
  }

  /* =====================================================
     EVENT FORM
     ===================================================== */

  function openEventDialog() {
    const form = $("event-form");
    if (!form) return;

    form.reset();

    $("event-id").value = "";
    $("event-dialog-title").textContent = "Create event";
    $("delete-event").hidden = true;

    const start = new Date(state.selected);
    start.setHours(9, 0, 0, 0);

    const end = new Date(start);
    end.setHours(10, 0, 0, 0);

    $("event-start").value = localInput(start);
    $("event-end").value = localInput(end);

    $("event-repeat").value = "none";
    $("event-reminder").value = "none";

    updateAdvancedFields();

    const dialog = $("event-dialog");
    if (dialog && !dialog.open) dialog.showModal();
  }

  function openEvent(id) {
    const event = state.events.find((item) => item.id === id);
    if (!event) return;

    const dialog = $("event-dialog");
    if (!dialog) return;

    $("event-form").reset();

    $("event-id").value = event.id;
    $("event-title").value = event.title || "";
    $("event-category").value = event.category || "personal";
    $("event-color").value = COLOR_HEX[event.color] || "#6657e8";
    $("event-description").value = event.description || "";
    $("event-start").value = localInput(eventStart(event));
    $("event-end").value = localInput(eventEnd(event));
    $("event-all-day").checked = Boolean(event.all_day);
    $("event-location").value = event.location || "";
    $("event-repeat").value = event.recurrence_frequency || "none";
    $("event-repeat-until").value = event.recurrence_until || "";
    $("event-reminder").value = event.reminder_minutes
      ? String(event.reminder_minutes)
      : "none";
    $("event-time-block").checked = Boolean(event.is_time_block);

    $("event-dialog-title").textContent = "Edit event";
    $("delete-event").hidden = false;

    updateAdvancedFields();

    if (!dialog.open) dialog.showModal();
  }

  function updateAdvancedFields() {
    const advanced = allowed("advanced");

    const fields = $("advanced-event-fields");
    const lock = $("event-advanced-lock");

    if (fields) {
      fields.classList.toggle("locked", !advanced);
    }

    if (lock) lock.hidden = advanced;

    [
      "event-repeat",
      "event-repeat-until",
      "event-reminder",
      "event-time-block",
      "enable-reminders"
    ].forEach((id) => {
      const element = $(id);
      if (element) element.disabled = !advanced;
    });
  }

  function closeEventDialog() {
    const dialog = $("event-dialog");
    if (dialog?.open) dialog.close();
  }

  function getEventPayload() {
    const title = $("event-title").value.trim();

    const startValue = $("event-start").value;
    const endValue = $("event-end").value;

    if (!title) throw new Error("Enter an event title.");
    if (!startValue || !endValue) {
      throw new Error("Choose both a start and end time.");
    }

    const start = new Date(startValue);
    const end = new Date(endValue);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      throw new Error("The end time must be after the start time.");
    }

    const categoryValue = $("event-category").value;

    const recurrence = allowed("advanced")
      ? $("event-repeat").value
      : "none";

    if (recurrence === "yearly") {
      throw new Error("Yearly recurrence is not supported yet. Choose daily, weekly or monthly.");
    }

    const repeatUntil = recurrence === "none"
      ? null
      : $("event-repeat-until").value;

    if (recurrence !== "none" && !repeatUntil) {
      throw new Error("Choose an end date for the recurring event.");
    }

    if (
      repeatUntil &&
      new Date(`${repeatUntil}T23:59:59`) < start
    ) {
      throw new Error("The repeat-until date cannot be before the event starts.");
    }

    const reminderValue = allowed("advanced")
      ? $("event-reminder").value
      : "none";

    return {
      user_id: state.user.id,
      title,
      description: $("event-description").value.trim() || null,
      category: categoryValue === "business" ? "work" : categoryValue,
      color: COLOR_VALUES[$("event-color").value] || "violet",
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      all_day: $("event-all-day").checked,
      location: $("event-location").value.trim() || null,
      recurrence_frequency: recurrence,
      recurrence_until: repeatUntil,
      reminder_minutes: reminderValue === "none"
        ? null
        : Number(reminderValue),
      is_time_block: allowed("advanced") &&
        $("event-time-block").checked
    };
  }

  async function saveEvent(event) {
    event.preventDefault();

    if (state.busy) return;

    const feedback = $("event-form-feedback");
    const saveButton = $("save-event");

    try {
      const payload = getEventPayload();

      state.busy = true;
      saveButton.disabled = true;
      saveButton.textContent = "Saving…";

      const id = $("event-id").value;

      let result;

      if (id) {
        result = await db
          .from(TABLE)
          .update(payload)
          .eq("id", id)
          .select()
          .single();
      } else {
        result = await db
          .from(TABLE)
          .insert(payload)
          .select()
          .single();
      }

      if (result.error) throw result.error;

      closeEventDialog();
      toast(id ? "Event updated successfully." : "Event saved successfully.", "success");

      await loadEvents();
      renderAll();
    } catch (error) {
      console.error("Calendar save failed:", error);

      if (feedback) {
        feedback.textContent =
          error.message || "Could not save this event.";
      } else {
        toast(error.message || "Could not save this event.", "error");
      }
    } finally {
      state.busy = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save event";
    }
  }

  async function deleteEvent() {
    const id = $("event-id").value;
    if (!id || state.busy) return;

    if (!window.confirm("Delete this calendar event? This cannot be undone.")) {
      return;
    }

    state.busy = true;

    try {
      const { error } = await db
        .from(TABLE)
        .delete()
        .eq("id", id);

      if (error) throw error;

      closeEventDialog();
      toast("Event deleted.", "success");

      await loadEvents();
      renderAll();
    } catch (error) {
      console.error("Calendar delete failed:", error);
      toast(error.message || "Could not delete event.", "error");
    } finally {
      state.busy = false;
    }
  }

  
  /* =====================================================
     NAVIGATION, EXPORT AND WEEKLY REVIEW
     ===================================================== */

  function changePeriod(direction) {
    if (state.view === "week") {
      state.selected = addDays(state.selected, direction * 7);
      state.cursor = new Date(state.selected);
    } else if (state.view === "day") {
      state.selected = addDays(state.selected, direction);
      state.cursor = new Date(state.selected);
    } else {
      state.cursor = new Date(
        state.cursor.getFullYear(),
        state.cursor.getMonth() + direction,
        1
      );

      state.selected = new Date(
        state.cursor.getFullYear(),
        state.cursor.getMonth(),
        Math.min(
          state.selected.getDate(),
          new Date(
            state.cursor.getFullYear(),
            state.cursor.getMonth() + 1,
            0
          ).getDate()
        )
      );
    }

    renderAll();
  }

  function exportCalendar() {
    if (!allowed("advanced")) {
      showFeature(
        "advanced",
        "Calendar export",
        "Calendar export requires an Advanced or Premium subscription."
      );
      return;
    }

    const rows = [
      ["Title", "Category", "Start", "End", "Location", "Description"]
    ];

    state.events.forEach((event) => {
      rows.push([
        event.title,
        event.category,
        event.starts_at,
        event.ends_at,
        event.location || "",
        event.description || ""
      ]);
    });

    const csv = rows.map((row) =>
      row.map((value) =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(",")
    ).join("\r\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `lifetrack-calendar-${dateKey(new Date())}.csv`;

    document.body.append(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    toast("Calendar exported successfully.", "success");
  }

  function saveWeeklyReview() {
    const note = $("planning-review-note")?.value || "";
    const status = $("review-note-status");

    try {
      localStorage.setItem(
        `lifetrack-calendar-review-${state.user.id}`,
        note
      );

      if (status) {
        status.textContent = "Reflection saved on this device.";
      }
    } catch (error) {
      console.error("Review save failed:", error);

      if (status) {
        status.textContent = "Could not save your reflection.";
      }
    }
  }

  function loadWeeklyReview() {
    try {
      const note = localStorage.getItem(
        `lifetrack-calendar-review-${state.user.id}`
      );

      if ($("planning-review-note")) {
        $("planning-review-note").value = note || "";
      }
    } catch (error) {
      console.warn("Weekly review could not be loaded:", error);
    }
  }

  /* =====================================================
     REMINDERS
     ===================================================== */

  async function requestReminderPermission() {
    if (!("Notification" in window)) {
      toast("Notifications are not supported by this browser.", "warning");
      return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      toast("Calendar notifications enabled.", "success");
    } else {
      toast("Notification permission was not granted.", "warning");
    }
  }

  function checkReminders() {
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const now = Date.now();

    state.events.forEach((event) => {
      if (!event.reminder_minutes) return;

      const reminderAt =
        new Date(event.starts_at).getTime() -
        event.reminder_minutes * 60000;

      const key = `${event.id}:${event.starts_at}`;

      if (
        reminderAt <= now &&
        reminderAt > now - 30000 &&
        !state.remindersSeen.has(key)
      ) {
        state.remindersSeen.add(key);

        new Notification("LifeTrack calendar reminder", {
          body: event.title,
          tag: key
        });
      }
    });
  }

  function initializeReminders() {
    if (state.reminderTimer) return;

    state.reminderTimer = window.setInterval(
      checkReminders,
      30000
    );
  }

  /* =====================================================
     USER INTERFACE CONTROLS
     ===================================================== */

  function initializeControls() {
    $("add-event-top")?.addEventListener(
      "click",
      openEventDialog
    );

    $("add-selected-day")?.addEventListener(
      "click",
      openEventDialog
    );

    $("close-event-dialog")?.addEventListener(
      "click",
      closeEventDialog
    );

    $("cancel-event")?.addEventListener(
      "click",
      closeEventDialog
    );

    $("event-form")?.addEventListener(
      "submit",
      saveEvent
    );

    $("delete-event")?.addEventListener(
      "click",
      deleteEvent
    );

    $("calendar-prev")?.addEventListener(
      "click",
      () => changePeriod(-1)
    );

    $("calendar-next")?.addEventListener(
      "click",
      () => changePeriod(1)
    );

    $("today-button")?.addEventListener("click", () => {
      state.cursor = new Date();
      state.selected = new Date();
      renderAll();
    });

    document.querySelectorAll("[data-calendar-view]").forEach(
      (button) => {
        button.addEventListener("click", () => {
          const view = button.dataset.calendarView;

          if (!["month", "week", "day", "agenda"].includes(view)) {
            return;
          }

          state.view = view;
          renderAll();
        });
      }
    );

    [
      "calendar-search",
      "filter-category",
      "filter-source",
      "hide-completed"
    ].forEach((id) => {
      $(id)?.addEventListener("input", renderAll);
      $(id)?.addEventListener("change", renderAll);
    });

    $("print-calendar")?.addEventListener(
      "click",
      () => window.print()
    );

    $("export-calendar")?.addEventListener(
      "click",
      exportCalendar
    );

    $("save-review-note")?.addEventListener(
      "click",
      saveWeeklyReview
    );

    $("enable-reminders")?.addEventListener(
      "change",
      (event) => {
        if (event.target.checked && allowed("advanced")) {
          requestReminderPermission();
        }
      }
    );

    $("dismiss-feature-dialog")?.addEventListener(
      "click",
      () => $("calendar-feature-dialog")?.close()
    );

    $("event-repeat")?.addEventListener("change", () => {
      const until = $("event-repeat-until");

      if (until) {
        until.disabled =
          !allowed("advanced") ||
          $("event-repeat").value === "none";
      }
    });
  }

  /* =====================================================
     AUTHENTICATION AND APPLICATION STARTUP
     ===================================================== */

  function resolvePlan(user) {
    const subscription = user?.subscription || {};

    const raw =
      subscription.plan ||
      user?.plan ||
      user?.subscription_plan ||
      "standard";

    const plan = String(raw).toLowerCase();

    if (plan === "premium" || plan === "pro") {
      return "pro";
    }

    if (plan === "advanced") {
      return "advanced";
    }

    return "standard";
  }

  async function initialize(user) {
    if (!user?.id) {
      showError("Your account could not be verified. Please sign in again.");
      return;
    }

    if (!db) {
      showError("Supabase is unavailable. Check supabase.js.");
      return;
    }

    state.user = user;
    state.plan = resolvePlan(user);

    initializeTheme();
    initializeNavigation();
    initializeConnection();
    initializeControls();

    loadWeeklyReview();
    updateAdvancedFields();

        // Show the Calendar interface immediately after authentication.
    showApp();

    try {
      await loadData();

      initializeReminders();

    } catch (error) {
      console.error("[LifeTrack Calendar]", error);

      showError(
        error.message || "Calendar initialization failed."
      );
    }
  }

  let started = false;

  function start(user) {
    if (started || !user) return;

    started = true;

    initialize(user).catch((error) => {
      console.error("[LifeTrack Calendar]", error);

      showError("Calendar could not initialize. Please refresh.");
    });
  }

  /*
   * IMPORTANT:
   * auth-guard.js dispatches lifetrack:ready on DOCUMENT,
   * not on WINDOW. Listen on document to receive it.
   */

  document.addEventListener("lifetrack:ready", (event) => {
    start(event.detail || window.lifeTrackUser);
  });

  // Handles the case where authentication finished before this script.
  if (window.lifeTrackUser) {
    start(window.lifeTrackUser);
  }

  window.setTimeout(() => {
    if (!started) {
      showError(
        "Authentication is taking too long. Please refresh the page."
      );
    }
  }, 18000);

})();
