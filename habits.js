/* ==========================================
   LIFETRACK HABITS & ROUTINES
   Potter Tech Creation | 2026
========================================== */
(() => {
    "use strict";

    const db = window.lifeTrackSupabase;
    const state = {
        user: null,
        plan: "standard",
        habits: [],
        logs: [],
        routines: [],
        routineLogs: [],
        today: localDate(new Date()),
        activeTab: "today",
        calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        selectedCalendarDate: localDate(new Date()),
        progressDate: localDate(new Date())
    };

    const $ = id => document.getElementById(id);
    const ranks = { standard: 1, advanced: 2, pro: 3 };
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    function localDate(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }

    function fromDate(value) {
        const [year, month, day] = value.split("-").map(Number);
        return new Date(year, month - 1, day);
    }

    function esc(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
        })[char]);
    }

    function message(text, type = "success") {
        const box = $("habits-message");
        box.textContent = text;
        box.className = `message show ${type}`;
        clearTimeout(message.timer);
        message.timer = setTimeout(() => {
            box.className = "message";
            box.textContent = "";
        }, 5000);
    }

    function planAllowed(required, feature) {
        if ((ranks[state.plan] || 1) >= ranks[required]) return true;
        message(`${feature} requires the ${required[0].toUpperCase()}${required.slice(1)} plan.`, "error");
        return false;
    }

    function showTab(name) {
        state.activeTab = name;
        document.querySelectorAll(".tab").forEach(button => {
            button.classList.toggle("active", button.dataset.tab === name);
        });
        document.querySelectorAll(".panel").forEach(panel => {
            panel.classList.toggle("active", panel.id === `panel-${name}`);
        });
        if (name === "calendar") loadCalendar();
        if (name === "insights") loadInsights();
        if (name === "templates") renderTemplates();
        if (name === "journal") loadReflections();
    }

    async function setupShell(user) {
        let profile = {};
        try {
            const result = await db.from("profiles")
                .select("username, full_name")
                .eq("id", user.id)
                .maybeSingle();
            if (result.error) throw result.error;
            profile = result.data || {};
        } catch (error) {
            console.warn("LifeTrack profile lookup skipped:", error.message);
        }

        $("app-container").classList.add("ready");
        $("app-loading").style.display = "none";

        const metadata = user.user_metadata || {};
        const name = profile.username || profile.full_name || metadata.username || metadata.full_name || user.email?.split("@")[0] || "Member";
        const initial = name.trim().charAt(0).toUpperCase() || "U";

        ["sidebar-user-name"].forEach(id => $(id).textContent = name);
        ["profile-avatar", "topbar-avatar"].forEach(id => $(id).textContent = initial);
        $("sidebar-user-plan").textContent = `${state.plan.toUpperCase()} MEMBERSHIP`;
        const extendedInsights = $("insight-period").querySelector('option[value="90"]');
        if (extendedInsights) extendedInsights.disabled = state.plan !== "pro";
        $("subscription-plan").textContent = `${state.plan[0].toUpperCase()}${state.plan.slice(1)} Plan`;
        const expiry = user.subscription?.ends_at;
        $("subscription-expiry").textContent = expiry
            ? `Expires ${new Date(expiry).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}`
            : "Active subscription";
        $("today-date-label").textContent = new Date().toLocaleDateString("en-KE", {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });

        const theme = localStorage.getItem("lifetrack-theme") || "light";
        document.body.classList.toggle("dark-theme", theme === "dark");
        document.querySelectorAll(".theme-icon").forEach(icon => icon.textContent = theme === "dark" ? "☀" : "◐");

        document.querySelectorAll(".theme-toggle").forEach(button => {
            button.addEventListener("click", () => {
                const dark = !document.body.classList.contains("dark-theme");
                document.body.classList.toggle("dark-theme", dark);
                localStorage.setItem("lifetrack-theme", dark ? "dark" : "light");
                document.querySelectorAll(".theme-icon").forEach(icon => icon.textContent = dark ? "☀" : "◐");
            });
        });

        const sidebar = $("sidebar");
        const overlay = $("sidebar-overlay");
        $("menu-toggle").addEventListener("click", () => {
            sidebar.classList.add("open");
            overlay.classList.add("active");
            document.body.style.overflow = "hidden";
        });
        const closeSidebar = () => {
            sidebar.classList.remove("open");
            overlay.classList.remove("active");
            document.body.style.overflow = "";
        };
        overlay.addEventListener("click", closeSidebar);
        document.querySelectorAll(".app-navigation .nav-link").forEach(link => link.addEventListener("click", closeSidebar));

        // auth-guard.js already installs the shared sign-out handler.
    }

    function scheduled(habit, dateKey) {
        if (dateKey < habit.start_date) return false;
        const day = fromDate(dateKey).getDay();
        if (habit.frequency === "weekdays") return day >= 1 && day <= 5;
        if (habit.frequency === "weekends") return day === 0 || day === 6;
        if (habit.frequency === "weekly") return (habit.weekdays || []).includes(day);
        return true;
    }

    function logFor(habitId, dateKey) {
        return state.logs.find(log => log.habit_id === habitId && log.log_date === dateKey);
    }

    function percent(habit, dateKey) {
        const log = logFor(habit.id, dateKey);
        return Math.min(100, Math.round((Number(log?.amount || 0) / Number(habit.target_value || 1)) * 100));
    }

    function offsetDate(days) {
        const date = new Date();
        date.setDate(date.getDate() + days);
        return localDate(date);
    }

    async function loadData() {
        try {
            const [habits, logs, routines, routineLogs] = await Promise.all([
                db.from("habits").select("*").eq("user_id", state.user.id).order("created_at", { ascending: false }),
                db.from("habit_logs").select("*").eq("user_id", state.user.id).gte("log_date", offsetDate(-100)).lte("log_date", state.today).order("log_date", { ascending: false }),
                db.from("routines").select("*, routine_items(*)").eq("user_id", state.user.id).order("created_at", { ascending: false }),
                db.from("routine_item_logs").select("*").eq("user_id", state.user.id).gte("log_date", offsetDate(-100)).lte("log_date", state.today)
            ]);
            if (habits.error) throw habits.error;
            if (logs.error) throw logs.error;
            if (routines.error) throw routines.error;
            if (routineLogs.error) throw routineLogs.error;
            state.habits = habits.data || [];
            state.logs = logs.data || [];
            state.routines = (routines.data || []).map(routine => ({
                ...routine,
                routine_items: (routine.routine_items || []).sort((a, b) => a.position - b.position)
            }));
            state.routineLogs = routineLogs.data || [];
            renderAll();
            if (state.activeTab === "calendar") await loadCalendar();
        } catch (error) {
            console.error("LifeTrack habits load:", error);
            message("Unable to load habits. Confirm that habits_setup.sql has been run in Supabase.", "error");
            $("today-list").innerHTML = `<div class="empty">Habit data is not available. Run the supplied Supabase setup script, then refresh.</div>`;
        }
    }

    function streak(habit) {
        const cursor = new Date();
        if (scheduled(habit, state.today) && percent(habit, state.today) < 100) cursor.setDate(cursor.getDate() - 1);
        let count = 0;
        for (let i = 0; i < 366; i++) {
            const key = localDate(cursor);
            if (key < habit.start_date) break;
            if (!scheduled(habit, key)) {
                cursor.setDate(cursor.getDate() - 1);
                continue;
            }
            if (percent(habit, key) >= 100) {
                count++;
                cursor.setDate(cursor.getDate() - 1);
            } else break;
        }
        return count;
    }

    function renderAll() {
        renderStats();
        renderToday();
        renderLibrary();
        renderRoutines();
    }

    function renderStats() {
        const active = state.habits.filter(habit => habit.status === "active");
        const dueToday = active.filter(habit => scheduled(habit, state.today));
        const doneToday = dueToday.filter(habit => percent(habit, state.today) >= 100).length;
        const todayRate = dueToday.length ? Math.round(doneToday / dueToday.length * 100) : 0;

        $("stat-today").textContent = `${todayRate}%`;
        $("stat-today-bar").style.width = `${todayRate}%`;
        $("stat-today-detail").textContent = `${doneToday} of ${dueToday.length} scheduled habits`;
        $("stat-active").textContent = active.length;

        $("stat-streak").innerHTML = `${active.reduce((best, habit) => Math.max(best, streak(habit)), 0)} <small>days</small>`;

        let due = 0;
        let done = 0;
        const start = new Date();
        start.setDate(start.getDate() - 6);
        for (let date = new Date(start); date <= new Date(); date.setDate(date.getDate() + 1)) {
            const key = localDate(date);
            active.forEach(habit => {
                if (!scheduled(habit, key)) return;
                due++;
                if (percent(habit, key) >= 100) done++;
            });
        }
        $("stat-week").textContent = `${due ? Math.round(done / due * 100) : 0}%`;
        $("stat-week-detail").textContent = `${done} of ${due} scheduled check-ins`;
        $("today-count").textContent = `${dueToday.length} ${dueToday.length === 1 ? "habit" : "habits"}`;
    }

    function renderToday() {
        const due = state.habits.filter(habit => habit.status === "active" && scheduled(habit, state.today));
        $("today-list").innerHTML = due.length ? due.map(habit => {
            const value = percent(habit, state.today);
            const complete = value >= 100;
            return `<article class="habit-row"><div class="habit-symbol">${esc(habit.name.charAt(0).toUpperCase())}</div><div class="habit-main"><strong>${esc(habit.name)}</strong><small>${esc(habit.category)} · Target: ${esc(habit.target_value)} ${esc(habit.target_unit)} · ${value}%</small><div class="mini-track"><i style="width:${value}%"></i></div></div><button class="check-btn ${complete ? "done" : ""}" data-progress="${habit.id}">${complete ? "Completed" : logFor(habit.id, state.today) ? "Update" : "Record"}</button></article>`;
        }).join("") : `<div class="empty">No habits are scheduled for today. Create a habit or enjoy a planned rest day.</div>`;

        const routines = state.routines.filter(routine => routine.status === "active" && routineScheduled(routine, state.today));
        $("today-routines").innerHTML = routines.length ? routines.map(routine => {
            const items = routine.routine_items || [];
            const completed = items.filter(item => routineItemDone(item.id, state.today)).length;
            const rate = items.length ? Math.round(completed / items.length * 100) : 0;
            return `<article class="routine-today-card">
                <div class="routine-today-heading"><div><strong>${esc(routine.name)}</strong><small>${esc(routine.start_time || routine.period)} · ${completed}/${items.length} activities</small></div><span class="routine-rate">${rate}%</span></div>
                <div class="routine-progress"><i style="width:${rate}%"></i></div>
                <div class="routine-task-list">${items.map(item => {
                    const done = routineItemDone(item.id, state.today);
                    return `<button type="button" class="routine-task ${done ? "done" : ""}" data-routine-item="${item.id}" data-routine-id="${routine.id}" data-completed="${done}"><span class="task-check">${done ? "✓" : ""}</span><span>${esc(item.title)}</span></button>`;
                }).join("")}</div>
            </article>`;
        }).join("") : `<div class="empty">No routines scheduled for today. Create a routine to organise your day.</div>`;
    }

    function scheduleText(habit) {
        if (habit.frequency === "daily") return "Every day";
        if (habit.frequency === "weekdays") return "Weekdays";
        if (habit.frequency === "weekends") return "Weekends";
        return (habit.weekdays || []).map(day => dayNames[day]).join(", ");
    }

    function renderLibrary() {
        const query = $("habit-search").value.toLowerCase().trim();
        const category = $("category-filter").value;
        const status = $("status-filter").value;
        const filtered = state.habits.filter(habit =>
            `${habit.name} ${habit.description || ""}`.toLowerCase().includes(query) &&
            (!category || habit.category === category) &&
            (status === "all" || habit.status === status)
        );

        $("habit-library").innerHTML = filtered.length ? filtered.map(habit => `
            <article class="library-card">
                <div class="card-top"><div><h3>${esc(habit.name)}</h3><span class="tag">${esc(habit.category)}</span></div><span class="pill">${esc(habit.status)}</span></div>
                <p>${esc(habit.description || "No description added.")}</p>
                <div class="card-meta"><span>${esc(scheduleText(habit))}</span><span>Target: ${esc(habit.target_value)} ${esc(habit.target_unit)}</span><span>Streak: ${streak(habit)} days</span></div>
                <div class="card-actions"><button class="action-btn" data-edit-habit="${habit.id}">Edit</button>${habit.status === "active" ? `<button class="action-btn" data-habit-status="${habit.id}" data-status="paused">Pause</button>` : `<button class="action-btn" data-habit-status="${habit.id}" data-status="active">Resume</button>`}<button class="action-btn" data-habit-status="${habit.id}" data-status="archived">Archive</button></div>
            </article>`).join("") : `<div class="empty">No habits match these filters.</div>`;
    }

    function routineItemDone(itemId, dateKey) {
        return state.routineLogs.some(log => log.routine_item_id === itemId && log.log_date === dateKey && log.is_completed);
    }

    function routineScheduled(routine, dateKey) {
        return !(routine.weekdays || []).length || routine.weekdays.includes(fromDate(dateKey).getDay());
    }

    async function toggleRoutineItem(itemId, routineId, currentlyDone) {
        const existing = state.routineLogs.find(log => log.routine_item_id === itemId && log.log_date === state.today);
        const nextDone = !currentlyDone;
        const payload = {
            user_id: state.user.id,
            routine_id: routineId,
            routine_item_id: itemId,
            log_date: state.today,
            is_completed: nextDone,
            completed_at: nextDone ? new Date().toISOString() : null
        };
        try {
            const result = existing
                ? await db.from("routine_item_logs").update(payload).eq("id", existing.id).eq("user_id", state.user.id)
                : await db.from("routine_item_logs").insert(payload);
            if (result.error) throw result.error;
            await loadData();
        } catch (error) {
            console.error("Routine activity update failed:", error);
            message(error.message || "Unable to update this routine activity.", "error");
        }
    }

    function renderRoutines() {
        $("routine-library").innerHTML = state.routines.length ? state.routines.map(routine => `
            <article class="library-card">
                <div class="card-top"><div><h3>${esc(routine.name)}</h3><span class="tag">${esc(routine.period)}</span></div><span class="pill">${esc(routine.status)}</span></div>
                <p>${esc(routine.description || "A personal routine.")}</p>
                <ol class="routine-items">${(routine.routine_items || []).map(item => `<li><span>${String(item.position).padStart(2, "0")}</span>${esc(item.title)}</li>`).join("")}</ol>
                <div class="card-meta"><span>${esc(routine.start_time || "Flexible start")}</span><span>${esc((routine.weekdays || []).map(day => dayNames[day]).join(", "))}</span></div>
                <div class="card-actions"><button class="action-btn" data-edit-routine="${routine.id}">Edit</button><button class="action-btn" data-routine-status="${routine.id}" data-status="${routine.status === "active" ? "paused" : "active"}">${routine.status === "active" ? "Pause" : "Resume"}</button><button class="action-btn" data-routine-status="${routine.id}" data-status="archived">Archive</button></div>
            </article>`).join("") : `<div class="empty">No routines created yet. Start with a simple morning, work or evening routine.</div>`;
    }

    function checkedDays(container) {
        return [...container.querySelectorAll("input:checked")].map(input => Number(input.value));
    }

    function setDays(container, selected) {
        container.querySelectorAll("input").forEach(input => {
            input.checked = selected.includes(Number(input.value));
        });
    }

    function openHabit(habit = null) {
        $("habit-form").reset();
        $("habit-id").value = habit?.id || "";
        $("habit-modal-title").textContent = habit ? "Edit habit" : "Create a habit";
        $("habit-name").value = habit?.name || "";
        $("habit-description").value = habit?.description || "";
        $("habit-category").value = habit?.category || "Personal growth";
        $("habit-difficulty").value = habit?.difficulty || "moderate";
        $("habit-frequency").value = habit?.frequency || "daily";
        $("habit-start").value = habit?.start_date || state.today;
        $("habit-target").value = habit?.target_value || 1;
        $("habit-unit").value = habit?.target_unit || "times";
        $("habit-time").value = habit?.preferred_time || "";
        $("habit-cue").value = habit?.cue || "";
        $("habit-reward").value = habit?.reward || "";
        setDays($("habit-weekdays"), habit?.weekdays || [1,2,3,4,5,6,0]);
        $("weekday-field").style.display = $("habit-frequency").value === "weekly" ? "grid" : "none";
        $("habit-dialog").showModal();
    }

    async function saveHabit(event) {
        event.preventDefault();
        const id = $("habit-id").value;
        const frequency = $("habit-frequency").value;
        const days = checkedDays($("habit-weekdays"));
        if (frequency === "weekly" && !days.length) {
            message("Choose at least one day for this weekly habit.", "error");
            return;
        }
        const payload = {
            user_id: state.user.id,
            name: $("habit-name").value.trim(),
            description: $("habit-description").value.trim() || null,
            category: $("habit-category").value,
            difficulty: $("habit-difficulty").value,
            frequency,
            weekdays: frequency === "weekly" ? days : frequency === "weekdays" ? [1,2,3,4,5] : frequency === "weekends" ? [0,6] : [0,1,2,3,4,5,6],
            start_date: $("habit-start").value,
            target_value: Number($("habit-target").value),
            target_unit: $("habit-unit").value.trim() || "times",
            preferred_time: $("habit-time").value || null,
            cue: $("habit-cue").value.trim() || null,
            reward: $("habit-reward").value.trim() || null,
            status: id ? (state.habits.find(habit => habit.id === id)?.status || "active") : "active"
        };
        if (!payload.name || !payload.start_date || !Number.isFinite(payload.target_value) || payload.target_value <= 0) {
            message("Enter a habit name, start date and a target greater than zero.", "error");
            return;
        }
        $("save-habit").disabled = true;
        try {
            const result = id
                ? await db.from("habits").update(payload).eq("id", id).eq("user_id", state.user.id)
                : await db.from("habits").insert(payload);
            if (result.error) throw result.error;
            $("habit-dialog").close();
            message(id ? "Habit updated." : "Your habit has been created.");
            await loadData();
        } catch (error) {
            console.error(error);
            message(error.message || "Unable to save this habit.", "error");
        } finally {
            $("save-habit").disabled = false;
        }
    }

    function openProgress(habitId, dateKey = state.today) {
        const habit = state.habits.find(item => item.id === habitId);
        if (!habit) return;
        state.progressDate = dateKey;
        const log = logFor(habitId, dateKey);
        $("progress-form").reset();
        $("progress-habit-id").value = habitId;
        $("progress-title").textContent = habit.name;
        $("progress-subtitle").textContent = `Record what you completed on ${fromDate(dateKey).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })}.`;
        $("progress-amount").value = log?.amount ?? habit.target_value;
        $("progress-note").value = log?.note || "";
        $("progress-dialog").showModal();
    }

    async function saveProgress(event) {
        event.preventDefault();
        const habitId = $("progress-habit-id").value;
        const habit = state.habits.find(item => item.id === habitId);
        const amount = Number($("progress-amount").value);
        if (!habit || !Number.isFinite(amount) || amount < 0) {
            message("Enter a valid progress amount.", "error");
            return;
        }
        const existing = logFor(habitId, state.progressDate);
        const payload = {
            user_id: state.user.id,
            habit_id: habitId,
            log_date: state.progressDate,
            amount,
            status: amount >= Number(habit.target_value) ? "completed" : amount > 0 ? "partial" : "skipped",
            note: $("progress-note").value.trim() || null
        };
        $("save-progress").disabled = true;
        try {
            const result = existing
                ? await db.from("habit_logs").update(payload).eq("id", existing.id).eq("user_id", state.user.id)
                : await db.from("habit_logs").insert(payload);
            if (result.error) throw result.error;
            $("progress-dialog").close();
            message(payload.status === "completed" ? "Habit marked as completed. Well done." : "Your progress has been saved.");
            await loadData();
        } catch (error) {
            console.error(error);
            message(error.message || "Unable to save progress.", "error");
        } finally {
            $("save-progress").disabled = false;
        }
    }

    async function setHabitStatus(id, status) {
        try {
            const { error } = await db.from("habits").update({ status }).eq("id", id).eq("user_id", state.user.id);
            if (error) throw error;
            message(status === "archived" ? "Habit archived. Its history is preserved." : `Habit ${status}.`);
            await loadData();
        } catch (error) {
            message(error.message || "Unable to update habit.", "error");
        }
    }

    function openRoutine(routine = null) {
        $("routine-form").reset();
        $("routine-id").value = routine?.id || "";
        $("routine-modal-title").textContent = routine ? "Edit routine" : "Create a routine";
        $("routine-name").value = routine?.name || "";
        $("routine-description").value = routine?.description || "";
        $("routine-time").value = routine?.start_time || "";
        $("routine-period").value = routine?.period || "morning";
        $("routine-activities").value = (routine?.routine_items || []).map(item => item.title).join("\n");
        setDays($("routine-weekdays"), routine?.weekdays || [1,2,3,4,5]);
        $("routine-dialog").showModal();
    }

    async function syncRoutineItems(routineId, titles, existingItems = []) {
        const unmatched = new Map(existingItems.map(item => [item.id, item]));
        const updates = [];
        const inserts = [];

        titles.forEach((title, index) => {
            let existing = [...unmatched.values()].find(item =>
                item.title.trim().toLowerCase() === title.toLowerCase()
            );

            if (!existing && existingItems[index] && unmatched.has(existingItems[index].id)) {
                existing = existingItems[index];
            }

            if (existing) {
                unmatched.delete(existing.id);
                updates.push({
                    id: existing.id,
                    user_id: state.user.id,
                    routine_id: routineId,
                    title,
                    position: index + 1
                });
            } else {
                inserts.push({
                    user_id: state.user.id,
                    routine_id: routineId,
                    title,
                    position: index + 1
                });
            }
        });

        for (const item of updates) {
            const { error } = await db.from("routine_items")
                .update({ title: item.title, position: item.position })
                .eq("id", item.id)
                .eq("user_id", state.user.id)
                .eq("routine_id", routineId);
            if (error) throw error;
        }

        if (inserts.length) {
            const { error } = await db.from("routine_items").insert(inserts);
            if (error) throw error;
        }

        const removedIds = [...unmatched.keys()];
        if (removedIds.length) {
            const { error } = await db.from("routine_items")
                .delete()
                .in("id", removedIds)
                .eq("user_id", state.user.id)
                .eq("routine_id", routineId);
            if (error) throw error;
        }
    }

    async function saveRoutine(event) {
        event.preventDefault();
        const id = $("routine-id").value;
        const activities = $("routine-activities").value.split("\n").map(item => item.trim()).filter(Boolean);
        const days = checkedDays($("routine-weekdays"));
        if (!activities.length || !days.length) {
            message("Add at least one activity and select at least one routine day.", "error");
            return;
        }
        const existingRoutine = state.routines.find(routine => routine.id === id);
        const payload = {
            user_id: state.user.id,
            name: $("routine-name").value.trim(),
            description: $("routine-description").value.trim() || null,
            start_time: $("routine-time").value || null,
            period: $("routine-period").value,
            weekdays: days,
            status: existingRoutine?.status || "active"
        };
        $("save-routine").disabled = true;
        try {
            let routineId = id;
            if (id) {
                const update = await db.from("routines").update(payload)
                    .eq("id", id).eq("user_id", state.user.id);
                if (update.error) throw update.error;
            } else {
                const insert = await db.from("routines").insert(payload).select("id").single();
                if (insert.error) throw insert.error;
                routineId = insert.data.id;
            }

            await syncRoutineItems(
                routineId,
                activities,
                existingRoutine?.routine_items || []
            );

            $("routine-dialog").close();
            message(id ? "Routine updated. Existing check-off history was preserved where activities remained." : "Your routine has been created.");
            await loadData();
        } catch (error) {
            console.error(error);
            message(error.message || "Unable to save routine.", "error");
        } finally {
            $("save-routine").disabled = false;
        }
    }

    async function setRoutineStatus(id, status) {
        try {
            const { error } = await db.from("routines").update({ status }).eq("id", id).eq("user_id", state.user.id);
            if (error) throw error;
            message(`Routine ${status}.`);
            await loadData();
        } catch (error) {
            message(error.message || "Unable to update routine.", "error");
        }
    }

    async function loadCalendar() {
        const year = state.calendarMonth.getFullYear();
        const month = state.calendarMonth.getMonth();
        const monthStart = localDate(new Date(year, month, 1));
        const monthEnd = localDate(new Date(year, month + 1, 0));
        $("calendar-month-label").textContent = state.calendarMonth.toLocaleDateString("en-KE", { month: "long", year: "numeric" });

        try {
            const { data, error } = await db.from("habit_logs").select("*")
                .eq("user_id", state.user.id)
                .gte("log_date", monthStart)
                .lte("log_date", monthEnd);
            if (error) throw error;
            state.logs = state.logs.filter(log => log.log_date < monthStart || log.log_date > monthEnd)
                .concat(data || []);
            renderCalendar();
        } catch (error) {
            console.error("Habit calendar load failed:", error);
            $("habit-calendar").innerHTML = `<div class="empty">Unable to load this month's records.</div>`;
            message("Unable to load the habit calendar.", "error");
        }
    }

    function renderCalendar() {
        const year = state.calendarMonth.getFullYear();
        const month = state.calendarMonth.getMonth();
        const firstDay = new Date(year, month, 1);
        const offset = (firstDay.getDay() + 6) % 7;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        let cells = "";

        for (let blank = 0; blank < offset; blank++) {
            cells += `<span class="calendar-blank" aria-hidden="true"></span>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const key = localDate(new Date(year, month, day));
            const activeHabits = state.habits.filter(habit => habit.status === "active" && scheduled(habit, key));
            const done = activeHabits.filter(habit => percent(habit, key) >= 100).length;
            const partial = activeHabits.some(habit => {
                const log = logFor(habit.id, key);
                return log && log.status === "partial";
            });
            const future = key > state.today;
            let status = "calendar-rest";
            if (future && activeHabits.length) status = "calendar-future";
            else if (activeHabits.length && done === activeHabits.length) status = "calendar-complete";
            else if (activeHabits.length && (done > 0 || partial)) status = "calendar-partial";
            else if (activeHabits.length) status = "calendar-missed";
            const selected = key === state.selectedCalendarDate ? "selected" : "";
            const today = key === state.today ? "today" : "";
            cells += `<button type="button" class="calendar-day ${status} ${selected} ${today}" data-calendar-date="${key}" aria-label="${key}: ${done} completed of ${activeHabits.length} scheduled habits"><span>${day}</span>${activeHabits.length ? `<small>${done}/${activeHabits.length}</small>` : ""}</button>`;
        }

        $("habit-calendar").innerHTML = cells;
        renderCalendarDetails();
    }

    function renderCalendarDetails() {
        const key = state.selectedCalendarDate;
        const date = fromDate(key);
        $("calendar-detail-title").textContent = date.toLocaleDateString("en-KE", {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });
        const due = state.habits.filter(habit => habit.status === "active" && scheduled(habit, key));
        $("calendar-detail-subtitle").textContent = `${due.length} scheduled ${due.length === 1 ? "habit" : "habits"} on this date.`;
        if (!due.length) {
            $("calendar-day-detail").innerHTML = `<div class="empty">No active habits were scheduled for this date.</div>`;
            return;
        }
        $("calendar-day-detail").innerHTML = due.map(habit => {
            const log = logFor(habit.id, key);
            const value = percent(habit, key);
            const status = value >= 100 ? "Completed" : log?.status === "skipped" ? "Skipped" : log ? "In progress" : key > state.today ? "Upcoming" : "Not recorded";
            const canEdit = key <= state.today;
            return `<article class="habit-row"><div class="habit-symbol">${esc(habit.name.charAt(0).toUpperCase())}</div><div class="habit-main"><strong>${esc(habit.name)}</strong><small>${esc(status)} · ${value}% of target</small><div class="mini-track"><i style="width:${value}%"></i></div></div>${canEdit ? `<button type="button" class="check-btn" data-calendar-progress="${habit.id}" data-date="${key}">${log ? "Correct" : "Record"}</button>` : ""}</article>`;
        }).join("");
    }

    function changeCalendarMonth(amount) {
        state.calendarMonth = new Date(
            state.calendarMonth.getFullYear(),
            state.calendarMonth.getMonth() + amount,
            1
        );
        state.selectedCalendarDate = localDate(state.calendarMonth);
        loadCalendar();
    }

    const habitTemplates = [
        { name: "Read every day", description: "Build a steady reading practice with a manageable daily target.", category: "Learning", difficulty: "easy", frequency: "daily", target_value: 20, target_unit: "minutes", preferred_time: "evening", cue: "After dinner" },
        { name: "Morning movement", description: "Add gentle movement to the beginning of your day.", category: "Fitness", difficulty: "easy", frequency: "weekdays", target_value: 15, target_unit: "minutes", preferred_time: "morning", cue: "After waking up" },
        { name: "Drink water", description: "Create regular opportunities to hydrate throughout the day.", category: "Health", difficulty: "easy", frequency: "daily", target_value: 6, target_unit: "glasses", preferred_time: "morning", cue: "With each meal" },
        { name: "Plan the day", description: "Choose a few priorities and make the next steps clear.", category: "Productivity", difficulty: "easy", frequency: "weekdays", target_value: 10, target_unit: "minutes", preferred_time: "morning", cue: "Before starting work" },
        { name: "Review spending", description: "Record what came in and what went out, then review your balance.", category: "Finance", difficulty: "moderate", frequency: "daily", target_value: 5, target_unit: "minutes", preferred_time: "evening", cue: "At the end of the day" },
        { name: "Quiet reflection", description: "Set aside intentional time for prayer, gratitude or personal reflection.", category: "Faith", difficulty: "easy", frequency: "daily", target_value: 10, target_unit: "minutes", preferred_time: "morning", cue: "After waking up" },
        { name: "Practise a skill", description: "Make small, regular progress on a skill you want to develop.", category: "Learning", difficulty: "moderate", frequency: "weekdays", target_value: 25, target_unit: "minutes", preferred_time: "afternoon", cue: "After lunch" },
        { name: "Evening reset", description: "Prepare your space and choose one priority for tomorrow.", category: "Personal growth", difficulty: "easy", frequency: "daily", target_value: 10, target_unit: "minutes", preferred_time: "evening", cue: "Before bedtime" }
    ];

    function renderTemplates() {
        $("habit-templates").innerHTML = habitTemplates.map((template, index) => `
            <article class="library-card template-card">
                <div class="card-top"><div><h3>${esc(template.name)}</h3><span class="tag">${esc(template.category)}</span></div><span class="pill">Starter plan</span></div>
                <p>${esc(template.description)}</p>
                <div class="card-meta"><span>${esc(scheduleText(template))}</span><span>${esc(template.target_value)} ${esc(template.target_unit)}</span><span>${esc(template.preferred_time)}</span></div>
                <div class="card-actions"><button type="button" class="btn primary small" data-use-template="${index}">Use this template</button></div>
            </article>
        `).join("");
    }

    async function exportHabitHistory() {
        try {
            const { data, error } = await db.from("habit_logs").select("habit_id, log_date, amount, status, note")
                .eq("user_id", state.user.id)
                .order("log_date", { ascending: false });
            if (error) throw error;
            const names = new Map(state.habits.map(habit => [habit.id, habit.name]));
            const rows = [["Date", "Habit", "Amount", "Status", "Note"], ...(data || []).map(log => [
                log.log_date, names.get(log.habit_id) || log.habit_id, log.amount, log.status, log.note || ""
            ])];
            const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
            const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `lifetrack-habit-history-${state.today}.csv`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(url);
            message("Your habit history export is ready.");
        } catch (error) {
            console.error("Habit export failed:", error);
            message("Unable to export your habit history.", "error");
        }
    }

    async function loadInsights() {
        if (!planAllowed("advanced", "Detailed habit insights")) {
            $("activity-chart").innerHTML = `<div class="empty">Detailed analytics are available on Advanced and Pro.</div>`;
            $("performance-list").innerHTML = "";
            return;
        }
        const days = Number($("insight-period").value || 30);
        try {
            const { data, error } = await db.rpc("get_habit_insights", {
                p_days: days,
                p_through_date: state.today
            });
            if (error) throw error;

            $("insight-rate").textContent = `${data.completionRate || 0}%`;
            $("insight-done").textContent = data.totalCompleted || 0;
            $("insight-due").textContent = data.totalScheduled || 0;

            const daysData = data.byDay || [];
            $("activity-chart").innerHTML = daysData.length
                ? daysData.map(point => {
                    const date = fromDate(point.activityDate);
                    const label = date.toLocaleDateString("en", { day: "numeric", month: "short" });
                    return `<div class="chart-day"><div class="chart-bar"><i style="height:${point.rate}%"></i></div><small>${esc(label)}</small></div>`;
                }).join("")
                : `<div class="empty">No scheduled activity in this period.</div>`;

            const habitsData = data.byHabit || [];
            $("performance-list").innerHTML = habitsData.length
                ? habitsData.map(item => `<div class="performance-row"><strong>${esc(item.name)}</strong><div class="performance-track"><i style="width:${item.rate}%"></i></div><small>${item.rate}%</small></div>`).join("")
                : `<div class="empty">Create active habits to see performance.</div>`;
        } catch (error) {
            console.error("Habit insights error:", error);
            const detail = error.message?.includes("Advanced or Pro")
                ? "Detailed analytics require an active Advanced or Pro subscription."
                : error.message?.includes("90-day insights")
                    ? "The 90-day report is available on the Pro plan."
                    : "Unable to load analytics. Confirm the database function is installed, then refresh.";
            message(detail, "error");
            $("activity-chart").innerHTML = `<div class="empty">${esc(detail)}</div>`;
        }
    }

    async function loadReflections() {
        const { data, error } = await db.from("habit_reflections").select("*")
            .eq("user_id", state.user.id).order("reflection_date", { ascending: false }).limit(50);
        if (error) {
            $("reflection-list").innerHTML = `<div class="empty">Unable to load reflections.</div>`;
            console.error(error);
            return;
        }
        $("reflection-list").innerHTML = data?.length ? data.map(item => `
            <article class="reflection-item"><strong>${esc(item.prompt)}</strong><time>${esc(item.reflection_date)}</time><p>${esc(item.content)}</p></article>
        `).join("") : `<div class="empty">No reflections saved yet. Record your first reflection above.</div>`;
    }

    async function saveReflection(event) {
        event.preventDefault();
        const payload = {
            user_id: state.user.id,
            reflection_date: $("reflection-date").value,
            prompt: $("reflection-prompt").value,
            content: $("reflection-content").value.trim()
        };
        if (!payload.content) return;
        $("save-reflection").disabled = true;
        try {
            const { error } = await db.from("habit_reflections").insert(payload);
            if (error) throw error;
            $("reflection-content").value = "";
            message("Your reflection has been saved privately to your account.");
            await loadReflections();
        } catch (error) {
            message(error.message || "Unable to save reflection.", "error");
        } finally {
            $("save-reflection").disabled = false;
        }
    }

    function bindEvents() {
        document.querySelectorAll(".tab").forEach(button => button.addEventListener("click", () => showTab(button.dataset.tab)));
        document.querySelectorAll("[data-open-tab]").forEach(button => button.addEventListener("click", () => showTab(button.dataset.openTab)));
        $("add-habit").addEventListener("click", () => openHabit());
        $("add-habit-secondary").addEventListener("click", () => openHabit());
        $("add-routine").addEventListener("click", () => openRoutine());
        $("add-routine-secondary").addEventListener("click", () => openRoutine());
        $("habit-form").addEventListener("submit", saveHabit);
        $("progress-form").addEventListener("submit", saveProgress);
        $("routine-form").addEventListener("submit", saveRoutine);
        $("reflection-form").addEventListener("submit", saveReflection);
        $("refresh").addEventListener("click", loadData);
        $("habit-search").addEventListener("input", renderLibrary);
        $("category-filter").addEventListener("change", renderLibrary);
        $("status-filter").addEventListener("change", renderLibrary);
        $("insight-period").addEventListener("change", loadInsights);
        $("calendar-previous").addEventListener("click", () => changeCalendarMonth(-1));
        $("calendar-next").addEventListener("click", () => changeCalendarMonth(1));
        $("export-history").addEventListener("click", exportHabitHistory);
        $("reflection-date").value = state.today;
        $("habit-start").value = state.today;
        $("habit-frequency").addEventListener("change", () => {
            $("weekday-field").style.display = $("habit-frequency").value === "weekly" ? "grid" : "none";
        });
        document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));

        document.addEventListener("click", event => {
            const progress = event.target.closest("[data-progress]");
            if (progress) openProgress(progress.dataset.progress);
            const editHabit = event.target.closest("[data-edit-habit]");
            if (editHabit) openHabit(state.habits.find(habit => habit.id === editHabit.dataset.editHabit));
            const habitStatus = event.target.closest("[data-habit-status]");
            if (habitStatus) setHabitStatus(habitStatus.dataset.habitStatus, habitStatus.dataset.status);
            const editRoutine = event.target.closest("[data-edit-routine]");
            if (editRoutine) openRoutine(state.routines.find(routine => routine.id === editRoutine.dataset.editRoutine));
            const routineStatus = event.target.closest("[data-routine-status]");
            if (routineStatus) setRoutineStatus(routineStatus.dataset.routineStatus, routineStatus.dataset.status);
            const calendarDate = event.target.closest("[data-calendar-date]");
            if (calendarDate) {
                state.selectedCalendarDate = calendarDate.dataset.calendarDate;
                renderCalendar();
            }
            const calendarProgress = event.target.closest("[data-calendar-progress]");
            if (calendarProgress) openProgress(calendarProgress.dataset.calendarProgress, calendarProgress.dataset.date);
            const templateButton = event.target.closest("[data-use-template]");
            if (templateButton) {
                const template = habitTemplates[Number(templateButton.dataset.useTemplate)];
                if (template) openHabit(template);
            }
            const routineItem = event.target.closest("[data-routine-item]");
            if (routineItem) toggleRoutineItem(
                routineItem.dataset.routineItem,
                routineItem.dataset.routineId,
                routineItem.dataset.completed === "true"
            );
        });
    }

    async function start(user) {
        if (!user || state.user) return;
        state.user = user;
        state.plan = String(user.plan || user.subscription?.plan || "standard").toLowerCase();
        await setupShell(user);
        bindEvents();
        await loadData();
    }

    document.addEventListener("lifetrack:ready", event => start(event.detail));
    if (window.lifeTrackUser) start(window.lifeTrackUser);

    if (!db) {
        console.error("LifeTrack: Supabase client unavailable.");
        message("Supabase is unavailable. Check supabase.js and refresh.", "error");
    }
})();
