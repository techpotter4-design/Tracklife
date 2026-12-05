/* =========================================================
   LIFETRACK WELLBEING JOURNAL
   journal.js — fresh implementation for existing journal.html
   Uses window.lifeTrackSupabase from supabase.js.
   Frontend tier checks are UX controls; Supabase RLS remains authoritative.
========================================================= */
(() => {
    "use strict";

    const VERSION = "1.0.0";
    const TABLES = Object.freeze({
        profiles: "profiles",
        subscriptions: "subscriptions",
        entries: "wellbeing_journal_entries",
        checkins: "wellbeing_journal_checkins",
        templates: "wellbeing_journal_templates",
        preferences: "wellbeing_journal_preferences"
    });
    const PAGE_SIZE = 12;
    const MAX_TITLE = 180;
    const MAX_CONTENT = 50000;
    const ENTRY_TYPES = new Set([
        "free_write", "daily_reflection", "gratitude", "thought_record",
        "expressive_writing", "self_compassion", "letter", "dream",
        "idea", "decision", "prayer_reflection", "memory",
        "work_reflection", "relationship_reflection", "other",
        "stress_reflection", "behavior_reflection", "weekly_review", "custom"
    ]);
    const ADVANCED_TYPES = new Set([
        "thought_record", "stress_reflection", "self_compassion",
        "behavior_reflection", "weekly_review"
    ]);
    const TEMPLATE_TYPES = new Set([
        "free_write", "daily_reflection", "gratitude",
        "thought_record", "self_compassion", "other"
    ]);
    const PROMPTS = Object.freeze({
        free_write: [
            "What has been taking up the most space in your mind today?",
            "Write freely about what you are experiencing without judging it.",
            "What would you like to get off your chest today?"
        ],
        daily_reflection: [
            "What stood out about today, and what did you learn?",
            "What went well today? What was difficult?",
            "What is one thing you would like to approach differently tomorrow?"
        ],
        gratitude: [
            "What are three things you appreciate today, and why?",
            "Who made a positive difference in your day?",
            "What small moment would you like to remember?"
        ],
        goal_reflection: [
            "What progress did you make towards something important?",
            "What obstacle did you encounter, and what is one next step?",
            "What effort are you proud of, even if the result is still developing?"
        ],
        thought_record: [
            "What happened? What automatic thought appeared? What evidence supports or challenges it?",
            "What is a more balanced way to view this situation?",
            "If someone you cared about had this thought, what might you say to them?"
        ],
        stress_reflection: [
            "What is contributing to your stress right now?",
            "Which parts are within your control, and which are not?",
            "What is one small action that could make this feel more manageable?"
        ],
        self_compassion: [
            "What would a kind and fair response to yourself sound like?",
            "What would you say to a friend facing the same difficulty?",
            "What do you need right now, without judging that need?"
        ],
        behavior_reflection: [
            "What did you do, avoid, or repeat? What happened before and after?",
            "Which activity supported your wellbeing, even slightly?",
            "What small behaviour would you like to practise next?"
        ],
        weekly_review: [
            "What challenged you this week? What helped you keep going?",
            "What progress, support, or lesson do you want to acknowledge?",
            "What is one intention for the coming week?"
        ]
    });

    const state = {
        supabase: null,
        user: null,
        profile: null,
        subscription: null,
        tier: null,
        authorizationReady: false,
        entries: [],
        checkins: [],
        templates: [],
        preferences: {
            defaultMood: "",
            editorSize: "medium",
            autosave: true,
            confirmDelete: true
        },
        editingEntryId: null,
        viewingEntryId: null,
        historyOffset: 0,
        historyHasMore: false,
        historyItems: [],
        activeTag: "all",
        selectedEmotions: new Set(),
        currentPrompt: "",
        chartInstances: {},
        confirmAction: null,
        initialized: false,
        listenersBound: false,
        loading: false,
        quickMood: null,
        draftTimer: null
    };

    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
    const byId = id => document.getElementById(id);
    const supabase = () => state.supabase;

    function logError(context, error) {
        console.error(`[LifeTrack Journal] ${context}`, error);
    }

    function showToast(message, type = "info") {
        const toast = byId("journal-toast");
        const text = byId("journal-toast-message");
        if (!toast || !text) return;
        text.textContent = String(message || "");
        toast.dataset.type = type;
        toast.hidden = false;
        if (state.toastTimer) window.clearTimeout(state.toastTimer);
        state.toastTimer = window.setTimeout(() => { toast.hidden = true; }, 4200);
    }

    function setConnection(message, connected = false) {
        const node = byId("connection-label");
        if (node) node.textContent = message;
        const indicator = $(".sync-indicator");
        if (indicator) indicator.dataset.connected = connected ? "true" : "false";
    }

    function setLoading(isLoading, message) {
        state.loading = Boolean(isLoading);
        const boot = byId("app-loading");
        const app = byId("app-container");
        if (boot) boot.hidden = !state.loading;
        if (app) app.hidden = state.loading;
        if (message && boot) {
            const span = $("span", boot);
            if (span) span.textContent = message;
        }
    }

    function safeText(value) {
        return value == null ? "" : String(value);
    }

    function localDateISO(date = new Date()) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, "0");
        const d = String(date.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    function dateFromISO(value) {
        if (!value) return null;
        const date = new Date(`${value}T00:00:00`);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatDate(value, options = { year: "numeric", month: "short", day: "numeric" }) {
        const date = value instanceof Date
            ? value
            : (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
                ? dateFromISO(value)
                : new Date(value));
        if (!date || Number.isNaN(date.getTime())) return "Date unavailable";
        return date.toLocaleDateString(undefined, options);
    }

    function clampNumber(value, min, max, fallback = null) {
        const number = Number(value);
        if (!Number.isFinite(number)) return fallback;
        return Math.min(max, Math.max(min, Math.round(number)));
    }

    function normalizeTier(plan) {
        const value = String(plan || "").trim().toLowerCase();
        if (value === "standard") return "standard";
        if (value === "advanced") return "advanced";
        if (value === "pro" || value === "premium") return "pro";
        return null;
    }

    const TIER_RANK = Object.freeze({ standard: 1, advanced: 2, pro: 3 });

    function hasTier(requiredTier) {
        if (!state.authorizationReady || !state.tier || !TIER_RANK[requiredTier]) return false;
        return TIER_RANK[state.tier] >= TIER_RANK[requiredTier];
    }

    function requiredTierForEntry(type) {
        if (type === "custom") return "pro";
        if (ADVANCED_TYPES.has(type)) return "advanced";
        return "standard";
    }

    function requireTier(requiredTier, featureName = "This feature") {
        if (!state.user || !state.subscription || !state.tier) {
            showToast("Your subscription could not be verified. Please refresh and sign in again.", "error");
            return false;
        }
        if (hasTier(requiredTier)) return true;
        const label = requiredTier === "pro" ? "Pro" : "Advanced";
        showToast(`${featureName} requires the ${label} plan. Upgrade to unlock it.`, "warning");
        return false;
    }

    function isValidSubscription(row) {
        if (!row || row.status !== "active" || !normalizeTier(row.plan)) return false;
        const now = Date.now();
        if (row.starts_at) {
            const start = Date.parse(row.starts_at);
            if (!Number.isFinite(start) || start > now) return false;
        }
        if (row.ends_at) {
            const end = Date.parse(row.ends_at);
            if (!Number.isFinite(end) || end <= now) return false;
        }
        return true;
    }

    async function verifySessionAndSubscription() {
        const client = supabase();
        if (!client) throw new Error("The shared Supabase client is unavailable.");
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        const user = sessionData?.session?.user;
        if (!user?.id) {
            window.location.replace("auth.html");
            throw new Error("Your session has expired. Please sign in again.");
        }

        const { data: subscription, error: subscriptionError } = await client
            .from(TABLES.subscriptions)
            .select("id, user_id, plan, status, starts_at, ends_at")
            .eq("user_id", user.id)
            .eq("status", "active")
            .maybeSingle();

        if (subscriptionError) throw subscriptionError;
        if (!isValidSubscription(subscription)) {
            window.location.replace("pay.html");
            throw new Error("An active subscription could not be verified.");
        }

        state.user = user;
        state.subscription = subscription;
        state.tier = normalizeTier(subscription.plan);

        // Re-read the session user from Supabase; never trust a localStorage plan.
        const { data: profile, error: profileError } = await client
            .from(TABLES.profiles)
            .select("id, username, email, full_name, avatar_path")
            .eq("id", user.id)
            .maybeSingle();

        if (profileError) throw profileError;
        state.profile = profile || null;
        state.authorizationReady = true;
        return user;
    }

    function displayAccount() {
        const name = state.profile?.full_name || state.profile?.username ||
            state.user?.user_metadata?.full_name || state.user?.email || "Your account";
        const initial = name.trim().charAt(0).toUpperCase() || "U";
        const plan = state.tier ? state.tier.toUpperCase() : "UNVERIFIED";
        ["sidebar-user-name"].forEach(id => { if (byId(id)) byId(id).textContent = name; });
        ["profile-avatar", "topbar-avatar"].forEach(id => { if (byId(id)) byId(id).textContent = initial; });
        ["sidebar-user-plan", "subscription-plan", "journal-plan-label"].forEach(id => {
            if (byId(id)) byId(id).textContent = plan;
        });
        if (byId("subscription-expiry")) {
            byId("subscription-expiry").textContent = state.subscription?.ends_at
                ? `Renews or ends ${formatDate(state.subscription.ends_at)}`
                : "Active subscription";
        }
        if (byId("journal-plan-label")) byId("journal-plan-label").textContent = `${plan} plan`;
        setConnection("Connected", true);
    }

    function lockPaidInterface() {
        // Fail closed: paid-only panels stay hidden until the active plan is verified.
        $$ ("[data-tier]").forEach(element => {
            element.hidden = true;
            element.setAttribute("aria-hidden", "true");
        });
        const select = byId("entry-type");
        if (select) Array.from(select.options).forEach(option => {
            if (option.dataset.tier) {
                option.disabled = true;
                option.hidden = true;
            }
        });
    }

    function watchAuthSession() {
        const auth = supabase()?.auth;
        if (!auth?.onAuthStateChange) return;
        auth.onAuthStateChange((event, session) => {
            if (event === "SIGNED_OUT" || (!session && event === "TOKEN_REFRESHED")) {
                state.authorizationReady = false;
                state.tier = null;
                lockPaidInterface();
                window.location.replace("auth.html");
            }
        });
    }

    function applyTierInterface() {
        $$("[data-tier]").forEach(element => {
            const required = String(element.dataset.tier || "").toLowerCase();
            const allowed = hasTier(required);
            element.hidden = !allowed;
            element.setAttribute("aria-hidden", allowed ? "false" : "true");
        });

        const typeSelect = byId("entry-type");
        if (typeSelect) {
            Array.from(typeSelect.options).forEach(option => {
                const required = option.dataset.tier;
                const allowed = !required || hasTier(required);
                option.disabled = !allowed;
                option.hidden = !allowed;
            });
            if (typeSelect.selectedOptions[0]?.disabled) typeSelect.value = "free_write";
        }

        const templateButton = byId("create-template");
        if (templateButton) templateButton.disabled = !hasTier("pro");
        const insightRange = byId("insight-range");
        if (insightRange) insightRange.disabled = !hasTier("advanced");
    }

    async function fetchAllRows(queryFactory) {
        const rows = [];
        const chunkSize = 500;
        let offset = 0;
        while (true) {
            const { data, error } = await queryFactory().range(offset, offset + chunkSize - 1);
            if (error) throw error;
            const page = data || [];
            rows.push(...page);
            if (page.length < chunkSize) break;
            offset += chunkSize;
        }
        return rows;
    }

    async function loadJournalData() {
        const client = supabase();
        const userId = state.user.id;

        const [entries, checkins, preferencesResult] = await Promise.all([
            fetchAllRows(() => client.from(TABLES.entries)
                .select("id,user_id,title,content,entry_type,entry_date,mood_score,energy_score,stress_score,emotions,tags,is_favorite,is_archived,created_at,updated_at")
                .eq("user_id", userId)
                .order("entry_date", { ascending: false })
                .order("created_at", { ascending: false })),
            fetchAllRows(() => client.from(TABLES.checkins)
                .select("id,user_id,checkin_date,mood_score,energy_score,stress_score,sleep_quality,emotions,note,created_at")
                .eq("user_id", userId)
                .order("checkin_date", { ascending: false })),
            client.from(TABLES.preferences)
                .select("user_id,reminder_enabled,reminder_time,weekly_review_day,created_at,updated_at")
                .eq("user_id", userId)
                .maybeSingle()
        ]);

        if (preferencesResult.error) throw preferencesResult.error;
        state.entries = entries;
        state.checkins = checkins;
        await loadTemplates();
        loadLocalPreferences();
        return preferencesResult.data;
    }

    async function loadTemplates() {
        if (!hasTier("pro")) {
            state.templates = [];
            renderTemplates();
            return;
        }
        state.templates = await fetchAllRows(() => supabase()
            .from(TABLES.templates)
            .select("id,user_id,title,entry_type,prompt,description,prompts,created_at,updated_at")
            .eq("user_id", state.user.id)
            .order("created_at", { ascending: false }));
        renderTemplates();
    }

    function loadLocalPreferences() {
        const key = `lifetrack_journal_preferences_${state.user.id}`;
        try {
            const saved = JSON.parse(localStorage.getItem(key) || "{}");
            state.preferences = { ...state.preferences, ...saved };
        } catch (error) {
            logError("Could not read local preferences", error);
        }
        if (byId("journal-default-mood")) byId("journal-default-mood").value = state.preferences.defaultMood || "";
        if (byId("journal-editor-size")) byId("journal-editor-size").value = state.preferences.editorSize || "medium";
        if (byId("journal-autosave")) byId("journal-autosave").checked = state.preferences.autosave !== false;
        if (byId("journal-confirm-delete")) byId("journal-confirm-delete").checked = state.preferences.confirmDelete !== false;
        applyEditorSize();
    }

    function applyEditorSize() {
        const editor = byId("entry-content");
        if (!editor) return;
        const sizes = { small: "13px", medium: "15px", large: "18px" };
        editor.style.fontSize = sizes[state.preferences.editorSize] || sizes.medium;
    }

    async function savePreferences() {
        state.preferences = {
            defaultMood: byId("journal-default-mood")?.value || "",
            editorSize: byId("journal-editor-size")?.value || "medium",
            autosave: Boolean(byId("journal-autosave")?.checked),
            confirmDelete: Boolean(byId("journal-confirm-delete")?.checked)
        };
        const key = `lifetrack_journal_preferences_${state.user.id}`;
        try {
            localStorage.setItem(key, JSON.stringify(state.preferences));
        } catch (error) {
            logError("Local preference save failed", error);
            showToast("Your browser could not save these preferences.", "error");
            return;
        }
        applyEditorSize();

        // The database table has no editor/autosave/default-mood columns.
        // Preserve its actual supported fields and do not invent columns.
        const { data: existing, error: readError } = await supabase()
            .from(TABLES.preferences)
            .select("user_id,reminder_enabled,reminder_time,weekly_review_day")
            .eq("user_id", state.user.id)
            .maybeSingle();
        if (readError) {
            logError("Preferences read failed", readError);
            showToast("Local preferences saved, but account preferences could not be checked.", "warning");
            return;
        }
        if (!existing) {
            const { error } = await supabase().from(TABLES.preferences).insert({
                user_id: state.user.id,
                reminder_enabled: false,
                reminder_time: null,
                weekly_review_day: 0
            });
            if (error) {
                logError("Preferences row creation failed", error);
                showToast("Writing preferences saved on this device, but account settings could not be initialized.", "warning");
                return;
            }
        }
        showToast("Journal preferences saved.", "success");
    }

    function updateWordCount() {
        const content = byId("entry-content")?.value || "";
        const words = content.trim() ? content.trim().split(/\s+/).length : 0;
        if (byId("word-count")) byId("word-count").textContent = String(words);
        if (byId("character-count")) byId("character-count").textContent = String(content.length);
    }

    function updateSaveState(message) {
        if (byId("save-state")) byId("save-state").textContent = message;
    }

    function scheduleDraftSave() {
        if (!state.preferences.autosave || !state.user) return;
        if (state.draftTimer) window.clearTimeout(state.draftTimer);
        state.draftTimer = window.setTimeout(() => {
            const draft = {
                title: byId("entry-title")?.value || "",
                content: byId("entry-content")?.value || "",
                type: byId("entry-type")?.value || "free_write",
                date: byId("entry-date")?.value || localDateISO(),
                tags: byId("entry-tags")?.value || ""
            };
            try {
                localStorage.setItem(`lifetrack_journal_draft_${state.user.id}`, JSON.stringify(draft));
                updateSaveState("Draft saved on this device");
            } catch (error) {
                logError("Draft save failed", error);
                updateSaveState("Draft not saved");
            }
        }, 650);
    }

    function restoreDraft() {
        if (!state.user) return;
        try {
            const draft = JSON.parse(localStorage.getItem(`lifetrack_journal_draft_${state.user.id}`) || "null");
            if (!draft || !draft.content) return;
            if (byId("entry-title")) byId("entry-title").value = draft.title || "";
            if (byId("entry-content")) byId("entry-content").value = draft.content || "";
            if (byId("entry-type") && ENTRY_TYPES.has(draft.type)) byId("entry-type").value = draft.type;
            if (byId("entry-date")) byId("entry-date").value = draft.date || localDateISO();
            if (byId("entry-tags")) byId("entry-tags").value = draft.tags || "";
            updateWordCount();
            updateSaveState("Recovered local draft");
        } catch (error) {
            logError("Draft restore failed", error);
        }
    }

    function clearDraft() {
        if (!state.user) return;
        localStorage.removeItem(`lifetrack_journal_draft_${state.user.id}`);
        updateSaveState("Not saved");
    }

    function resetComposer() {
        state.editingEntryId = null;
        if (byId("composer-heading")) byId("composer-heading").textContent = "Create a new entry";
        ["entry-title", "entry-content", "entry-tags"].forEach(id => { if (byId(id)) byId(id).value = ""; });
        if (byId("entry-type")) byId("entry-type").value = "free_write";
        if (byId("entry-date")) byId("entry-date").value = localDateISO();
        if (byId("entry-favorite")) byId("entry-favorite").checked = false;
        if (byId("cancel-edit")) byId("cancel-edit").hidden = true;
        if (byId("edit-indicator")) byId("edit-indicator").textContent = "";
        if (byId("guided-fields")) {
            byId("guided-fields").hidden = true;
            byId("guided-fields").replaceChildren();
        }
        updateWordCount();
        updateSaveState("Not saved");
    }

    function openWriter(type = "free_write", prompt = "") {
        const required = requiredTierForEntry(type);
        if (!requireTier(required, `${type.replaceAll("_", " ")} writing`)) return;
        if (!ENTRY_TYPES.has(type)) type = "free_write";
        if (byId("entry-type")) byId("entry-type").value = type;
        if (byId("entry-date") && !byId("entry-date").value) byId("entry-date").value = localDateISO();
        const selectedPrompt = prompt || choosePrompt(type);
        state.currentPrompt = selectedPrompt;
        if (byId("prompt-text")) byId("prompt-text").textContent = selectedPrompt;
        renderGuidedFields(type);
        byId("journal-writer")?.scrollIntoView({ behavior: "smooth", block: "start" });
        byId("entry-content")?.focus({ preventScroll: true });
    }

    function choosePrompt(type) {
        const list = PROMPTS[type] || PROMPTS.free_write;
        return list[Math.floor(Math.random() * list.length)];
    }

    function renderGuidedFields(type) {
        const container = byId("guided-fields");
        if (!container) return;
        const questions = {
            thought_record: ["Situation", "Automatic thought", "Evidence supporting the thought", "Evidence against the thought", "Balanced alternative"],
            stress_reflection: ["Main stressor", "What I can control", "What I cannot control", "One helpful next step"],
            self_compassion: ["What happened?", "What am I feeling?", "What would I say to a friend?", "A kind response to myself"],
            behavior_reflection: ["What happened before?", "What did I do or avoid?", "What happened afterwards?", "What could I try next time?"],
            weekly_review: ["A challenge this week", "A moment of progress", "What supported me?", "My intention for next week"]
        };
        const labels = questions[type];
        container.replaceChildren();
        if (!labels) {
            container.hidden = true;
            return;
        }
        labels.forEach((label, index) => {
            const group = document.createElement("div");
            group.className = "field-group";
            const fieldLabel = document.createElement("label");
            fieldLabel.textContent = label;
            const input = document.createElement("textarea");
            input.rows = 2;
            input.dataset.guidedAnswer = String(index);
            input.setAttribute("aria-label", label);
            group.append(fieldLabel, input);
            container.append(group);
        });
        container.hidden = false;
    }

    function collectGuidedContent() {
        const answers = $$("[data-guided-answer]", byId("guided-fields") || document)
            .map((field, index) => {
                const label = field.closest(".field-group")?.querySelector("label")?.textContent || `Prompt ${index + 1}`;
                const answer = field.value.trim();
                return answer ? `${label}\n${answer}` : "";
            })
            .filter(Boolean);
        const typed = byId("entry-content")?.value.trim() || "";
        return [typed, ...answers].filter(Boolean).join("\n\n");
    }

    function parseTags(value) {
        return Array.from(new Set(String(value || "").split(",")
            .map(tag => tag.trim().slice(0, 40))
            .filter(Boolean))).slice(0, 30);
    }

    function validateEntry(payload) {
        if (!ENTRY_TYPES.has(payload.entry_type)) {
            showToast("Choose a supported journal entry type.", "error");
            return false;
        }
        if (payload.title.length > MAX_TITLE) {
            showToast(`Entry titles must be ${MAX_TITLE} characters or fewer.`, "error");
            return false;
        }
        if (!payload.content || payload.content.length > MAX_CONTENT) {
            showToast("Your entry must contain between 1 and 50,000 characters.", "error");
            return false;
        }
        if (!dateFromISO(payload.entry_date)) {
            showToast("Choose a valid entry date.", "error");
            return false;
        }
        if (payload.mood_score !== null && (payload.mood_score < 1 || payload.mood_score > 10)) return false;
        return true;
    }

    async function saveEntry() {
        const selectedType = byId("entry-type")?.value || "free_write";
        const required = requiredTierForEntry(selectedType);
        if (!requireTier(required, "This journal entry type")) return;

        let entryType = selectedType;
        if (selectedType === "goal_reflection") entryType = "other";
        const content = collectGuidedContent();
        const payload = {
            user_id: state.user.id,
            title: (byId("entry-title")?.value || "").trim(),
            content,
            entry_type: entryType,
            entry_date: byId("entry-date")?.value || localDateISO(),
            mood_score: null,
            energy_score: null,
            stress_score: null,
            emotions: state.editingEntryId
                ? (state.entries.find(entry => entry.id === state.editingEntryId)?.emotions || [])
                : [],
            tags: parseTags(byId("entry-tags")?.value),
            is_favorite: Boolean(byId("entry-favorite")?.checked),
            is_archived: false,
            updated_at: new Date().toISOString()
        };
        if (!validateEntry(payload)) return;

        const button = byId("save-entry");
        if (button) button.disabled = true;
        try {
            if (state.editingEntryId) {
                const existing = state.entries.find(entry => entry.id === state.editingEntryId);
                if (!existing) throw new Error("This entry is no longer available. Refresh your journal and try again.");
                const { data, error } = await supabase().from(TABLES.entries)
                    .update(payload)
                    .eq("id", state.editingEntryId)
                    .eq("user_id", state.user.id)
                    .select("id")
                    .maybeSingle();
                if (error) throw error;
                if (!data) throw new Error("The entry was not updated. It may have been removed or your access may have changed.");
                showToast("Journal entry updated.", "success");
            } else {
                const { data, error } = await supabase().from(TABLES.entries)
                    .insert(payload)
                    .select("id")
                    .single();
                if (error) throw error;
                if (!data?.id) throw new Error("The database did not confirm that the entry was saved.");
                showToast("Journal entry saved.", "success");
            }
            clearDraft();
            state.selectedEmotions.clear();
            resetComposer();
            await refreshJournal();
        } catch (error) {
            logError("Entry save failed", error);
            showToast(error.message || "Could not save your entry. Please try again.", "error");
        } finally {
            if (button) button.disabled = false;
        }
    }

    function editEntry(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry) return showToast("This entry could not be found.", "error");
        if (!requireTier(requiredTierForEntry(entry.entry_type), "Editing this entry")) return;
        state.editingEntryId = entry.id;
        if (byId("composer-heading")) byId("composer-heading").textContent = "Edit journal entry";
        if (byId("entry-title")) byId("entry-title").value = entry.title || "";
        if (byId("entry-content")) byId("entry-content").value = entry.content || "";
        if (byId("entry-type")) {
            const editableType = entry.entry_type === "other" ? "goal_reflection" : entry.entry_type;
            byId("entry-type").value = editableType;
        }
        if (byId("entry-date")) byId("entry-date").value = entry.entry_date;
        if (byId("entry-tags")) byId("entry-tags").value = (entry.tags || []).join(", ");
        if (byId("entry-favorite")) byId("entry-favorite").checked = Boolean(entry.is_favorite);
        if (byId("cancel-edit")) byId("cancel-edit").hidden = false;
        if (byId("edit-indicator")) byId("edit-indicator").textContent = `Editing entry from ${formatDate(entry.entry_date)}.`;
        renderGuidedFields(entry.entry_type);
        updateWordCount();
        byId("journal-writer")?.scrollIntoView({ behavior: "smooth", block: "start" });
        byId("entry-title")?.focus({ preventScroll: true });
        closeDialog("entry-view-dialog");
    }

    function createElement(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function entryLabel(type) {
        const labels = {
            free_write: "Free writing", daily_reflection: "Daily reflection",
            gratitude: "Gratitude", thought_record: "CBT thought record",
            stress_reflection: "Stress reflection", self_compassion: "Self-compassion",
            behavior_reflection: "Behaviour reflection", weekly_review: "Weekly review",
            other: "Personal reflection", custom: "Custom template"
        };
        return labels[type] || type.replaceAll("_", " ");
    }

    function makeEntryCard(entry, compact = false) {
        const card = createElement("article", "journal-entry-card");
        card.dataset.entryId = entry.id;
        const head = createElement("div", "entry-card-top");
        head.append(createElement("h4", "", entry.title || entryLabel(entry.entry_type)),
            createElement("time", "entry-card-date", formatDate(entry.entry_date)));
        const excerptText = (entry.content || "").slice(0, compact ? 130 : 230);
        const excerpt = createElement("p", "", excerptText + ((entry.content || "").length > excerptText.length ? "…" : ""));
        const tags = createElement("div", "entry-tags");
        tags.append(createElement("span", "entry-tag", entryLabel(entry.entry_type)));
        if (entry.is_favorite) tags.append(createElement("span", "entry-tag", "★ Favourite"));
        if (entry.is_archived) tags.append(createElement("span", "entry-tag", "Archived"));
        (entry.tags || []).slice(0, 5).forEach(tag => tags.append(createElement("span", "entry-tag", tag)));
        const bottom = createElement("div", "entry-card-bottom");
        const actions = createElement("div", "entry-card-actions");
        const view = createElement("button", "journal-btn secondary-btn", "View");
        view.type = "button"; view.dataset.action = "view-entry"; view.dataset.id = entry.id;
        const favorite = createElement("button", "journal-btn secondary-btn", entry.is_favorite ? "Unfavourite" : "Favourite");
        favorite.type = "button"; favorite.dataset.action = "favorite-entry"; favorite.dataset.id = entry.id;
        const archive = createElement("button", "journal-btn secondary-btn", entry.is_archived ? "Restore" : "Archive");
        archive.type = "button"; archive.dataset.action = entry.is_archived ? "restore-entry" : "archive-entry"; archive.dataset.id = entry.id;
        actions.append(view, favorite, archive);
        bottom.append(actions);
        card.append(head, tags, excerpt, bottom);
        return card;
    }

    function makeCheckinCard(checkin) {
        const card = createElement("article", "journal-entry-card checkin-history-card");
        const heading = createElement("div", "entry-card-top");
        heading.append(createElement("h4", "", "Daily wellbeing check-in"),
            createElement("time", "entry-card-date", formatDate(checkin.checkin_date)));
        const meta = createElement("div", "entry-tags");
        meta.append(createElement("span", "entry-tag", "Check-in"));
        const excerpt = createElement("p", "",
            `Mood ${checkin.mood_score}/10 · Energy ${checkin.energy_score ?? "—"}/10 · Stress ${checkin.stress_score ?? "—"}/10 · Sleep ${checkin.sleep_quality ?? "—"}/5`);
        if (checkin.note) excerpt.append(document.createTextNode(` — ${checkin.note.slice(0, 160)}`));
        card.append(heading, meta, excerpt);
        return card;
    }

    function showEntry(entry) {
        state.viewingEntryId = entry.id;
        if (byId("view-entry-title")) byId("view-entry-title").textContent = entry.title || entryLabel(entry.entry_type);
        if (byId("view-entry-date")) byId("view-entry-date").textContent = formatDate(entry.entry_date);
        const meta = byId("view-entry-meta");
        if (meta) {
            meta.replaceChildren();
            [entryLabel(entry.entry_type), ...(entry.emotions || []), ...(entry.is_favorite ? ["Favourite"] : [])]
                .forEach(value => meta.append(createElement("span", "entry-meta-chip", value)));
        }
        const body = byId("view-entry-body");
        if (body) {
            body.replaceChildren();
            (entry.content || "").split(/\n{2,}/).forEach(paragraph => body.append(createElement("p", "", paragraph)));
        }
        const tags = byId("view-entry-tags");
        if (tags) {
            tags.replaceChildren();
            (entry.tags || []).forEach(tag => tags.append(createElement("span", "entry-tag", tag)));
        }
        openDialog("entry-view-dialog");
    }

    function openDialog(id) {
        const dialog = byId(id);
        if (!dialog) return;
        if (typeof dialog.showModal === "function") {
            if (!dialog.open) dialog.showModal();
        } else {
            dialog.setAttribute("open", "");
        }
    }

    function closeDialog(id) {
        const dialog = byId(id);
        if (!dialog) return;
        if (typeof dialog.close === "function" && dialog.open) dialog.close();
        else dialog.removeAttribute("open");
    }

    function askConfirmation(title, message, action) {
        if (!state.preferences.confirmDelete) {
            action();
            return;
        }
        if (byId("confirm-dialog-title")) byId("confirm-dialog-title").textContent = title;
        if (byId("confirm-dialog-message")) byId("confirm-dialog-message").textContent = message;
        state.confirmAction = action;
        openDialog("journal-confirm-dialog");
    }

    async function deleteEntry(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry) return showToast("Entry not found.", "error");
        if (!requireTier(requiredTierForEntry(entry.entry_type), "Deleting this entry")) return;
        askConfirmation("Delete this entry?", "This journal entry will be permanently deleted.", async () => {
            try {
                const { data, error } = await supabase().from(TABLES.entries)
                    .delete().eq("id", id).eq("user_id", state.user.id).select("id");
                if (error) throw error;
                if (!data?.length) throw new Error("No entry was deleted. Your access may have changed.");
                closeDialog("entry-view-dialog");
                await refreshJournal();
                showToast("Entry deleted.", "success");
            } catch (error) {
                logError("Entry deletion failed", error);
                showToast(error.message || "Could not delete this entry.", "error");
            }
        });
    }

    async function restoreEntry(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry || !entry.is_archived) return;
        if (!requireTier(requiredTierForEntry(entry.entry_type), "Restoring this entry")) return;
        try {
            const { data, error } = await supabase().from(TABLES.entries)
                .update({ is_archived: false, updated_at: new Date().toISOString() })
                .eq("id", id).eq("user_id", state.user.id).select("id").maybeSingle();
            if (error) throw error;
            if (!data) throw new Error("The entry could not be restored.");
            entry.is_archived = false;
            renderDashboard();
            renderHistory();
            showToast("Entry restored to your journal.", "success");
        } catch (error) {
            logError("Restore failed", error);
            showToast(error.message || "Could not restore this entry.", "error");
        }
    }

    async function toggleFavorite(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry) return;
        if (!requireTier(requiredTierForEntry(entry.entry_type), "Changing this entry")) return;
        try {
            const { data, error } = await supabase().from(TABLES.entries)
                .update({ is_favorite: !entry.is_favorite, updated_at: new Date().toISOString() })
                .eq("id", id).eq("user_id", state.user.id).select("id").maybeSingle();
            if (error) throw error;
            if (!data) throw new Error("The entry could not be updated.");
            entry.is_favorite = !entry.is_favorite;
            renderDashboard();
            renderHistory();
            showToast(entry.is_favorite ? "Added to favourites." : "Removed from favourites.", "success");
        } catch (error) {
            logError("Favourite update failed", error);
            showToast(error.message || "Could not update favourite.", "error");
        }
    }

    async function archiveEntry(id) {
        const entry = state.entries.find(item => item.id === id);
        if (!entry) return;
        if (!requireTier(requiredTierForEntry(entry.entry_type), "Archiving this entry")) return;
        try {
            const { data, error } = await supabase().from(TABLES.entries)
                .update({ is_archived: true, updated_at: new Date().toISOString() })
                .eq("id", id).eq("user_id", state.user.id).select("id").maybeSingle();
            if (error) throw error;
            if (!data) throw new Error("The entry could not be archived.");
            await refreshJournal();
            showToast("Entry archived.", "success");
        } catch (error) {
            logError("Archive failed", error);
            showToast(error.message || "Could not archive this entry.", "error");
        }
    }

    function selectedScore(id, scaleMax = 5, dbMax = 10) {
        const value = Number(byId(id)?.value);
        if (!Number.isFinite(value)) return null;
        const mapped = scaleMax <= 1 ? dbMax : 1 + ((value - 1) * (dbMax - 1) / (scaleMax - 1));
        return Math.min(dbMax, Math.max(1, Math.round(mapped)));
    }

    function updateScoreLabels() {
        [["mood-score","mood-value"],["energy-score","energy-value"],["stress-score","stress-value"],["sleep-score","sleep-value"]]
            .forEach(([inputId, labelId]) => {
                const input = byId(inputId), label = byId(labelId);
                if (input && label) label.textContent = `${input.value} / 5`;
            });
    }

    function setSelectedEmotions(containerId, attribute, selectedSet) {
        $$(`[${attribute}]`, byId(containerId) || document).forEach(button => {
            const value = button.getAttribute(attribute);
            button.classList.toggle("active", selectedSet.has(value));
            button.setAttribute("aria-pressed", selectedSet.has(value) ? "true" : "false");
        });
    }

    async function saveCheckin() {
        if (!requireTier("standard", "Daily check-ins")) return;
        const mood = selectedScore("mood-score", 5, 10);
        const energy = selectedScore("energy-score", 5, 10);
        const stress = selectedScore("stress-score", 5, 10);
        const sleep = Number(byId("sleep-score")?.value || 3);
        if (!mood || sleep < 1 || sleep > 5) return showToast("Please provide a valid mood and sleep score.", "error");
        const payload = {
            user_id: state.user.id,
            checkin_date: localDateISO(),
            mood_score: mood,
            energy_score: energy,
            stress_score: stress,
            sleep_quality: sleep,
            emotions: Array.from(state.selectedEmotions),
            note: (byId("checkin-note")?.value || "").trim().slice(0, 3000)
        };
        const button = byId("save-checkin");
        if (button) button.disabled = true;
        try {
            const { data, error } = await supabase().from(TABLES.checkins)
                .upsert(payload, { onConflict: "user_id,checkin_date" })
                .select("id,checkin_date")
                .single();
            if (error) throw error;
            if (!data?.id) throw new Error("The database did not confirm the check-in.");
            showToast("Today's check-in saved.", "success");
            if (byId("checkin-state")) byId("checkin-state").textContent = "Today's check-in is saved. You can update it any time.";
            await refreshJournal();
        } catch (error) {
            logError("Check-in save failed", error);
            showToast(error.message || "Could not save your check-in.", "error");
        } finally {
            if (button) button.disabled = false;
        }
    }

    function populateTodayCheckin() {
        const checkin = state.checkins.find(item => item.checkin_date === localDateISO());
        if (!checkin) return;
        const toFivePointScale = score => Math.min(5, Math.max(1, Math.round(1 + ((Number(score) - 1) * 4 / 9))));
        if (byId("mood-score")) byId("mood-score").value = String(toFivePointScale(checkin.mood_score));
        if (byId("energy-score")) byId("energy-score").value = String(toFivePointScale(checkin.energy_score || 6));
        if (byId("stress-score")) byId("stress-score").value = String(toFivePointScale(checkin.stress_score || 6));
        if (byId("sleep-score")) byId("sleep-score").value = String(checkin.sleep_quality || 3);
        if (byId("checkin-note")) byId("checkin-note").value = checkin.note || "";
        state.selectedEmotions = new Set(checkin.emotions || []);
        setSelectedEmotions("emotion-options", "data-emotion", state.selectedEmotions);
        if (byId("checkin-state")) byId("checkin-state").textContent = "Today's check-in is saved. You can update it any time.";
        updateScoreLabels();
    }

    async function saveTriggerReflection() {
        if (!requireTier("advanced", "Trigger reflections")) return;
        const fields = [
            ["Situation", "trigger-context"], ["Response", "trigger-response"],
            ["What I needed", "trigger-need"], ["What may help next time", "trigger-helpful"]
        ];
        const answers = fields.map(([label, id]) => [label, (byId(id)?.value || "").trim()]);
        if (!answers.some(([, value]) => value)) return showToast("Add at least one detail to your reflection.", "warning");
        const content = answers.filter(([, value]) => value).map(([label, value]) => `${label}\n${value}`).join("\n\n");
        const payload = {
            user_id: state.user.id,
            title: "Trigger and response reflection",
            content,
            entry_type: "behavior_reflection",
            entry_date: localDateISO(),
            emotions: [],
            tags: ["trigger-reflection"],
            is_favorite: false,
            is_archived: false,
            updated_at: new Date().toISOString()
        };
        try {
            const { data, error } = await supabase().from(TABLES.entries).insert(payload).select("id").single();
            if (error) throw error;
            if (!data?.id) throw new Error("The database did not confirm this reflection.");
            fields.forEach(([, id]) => { if (byId(id)) byId(id).value = ""; });
            await refreshJournal();
            showToast("Advanced reflection saved to your journal.", "success");
        } catch (error) {
            logError("Trigger reflection save failed", error);
            showToast(error.message || "Could not save this reflection.", "error");
        }
    }

    async function saveTemplate(event) {
        event.preventDefault();
        if (!requireTier("pro", "Custom journal templates")) return;
        const title = (byId("template-name")?.value || "").trim();
        const description = (byId("template-description")?.value || "").trim();
        const prompts = (byId("template-prompts")?.value || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const prompt = prompts.join("\n");
        if (!title || title.length > 100) return showToast("Template title must be between 1 and 100 characters.", "error");
        if (!prompt || prompt.length > 5000) return showToast("Template prompts must total between 1 and 5,000 characters.", "error");
        const payload = {
            user_id: state.user.id,
            title,
            entry_type: "other",
            prompt,
            description: description.slice(0, 300),
            prompts
        };
        try {
            const { data, error } = await supabase().from(TABLES.templates).insert(payload)
                .select("id,user_id,title,entry_type,prompt,description,prompts,created_at,updated_at").single();
            if (error) throw error;
            if (!data?.id) throw new Error("The database did not confirm the template save.");
            state.templates.unshift(data);
            renderTemplates();
            closeDialog("template-builder-dialog");
            byId("template-builder-form")?.reset();
            showToast("Custom template saved.", "success");
        } catch (error) {
            logError("Template save failed", error);
            showToast(error.message || "Could not save the template.", "error");
        }
    }

    function renderTemplates() {
        const container = byId("custom-template-list");
        if (!container) return;
        container.replaceChildren();
        if (!hasTier("pro")) return;
        if (!state.templates.length) {
            const empty = createElement("div", "empty-state");
            empty.append(createElement("span", "", "✦"), createElement("b", "", "No custom templates yet"),
                createElement("p", "", "Your personal templates will appear here after you create them."));
            container.append(empty);
            return;
        }
        state.templates.forEach(template => {
            const card = createElement("article", "journal-entry-card");
            card.append(createElement("h3", "", template.title),
                createElement("p", "", template.description || (template.prompts || []).join(" · ")));
            const use = createElement("button", "journal-btn primary-btn", "Use template");
            use.type = "button"; use.dataset.action = "use-template"; use.dataset.id = template.id;
            const remove = createElement("button", "journal-btn danger-btn", "Delete");
            remove.type = "button"; remove.dataset.action = "delete-template"; remove.dataset.id = template.id;
            card.append(use, remove);
            container.append(card);
        });
    }

    function useTemplate(id) {
        if (!requireTier("pro", "Custom journal templates")) return;
        const template = state.templates.find(item => item.id === id);
        if (!template) return showToast("Template not found.", "error");
        const promptText = template.prompt || (template.prompts || []).join("\n");
        openWriter("custom", promptText);
        if (byId("prompt-text")) byId("prompt-text").textContent = promptText;
        if (byId("entry-title")) byId("entry-title").value = template.title;
        if (byId("entry-content")) byId("entry-content").value = (template.prompts || []).map(p => `${p}\n`).join("\n");
        updateWordCount();
    }

    async function deleteTemplate(id) {
        if (!requireTier("pro", "Custom journal templates")) return;
        const template = state.templates.find(item => item.id === id);
        if (!template) return;
        askConfirmation("Delete this template?", "This saved template will be permanently deleted. Existing journal entries will not be affected.", async () => {
            try {
                const { data, error } = await supabase().from(TABLES.templates)
                    .delete().eq("id", id).eq("user_id", state.user.id).select("id");
                if (error) throw error;
                if (!data?.length) throw new Error("The template could not be deleted.");
                state.templates = state.templates.filter(item => item.id !== id);
                renderTemplates();
                showToast("Template deleted.", "success");
            } catch (error) {
                logError("Template delete failed", error);
                showToast(error.message || "Could not delete the template.", "error");
            }
        });
    }

    function makeHistoryItems() {
        const entryItems = state.entries.map(entry => ({ kind: "entry", date: entry.entry_date, created: entry.created_at, record: entry }));
        const checkinItems = state.checkins.map(checkin => ({ kind: "checkin", date: checkin.checkin_date, created: checkin.created_at, record: checkin }));
        return [...entryItems, ...checkinItems];
    }

    function applyHistoryFilters(items) {
        const query = (byId("entry-search")?.value || "").trim().toLowerCase();
        const filter = byId("entry-filter")?.value || "all";
        const sort = byId("entry-sort")?.value || "newest";
        let result = items.filter(item => {
            if (filter === "favorite" && !(item.kind === "entry" && item.record.is_favorite)) return false;
            if (filter === "text" && item.kind !== "entry") return false;
            if (filter === "checkin" && item.kind !== "checkin") return false;
            if (state.activeTag !== "all" && !(item.kind === "entry" && (item.record.tags || []).includes(state.activeTag))) return false;
            if (query) {
                const record = item.record;
                const haystack = item.kind === "entry"
                    ? `${record.title} ${record.content} ${(record.tags || []).join(" ")} ${(record.emotions || []).join(" ")}`
                    : `${record.note || ""} ${(record.emotions || []).join(" ")}`;
                if (!haystack.toLowerCase().includes(query)) return false;
            }
            return true;
        });
        result.sort((a, b) => {
            if (sort === "oldest") return new Date(a.date) - new Date(b.date);
            if (sort === "updated") return new Date((b.record.updated_at || b.created) || 0) - new Date((a.record.updated_at || a.created) || 0);
            return new Date(b.date) - new Date(a.date);
        });
        return result;
    }

    function renderTagFilters() {
        const container = byId("history-tags");
        if (!container) return;
        const tags = Array.from(new Set(state.entries.flatMap(entry => entry.tags || []))).sort((a, b) => a.localeCompare(b));
        container.replaceChildren();
        const all = createElement("button", `tag-filter${state.activeTag === "all" ? " active" : ""}`, "All tags");
        all.type = "button"; all.dataset.tag = "all";
        container.append(all);
        tags.forEach(tag => {
            const button = createElement("button", `tag-filter${state.activeTag === tag ? " active" : ""}`, tag);
            button.type = "button"; button.dataset.tag = tag;
            container.append(button);
        });
    }

    function renderHistory() {
        const container = byId("journal-entry-list");
        if (!container) return;
        renderTagFilters();
        const filtered = applyHistoryFilters(makeHistoryItems());
        const visible = filtered.slice(0, state.historyOffset + PAGE_SIZE);
        container.replaceChildren();
        if (!visible.length) {
            const empty = createElement("div", "journal-empty-state");
            empty.append(createElement("span", "empty-state-icon", "✦"),
                createElement("h3", "", "No matching journal records"),
                createElement("p", "", "Try changing your search or filters, or create a new entry."));
            container.append(empty);
        } else {
            visible.forEach(item => {
                container.append(item.kind === "entry" ? makeEntryCard(item.record) : makeCheckinCard(item.record));
            });
        }
        state.historyHasMore = visible.length < filtered.length;
        const pagination = byId("history-pagination");
        if (pagination) pagination.hidden = !state.historyHasMore;
        if (byId("history-load-more")) byId("history-load-more").disabled = !state.historyHasMore;
    }

    function renderRecentEntries() {
        const container = byId("recent-entries");
        if (!container) return;
        container.replaceChildren();
        const recent = state.entries.filter(entry => !entry.is_archived).slice(0, 3);
        if (!recent.length) {
            const empty = createElement("div", "empty-state");
            empty.append(createElement("span", "", "✧"), createElement("b", "", "Your journal is ready"),
                createElement("p", "", "Your latest saved entries will appear here."));
            container.append(empty);
            return;
        }
        recent.forEach(entry => container.append(makeEntryCard(entry, true)));
    }

    function countActiveDays(start, end) {
        const dates = new Set();
        state.entries.forEach(entry => { if (entry.entry_date >= start && entry.entry_date <= end) dates.add(entry.entry_date); });
        state.checkins.forEach(item => { if (item.checkin_date >= start && item.checkin_date <= end) dates.add(item.checkin_date); });
        return dates.size;
    }

    function renderDashboard() {
        const today = localDateISO();
        const monthStart = `${today.slice(0, 7)}-01`;
        const monthEntries = state.entries.filter(entry => entry.entry_date >= monthStart && entry.entry_date <= today);
        const weekStartDate = new Date();
        weekStartDate.setHours(0, 0, 0, 0);
        const day = weekStartDate.getDay();
        weekStartDate.setDate(weekStartDate.getDate() - ((day + 6) % 7));
        const weekStart = localDateISO(weekStartDate);

        if (byId("stat-total")) byId("stat-total").textContent = String(state.entries.length);
        if (byId("stat-checkins")) byId("stat-checkins").textContent = String(state.checkins.length);
        if (byId("stat-active-days")) byId("stat-active-days").textContent = String(countActiveDays(monthStart, today));
        if (byId("stat-favorites")) byId("stat-favorites").textContent = String(state.entries.filter(entry => entry.is_favorite).length);
        if (byId("journal-today-date")) byId("journal-today-date").textContent = formatDate(new Date(), { weekday: "long", year: "numeric", month: "long", day: "numeric" });

        const weeklyEntries = state.entries.filter(entry => entry.entry_date >= weekStart && entry.entry_date <= today);
        const weeklyCheckins = state.checkins.filter(item => item.checkin_date >= weekStart && item.checkin_date <= today);
        if (byId("week-entry-count")) byId("week-entry-count").textContent = String(weeklyEntries.length);
        if (byId("week-checkin-count")) byId("week-checkin-count").textContent = String(weeklyCheckins.length);
        if (byId("week-active-days")) byId("week-active-days").textContent = String(countActiveDays(weekStart, today));
        $$("[data-day]", byId("week-activity-strip") || document).forEach(node => {
            const target = Number(node.dataset.day);
            const activeKeys = new Set([...weeklyEntries.map(x => x.entry_date), ...weeklyCheckins.map(x => x.checkin_date)]);
            const targetDate = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(weekStartDate); d.setDate(d.getDate() + i); return d;
            }).find(d => d.getDay() === target);
            node.classList.toggle("active", Boolean(targetDate && activeKeys.has(localDateISO(targetDate))));
        });
        renderRecentEntries();
        populateTodayCheckin();
        renderInsights();
    }

    function average(values) {
        const valid = values.filter(value => Number.isFinite(Number(value))).map(Number);
        if (!valid.length) return null;
        return valid.reduce((sum, value) => sum + value, 0) / valid.length;
    }

    function renderMetric(id, value) {
        const node = byId(id);
        if (node) node.textContent = value == null ? "—" : value.toFixed(1);
    }

    function destroyChart(key) {
        if (state.chartInstances[key]) {
            state.chartInstances[key].destroy();
            delete state.chartInstances[key];
        }
    }

    function chartCanvas(containerId, key) {
        const container = byId(containerId);
        if (!container) return null;
        container.replaceChildren();
        const canvas = document.createElement("canvas");
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", "Journal wellbeing chart");
        container.append(canvas);
        destroyChart(key);
        return canvas;
    }

    function makeLineChart(containerId, key, labels, datasets, options = {}) {
        if (!window.Chart) {
            const container = byId(containerId);
            if (container) container.textContent = "Charts are unavailable because Chart.js did not load.";
            return;
        }
        const canvas = chartCanvas(containerId, key);
        if (!canvas) return;
        state.chartInstances[key] = new window.Chart(canvas.getContext("2d"), {
            type: "line",
            data: { labels, datasets: datasets.map(dataset => ({
                label: dataset.label,
                data: dataset.data,
                borderColor: dataset.borderColor,
                backgroundColor: dataset.backgroundColor,
                tension: 0.3,
                spanGaps: true,
                fill: false
            })) },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: "index" },
                plugins: { legend: { display: datasets.length > 1 } },
                scales: { y: { min: 0, max: options.max || 10, ticks: { stepSize: options.step || 2 } } }
            }
        });
    }

    function renderInsights() {
        const range = hasTier("advanced") ? Number(byId("insight-range")?.value || 30) : 30;
        const cutoff = new Date(); cutoff.setHours(0, 0, 0, 0); cutoff.setDate(cutoff.getDate() - range + 1);
        const relevant = state.checkins.filter(item => {
            const date = dateFromISO(item.checkin_date);
            return date && date >= cutoff;
        }).sort((a, b) => a.checkin_date.localeCompare(b.checkin_date));

        renderMetric("insight-average-mood", average(relevant.map(item => item.mood_score)));
        renderMetric("insight-average-energy", average(relevant.map(item => item.energy_score)));
        renderMetric("insight-average-stress", average(relevant.map(item => item.stress_score)));
        if (byId("insight-total-checkins")) byId("insight-total-checkins").textContent = String(relevant.length);
        if (byId("insight-period")) byId("insight-period").textContent = `Last ${range} days`;

        const labels = relevant.map(item => formatDate(item.checkin_date, { month: "short", day: "numeric" }));
        const colors = {
            mood: { borderColor: "#7567d8", backgroundColor: "rgba(117,103,216,.12)" },
            energy: { borderColor: "#2b9b79", backgroundColor: "rgba(43,155,121,.12)" },
            stress: { borderColor: "#d28a3c", backgroundColor: "rgba(210,138,60,.12)" },
            sleep: { borderColor: "#4b8dc8", backgroundColor: "rgba(75,141,200,.12)" }
        };
        makeLineChart("mood-chart", "mood", labels, [{ label: "Mood", data: relevant.map(item => item.mood_score), ...colors.mood }]);
        makeLineChart("wellbeing-chart", "wellbeing", labels, [
            { label: "Energy", data: relevant.map(item => item.energy_score), ...colors.energy },
            { label: "Stress", data: relevant.map(item => item.stress_score), ...colors.stress },
            { label: "Sleep quality (×2)", data: relevant.map(item => item.sleep_quality == null ? null : item.sleep_quality * 2), ...colors.sleep }
        ]);
        if (hasTier("advanced")) {
            makeLineChart("advanced-mood-chart", "advancedMood", labels, [{ label: "Mood", data: relevant.map(item => item.mood_score), ...colors.mood }]);
            makeLineChart("advanced-energy-chart", "advancedEnergy", labels, [{ label: "Energy", data: relevant.map(item => item.energy_score), ...colors.energy }]);
            makeLineChart("advanced-stress-chart", "advancedStress", labels, [{ label: "Stress", data: relevant.map(item => item.stress_score), ...colors.stress }]);
        }
    }

    async function refreshJournal() {
        await loadJournalData();
        renderDashboard();
        renderHistory();
    }

    function renderAll() {
        renderDashboard();
        renderHistory();
        renderTemplates();
    }

    function scrollToSection(id) {
        const target = byId(id);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function setQuickMood(value) {
        const score = clampNumber(value, 1, 5, null);
        if (!score) return;
        state.quickMood = score;
        if (byId("mood-score")) byId("mood-score").value = String(score);
        updateScoreLabels();
        $$("[data-quick-mood]").forEach(button => {
            const active = Number(button.dataset.quickMood) === score;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        scrollToSection("journal-checkin");
    }

    function exportJournal() {
        const bundle = {
            exported_at: new Date().toISOString(),
            account: { email: state.user.email || null, plan: state.tier },
            entries: state.entries,
            checkins: state.checkins,
            templates: hasTier("pro") ? state.templates : []
        };
        const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `lifetrack-journal-${localDateISO()}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showToast("Your journal export is ready.", "success");
    }

    async function deleteAllJournalData() {
        askConfirmation("Delete all journal data?", "This permanently deletes your journal entries and daily check-ins. Your account profile and subscription are not affected. Saved Pro templates will also be deleted if your plan permits it.", async () => {
            try {
                const client = supabase();
                const entries = await client.from(TABLES.entries).delete().eq("user_id", state.user.id).select("id");
                if (entries.error) throw entries.error;
                const checkins = await client.from(TABLES.checkins).delete().eq("user_id", state.user.id).select("id");
                if (checkins.error) throw checkins.error;
                if (hasTier("pro")) {
                    const templates = await client.from(TABLES.templates).delete().eq("user_id", state.user.id).select("id");
                    if (templates.error) throw templates.error;
                }
                // preferences has no DELETE policy in the inspected schema; reset supported values instead.
                const preferenceReset = await client.from(TABLES.preferences).upsert({
                    user_id: state.user.id,
                    reminder_enabled: false,
                    reminder_time: null,
                    weekly_review_day: 0
                }, { onConflict: "user_id" });
                if (preferenceReset.error) throw preferenceReset.error;
                localStorage.removeItem(`lifetrack_journal_preferences_${state.user.id}`);
                localStorage.removeItem(`lifetrack_journal_draft_${state.user.id}`);
                state.preferences = { defaultMood: "", editorSize: "medium", autosave: true, confirmDelete: true };
                await refreshJournal();
                showToast("Your journal entries and check-ins were deleted.", "success");
            } catch (error) {
                logError("Journal data deletion failed", error);
                showToast(error.message || "Journal data could not be fully deleted. Please try again.", "error");
                try { await refreshJournal(); } catch (refreshError) { logError("Refresh after deletion failed", refreshError); }
            }
        });
    }

    function bindEvents() {
        if (state.listenersBound) return;
        state.listenersBound = true;

        byId("save-entry")?.addEventListener("click", saveEntry);
        byId("cancel-edit")?.addEventListener("click", () => { resetComposer(); restoreDraft(); });
        byId("clear-entry")?.addEventListener("click", () => {
            askConfirmation("Clear this draft?", "The text currently in the editor will be cleared.", () => {
                resetComposer(); clearDraft();
            });
        });
        byId("entry-content")?.addEventListener("input", () => { updateWordCount(); scheduleDraftSave(); });
        ["entry-title", "entry-tags", "entry-type", "entry-date"].forEach(id => {
            byId(id)?.addEventListener("input", scheduleDraftSave);
            byId(id)?.addEventListener("change", scheduleDraftSave);
        });
        byId("entry-type")?.addEventListener("change", event => {
            const type = event.target.value;
            if (!requireTier(requiredTierForEntry(type), "This writing mode")) {
                event.target.value = "free_write";
                return;
            }
            state.currentPrompt = choosePrompt(type);
            if (byId("prompt-text")) byId("prompt-text").textContent = state.currentPrompt;
            renderGuidedFields(type);
        });
        byId("next-prompt")?.addEventListener("click", () => {
            const type = byId("entry-type")?.value || "free_write";
            const prompt = choosePrompt(type);
            state.currentPrompt = prompt;
            if (byId("prompt-text")) byId("prompt-text").textContent = prompt;
        });

        byId("save-checkin")?.addEventListener("click", saveCheckin);
        ["mood-score", "energy-score", "stress-score", "sleep-score"].forEach(id => byId(id)?.addEventListener("input", updateScoreLabels));
        byId("emotion-options")?.addEventListener("click", event => {
            const button = event.target.closest("[data-emotion]");
            if (!button) return;
            const emotion = button.dataset.emotion;
            if (state.selectedEmotions.has(emotion)) state.selectedEmotions.delete(emotion);
            else state.selectedEmotions.add(emotion);
            setSelectedEmotions("emotion-options", "data-emotion", state.selectedEmotions);
        });
        byId("save-trigger")?.addEventListener("click", saveTriggerReflection);

        byId("template-builder-form")?.addEventListener("submit", saveTemplate);
        byId("create-template")?.addEventListener("click", () => {
            if (requireTier("pro", "Custom templates")) openDialog("template-builder-dialog");
        });

        byId("entry-search")?.addEventListener("input", () => { state.historyOffset = 0; renderHistory(); });
        ["entry-filter", "entry-sort"].forEach(id => byId(id)?.addEventListener("change", () => { state.historyOffset = 0; renderHistory(); }));
        byId("history-load-more")?.addEventListener("click", () => { state.historyOffset += PAGE_SIZE; renderHistory(); });
        byId("history-tags")?.addEventListener("click", event => {
            const button = event.target.closest("[data-tag]");
            if (!button) return;
            state.activeTag = button.dataset.tag;
            state.historyOffset = 0;
            renderHistory();
        });

        byId("view-entry-edit")?.addEventListener("click", () => {
            const entry = state.entries.find(item => item.id === state.viewingEntryId);
            if (entry) editEntry(entry.id);
        });
        byId("view-entry-delete")?.addEventListener("click", () => {
            if (state.viewingEntryId) deleteEntry(state.viewingEntryId);
        });

        byId("journal-entry-list")?.addEventListener("click", event => handleDelegatedAction(event));
        byId("recent-entries")?.addEventListener("click", event => handleDelegatedAction(event));
        byId("custom-template-list")?.addEventListener("click", event => handleDelegatedAction(event));

        document.addEventListener("click", event => {
            const action = event.target.closest("[data-journal-action]");
            if (action) {
                const name = action.dataset.journalAction;
                if (name === "new-entry") { resetComposer(); openWriter("free_write"); }
                if (name === "checkin") scrollToSection("journal-checkin");
                if (name === "use-prompt") {
                    const prompt = byId("daily-question")?.textContent || "";
                    resetComposer(); openWriter("daily_reflection", prompt);
                }
            }
            const modeButton = event.target.closest("[data-mode]");
            if (modeButton) {
                const mode = modeButton.dataset.mode;
                if (!ENTRY_TYPES.has(mode)) return;
                if (mode === "custom") {
                    if (requireTier("pro", "Custom reflection templates")) openDialog("template-builder-dialog");
                    return;
                }
                resetComposer();
                openWriter(mode);
            }
            const quickMood = event.target.closest("[data-quick-mood]");
            if (quickMood) setQuickMood(quickMood.dataset.quickMood);
        });

        byId("insight-range")?.addEventListener("change", () => {
            if (!requireTier("advanced", "Advanced wellbeing insights")) {
                byId("insight-range").value = "30";
                return;
            }
            renderInsights();
        });

        byId("save-journal-preferences")?.addEventListener("click", savePreferences);
        byId("export-journal")?.addEventListener("click", exportJournal);
        byId("delete-journal-data")?.addEventListener("click", deleteAllJournalData);

        byId("journal-toast-close")?.addEventListener("click", () => { if (byId("journal-toast")) byId("journal-toast").hidden = true; });
        byId("confirm-dialog-cancel")?.addEventListener("click", () => { state.confirmAction = null; closeDialog("journal-confirm-dialog"); });
        byId("confirm-dialog-accept")?.addEventListener("click", async () => {
            const action = state.confirmAction;
            state.confirmAction = null;
            closeDialog("journal-confirm-dialog");
            if (typeof action === "function") await action();
        });
        $$("[data-close-dialog]").forEach(button => button.addEventListener("click", () => closeDialog(button.dataset.closeDialog)));
        ["template-builder-dialog", "entry-view-dialog", "journal-confirm-dialog"].forEach(id => {
            byId(id)?.addEventListener("click", event => {
                if (event.target === event.currentTarget) event.currentTarget.close();
            });
        });

        byId("desktop-theme-toggle")?.addEventListener("click", toggleTheme);
        byId("menu-toggle")?.addEventListener("click", () => {
            byId("sidebar")?.classList.toggle("open");
            byId("sidebar-overlay")?.classList.toggle("active");
        });
        byId("sidebar-overlay")?.addEventListener("click", () => {
            byId("sidebar")?.classList.remove("open");
            byId("sidebar-overlay")?.classList.remove("active");
        });
        // auth-guard.js owns the logout button listener and session cleanup.

        const sectionAliases = {
            "journal-history": "journal-history-section",
            "journal-settings": "journal-preferences-section"
        };
        document.addEventListener("click", event => {
            const anchor = event.target.closest('a[href^="#"]');
            if (!anchor) return;
            const rawId = anchor.getAttribute("href").slice(1);
            const targetId = sectionAliases[rawId] || rawId;
            if (targetId !== rawId) {
                event.preventDefault();
                scrollToSection(targetId);
            }
        });
        $$(".workspace-link").forEach(link => link.addEventListener("click", () => {
            $$(".workspace-link").forEach(item => item.classList.toggle("active", item === link));
        }));
    }

    function handleDelegatedAction(event) {
        const button = event.target.closest("[data-action]");
        if (!button) return;
        const id = button.dataset.id;
        switch (button.dataset.action) {
            case "view-entry": {
                const entry = state.entries.find(item => item.id === id);
                if (entry) showEntry(entry);
                break;
            }
            case "favorite-entry": toggleFavorite(id); break;
            case "archive-entry": archiveEntry(id); break;
            case "restore-entry": restoreEntry(id); break;
            case "use-template": useTemplate(id); break;
            case "delete-template": deleteTemplate(id); break;
            default: break;
        }
    }

    function toggleTheme() {
        const root = document.documentElement;
        const current = root.dataset.theme || localStorage.getItem("lifetrack_theme") || "light";
        const next = current === "dark" ? "light" : "dark";
        root.dataset.theme = next;
        document.body.dataset.theme = next;
        try { localStorage.setItem("lifetrack_theme", next); } catch (error) { logError("Theme preference failed", error); }
    }

    function initialiseTheme() {
        let saved = "light";
        try { saved = localStorage.getItem("lifetrack_theme") || "light"; } catch (_) {}
        document.documentElement.dataset.theme = saved;
        document.body.dataset.theme = saved;
    }

    function initialiseNavigation() {
        const sections = $$(".journal-section");
        if (!("IntersectionObserver" in window)) return;
        const observer = new IntersectionObserver(entries => {
            const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
            if (!visible) return;
            $$(".workspace-link").forEach(link => {
                const active = link.getAttribute("href") === `#${visible.target.id}`;
                link.classList.toggle("active", active);
            });
        }, { rootMargin: "-18% 0px -65% 0px", threshold: [0, .15, .35] });
        sections.forEach(section => observer.observe(section));
    }

    async function initialise() {
        if (state.initialized) return;
        setLoading(true, "Verifying your account and subscription...");
        state.supabase = window.lifeTrackSupabase || null;
        if (!state.supabase) {
            setLoading(false);
            setConnection("Offline", false);
            showToast("LifeTrack could not connect to Supabase. Check supabase.js and the network.", "error");
            return;
        }
        try {
            await verifySessionAndSubscription();
            watchAuthSession();
            displayAccount();
            applyTierInterface();
            const serverPreferences = await loadJournalData();
            if (serverPreferences) {
                // Only columns that actually exist in wellbeing_journal_preferences are read.
                state.serverPreferences = serverPreferences;
            }
            bindEvents();
            initialiseTheme();
            initialiseNavigation();
            if (byId("entry-date")) byId("entry-date").value = localDateISO();
            if (byId("entry-title")) byId("entry-title").maxLength = 180;
            if (byId("entry-content")) byId("entry-content").maxLength = 50000;
            if (byId("template-name")) byId("template-name").maxLength = 100;
            if (byId("template-prompts")) byId("template-prompts").maxLength = 5000;
            if (byId("checkin-note")) byId("checkin-note").maxLength = 3000;
            if (byId("daily-question")) {
                const question = choosePrompt("daily_reflection");
                byId("daily-question").textContent = question;
            }
            restoreDraft();
            updateScoreLabels();
            renderAll();
            state.initialized = true;
            setLoading(false);
            console.info(`LifeTrack Journal ${VERSION} initialized for ${state.tier}.`);
        } catch (error) {
            logError("Initialization failed", error);
            setLoading(false);
            setConnection("Unable to sync", false);
            if (!window.location.pathname.endsWith("auth.html") && !window.location.pathname.endsWith("pay.html")) {
                showToast(error.message || "Journal initialization failed. Please refresh.", "error");
            }
        }
    }

    lockPaidInterface();

    // auth-guard.js dispatches this after its own authentication check.
    // The journal also verifies the Supabase session and active subscription itself.
    document.addEventListener("lifetrack:ready", () => { initialise(); }, { once: true });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            if (window.lifeTrackUser) initialise();
        }, { once: true });
    } else if (window.lifeTrackUser) {
        initialise();
    }

    // Catch auth completion that happens just after this deferred script starts.
    window.setTimeout(() => {
        if (!state.initialized && window.lifeTrackUser) initialise();
    }, 1200);

})();
