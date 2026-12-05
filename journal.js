
/* =========================================================
   LIFETRACK — WELLBEING JOURNAL
   Potter Tech Creation | 2026

   Features:
   - Authenticated Supabase account integration
   - Standard / Advanced / Pro feature gating
   - Journal entry CRUD
   - Daily wellbeing check-ins
   - Search, filters, favourites and history
   - Guided reflection tools
   - Custom Pro templates
   - Charts, export and data deletion
   - Account-specific local writing preferences

   IMPORTANT:
   The database remains the authority for access control.
   Client-side tier checks are an additional UI safeguard.
========================================================= */

(() => {
    "use strict";

    /* Prevent duplicate initialization because journal.html
       currently includes this script in both the head and body. */
    if (window.__lifeTrackJournalLoaded) return;
    window.__lifeTrackJournalLoaded = true;

    const supabase = window.lifeTrackSupabase;

    const $ = id => document.getElementById(id);

    const state = {
        user: null,
        plan: "standard",
        profile: null,

        entries: [],
        checkins: [],
        templates: [],

        editingId: null,
        viewingId: null,
        activeTag: "all",
        historyLimit: 20,

        charts: {},
        confirmAction: null,

        preferences: {
            defaultMood: "",
            editorSize: "medium",
            autosave: true,
            confirmDelete: true
        },

        prompts: [
            "What has been taking up the most space in your mind today?",
            "What is one thing you need more of in your life right now?",
            "What felt difficult today, and what did you learn from it?",
            "What is one small thing you did well today?",
            "What is something you have been avoiding and why?",
            "What would make tomorrow a little easier?",
            "What are you grateful for, even if today was difficult?",
            "What do you wish someone understood about your day?",
            "What is within your control right now?",
            "What is one thing you can let go of today?"
        ]
    };

    const PLAN_LEVEL = {
        standard: 1,
        advanced: 2,
        pro: 3
    };

    const ENTRY_TYPES = [
        "free_write",
        "daily_reflection",
        "gratitude",
        "thought_record",
        "expressive_writing",
        "self_compassion",
        "letter",
        "dream",
        "idea",
        "decision",
        "prayer_reflection",
        "memory",
        "work_reflection",
        "relationship_reflection",
        "other"
    ];

    const TYPE_LABELS = {
        free_write: "Free writing",
        daily_reflection: "Daily reflection",
        gratitude: "Gratitude",
        thought_record: "CBT thought record",
        expressive_writing: "Expressive writing",
        self_compassion: "Self-compassion",
        letter: "Letter",
        dream: "Dream",
        idea: "Idea",
        decision: "Decision",
        prayer_reflection: "Prayer reflection",
        memory: "Memory",
        work_reflection: "Work reflection",
        relationship_reflection: "Relationship reflection",
        other: "Personal reflection"
    };

    const GUIDED_PROMPTS = {
        thought_record: [
            ["Situation", "What happened? Describe the situation as objectively as possible."],
            ["Feelings", "What emotions did you experience? How strong were they from 1 to 10?"],
            ["Automatic thought", "What thought immediately came into your mind?"],
            ["Evidence supporting the thought", "What facts seem to support this thought?"],
            ["Evidence against the thought", "What facts or experiences do not support it?"],
            ["Balanced thought", "What is a more realistic and balanced way to view the situation?"],
            ["Emotional change", "How do you feel after considering the balanced thought?"]
        ],

        self_compassion: [
            ["What happened?", "Describe what has been difficult."],
            ["What am I feeling?", "Name the feelings without judging yourself."],
            ["What would I tell a friend?", "Imagine someone you care about is experiencing this."],
            ["What do I need?", "What kind of care, support or patience do you need?"],
            ["One kind next step", "What is one gentle and realistic action you can take?"]
        ],

        daily_reflection: [
            ["What happened today?", "Describe the moments that mattered."],
            ["What went well?", "Notice progress, effort or something meaningful."],
            ["What was difficult?", "What challenged you today?"],
            ["What did I learn?", "What would you like to remember?"],
            ["Tomorrow", "What is one realistic intention for tomorrow?"]
        ],

        gratitude: [
            ["Something I appreciate", "What is one thing you appreciate today?"],
            ["Someone I appreciate", "Who made a positive difference?"],
            ["A small moment", "What ordinary moment brought you comfort or joy?"]
        ],

        stress_reflection: [
            ["Stressful situation", "What was happening?"],
            ["Warning signs", "What thoughts, feelings or physical sensations did you notice?"],
            ["My response", "How did you respond?"],
            ["What I needed", "What would have helped in that moment?"],
            ["Next time", "What practical response could you try?"]
        ],

        behavior_reflection: [
            ["What did I do?", "Describe the behaviour without labelling yourself."],
            ["What happened before?", "What was the situation or trigger?"],
            ["What happened after?", "What were the immediate consequences?"],
            ["What was I seeking?", "What need or feeling might have influenced it?"],
            ["A better next step", "What alternative action could you try?"]
        ],

        weekly_review: [
            ["My week", "What were the important events this week?"],
            ["Progress", "What did I move forward, even slightly?"],
            ["Challenges", "What made the week difficult?"],
            ["Patterns", "What repeated situations or feelings did I notice?"],
            ["Next week", "What are my priorities for the coming week?"]
        ]
    };

    const DB_TYPE_MAP = {
    free_write: "free_write",
    daily_reflection: "daily_reflection",
    gratitude: "gratitude",
    thought_record: "thought_record",
    expressive_writing: "expressive_writing",
    self_compassion: "self_compassion",
    letter: "letter",
    dream: "dream",
    idea: "idea",
    decision: "decision",
    prayer_reflection: "prayer_reflection",
    memory: "memory",
    work_reflection: "work_reflection",
    relationship_reflection: "relationship_reflection",

    // These types are supported by the database.
    stress_reflection: "stress_reflection",
    behavior_reflection: "behavior_reflection",
    weekly_review: "weekly_review",
    custom: "custom",

    // No separate database type exists for this one.
    goal_reflection: "other",
    other: "other"
};

    /* =====================================================
       GENERAL HELPERS
    ===================================================== */

    function setText(id, value) {
        const el = $(id);
        if (el) el.textContent = String(value ?? "");
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function escapeAttr(value) {
        return escapeHTML(value).replace(/`/g, "&#96;");
    }

    function dateKey(date = new Date()) {
        const d = new Date(date);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function formatDate(value, options = {}) {
        if (!value) return "—";

        const date = new Date(value + (
            /^\d{4}-\d{2}-\d{2}$/.test(value) ? "T12:00:00" : ""
        ));

        if (Number.isNaN(date.getTime())) return "—";

        return date.toLocaleDateString("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric",
            ...options
        });
    }

    function startOfDay(date = new Date()) {
        return new Date(
            date.getFullYear(),
            date.getMonth(),
            date.getDate()
        );
    }

    function getPlanName(plan = state.plan) {
        const p = String(plan || "standard").toLowerCase();

        if (p === "pro") return "Pro";
        if (p === "advanced") return "Advanced";

        return "Standard";
    }

    function hasFeature(requiredPlan) {
        return (
            (PLAN_LEVEL[state.plan] || 1) >=
            (PLAN_LEVEL[requiredPlan] || 1)
        );
    }

    function requireFeature(requiredPlan, message = "") {
        if (hasFeature(requiredPlan)) return true;

        showToast(
            message || `${getPlanName(requiredPlan)} access is required for this feature.`,
            true
        );

        return false;
    }

    function getInitials(name) {
        return String(name || "U")
            .trim()
            .split(/\s+/)
            .map(part => part[0])
            .slice(0, 2)
            .join("")
            .toUpperCase() || "U";
    }

    function getLocalStorageKey(name) {
        return `lifetrack-journal-${state.user?.id || "guest"}-${name}`;
    }

    function showToast(message, isError = false) {
        const toast = $("journal-toast");
        const text = $("journal-toast-message");

        if (!toast || !text) {
            console[isError ? "error" : "log"](message);
            return;
        }

        text.textContent = message;
        toast.hidden = false;
        toast.classList.toggle("error", Boolean(isError));

        if (state.toastTimer) {
            clearTimeout(state.toastTimer);
        }

        state.toastTimer = setTimeout(() => {
            toast.hidden = true;
        }, 4500);
    }

    function setBusy(button, busy, label = "Saving...") {
        if (!button) return;

        if (busy) {
            button.dataset.originalText = button.textContent;
            button.disabled = true;
            button.textContent = label;
        } else {
            button.disabled = false;

            if (button.dataset.originalText) {
                button.textContent = button.dataset.originalText;
                delete button.dataset.originalText;
            }
        }
    }

    function showApp() {
        $("app-loading")?.remove();
        $("app-container")?.classList.add("ready");
    }

    function showConnectionStatus() {
        const update = () => {
            const online = navigator.onLine;

            setText(
                "connection-label",
                online ? "Online" : "Offline"
            );

            const dot = document.querySelector(".sync-dot");

            if (dot) {
                dot.style.background = online
                    ? "#22b987"
                    : "#d99b38";
            }
        };

        window.addEventListener("online", update);
        window.addEventListener("offline", update);

        update();
    }

    /* =====================================================
       THEME AND NAVIGATION
    ===================================================== */

    function applyTheme(theme) {
        const dark = theme === "dark";

        document.body.classList.toggle("dark-theme", dark);

        try {
            localStorage.setItem(
                "lifetrack-theme",
                dark ? "dark" : "light"
            );
        } catch (_) {}

        const meta = document.querySelector(
            'meta[name="theme-color"]'
        );

        if (meta) {
            meta.content = dark ? "#101521" : "#f5f6fb";
        }

        if ($("desktop-theme-toggle")) {
            $("desktop-theme-toggle").textContent =
                dark ? "☀" : "◐";
        }

        Object.values(state.charts).forEach(chart => {
            if (chart) updateChartTheme(chart);
        });
    }

    function initializeTheme() {
        let saved = "light";

        try {
            saved = localStorage.getItem("lifetrack-theme") || "light";
        } catch (_) {}

        applyTheme(saved);

        $("desktop-theme-toggle")?.addEventListener("click", () => {
            applyTheme(
                document.body.classList.contains("dark-theme")
                    ? "light"
                    : "dark"
            );
        });
    }

    function initializeNavigation() {
        const sidebar = $("sidebar");
        const overlay = $("sidebar-overlay");

        const close = () => {
            sidebar?.classList.remove("open");
            overlay?.classList.remove("show");
        };

        $("menu-toggle")?.addEventListener("click", () => {
            sidebar?.classList.toggle("open");
            overlay?.classList.toggle("show");
        });

        overlay?.addEventListener("click", close);

        document.querySelectorAll(".nav-link").forEach(link => {
            link.addEventListener("click", close);
        });

        document.querySelectorAll(".workspace-link").forEach(link => {
            link.addEventListener("click", () => {
                document.querySelectorAll(".workspace-link")
                    .forEach(item => item.classList.remove("active"));

                link.classList.add("active");
            });
        });
    }

    /* =====================================================
       ACCOUNT AND SUBSCRIPTION
    ===================================================== */

    async function loadProfile() {
        const { data, error } = await supabase
            .from("profiles")
            .select("username,email")
            .eq("id", state.user.id)
            .maybeSingle();

        if (error) {
            console.warn("Journal profile lookup:", error.message);
        }

        state.profile = data || {};

        const displayName =
            data?.username ||
            state.user.email?.split("@")[0] ||
            "Your account";

        const plan = getPlanName();

        setText("sidebar-user-name", displayName);
        setText("profile-avatar", getInitials(displayName));
        setText("topbar-avatar", getInitials(displayName));
        setText("sidebar-user-plan", `${plan} member`);
        setText("subscription-plan", plan);
        setText("journal-plan-label", `${plan} plan`);

        const expiry = state.user.subscription?.ends_at;

        setText(
            "subscription-expiry",
            expiry
                ? `Renews / expires ${formatDate(expiry)}`
                : "Subscription active"
        );
    }

    function applyTierAccess() {
        document.querySelectorAll("[data-tier]").forEach(element => {
            const required = String(
                element.dataset.tier || "standard"
            ).toLowerCase();

            const allowed = hasFeature(required);

            element.hidden = !allowed;
            element.setAttribute(
                "aria-hidden",
                allowed ? "false" : "true"
            );
        });

        const planLabel = getPlanName();

        setText("journal-plan-label", `${planLabel} plan`);
    }

    /* =====================================================
       ACCOUNT-SPECIFIC PREFERENCES
    ===================================================== */

    function loadPreferences() {
        try {
            const saved = JSON.parse(
                localStorage.getItem(
                    getLocalStorageKey("preferences")
                ) || "{}"
            );

            state.preferences = {
                ...state.preferences,
                ...saved
            };
        } catch (_) {}

        const p = state.preferences;

        if ($("journal-default-mood")) {
            $("journal-default-mood").value = p.defaultMood || "";
        }

        if ($("journal-editor-size")) {
            $("journal-editor-size").value = p.editorSize || "medium";
        }

        if ($("journal-autosave")) {
            $("journal-autosave").checked = p.autosave !== false;
        }

        if ($("journal-confirm-delete")) {
            $("journal-confirm-delete").checked =
                p.confirmDelete !== false;
        }

        applyEditorSize();
    }

    function savePreferences() {
        state.preferences = {
            defaultMood: $("journal-default-mood")?.value || "",
            editorSize: $("journal-editor-size")?.value || "medium",
            autosave: $("journal-autosave")?.checked !== false,
            confirmDelete: $("journal-confirm-delete")?.checked !== false
        };

        try {
            localStorage.setItem(
                getLocalStorageKey("preferences"),
                JSON.stringify(state.preferences)
            );

            applyEditorSize();
            showToast("Your journal preferences have been saved.");
        } catch (error) {
            console.error("Preference saving failed:", error);
            showToast("Could not save preferences on this device.", true);
        }
    }

    function applyEditorSize() {
        const editor = $("entry-content");
        if (!editor) return;

        editor.classList.remove(
            "editor-size-small",
            "editor-size-medium",
            "editor-size-large"
        );

        editor.classList.add(
            `editor-size-${state.preferences.editorSize || "medium"}`
        );
    }

    /* =====================================================
       DATABASE LOADING
    ===================================================== */

    async function loadJournalData() {
        const uid = state.user.id;

        const [entriesResult, checkinsResult, templatesResult] =
            await Promise.all([
                supabase
                    .from("wellbeing_journal_entries")
                    .select("*")
                    .eq("user_id", uid)
                    .order("entry_date", { ascending: false })
                    .order("created_at", { ascending: false })
                    .limit(1000),

                supabase
                    .from("wellbeing_journal_checkins")
                    .select("*")
                    .eq("user_id", uid)
                    .order("checkin_date", { ascending: false })
                    .limit(1000),

                supabase
                    .from("wellbeing_journal_templates")
                    .select("*")
                    .eq("user_id", uid)
                    .order("created_at", { ascending: false })
                    .limit(200)
            ]);

        if (entriesResult.error) {
            throw new Error(
                `Could not load journal entries: ${entriesResult.error.message}`
            );
        }

        if (checkinsResult.error) {
            throw new Error(
                `Could not load check-ins: ${checkinsResult.error.message}`
            );
        }

        state.entries = entriesResult.data || [];
        state.checkins = checkinsResult.data || [];

        if (templatesResult.error) {
            if (
                !/permission|policy|row-level security/i.test(
                    templatesResult.error.message
                )
            ) {
                console.warn(
                    "Template loading:",
                    templatesResult.error.message
                );
            }

            state.templates = [];
        } else {
            state.templates = templatesResult.data || [];
        }

        
        renderEverything();
    }

    /* =====================================================
       OVERVIEW AND STATISTICS
    ===================================================== */

    function renderEverything() {
        renderAllCharts();
        renderStatistics();
        renderRecentEntries();
        renderWeeklySummary();
        renderHistory();
        renderCustomTemplates();
        renderInsights();
    }

    function renderStatistics() {
        const total = state.entries.length;
        const checkins = state.checkins.length;
        const month = dateKey().slice(0, 7);

        const activeDates = new Set();

        state.entries.forEach(entry => {
            if (entry.entry_date?.startsWith(month)) {
                activeDates.add(entry.entry_date);
            }
        });

        state.checkins.forEach(checkin => {
            if (checkin.checkin_date?.startsWith(month)) {
                activeDates.add(checkin.checkin_date);
            }
        });

        const favourites = state.entries.filter(
            entry => entry.is_favorite
        ).length;

        setText("stat-total", total);
        setText("stat-checkins", checkins);
        setText("stat-active-days", activeDates.size);
        setText("stat-favorites", favourites);

        setText(
            "journal-today-date",
            new Date().toLocaleDateString("en-KE", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            })
        );
    }

    function renderRecentEntries() {
        const host = $("recent-entries");
        if (!host) return;

        const recent = state.entries.slice(0, 4);

        if (!recent.length) {
            host.innerHTML = `
                <div class="empty-state">
                    <span>✧</span>
                    <b>Your journal is ready</b>
                    <p>Your latest saved entries will appear here.</p>
                </div>
            `;
            return;
        }

        host.innerHTML = recent.map(entry => `
            <button
                type="button"
                class="recent-entry-row"
                data-open-entry="${escapeAttr(entry.id)}"
            >
                <span class="recent-entry-mark">✧</span>
                <span class="recent-entry-copy">
                    <strong>${escapeHTML(entry.title || "Untitled reflection")}</strong>
                    <small>
                        ${escapeHTML(formatDate(entry.entry_date))}
                        · ${escapeHTML(TYPE_LABELS[entry.entry_type] || "Reflection")}
                    </small>
                </span>
                <span class="recent-entry-arrow">›</span>
            </button>
        `).join("");
    }

    function renderWeeklySummary() {
        const today = startOfDay(new Date());
        const dates = [];

        for (let i = 6; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            dates.push(dateKey(d));
        }

        const entryDates = new Set(
            state.entries.map(entry => entry.entry_date)
        );

        const checkinDates = new Set(
            state.checkins.map(checkin => checkin.checkin_date)
        );

        const activeDates = new Set([
            ...entryDates,
            ...checkinDates
        ]);

        const weekEntries = state.entries.filter(
            entry => dates.includes(entry.entry_date)
        );

        const weekCheckins = state.checkins.filter(
            checkin => dates.includes(checkin.checkin_date)
        );

        const activeCount = dates.filter(
            date => activeDates.has(date)
        ).length;

        setText("week-entry-count", weekEntries.length);
        setText("week-checkin-count", weekCheckins.length);
        setText("week-active-days", activeCount);

        const strip = $("week-activity-strip");

        if (strip) {
            strip.querySelectorAll("[data-day]").forEach(day => {
                const weekday = Number(day.dataset.day);

                const match = dates.find(date => {
                    const d = new Date(date + "T12:00:00");
                    return d.getDay() === weekday;
                });

                day.classList.toggle(
                    "active",
                    Boolean(match && activeDates.has(match))
                );

                day.title = match
                    ? `${formatDate(match)}${activeDates.has(match) ? " · Activity recorded" : " · No activity"}`
                    : "";
            });
        }
    }

    /* =====================================================
       WRITING WORKSPACE
    ===================================================== */

    function setWriterMode(type, prompt = "") {
        const select = $("entry-type");
        if (!select) return;

        const option = [...select.options].find(
            item => item.value === type
        );

        if (option && option.disabled) {
            showToast("This writing format is not available on your plan.", true);
            return;
        }

        if (
            ["thought_record", "stress_reflection", "self_compassion",
             "behavior_reflection", "weekly_review"].includes(type) &&
            !requireFeature("advanced")
        ) {
            return;
        }

        if (type === "custom" && !requireFeature("pro")) {
            return;
        }

        select.value = type;
        renderGuidedFields(type);

        if (prompt) {
            setText("prompt-text", prompt);
        }

        $("journal-writer")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function renderGuidedFields(type) {
        const host = $("guided-fields");
        if (!host) return;

        const fields = GUIDED_PROMPTS[type];

        if (!fields) {
            host.innerHTML = "";
            host.hidden = true;
            return;
        }

        host.innerHTML = `
            <div class="guided-fields-heading">
                <strong>Guided reflection</strong>
                <span>Work through these prompts at your own pace.</span>
            </div>

            ${fields.map((field, index) => `
                <div class="field-group guided-field">
                    <label for="guided-answer-${index}">
                        ${escapeHTML(field[0])}
                    </label>
                    <textarea
                        id="guided-answer-${index}"
                        class="journal-textarea"
                        rows="3"
                        maxlength="5000"
                        data-guided-label="${escapeAttr(field[0])}"
                        placeholder="${escapeAttr(field[1])}"
                    ></textarea>
                </div>
            `).join("")}
        `;

        host.hidden = false;
    }

    function collectGuidedContent() {
        const fields = $("guided-fields");
        if (!fields || fields.hidden) return "";

        const answers = [];

        fields.querySelectorAll("[data-guided-label]").forEach(input => {
            const value = input.value.trim();

            if (value) {
                answers.push(
                    `${input.dataset.guidedLabel}\n${value}`
                );
            }
        });

        return answers.join("\n\n");
    }

    function resetWriter() {
        state.editingId = null;

        $("composer-heading").textContent = "Create a new entry";
        $("save-state").textContent = "Not saved";

        $("entry-type").value = "free_write";
        $("entry-date").value = dateKey();
        $("entry-title").value = "";
        $("entry-content").value = "";
        $("entry-tags").value = "";
        $("entry-favorite").checked = false;

        $("edit-indicator")?.setAttribute("hidden", "");
        $("guided-fields").innerHTML = "";
        $("guided-fields").hidden = true;

        setText("word-count", "0 words");
        setText("character-count", "0 characters");

        clearDraft();
    }

    function openNewEntry() {
        resetWriter();

        $("journal-writer")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        $("entry-title")?.focus();
    }

    function updateWordCount() {
        const content = $("entry-content")?.value || "";

        const words = content.trim()
            ? content.trim().split(/\s+/).length
            : 0;

        setText("word-count", `${words} words`);
        setText("character-count", `${content.length} characters`);

        setText(
            "save-state",
            state.editingId ? "Editing" : "Unsaved changes"
        );
    }

    function draftStorageKey() {
        return getLocalStorageKey("draft");
    }

    function saveDraft() {
        if (!state.preferences.autosave || !state.user) return;

        const draft = {
            title: $("entry-title")?.value || "",
            content: $("entry-content")?.value || "",
            type: $("entry-type")?.value || "free_write",
            date: $("entry-date")?.value || dateKey(),
            tags: $("entry-tags")?.value || "",
            favorite: $("entry-favorite")?.checked || false,
            savedAt: new Date().toISOString()
        };

        try {
            localStorage.setItem(
                draftStorageKey(),
                JSON.stringify(draft)
            );

            if (!state.editingId) {
                setText("save-state", "Draft saved on this device");
            }
        } catch (error) {
            console.warn("Draft could not be saved:", error);
        }
    }

    function clearDraft() {
        try {
            localStorage.removeItem(draftStorageKey());
        } catch (_) {}
    }

    function restoreDraft() {
        if (!state.preferences.autosave || state.editingId) return;

        try {
            const draft = JSON.parse(
                localStorage.getItem(draftStorageKey()) || "null"
            );

            if (!draft || !draft.savedAt) return;

            const age = Date.now() - new Date(draft.savedAt).getTime();

            if (!Number.isFinite(age) || age > 14 * 86400000) {
                clearDraft();
                return;
            }

            const hasContent = draft.title || draft.content;
            if (!hasContent) return;

            if (!window.confirm(
                "A saved journal draft was found on this device. Would you like to restore it?"
            )) {
                return;
            }

            $("entry-title").value = draft.title || "";
            $("entry-content").value = draft.content || "";
            $("entry-date").value = draft.date || dateKey();
            $("entry-tags").value = draft.tags || "";
            $("entry-favorite").checked = Boolean(draft.favorite);

            const option = [...$("entry-type").options].find(
                item => item.value === draft.type
            );

            if (option && !option.disabled) {
                $("entry-type").value = draft.type;
                renderGuidedFields(draft.type);
            }

            updateWordCount();
            setText("save-state", "Restored local draft");

        } catch (error) {
            console.warn("Draft restoration failed:", error);
        }
    }

    function normalizeEntryType(type) {
        return DB_TYPE_MAP[type] || "other";
    }

    function parseTags(value) {
        return [...new Set(
            String(value || "")
                .split(",")
                .map(tag => tag.trim().toLowerCase())
                .filter(Boolean)
                .map(tag => tag.slice(0, 40))
        )].slice(0, 20);
    }

    async function saveEntry() {
        const button = $("save-entry");

        if (!state.user) {
            showToast("Your account is not ready yet.", true);
            return;
        }

        const title = $("entry-title").value.trim();
        const body = $("entry-content").value.trim();
        const guided = collectGuidedContent();

        const content = [body, guided]
            .filter(Boolean)
            .join("\n\n");

        const date = $("entry-date").value || dateKey();

        if (!content) {
            showToast("Write something before saving your entry.", true);
            $("entry-content").focus();
            return;
        }

        if (content.length > 50000) {
            showToast("Your entry is too long. Please shorten it.", true);
            return;
        }

        const selectedType = $("entry-type").value;

        if (
            ["thought_record", "stress_reflection", "self_compassion",
             "behavior_reflection", "weekly_review"].includes(selectedType) &&
            !requireFeature("advanced")
        ) return;

        if (selectedType === "custom" && !requireFeature("pro")) {
            return;
        }

        const payload = {
            user_id: state.user.id,
            title: title.slice(0, 180) || null,
            content,
            entry_type: normalizeEntryType(selectedType),
            entry_date: date,
            tags: parseTags($("entry-tags").value),
            is_favorite: $("entry-favorite").checked,
            is_archived: false,
            updated_at: new Date().toISOString()
        };

        setBusy(button, true, "Saving...");

        try {
            let result;

            if (state.editingId) {
                result = await supabase
                    .from("wellbeing_journal_entries")
                    .update(payload)
                    .eq("id", state.editingId)
                    .eq("user_id", state.user.id)
                    .select()
                    .single();
            } else {
                result = await supabase
                    .from("wellbeing_journal_entries")
                    .insert(payload)
                    .select()
                    .single();
            }

            if (result.error) throw result.error;

            showToast(
                state.editingId
                    ? "Your journal entry has been updated."
                    : "Your journal entry has been saved."
            );

            resetWriter();

            await loadJournalData();

            $("journal-home")?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        } catch (error) {
            console.error("Journal entry save:", error);

            showToast(
                error.message || "The entry could not be saved.",
                true
            );
        } finally {
            setBusy(button, false);
        }
    }

    async function editEntry(id) {
        const entry = state.entries.find(item => item.id === id);

        if (!entry) {
            showToast("This journal entry could not be found.", true);
            return;
        }

        state.editingId = entry.id;

        $("composer-heading").textContent = "Edit journal entry";
        $("entry-title").value = entry.title || "";
        $("entry-content").value = entry.content || "";
        $("entry-date").value = entry.entry_date || dateKey();
        $("entry-tags").value = (entry.tags || []).join(", ");
        $("entry-favorite").checked = Boolean(entry.is_favorite);

        const option = [...$("entry-type").options].find(
            item => item.value === entry.entry_type
        );

        $("entry-type").value =
            option && !option.disabled
                ? entry.entry_type
                : "free_write";

        $("guided-fields").innerHTML = "";
        $("guided-fields").hidden = true;

        $("edit-indicator")?.removeAttribute("hidden");

        updateWordCount();
        setText("save-state", "Editing saved entry");

        $("entry-view-dialog")?.close();

        $("journal-writer")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function initializeWriter() {
        $("entry-date").value = dateKey();

        $("entry-type")?.addEventListener("change", event => {
            renderGuidedFields(event.target.value);
        });

        $("entry-content")?.addEventListener("input", () => {
            updateWordCount();
            saveDraft();
        });

        ["entry-title", "entry-tags"].forEach(id => {
            $(id)?.addEventListener("input", saveDraft);
        });

        $("entry-favorite")?.addEventListener("change", saveDraft);
        $("entry-date")?.addEventListener("change", saveDraft);

        $("save-entry")?.addEventListener("click", saveEntry);

        $("clear-entry")?.addEventListener("click", () => {
            if (!window.confirm("Clear the current writing fields?")) return;
            resetWriter();
        });

        $("cancel-edit")?.addEventListener("click", resetWriter);

        $("next-prompt")?.addEventListener("click", () => {
            const current = $("prompt-text")?.textContent;

            const choices = state.prompts.filter(
                prompt => prompt !== current
            );

            const next = choices[
                Math.floor(Math.random() * choices.length)
            ];

            setText("prompt-text", next);
        });

        document.querySelectorAll('[data-journal-action="new-entry"]')
            .forEach(button => button.addEventListener("click", openNewEntry));

        document.querySelectorAll('[data-journal-action="use-prompt"]')
            .forEach(button => button.addEventListener("click", () => {
                openNewEntry();

                $("entry-content").value =
                    `${$("prompt-text").textContent.trim()}\n\n`;

                $("entry-content").focus();
                updateWordCount();
            }));

        $("entry-type")?.dispatchEvent(new Event("change"));

        updateWordCount();
    }

    /* =====================================================
       ENTRY VIEW AND DELETION
    ===================================================== */

    function openEntry(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry) return;

        state.viewingId = id;

        setText(
            "view-entry-title",
            entry.title || "Untitled reflection"
        );

        setText(
            "view-entry-date",
            formatDate(entry.entry_date)
        );

        setText(
            "view-entry-meta",
            `${TYPE_LABELS[entry.entry_type] || "Reflection"} · ${entry.content.length} characters`
        );

        const body = $("view-entry-body");

        if (body) {
            body.textContent = entry.content || "";
        }

        const tags = $("view-entry-tags");

        if (tags) {
            tags.innerHTML = (entry.tags || []).map(tag => `
                <span class="journal-tag">${escapeHTML(tag)}</span>
            `).join("");
        }

        $("entry-view-dialog")?.showModal();
    }

    function requestConfirmation(title, message, action) {
        const dialog = $("journal-confirm-dialog");

        if (!dialog) {
            if (window.confirm(message)) action();
            return;
        }

        state.confirmAction = action;

        setText("confirm-dialog-title", title);
        setText("confirm-dialog-message", message);

        dialog.showModal();
    }

    async function deleteEntry(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry) return;

        const remove = async () => {
            try {
                const { error } = await supabase
                    .from("wellbeing_journal_entries")
                    .delete()
                    .eq("id", id)
                    .eq("user_id", state.user.id);

                if (error) throw error;

                $("entry-view-dialog")?.close();

                showToast("Journal entry deleted.");

                
                await loadJournalData();
            } catch (error) {
                console.error("Journal entry deletion:", error);
                showToast(
                    error.message || "The entry could not be deleted.",
                    true
                );
            }
        };

        if (state.preferences.confirmDelete) {
            requestConfirmation(
                "Delete journal entry?",
                "This entry will be permanently deleted. This cannot be undone.",
                remove
            );
        } else {
            await remove();
        }
    }

    /* =====================================================
       INSIGHTS AND CUSTOM TEMPLATE DISPLAY
    ===================================================== */

    
function renderInsights() {
    const checkins = state.checkins || [];

    setText("insight-total-checkins", checkins.length);

    const range = $("insight-range")?.value || "30";

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(range));

    const filtered = checkins.filter(item => {
        return new Date(item.checkin_date) >= cutoff;
    });

    const average = key => {
        const validRecords = filtered.filter(item =>
            item[key] !== null &&
            item[key] !== undefined &&
            Number.isFinite(Number(item[key]))
        );

        if (!validRecords.length) return "—";

        const total = validRecords.reduce(
            (sum, item) => sum + Number(item[key]),
            0
        );

        return (total / validRecords.length).toFixed(1);
    };

    // Use the actual Supabase database column names.
    setText("insight-average-mood", average("mood_score"));
    setText("insight-average-energy", average("energy_score"));
    setText("insight-average-stress", average("stress_score"));
}

function renderCustomTemplates() {
    const container = $("custom-template-list");
    if (!container) return;

    const templates = state.templates || [];

    if (!templates.length) {
        container.innerHTML =
            '<p class="empty-state">No custom templates yet.</p>';
        return;
    }

    container.innerHTML = templates.map(template => `
        <article class="template-card">
            <div>
                <h3>${escapeHTML(template.title || "Untitled template")}</h3>
                <p>${escapeHTML(template.description || "")}</p>
            </div>

            <button
                type="button"
                class="journal-btn secondary-btn"
                data-template-id="${escapeAttr(template.id)}"
            >
                Use template
            </button>
        </article>
    `).join("");

    container.querySelectorAll("[data-template-id]")
        .forEach(button => {
            button.addEventListener("click", () => {
                const template = templates.find(
                    item => String(item.id) === button.dataset.templateId
                );

                if (!template) return;

                // Custom templates are Pro-only.
                if (!requireFeature("pro")) return;

                openNewEntry();

                // Ensure the entry is saved as a custom entry.
                $("entry-type").value = "custom";

                $("entry-title").value = template.title || "";

                const prompts = Array.isArray(template.prompts)
                    ? template.prompts
                    : template.prompt
                        ? [template.prompt]
                        : [];

                $("entry-content").value = prompts.join("\n\n");

                $("entry-content").dispatchEvent(
                    new Event("input", { bubbles: true })
                );

                updateWordCount();

                $("entry-content").focus();
            });
        });
}
   

    /* =====================================================
       DIALOGS AND PAGE EVENTS
    ===================================================== */

    function initializeDialogs() {
        $("confirm-dialog-accept")?.addEventListener("click", async () => {
            const action = state.confirmAction;
            state.confirmAction = null;

            $("journal-confirm-dialog")?.close();

            if (typeof action === "function") {
                await action();
            }
        });

        $("confirm-dialog-cancel")?.addEventListener("click", () => {
            state.confirmAction = null;
            $("journal-confirm-dialog")?.close();
        });

        $("entry-view-edit")?.addEventListener("click", () => {
            if (state.viewingId) editEntry(state.viewingId);
        });

        $("entry-view-delete")?.addEventListener("click", () => {
            if (state.viewingId) deleteEntry(state.viewingId);
        });

        document.querySelectorAll("[data-close-dialog]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    const dialog = $(button.dataset.closeDialog);
                    dialog?.close();
                });
            });
    }

    function initializeHistoryControls() {
        $("entry-search")?.addEventListener("input", renderHistory);
        $("entry-filter")?.addEventListener("change", renderHistory);
        $("entry-sort")?.addEventListener("change", renderHistory);

        $("history-load-more")?.addEventListener("click", () => {
            state.historyLimit += 20;
            renderHistory();
        });

        $("history-tags")?.addEventListener("click", event => {
            const button = event.target.closest("[data-tag]");
            if (!button) return;

            state.activeTag = button.dataset.tag || "all";

            $("history-tags").querySelectorAll("[data-tag]")
                .forEach(item => item.classList.toggle(
                    "active",
                    item === button
                ));

            renderHistory();
        });

        $("insight-range")?.addEventListener("change", renderInsights);
    }

    function initializePreferences() {
        $("journal-default-mood")?.addEventListener("change", event => {
            state.preferences.defaultMood = event.target.value;
            savePreferences();
        });

        $("journal-editor-size")?.addEventListener("change", event => {
            state.preferences.editorSize = event.target.value;
            applyEditorSize();
            savePreferences();
        });

        $("journal-autosave")?.addEventListener("change", event => {
            state.preferences.autosave = event.target.checked;
            savePreferences();
        });

        $("journal-confirm-delete")?.addEventListener("change", event => {
            state.preferences.confirmDelete = event.target.checked;
            savePreferences();
        });

        $("save-journal-preferences")?.addEventListener("click", () => {
            savePreferences();
            showToast("Journal preferences saved.");
        });
    }

    function initializeLogout() {
        $("logout-button")?.addEventListener("click", async () => {
            if (!supabase) return;

            const { error } = await supabase.auth.signOut();

            if (error) {
                showToast("Could not sign out. Please try again.", true);
                console.error("Journal sign out:", error);
            }
        });
    }

    /* =====================================================
       AUTHENTICATION AND STARTUP
    ===================================================== */
   
async function loadSubscriptionPlan() {
    const { data, error } = await supabase
        .from("subscriptions")
        .select("plan,status,starts_at,ends_at")
        .eq("user_id", state.user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(10);

    if (error) {
        console.error("Subscription lookup failed:", error);
        state.plan = "standard";
        state.user.subscription = null;
        throw new Error("Could not verify your subscription. Please refresh.");
    }

    const now = Date.now();

    const activeSubscription = (data || []).find(subscription => {
        const start = subscription.starts_at
            ? new Date(subscription.starts_at).getTime()
            : 0;

        const end = subscription.ends_at
            ? new Date(subscription.ends_at).getTime()
            : Infinity;

        return start <= now &&
            end > now &&
            Boolean(PLAN_LEVEL[
                String(subscription.plan || "").toLowerCase()
            ]);
    });

    state.plan = activeSubscription
        ? String(activeSubscription.plan).toLowerCase()
        : "standard";

    state.user.subscription = activeSubscription || null;
}
   

    async function startJournal(user) {
        if (!user || !supabase) return;

        state.user = user;

        initializeTheme();
        initializeNavigation();
        initializeWriter();
        initializeDialogs();
        initializeHistoryControls();
        initializePreferences();
        initializeLogout();
        initializeCheckin();
        initializeTriggerReflection();
        initializeTemplateBuilder();
        initializeDataActions();
        showConnectionStatus();

        loadPreferences();

try {
    await loadSubscriptionPlan();
    applyTierAccess();

    await loadProfile();
    await loadJournalData();
            showApp();
        } catch (error) {
            console.error("Journal startup:", error);
            showToast(
                "Some journal data could not be loaded. Refresh and try again.",
                true
            );
            showApp();
        }
    }

    async function initializeJournal() {
        if (!supabase) {
            console.error("LifeTrack Supabase client was not found.");
            showToast("Connection is not ready. Please refresh.", true);
            return;
        }

        const { data, error } = await supabase.auth.getSession();

        if (error) {
            console.error("Journal session:", error);
            showToast("Could not verify your session.", true);
            return;
        }

        if (!data.session?.user) {
            window.location.href = "login.html";
            return;
        }

        await startJournal(data.session.user);

        supabase.auth.onAuthStateChange((event, session) => {
            if (event === "SIGNED_OUT" || !session?.user) {
                window.location.href = "auth.html";
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeJournal,
            { once: true }
        );
    } else {
        initializeJournal();
    }
   
    /* =====================================================
       PART 2 — HISTORY, CHECK-INS, CHARTS AND DATA ACTIONS
    ===================================================== */

    function renderHistory() {
        const container = $("journal-entry-list");
        if (!container) return;

        const search = ($("entry-search")?.value || "").toLowerCase().trim();
        const filter = $("entry-filter")?.value || "all";
        const sort = $("entry-sort")?.value || "newest";

        let entries = [...(state.entries || [])];

        if (filter === "favorite") {
            entries = entries.filter(entry => entry.is_favorite);
        }

        if (filter === "text") {
            entries = entries.filter(entry => entry.content);
        }

        if (search) {
            entries = entries.filter(entry => {
                const searchable = [
                    entry.title,
                    entry.content,
                    ...(entry.tags || [])
                ].join(" ").toLowerCase();

                return searchable.includes(search);
            });
        }

        if (state.activeTag && state.activeTag !== "all") {
            entries = entries.filter(entry =>
                (entry.tags || []).includes(state.activeTag)
            );
        }

        entries.sort((a, b) => {
            if (sort === "oldest") {
                return new Date(a.entry_date) - new Date(b.entry_date);
            }

            if (sort === "updated") {
                return new Date(b.updated_at || b.created_at) -
                    new Date(a.updated_at || a.created_at);
            }

            return new Date(b.entry_date) - new Date(a.entry_date);
        });

        const visible = entries.slice(0, state.historyLimit);
        const empty = $("journal-history-empty");
        const pagination = $("history-pagination");

        if (empty) empty.hidden = visible.length > 0;
        if (pagination) pagination.hidden = entries.length <= state.historyLimit;

        if (!visible.length) {
            container.innerHTML = "";
            if (empty) container.appendChild(empty);
            renderHistoryTags();
            return;
        }

        container.innerHTML = visible.map(entry => `
            <article class="history-entry-card">
                <div class="history-entry-main">
                    <div class="history-entry-heading">
                        <h3>${escapeHTML(entry.title || "Untitled reflection")}</h3>
                        ${entry.is_favorite ? '<span aria-label="Favourite">★</span>' : ""}
                    </div>

                    <p class="history-entry-meta">
                        ${escapeHTML(formatDate(entry.entry_date))}
                        · ${escapeHTML(TYPE_LABELS[entry.entry_type] || "Reflection")}
                    </p>

                    <p class="history-entry-preview">
                        ${escapeHTML((entry.content || "").slice(0, 220))}
                    </p>

                    <div class="journal-entry-tags">
                        ${(entry.tags || []).map(tag =>
                            `<span class="journal-tag">${escapeHTML(tag)}</span>`
                        ).join("")}
                    </div>
                </div>

                <div class="history-entry-actions">
                    <button type="button" data-entry-view="${escapeAttr(entry.id)}">
                        Open
                    </button>
                    <button type="button" data-entry-edit="${escapeAttr(entry.id)}">
                        Edit
                    </button>
                </div>
            </article>
        `).join("");

        container.querySelectorAll("[data-entry-view]").forEach(button => {
            button.addEventListener("click", () => openEntry(button.dataset.entryView));
        });

        container.querySelectorAll("[data-entry-edit]").forEach(button => {
            button.addEventListener("click", () => editEntry(button.dataset.entryEdit));
        });

        renderHistoryTags();
    }

    function renderHistoryTags() {
        const container = $("history-tags");
        if (!container) return;

        const tags = [...new Set(
            (state.entries || []).flatMap(entry => entry.tags || [])
        )].sort();

        container.innerHTML = `
            <button type="button" class="tag-filter ${state.activeTag === "all" ? "active" : ""}" data-tag="all">
                All tags
            </button>
            ${tags.map(tag => `
                <button
                    type="button"
                    class="tag-filter ${state.activeTag === tag ? "active" : ""}"
                    data-tag="${escapeAttr(tag)}"
                >
                    ${escapeHTML(tag)}
                </button>
            `).join("")}
        `;
    }

    /* =====================================================
       DAILY CHECK-IN
    ===================================================== */

    function initializeCheckin() {
        ["mood", "energy", "stress", "sleep"].forEach(name => {
            const input = $(`${name}-score`);
            const output = $(`${name}-value`);

            input?.addEventListener("input", () => {
                if (output) output.textContent = `${input.value} / 5`;
            });
        });

        $("emotion-options")?.addEventListener("click", event => {
            const button = event.target.closest("[data-emotion]");
            if (!button) return;

            button.classList.toggle("active");
            button.setAttribute(
                "aria-pressed",
                button.classList.contains("active") ? "true" : "false"
            );
        });

        $("save-checkin")?.addEventListener("click", saveCheckin);

        document.querySelectorAll("[data-quick-mood]").forEach(button => {
            button.addEventListener("click", () => {
                const mood = button.dataset.quickMood;
                const input = $("mood-score");

                if (input) {
                    input.value = mood;
                    input.dispatchEvent(new Event("input"));
                }

                $("journal-checkin")?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

                showToast("Mood selected. Complete your check-in and save it.");
            });
        });

        document.querySelectorAll('[data-journal-action="checkin"]')
            .forEach(button => {
                button.addEventListener("click", () => {
                    $("journal-checkin")?.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                });
            });

        restoreTodayCheckin();
    }

    
function restoreTodayCheckin() {
    const today = dateKey();

    const checkin = (state.checkins || []).find(item =>
        item.checkin_date === today
    );

    if (!checkin) return;

    const values = {
        mood: checkin.mood_score,
        energy: checkin.energy_score,
        stress: checkin.stress_score,
        sleep: checkin.sleep_quality
    };

    Object.entries(values).forEach(([name, value]) => {
        const input = $(`${name}-score`);
        const output = $(`${name}-value`);

        if (!input || value == null) return;

        const displayValue = name === "sleep"
            ? Number(value)
            : Math.max(1, Math.min(5, Math.round(Number(value) / 2)));

        input.value = displayValue;

        if (output) {
            output.textContent = `${displayValue} / 5`;
        }
    });

    const savedEmotions = Array.isArray(checkin.emotions)
        ? checkin.emotions
        : [];

    document.querySelectorAll("#emotion-options [data-emotion]")
        .forEach(button => {
            const selected = savedEmotions.includes(button.dataset.emotion);

            button.classList.toggle("active", selected);
            button.setAttribute("aria-pressed", String(selected));
        });

    const note = $("checkin-note");

    if (note) {
        note.value = checkin.note || "";
    }

    setText("checkin-state", "Today's saved check-in is loaded.");
}
   

    // Restore the saved emotions.
    const savedEmotions = Array.isArray(checkin.emotions)
        ? checkin.emotions
        : [];

    document.querySelectorAll("#emotion-options [data-emotion]")
        .forEach(button => {
            const selected = savedEmotions.includes(
                button.dataset.emotion
            );

            button.classList.toggle("active", selected);
            button.setAttribute("aria-pressed", String(selected));
        });

    // Restore the saved note.
    const note = $("checkin-note");

    if (note) {
        note.value = checkin.note || "";
    }

    setText("checkin-state", "Today's saved check-in is loaded.");
                                   }
            // Mood, energy and stress are stored on a 1–10 scale.
            const displayValue = name === "sleep"
                ? Number(value)
                : Math.max(1, Math.min(5, Math.round(Number(value) / 2)));

            input.value = displayValue;

            if (output) {
                output.textContent = `${displayValue} / 5`;
            }
        });

        setText("checkin-state", "Today's saved check-in is loaded.");
    }

    async function saveCheckin() {
        if (!state.user) return;

        const button = $("save-checkin");

        const getValue = id => Number($(id)?.value || 3);

        const payload = {
            user_id: state.user.id,
            checkin_date: dateKey(),
            mood: getValue("mood-score") * 2,
            energy: getValue("energy-score") * 2,
            stress: getValue("stress-score") * 2,
            sleep_quality: getValue("sleep-score")
        };

        setBusy(button, true, "Saving...");

        try {
            const { error } = await supabase
                .from("wellbeing_journal_checkins")
                .upsert(payload, {
                    onConflict: "user_id,checkin_date"
                });

            if (error) throw error;

            showToast("Your daily check-in has been saved.");
            setText("checkin-state", "Today's check-in is saved.");

            await loadJournalData();
        } catch (error) {
            console.error("Check-in save:", error);
            showToast(
                error.message || "Could not save your check-in.",
                true
            );
        } finally {
            setBusy(button, false);
        }
    }

    /* =====================================================
       ADVANCED TRIGGER REFLECTION
    ===================================================== */

    function initializeTriggerReflection() {
        $("save-trigger")?.addEventListener("click", async () => {
            if (!requireFeature("advanced")) return;

            const fields = [
                ["trigger-context", "What was happening"],
                ["trigger-response", "How I responded"],
                ["trigger-need", "What I needed"],
                ["trigger-helpful", "What might help next time"]
            ];

            const content = fields.map(([id, label]) => {
                return `${label}:\n${$(id)?.value.trim() || "Not recorded"}`;
            }).join("\n\n");

            if (fields.every(([id]) => !$(id)?.value.trim())) {
                showToast("Complete at least one reflection field.", true);
                return;
            }

            $("entry-type").value = "stress_reflection";
            $("entry-title").value = "Trigger and response reflection";
            $("entry-content").value = content;
            $("entry-date").value = dateKey();

            await saveEntry();
        });
    }

    /* =====================================================
       SIMPLE VISUAL CHARTS
    ===================================================== */

    function renderBarChart(containerId, records, key, label) {
        const container = $(containerId);
        if (!container) return;

        const data = [...records]
            .filter(item => Number(item[key]) > 0)
            .sort((a, b) =>
                new Date(a.checkin_date) - new Date(b.checkin_date)
            )
            .slice(-14);

        if (!data.length) {
            container.innerHTML =
                '<p class="chart-empty-inline">Record check-ins to see your trend.</p>';
            return;
        }

        container.innerHTML = `
            <div class="journal-chart-bars" role="img" aria-label="${escapeAttr(label)}">
                ${data.map(item => {
                    const value = key === "sleep_quality"
                        ? Number(item[key])
                        : Number(item[key]) / 2;

                    const height = Math.max(5, Math.min(100, value * 20));

                    return `
                        <div class="journal-chart-column" title="${escapeAttr(formatDate(item.checkin_date))}: ${value}/5">
                            <div class="journal-chart-bar" style="height:${height}%"></div>
                            <small>${escapeHTML(String(item.checkin_date).slice(5))}</small>
                        </div>
                    `;
                }).join("")}
            </div>
        `;
    }

    function renderAllCharts() {
        const records = state.checkins || [];

        renderBarChart("mood-chart", records, "mood", "Mood history");
        renderBarChart("wellbeing-chart", records, "energy", "Energy history");
        renderBarChart("advanced-mood-chart", records, "mood", "Mood trend");
        renderBarChart("advanced-energy-chart", records, "energy", "Energy trend");
        renderBarChart("advanced-stress-chart", records, "stress", "Stress trend");
    }

    /* =====================================================
       CUSTOM PRO TEMPLATES
    ===================================================== */

    function initializeTemplateBuilder() {
        $("create-template")?.addEventListener("click", () => {
            if (!requireFeature("pro")) return;

            $("template-builder-form")?.reset();
            $("template-builder-dialog")?.showModal();
        });

        $("template-builder-form")?.addEventListener("submit", async event => {
            event.preventDefault();

            if (!requireFeature("pro")) return;

            const name = $("template-name")?.value.trim();
            const description = $("template-description")?.value.trim();
            const prompts = ($("template-prompts")?.value || "")
                .split("\n")
                .map(item => item.trim())
                .filter(Boolean);

            if (!name || !prompts.length) {
                showToast("Enter a template name and at least one prompt.", true);
                return;
            }

            const button = event.submitter;

            setBusy(button, true, "Creating...");

            try {
                const { error } = await supabase
                    .from("wellbeing_journal_templates")
                    .insert({
    user_id: state.user.id,
    title: name,
    description: description || "",
    prompts,
    prompt: prompts.join("\n\n"),
    entry_type: "other"
                    });

                if (error) throw error;

                $("template-builder-dialog")?.close();
                showToast("Your custom template has been created.");

                await loadJournalData();
            } catch (error) {
                console.error("Template creation:", error);
                showToast(
                    error.message || "Could not create this template.",
                    true
                );
            } finally {
                setBusy(button, false);
            }
        });
    }

    /* =====================================================
       EXPORT AND PERMANENT DATA DELETION
    ===================================================== */

    function initializeDataActions() {
        $("export-journal")?.addEventListener("click", exportJournalData);

        $("delete-journal-data")?.addEventListener("click", () => {
            requestConfirmation(
                "Delete all journal data?",
                "This permanently deletes your journal entries, check-ins and templates. This cannot be undone.",
                deleteAllJournalData
            );
        });
    }

    function exportJournalData() {
        const data = {
            exported_at: new Date().toISOString(),
            account: state.user?.email || null,
            entries: state.entries || [],
            checkins: state.checkins || [],
            templates: state.templates || []
        };

        const blob = new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `lifetrack-journal-${dateKey()}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        showToast("Your journal export has been prepared.");
    }

    async function deleteAllJournalData() {
        if (!state.user) return;

        try {
            const tables = [
                "wellbeing_journal_entries",
                "wellbeing_journal_checkins",
                "wellbeing_journal_templates"
            ];

            for (const table of tables) {
                const { error } = await supabase
                    .from(table)
                    .delete()
                    .eq("user_id", state.user.id);

                if (error) throw error;
            }

            state.entries = [];
            state.checkins = [];
            state.templates = [];

            state.historyLimit = 20;
            state.activeTag = "all";

            showToast("Your journal data has been deleted.");

            await loadJournalData();
        } catch (error) {
            console.error("Journal data deletion:", error);

            showToast(
                error.message || "Some journal data could not be deleted.",
                true
            );
        }
                                      }
                                                      

})();
       
