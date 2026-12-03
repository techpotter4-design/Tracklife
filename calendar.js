
/* =========================================================
   LIFETRACK CALENDAR
   PART 1 OF 3
   Foundation, authentication and subscription control
   ========================================================= */

(function () {
  "use strict";

  /* =======================================================
     1. CONFIGURATION
     ======================================================= */

  const CONFIG = {
    EVENTS_TABLE: "life_calendar_events",
    TASKS_TABLE: "lifetrack_tasks",
    SUBSCRIPTIONS_TABLE: "subscriptions",
    LOAD_TIMEOUT: 15000,
    MAX_EVENT_TITLE: 140,
    MAX_DESCRIPTION: 1800
  };

  const PLAN_LEVEL = {
    standard: 1,
    advanced: 2,
    pro: 3
  };

  const PLAN_NAMES = {
    standard: "Standard",
    advanced: "Advanced",
    pro: "Premium"
  };

  const FEATURE_RULES = {
    monthlyCalendar: "standard",
    eventManagement: "standard",
    basicAgenda: "standard",

    weeklyView: "advanced",
    dailyView: "advanced",
    search: "advanced",
    categories: "advanced",
    filters: "advanced",
    recurrence: "advanced",

    timeBlocking: "pro",
    reminders: "pro",
    advancedInsights: "pro"
  };

  /* =======================================================
     2. APPLICATION STATE
     ======================================================= */

  const state = {
    supabase: null,
    user: null,
    subscription: null,
    plan: null,

    events: [],
    tasks: [],

    currentDate: new Date(),
    selectedDate: new Date(),
    currentView: "month",

    editingEventId: null,
    loading: true,
    initialized: false,

    searchTerm: "",
    categoryFilter: "all",
    sourceFilter: "all",
    hideCompleted: false,

    chart: null
  };

  /* =======================================================
     3. DOM HELPERS
     ======================================================= */

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  function getElement(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    const element = getElement(id);

    if (element) {
      element.textContent = value ?? "";
    }
  }

  function showElement(element) {
    if (element) {
      element.hidden = false;
      element.style.display = "";
    }
  }

  function hideElement(element) {
    if (element) {
      element.hidden = true;
    }
  }

  /* =======================================================
     4. SAFE HTML AND DATE UTILITIES
     ======================================================= */

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[character]
    );
  }

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function parseDate(value) {
    if (!value) return null;

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  function sameDate(first, second) {
    if (!first || !second) return false;

    return (
      first.getFullYear() === second.getFullYear() &&
      first.getMonth() === second.getMonth() &&
      first.getDate() === second.getDate()
    );
  }

  function startOfDay(date) {
    const result = new Date(date);

    result.setHours(0, 0, 0, 0);

    return result;
  }

  function formatDate(date, options = {}) {
    if (!date) return "—";

    return new Intl.DateTimeFormat(
      undefined,
      options
    ).format(date);
  }

  function formatTime(value) {
    const date = parseDate(value);

    if (!date) return "";

    return formatDate(date, {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function getMonthName(date) {
    return formatDate(date, {
      month: "long",
      year: "numeric"
    });
  }

  function isValidDate(value) {
    return value instanceof Date &&
      !Number.isNaN(value.getTime());
  }

  /* =======================================================
     5. LOADING AND ERROR DISPLAY
     ======================================================= */

  function setLoading(isLoading, message) {
    state.loading = isLoading;

    const loader = getElement("calendar-loading");
    const shell = getElement("calendar-shell");

    if (loader) {
      if (message) {
        const messageElement = $(
          ".loading-text, .loader-text, p",
          loader
        );

        if (messageElement) {
          messageElement.textContent = message;
        }
      }

      loader.hidden = !isLoading;
    }

    if (shell) {
      shell.hidden = isLoading;
    }
  }

  function showAlert(message, type = "error") {
    const alert = getElement("calendar-alert");

    if (!alert) {
      console.error("[LifeTrack Calendar]", message);
      return;
    }

    alert.textContent = message;
    alert.className = `calendar-alert ${type}`;
    showElement(alert);
  }

  function clearAlert() {
    const alert = getElement("calendar-alert");

    if (!alert) return;

    alert.textContent = "";
    hideElement(alert);
  }

  function showToast(message, type = "success") {
    const toast =
      getElement("calendar-toast") ||
      $(".calendar-toast") ||
      getElement("toast");

    if (!toast) {
      console.info("[LifeTrack Calendar]", message);
      return;
    }

    toast.textContent = message;
    toast.dataset.type = type;

    showElement(toast);

    toast.classList.add("show");

    window.setTimeout(() => {
      toast.classList.remove("show");
      hideElement(toast);
    }, 3500);
  }

  function showFatalError(message) {
    setLoading(false);
    showAlert(message, "error");

    console.error("[LifeTrack Calendar]", message);
  }

  /* =======================================================
     6. WAIT FOR EXISTING LIFETRACK AUTHENTICATION
     ======================================================= */

  function waitForAuth() {
    return new Promise((resolve, reject) => {
      let finished = false;

      const timeout = window.setTimeout(() => {
        finish(
          new Error(
            "Authentication did not finish. Please reload the page."
          )
        );
      }, CONFIG.LOAD_TIMEOUT);

      function finish(error, user) {
        if (finished) return;

        finished = true;

        window.clearTimeout(timeout);

        document.removeEventListener(
          "lifetrack:ready",
          handleReady
        );

        if (error) {
          reject(error);
        } else {
          resolve(user);
        }
      }

      function handleReady(event) {
        const eventUser = event?.detail;

        const user =
          eventUser?.user ||
          eventUser ||
          window.lifeTrackUser;

        if (user?.id) {
          finish(null, user);
        }
      }

      document.addEventListener(
        "lifetrack:ready",
        handleReady
      );

      // Authentication may already have completed.
      if (window.lifeTrackUser?.id) {
        finish(null, window.lifeTrackUser);
        return;
      }

      // Fallback: verify the session using Supabase Auth.
      const client = window.lifeTrackSupabase;

      if (!client) {
        finish(
          new Error(
            "Supabase client was not found. Check supabase.js."
          )
        );
        return;
      }

      client.auth.getUser()
        .then(({ data, error }) => {
          if (error) {
            finish(error);
            return;
          }

          if (!data?.user?.id) {
            finish(
              new Error(
                "Your session has expired. Please log in again."
              )
            );
            return;
          }

          window.lifeTrackUser = data.user;

          finish(null, data.user);
        })
        .catch(error => finish(error));
    });
  }

  /* =======================================================
     7. SUBSCRIPTION VERIFICATION
     ======================================================= */

  async function loadSubscription(userId) {
    const { data, error } = await state.supabase
      .from(CONFIG.SUBSCRIPTIONS_TABLE)
      .select("id,user_id,plan,status,starts_at,ends_at")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) {
      throw new Error(
        "Could not verify your subscription: " + error.message
      );
    }

    const subscription = data?.[0];

    if (!subscription) {
      throw new Error(
        "No active LifeTrack subscription was found."
      );
    }

    const now = Date.now();

    const startsAt = subscription.starts_at
      ? new Date(subscription.starts_at).getTime()
      : null;

    const endsAt = subscription.ends_at
      ? new Date(subscription.ends_at).getTime()
      : null;

    if (startsAt && startsAt > now) {
      throw new Error(
        "Your subscription has not started yet."
      );
    }

    if (endsAt && endsAt <= now) {
      throw new Error(
        "Your subscription has expired."
      );
    }

    if (!PLAN_LEVEL[subscription.plan]) {
      throw new Error(
        "Your subscription plan is not recognized."
      );
    }

    state.subscription = subscription;
    state.plan = subscription.plan;

    return subscription;
  }

  /* =======================================================
     8. PLAN ACCESS CONTROL
     ======================================================= */

  function hasFeatureAccess(feature) {
    const requiredPlan = FEATURE_RULES[feature];

    if (!requiredPlan || !state.plan) {
      return false;
    }

    return (
      PLAN_LEVEL[state.plan] >=
      PLAN_LEVEL[requiredPlan]
    );
  }

  function requireFeature(feature, featureName) {
    if (hasFeatureAccess(feature)) {
      return true;
    }

    const requiredPlan = FEATURE_RULES[feature];
    const requiredName = PLAN_NAMES[requiredPlan];

    showFeatureMessage(
      featureName || feature,
      requiredName
    );

    return false;
  }

  function showFeatureMessage(featureName, planName) {
    const dialog = getElement("calendar-feature-dialog");

    if (dialog && typeof dialog.showModal === "function") {
      const title =
        $("[data-feature-title]", dialog) ||
        $("h2", dialog);

      const description =
        $("[data-feature-description]", dialog) ||
        $("p:not(.eyebrow)", dialog);

      if (title) {
        title.textContent = `${featureName} is locked`;
      }

      if (description) {
        description.textContent =
          `This feature requires the ${planName} plan. ` +
          "Upgrade your subscription to access it.";
      }

      if (!dialog.open) {
        dialog.showModal();
      }

      return;
    }

    showToast(
      `${featureName} requires the ${planName} plan.`,
      "warning"
    );
  }

  function applyPlanAccess() {
    // Lock or hide controls marked with a required plan.
    $$("[data-required-plan]").forEach(element => {
      const required = element.dataset.requiredPlan;

      const requiredCode =
        required === "premium" ? "pro" : required;

      const allowed =
        PLAN_LEVEL[state.plan] >=
        (PLAN_LEVEL[requiredCode] || 99);

      element.dataset.accessLocked = String(!allowed);

      if (element.matches("button, input, select, textarea")) {
        element.disabled = !allowed;
      }

      if (!allowed) {
        element.setAttribute("aria-disabled", "true");
      } else {
        element.removeAttribute("aria-disabled");
      }
    });

    // Display the verified plan in the page.
    const planName = PLAN_NAMES[state.plan] || "Unknown";

    setText("sidebar-user-plan", planName);
    setText("subscription-plan", planName);

    // Do not invent a subscription expiry date.
    if (state.subscription?.ends_at) {
      setText(
        "subscription-expiry",
        formatDate(
          parseDate(state.subscription.ends_at),
          {
            day: "numeric",
            month: "short",
            year: "numeric"
          }
        )
      );
    }
  }

  /* =======================================================
     9. INITIAL AUTHENTICATION SETUP
     ======================================================= */

  async function prepareApplication() {
    setLoading(true, "Securing your calendar...");

    state.supabase = window.lifeTrackSupabase;

    if (!state.supabase) {
      throw new Error(
        "LifeTrack Supabase connection is missing. " +
        "Check that supabase.js loads before calendar.js."
      );
    }

    state.user = await waitForAuth();

    if (!state.user?.id) {
      throw new Error(
        "A valid signed-in user could not be verified."
      );
    }

    await loadSubscription(state.user.id);

    applyPlanAccess();

    const displayName =
      state.user.user_metadata?.full_name ||
      state.user.user_metadata?.name ||
      state.user.email?.split("@")[0] ||
      "LifeTrack User";

    setText("sidebar-user-name", displayName);

    const avatar = getElement("profile-avatar");

    if (avatar) {
      avatar.textContent =
        displayName.trim().charAt(0).toUpperCase();
    }

    const topbarAvatar = getElement("topbar-avatar");

    if (topbarAvatar) {
      topbarAvatar.textContent =
        displayName.trim().charAt(0).toUpperCase();
    }

    clearAlert();

    return true;
  }

  /* =======================================================
     PART 2 CONTINUES:
     - Load calendar events and task deadlines
     - Month, week, day and agenda rendering
     - Calendar navigation
     - Search and category filters
     - Selected-day events
     ======================================================= */

/* =========================================================
   LIFETRACK CALENDAR
   PART 2 OF 3
   Database loading, calendar rendering and filtering
   ========================================================= */

/* =========================================================
   10. CALENDAR DATA RANGE
   ========================================================= */

function getCalendarRange() {
  const year = state.currentDate.getFullYear();

  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);

  return {
    start: start.toISOString(),
    end: end.toISOString()
  };
}

/* =========================================================
   11. LOAD EVENTS FROM SUPABASE
   ========================================================= */

async function loadEvents() {
  const { start, end } = getCalendarRange();

  const { data, error } = await state.supabase
    .from(CONFIG.EVENTS_TABLE)
    .select("*")
    .eq("user_id", state.user.id)
    .gte("starts_at", start)
    .lt("starts_at", end)
    .order("starts_at", { ascending: true });

  if (error) {
    throw new Error(
      "Could not load calendar events: " + error.message
    );
  }

  state.events = Array.isArray(data) ? data : [];

  return state.events;
}

/* =========================================================
   12. LOAD TASK DEADLINES
   ========================================================= */

async function loadTasks() {
  const year = state.currentDate.getFullYear();

  const start = `${year}-01-01`;
  const end = `${year + 1}-01-01`;

  const { data, error } = await state.supabase
    .from(CONFIG.TASKS_TABLE)
    .select("*")
    .eq("user_id", state.user.id)
    .gte("task_date", start)
    .lt("task_date", end)
    .order("task_date", { ascending: true });

  if (error) {
    // Tasks are supplementary to the calendar.
    // Do not silently pretend they loaded.
    state.tasks = [];

    console.error(
      "[LifeTrack Calendar] Task loading failed:",
      error.message
    );

    return [];
  }

  state.tasks = Array.isArray(data) ? data : [];

  return state.tasks;
}

/* =========================================================
   13. LOAD ALL CALENDAR DATA
   ========================================================= */

async function refreshCalendarData() {
  clearAlert();

  try {
    await Promise.all([
      loadEvents(),
      loadTasks()
    ]);

    renderCalendar();
    renderSelectedDay();
    renderUpcomingEvents();
    updateCalendarMetrics();

    return true;
  } catch (error) {
    console.error(error);

    showAlert(
      error.message || "Unable to load your calendar."
    );

    return false;
  }
}

/* =========================================================
   14. EVENT AND TASK HELPERS
   ========================================================= */

function getEventDate(event) {
  return parseDate(event.starts_at);
}

function getEventEnd(event) {
  return parseDate(event.ends_at);
}

function getTaskDate(task) {
  if (!task?.task_date) return null;

  const parts = task.task_date.split("-").map(Number);

  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return null;
  }

  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function isTaskCompleted(task) {
  return (
    String(task.status || "").toLowerCase() === "completed" ||
    String(task.status || "").toLowerCase() === "done"
  );
}

function getTaskDateTime(task) {
  const date = getTaskDate(task);

  if (!date) return null;

  if (task.due_time) {
    const [hours, minutes] = task.due_time
      .split(":")
      .map(Number);

    if (
      Number.isInteger(hours) &&
      Number.isInteger(minutes)
    ) {
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }

  date.setHours(23, 59, 0, 0);

  return date;
}

function getItemsForDate(date) {
  const events = state.events.filter(event => {
    const eventDate = getEventDate(event);

    return eventDate && sameDate(eventDate, date);
  });

  const tasks = state.tasks.filter(task => {
    const taskDate = getTaskDate(task);

    return taskDate && sameDate(taskDate, date);
  });

  return [
    ...events.map(event => ({
      ...event,
      itemType: "event",
      displayDate: getEventDate(event)
    })),

    ...tasks.map(task => ({
      ...task,
      itemType: "task",
      displayDate: getTaskDateTime(task)
    }))
  ].sort((a, b) => {
    const first = a.displayDate?.getTime() || 0;
    const second = b.displayDate?.getTime() || 0;

    return first - second;
  });
}

function getFilteredItems(items) {
  return items.filter(item => {
    if (
      state.hideCompleted &&
      item.itemType === "task" &&
      isTaskCompleted(item)
    ) {
      return false;
    }

    if (state.sourceFilter !== "all") {
      if (item.itemType !== state.sourceFilter) {
        return false;
      }
    }

    if (state.categoryFilter !== "all") {
      const category = String(
        item.category || ""
      ).toLowerCase();

      if (category !== state.categoryFilter.toLowerCase()) {
        return false;
      }
    }

    if (state.searchTerm) {
      if (!hasFeatureAccess("search")) {
        return false;
      }

      const searchText = [
        item.title,
        item.description,
        item.category,
        item.location
      ]
        .join(" ")
        .toLowerCase();

      if (!searchText.includes(state.searchTerm.toLowerCase())) {
        return false;
      }
    }

    return true;
  });
}

/* =========================================================
   15. CALENDAR ELEMENT TARGETS
   ========================================================= */

function getMonthGrid() {
  return (
    getElement("calendar-month-grid") ||
    getElement("calendar-grid") ||
    $(".calendar-month-grid")
  );
}

function getWeekGrid() {
  return (
    getElement("calendar-week-grid") ||
    $(".calendar-week-grid")
  );
}

function getDayGrid() {
  return (
    getElement("calendar-day-grid") ||
    $(".calendar-day-grid")
  );
}

function getAgendaList() {
  return (
    getElement("calendar-agenda-list") ||
    $(".calendar-agenda-list")
  );
}

function getSelectedDayContainer() {
  return (
    getElement("selected-day-events") ||
    $(".selected-day-events")
  );
}

function getViewContainer(view) {
  const selectors = {
    month: [
      "#calendar-month-view",
      ".calendar-month-view"
    ],
    week: [
      "#calendar-week-view",
      ".calendar-week-view"
    ],
    day: [
      "#calendar-day-view",
      ".calendar-day-view"
    ],
    agenda: [
      "#calendar-agenda-view",
      ".calendar-agenda-view"
    ]
  };

  for (const selector of selectors[view] || []) {
    const element = $(selector);

    if (element) return element;
  }

  return null;
}

/* =========================================================
   16. UPDATE CALENDAR TITLE
   ========================================================= */

function updateCalendarTitle() {
  const title =
    getElement("calendar-period-title") ||
    getElement("calendar-current-period") ||
    $(".calendar-period-title");

  if (!title) return;

  if (state.currentView === "month") {
    title.textContent = getMonthName(state.currentDate);
    return;
  }

  if (state.currentView === "day") {
    title.textContent = formatDate(state.selectedDate, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

    return;
  }

  if (state.currentView === "week") {
    const start = getWeekStart(state.currentDate);
    const end = new Date(start);

    end.setDate(end.getDate() + 6);

    title.textContent =
      `${formatDate(start, { day: "numeric", month: "short" })}` +
      ` – ${formatDate(end, {
        day: "numeric",
        month: "short",
        year: "numeric"
      })}`;

    return;
  }

  title.textContent = "Agenda";
}

function getWeekStart(date) {
  const start = startOfDay(date);

  const day = start.getDay();

  start.setDate(start.getDate() - day);

  return start;
}

/* =========================================================
   17. MONTH VIEW RENDERING
   ========================================================= */

function renderMonthView() {
  const grid = getMonthGrid();

  if (!grid) {
    console.warn(
      "[LifeTrack Calendar] Month grid element not found."
    );

    return;
  }

  const year = state.currentDate.getFullYear();
  const month = state.currentDate.getMonth();

  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);

  start.setDate(1 - firstDay.getDay());

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  let html = weekdays.map(day => `
    <div class="calendar-weekday">${day}</div>
  `).join("");

  for (let index = 0; index < 42; index++) {
    const date = new Date(start);

    date.setDate(start.getDate() + index);

    const isCurrentMonth = date.getMonth() === month;
    const isToday = sameDate(date, new Date());
    const isSelected = sameDate(date, state.selectedDate);

    const classes = [
      "calendar-day-cell",
      isCurrentMonth ? "" : "other-month",
      isToday ? "today" : "",
      isSelected ? "selected" : ""
    ].filter(Boolean).join(" ");

    const items = getFilteredItems(
      getItemsForDate(date)
    );

    const chips = items.slice(0, 3).map(item => {
      const typeClass =
        item.itemType === "task" ? "task" :
        item.is_time_block ? "time-block" : "";

      const time = item.all_day
        ? ""
        : item.displayDate
          ? formatTime(item.displayDate) + " "
          : "";

      return `
        <button
          type="button"
          class="calendar-event-chip ${typeClass}"
          data-calendar-item="${escapeHTML(item.id)}"
          data-item-type="${item.itemType}"
          title="${escapeHTML(item.title)}"
        >
          ${escapeHTML(time + item.title)}
        </button>
      `;
    }).join("");

    const more = items.length > 3
      ? `<span class="calendar-more-events">+${items.length - 3} more</span>`
      : "";

    html += `
      <div
        class="${classes}"
        data-calendar-date="${localDateKey(date)}"
        role="button"
        tabindex="0"
        aria-label="${escapeHTML(
          formatDate(date, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
          })
        )}"
      >
        <span class="calendar-day-number">
          ${date.getDate()}
        </span>

        ${chips}
        ${more}
      </div>
    `;
  }

  grid.innerHTML = html;
}

/* =========================================================
   18. WEEK VIEW RENDERING
   ========================================================= */

function renderWeekView() {
  const grid = getWeekGrid();

  if (!grid) return;

  const start = getWeekStart(state.currentDate);

  let html = `
    <div class="week-time-label"></div>
  `;

  for (let day = 0; day < 7; day++) {
    const date = new Date(start);

    date.setDate(start.getDate() + day);

    html += `
      <div class="week-day-heading">
        ${formatDate(date, { weekday: "short" })}
        <br>
        ${date.getDate()}
      </div>
    `;
  }

  for (let hour = 0; hour < 24; hour++) {
    html += `
      <div class="week-time-label">
        ${String(hour).padStart(2, "0")}:00
      </div>
    `;

    for (let day = 0; day < 7; day++) {
      const date = new Date(start);

      date.setDate(start.getDate() + day);

      const items = getFilteredItems(
        getItemsForDate(date)
      ).filter(item => {
        if (!item.displayDate) return false;

        return item.displayDate.getHours() === hour;
      });

      const entries = items.map(item => `
        <button
          type="button"
          class="calendar-event-chip ${
            item.itemType === "task" ? "task" : ""
          }"
          data-calendar-item="${escapeHTML(item.id)}"
          data-item-type="${item.itemType}"
        >
          ${escapeHTML(item.title)}
        </button>
      `).join("");

      html += `
        <div
          class="week-time-cell"
          data-calendar-date="${localDateKey(date)}"
          data-calendar-hour="${hour}"
        >
          ${entries}
        </div>
      `;
    }
  }

  grid.innerHTML = html;
}

/* =========================================================
   19. DAY VIEW RENDERING
   ========================================================= */

function renderDayView() {
  const grid = getDayGrid();

  if (!grid) return;

  const date = state.selectedDate;

  const items = getFilteredItems(
    getItemsForDate(date)
  );

  let html = "";

  for (let hour = 0; hour < 24; hour++) {
    const hourItems = items.filter(item => {
      if (!item.displayDate) return false;

      return item.displayDate.getHours() === hour;
    });

    const entries = hourItems.map(item => `
      <button
        type="button"
        class="day-event"
        data-calendar-item="${escapeHTML(item.id)}"
        data-item-type="${item.itemType}"
      >
        <strong>${escapeHTML(item.title)}</strong>
        <span>${escapeHTML(
          item.displayDate
            ? formatTime(item.displayDate)
            : ""
        )}</span>
      </button>
    `).join("");

    html += `
      <div class="day-time-row">
        <div class="day-time-label">
          ${String(hour).padStart(2, "0")}:00
        </div>

        <div
          class="day-time-content"
          data-calendar-date="${localDateKey(date)}"
          data-calendar-hour="${hour}"
        >
          ${entries}
        </div>
      </div>
    `;
  }

  grid.innerHTML = html;
}

/* =========================================================
   20. AGENDA VIEW RENDERING
   ========================================================= */

function renderAgendaView() {
  const list = getAgendaList();

  if (!list) return;

  const year = state.currentDate.getFullYear();

  const allItems = [];

  state.events.forEach(event => {
    const date = getEventDate(event);

    if (!date || date.getFullYear() !== year) return;

    allItems.push({
      ...event,
      itemType: "event",
      displayDate: date
    });
  });

  state.tasks.forEach(task => {
    const date = getTaskDate(task);

    if (!date || date.getFullYear() !== year) return;

    allItems.push({
      ...task,
      itemType: "task",
      displayDate: getTaskDateTime(task)
    });
  });

  const filtered = getFilteredItems(allItems);

  const grouped = new Map();

  filtered.forEach(item => {
    const date = item.itemType === "task"
      ? getTaskDate(item)
      : getEventDate(item);

    if (!date) return;

    const key = localDateKey(date);

    if (!grouped.has(key)) {
      grouped.set(key, {
        date,
        items: []
      });
    }

    grouped.get(key).items.push(item);
  });

  const groups = Array.from(grouped.values())
    .sort((a, b) => a.date - b.date);

  if (!groups.length) {
    list.innerHTML = `
      <div class="calendar-empty-state">
        No calendar items found for this year.
      </div>
    `;

    return;
  }

  list.innerHTML = groups.map(group => {
    const entries = group.items.map(item => `
      <div class="agenda-event">
        <div class="agenda-event-time">
          ${
            item.itemType === "task"
              ? item.due_time
                ? escapeHTML(item.due_time.slice(0, 5))
                : "Task"
              : item.all_day
                ? "All day"
                : escapeHTML(formatTime(item.displayDate))
          }
        </div>

        <div class="agenda-event-details">
          <strong>${escapeHTML(item.title)}</strong>
          <small>
            ${escapeHTML(item.category || item.itemType)}
          </small>
        </div>

        <span class="tier-pill ${
          item.itemType === "task"
            ? "tier-premium"
            : ""
        }">
          ${item.itemType === "task" ? "TASK" : "EVENT"}
        </span>
      </div>
    `).join("");

    return `
      <section class="agenda-day-group">
        <h3 class="agenda-day-title">
          ${escapeHTML(formatDate(group.date, {
            weekday: "long",
            day: "numeric",
            month: "long"
          }))}
        </h3>

        ${entries}
      </section>
    `;
  }).join("");
}

/* =========================================================
   21. MAIN CALENDAR RENDERER
   ========================================================= */

function renderCalendar() {
  updateCalendarTitle();

  const views = ["month", "week", "day", "agenda"];

  views.forEach(view => {
    const container = getViewContainer(view);

    if (!container) return;

    if (view === state.currentView) {
      showElement(container);
    } else {
      hideElement(container);
    }
  });

  if (state.currentView === "month") {
    renderMonthView();
  }

  if (state.currentView === "week") {
    renderWeekView();
  }

  if (state.currentView === "day") {
    renderDayView();
  }

  if (state.currentView === "agenda") {
    renderAgendaView();
  }

  $$("[data-calendar-view]").forEach(button => {
    const active =
      button.dataset.calendarView === state.currentView;

    button.classList.toggle("active", active);

    button.setAttribute(
      "aria-pressed",
      String(active)
    );
  });
}

/* =========================================================
   22. CHANGE CALENDAR VIEW
   ========================================================= */

function changeCalendarView(view) {
  const allowedViews = ["month", "week", "day", "agenda"];

  if (!allowedViews.includes(view)) return;

  if (view === "week" || view === "day") {
    if (!requireFeature(
      view === "week" ? "weeklyView" : "dailyView",
      view === "week" ? "Weekly calendar" : "Daily calendar"
    )) {
      return;
    }
  }

  if (view === "agenda" && !hasFeatureAccess("basicAgenda")) {
    return;
  }

  state.currentView = view;

  renderCalendar();
}

/* =========================================================
   23. CALENDAR NAVIGATION
   ========================================================= */

function navigateCalendar(direction) {
  const amount = Number(direction);

  if (![-1, 1].includes(amount)) return;

  if (state.currentView === "month") {
    state.currentDate.setMonth(
      state.currentDate.getMonth() + amount
    );
  } else if (state.currentView === "week") {
    state.currentDate.setDate(
      state.currentDate.getDate() + amount * 7
    );

    state.selectedDate = new Date(state.currentDate);
  } else if (state.currentView === "day") {
    state.selectedDate.setDate(
      state.selectedDate.getDate() + amount
    );

    state.currentDate = new Date(state.selectedDate);
  } else {
    state.currentDate.setFullYear(
      state.currentDate.getFullYear() + amount
    );
  }

  renderCalendar();
  renderSelectedDay();
  updateCalendarMetrics();
}

function goToToday() {
  state.currentDate = new Date();
  state.selectedDate = new Date();

  renderCalendar();
  renderSelectedDay();
  updateCalendarMetrics();
}

function selectCalendarDate(value) {
  if (!value) return;

  const parts = value.split("-").map(Number);

  if (
    parts.length !== 3 ||
    parts.some(number => !Number.isInteger(number))
  ) {
    return;
  }

  const date = new Date(
    parts[0],
    parts[1] - 1,
    parts[2]
  );

  if (!isValidDate(date)) return;

  state.selectedDate = date;

  if (state.currentView === "week" ||
      state.currentView === "day") {
    state.currentDate = new Date(date);
  }

  renderCalendar();
  renderSelectedDay();
}

/* =========================================================
   LIFETRACK CALENDAR
   PART 2 OF 3
   Database loading, calendar rendering and filtering
   ========================================================= */

/* =========================================================
   10. CALENDAR DATA RANGE
   ========================================================= */

function getCalendarRange() {
  const year = state.currentDate.getFullYear();

  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);

  return {
    start: start.toISOString(),
    end: end.toISOString()
  };
}

/* =========================================================
   11. LOAD EVENTS FROM SUPABASE
   ========================================================= */

async function loadEvents() {
  const { start, end } = getCalendarRange();

  const { data, error } = await state.supabase
    .from(CONFIG.EVENTS_TABLE)
    .select("*")
    .eq("user_id", state.user.id)
    .gte("starts_at", start)
    .lt("starts_at", end)
    .order("starts_at", { ascending: true });

  if (error) {
    throw new Error(
      "Could not load calendar events: " + error.message
    );
  }

  state.events = Array.isArray(data) ? data : [];

  return state.events;
}

/* =========================================================
   12. LOAD TASK DEADLINES
   ========================================================= */

async function loadTasks() {
  const year = state.currentDate.getFullYear();

  const start = `${year}-01-01`;
  const end = `${year + 1}-01-01`;

  const { data, error } = await state.supabase
    .from(CONFIG.TASKS_TABLE)
    .select("*")
    .eq("user_id", state.user.id)
    .gte("task_date", start)
    .lt("task_date", end)
    .order("task_date", { ascending: true });

  if (error) {
    // Tasks are supplementary to the calendar.
    // Do not silently pretend they loaded.
    state.tasks = [];

    console.error(
      "[LifeTrack Calendar] Task loading failed:",
      error.message
    );

    return [];
  }

  state.tasks = Array.isArray(data) ? data : [];

  return state.tasks;
}

/* =========================================================
   13. LOAD ALL CALENDAR DATA
   ========================================================= */

async function refreshCalendarData() {
  clearAlert();

  try {
    await Promise.all([
      loadEvents(),
      loadTasks()
    ]);

    renderCalendar();
    renderSelectedDay();
    renderUpcomingEvents();
    updateCalendarMetrics();

    return true;
  } catch (error) {
    console.error(error);

    showAlert(
      error.message || "Unable to load your calendar."
    );

    return false;
  }
}

/* =========================================================
   14. EVENT AND TASK HELPERS
   ========================================================= */

function getEventDate(event) {
  return parseDate(event.starts_at);
}

function getEventEnd(event) {
  return parseDate(event.ends_at);
}

function getTaskDate(task) {
  if (!task?.task_date) return null;

  const parts = task.task_date.split("-").map(Number);

  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return null;
  }

  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function isTaskCompleted(task) {
  return (
    String(task.status || "").toLowerCase() === "completed" ||
    String(task.status || "").toLowerCase() === "done"
  );
}

function getTaskDateTime(task) {
  const date = getTaskDate(task);

  if (!date) return null;

  if (task.due_time) {
    const [hours, minutes] = task.due_time
      .split(":")
      .map(Number);

    if (
      Number.isInteger(hours) &&
      Number.isInteger(minutes)
    ) {
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }

  date.setHours(23, 59, 0, 0);

  return date;
}

function getItemsForDate(date) {
  const events = state.events.filter(event => {
    const eventDate = getEventDate(event);

    return eventDate && sameDate(eventDate, date);
  });

  const tasks = state.tasks.filter(task => {
    const taskDate = getTaskDate(task);

    return taskDate && sameDate(taskDate, date);
  });

  return [
    ...events.map(event => ({
      ...event,
      itemType: "event",
      displayDate: getEventDate(event)
    })),

    ...tasks.map(task => ({
      ...task,
      itemType: "task",
      displayDate: getTaskDateTime(task)
    }))
  ].sort((a, b) => {
    const first = a.displayDate?.getTime() || 0;
    const second = b.displayDate?.getTime() || 0;

    return first - second;
  });
}


function getFilteredItems(items = null) {
  // Use supplied items, or combine all calendar events and tasks.
  const sourceItems = Array.isArray(items)
    ? items
    : [
        ...(Array.isArray(state.events) ? state.events : [])
          .map(event => ({
            ...event,
            itemType: "event",
            source: "event",
            displayDate: getEventDate(event)
          })),

        ...(Array.isArray(state.tasks) ? state.tasks : [])
          .map(task => ({
            ...task,
            itemType: "task",
            source: "task",
            displayDate: getTaskDateTime(task)
          }))
      ];

  return sourceItems.filter(item => {
    const itemType = item.itemType || item.source || "event";

    if (
      state.hideCompleted &&
      itemType === "task" &&
      isTaskCompleted(item)
    ) {
      return false;
    }

    if (
      state.sourceFilter !== "all" &&
      itemType !== state.sourceFilter
    ) {
      return false;
    }

    if (state.categoryFilter !== "all") {
      const category = String(item.category || "").toLowerCase();

      if (category !== state.categoryFilter.toLowerCase()) {
        return false;
      }
    }

    if (state.searchTerm) {
      if (!hasFeatureAccess("search")) return false;

      const searchText = [
        item.title,
        item.description,
        item.category,
        item.location
      ].join(" ").toLowerCase();

      if (!searchText.includes(state.searchTerm.toLowerCase())) {
        return false;
      }
    }

    return true;
  });
                             }
   

/* =========================================================
   15. CALENDAR ELEMENT TARGETS
   ========================================================= */

function getMonthGrid() {
  return (
    getElement("calendar-month-grid") ||
    getElement("calendar-grid") ||
    $(".calendar-month-grid")
  );
}

function getWeekGrid() {
  return (
    getElement("calendar-week-grid") ||
    $(".calendar-week-grid")
  );
}

function getDayGrid() {
  return (
    getElement("calendar-day-grid") ||
    $(".calendar-day-grid")
  );
}

function getAgendaList() {
  return (
    getElement("calendar-agenda-list") ||
    $(".calendar-agenda-list")
  );
}

function getSelectedDayContainer() {
  return (
    getElement("selected-day-events") ||
    $(".selected-day-events")
  );
}

function getViewContainer(view) {
  const selectors = {
    month: [
      "#calendar-month-view",
      ".calendar-month-view"
    ],
    week: [
      "#calendar-week-view",
      ".calendar-week-view"
    ],
    day: [
      "#calendar-day-view",
      ".calendar-day-view"
    ],
    agenda: [
      "#calendar-agenda-view",
      ".calendar-agenda-view"
    ]
  };

  for (const selector of selectors[view] || []) {
    const element = $(selector);

    if (element) return element;
  }

  return null;
}

/* =========================================================
   16. UPDATE CALENDAR TITLE
   ========================================================= */

function updateCalendarTitle() {
  const title =
    getElement("calendar-period-title") ||
    getElement("calendar-current-period") ||
    $(".calendar-period-title");

  if (!title) return;

  if (state.currentView === "month") {
    title.textContent = getMonthName(state.currentDate);
    return;
  }

  if (state.currentView === "day") {
    title.textContent = formatDate(state.selectedDate, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

    return;
  }

  if (state.currentView === "week") {
    const start = getWeekStart(state.currentDate);
    const end = new Date(start);

    end.setDate(end.getDate() + 6);

    title.textContent =
      `${formatDate(start, { day: "numeric", month: "short" })}` +
      ` – ${formatDate(end, {
        day: "numeric",
        month: "short",
        year: "numeric"
      })}`;

    return;
  }

  title.textContent = "Agenda";
}

function getWeekStart(date) {
  const start = startOfDay(date);

  const day = start.getDay();

  start.setDate(start.getDate() - day);

  return start;
}

/* =========================================================
   17. MONTH VIEW RENDERING
   ========================================================= */

function renderMonthView() {
  const grid = getMonthGrid();

  if (!grid) {
    console.warn(
      "[LifeTrack Calendar] Month grid element not found."
    );

    return;
  }

  const year = state.currentDate.getFullYear();
  const month = state.currentDate.getMonth();

  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);

  start.setDate(1 - firstDay.getDay());

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  let html = weekdays.map(day => `
    <div class="calendar-weekday">${day}</div>
  `).join("");

  for (let index = 0; index < 42; index++) {
    const date = new Date(start);

    date.setDate(start.getDate() + index);

    const isCurrentMonth = date.getMonth() === month;
    const isToday = sameDate(date, new Date());
    const isSelected = sameDate(date, state.selectedDate);

    const classes = [
      "calendar-day-cell",
      isCurrentMonth ? "" : "other-month",
      isToday ? "today" : "",
      isSelected ? "selected" : ""
    ].filter(Boolean).join(" ");

    const items = getFilteredItems(
      getItemsForDate(date)
    );

    const chips = items.slice(0, 3).map(item => {
      const typeClass =
        item.itemType === "task" ? "task" :
        item.is_time_block ? "time-block" : "";

      const time = item.all_day
        ? ""
        : item.displayDate
          ? formatTime(item.displayDate) + " "
          : "";

      return `
        <button
          type="button"
          class="calendar-event-chip ${typeClass}"
          data-calendar-item="${escapeHTML(item.id)}"
          data-item-type="${item.itemType}"
          title="${escapeHTML(item.title)}"
        >
          ${escapeHTML(time + item.title)}
        </button>
      `;
    }).join("");

    const more = items.length > 3
      ? `<span class="calendar-more-events">+${items.length - 3} more</span>`
      : "";

    html += `
      <div
        class="${classes}"
        data-calendar-date="${localDateKey(date)}"
        role="button"
        tabindex="0"
        aria-label="${escapeHTML(
          formatDate(date, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
          })
        )}"
      >
        <span class="calendar-day-number">
          ${date.getDate()}
        </span>

        ${chips}
        ${more}
      </div>
    `;
  }

  grid.innerHTML = html;
}

/* =========================================================
   18. WEEK VIEW RENDERING
   ========================================================= */

function renderWeekView() {
  const grid = getWeekGrid();

  if (!grid) return;

  const start = getWeekStart(state.currentDate);

  let html = `
    <div class="week-time-label"></div>
  `;

  for (let day = 0; day < 7; day++) {
    const date = new Date(start);

    date.setDate(start.getDate() + day);

    html += `
      <div class="week-day-heading">
        ${formatDate(date, { weekday: "short" })}
        <br>
        ${date.getDate()}
      </div>
    `;
  }

  for (let hour = 0; hour < 24; hour++) {
    html += `
      <div class="week-time-label">
        ${String(hour).padStart(2, "0")}:00
      </div>
    `;

    for (let day = 0; day < 7; day++) {
      const date = new Date(start);

      date.setDate(start.getDate() + day);

      const items = getFilteredItems(
        getItemsForDate(date)
      ).filter(item => {
        if (!item.displayDate) return false;

        return item.displayDate.getHours() === hour;
      });

      const entries = items.map(item => `
        <button
          type="button"
          class="calendar-event-chip ${
            item.itemType === "task" ? "task" : ""
          }"
          data-calendar-item="${escapeHTML(item.id)}"
          data-item-type="${item.itemType}"
        >
          ${escapeHTML(item.title)}
        </button>
      `).join("");

      html += `
        <div
          class="week-time-cell"
          data-calendar-date="${localDateKey(date)}"
          data-calendar-hour="${hour}"
        >
          ${entries}
        </div>
      `;
    }
  }

  grid.innerHTML = html;
}

/* =========================================================
   19. DAY VIEW RENDERING
   ========================================================= */

function renderDayView() {
  const grid = getDayGrid();

  if (!grid) return;

  const date = state.selectedDate;

  const items = getFilteredItems(
    getItemsForDate(date)
  );

  let html = "";

  for (let hour = 0; hour < 24; hour++) {
    const hourItems = items.filter(item => {
      if (!item.displayDate) return false;

      return item.displayDate.getHours() === hour;
    });

    const entries = hourItems.map(item => `
      <button
        type="button"
        class="day-event"
        data-calendar-item="${escapeHTML(item.id)}"
        data-item-type="${item.itemType}"
      >
        <strong>${escapeHTML(item.title)}</strong>
        <span>${escapeHTML(
          item.displayDate
            ? formatTime(item.displayDate)
            : ""
        )}</span>
      </button>
    `).join("");

    html += `
      <div class="day-time-row">
        <div class="day-time-label">
          ${String(hour).padStart(2, "0")}:00
        </div>

        <div
          class="day-time-content"
          data-calendar-date="${localDateKey(date)}"
          data-calendar-hour="${hour}"
        >
          ${entries}
        </div>
      </div>
    `;
  }

  grid.innerHTML = html;
}

/* =========================================================
   20. AGENDA VIEW RENDERING
   ========================================================= */

function renderAgendaView() {
  const list = getAgendaList();

  if (!list) return;

  const year = state.currentDate.getFullYear();

  const allItems = [];

  state.events.forEach(event => {
    const date = getEventDate(event);

    if (!date || date.getFullYear() !== year) return;

    allItems.push({
      ...event,
      itemType: "event",
      displayDate: date
    });
  });

  state.tasks.forEach(task => {
    const date = getTaskDate(task);

    if (!date || date.getFullYear() !== year) return;

    allItems.push({
      ...task,
      itemType: "task",
      displayDate: getTaskDateTime(task)
    });
  });

  const filtered = getFilteredItems(allItems);

  const grouped = new Map();

  filtered.forEach(item => {
    const date = item.itemType === "task"
      ? getTaskDate(item)
      : getEventDate(item);

    if (!date) return;

    const key = localDateKey(date);

    if (!grouped.has(key)) {
      grouped.set(key, {
        date,
        items: []
      });
    }

    grouped.get(key).items.push(item);
  });

  const groups = Array.from(grouped.values())
    .sort((a, b) => a.date - b.date);

  if (!groups.length) {
    list.innerHTML = `
      <div class="calendar-empty-state">
        No calendar items found for this year.
      </div>
    `;

    return;
  }

  list.innerHTML = groups.map(group => {
    const entries = group.items.map(item => `
      <div class="agenda-event">
        <div class="agenda-event-time">
          ${
            item.itemType === "task"
              ? item.due_time
                ? escapeHTML(item.due_time.slice(0, 5))
                : "Task"
              : item.all_day
                ? "All day"
                : escapeHTML(formatTime(item.displayDate))
          }
        </div>

        <div class="agenda-event-details">
          <strong>${escapeHTML(item.title)}</strong>
          <small>
            ${escapeHTML(item.category || item.itemType)}
          </small>
        </div>

        <span class="tier-pill ${
          item.itemType === "task"
            ? "tier-premium"
            : ""
        }">
          ${item.itemType === "task" ? "TASK" : "EVENT"}
        </span>
      </div>
    `).join("");

    return `
      <section class="agenda-day-group">
        <h3 class="agenda-day-title">
          ${escapeHTML(formatDate(group.date, {
            weekday: "long",
            day: "numeric",
            month: "long"
          }))}
        </h3>

        ${entries}
      </section>
    `;
  }).join("");
}

/* =========================================================
   21. MAIN CALENDAR RENDERER
   ========================================================= */

function renderCalendar() {
  updateCalendarTitle();

  const views = ["month", "week", "day", "agenda"];

  views.forEach(view => {
    const container = getViewContainer(view);

    if (!container) return;

    if (view === state.currentView) {
      showElement(container);
    } else {
      hideElement(container);
    }
  });

  if (state.currentView === "month") {
    renderMonthView();
  }

  if (state.currentView === "week") {
    renderWeekView();
  }

  if (state.currentView === "day") {
    renderDayView();
  }

  if (state.currentView === "agenda") {
    renderAgendaView();
  }

  $$("[data-calendar-view]").forEach(button => {
    const active =
      button.dataset.calendarView === state.currentView;

    button.classList.toggle("active", active);

    button.setAttribute(
      "aria-pressed",
      String(active)
    );
  });
}

/* =========================================================
   22. CHANGE CALENDAR VIEW
   ========================================================= */

function changeCalendarView(view) {
  const allowedViews = ["month", "week", "day", "agenda"];

  if (!allowedViews.includes(view)) return;

  if (view === "week" || view === "day") {
    if (!requireFeature(
      view === "week" ? "weeklyView" : "dailyView",
      view === "week" ? "Weekly calendar" : "Daily calendar"
    )) {
      return;
    }
  }

  if (view === "agenda" && !hasFeatureAccess("basicAgenda")) {
    return;
  }

  state.currentView = view;

  renderCalendar();
}

/* =========================================================
   23. CALENDAR NAVIGATION
   ========================================================= */

function navigateCalendar(direction) {
  const amount = Number(direction);

  if (![-1, 1].includes(amount)) return;

  if (state.currentView === "month") {
    state.currentDate.setMonth(
      state.currentDate.getMonth() + amount
    );
  } else if (state.currentView === "week") {
    state.currentDate.setDate(
      state.currentDate.getDate() + amount * 7
    );

    state.selectedDate = new Date(state.currentDate);
  } else if (state.currentView === "day") {
    state.selectedDate.setDate(
      state.selectedDate.getDate() + amount
    );

    state.currentDate = new Date(state.selectedDate);
  } else {
    state.currentDate.setFullYear(
      state.currentDate.getFullYear() + amount
    );
  }

  renderCalendar();
  renderSelectedDay();
  updateCalendarMetrics();
}

function goToToday() {
  state.currentDate = new Date();
  state.selectedDate = new Date();

  renderCalendar();
  renderSelectedDay();
  updateCalendarMetrics();
}

function selectCalendarDate(value) {
  if (!value) return;

  const parts = value.split("-").map(Number);

  if (
    parts.length !== 3 ||
    parts.some(number => !Number.isInteger(number))
  ) {
    return;
  }

  const date = new Date(
    parts[0],
    parts[1] - 1,
    parts[2]
  );

  if (!isValidDate(date)) return;

  state.selectedDate = date;

  if (state.currentView === "week" ||
      state.currentView === "day") {
    state.currentDate = new Date(date);
  }

  renderCalendar();
  renderSelectedDay();
}

/* =========================================================
   24. SELECTED DAY EVENTS
========================================================= */

function renderSelectedDay() {
  const container = getSelectedDayContainer();
  if (!container) return;

  const selectedDate = startOfDay(state.selectedDate);
  const items = getFilteredItems().filter(item =>
    sameDate(getItemDate(item), selectedDate)
  );

  const heading = $("#selected-day-heading");
  const count = $("#selected-day-count");

  if (heading) {
    heading.textContent = formatDate(selectedDate, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  if (count) {
    count.textContent = `${items.length} item${items.length === 1 ? "" : "s"}`;
  }

  if (!items.length) {
    container.innerHTML = `
      <div class="calendar-empty-state">
        <div class="calendar-empty-icon">📅</div>
        <h3>No events scheduled</h3>
        <p>This day is currently clear.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map(item => {
    const isTask = item.source === "task";
    const title = escapeHTML(item.title || "Untitled");
    const category = escapeHTML(item.category || (isTask ? "Task" : "Event"));
    const time = item.all_day
      ? "All day"
      : formatTime(getItemDate(item));

    const completed = isTask && isTaskCompleted(item);

    return `
      <article class="selected-day-event ${isTask ? "is-task" : "is-event"}">
        <div class="selected-day-event-marker"></div>

        <div class="selected-day-event-content">
          <div class="selected-day-event-meta">
            <span>${escapeHTML(time)}</span>
            <span>${category}</span>
          </div>

          <h4>${title}</h4>

          ${completed ? `<span class="event-status">Completed</span>` : ""}
        </div>
      </article>
    `;
  }).join("");
}

/* =========================================================
   25. UPCOMING EVENTS
========================================================= */

function renderUpcomingEvents() {
  const container = $("#upcoming-events-list");
  if (!container) return;

  const today = startOfDay(new Date());

  const upcoming = getFilteredItems()
    .filter(item => {
      const date = getItemDate(item);
      return date && date >= today;
    })
    .sort((a, b) => getItemDate(a) - getItemDate(b))
    .slice(0, 6);

  if (!upcoming.length) {
    container.innerHTML = `
      <div class="calendar-empty-state compact">
        <p>No upcoming events.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = upcoming.map(item => {
    const date = getItemDate(item);
    const isTask = item.source === "task";

    return `
      <article class="upcoming-event-item">
        <div class="upcoming-event-date">
          <strong>${date.getDate()}</strong>
          <span>${date.toLocaleDateString(undefined, { month: "short" })}</span>
        </div>

        <div class="upcoming-event-details">
          <h4>${escapeHTML(item.title || "Untitled")}</h4>
          <p>${escapeHTML(isTask ? "Task" : "Event")} · ${escapeHTML(formatTime(date))}</p>
        </div>
      </article>
    `;
  }).join("");
}

/* =========================================================
   26. CALENDAR METRICS
========================================================= */

function updateCalendarMetrics() {
  const items = getFilteredItems();
  const today = startOfDay(new Date());

  const todayItems = items.filter(item =>
    sameDate(getItemDate(item), today)
  );

  const upcomingItems = items.filter(item =>
    getItemDate(item) >= today
  );

  const tasks = state.tasks || [];
  const completedTasks = tasks.filter(isTaskCompleted).length;
  const pendingTasks = tasks.length - completedTasks;

  setText("#metric-today-events", todayItems.length);
  setText("#metric-upcoming-events", upcomingItems.length);
  setText("#metric-pending-tasks", pendingTasks);
  setText("#metric-completed-tasks", completedTasks);
  setText("#calendar-today-date", formatDate(today, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }));
}

/* =========================================================
   27. SEARCH AND FILTERS
========================================================= */

function updateSearch(value) {
  if (!requireFeature("search")) return;

  state.searchTerm = String(value || "").trim().toLowerCase();
  renderCalendar();
  renderSelectedDay();
  renderUpcomingEvents();
}

function updateCategoryFilter(value) {
  if (!requireFeature("categories")) return;

  state.categoryFilter = value || "all";
  renderCalendar();
  renderSelectedDay();
  renderUpcomingEvents();
}

function updateSourceFilter(value) {
  if (!requireFeature("filters")) return;

  state.sourceFilter = value || "all";
  renderCalendar();
  renderSelectedDay();
  renderUpcomingEvents();
}

function updateHideCompleted(value) {
  if (!requireFeature("filters")) return;

  state.hideCompleted = Boolean(value);
  renderCalendar();
  renderSelectedDay();
  renderUpcomingEvents();
}

/* =========================================================
   28. CALENDAR ITEM CLICK HANDLING
========================================================= */

function handleCalendarItemClick(event) {
  const itemElement = event.target.closest("[data-calendar-item]");
  if (!itemElement) return;

  const itemId = itemElement.dataset.calendarItem;
  if (!itemId) return;

  const item = state.events.find(entry =>
    String(entry.id) === String(itemId)
  );

  if (item) {
    openEventEditor(item);
    return;
  }

  const task = state.tasks.find(entry =>
    String(entry.id) === String(itemId)
  );

  if (task) {
    showToast("This item is a task. Manage it from your Tasks page.", "info");
  }
}

/* =========================================================
   29. DATE AND VIEW REFRESH
========================================================= */

function refreshVisibleCalendar() {
  renderCalendar();
  renderSelectedDay();
  renderUpcomingEvents();
  updateCalendarMetrics();
}

function handleCalendarDateChange() {
  const previousYear = state.currentDate.getFullYear();

  if (state.currentDate.getFullYear() !== previousYear) {
    refreshCalendarData();
    return;
  }

  refreshVisibleCalendar();
}

/* =========================================================
   END OF PART 2
   PART 3 CONTINUES BELOW THIS LINE.
========================================================= */

/* =========================================================
   30. ITEM DATE HELPERS
========================================================= */


function getItemDate(item) {
  if (!item) return null;

  const isTask =
    item.itemType === "task" ||
    item.source === "task";

  return isTask ? getTaskDate(item) : getEventDate(item);
}

function getItemEnd(item) {
  if (!item) return null;

  const isTask =
    item.itemType === "task" ||
    item.source === "task";

  return isTask ? getTaskDateTime(item) : getEventEnd(item);
}
   
function getEventById(id) {
  return state.events.find(item => String(item.id) === String(id));
}

function getFieldValue(...selectors) {
  for (const selector of selectors) {
    const element = $(selector);
    if (element) return element.value;
  }
  return "";
}

function setFieldValue(value, ...selectors) {
  for (const selector of selectors) {
    const element = $(selector);
    if (element) {
      element.value = value ?? "";
      return;
    }
  }
}

function setCheckboxValue(value, ...selectors) {
  for (const selector of selectors) {
    const element = $(selector);
    if (element) {
      element.checked = Boolean(value);
      return;
    }
  }
}

function closeDialog(dialog) {
  if (!dialog) return;

  if (typeof dialog.close === "function" && dialog.open) {
    dialog.close();
  } else {
    dialog.classList.remove("is-open", "active");
    dialog.hidden = true;
    dialog.setAttribute("aria-hidden", "true");
  }
}

function openDialog(dialog) {
  if (!dialog) return;

  dialog.hidden = false;
  dialog.removeAttribute("aria-hidden");

  if (typeof dialog.showModal === "function" && !dialog.open) {
    dialog.showModal();
  } else {
    dialog.classList.add("is-open", "active");
  }
}

/* =========================================================
   31. EVENT DIALOG
========================================================= */

function resetEventForm() {
  const form = $("#event-form");
  if (form) form.reset();

  state.editingEventId = null;

  setText("#event-dialog-title", "Create an event");
  setText("#event-save-button", "Save event");

  const deleteButton = $("#event-delete-button");
  if (deleteButton) deleteButton.hidden = true;

  setFieldValue("#2563eb", "#event-color");
  setCheckboxValue(false, "#event-all-day");
}

function openEventDialog(date = state.selectedDate) {
  if (!requireFeature("eventManagement")) return;

  resetEventForm();

  const selected = startOfDay(date || new Date());
  const start = new Date(selected);
  start.setHours(9, 0, 0, 0);

  const end = new Date(start);
  end.setHours(10, 0, 0, 0);

  setFieldValue(
    `${localDateKey(start)}T09:00`,
    "#event-start",
    "#event-starts-at"
  );

  setFieldValue(
    `${localDateKey(end)}T10:00`,
    "#event-end",
    "#event-ends-at"
  );

  const dialog = $("#event-dialog");
  openDialog(dialog);
}

function openEventEditor(eventItem) {
  if (!eventItem) return;
  if (!requireFeature("eventManagement")) return;

  state.editingEventId = eventItem.id;

  setText("#event-dialog-title", "Edit event");
  setText("#event-save-button", "Update event");

  setFieldValue(eventItem.title, "#event-title");
  setFieldValue(eventItem.description, "#event-description");
  setFieldValue(eventItem.category, "#event-category");
  setFieldValue(eventItem.location, "#event-location");
  setFieldValue(eventItem.color, "#event-color");

  const start = new Date(eventItem.starts_at);
  const end = new Date(eventItem.ends_at);

  setFieldValue(
    isValidDate(start) ? start.toISOString().slice(0, 16) : "",
    "#event-start",
    "#event-starts-at"
  );

  setFieldValue(
    isValidDate(end) ? end.toISOString().slice(0, 16) : "",
    "#event-end",
    "#event-ends-at"
  );

  setCheckboxValue(eventItem.all_day, "#event-all-day");

  setFieldValue(
    eventItem.recurrence_frequency || "none",
    "#event-recurrence"
  );

  setFieldValue(
    eventItem.recurrence_until || "",
    "#event-recurrence-until"
  );

  setFieldValue(
    eventItem.reminder_minutes ?? "",
    "#event-reminder"
  );

  const deleteButton = $("#event-delete-button");
  if (deleteButton) deleteButton.hidden = false;

  openDialog($("#event-dialog"));
}

function validateEventForm(data) {
  if (!data.title) {
    showToast("Enter an event title.", "error");
    return false;
  }

  if (!data.starts_at || !data.ends_at) {
    showToast("Choose both a start and end time.", "error");
    return false;
  }

  const start = new Date(data.starts_at);
  const end = new Date(data.ends_at);

  if (!isValidDate(start) || !isValidDate(end)) {
    showToast("Enter valid event dates.", "error");
    return false;
  }

  if (end <= start) {
    showToast("The end time must be after the start time.", "error");
    return false;
  }

  if (data.title.length > CONFIG.MAX_EVENT_TITLE) {
    showToast(`Event titles must be ${CONFIG.MAX_EVENT_TITLE} characters or fewer.`, "error");
    return false;
  }

  if (data.description.length > CONFIG.MAX_DESCRIPTION) {
    showToast(`Descriptions must be ${CONFIG.MAX_DESCRIPTION} characters or fewer.`, "error");
    return false;
  }

  return true;
}

/* =========================================================
   32. SAVE AND DELETE EVENTS
========================================================= */

 
async function saveEvent(event) {
  if (event) event.preventDefault();

  if (!requireFeature("eventManagement")) return;

  if (!state.supabase || !state.user) {
    showToast("Your account is not ready. Please sign in again.", "error");
    return;
  }

  const reminderValue = getFieldValue("#event-reminder");
  const recurrence = getFieldValue("#event-recurrence") || "none";

  if (recurrence !== "none" && !requireFeature("recurrence")) return;
  if (reminderValue !== "" && !requireFeature("reminders")) return;

  const startValue = getFieldValue("#event-start", "#event-starts-at");
  const endValue = getFieldValue("#event-end", "#event-ends-at");

  const startDate = new Date(startValue);
  const endDate = new Date(endValue);

  const data = {
    user_id: state.user.id,
    title: getFieldValue("#event-title").trim(),
    description: getFieldValue("#event-description").trim(),
    category: getFieldValue("#event-category") || "General",
    color: getFieldValue("#event-color") || "#2563eb",
    starts_at: isValidDate(startDate) ? startDate.toISOString() : "",
    ends_at: isValidDate(endDate) ? endDate.toISOString() : "",
    all_day: Boolean($("#event-all-day")?.checked),
    location: getFieldValue("#event-location").trim() || null,
    recurrence_frequency: recurrence,
    recurrence_until:
      recurrence !== "none"
        ? getFieldValue("#event-recurrence-until") || null
        : null,
    reminder_minutes:
      reminderValue === "" ? null : Number(reminderValue),
    is_time_block: false
  };

  if (!validateEventForm(data)) return;

  if (
    data.reminder_minutes !== null &&
    (!Number.isInteger(data.reminder_minutes) ||
      data.reminder_minutes < 0 ||
      data.reminder_minutes > 10080)
  ) {
    showToast("Choose a valid reminder interval.", "error");
    return;
  }

  const saveButton = $("#event-save-button");

  if (saveButton) {
    saveButton.disabled = true;
    saveButton.textContent = "Saving...";
  }

  try {
    let result;

    if (state.editingEventId) {
      result = await state.supabase
        .from(CONFIG.EVENTS_TABLE)
        .update(data)
        .eq("id", state.editingEventId)
        .eq("user_id", state.user.id)
        .select()
        .single();
    } else {
      result = await state.supabase
        .from(CONFIG.EVENTS_TABLE)
        .insert(data)
        .select()
        .single();
    }

    if (result.error) throw result.error;

    const wasEditing = Boolean(state.editingEventId);
    state.editingEventId = null;

    closeDialog($("#event-dialog"));

    showToast(
      wasEditing ? "Event updated." : "Event created.",
      "success"
    );

    await refreshCalendarData();

  } catch (error) {
    console.error("LifeTrack event save error:", error);
    showToast(error.message || "Unable to save this event.", "error");

  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = state.editingEventId
        ? "Update event"
        : "Save event";
    }
  }
}

/* =========================================================
   33. PREMIUM TIME BLOCKING
========================================================= */

function openTimeBlockDialog(date = state.selectedDate) {
  if (!requireFeature("timeBlocking")) return;

  const selected = startOfDay(date || new Date());
  const start = new Date(selected);
  start.setHours(9, 0, 0, 0);

  const end = new Date(start);
  end.setHours(10, 0, 0, 0);

  setFieldValue("", "#time-block-title");
  setFieldValue(
    `${localDateKey(start)}T09:00`,
    "#time-block-start"
  );
  setFieldValue(
    `${localDateKey(end)}T10:00`,
    "#time-block-end"
  );

  openDialog($("#time-block-dialog"));
}

async function saveTimeBlock(event) {
  if (event) event.preventDefault();
  if (!requireFeature("timeBlocking")) return;

  const title = getFieldValue("#time-block-title").trim();
  const startValue = getFieldValue("#time-block-start");
  const endValue = getFieldValue("#time-block-end");

  if (!title || !startValue || !endValue) {
    showToast("Complete all required time-block fields.", "error");
    return;
  }

  const start = new Date(startValue);
  const end = new Date(endValue);

  if (!isValidDate(start) || !isValidDate(end) || end <= start) {
    showToast("Check the time-block dates and times.", "error");
    return;
  }

  const payload = {
    user_id: state.user.id,
    title,
    description: getFieldValue("#time-block-description").trim(),
    category: getFieldValue("#time-block-category") || "Focus",
    color: getFieldValue("#time-block-color") || "#7c3aed",
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    all_day: false,
    location: null,
    recurrence_frequency: "none",
    recurrence_until: null,
    reminder_minutes: null,
    is_time_block: true
  };

  try {
    const { error } = await state.supabase
      .from(CONFIG.EVENTS_TABLE)
      .insert(payload);

    if (error) throw error;

    closeDialog($("#time-block-dialog"));
    showToast("Time block saved.", "success");
    await refreshCalendarData();
  } catch (error) {
    console.error("LifeTrack time block error:", error);
    showToast(error.message || "Unable to save time block.", "error");
  }
}

/* =========================================================
   34. PREMIUM REMINDERS
========================================================= */

function renderReminderList() {
  const container = $("#reminders-list");
  if (!container) return;

  if (!requireFeature("reminders")) {
    container.innerHTML = "";
    return;
  }

  const reminders = state.events
    .filter(item => item.reminder_minutes !== null &&
      item.reminder_minutes !== undefined)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));

  if (!reminders.length) {
    container.innerHTML = `
      <div class="calendar-empty-state compact">
        <p>No event reminders have been set.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = reminders.map(item => `
    <div class="reminder-item">
      <div>
        <strong>${escapeHTML(item.title)}</strong>
        <p>${escapeHTML(formatDate(new Date(item.starts_at)))} ·
        ${escapeHTML(String(item.reminder_minutes))} minutes before</p>
      </div>
    </div>
  `).join("");
}

async function requestReminderPermission() {
  if (!requireFeature("reminders")) return false;

  if (!("Notification" in window)) {
    showToast("This browser does not support notifications.", "error");
    return false;
  }

  try {
    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      showToast("Browser notifications are enabled.", "success");
      return true;
    }

    showToast("Notification permission was not granted.", "info");
    return false;
  } catch (error) {
    console.error("Notification permission error:", error);
    showToast("Unable to request notification permission.", "error");
    return false;
  }
}

function checkEventReminders() {
  if (!hasFeatureAccess("reminders")) return;
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const now = Date.now();

  state.events.forEach(item => {
    if (item.reminder_minutes === null ||
        item.reminder_minutes === undefined) return;

    const eventTime = new Date(item.starts_at).getTime();
    const reminderTime =
      eventTime - Number(item.reminder_minutes) * 60000;

    const key = `lifetrack-reminder-${item.id}-${item.starts_at}`;

    if (now >= reminderTime && now <= reminderTime + 60000) {
      if (state.sentReminderKeys?.has(key)) return;

      if (!state.sentReminderKeys) {
        state.sentReminderKeys = new Set();
      }

      state.sentReminderKeys.add(key);

      try {
        new Notification("LifeTrack reminder", {
          body: item.title,
          tag: key
        });
      } catch (error) {
        console.warn("Could not display reminder:", error);
      }
    }
  });
}

/* =========================================================
   35. PREMIUM INSIGHTS
========================================================= */

function renderCalendarInsights() {
  const container = $("#calendar-insights");
  if (!container) return;

  if (!requireFeature("advancedInsights")) {
    container.innerHTML = "";
    return;
  }

  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();

  const monthEvents = state.events.filter(item => {
    const date = new Date(item.starts_at);
    return date.getMonth() === month &&
      date.getFullYear() === year;
  });

  const timeBlocks = monthEvents.filter(item => item.is_time_block);
  const totalMinutes = monthEvents.reduce((total, item) => {
    const duration =
      (new Date(item.ends_at) - new Date(item.starts_at)) / 60000;

    return total + (Number.isFinite(duration) && duration > 0
      ? duration
      : 0);
  }, 0);

  const hours = Math.round(totalMinutes / 60);
  const tasksCompleted = (state.tasks || []).filter(isTaskCompleted).length;

  setText("#insight-month-events", monthEvents.length);
  setText("#insight-time-blocks", timeBlocks.length);
  setText("#insight-scheduled-hours", hours);
  setText("#insight-completed-tasks", tasksCompleted);

  if (container.dataset.initialized !== "true") {
    container.dataset.initialized = "true";
  }
}

/* =========================================================
   36. FEATURE ACCESS DIALOG
========================================================= */

function showFeatureAccessDialog(feature) {
  const dialog = $("#feature-access-dialog");
  if (!dialog) {
    showFeatureMessage(feature);
    return;
  }

  const required = FEATURE_RULES[feature];
  const planName = required === 3
    ? "Premium"
    : required === 2
      ? "Advanced"
      : "Standard";

  setText("#feature-access-title", "Upgrade required");
  setText(
    "#feature-access-message",
    `This feature is available on the ${planName} plan. Upgrade your subscription to unlock it.`
  );

  openDialog(dialog);
}

/* =========================================================
   37. DIALOG CLOSE CONTROLS
========================================================= */

function bindDialogCloseButtons() {
  $$("[data-close-dialog]").forEach(button => {
    button.addEventListener("click", () => {
      const target = button.getAttribute("data-close-dialog");
      if (target) closeDialog($(target));
    });
  });

  $$(".calendar-dialog").forEach(dialog => {
    dialog.addEventListener("click", event => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });

    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      closeDialog(dialog);
    });
  });
}

/* =========================================================
   38. EVENT LISTENERS
========================================================= */

function bindCalendarEvents() {
  $("#calendar-prev")?.addEventListener("click", () => navigateCalendar(-1));
  $("#calendar-next")?.addEventListener("click", () => navigateCalendar(1));
  $("#calendar-today")?.addEventListener("click", goToToday);

  $("#calendar-add-event")?.addEventListener("click", () => {
    openEventDialog(state.selectedDate);
  });

  $("#add-event-button")?.addEventListener("click", () => {
    openEventDialog(state.selectedDate);
  });

  $("#calendar-add-time-block")?.addEventListener("click", () => {
    openTimeBlockDialog(state.selectedDate);
  });

  $("#event-form")?.addEventListener("submit", saveEvent);
  $("#event-save-button")?.addEventListener("click", saveEvent);
  $("#event-delete-button")?.addEventListener("click", deleteEvent);

  $("#time-block-form")?.addEventListener("submit", saveTimeBlock);
  $("#time-block-save-button")?.addEventListener("click", saveTimeBlock);

  $("#calendar-search")?.addEventListener("input", event => {
    updateSearch(event.target.value);
  });

  $("#calendar-category-filter")?.addEventListener("change", event => {
    updateCategoryFilter(event.target.value);
  });

  $("#calendar-source-filter")?.addEventListener("change", event => {
    updateSourceFilter(event.target.value);
  });

  $("#calendar-hide-completed")?.addEventListener("change", event => {
    updateHideCompleted(event.target.checked);
  });

  $("#calendar-view-switcher")?.addEventListener("change", event => {
    changeCalendarView(event.target.value);
  });

  $$("[data-calendar-view]").forEach(button => {
    button.addEventListener("click", () => {
      changeCalendarView(button.dataset.calendarView);
    });
  });

  $("#calendar-month-grid")?.addEventListener("click", handleCalendarItemClick);
  $("#calendar-week-grid")?.addEventListener("click", handleCalendarItemClick);
  $("#calendar-day-grid")?.addEventListener("click", handleCalendarItemClick);
  $("#calendar-agenda-list")?.addEventListener("click", handleCalendarItemClick);
  $("#selected-day-events")?.addEventListener("click", handleCalendarItemClick);

  $("#manage-reminders")?.addEventListener("click", async () => {
    if (!requireFeature("reminders")) return;

    await requestReminderPermission();
    renderReminderList();
  });

  $("#calendar-reminders-button")?.addEventListener("click", async () => {
    if (!requireFeature("reminders")) return;

    await requestReminderPermission();
    renderReminderList();
  });

  $("#feature-access-close")?.addEventListener("click", () => {
    closeDialog($("#feature-access-dialog"));
  });

  bindDialogCloseButtons();
}

/* =========================================================
   39. APPLICATION STARTUP
========================================================= */

/* =========================================================
   39. APPLICATION STARTUP
========================================================= */

async function startCalendar() {
  if (state.initialized || state.starting) return;

  state.starting = true;

  try {
    setLoading(true);

    await prepareApplication();
    bindCalendarEvents();
    await refreshCalendarData();

    renderReminderList();
    renderCalendarInsights();
    checkEventReminders();

    state.initialized = true;
    hideElement($("#calendar-loading"));
    showElement($("#calendar-shell"));
  } catch (error) {
    console.error("LifeTrack calendar startup error:", error);
    showFatalError(
      error.message || "The calendar could not be loaded. Please refresh."
    );
  } finally {
    state.starting = false;
    state.loading = false;
  }
}
/* =========================================================
   40. AUTHENTICATION AND PAGE INITIALIZATION
========================================================= */

function initializeCalendarPage() {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startCalendar, {
      once: true
    });
  } else {
    startCalendar();
  }

  document.addEventListener("lifetrack:ready", () => {
    if (!state.initialized) {
      startCalendar();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.initialized) {
      checkEventReminders();
    }
  });
}

/* =========================================================
   41. START CALENDAR
========================================================= */

initializeCalendarPage();

/* =========================================================
   END OF CALENDAR.JS
========================================================= */

})();
