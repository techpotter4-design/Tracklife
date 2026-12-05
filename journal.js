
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

        // These page formats are stored as "other" because
        // the current database constraint does not include them.
        goal_reflection: "other",
        stress_reflection: "other",
        behavior_reflection: "other",
        weekly_review: "other",
        custom: "other",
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

        renderE
