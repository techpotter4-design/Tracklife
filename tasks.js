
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
        loadLocalFocusData();
        loadTasks();
    }

    document.addEventListener("lifetrack:ready", event => {
        initializePage(event.detail);
    });

    if (window.lifeTrackUser) {
        initializePage(window.lifeTrackUser);
    }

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

        try {
            const { data, error } = await supabase
                .from("lifetrack_tasks")
                .select("*")
                .eq("user_id", currentUser.id)
                .order("task_date", { ascending: true })
                .order("created_at", { ascending: false });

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
                        <p>Check your connection and try again.</p>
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

   