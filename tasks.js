
/* ==========================================
   LIFETRACK TASKS
   PART 1 OF 2
========================================== */

(() => {
    "use strict";

    const supabase = window.lifeTrackSupabase;

    let currentUser = null;
    let tasks = [];
    let initialized = false;
    let calendarDate = new Date();

    let completionChart = null;
    let categoryChart = null;

    let focusInterval = null;
    let focusRemaining = 25 * 60;
    let focusMode = "work";
    let focusRunning = false;
    let todayFocusSeconds = 0;
    let completedFocusSessions = 0;

    const $ = id => document.getElementById(id);

    const elements = {
        appLoading: $("appLoading"),
        appContainer: $("appContainer"),
        taskForm: $("taskForm"),
        taskList: $("taskList"),
        taskCalendar: $("taskCalendar"),
        taskSearch: $("taskSearch"),
        statusFilter: $("statusFilter"),
        priorityFilter: $("priorityFilter"),
        dateFilter: $("dateFilter")
    };

    function todayString() {
        const now = new Date();

        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function dateString(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const replacements = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            };

            return replacements[character];
        });
    }

    function setText(id, value) {
        const element = $(id);

        if (element) {
            element.textContent = String(value);
        }
    }

    function showFeedback(message, type = "success") {
        const feedback = $("taskFeedback");

        if (!feedback) {
            return;
        }

        feedback.textContent = message;
        feedback.dataset.type = type;
        feedback.classList.add("visible");

        clearTimeout(showFeedback.timeout);

        showFeedback.timeout = setTimeout(() => {
            feedback.classList.remove("visible");
        }, 4500);
    }

    function setButtonLoading(button, loading, loadingText = "Saving...") {
        if (!button) {
            return;
        }

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.textContent = loadingText;
            button.disabled = true;
        } else {
            button.textContent = button.dataset.originalText || "Save";
            button.disabled = false;
        }
    }

    function showApplication() {
        if (elements.appLoading) {
            elements.appLoading.style.display = "none";
        }

        if (elements.appContainer) {
            elements.appContainer.classList.add("ready");
        }
    }

    function showApplicationError(message) {
        if (!elements.appLoading) {
            return;
        }

        elements.appLoading.innerHTML = `
            <div class="loading-content">
                <h2>Tasks could not load</h2>
                <p>${escapeHTML(message)}</p>
                <button type="button" onclick="window.location.reload()">
                    Try Again
                </button>
            </div>
        `;
    }

    /* ======================================
       1. INITIALIZATION
    ====================================== */

    function initializePage(user) {
        if (initialized || !user || !user.id) {
            return;
        }

        if (!supabase) {
            showApplicationError(
                "The LifeTrack database connection is unavailable."
            );
            return;
        }

        initialized = true;
        currentUser = user;

        initializeTheme();
        initializeSidebar();
        initializeTaskForm();
        initializeTaskViews();
        initializeFilters();
        initializeCalendar();

        initializeFocusTimer();
        initializePlanner();
        initializeReflection();
        initializeReminders();
        initializeHistory();
        initializeQuickActions();

        setInitialDates();
        
        loadTasks();
    }

    document.addEventListener("lifetrack:ready", event => {
    try {
        initializePage(event.detail);
    } catch (error) {
        console.error("Tasks initialization failed:", error);
        showApplicationError(
            "Tasks could not start: " + error.message
        );
    }
});

if (window.lifeTrackUser) {
    try {
        initializePage(window.lifeTrackUser);
    } catch (error) {
        console.error("Tasks initialization failed:", error);
        showApplicationError(
            "Tasks could not start: " + error.message
        );
    }
}

window.setTimeout(() => {
    if (!initialized) {
        showApplicationError(
            "Authentication did not finish loading. Refresh the page and try again."
        );
    }
}, 15000);

    function setInitialDates() {
        const today = todayString();

        if ($("taskDate") && !$("taskDate").value) {
            $("taskDate").value = today;
        }

        if ($("recurringStartDate") && !$("recurringStartDate").value) {
            $("recurringStartDate").value = today;
        }

        if ($("currentDate")) {
            $("currentDate").textContent = new Date().toLocaleDateString(
                "en-KE",
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );
        }

        if ($("currentDay")) {
            $("currentDay").textContent = new Date().toLocaleDateString(
                "en-KE",
                {
                    weekday: "long"
                }
            );
        }
    }

    /* ======================================
       2. THEME MANAGEMENT
    ====================================== */

    function initializeTheme() {
        const savedTheme = localStorage.getItem("lifetrack-theme");

        applyTheme(savedTheme === "dark" ? "dark" : "light");

        document.querySelectorAll(".theme-toggle").forEach(button => {
            button.addEventListener("click", toggleTheme);
        });

        $("desktopThemeToggle")?.addEventListener(
            "click",
            toggleTheme
        );
    }

    function applyTheme(theme) {
        const dark = theme === "dark";

        document.body.classList.toggle("dark-theme", dark);

        localStorage.setItem("lifetrack-theme", theme);

        const icon = $("themeIcon");

        if (icon) {
            icon.textContent = dark ? "☀" : "☾";
        }
    }

    function toggleTheme() {
        const dark = document.body.classList.contains("dark-theme");

        applyTheme(dark ? "light" : "dark");
    }

    /* ======================================
       3. MOBILE SIDEBAR
    ====================================== */

    function initializeSidebar() {
        const menuToggle = $("menuToggle");
        const sidebar = $("sidebar");
        const overlay = $("sidebarOverlay");

        if (!menuToggle || !sidebar || !overlay) {
            return;
        }

        menuToggle.addEventListener("click", () => {
            sidebar.classList.toggle("open");
            overlay.classList.toggle("active");

            document.body.style.overflow =
                sidebar.classList.contains("open") ? "hidden" : "";
        });

        overlay.addEventListener("click", closeSidebar);

        sidebar.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", closeSidebar);
        });
    }

    function closeSidebar() {
        $("sidebar")?.classList.remove("open");
        $("sidebarOverlay")?.classList.remove("active");

        document.body.style.overflow = "";
    }

    /* ======================================
       4. LOAD TASKS FROM SUPABASE
    ====================================== */

    
    /* ======================================
       4. LOAD TASKS FROM SUPABASE
    ====================================== */

    async function loadTasks() {
        if (!currentUser) {
            return;
        }

        if (elements.taskList) {
            elements.taskList.innerHTML = `
                <div class="empty-state">
                    <p>Loading your tasks...</p>
                </div>
            `;
        }

        let timeoutId;

        try {
            const queryPromise = supabase
                .from("lifetrack_tasks")
                .select("*")
                .eq("user_id", currentUser.id)
                .order("task_date", { ascending: true })
                .order("created_at", { ascending: false });

            const timeoutPromise = new Promise((_, reject) => {
                timeoutId = window.setTimeout(() => {
                    reject(new Error(
                        "Task database request timed out. Check your connection and database access."
                    ));
                }, 15000);
            });

            const { data, error } = await Promise.race([
                queryPromise,
                timeoutPromise
            ]);

            if (error) {
                throw error;
            }

            tasks = data || [];

            renderEverything();
            showApplication();

        } catch (error) {
            console.error("Task loading failed:", error);

            if (elements.taskList) {
                elements.taskList.innerHTML = `
                    <div class="empty-state">
                        <h3>Unable to load tasks</h3>
                        <p>${escapeHTML(
                            error.message || "Check your connection and try again."
                        )}</p>
                        <button type="button" id="retryTaskLoad">
                            Retry
                        </button>
                    </div>
                `;

                $("retryTaskLoad")?.addEventListener(
                    "click",
                    loadTasks
                );
            }

            showApplication();

            showFeedback(
                "Your tasks could not be loaded.",
                "error"
            );

        } finally {
            if (timeoutId) {
                window.clearTimeout(timeoutId);
            }
        }
        }

    /* ======================================
       5. CREATE AND UPDATE TASKS
    ====================================== */

    function initializeTaskForm() {
        elements.taskForm?.addEventListener("submit", saveTask);

        $("cancelTaskEdit")?.addEventListener(
            "click",
            resetTaskForm
        );

        $("taskList")?.addEventListener(
            "click",
            handleTaskAction
        );

        $("kanbanPending")?.addEventListener(
            "click",
            handleTaskAction
        );

        $("kanbanProgress")?.addEventListener(
            "click",
            handleTaskAction
        );

        $("kanbanCompleted")?.addEventListener(
            "click",
            handleTaskAction
        );

        $("taskHistoryList")?.addEventListener(
            "click",
            handleTaskAction
        );
    }

    async function saveTask(event) {
        event.preventDefault();

        if (!currentUser) {
            return;
        }

        const title = $("taskTitle")?.value.trim();

        if (!title) {
            showFeedback("Enter a task title before saving.", "error");
            return;
        }

        const payload = {
            title: title,
            description: $("taskDescription")?.value.trim() || null,
            task_date: $("taskDate")?.value || todayString(),
            due_time: $("taskDueTime")?.value || null,
            priority: $("taskPriority")?.value || "normal",
            category: $("taskCategory")?.value || "personal",
            status: $("taskStatus")?.value || "pending"
        };

        const editingId = $("editingTaskId")?.value;
        const button = $("saveTaskButton");

        try {
            setButtonLoading(button, true, "Saving task...");

            let result;

            if (editingId) {
                result = await supabase
                    .from("lifetrack_tasks")
                    .update(payload)
                    .eq("id", editingId)
                    .eq("user_id", currentUser.id)
                    .select()
                    .single();

            } else {
                payload.user_id = currentUser.id;

                result = await supabase
                    .from("lifetrack_tasks")
                    .insert(payload)
                    .select()
                    .single();
            }

            if (result.error) {
                throw result.error;
            }

            resetTaskForm();

            await loadTasks();

            showFeedback(
                editingId
                    ? "Task updated successfully."
                    : "Task created successfully."
            );

        } catch (error) {
            console.error("Task save failed:", error);

            showFeedback(
                error.message || "Unable to save this task.",
                "error"
            );

        } finally {
            setButtonLoading(button, false);
        }
    }

    function editTask(taskId) {
        const task = tasks.find(item => item.id === taskId);

        if (!task) {
            return;
        }

        $("editingTaskId").value = task.id;
        $("taskTitle").value = task.title || "";
        $("taskDescription").value = task.description || "";
        $("taskDate").value = task.task_date || todayString();
        $("taskDueTime").value = task.due_time || "";
        $("taskPriority").value = task.priority || "normal";
        $("taskCategory").value = task.category || "personal";
        $("taskStatus").value = task.status || "pending";

        if ($("taskFormHeading")) {
            $("taskFormHeading").textContent = "Update Task";
        }

        if ($("saveTaskButton")) {
            $("saveTaskButton").textContent = "Update Task";
        }

        $("taskFormSection")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        $("taskTitle")?.focus();
    }

    function resetTaskForm() {
        elements.taskForm?.reset();

        if ($("editingTaskId")) {
            $("editingTaskId").value = "";
        }

        if ($("taskDate")) {
            $("taskDate").value = todayString();
        }

        if ($("taskFormHeading")) {
            $("taskFormHeading").textContent = "Create a New Task";
        }

        if ($("saveTaskButton")) {
            $("saveTaskButton").textContent = "Save Task";
            $("saveTaskButton").disabled = false;
        }
    }

    /* ======================================
       6. TASK STATUS AND DELETION
    ====================================== */

    async function updateTaskStatus(taskId, status) {
        if (!currentUser) {
            return;
        }

        try {
            const payload = {
                status: status,
                completed_at: status === "completed"
                    ? new Date().toISOString()
                    : null
            };

            const { error } = await supabase
                .from("lifetrack_tasks")
                .update(payload)
                .eq("id", taskId)
                .eq("user_id", currentUser.id);

            if (error) {
                throw error;
            }

            await loadTasks();

            showFeedback("Task status updated.");

        } catch (error) {
            console.error("Status update failed:", error);

            showFeedback("Unable to update this task.", "error");
        }
    }

    async function deleteTask(taskId) {
        const confirmed = window.confirm(
            "Permanently delete this task? This action cannot be undone."
        );

        if (!confirmed) {
            return;
        }

        try {
            const { error } = await supabase
                .from("lifetrack_tasks")
                .delete()
                .eq("id", taskId)
                .eq("user_id", currentUser.id);

            if (error) {
                throw error;
            }

            await loadTasks();

            showFeedback("Task deleted.");

        } catch (error) {
            console.error("Task deletion failed:", error);

            showFeedback("Unable to delete this task.", "error");
        }
    }

    function handleTaskAction(event) {
        const button = event.target.closest("[data-task-action]");

        if (!button) {
            return;
        }

        const taskId = button.dataset.taskId;
        const action = button.dataset.taskAction;

        if (action === "edit") {
            editTask(taskId);
        }

        if (action === "complete") {
            updateTaskStatus(taskId, "completed");
        }

        if (action === "pending") {
            updateTaskStatus(taskId, "pending");
        }

        if (action === "progress") {
            updateTaskStatus(taskId, "in_progress");
        }

        if (action === "delete") {
            deleteTask(taskId);
        }
    }

    /* ======================================
       7. FILTERS AND VIEWS
    ====================================== */

    function initializeFilters() {
        [
            elements.taskSearch,
            elements.statusFilter,
            elements.priorityFilter,
            elements.dateFilter
        ].forEach(control => {
            control?.addEventListener("input", renderTaskViews);
            control?.addEventListener("change", renderTaskViews);
        });
    }

    function initializeTaskViews() {
        document.querySelectorAll("[data-task-view]").forEach(button => {
            button.addEventListener("click", () => {
                const selectedView = button.dataset.taskView;

                document.querySelectorAll("[data-task-view]").forEach(item => {
                    item.classList.toggle("active", item === button);
                });

                document.querySelectorAll(".task-view-content").forEach(view => {
                    view.classList.remove("active");
                });

                const target = {
                    list: $("taskListView"),
                    kanban: $("taskKanbanView"),
                    calendar: $("taskCalendarView")
                }[selectedView];

                target?.classList.add("active");

                if (selectedView === "calendar") {
                    renderCalendar();
                }
            });
        });
    }

    function getFilteredTasks() {
        const search = elements.taskSearch?.value.trim().toLowerCase() || "";
        const status = elements.statusFilter?.value || "all";
        const priority = elements.priorityFilter?.value || "all";
        const dateFilter = elements.dateFilter?.value || "all";

        const today = todayString();

        const tomorrowDate = new Date();
        tomorrowDate.setDate(tomorrowDate.getDate() + 1);

        const tomorrow = dateString(tomorrowDate);

        const weekEnd = new Date();
        weekEnd.setDate(weekEnd.getDate() + 7);

        const weekEndString = dateString(weekEnd);

        return tasks.filter(task => {
            if (search) {
                const searchable = (
                    (task.title || "") + " " +
                    (task.description || "") + " " +
                    (task.category || "")
                ).toLowerCase();

                if (!searchable.includes(search)) {
                    return false;
                }
            }

            if (status !== "all" && task.status !== status) {
                return false;
            }

            if (priority !== "all" && task.priority !== priority) {
                return false;
            }

            if (dateFilter === "today" && task.task_date !== today) {
                return false;
            }

            if (dateFilter === "tomorrow" && task.task_date !== tomorrow) {
                return false;
            }

            if (
                dateFilter === "week" &&
                (task.task_date < today || task.task_date > weekEndString)
            ) {
                return false;
            }

            if (
                dateFilter === "overdue" &&
                (task.task_date >= today || task.status === "completed")
            ) {
                return false;
            }

            return true;
        });
    }

    function renderEverything() {
        renderTaskViews();
        renderStatistics();
        renderCalendar();
        renderTaskSelectors();
        renderAnalytics();
        renderHistory("completed");
        renderLocalReminders();
    }

    function renderTaskViews() {
        const filtered = getFilteredTasks();

        renderTaskList(filtered);
        
        renderKanban(filtered);
    }

    /* ======================================
       8. TASK CARDS
    ====================================== */

    function taskCard(task) {
        const statusLabels = {
            pending: "To Do",
            in_progress: "In Progress",
            completed: "Completed"
        };

        const priorityLabels = {
            low: "Low",
            normal: "Normal",
            high: "High"
        };

        const overdue =
            task.task_date < todayString() &&
            task.status !== "completed";

        const actionButtons = task.status === "completed"
            ? `
                <button type="button"
                    data-task-action="pending"
                    data-task-id="${escapeHTML(task.id)}">
                    Reopen
                </button>
            `
            : `
                <button type="button"
                    data-task-action="complete"
                    data-task-id="${escapeHTML(task.id)}">
                    Complete
                </button>
            `;

        return `
            <article class="task-card ${overdue ? "overdue" : ""}">

                <div class="task-card-main">

                    <div class="task-card-heading">
                        <h4>${escapeHTML(task.title)}</h4>

                        <span class="task-priority ${escapeHTML(task.priority)}">
                            ${escapeHTML(
                                priorityLabels[task.priority] || "Normal"
                            )}
                        </span>
                    </div>

                    ${
                        task.description
                            ? `<p>${escapeHTML(task.description)}</p>`
                            : ""
                    }

                    <div class="task-card-meta">

                        <span>
                            ${escapeHTML(task.category || "General")}
                        </span>

                        <span>
                            ${escapeHTML(task.task_date || "")}
                        </span>

                        ${
                            task.due_time
                                ? `<span>${escapeHTML(
                                    String(task.due_time).slice(0, 5)
                                )}</span>`
                                : ""
                        }

                        ${overdue ? "<strong>Overdue</strong>" : ""}

                        <span>
                            ${escapeHTML(
                                statusLabels[task.status] || task.status
                            )}
                        </span>

                    </div>

                </div>

                <div class="task-card-actions">

                    ${actionButtons}

                    <button type="button"
                        data-task-action="edit"
                        data-task-id="${escapeHTML(task.id)}">
                        Edit
                    </button>

                    <button type="button"
                        data-task-action="delete"
                        data-task-id="${escapeHTML(task.id)}">
                        Delete
                    </button>

                </div>

            </article>
        `;
    }

    /* ======================================
       9. TASK LIST
    ====================================== */

    function renderTaskList(filtered) {
        const container = elements.taskList;

        if (!container) {
            return;
        }

        const count = $("taskListCount");

        if (count) {
            count.textContent = filtered.length +
                (filtered.length === 1 ? " task" : " tasks");
        }

        if (!filtered.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <h3>No matching tasks</h3>
                    <p>Create a task or adjust your filters.</p>
                </div>
            `;

            return;
        }

        container.innerHTML = filtered.map(taskCard).join("");
    }

    /* ======================================
       10. KANBAN BOARD
    ====================================== */

    function renderKanban(filtered) {
        const columns = [
            {
                status: "pending",
                container: "kanbanPending",
                count: "kanbanPendingCount"
            },
            {
                status: "in_progress",
                container: "kanbanProgress",
                count: "kanbanProgressCount"
            },
            {
                status: "completed",
                container: "kanbanCompleted",
                count: "kanbanCompletedCount"
            }
        ];

        columns.forEach(column => {
            const matching = filtered.filter(
                task => task.status === column.status
            );

            const container = $(column.container);
            const count = $(column.count);

            if (count) {
                count.textContent = String(matching.length);
            }

            if (container) {
                container.innerHTML = matching.length
                    ? matching.map(taskCard).join("")
                    : "<p class='empty-state'>No tasks here.</p>";
            }
        });
    }

    /* ======================================
       11. TASK STATISTICS
    ====================================== */

    function renderStatistics() {
        const todayTasks = tasks.filter(
            task => task.task_date === todayString()
        );

        const completedToday = todayTasks.filter(
            task => task.status === "completed"
        );

        const inProgress = tasks.filter(
            task => task.status === "in_progress"
        );

        const overdue = tasks.filter(task =>
            task.task_date < todayString() &&
            task.status !== "completed"
        );

        setText("totalTasks", tasks.length);

        setText(
            "completedTasks",
            tasks.filter(task => task.status === "completed").length
        );

        setText("inProgressTasks", inProgress.length);
        setText("overdueTasks", overdue.length);

        const percentage = todayTasks.length
            ? Math.round(
                completedToday.length / todayTasks.length * 100
            )
            : 0;

        setText("dailyProgressPercent", percentage + "%");

        setText(
            "dailyProgressText",
            completedToday.length + " of " +
            todayTasks.length + " tasks completed"
        );

        setText(
            "remainingTasks",
            (todayTasks.length - completedToday.length) + " remaining"
        );

        const progressBar = $("dailyProgressBar");

        if (progressBar) {
            progressBar.style.width = percentage + "%";
        }
    }

    /* ======================================
       12. CALENDAR
    ====================================== */

    function initializeCalendar() {
        $("previousMonth")?.addEventListener("click", () => {
            calendarDate.setMonth(calendarDate.getMonth() - 1);
            renderCalendar();
        });

        $("nextMonth")?.addEventListener("click", () => {
            calendarDate.setMonth(calendarDate.getMonth() + 1);
            renderCalendar();
        });
    }

    function renderCalendar() {
        const calendar = elements.taskCalendar;

        if (!calendar) {
            return;
        }

        const year = calendarDate.getFullYear();
        const month = calendarDate.getMonth();

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        const label = $("calendarMonthLabel");

        if (label) {
            label.textContent = calendarDate.toLocaleDateString(
                "en-KE",
                {
                    month: "long",
                    year: "numeric"
                }
            );
        }

        calendar.querySelectorAll(".calendar-date").forEach(item => {
            item.remove();
        });

        // Empty spaces before the first day.
        for (let i = 0; i < firstDay; i++) {
            const blank = document.createElement("div");

            blank.className = "calendar-date calendar-empty";

            calendar.appendChild(blank);
        }

        // Calendar dates.
        for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(year, month, day);
            const key = dateString(date);

            const dayTasks = tasks.filter(
                task => task.task_date === key
            );

            const cell = document.createElement("button");

            cell.type = "button";
            cell.className = "calendar-date";

            cell.classList.toggle(
                "is-today",
                key === todayString()
            );

            cell.setAttribute(
                "aria-label",
                key + ", " + dayTasks.length + " tasks"
            );

            cell.innerHTML = `
                <span>${day}</span>

                ${
                    dayTasks.length
                        ? `<small>${dayTasks.length} task${
                            dayTasks.length === 1 ? "" : "s"
                        }</small>`
                        : ""
                }
            `;

            cell.addEventListener("click", () => {
                const matching = tasks.filter(
                    task => task.task_date === key
                );

                // Switch to list view.
                document.querySelectorAll("[data-task-view]").forEach(button => {
                    button.classList.toggle(
                        "active",
                        button.dataset.taskView === "list"
                    );
                });

                document.querySelectorAll(".task-view-content").forEach(view => {
                    view.classList.remove("active");
                });

                $("taskListView")?.classList.add("active");

                // Display tasks scheduled for the selected date.
                renderTaskList(matching);

                showFeedback(
                    matching.length
                        ? matching.length +
                          " task(s) scheduled for " + key + "."
                        : "No tasks scheduled for " + key + "."
                );

                $("taskListView")?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });

            calendar.appendChild(cell);
        }
    }

    /* ======================================
       END OF PART 1
       PART 2 CONTINUES BELOW.
    ====================================== */

    /* ======================================
       PART 2 — ADVANCED TASK FEATURES
    ====================================== */

    /* ======================================
       SHARED HELPERS
    ====================================== */

    function taskElement(id) {
        return document.getElementById(id);
    }

    function taskEscape(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[character];
        });
    }

    function taskStorageKey(name) {
        const userId = currentUser?.id || "guest";
        return `lifetrack_${name}_${userId}`;
    }

    function taskReadStorage(name, fallback = []) {
        try {
            const stored = localStorage.getItem(taskStorageKey(name));
            return stored ? JSON.parse(stored) : fallback;
        } catch (error) {
            console.error(`Unable to read ${name}:`, error);
            return fallback;
        }
    }

    function taskWriteStorage(name, value) {
        try {
            localStorage.setItem(
                taskStorageKey(name),
                JSON.stringify(value)
            );

            return true;
        } catch (error) {
            console.error(`Unable to save ${name}:`, error);
            return false;
        }
    }

    function taskToday() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function taskFormatDate(dateValue) {
        if (!dateValue) {
            return "No date";
        }

        const date = new Date(`${dateValue}T00:00:00`);

        if (Number.isNaN(date.getTime())) {
            return "Invalid date";
        }

        return date.toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function taskShowFeedback(message, type = "success") {
        const feedback = taskElement("taskFeedback");

        if (!feedback) {
            console.log(message);
            return;
        }

        feedback.textContent = message;
        feedback.dataset.type = type;
        feedback.classList.add("show");

        window.clearTimeout(feedback._hideTimer);

        feedback._hideTimer = window.setTimeout(() => {
            feedback.classList.remove("show");
        }, 3500);
    }

    function taskGetCompletedTasks() {
        return tasks.filter(task => task.status === "completed");
    }

    function taskGetPendingTasks() {
        return tasks.filter(task => task.status !== "completed");
    }


    /* ======================================
       TASK SELECTORS
    ====================================== */

    function renderTaskSelectors() {
        const focusSelect = taskElement("focusTask");
        const reminderSelect = taskElement("reminderTask");
        const subtaskSelect = taskElement("subtaskParent");

        const availableTasks = tasks.filter(
            task => task.status !== "completed"
        );

        const options = availableTasks.map(task => {
            return `
                <option value="${taskEscape(task.id)}">
                    ${taskEscape(task.title)}
                </option>
            `;
        }).join("");

        [focusSelect, reminderSelect, subtaskSelect].forEach(select => {
            if (!select) {
                return;
            }

            const previousValue = select.value;

            select.innerHTML = `
                <option value="">Select a task</option>
                ${options}
            `;

            if (
                previousValue &&
                availableTasks.some(
                    task => String(task.id) === previousValue
                )
            ) {
                select.value = previousValue;
            }
        });
    }


    /* ======================================
       TASK ANALYTICS
    ====================================== */

    let taskCompletionChart = null;
    let taskCategoryChart = null;

    function renderAnalytics() {
        const total = tasks.length;
        const completed = taskGetCompletedTasks().length;
        const pending = total - completed;

        const completionRate = total
            ? Math.round((completed / total) * 100)
            : 0;

        const rateElement = taskElement("taskCompletionRate");

        if (rateElement) {
            rateElement.textContent = `${completionRate}%`;
        }

        const completedDates = taskGetCompletedTasks()
            .map(task => task.completed_at || task.updated_at)
            .filter(Boolean)
            .map(value => new Date(value).toISOString().slice(0, 10));

        const uniqueDates = [...new Set(completedDates)];

        let streak = 0;
        const dateCursor = new Date();

        while (true) {
            const dateString = dateCursor.toISOString().slice(0, 10);

            if (!uniqueDates.includes(dateString)) {
                if (streak === 0) {
                    dateCursor.setDate(dateCursor.getDate() - 1);

                    const yesterday = dateCursor
                        .toISOString()
                        .slice(0, 10);

                    if (uniqueDates.includes(yesterday)) {
                        streak++;
                        dateCursor.setDate(dateCursor.getDate() - 1);
                        continue;
                    }
                }

                break;
            }

            streak++;
            dateCursor.setDate(dateCursor.getDate() - 1);
        }

        const streakElement = taskElement("taskStreak");

        if (streakElement) {
            streakElement.textContent = streak;
        }

        const lastSevenDays = [];

        for (let index = 6; index >= 0; index--) {
            const date = new Date();
            date.setDate(date.getDate() - index);

            const key = date.toISOString().slice(0, 10);

            const count = tasks.filter(task => {
                const completedDate = task.completed_at ||
                    task.updated_at;

                return (
                    task.status === "completed" &&
                    completedDate &&
                    new Date(completedDate).toISOString().slice(0, 10) === key
                );
            }).length;

            lastSevenDays.push({
                label: date.toLocaleDateString(undefined, {
                    weekday: "short"
                }),
                count
            });
        }

        const average = lastSevenDays.reduce(
            (sum, day) => sum + day.count,
            0
        ) / 7;

        const averageElement = taskElement("averageDailyTasks");

        if (averageElement) {
            averageElement.textContent = average.toFixed(1);
        }

        const productivity = total
            ? Math.min(
                100,
                Math.round(
                    (completionRate * 0.7) +
                    (Math.min(average, 5) * 6)
                )
            )
            : 0;

        const productivityElement = taskElement("productivityScore");

        if (productivityElement) {
            productivityElement.textContent = `${productivity}%`;
        }

        renderTaskCharts(lastSevenDays, completed, pending);
        renderProductivityInsights(completionRate, streak, average);
    }


    function renderTaskCharts(weeklyData, completed, pending) {
        if (typeof Chart === "undefined") {
            return;
        }

        const completionCanvas = taskElement("taskCompletionChart");
        const categoryCanvas = taskElement("taskCategoryChart");

        if (completionCanvas) {
            if (taskCompletionChart) {
                taskCompletionChart.destroy();
            }

            taskCompletionChart = new Chart(completionCanvas, {
                type: "bar",
                data: {
                    labels: weeklyData.map(day => day.label),
                    datasets: [{
                        label: "Completed tasks",
                        data: weeklyData.map(day => day.count),
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                precision: 0
                            }
                        }
                    }
                }
            });
        }

        if (categoryCanvas) {
            const categories = {};

            tasks.forEach(task => {
                const category = task.category || "Uncategorized";
                categories[category] = (categories[category] || 0) + 1;
            });

            if (taskCategoryChart) {
                taskCategoryChart.destroy();
            }

            taskCategoryChart = new Chart(categoryCanvas, {
                type: "doughnut",
                data: {
                    labels: Object.keys(categories),
                    datasets: [{
                        data: Object.values(categories)
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }
            });
        }
    }


    function renderProductivityInsights(rate, streak, average) {
        const container = taskElement("productivityInsights");

        if (!container) {
            return;
        }

        const insights = [];

        if (tasks.length === 0) {
            insights.push("Create your first task to begin tracking your productivity.");
        } else if (rate >= 80) {
            insights.push("Excellent work. You are completing most of your tasks.");
        } else if (rate >= 50) {
            insights.push("Good progress. Keep working towards completing your remaining tasks.");
        } else {
            insights.push("Focus on completing a few important tasks before adding more.");
        }

        if (streak > 0) {
            insights.push(`You have completed tasks for ${streak} consecutive day(s).`);
        } else {
            insights.push("Complete a task today to start building your productivity streak.");
        }

        if (average >= 3) {
            insights.push("Your recent task completion rate is strong.");
        } else {
            insights.push("Try setting three realistic priorities for each day.");
        }

        container.innerHTML = insights.map(insight => `
            <div class="productivity-insight">
                ${taskEscape(insight)}
            </div>
        `).join("");
    }


    /* ======================================
       DAILY PLANNER
    ====================================== */

    function initializePlanner() {
        const form = taskElement("dailyPlannerForm");

        if (!form) {
            return;
        }

        const savedPlans = taskReadStorage("daily_plans", {});
        const todayPlan = savedPlans[taskToday()];

        if (todayPlan) {
            const intention = taskElement("morningIntention");
            const priorities = taskElement("topPriorities");
            const challenges = taskElement("dailyChallenges");

            if (intention) {
                intention.value = todayPlan.intention || "";
            }

            if (priorities) {
                priorities.value = todayPlan.priorities || "";
            }

            if (challenges) {
                challenges.value = todayPlan.challenges || "";
            }
        }

        form.addEventListener("submit", event => {
            event.preventDefault();

            const plan = {
                intention: taskElement("morningIntention")?.value.trim() || "",
                priorities: taskElement("topPriorities")?.value.trim() || "",
                challenges: taskElement("dailyChallenges")?.value.trim() || "",
                updatedAt: new Date().toISOString()
            };

            const plans = taskReadStorage("daily_plans", {});
            plans[taskToday()] = plan;

            if (!taskWriteStorage("daily_plans", plans)) {
                taskShowFeedback("Unable to save your daily plan.", "error");
                return;
            }

            renderDailyPlan();
            taskShowFeedback("Daily plan saved successfully.");
        });

        renderDailyPlan();
    }


    function renderDailyPlan() {
        const container = taskElement("dailyPlanDisplay");

        if (!container) {
            return;
        }

        const plans = taskReadStorage("daily_plans", {});
        const plan = plans[taskToday()];

        if (!plan) {
            container.innerHTML = "<p>No daily plan created yet.</p>";
            return;
        }

        container.innerHTML = `
            <div class="daily-plan-item">
                <strong>Today's intention</strong>
                <p>${taskEscape(plan.intention || "Not set")}</p>
            </div>

            <div class="daily-plan-item">
                <strong>Top priorities</strong>
                <p>${taskEscape(plan.priorities || "Not set")}</p>
            </div>

            <div class="daily-plan-item">
                <strong>Challenges</strong>
                <p>${taskEscape(plan.challenges || "Not set")}</p>
            </div>
        `;
    }


    /* ======================================
       DAILY REFLECTION
    ====================================== */

    function initializeReflection() {
        const form = taskElement("reflectionForm");

        if (!form) {
            return;
        }

        const reflections = taskReadStorage("reflections", {});
        const saved = reflections[taskToday()];

        if (saved) {
            taskElement("reflectionWins").value = saved.wins || "";
            taskElement("reflectionLessons").value = saved.lessons || "";
            taskElement("reflectionImprovements").value = saved.improvements || "";
            taskElement("tomorrowPriorities").value = saved.tomorrow || "";
        }

        form.addEventListener("submit", event => {
            event.preventDefault();

            const reflection = {
                wins: taskElement("reflectionWins")?.value.trim() || "",
                lessons: taskElement("reflectionLessons")?.value.trim() || "",
                improvements: taskElement("reflectionImprovements")?.value.trim() || "",
                tomorrow: taskElement("tomorrowPriorities")?.value.trim() || "",
                updatedAt: new Date().toISOString()
            };

            const allReflections = taskReadStorage("reflections", {});
            allReflections[taskToday()] = reflection;

            if (!taskWriteStorage("reflections", allReflections)) {
                taskShowFeedback("Unable to save your reflection.", "error");
                return;
            }

            taskShowFeedback("Daily reflection saved.");
        });
    }


    /* ======================================
       FOCUS TIMER
    ====================================== */

    
    let focusIsBreak = false;

    function initializeFocusTimer() {
        const startButton = taskElement("focusStart");
        const pauseButton = taskElement("focusPause");
        const resetButton = taskElement("focusReset");
        const skipButton = taskElement("focusSkip");

        if (!startButton) {
            return;
        }

        const saved = taskReadStorage("focus_state", null);

        if (saved && saved.date === taskToday()) {
            focusRemaining = Number(saved.remaining) || 25 * 60;
            focusIsBreak = Boolean(saved.isBreak);
        } else {
            focusRemaining = getFocusDuration() * 60;
        }

        updateFocusDisplay();
        renderFocusStatistics();

        startButton.addEventListener("click", startFocusTimer);

        pauseButton?.addEventListener("click", pauseFocusTimer);

        resetButton?.addEventListener("click", resetFocusTimer);

        skipButton?.addEventListener("click", skipFocusSession);

        taskElement("focusDuration")?.addEventListener("change", () => {
            if (!focusRunning && !focusIsBreak) {
                focusRemaining = getFocusDuration() * 60;
                updateFocusDisplay();
            }
        });
    }


    function getFocusDuration() {
        const input = taskElement("focusDuration");
        const value = Number(input?.value || 25);

        return Math.max(1, Math.min(value, 180));
    }


    function getBreakDuration() {
        const input = taskElement("breakDuration");
        const value = Number(input?.value || 5);

        return Math.max(1, Math.min(value, 60));
    }


    function startFocusTimer() {
        if (focusRunning) {
            return;
        }

        focusRunning = true;

        const status = taskElement("focusStatus");

        if (status) {
            status.textContent = focusIsBreak
                ? "Break in progress"
                : "Focus session in progress";
        }

        focusInterval = window.setInterval(() => {
            if (focusRemaining > 0) {
                focusRemaining--;
                updateFocusDisplay();
                saveFocusState();
                return;
            }

            completeFocusSession();
        }, 1000);

        updateFocusDisplay();
    }


    function pauseFocusTimer() {
        if (focusInterval) {
            window.clearInterval(focusInterval);
        }

        focusInterval = null;
        focusRunning = false;

        const status = taskElement("focusStatus");

        if (status) {
            status.textContent = "Timer paused";
        }

        saveFocusState();
    }


    function resetFocusTimer() {
        pauseFocusTimer();

        focusIsBreak = false;
        focusRemaining = getFocusDuration() * 60;

        updateFocusDisplay();
        saveFocusState();

        const status = taskElement("focusStatus");

        if (status) {
            status.textContent = "Ready to focus";
        }
    }


    function skipFocusSession() {
        pauseFocusTimer();

        if (focusIsBreak) {
            focusIsBreak = false;
            focusRemaining = getFocusDuration() * 60;
        } else {
            focusIsBreak = true;
            focusRemaining = getBreakDuration() * 60;
        }

        updateFocusDisplay();
        saveFocusState();

        const status = taskElement("focusStatus");

        if (status) {
            status.textContent = focusIsBreak
                ? "Break ready"
                : "Focus session ready";
        }
    }


    function completeFocusSession() {
        pauseFocusTimer();

        if (!focusIsBreak) {
            const statistics = taskReadStorage("focus_stats", {
                date: taskToday(),
                minutes: 0,
                sessions: 0
            });

            if (statistics.date !== taskToday()) {
                statistics.date = taskToday();
                statistics.minutes = 0;
                statistics.sessions = 0;
            }

            statistics.minutes += getFocusDuration();
            statistics.sessions += 1;

            taskWriteStorage("focus_stats", statistics);

            taskShowFeedback("Focus session completed. Take a b
reak.");
            focusIsBreak = true;
            focusRemaining = getBreakDuration() * 60;
        } else {
            taskShowFeedback("Break completed. Ready for another session.");

            focusIsBreak = false;
            focusRemaining = getFocusDuration() * 60;
        }

        updateFocusDisplay();
        renderFocusStatistics();
        saveFocusState();
    }


    function updateFocusDisplay() {
        const timer = taskElement("focusTimer");

        if (!timer) {
            return;
        }

        const minutes = Math.floor(focusRemaining / 60);
        const seconds = focusRemaining % 60;

        timer.textContent =
            `${String(minutes).padStart(2, "0")}:` +
            `${String(seconds).padStart(2, "0")}`;

        const label = taskElement("focusSessionLabel");

        if (label) {
            label.textContent = focusIsBreak
                ? "Break time"
                : "Focus time";
        }
    }


    function saveFocusState() {
        taskWriteStorage("focus_state", {
            date: taskToday(),
            remaining: focusRemaining,
            isBreak: focusIsBreak
        });
    }


    function renderFocusStatistics() {
        const statistics = taskReadStorage("focus_stats", {
            date: taskToday(),
            minutes: 0,
            sessions: 0
        });

        const todayStats = statistics.date === taskToday()
            ? statistics
            : { minutes: 0, sessions: 0 };

        const minutesElement = taskElement("todayFocusMinutes");
        const sessionsElement = taskElement("completedFocusSessions");

        if (minutesElement) {
            minutesElement.textContent = `${todayStats.minutes} min`;
        }

        if (sessionsElement) {
            sessionsElement.textContent = todayStats.sessions;
        }

        const targetElement = taskElement("focusDailyTarget");

        if (targetElement) {
            targetElement.textContent =
                `${Number(targetElement.value || 120)} min`;
        }
    }


    /* ======================================
       TASK REMINDERS
    ====================================== */

    function initializeReminders() {
        const saveButton = taskElement("saveReminder");

        if (!saveButton) {
            return;
        }

        saveButton.addEventListener("click", saveTaskReminder);

        renderLocalReminders();

        window.setInterval(checkTaskReminders, 30000);
    }


    function saveTaskReminder() {
        const taskId = taskElement("reminderTask")?.value;
        const dateTime = taskElement("reminderDateTime")?.value;

        if (!taskId || !dateTime) {
            taskShowFeedback("Select a task and reminder date.", "error");
            return;
        }

        const reminderDate = new Date(dateTime);

        if (
            Number.isNaN(reminderDate.getTime()) ||
            reminderDate.getTime() <= Date.now()
        ) {
            taskShowFeedback("Choose a valid future reminder time.", "error");
            return;
        }

        const selectedTask = tasks.find(
            task => String(task.id) === String(taskId)
        );

        if (!selectedTask) {
            taskShowFeedback("The selected task could not be found.", "error");
            return;
        }

        const reminders = taskReadStorage("task_reminders", []);

        reminders.push({
            id: `reminder_${Date.now()}`,
            taskId,
            title: selectedTask.title,
            dateTime: reminderDate.toISOString(),
            notified: false
        });

        taskWriteStorage("task_reminders", reminders);

        renderLocalReminders();
        taskShowFeedback("Reminder saved.");
    }


    function renderLocalReminders() {
        const container = taskElement("taskReminderList");

        if (!container) {
            return;
        }

        const reminders = taskReadStorage("task_reminders", []);

        if (!reminders.length) {
            container.innerHTML = "<p>No reminders scheduled.</p>";
            return;
        }

        container.innerHTML = reminders
            .sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime))
            .map(reminder => `
                <div class="task-reminder-item">
                    <div>
                        <strong>${taskEscape(reminder.title)}</strong>
                        <p>${taskEscape(
                            new Date(reminder.dateTime).toLocaleString()
                        )}</p>
                        <small>
                            ${reminder.notified ? "Reminder delivered" : "Scheduled"}
                        </small>
                    </div>

                    <button
                        type="button"
                        data-delete-reminder="${taskEscape(reminder.id)}"
                    >
                        Delete
                    </button>
                </div>
            `).join("");

        container.querySelectorAll("[data-delete-reminder]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    deleteTaskReminder(button.dataset.deleteReminder);
                });
            });
    }


    function deleteTaskReminder(reminderId) {
        const reminders = taskReadStorage("task_reminders", []);

        const updated = reminders.filter(
            reminder => reminder.id !== reminderId
        );

        taskWriteStorage("task_reminders", updated);
        renderLocalReminders();

        taskShowFeedback("Reminder deleted.");
    }


    function checkTaskReminders() {
        const reminders = taskReadStorage("task_reminders", []);
        const now = Date.now();

        let changed = false;

        reminders.forEach(reminder => {
            if (
                !reminder.notified &&
                new Date(reminder.dateTime).getTime() <= now
            ) {
                reminder.notified = true;
                changed = true;

                showBrowserReminder(reminder);
            }
        });

        if (changed) {
            taskWriteStorage("task_reminders", reminders);
            renderLocalReminders();
        }
    }


    function showBrowserReminder(reminder) {
        taskShowFeedback(`Reminder: ${reminder.title}`);

        if (!("Notification" in window)) {
            return;
        }

        if (Notification.permission === "granted") {
            new Notification("LifeTrack Task Reminder", {
                body: reminder.title
            });

            return;
        }

        if (Notification.permission === "default") {
            Notification.requestPermission();
        }
    }


    /* ======================================
       TASK HISTORY
    ====================================== */

    function initializeHistory() {
        taskElement("showCompletedTasks")?.addEventListener("click", () => {
            renderHistory("completed");
        });

        taskElement("showArchivedTasks")?.addEventListener("click", () => {
            renderHistory("archived");
        });

        taskElement("exportTasks")?.addEventListener("click", exportTasksCSV);

        renderHistory("completed");
    }


    function renderHistory(type = "completed") {
        const container = taskElement("taskHistoryList");

        if (!container) {
            return;
        }

        const historyTasks = type === "completed"
            ? taskGetCompletedTasks()
            : taskReadStorage("archived_tasks", []);

        if (!historyTasks.length) {
            container.innerHTML = `
                <p>
                    ${type === "completed"
                        ? "No completed tasks yet."
                        : "No archived tasks available."}
                </p>
            `;

            return;
        }

        container.innerHTML = historyTasks.map(task => `
            <div class="task-history-item">
                <div>
                    <strong>${taskEscape(task.title)}</strong>
                    <p>${taskEscape(task.description || "")}</p>
                    <small>${taskEscape(taskFormatDate(task.task_date))}</small>
                </div>

                <span>${taskEscape(task.status || type)}</span>
            </div>
        `).join("");
    }


    /* ======================================
       CSV EXPORT
    ====================================== */

    function exportTasksCSV() {
        if (!tasks.length) {
            taskShowFeedback("There are no tasks to export.", "error");
            return;
        }

        const columns = [
            "Title",
            "Description",
            "Date",
            "Due Time",
            "Priority",
            "Status",
            "Category",
            "Created At",
            "Completed At"
        ];

        const rows = tasks.map(task => [
            task.title,
            task.description,
            task.task_date,
            task.due_time,
            task.priority,
            task.status,
            task.category,
            task.created_at,
            task.completed_at
        ]);

        const escapeCSV = value => {
            const text = String(value ?? "");
            return `"${text.replace(/"/g, '""')}"`;
        };

        const csv = [
            columns.map(escapeCSV).join(","),
            ...rows.map(row => row.map(escapeCSV).join(","))
        ].join("\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `lifetrack-tasks-${taskToday()}.csv`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        taskShowFeedback("Tasks exported successfully.");
    }


    /* ======================================
       QUICK ACTIONS
    ====================================== */

    function initializeQuickActions() {
        taskElement("quickAddTask")?.addEventListener("click", () => {
            taskElement("taskFormSection")?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            taskElement("taskTitle")?.focus();
        });

        taskElement("startFocusSession")?.addEventListener("click", () => {
            taskElement("focusSection")?.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        });

        taskElement("openDailyPlanner")?.addEventListener("click", () => {
            taskElement("dailyPlannerSection")?.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        });
    }


    /* ======================================
       ADVANCED FEATURE REFRESH
    ====================================== */

    function refreshAdvancedTaskFeatures() {
        renderTaskSelectors();
        renderAnalytics();
        renderHistory("completed");
        renderLocalReminders();
        renderDailyPlan();
        renderFocusStatistics();
    }


    /* ======================================
       CLEANUP
    ====================================== */

    window.addEventListener("beforeunload", () => {
        if (focusInterval) {
            window.clearInterval(focusInterval);
        }
    });


    /* ======================================
       END OF TASKS.JS
    ====================================== */

})();


   
