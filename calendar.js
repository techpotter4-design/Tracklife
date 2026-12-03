/* =========================================================
   LIFETRACK — CALENDAR & SCHEDULING
   Rebuilt calendar controller
   Compatible with the current calendar.html and calendar.sql
   ========================================================= */
(() => {
  "use strict";

  const CONFIG = {
    eventsTable: "life_calendar_events",
    tasksTable: "lifetrack_tasks",
    subscriptionsTable: "subscriptions",
    authTimeout: 20000
  };

  const PLAN_LEVEL = { standard: 1, advanced: 2, pro: 3 };
  const PLAN_NAMES = { standard: "Standard", advanced: "Advanced", pro: "Premium" };

  const state = {
    db: null,
    user: null,
    subscription: null,
    plan: null,
    events: [],
    tasks: [],
    currentDate: new Date(),
    selectedDate: new Date(),
    view: "month",
    search: "",
    category: "all",
    source: "all",
    hideCompleted: true,
    editingId: null,
    started: false,
    starting: false
  };

  const $ = id => document.getElementById(id);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const safeArray = value => Array.isArray(value) ? value : [];

  function withTimeout(promise, milliseconds, message) {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = window.setTimeout(() => reject(new Error(message)), milliseconds);
    });

    return Promise.race([promise, timeout]).finally(() => {
      window.clearTimeout(timer);
    });
  }
  const pad = value => String(value).padStart(2, "0");

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function parseLocalDate(value) {
    if (!value) return null;
    const parts = String(value).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(number => !Number.isInteger(number))) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function sameDate(first, second) {
    return !!first && !!second &&
      first.getFullYear() === second.getFullYear() &&
      first.getMonth() === second.getMonth() &&
      first.getDate() === second.getDate();
  }

  function formatDate(date, options) {
    return date ? new Intl.DateTimeFormat(undefined, options || {}).format(date) : "—";
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value == null ? "" : String(value);
  }

  function showElement(element) {
    if (element) element.hidden = false;
  }

  function hideElement(element) {
    if (element) element.hidden = true;
  }

  function setLoading(active, message) {
    const loader = $("calendar-loading");
    const shell = $("calendar-shell");

    if (loader) {
      loader.hidden = !active;
      if (message) {
        const label = loader.querySelector("span");
        if (label) label.textContent = message;
      }
    }
    if (shell) shell.hidden = !!active;
  }

  function showAlert(message) {
    const alert = $("calendar-alert");
    if (alert) {
      alert.textContent = message;
      alert.hidden = false;
    }
    setLoading(false);
    setText("connection-label", "Needs attention");
    console.error("[LifeTrack Calendar]", message);
  }

  function clearAlert() {
    const alert = $("calendar-alert");
    if (!alert) return;
    alert.textContent = "";
    alert.hidden = true;
  }

  function toast(message, type = "success") {
    const element = $("calendar-toast");
    if (!element) {
      console.info("[LifeTrack Calendar]", message);
      return;
    }
    element.textContent = message;
    element.dataset.type = type;
    element.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => element.classList.remove("show"), 3500);
  }

  function waitForAuthentication() {
    return new Promise((resolve, reject) => {
      let settled = false;

      const finish = (error, user) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        document.removeEventListener("lifetrack:ready", onReady);
        if (error) reject(error);
        else resolve(user);
      };

      const onReady = event => {
        const detail = event && event.detail;
        const user = detail && (detail.user || detail);
        if (user && user.id) finish(null, user);
      };

      const timeout = window.setTimeout(() => {
        finish(new Error("Account verification timed out. Refresh the page and sign in again."));
      }, CONFIG.authTimeout);

      document.addEventListener("lifetrack:ready", onReady);

      if (window.lifeTrackUser && window.lifeTrackUser.id) {
        finish(null, window.lifeTrackUser);
        return;
      }

      if (!state.db) {
        finish(new Error("Supabase client is missing. Check that supabase.js loads before calendar.js."));
        return;
      }

      state.db.auth.getUser().then(({ data, error }) => {
        if (error) {
          finish(error);
          return;
        }
        if (!data || !data.user || !data.user.id) {
          finish(new Error("Your session could not be verified. Please sign in again."));
          return;
        }
        window.lifeTrackUser = data.user;
        finish(null, data.user);
      }).catch(finish);
    });
  }

  async function loadSubscription() {
    const { data, error } = await state.db
      .from(CONFIG.subscriptionsTable)
      .select("id,user_id,plan,status,starts_at,ends_at,created_at")
      .eq("user_id", state.user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) throw new Error(`Subscription check failed: ${error.message}`);

    const now = Date.now();
    const subscription = safeArray(data).find(item => {
      const level = PLAN_LEVEL[item.plan];
      const starts = item.starts_at ? new Date(item.starts_at).getTime() : 0;
      const ends = item.ends_at ? new Date(item.ends_at).getTime() : Infinity;
      return !!level && starts <= now && ends > now;
    });

    if (!subscription) {
      throw new Error("No active subscription was found for this account. Check your subscription or contact support.");
    }

    state.subscription = subscription;
    state.plan = subscription.plan;
  }

  function hasPlan(requiredPlan) {
    return !!state.plan &&
      (PLAN_LEVEL[state.plan] || 0) >= (PLAN_LEVEL[requiredPlan] || 99);
  }

  function requirePlan(requiredPlan, featureName) {
    if (hasPlan(requiredPlan)) return true;

    setText("feature-dialog-tier", "PLAN ACCESS");
    setText("feature-dialog-title", `${featureName || "This feature"} is locked`);
    setText("feature-dialog-copy",
      `Your current subscription does not include this feature. Upgrade to ${PLAN_NAMES[requiredPlan] || requiredPlan} to use it.`);
    setText("dialog-current-plan", PLAN_NAMES[state.plan] || "Unknown");
    setText("dialog-required-plan", PLAN_NAMES[requiredPlan] || requiredPlan);

    const dialog = $("feature-dialog");
    if (dialog && !dialog.open) dialog.showModal();
    return false;
  }

  function applyAccountDetails() {
    const metadata = state.user.user_metadata || {};
    const displayName = metadata.full_name || metadata.name ||
      (state.user.email || "").split("@")[0] || "LifeTrack User";
    const initial = displayName.trim().charAt(0).toUpperCase() || "U";

    setText("sidebar-user-name", displayName);
    setText("sidebar-user-plan", PLAN_NAMES[state.plan]);
    setText("subscription-plan", PLAN_NAMES[state.plan]);
    setText("profile-avatar", initial);
    setText("topbar-avatar", initial);
    setText("plan-status", "ACTIVE");

    setText("subscription-expiry", state.subscription.ends_at
      ? `Expires ${formatDate(parseDate(state.subscription.ends_at), { day: "numeric", month: "short", year: "numeric" })}`
      : "Active subscription");

    const planStatus = $("calendar-current-plan");
    if (planStatus) {
      planStatus.innerHTML =
        '<span class="current-plan-dot"></span><span>' +
        escapeHTML(PLAN_NAMES[state.plan]) + " subscription active</span>";
    }

    $$("[data-required-plan]").forEach(element => {
      const declared = element.dataset.requiredPlan;
      const required = declared === "premium" ? "pro" : declared;
      const allowed = hasPlan(required);
      element.classList.toggle("is-locked", !allowed);
      if (element.matches("button, input, select, textarea")) {
        element.disabled = !allowed;
      }
      element.setAttribute("aria-disabled", String(!allowed));
    });
  }

  function updateTodayCard() {
    const today = new Date();
    setText("today-weekday", formatDate(today, { weekday: "long" }).toUpperCase());
    setText("today-date", formatDate(today, { day: "numeric", month: "short", year: "numeric" }));
    setText("today-zone", Intl.DateTimeFormat().resolvedOptions().timeZone || "Local device time");
  }

  async function loadEvents() {
    const year = state.currentDate.getFullYear();
    const start = new Date(year, 0, 1).toISOString();
    const end = new Date(year + 1, 0, 1).toISOString();

    const { data, error } = await state.db
      .from(CONFIG.eventsTable)
      .select("*")
      .eq("user_id", state.user.id)
      .gte("starts_at", start)
      .lt("starts_at", end)
      .order("starts_at", { ascending: true });

    if (error) throw new Error(`Calendar events could not be loaded: ${error.message}`);
    state.events = safeArray(data);
  }

  async function loadTasks() {
    const year = state.currentDate.getFullYear();
    const start = `${year}-01-01`;
    const end = `${year + 1}-01-01`;

    const { data, error } = await state.db
      .from(CONFIG.tasksTable)
      .select("*")
      .eq("user_id", state.user.id)
      .gte("task_date", start)
      .lt("task_date", end)
      .order("task_date", { ascending: true });

    if (error) {
      console.warn("[LifeTrack Calendar] Task deadlines are unavailable:", error.message);
      state.tasks = [];
      return;
    }
    state.tasks = safeArray(data);
  }

  function getEventDate(event) {
    return parseDate(event && event.starts_at);
  }

  function getTaskDateTime(task) {
    const date = parseLocalDate(task && task.task_date);
    if (!date) return null;

    if (task.due_time) {
      const parts = String(task.due_time).split(":").map(Number);
      if (Number.isInteger(parts[0]) && Number.isInteger(parts[1])) {
        date.setHours(parts[0], parts[1], 0, 0);
        return date;
      }
    }
    date.setHours(23, 59, 0, 0);
    return date;
  }

  function isCompleted(task) {
    return ["completed", "done"].includes(String(task.status || "").toLowerCase());
  }

  function getAllItems() {
    const events = safeArray(state.events).map(event => ({
      ...event,
      itemType: "event",
      displayDate: getEventDate(event)
    }));
    const tasks = safeArray(state.tasks).map(task => ({
      ...task,
      itemType: "task",
      displayDate: getTaskDateTime(task)
    }));
    return events.concat(tasks).filter(item => item.displayDate instanceof Date &&
      !Number.isNaN(item.displayDate.getTime()));
  }

  function getFilteredItems() {
    return getAllItems().filter(item => {
      if (state.hideCompleted && item.itemType === "task" && isCompleted(item)) return false;
      if (state.source !== "all" && item.itemType !== state.source) return false;
      if (state.category !== "all" &&
          String(item.category || "").toLowerCase() !== state.category) return false;

      if (state.search) {
        const searchable = [
          item.title, item.description, item.category, item.location
        ].join(" ").toLowerCase();
        if (!searchable.includes(state.search)) return false;
      }
      return true;
    });
  }

  function getItemsForDate(date) {
    return getFilteredItems()
      .filter(item => sameDate(item.displayDate, date))
      .sort((a, b) => a.displayDate - b.displayDate);
  }

  function renderItem(item) {
    const type = item.itemType === "task" ? "task" : "event";
    const editable = type === "event"
      ? ` data-edit-event="${escapeHTML(item.id)}"`
      : "";
    const time = formatDate(item.displayDate, { hour: "numeric", minute: "2-digit" });

    return `<article class="calendar-agenda-item ${type}"${editable}>
      <div class="calendar-agenda-time">${escapeHTML(time)}</div>
      <div class="calendar-agenda-copy">
        <strong>${escapeHTML(item.title || "Untitled")}</strong>
        <small>${escapeHTML(type === "task" ? "Task deadline" : (item.category || "Event"))}</small>
      </div>
    </article>`;
  }

  function renderMonth() {
    const host = $("calendar-month-grid");
    if (!host) return;

    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = new Date(year, month, 1 - first.getDay());
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    let html = weekdays.map(day =>
      `<div class="calendar-weekday">${day}</div>`).join("");

    for (let index = 0; index < 42; index++) {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const items = getItemsForDate(date);
      const classes = [
        "calendar-day-cell",
        date.getMonth() !== month ? "other-month" : "",
        sameDate(date, new Date()) ? "today" : "",
        sameDate(date, state.selectedDate) ? "selected" : ""
      ].filter(Boolean).join(" ");

      const chips = items.slice(0, 3).map(item =>
        `<span class="calendar-event-chip ${item.itemType}">${escapeHTML(item.title || "Untitled")}</span>`
      ).join("");

      html += `<button type="button" class="${classes}" data-select-date="${dateKey(date)}">
        <span class="calendar-day-number">${date.getDate()}</span>
        <span class="calendar-day-items">${chips}</span>
        ${items.length > 3 ? `<small>+${items.length - 3} more</small>` : ""}
      </button>`;
    }
    host.innerHTML = html;
  }

  function renderWeek() {
    const host = $("calendar-week-grid");
    if (!host) return;

    const start = new Date(state.selectedDate);
    start.setDate(start.getDate() - start.getDay());
    let html = "";

    for (let index = 0; index < 7; index++) {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const items = getItemsForDate(date);

      html += `<section class="calendar-week-column">
        <button type="button" class="calendar-week-day" data-select-date="${dateKey(date)}">
          <span>${escapeHTML(formatDate(date, { weekday: "short" }))}</span>
          <strong>${date.getDate()}</strong>
        </button>
        <div class="calendar-week-items">
          ${items.length ? items.map(renderItem).join("") :
            '<p class="calendar-empty-state compact">No items</p>'}
        </div>
      </section>`;
    }
    host.innerHTML = html;
  }

  function renderDay() {
    const host = $("calendar-day-grid");
    if (!host) return;

    const items = getItemsForDate(state.selectedDate);
    host.innerHTML = `<h3>${escapeHTML(formatDate(state.selectedDate, { dateStyle: "full" }))}</h3>` +
      (items.length ? items.map(renderItem).join("") :
        '<div class="calendar-empty-state">Nothing scheduled for this day.</div>');
  }

  function renderAgenda() {
    const host = $("calendar-agenda-list");
    if (!host) return;

    const items = getFilteredItems().filter(item =>
      item.displayDate.getFullYear() === state.currentDate.getFullYear() &&
      item.displayDate.getMonth() === state.currentDate.getMonth()
    ).sort((a, b) => a.displayDate - b.displayDate);

    host.innerHTML = items.length ? items.map(item =>
      `<div class="calendar-agenda-row">
        <time>${escapeHTML(formatDate(item.displayDate, {
          weekday: "short", day: "numeric", month: "short"
        }))}</time>
        ${renderItem(item)}
      </div>`).join("") :
      '<div class="calendar-empty-state">No events or task deadlines in this period.</div>';
  }

  function renderSelectedDay() {
    const host = $("selected-day-events");
    if (!host) return;

    const items = getItemsForDate(state.selectedDate);
    setText("selected-day-heading", formatDate(state.selectedDate, {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    }));

    host.innerHTML = items.length ? items.map(renderItem).join("") :
      '<div class="calendar-empty-state"><h3>No events scheduled</h3><p>This day is currently clear.</p></div>';
  }

  function renderUpcomingEvents() {
    const host = $("upcoming-events");
    if (!host) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const items = getFilteredItems().filter(item => item.displayDate >= today)
      .sort((a, b) => a.displayDate - b.displayDate).slice(0, 7);

    host.innerHTML = items.length ? items.map(item =>
      `<article class="upcoming-event-item">
        <div class="upcoming-event-date">
          <strong>${item.displayDate.getDate()}</strong>
          <span>${escapeHTML(formatDate(item.displayDate, { month: "short" }))}</span>
        </div>
        <div class="upcoming-event-details">
          <h4>${escapeHTML(item.title || "Untitled")}</h4>
          <p>${item.itemType === "task" ? "Task deadline" : "Event"} ·
            ${escapeHTML(formatDate(item.displayDate, { hour: "numeric", minute: "2-digit" }))}</p>
        </div>
      </article>`).join("") :
      '<div class="calendar-empty-state compact">No upcoming commitments.</div>';

    setText("upcoming-count", `${items.length} ITEMS`);
  }

  function countConflicts(events) {
    const sorted = safeArray(events).map(event => ({
      start: parseDate(event.starts_at),
      end: parseDate(event.ends_at)
    })).filter(item => item.start && item.end)
      .sort((a, b) => a.start - b.start);

    let conflicts = 0;
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length && sorted[j].start < sorted[i].end; j++) {
        if (sorted[j].end > sorted[i].start) conflicts++;
      }
    }
    return conflicts;
  }

  function renderMetrics() {
    const now = new Date();
    const events = safeArray(state.events);
    const tasks = safeArray(state.tasks);

    const monthEvents = events.filter(event => {
      const date = getEventDate(event);
      return date && date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear();
    });

    const monthTasks = tasks.filter(task => {
      const date = parseLocalDate(task.task_date);
      return date && date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear();
    });

    const minutes = monthEvents.reduce((total, event) => {
      const start = parseDate(event.starts_at);
      const end = parseDate(event.ends_at);
      return start && end && end > start ? total + (end - start) / 60000 : total;
    }, 0);

    setText("stat-month-events", monthEvents.length);
    setText("stat-task-count", monthTasks.length);
    setText("stat-hours", (minutes / 60).toFixed(1));
    setText("stat-conflicts", hasPlan("pro") ? countConflicts(monthEvents) : "Premium");

    const busyDays = new Set(monthEvents.map(event => {
      const date = getEventDate(event);
      return date ? dateKey(date) : null;
    }).filter(Boolean)).size;

    setText("insight-busy-days", busyDays);
    setText("insight-conflicts", countConflicts(monthEvents));
    setText("insight-period-label", formatDate(now, { month: "long", year: "numeric" }));

    const dailyHours = now.getDate() ? (minutes / 60 / now.getDate()) : 0;
    setText("insight-daily-hours", `${dailyHours.toFixed(1)} hrs`);

    const available = Math.max(0, (now.getDate() * 24) - (minutes / 60));
    setText("insight-free-hours", `${available.toFixed(1)} hrs`);

    const observations = $("scheduling-observations");
    if (observations) {
      observations.innerHTML = monthEvents.length
        ? `<p>You have ${monthEvents.length} scheduled event(s) this month and ${countConflicts(monthEvents)} detected overlap(s).</p>`
        : "<p>No events have been scheduled this month yet.</p>";
    }
  }

  function renderPremiumSummaries() {
    const blocks = safeArray(state.events).filter(event => event.is_time_block);
    const reminders = safeArray(state.events).filter(event =>
      event.reminder_minutes !== null && event.reminder_minutes !== undefined
    );

    const blockHost = $("time-block-summary");
    if (blockHost) {
      blockHost.innerHTML = blocks.length ? blocks.slice(0, 5).map(event =>
        `<p>${escapeHTML(event.title)} · ${escapeHTML(formatDate(getEventDate(event), { dateStyle: "medium" }))}</p>`
      ).join("") : '<div class="calendar-empty-state compact">No saved time blocks.</div>';
    }

    const reminderHost = $("reminder-summary");
    if (reminderHost) {
      reminderHost.innerHTML = reminders.length ? reminders.slice(0, 5).map(event =>
        `<p>${escapeHTML(event.title)} · ${event.reminder_minutes} min before</p>`
      ).join("") : '<div class="calendar-empty-state compact">No event reminders saved.</div>';
    }
  }

  function renderCalendar() {
    const viewName = state.view.charAt(0).toUpperCase() + state.view.slice(1);
    setText("calendar-heading", `${viewName} schedule`);

    let period = formatDate(state.currentDate, { month: "long", year: "numeric" });
    if (state.view === "day") {
      period = formatDate(state.selectedDate, { dateStyle: "full" });
    } else if (state.view === "week") {
      const start = new Date(state.selectedDate);
      start.setDate(start.getDate() - start.getDay());
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      period = `${formatDate(start, { day: "numeric", month: "short" })} – ${formatDate(end, {
        day: "numeric", month: "short", year: "numeric"
      })}`;
    }
    setText("calendar-period-label", period);

    $$("[data-view-panel]").forEach(panel => {
      panel.hidden = panel.dataset.viewPanel !== state.view;
    });

    $$("[data-calendar-view]").forEach(button => {
      const active = button.dataset.calendarView === state.view;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    if (state.view === "month") renderMonth();
    if (state.view === "week") renderWeek();
    if (state.view === "day") renderDay();
    if (state.view === "agenda") renderAgenda();

    renderSelectedDay();
    renderUpcomingEvents();
    renderMetrics();

    if (hasPlan("pro")) renderPremiumSummaries();
  }

  function setView(view) {
    if (!["month", "week", "day", "agenda"].includes(view)) return;
    if ((view === "week" || view === "day") &&
        !requirePlan("advanced", `${view.charAt(0).toUpperCase() + view.slice(1)} view`)) return;
    state.view = view;
    renderCalendar();
  }

  function navigatePeriod(direction) {
    if (state.view === "day") {
      state.selectedDate.setDate(state.selectedDate.getDate() + direction);
    } else if (state.view === "week") {
      state.selectedDate.setDate(state.selectedDate.getDate() + (direction * 7));
    } else {
      state.currentDate.setMonth(state.currentDate.getMonth() + direction);
      state.selectedDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth(), 1);
    }

    if (state.view === "day" || state.view === "week") {
      state.currentDate = new Date(state.selectedDate);
    }
    renderCalendar();
  }

  function selectDate(value) {
    const date = parseLocalDate(value);
    if (!date) return;
    state.selectedDate = date;
    if (state.view !== "month") state.currentDate = new Date(date);
    renderCalendar();
  }

  function openDialog(id) {
    const dialog = $(id);
    if (dialog && !dialog.open) dialog.showModal();
  }

  function closeDialog(id) {
    const dialog = $(id);
    if (dialog && dialog.open) dialog.close();
  }

  function resetEventForm() {
    const form = $("event-form");
    if (form) form.reset();

    state.editingId = null;
    setText("event-dialog-title", "Create an event");
    setText("save-event", "Save event");
    setText("event-form-feedback", "");

    if ($("event-date")) $("event-date").value = dateKey(state.selectedDate);
    if ($("event-start-time")) $("event-start-time").value = "09:00";
    if ($("event-end-time")) $("event-end-time").value = "10:00";
    if ($("event-id")) $("event-id").value = "";
  }

  function openEventForm(eventRecord) {
    resetEventForm();

    if (eventRecord) {
      state.editingId = eventRecord.id;
      setText("event-dialog-title", "Edit event");
      setText("save-event", "Update event");

      const start = parseDate(eventRecord.starts_at);
      const end = parseDate(eventRecord.ends_at);

      $("event-id").value = eventRecord.id || "";
      $("event-title").value = eventRecord.title || "";
      $("event-date").value = start ? dateKey(start) : dateKey(state.selectedDate);
      $("event-start-time").value = start ? `${pad(start.getHours())}:${pad(start.getMinutes())}` : "";
      $("event-end-time").value = end ? `${pad(end.getHours())}:${pad(end.getMinutes())}` : "";
      $("event-category").value = eventRecord.category || "personal";
      $("event-location").value = eventRecord.location || "";
      $("event-description").value = eventRecord.description || "";
    }

    openDialog("event-dialog");
  }

  function buildDateTime(dateValue, timeValue) {
    const date = parseLocalDate(dateValue);
    if (!date) return null;

    if (timeValue) {
      const parts = timeValue.split(":").map(Number);
      if (parts.length !== 2 || parts.some(number => !Number.isInteger(number))) return null;
      date.setHours(parts[0], parts[1], 0, 0);
    }
    return date;
  }

  async function saveEvent(event) {
    event.preventDefault();

    const form = $("event-form");
    if (!form || !form.reportValidity()) return;

    const start = buildDateTime($("event-date").value, $("event-start-time").value);
    const end = buildDateTime($("event-date").value, $("event-end-time").value);

    if (!start || !end || end <= start) {
      setText("event-form-feedback", "The end time must be later than the start time.");
      return;
    }

    const payload = {
      user_id: state.user.id,
      title: $("event-title").value.trim(),
      description: $("event-description").value.trim() || null,
      category: $("event-category").value || "personal",
      color: "violet",
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      all_day: false,
      location: $("event-location").value.trim() || null,
      recurrence_frequency: "none",
      recurrence_until: null,
      reminder_minutes: null,
      is_time_block: false
    };

    const button = $("save-event");
    button.disabled = true;
    setText("save-event", state.editingId ? "Updating..." : "Saving...");

    try {
      let result;
      if (state.editingId) {
        result = await state.db.from(CONFIG.eventsTable)
          .update(payload)
          .eq("id", state.editingId)
          .eq("user_id", state.user.id)
          .select()
          .single();
      } else {
        result = await state.db.from(CONFIG.eventsTable)
          .insert(payload)
          .select()
          .single();
      }

      if (result.error) throw result.error;

      const wasEditing = !!state.editingId;
      state.editingId = null;
      closeDialog("event-dialog");
      await refreshCalendarData();
      toast(wasEditing ? "Event updated." : "Event saved.");
    } catch (error) {
      setText("event-form-feedback", error.message || "The event could not be saved.");
    } finally {
      button.disabled = false;
      setText("save-event", state.editingId ? "Update event" : "Save event");
    }
  }

  async function deleteEvent(id) {
    if (!id || !window.confirm("Delete this event permanently?")) return;

    const { error } = await state.db.from(CONFIG.eventsTable)
      .delete()
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (error) {
      toast(error.message, "error");
      return;
    }

    closeDialog("event-dialog");
    await refreshCalendarData();
    toast("Event deleted.");
  }

  async function saveTimeBlock(event) {
    event.preventDefault();
    if (!requirePlan("pro", "Time blocking")) return;

    const form = $("time-block-form");
    if (!form || !form.reportValidity()) return;

    const start = buildDateTime($("time-block-date").value, $("time-block-start").value);
    const end = buildDateTime($("time-block-date").value, $("time-block-end").value);

    if (!start || !end || end <= start) {
      setText("time-block-feedback", "End time must be later than start time.");
      return;
    }

    const payload = {
      user_id: state.user.id,
      title: $("time-block-title-input").value.trim(),
      description: null,
      category: "other",
      color: "violet",
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      all_day: false,
      location: null,
      recurrence_frequency: "none",
      recurrence_until: null,
      reminder_minutes: null,
      is_time_block: true
    };

    const button = form.querySelector('[type="submit"]');
    if (button) button.disabled = true;

    try {
      const { error } = await state.db.from(CONFIG.eventsTable).insert(payload);
      if (error) throw error;
      closeDialog("time-block-dialog");
      await refreshCalendarData();
      toast("Time block saved.");
    } catch (error) {
      setText("time-block-feedback", error.message || "Time block could not be saved.");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function exportCalendar() {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//LifeTrack//Calendar//EN"
    ];

    const clean = value => String(value || "").replace(/\\/g, "\\\\")
      .replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
    const stamp = date => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

    safeArray(state.events).forEach(event => {
      const start = parseDate(event.starts_at);
      const end = parseDate(event.ends_at);
      if (!start || !end) return;

      lines.push(
        "BEGIN:VEVENT",
        `UID:${clean(event.id)}@lifetrack`,
        `DTSTAMP:${stamp(new Date())}`,
        `DTSTART:${stamp(start)}`,
        `DTEND:${stamp(end)}`,
        `SUMMARY:${clean(event.title)}`,
        `DESCRIPTION:${clean(event.description)}`,
        "END:VEVENT"
      );
    });

    lines.push("END:VCALENDAR");

    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lifetrack-calendar-${dateKey(new Date())}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    $("calendar-prev")?.addEventListener("click", () => navigatePeriod(-1));
    $("calendar-next")?.addEventListener("click", () => navigatePeriod(1));

    $("today-button")?.addEventListener("click", () => {
      state.currentDate = new Date();
      state.selectedDate = new Date();
      renderCalendar();
    });

    $("add-event-top")?.addEventListener("click", () => openEventForm());
    $("add-event-selected")?.addEventListener("click", () => openEventForm());
    $("event-form")?.addEventListener("submit", saveEvent);

    $("cancel-event")?.addEventListener("click", () => closeDialog("event-dialog"));
    $("close-event-dialog")?.addEventListener("click", () => closeDialog("event-dialog"));

    $("add-time-block")?.addEventListener("click", () => {
      if (!requirePlan("pro", "Time blocking")) return;
      $("time-block-form")?.reset();
      $("time-block-date").value = dateKey(state.selectedDate);
      $("time-block-start").value = "09:00";
      $("time-block-end").value = "10:00";
      setText("time-block-feedback", "");
      openDialog("time-block-dialog");
    });

    $("time-block-form")?.addEventListener("submit", saveTimeBlock);
    $("cancel-time-block")?.addEventListener("click", () => closeDialog("time-block-dialog"));
    $("close-time-block-dialog")?.addEventListener("click", () => closeDialog("time-block-dialog"));

    $("close-feature-dialog")?.addEventListener("click", () => closeDialog("feature-dialog"));
    $("dismiss-feature-dialog")?.addEventListener("click", () => closeDialog("feature-dialog"));

    $("print-calendar")?.addEventListener("click", () => window.print());
    $("export-calendar")?.addEventListener("click", exportCalendar);

    $$("[data-calendar-view]").forEach(button => {
      button.addEventListener("click", () => setView(button.dataset.calendarView));
    });

    ["calendar-month-grid", "calendar-week-grid", "calendar-day-grid"].forEach(id => {
      $(id)?.addEventListener("click", event => {
        const target = event.target.closest("[data-select-date]");
        if (target) selectDate(target.dataset.selectDate);
      });
    });

    ["calendar-agenda-list", "selected-day-events", "upcoming-events"].forEach(id => {
      $(id)?.addEventListener("click", event => {
        const target = event.target.closest("[data-edit-event]");
        if (!target) return;
        const record = state.events.find(item => String(item.id) === target.dataset.editEvent);
        if (record) openEventForm(record);
      });
    });

    $("calendar-search")?.addEventListener("input", event => {
      if (!requirePlan("advanced", "Calendar search")) {
        event.target.value = "";
        return;
      }
      state.search = event.target.value.trim().toLowerCase();
      renderCalendar();
    });

    $("filter-category")?.addEventListener("change", event => {
      state.category = event.target.value;
      renderCalendar();
    });

    $("filter-source")?.addEventListener("change", event => {
      state.source = event.target.value === "events" ? "event" :
        event.target.value === "tasks" ? "task" : "all";
      renderCalendar();
    });

    $("hide-completed")?.addEventListener("change", event => {
      state.hideCompleted = event.target.checked;
      renderCalendar();
    });

    $("calendar-theme-toggle")?.addEventListener("click", () => {
      document.body.classList.toggle("dark-mode");
      document.documentElement.classList.toggle("dark-mode");
    });

    $("menu-toggle")?.addEventListener("click", () => {
      const sidebar = $("sidebar");
      const overlay = $("sidebar-overlay");
      sidebar?.classList.toggle("open");
      overlay?.classList.toggle("active");
      const button = $("menu-toggle");
      if (button) button.setAttribute("aria-expanded", String(sidebar?.classList.contains("open")));
    });

    $("sidebar-overlay")?.addEventListener("click", () => {
      $("sidebar")?.classList.remove("open");
      $("sidebar-overlay")?.classList.remove("active");
      $("menu-toggle")?.setAttribute("aria-expanded", "false");
    });

    $("logout-button")?.addEventListener("click", async () => {
      const button = $("logout-button");
      if (button) button.disabled = true;
      const { error } = await state.db.auth.signOut();
      if (error) {
        if (button) button.disabled = false;
        toast(error.message, "error");
        return;
      }
      window.location.href = "auth.html";
    });

    $("manage-reminders")?.addEventListener("click", () => {
      toast("Reminder scheduling is not yet available in this page. Saved reminder settings will be added in the next Calendar update.", "warning");
    });
  }

  async function refreshCalendarData() {
    clearAlert();
    await Promise.all([loadEvents(), loadTasks()]);
    renderCalendar();
    renderPremiumSummaries();
    setText("connection-label", "Synced");
    $("sync-dot")?.classList.remove("is-error");
  }

  async function startCalendar() {
    if (state.starting || state.started) return;
    state.starting = true;
    setLoading(true, "Securing your account and preparing Calendar...");

    try {
      state.db = window.lifeTrackSupabase;
      if (!state.db) {
        throw new Error("Supabase client is missing. Check supabase.js.");
      }

      setLoading(true, "Verifying your LifeTrack account...");
      state.user = await waitForAuthentication();

      setLoading(true, "Checking your active subscription...");
      await withTimeout(
        loadSubscription(),
        15000,
        "Subscription verification is taking too long. Check your connection and try again."
      );

      applyAccountDetails();
      updateTodayCard();
      bindEvents();

      setLoading(true, "Loading your calendar events and tasks...");
      await withTimeout(
        refreshCalendarData(),
        20000,
        "Calendar data is taking too long to load. Check your connection and refresh the page."
      );

      state.started = true;
      clearAlert();
      setLoading(false);
    } catch (error) {
      console.error("[LifeTrack Calendar] Startup failed:", error);
      showAlert(error && error.message
        ? error.message
        : "Calendar could not be started. Refresh the page and try again.");
    } finally {
      state.starting = false;
    }
  }

  function initialize() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", startCalendar, { once: true });
    } else {
      startCalendar();
    }

    document.addEventListener("lifetrack:ready", () => {
      if (!state.started) startCalendar();
    });
  }

  initialize();
})();
