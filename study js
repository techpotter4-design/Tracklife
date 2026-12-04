/* =========================================================
   LIFETRACK — STUDY & LEARNING
   File: study.js
   Part 1 of 3 — Setup, storage, tabs, courses
========================================================= */

(() => {
    "use strict";

    /* -------------------------
       PAGE INITIALISATION
    ------------------------- */

    const page = document.getElementById("studyPage");

    if (!page) {
        console.warn("LifeTrack Study: studyPage was not found.");
        return;
    }

    const STORAGE_KEY = "lifetrack_study_data_v1";
    const THEME_KEY = "lifetrack_study_theme";

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    const $$ = (selector, parent = document) =>
        Array.from(parent.querySelectorAll(selector));

    const byId = (id) =>
        document.querySelector(`[id="${id}"]`);

    const allById = (id) =>
        $$(`[id="${id}"]`);

    const escapeHTML = (value) =>
        String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);

    const makeId = () =>
        `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

    const todayISO = () => {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    };

    const parseDate = (value) => {
        if (!value) return null;

        const date = new Date(`${value}T00:00:00`);

        return Number.isNaN(date.getTime()) ? null : date;
    };

    const formatDate = (value, options = {}) => {
        const date = parseDate(value);

        if (!date) return "No date set";

        return date.toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
            ...options
        });
    };

    const formatDuration = (minutes) => {
        const total = Math.max(0, Number(minutes) || 0);
        const hours = Math.floor(total / 60);
        const remaining = total % 60;

        if (hours && remaining) return `${hours}h ${remaining}m`;
        if (hours) return `${hours}h`;

        return `${remaining}m`;
    };

    const safeNumber = (value, fallback = 0) => {
        const number = Number(value);

        return Number.isFinite(number) ? number : fallback;
    };

    const normaliseText = (value) =>
        String(value ?? "").trim();

    /* -------------------------
       DEFAULT APPLICATION DATA
    ------------------------- */

    const defaultData = () => ({
        version: 1,

        courses: [],

        sessions: [],

        resources: [],

        weeklyTarget: 10,

        studyRecords: [],

        updatedAt: new Date().toISOString()
    });

    let data = defaultData();

    /* -------------------------
       STORAGE
    ------------------------- */

    function loadData() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) {
                data = defaultData();
                return;
            }

            const parsed = JSON.parse(saved);

            if (!parsed || typeof parsed !== "object") {
                data = defaultData();
                return;
            }

            data = {
                ...defaultData(),
                ...parsed,

                courses: Array.isArray(parsed.courses)
                    ? parsed.courses
                    : [],

                sessions: Array.isArray(parsed.sessions)
                    ? parsed.sessions
                    : [],

                resources: Array.isArray(parsed.resources)
                    ? parsed.resources
                    : [],

                studyRecords: Array.isArray(parsed.studyRecords)
                    ? parsed.studyRecords
                    : [],

                weeklyTarget: Math.min(
                    168,
                    Math.max(1, safeNumber(parsed.weeklyTarget, 10))
                )
            };

            data.courses = data.courses.map(course => ({
                id: course.id || makeId(),
                name: normaliseText(course.name),
                category: course.category || "Other",
                description: course.description || "",
                deadline: course.deadline || "",
                progress: Math.min(
                    100,
                    Math.max(0, safeNumber(course.progress, 0))
                ),
                createdAt: course.createdAt || new Date().toISOString(),
                updatedAt: course.updatedAt || new Date().toISOString()
            }));

            data.sessions = data.sessions.map(session => ({
                id: session.id || makeId(),
                title: normaliseText(session.title),
                date: session.date || todayISO(),
                time: session.time || "09:00",
                duration: Math.max(5, safeNumber(session.duration, 60)),
                completed: Boolean(session.completed),
                completedAt: session.completedAt || null,
                source: session.source || "planned"
            }));

            data.resources = data.resources.map(resource => ({
                id: resource.id || makeId(),
                name: normaliseText(resource.name),
                url: resource.url || "",
                type: String(resource.type || "Other").toLowerCase(),
                createdAt: resource.createdAt || new Date().toISOString()
            }));

            data.studyRecords = data.studyRecords.filter(record =>
                record &&
                typeof record.date === "string" &&
                Number.isFinite(Number(record.minutes))
            );

        } catch (error) {
            console.error("LifeTrack Study: Could not load saved data.", error);
            data = defaultData();
        }
    }

    function saveData() {
        data.updatedAt = new Date().toISOString();

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            return true;
        } catch (error) {
            console.error("LifeTrack Study: Could not save data.", error);

            showToast(
                "Could not save your changes. Check your device storage."
            );

            return false;
        }
    }

    /* -------------------------
       TOAST NOTIFICATIONS
    ------------------------- */

    let toastTimeout = null;

    function showToast(message) {
        const toast = byId("toast");

        if (!toast) return;

        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimeout);

        toastTimeout = setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
    }

    /* -------------------------
       MODAL HELPERS
    ------------------------- */

    function openModal(id) {
        const modal = byId(id);

        if (!modal) return;

        modal.classList.add("active");
        modal.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";

        const firstInput = $("input, select, textarea", modal);

        if (firstInput) {
            setTimeout(() => firstInput.focus(), 100);
        }
    }

    function closeModal(id) {
        const modal = byId(id);

        if (!modal) return;

        modal.classList.remove("active");
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");

        if (!$(".modal.active, .modal.show", page)) {
            document.body.style.overflow = "";
        }
    }

    function closeAllModals() {
        $$(".modal", page).forEach(modal => {
            modal.classList.remove("active", "show");
            modal.setAttribute("aria-hidden", "true");
        });

        document.body.style.overflow = "";
    }

    /* -------------------------
       THEME MANAGEMENT
    ------------------------- */

    function applyTheme(theme) {
        const selected = theme === "dark" ? "dark" : "light";

        page.dataset.theme = selected;
        document.documentElement.dataset.theme = selected;

        const icon = byId("themeIcon");
        const button = byId("themeToggle");

        if (icon) {
            icon.textContent = selected === "dark" ? "☀" : "☾";
        }

        if (button) {
            button.setAttribute(
                "aria-label",
                selected === "dark"
                    ? "Switch to light theme"
                    : "Switch to dark theme"
            );
        }

        try {
            localStorage.setItem(THEME_KEY, selected);
        } catch (error) {
            console.warn("LifeTrack Study: Theme preference was not saved.");
        }
    }

    function initialiseTheme() {
        let savedTheme = "light";

        try {
            savedTheme = localStorage.getItem(THEME_KEY) || "light";
        } catch (error) {
            console.warn("LifeTrack Study: Theme storage unavailable.");
        }

        applyTheme(savedTheme);
    }

    /* -------------------------
       TAB NAVIGATION
    ------------------------- */

    function showTab(tabName) {
        const validTabs = [
            "overview",
            "courses",
            "planner",
            "resources"
        ];

        if (!validTabs.includes(tabName)) return;

        $$(".study-tab", page).forEach(button => {
            const active = button.dataset.tab === tabName;

            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });

        validTabs.forEach(name => {
            allById(name).forEach(section => {
                section.classList.toggle("active", name === tabName);
                section.hidden = name !== tabName;
            });
        });

        try {
            sessionStorage.setItem("lifetrack_study_active_tab", tabName);
        } catch (error) {
            // Tab preference is optional.
        }
    }

    function initialiseTabs() {
        $$(".study-tab", page).forEach(button => {
            button.addEventListener("click", () => {
                showTab(button.dataset.tab);
            });
        });

        $$("[data-open]", page).forEach(button => {
            button.addEventListener("click", () => {
                showTab(button.dataset.open);
            });
        });

        let initialTab = "overview";

        try {
            const saved = sessionStorage.getItem(
                "lifetrack_study_active_tab"
            );

            if (saved) initialTab = saved;
        } catch (error) {
            // Use overview when session storage is unavailable.
        }

        showTab(initialTab);
    }

    /* -------------------------
       COURSE STATUS
    ------------------------- */

    function getCourseStatus(course) {
        const progress = safeNumber(course.progress);

        if (progress >= 100) return "completed";
        if (progress > 0) return "in-progress";

        return "not-started";
    }

    function getCourseStatusLabel(course) {
        const status = getCourseStatus(course);

        if (status === "completed") return "Completed";
        if (status === "in-progress") return "In progress";

        return "Not started";
    }

    /* -------------------------
       COURSE EMPTY STATE
    ------------------------- */

    function courseEmptyState() {
        return `
            <div class="empty-state">
                <div class="empty-icon">🎓</div>
                <h3>No courses yet</h3>
                <p>
                    Add your first course to begin tracking
                    your learning journey.
                </p>
                <button
                    type="button"
                    class="primary-button"
                    data-action="add-course"
                >
                    Add your first course
                </button>
            </div>
        `;
    }

    /* -------------------------
       COURSE CARD
    ------------------------- */

    function courseCard(course) {
        const status = getCourseStatus(course);
        const progress = Math.round(safeNumber(course.progress));

        return `
            <article class="course-card" data-course-id="${escapeHTML(course.id)}">

                <div class="card-heading">
                    <span class="status">${escapeHTML(getCourseStatusLabel(course))}</span>
                    <small>${escapeHTML(course.category)}</small>
                </div>

                <h3>${escapeHTML(course.name)}</h3>

                ${
                    course.description
                        ? `<p>${escapeHTML(course.description)}</p>`
                        : `<p class="muted">No description added.</p>`
                }

                ${
                    course.deadline
                        ? `<small>Target date: ${escapeHTML(formatDate(course.deadline))}</small>`
                        : `<small>No target date</small>`
                }

                <div class="progress-track"
                    role="progressbar"
                    aria-label="${escapeHTML(course.name)} progress"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow="${progress}">
                    <div class="progress-fill" style="width:${progress}%"></div>
                </div>

                <p class="progress-caption">${progress}% complete</p>

                <div class="card-actions">
                    <button type="button"
                        data-action="update-course"
                        data-id="${escapeHTML(course.id)}">
                        Update progress
                    </button>

                    ${
                        status !== "completed"
                            ? `<button type="button"
                                data-action="complete-course"
                                data-id="${escapeHTML(course.id)}">
                                Mark complete
                            </button>`
                            : ""
                    }

                    <button type="button"
                        class="danger"
                        data-action="delete-course"
                        data-id="${escapeHTML(course.id)}">
                        Delete
                    </button>
                </div>

            </article>
        `;
    }

    /* -------------------------
       COURSE RENDERING
    ------------------------- */

    function renderCourses() {
        const search = (
            byId("courseSearch")?.value || ""
        ).trim().toLowerCase();

        const filter = byId("courseFilter")?.value || "all";

        let courses = [...data.courses];

        if (search) {
            courses = courses.filter(course =>
                course.name.toLowerCase().includes(search) ||
                course.category.toLowerCase().includes(search) ||
                course.description.toLowerCase().includes(search)
            );
        }

        if (filter !== "all") {
            courses = courses.filter(course =>
                getCourseStatus(course) === filter
            );
        }

        allById("courseList").forEach(container => {
            container.innerHTML = courses.length
                ? courses.map(courseCard).join("")
                : search || filter !== "all"
                    ? `
                        <div class="empty-state">
                            <div class="empty-icon">🔎</div>
                            <h3>No matching courses</h3>
                            <p>Try another search or filter.</p>
                        </div>
                    `
                    : courseEmptyState();
        });

        const completed = data.courses.filter(course =>
            getCourseStatus(course) === "completed"
        ).length;

        const inProgress = data.courses.filter(course =>
            getCourseStatus(course) === "in-progress"
        ).length;

        const values = {
            courseCountAll: data.courses.length,
            courseCountProgress: inProgress,
            courseCountCompleted: completed,
            totalCourses: data.courses.length,
            completedLessons: completed
        };

        Object.entries(values).forEach(([id, value]) => {
            allById(id).forEach(element => {
                element.textContent = value;
            });
        });

        renderContinueLearning();
    }

    /* -------------------------
       CONTINUE LEARNING
    ------------------------- */

    function renderContinueLearning() {
        const container = byId("continueLearning");

        if (!container) return;

        const courses = data.courses
            .filter(course => getCourseStatus(course) !== "completed")
            .sort((a, b) =>
                new Date(b.updatedAt) - new Date(a.updatedAt)
            )
            .slice(0, 3);

        if (!courses.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📖</div>
                    <h4>
                        ${
                            data.courses.length
                                ? "All your courses are complete!"
                                : "Your learning journey starts here"
                        }
                    </h4>
                    <p>
                        ${
                            data.courses.length
                                ? "Add another course to continue learning."
                                : "Add a course to see your current learning progress."
                        }
                    </p>
                    <button type="button"
                        class="secondary-button"
                        data-action="add-course">
                        Add a course
                    </button>
                </div>
            `;

            return;
        }

        container.innerHTML = courses.map(course => {
            const progress = Math.round(safeNumber(course.progress));

            return `
                <article class="course-card">
                    <div class="card-heading">
                        <h3>${escapeHTML(course.name)}</h3>
                        <span class="status">${progress}%</span>
                    </div>

                    <p>${escapeHTML(course.category)}</p>

                    <div class="progress-track">
                        <div class="progress-fill"
                            style="width:${progress}%"></div>
                    </div>

                    <div class="card-actions">
                        <button type="button"
                            data-action="update-course"
                            data-id="${escapeHTML(course.id)}">
                            Update progress
                        </button>
                    </div>
                </article>
            `;
        }).join("");
    }

    /* -------------------------
       COURSE FORM
    ------------------------- */

/* -------------------------
   COURSE FORM
------------------------- */

function openCourseForm(courseId = null) {
  const form = document.getElementById("courseForm");
  const modal = document.getElementById("courseModal");

  if (!form || !modal) return;

  form.reset();

  const course = courseId
    ? state.courses.find(item => item.id === courseId)
    : null;

  if (course) {
    document.getElementById("courseName").value = course.name || "";
    document.getElementById("courseCategory").value =
      course.category || "";
    document.getElementById("courseDescription").value =
      course.description || "";
    document.getElementById("courseDeadline").value =
      course.deadline || "";

    form.dataset.editingId = course.id;
  } else {
    delete form.dataset.editingId;
  }

  modal.classList.add("active");
}

function saveCourse(event) {
  event.preventDefault();

  const name = document.getElementById("courseName")?.value.trim();
  const category =
    document.getElementById("courseCategory")?.value || "";
  const description =
    document.getElementById("courseDescription")?.value.trim() || "";
  const deadline =
    document.getElementById("courseDeadline")?.value || "";

  if (!name) {
    showToast("Please enter a course name.");
    return;
  }

  const editingId = event.currentTarget.dataset.editingId;

  if (editingId) {
    const course = state.courses.find(item => item.id === editingId);

    if (course) {
      course.name = name;
      course.category = category;
      course.description = description;
      course.deadline = deadline;
      course.updatedAt = new Date().toISOString();
    }
  } else {
    state.courses.push({
      id: createId(),
      name,
      category,
      description,
      deadline,
      progress: 0,
      completed: false,
      createdAt: new Date().toISOString()
    });
  }

  saveData();
  renderCourses();
  updateStats();
  closeModal("courseModal");
  showToast(editingId ? "Course updated." : "Course added.");
}

function updateCourseProgress(courseId, progress) {
  const course = state.courses.find(item => item.id === courseId);

  if (!course) return;

  course.progress = Math.max(0, Math.min(100, Number(progress) || 0));
  course.completed = course.progress >= 100;

  saveData();
  renderCourses();
  updateStats();
}

function deleteCourse(courseId) {
  const course = state.courses.find(item => item.id === courseId);

  if (!course) return;

  state.courses = state.courses.filter(item => item.id !== courseId);

  saveData();
  renderCourses();
  updateStats();
  showToast("Course deleted.");
}

function initialiseCourseEvents() {
  const addButton = document.getElementById("addCourse");
  const form = document.getElementById("courseForm");
  const search = document.getElementById("courseSearch");
  const filter = document.getElementById("courseFilter");

  addButton?.addEventListener("click", () => openCourseForm());

  form?.addEventListener("submit", saveCourse);

  search?.addEventListener("input", renderCourses);
  filter?.addEventListener("change", renderCourses);

  document.addEventListener("click", event => {
    const editButton = event.target.closest("[data-edit-course]");
    const deleteButton = event.target.closest("[data-delete-course]");
    const progressInput = event.target.closest("[data-course-progress]");

    if (editButton) {
      openCourseForm(editButton.dataset.editCourse);
    }

    if (deleteButton) {
      deleteCourse(deleteButton.dataset.deleteCourse);
    }

    if (progressInput) {
      updateCourseProgress(
        progressInput.dataset.courseProgress,
        progressInput.value
      );
    }
  });
}
/* =========================================================
   PART 2 OF 3 — STUDY SESSIONS, RESOURCES, WEEKLY TARGET
========================================================= */

    /* -------------------------
       SESSION DATE HELPERS
    ------------------------- */

    function sessionDateTime(session) {
        return new Date(
            `${session.date}T${session.time || "00:00"}`
        );
    }

    function isSessionPast(session) {
        return sessionDateTime(session).getTime() < Date.now();
    }

    function sessionIsUpcoming(session) {
        return !session.completed && !isSessionPast(session);
    }

    function sessionIsCompleted(session) {
        return Boolean(session.completed);
    }

    /* -------------------------
       SESSION EMPTY STATE
    ------------------------- */

    function sessionEmptyState(message = "No study sessions") {
        return `
            <div class="empty-state">
                <div class="empty-icon">🗓</div>
                <h3>${escapeHTML(message)}</h3>
                <p>Schedule a study session and make time for learning.</p>
                <button type="button"
                    class="primary-button"
                    data-action="add-session">
                    Add session
                </button>
            </div>
        `;
    }

    /* -------------------------
       SESSION CARD
    ------------------------- */

    function sessionCard(session) {
        const status = session.completed
            ? "Completed"
            : isSessionPast(session)
                ? "Past session"
                : "Upcoming";

        const dateLabel = formatDate(session.date, {
            weekday: "short",
            day: "numeric",
            month: "short"
        });

        return `
            <article class="session-card"
                data-session-id="${escapeHTML(session.id)}">

                <div class="card-heading">
                    <div>
                        <h3>${escapeHTML(session.title)}</h3>
                        <small>
                            ${escapeHTML(dateLabel)}
                            · ${escapeHTML(session.time)}
                        </small>
                    </div>

                    <span class="status">${status}</span>
                </div>

                <p>Duration: ${escapeHTML(formatDuration(session.duration))}</p>

                <div class="card-actions">
                    ${
                        !session.completed
                            ? `<button type="button"
                                data-action="complete-session"
                                data-id="${escapeHTML(session.id)}">
                                Mark completed
                            </button>`
                            : ""
                    }

                    <button type="button"
                        class="danger"
                        data-action="delete-session"
                        data-id="${escapeHTML(session.id)}">
                        Delete
                    </button>
                </div>

            </article>
        `;
    }

    /* -------------------------
       SESSION FILTERING
    ------------------------- */

    let activeSessionFilter = "all";

    function getFilteredSessions() {
        let sessions = [...data.sessions];

        if (activeSessionFilter === "upcoming") {
            sessions = sessions.filter(session =>
                sessionIsUpcoming(session)
            );
        }

        if (activeSessionFilter === "completed") {
            sessions = sessions.filter(session =>
                sessionIsCompleted(session)
            );
        }

        sessions.sort((a, b) =>
            sessionDateTime(a) - sessionDateTime(b)
        );

        return sessions;
    }

    /* -------------------------
       SESSION RENDERING
    ------------------------- */

    function renderSessions() {
        const sessions = getFilteredSessions();

        allById("sessionList").forEach(container => {
            container.innerHTML = sessions.length
                ? sessions.map(sessionCard).join("")
                : sessionEmptyState(
                    activeSessionFilter === "completed"
                        ? "No completed sessions yet"
                        : activeSessionFilter === "upcoming"
                            ? "No upcoming sessions"
                            : "No study sessions"
                );
        });

        const total = data.sessions.length;

        allById("sessionCount").forEach(element => {
            element.textContent =
                `${total} ${total === 1 ? "session" : "sessions"}`;
        });

        renderOverviewSessions();
    }

    /* -------------------------
       OVERVIEW SESSION PREVIEW
    ------------------------- */

    function renderOverviewSessions() {
        const container = byId("overviewSessions");

        if (!container) return;

        const sessions = data.sessions
            .filter(session => sessionIsUpcoming(session))
            .sort((a, b) =>
                sessionDateTime(a) - sessionDateTime(b)
            )
            .slice(0, 3);

        if (!sessions.length) {
            container.innerHTML = `
                <div class="empty-state compact-empty">
                    <div class="empty-icon">📅</div>
                    <p>No upcoming study sessions.</p>
                    <button type="button"
                        class="secondary-button"
                        data-action="add-session">
                        Schedule a session
                    </button>
                </div>
            `;

            return;
        }

        container.innerHTML = sessions.map(session => `
            <article class="session-card">
                <div class="card-heading">
                    <h3>${escapeHTML(session.title)}</h3>
                    <span class="status">Upcoming</span>
                </div>

                <p>
                    ${escapeHTML(formatDate(session.date))}
                    · ${escapeHTML(session.time)}
                </p>

                <p>
                    ${escapeHTML(formatDuration(session.duration))}
                </p>
            </article>
        `).join("");
    }

    /* -------------------------
       SESSION FORM
    ------------------------- */

    function openSessionForm() {
        const form = byId("sessionForm");

        if (form) {
            form.reset();

            const dateInput = byId("sessionDate");
            const timeInput = byId("sessionTime");
            const durationInput = byId("sessionDuration");

            if (dateInput) dateInput.value = todayISO();

            if (timeInput) {
                const now = new Date();
                const nextHour = new Date(now);
                nextHour.setHours(now.getHours() + 1, 0, 0, 0);

                timeInput.value =
                    `${String(nextHour.getHours()).padStart(2, "0")}:00`;
            }

            if (durationInput) durationInput.value = 60;
        }

        openModal("sessionModal");
    }

    function saveSession(event) {
        event.preventDefault();

        const title = normaliseText(byId("sessionTitle")?.value);
        const date = byId("sessionDate")?.value;
        const time = byId("sessionTime")?.value;
        const duration = Number(byId("sessionDuration")?.value);

        if (!title || !date || !time) {
            showToast("Complete all required session fields.");
            return;
        }

        if (!parseDate(date)) {
            showToast("Please select a valid session date.");
            return;
        }

        if (!Number.isFinite(duration) || duration < 5 || duration > 1440) {
            showToast("Session duration must be between 5 and 1,440 minutes.");
            return;
        }

        data.sessions.push({
            id: makeId(),
            title,
            date,
            time,
            duration,
            completed: false,
            completedAt: null,
            source: "planned"
        });

        if (!saveData()) return;

        closeModal("sessionModal");
        byId("sessionForm")?.reset();

        renderAll();

        showToast("Study session scheduled.");
    }

    /* -------------------------
       COMPLETE A SESSION
    ------------------------- */

    function recordStudyMinutes(minutes, date = todayISO(), source = "session") {
        const amount = Math.max(0, safeNumber(minutes));

        if (!amount) return;

        data.studyRecords.push({
            id: makeId(),
            date,
            minutes: amount,
            source,
            createdAt: new Date().toISOString()
        });
    }

    function completeSession(id) {
        const session = data.sessions.find(item => item.id === id);

        if (!session || session.completed) return;

        const confirmed = window.confirm(
            `Mark "${session.title}" as completed?`
        );

        if (!confirmed) return;

        session.completed = true;
        session.completedAt = new Date().toISOString();

        recordStudyMinutes(
            session.duration,
            session.date,
            "planned-session"
        );

        saveData();
        renderAll();

        showToast("Session completed and study time recorded.");
    }

    function deleteSession(id) {
        const session = data.sessions.find(item => item.id === id);

        if (!session) return;

        if (!window.confirm(`Delete "${session.title}"?`)) return;

        data.sessions = data.sessions.filter(item => item.id !== id);

        saveData();
        renderAll();

        showToast("Study session deleted.");
    }

    /* -------------------------
       SESSION EVENTS
    ------------------------- */

    function initialiseSessionEvents() {
        allById("addSession").forEach(button => {
            button.addEventListener("click", openSessionForm);
        });

        byId("sessionForm")?.addEventListener(
            "submit",
            saveSession
        );

        $$(".session-filter", page).forEach(button => {
            button.addEventListener("click", () => {
                activeSessionFilter =
                    button.dataset.sessionFilter || "all";

                $$(".session-filter", page).forEach(item => {
                    item.classList.toggle(
                        "active",
                        item === button
                    );
                });

                renderSessions();
            });
        });

        page.addEventListener("click", event => {
            const button = event.target.closest("[data-action]");

            if (!button || !page.contains(button)) return;

            const id = button.dataset.id;

            if (button.dataset.action === "add-session") {
                openSessionForm();
            }

            if (button.dataset.action === "complete-session") {
                completeSession(id);
            }

            if (button.dataset.action === "delete-session") {
                deleteSession(id);
            }
        });
    }

    /* -------------------------
       RESOURCE EMPTY STATE
    ------------------------- */

    function resourceEmptyState() {
        return `
            <div class="empty-state">
                <div class="empty-icon">🔖</div>
                <h3>Your resource library is empty</h3>
                <p>
                    Save useful videos, articles, books and websites
                    to make them easy to find later.
                </p>
                <button type="button"
                    class="primary-button"
                    data-action="add-resource">
                    Add your first resource
                </button>
            </div>
        `;
    }

    /* -------------------------
       RESOURCE URL VALIDATION
    ------------------------- */

    function normaliseResourceURL(value) {
        const raw = normaliseText(value);

        if (!raw) return null;

        try {
            const url = new URL(raw);

            if (!["http:", "https:"].includes(url.protocol)) {
                return null;
            }

            return url.href;
        } catch (error) {
            return null;
        }
    }

    /* -------------------------
       RESOURCE CARD
    ------------------------- */

    function resourceCard(resource) {
        const type = String(resource.type || "other");
        const label = type.charAt(0).toUpperCase() + type.slice(1);

        const icons = {
            video: "▶",
            article: "📄",
            book: "📚",
            website: "🌐",
            document: "📁",
            other: "🔖"
        };

        return `
            <article class="resource-card"
                data-resource-id="${escapeHTML(resource.id)}">

                <div class="resource-icon">
                    ${icons[type] || icons.other}
                </div>

                <div class="resource-content">
                    <span class="status">${escapeHTML(label)}</span>

                    <h3>${escapeHTML(resource.name)}</h3>

                    <a href="${escapeHTML(resource.url)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        Open resource ↗
                    </a>

                    <div class="card-actions">
                        <button type="button"
                            class="danger"
                            data-action="delete-resource"
                            data-id="${escapeHTML(resource.id)}">
                            Delete
                        </button>
                    </div>
                </div>

            </article>
        `;
    }

    /* -------------------------
       RESOURCE RENDERING
    ------------------------- */

    function renderResources() {
        const search = (
            byId("resourceSearch")?.value || ""
        ).trim().toLowerCase();

        const filter = (
            byId("resourceFilter")?.value || "all"
        ).toLowerCase();

        let resources = [...data.resources];

        if (search) {
            resources = resources.filter(resource =>
                resource.name.toLowerCase().includes(search) ||
                resource.type.toLowerCase().includes(search) ||
                resource.url.toLowerCase().includes(search)
            );
        }

        if (filter !== "all") {
            resources = resources.filter(resource =>
                resource.type === filter
            );
        }

        allById("resourceList").forEach(container => {
            container.innerHTML = resources.length
                ? resources.map(resourceCard).join("")
                : search || filter !== "all"
                    ? `
                        <div class="empty-state">
                            <div class="empty-icon">🔎</div>
                            <h3>No matching resources</h3>
                            <p>Try another search or resource type.</p>
                        </div>
                    `
                    : resourceEmptyState();
        });
    }

    /* -------------------------
       RESOURCE FORM
    ------------------------- */

    function openResourceForm() {
        byId("resourceForm")?.reset();
        openModal("resourceModal");
    }

    function saveResource(event) {
        event.preventDefault();

        const name = normaliseText(byId("resourceName")?.value);
        const url = normaliseResourceURL(byId("resourceUrl")?.value);
        const type = (
            byId("resourceType")?.value || "Other"
        ).toLowerCase();

        if (!name) {
            showToast("Please enter a resource name.");
            return;
        }

        if (!url) {
            showToast("Enter a valid web address beginning with https:// or http://.");
            return;
        }

        data.resources.unshift({
            id: makeId(),
            name,
            url,
            type,
            createdAt: new Date().toISOString()
        });

        if (!saveData()) return;

        closeModal("resourceModal");
        byId("resourceForm")?.reset();

        renderResources();

        showToast("Resource saved.");
    }

    function deleteResource(id) {
        const resource = data.resources.find(item => item.id === id);

        if (!resource) return;

        if (!window.confirm(`Delete "${resource.name}"?`)) return;

        data.resources = data.resources.filter(item => item.id !== id);

        saveData();
        renderResources();

        showToast("Resource deleted.");
    }

    /* -------------------------
       RESOURCE EVENTS
    ------------------------- */

    function initialiseResourceEvents() {
        allById("addResource").forEach(button => {
            button.addEventListener("click", openResourceForm);
        });

        byId("emptyAddResource")?.addEventListener(
            "click",
            openResourceForm
        );

        byId("resourceForm")?.addEventListener(
            "submit",
            saveResource
        );

        byId("resourceSearch")?.addEventListener(
            "input",
            renderResources
        );

        byId("resourceFilter")?.addEventListener(
            "change",
            renderResources
        );

        page.addEventListener("click", event => {
            const button = event.target.closest("[data-action]");

            if (!button || !page.contains(button)) return;

            if (button.dataset.action === "add-resource") {
                openResourceForm();
            }

            if (button.dataset.action === "delete-resource") {
                deleteResource(button.dataset.id);
            }
        });
    }

    /* -------------------------
       WEEKLY TARGET
    ------------------------- */

    function openTargetForm() {
        const input = byId("targetHours");

        if (input) {
            input.value = data.weeklyTarget;
        }

        openModal("targetModal");
    }

    function saveTarget(event) {
        event.preventDefault();

        const hours = Number(byId("targetHours")?.value);

        if (
            !Number.isFinite(hours) ||
            hours < 1 ||
            hours > 168
        ) {
            showToast("Weekly target must be between 1 and 168 hours.");
            return;
        }

        data.weeklyTarget = hours;

        if (!saveData()) return;

        closeModal("targetModal");
        renderStatistics();

        showToast("Weekly study target updated.");
    }

    function initialiseTargetEvents() {
        byId("editTarget")?.addEventListener(
            "click",
            openTargetForm
        );

        byId("targetForm")?.addEventListener(
            "submit",
            saveTarget
        );
    }
/* =========================================================
   PART 3 OF 3 — TIMER, STATISTICS, MODALS, STARTUP
========================================================= */

    /* -------------------------
       STUDY RECORD HELPERS
    ------------------------- */

    function getTotalStudyMinutes() {
        return data.studyRecords.reduce(
            (total, record) =>
                total + Math.max(0, safeNumber(record.minutes)),
            0
        );
    }

    function getDateKey(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function getRecentStudyDates() {
        return new Set(
            data.studyRecords
                .filter(record => safeNumber(record.minutes) > 0)
                .map(record => record.date)
        );
    }

    /* -------------------------
       STUDY STREAK
    ------------------------- */

    function getStudyStreak() {
        const dates = getRecentStudyDates();

        if (!dates.size) return 0;

        const cursor = new Date();
        cursor.setHours(0, 0, 0, 0);

        const today = getDateKey(cursor);

        if (!dates.has(today)) {
            cursor.setDate(cursor.getDate() - 1);

            if (!dates.has(getDateKey(cursor))) {
                return 0;
            }
        }

        let streak = 0;

        while (dates.has(getDateKey(cursor))) {
            streak += 1;
            cursor.setDate(cursor.getDate() - 1);
        }

        return streak;
    }

    /* -------------------------
       LAST SEVEN DAYS
    ------------------------- */

    function getLastSevenDays() {
        const days = [];
        const today = new Date();

        today.setHours(0, 0, 0, 0);

        for (let offset = 6; offset >= 0; offset -= 1) {
            const date = new Date(today);
            date.setDate(today.getDate() - offset);

            const key = getDateKey(date);

            const minutes = data.studyRecords
                .filter(record => record.date === key)
                .reduce(
                    (total, record) =>
                        total + safeNumber(record.minutes),
                    0
                );

            days.push({
                date: key,
                label: date.toLocaleDateString(undefined, {
                    weekday: "short"
                }),
                minutes
            });
        }

        return days;
    }

    function getWeeklyMinutes() {
        return getLastSevenDays().reduce(
            (total, day) => total + day.minutes,
            0
        );
    }

    /* -------------------------
       WEEKLY ACTIVITY CHART
    ------------------------- */

    function renderWeeklyActivity() {
        const container = byId("weeklyActivity");

        if (!container) return;

        const days = getLastSevenDays();
        const maximum = Math.max(
            60,
            ...days.map(day => day.minutes)
        );

        const hasActivity = days.some(day => day.minutes > 0);

        if (!hasActivity) {
            container.innerHTML = `
                <div class="chart-empty">
                    Your study activity will appear here after your first session.
                </div>
            `;

            return;
        }

        container.innerHTML = days.map(day => {
            const height = day.minutes > 0
                ? Math.max(5, (day.minutes / maximum) * 100)
                : 3;

            return `
                <div class="chart-day"
                    title="${escapeHTML(day.label)}: ${escapeHTML(formatDuration(day.minutes))}">

                    <strong class="chart-value">
                        ${day.minutes ? escapeHTML(formatDuration(day.minutes)) : ""}
                    </strong>

                    <div class="chart-bar"
                        style="height:${height}%"
                        aria-label="${escapeHTML(day.label)}: ${day.minutes} minutes">
                    </div>

                    <small class="chart-label">
                        ${escapeHTML(day.label)}
                    </small>

                </div>
            `;
        }).join("");
    }

    /* -------------------------
       STATISTICS
    ------------------------- */

    function renderStatistics() {
        const totalMinutes = getTotalStudyMinutes();
        const totalHours = totalMinutes / 60;
        const weeklyMinutes = getWeeklyMinutes();
        const weeklyHours = weeklyMinutes / 60;
        const target = safeNumber(data.weeklyTarget, 10);

        const completedCourses = data.courses.filter(course =>
            getCourseStatus(course) === "completed"
        ).length;

        allById("totalCourses").forEach(element => {
            element.textContent = data.courses.length;
        });

        allById("studyHours").forEach(element => {
            element.textContent = `${Number(totalHours.toFixed(1))}h`;
        });

        /*
         * The current HTML has a "Completed lessons" statistic,
         * but its course form has no lesson-tracking fields.
         * Until lesson tracking is added, this displays completed
         * courses rather than inventing a lesson count.
         */

        allById("completedLessons").forEach(element => {
            element.textContent = completedCourses;
            element.title = "Completed courses";
        });

        allById("studyStreak").forEach(element => {
            element.textContent = getStudyStreak();
        });

        allById("weeklyProgress").forEach(element => {
            element.textContent = Number(weeklyHours.toFixed(1));
        });

        allById("weeklyTarget").forEach(element => {
            element.textContent = target;
        });

        const percentage = target > 0
            ? Math.min(100, (weeklyHours / target) * 100)
            : 0;

        allById("weeklyBar").forEach(element => {
            element.style.width = `${percentage}%`;
        });

        allById("weeklyProgressTrack").forEach(element => {
            element.setAttribute(
                "aria-valuenow",
                String(Math.round(percentage))
            );
        });

        allById("weeklyCaption").forEach(element => {
            if (weeklyHours >= target) {
                element.textContent =
                    "Great work! You have reached your weekly study target.";
            } else {
                const remaining = Math.max(0, target - weeklyHours);

                element.textContent =
                    `${Number(remaining.toFixed(1))} more hours to reach your weekly target.`;
            }
        });

        renderWeeklyActivity();
    }

    /* -------------------------
       FOCUS TIMER
    ------------------------- */

    let timerDuration = 25 * 60;
    let timerRemaining = timerDuration;
    let timerInterval = null;
    let timerRunning = false;

    function formatTimer(seconds) {
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;

        return (
            `${String(minutes).padStart(2, "0")}:` +
            `${String(remainingSeconds).padStart(2, "0")}`
        );
    }

    function updateTimerDisplay() {
        allById("timerDisplay").forEach(element => {
            element.textContent = formatTimer(timerRemaining);
        });

        const startButton = byId("timerStart");

        if (startButton) {
            startButton.textContent = timerRunning
                ? "Pause"
                : timerRemaining === 0
                    ? "Start again"
                    : "Start focus";
        }

        $$(".timer-preset", page).forEach(button => {
            const selected =
                Number(button.dataset.minutes) * 60 === timerDuration;

            button.classList.toggle("active", selected);
        });
    }

    function setTimerStatus(message) {
        const status = byId("timerStatus");

        if (status) {
            status.textContent = message;
        }
    }

    function stopTimerInterval() {
        if (timerInterval !== null) {
            clearInterval(timerInterval);
            timerInterval = null;
        }

        timerRunning = false;
    }

    function resetTimer() {
        stopTimerInterval();

        timerRemaining = timerDuration;

        updateTimerDisplay();

        setTimerStatus("Ready for a focused study session");
    }

    function completeFocusSession() {
        stopTimerInterval();

        timerRemaining = 0;
        updateTimerDisplay();

        recordStudyMinutes(
            Math.round(timerDuration / 60),
            todayISO(),
            "focus-timer"
        );

        saveData();
        renderStatistics();

        setTimerStatus("Focus session completed. Well done!");

        showToast("Focus session completed. Study time recorded.");
    }

    function timerTick() {
        if (!timerRunning) return;

        timerRemaining = Math.max(0, timerRemaining - 1);

        updateTimerDisplay();

        if (timerRemaining <= 0) {
            completeFocusSession();
        }
    }

    function startOrPauseTimer() {
        if (timerRunning) {
            stopTimerInterval();

            setTimerStatus("Timer paused");
            updateTimerDisplay();

            return;
        }

        if (timerRemaining <= 0) {
            timerRemaining = timerDuration;
        }

        timerRunning = true;

        setTimerStatus("Stay focused. You've got this!");

        updateTimerDisplay();

        timerInterval = setInterval(timerTick, 1000);
    }

    function selectTimerDuration(minutes) {
        const value = Number(minutes);

        if (![25, 45, 60].includes(value)) return;

        stopTimerInterval();

        timerDuration = value * 60;
        timerRemaining = timerDuration;

        setTimerStatus("Ready for a focused study session");

        updateTimerDisplay();
    }

    function initialiseTimer() {
        byId("timerStart")?.addEventListener(
            "click",
            startOrPauseTimer
        );

        byId("timerReset")?.addEventListener(
            "click",
            resetTimer
        );

        $$(".timer-preset", page).forEach(button => {
            button.addEventListener("click", () => {
                selectTimerDuration(button.dataset.minutes);
            });
        });

        updateTimerDisplay();
    }

    /* -------------------------
       MODAL EVENT HANDLING
    ------------------------- */

    function initialiseModalEvents() {
        $$("[data-close]", page).forEach(button => {
            button.addEventListener("click", () => {
                closeModal(button.dataset.close);
            });
        });

        $$(".modal", page).forEach(modal => {
            modal.addEventListener("click", event => {
                if (event.target === modal) {
                    closeModal(modal.id);
                }
            });
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeAllModals();
            }
        });
    }

    /* -------------------------
       THEME EVENT
    ------------------------- */

    function initialiseThemeEvents() {
        byId("themeToggle")?.addEventListener("click", () => {
            const current = page.dataset.theme || "light";

            applyTheme(current === "dark" ? "light" : "dark");
        });
    }

    /* -------------------------
       WELCOME BUTTON
    ------------------------- */

    function initialiseWelcomeButton() {
        byId("startLearning")?.addEventListener("click", () => {
            if (data.courses.length) {
                showTab("courses");
            } else {
                openCourseForm();
            }
        });
    }

    /* -------------------------
       RENDER EVERYTHING
    ------------------------- */

    function renderAll() {
        renderCourses();
        renderSessions();
        renderResources();
        renderStatistics();
    }

    /* -------------------------
       APPLICATION STARTUP
    ------------------------- */

    function initialiseStudyPage() {
        loadData();

        initialiseTheme();
        initialiseTabs();

        initialiseThemeEvents();
        initialiseWelcomeButton();

        initialiseCourseEvents();
        initialiseSessionEvents();
        initialiseResourceEvents();
        initialiseTargetEvents();

        initialiseTimer();
        initialiseModalEvents();

        renderAll();

        console.info("LifeTrack Study & Learning initialised.");
    }

    /* -------------------------
       START
    ------------------------- */

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialiseStudyPage,
            { once: true }
        );
    } else {
        initialiseStudyPage();
    }

})();
