
/* =========================================================
   LIFETRACK JOURNAL SYSTEM
   Potter Tech Creation | 2026

   Requires:
   - supabase.js
   - auth-guard.js
   - journal.html
   - journal.css

   Database:
   - wellbeing_journal_entries
   - wellbeing_journal_checkins
   - wellbeing_journal_templates
   - wellbeing_journal_preferences

   Plans:
   Standard < Advanced < Pro
========================================================= */

(() => {
  "use strict";

  /* =======================================================
     CONFIGURATION
  ======================================================= */

  const supabase = window.lifeTrackSupabase;

  const TABLES = {
    entries: "wellbeing_journal_entries",
    checkins: "wellbeing_journal_checkins",
    templates: "wellbeing_journal_templates",
    preferences: "wellbeing_journal_preferences"
  };

  const PAGE_SIZE = 30;

  const PLAN_LEVEL = {
    standard: 1,
    advanced: 2,
    pro: 3
  };

  const ENTRY_ACCESS = {
    thought_record: "advanced",
    stress_reflection: "advanced",
    self_compassion: "advanced",
    behavior_reflection: "advanced",
    weekly_review: "advanced",
    custom: "pro"
  };

  const TYPE_LABELS = {
    free_write: "Free writing",
    daily_reflection: "Daily reflection",
    gratitude: "Gratitude",
    thought_record: "Thought record",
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
    other: "Other",
    stress_reflection: "Stress reflection",
    behavior_reflection: "Behavior reflection",
    weekly_review: "Weekly review",
    custom: "Custom entry"
  };

  const GUIDED_PROMPTS = {
    gratitude: [
      "What are three things you appreciate today?",
      "Why do these things matter to you?",
      "How can you carry this appreciation forward?"
    ],

    daily_reflection: [
      "What happened today?",
      "What went well?",
      "What challenged you?",
      "What did you learn?",
      "What is one thing you want to improve tomorrow?"
    ],

    thought_record: [
      "What situation triggered the difficult thought?",
      "What automatic thought came to mind?",
      "What emotions did you experience?",
      "What evidence supports this thought?",
      "What evidence challenges this thought?",
      "What is a more balanced perspective?"
    ],

    stress_reflection: [
      "What is causing you stress?",
      "How is this affecting you?",
      "Which parts are within your control?",
      "What is one manageable action you can take?"
    ],

    self_compassion: [
      "What difficult experience are you facing?",
      "What would you say to a friend in this situation?",
      "What do you need to hear right now?",
      "How can you treat yourself with understanding?"
    ],

    behavior_reflection: [
      "What happened before the behavior?",
      "What triggered it?",
      "What did you do?",
      "What happened afterward?",
      "What could you try differently next time?"
    ],

    weekly_review: [
      "What were your biggest achievements this week?",
      "What was difficult?",
      "What did you learn about yourself?",
      "What habits or patterns did you notice?",
      "What are your priorities for next week?"
    ]
  };

  const DAILY_PROMPTS = [
    {
      title: "What went well today?",
      copy: "Think about one small thing you appreciated today."
    },
    {
      title: "What did you learn?",
      copy: "Reflect on an experience that taught you something."
    },
    {
      title: "What deserves your attention?",
      copy: "Identify one important thing you have been avoiding."
    },
    {
      title: "What are you grateful for?",
      copy: "Notice the people, opportunities or small moments you value."
    },
    {
      title: "What would you do differently?",
      copy: "Consider one experience and what it taught you."
    },
    {
      title: "How are you really feeling?",
      copy: "Give yourself space to describe your current emotions honestly."
    },
    {
      title: "What is your next step?",
      copy: "Choose one realistic action that can move you forward."
    }
  ];

  /* =======================================================
     APPLICATION STATE
  ======================================================= */

  let currentUser = null;
  let currentPlan = null;

  let entries = [];
  let checkins = [];
  let templates = [];

  let editingEntryId = null;
  let viewingEntryId = null;
  let currentTemplateId = null;

  let historyOffset = 0;
  let historyHasMore = false;
  let historyLoading = false;

  let currentConfirmAction = null;

  let charts = {};
  let preferences = {};

  let initialized = false;

  const $ = (id) => document.getElementById(id);

  /* =======================================================
     BASIC UTILITIES
  ======================================================= */

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function todayISO() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function formatDate(value) {
    if (!value) return "No date";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return "No date";

    return date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function formatDateTime(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleString();
  }

  function parseList(value) {
    return String(value || "")
      .split(",")
      .map(item => item.trim())
      .filter(Boolean);
  }

  function numberOrNull(value, min, max) {
    if (value === "" || value === null || value === undefined) {
      return null;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) return null;

    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function showToast(message, type = "success") {
    const container = $("toast-container");

    if (!container) return;

    const toast = document.createElement("div");

    toast.className = `toast ${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, 4000);
  }

  function showNotice(message, type = "info") {
    const notice = $("app-notice");

    if (!notice) return;

    notice.textContent = message;
    notice.className = `app-notice ${type}`;

    notice.hidden = false;
  }

  function hideNotice() {
    const notice = $("app-notice");

    if (notice) {
      notice.hidden = true;
      notice.textContent = "";
    }
  }

  function setText(id, value) {
    const element = $(id);

    if (element) {
      element.textContent = value ?? "";
    }
  }

  function setButtonLoading(button, loading, label) {
    if (!button) return;

    button.disabled = loading;

    if (label && loading) {
      button.dataset.originalText ||= button.textContent;
      button.textContent = label;
    } else if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
      delete button.dataset.originalText;
    }
  }

  function emptyState(message) {
    return `
      <div class="empty-state">
        <i class="fa-solid fa-book-open"></i>
        <p>${escapeHTML(message)}</p>
      </div>
    `;
  }

  function getErrorMessage(error) {
    console.error("Journal error:", error);

    return error?.message || "Something went wrong. Please try again.";
  }

  /* =======================================================
     PLAN ACCESS
  ======================================================= */

  function hasPlan(requiredPlan = "standard") {
    if (!currentPlan) return false;

    const current = PLAN_LEVEL[currentPlan] || 0;
    const required = PLAN_LEVEL[requiredPlan] || 99;

    return current >= required;
  }

  function canUseEntryType(type) {
    const required = ENTRY_ACCESS[type] || "standard";

    return hasPlan(required);
  }

  function verifyEntryAccess(type) {
    if (canUseEntryType(type)) return true;

    showToast(
      `This feature requires the ${ENTRY_ACCESS[type] || "paid"} plan.`,
      "warning"
    );

    return false;
  }

  function applyTierAccess() {
    document.querySelectorAll("[data-required-tier]").forEach(element => {
      const required = element.dataset.requiredTier;

      const allowed = hasPlan(required);

      element.classList.toggle("tier-locked", !allowed);
      element.classList.toggle("tier-unlocked", allowed);

      element.setAttribute("aria-disabled", String(!allowed));
    });

    const entryType = $("entry-type");

    if (entryType) {
      [...entryType.options].forEach(option => {
        const required = option.dataset.tier || "standard";

        option.disabled = !hasPlan(required);
      });
    }

    const descriptions = {
      standard: {
        heading: "Your Standard journal",
        message: "Write freely, reflect on your day, record gratitude and understand your personal history."
      },
      advanced: {
        heading: "Your Advanced journal",
        message: "You have access to structured reflection, thought records, stress and behavior exercises."
      },
      pro: {
        heading: "Your Pro journal",
        message: "You have access to all journal features, including your personal template library."
      }
    };

    const info = descriptions[currentPlan] || descriptions.standard;

    setText("tier-heading", info.heading);
    setText("tier-message", info.message);

    setText("subscription-plan", currentPlan.toUpperCase());
    setText("top-plan-label", currentPlan.toUpperCase());
    setText("sidebar-user-plan", `${currentPlan.toUpperCase()} MEMBER`);
    setText("tier-banner-badge", currentPlan.toUpperCase());

    setText(
      "subscription-description",
      `${currentPlan.charAt(0).toUpperCase()}${currentPlan.slice(1)} membership`
    );

    const expiry = currentUser?.subscription?.ends_at;

    setText(
      "subscription-expiry",
      expiry ? `Expires ${formatDate(expiry)}` : "Active subscription"
    );
  }

  /* =======================================================
     AUTHENTICATION INITIALIZATION
  ======================================================= */

  async function initialize(user) {
    if (initialized) return;

    if (!supabase || !user?.id || !user?.subscription) {
      showAccessError(
        "Your account could not be verified. Please refresh the page."
      );

      return;
    }

    currentUser = user;
    currentPlan = String(user.subscription.plan || "").toLowerCase();

    if (!PLAN_LEVEL[currentPlan]) {
      showAccessError("Your subscription plan is invalid.");

      return;
    }

    initialized = true;

    setText(
      "sidebar-user-name",
      user.user_metadata?.full_name ||
      user.user_metadata?.username ||
      user.email ||
      "Journal member"
    );

    const name =
      user.user_metadata?.full_name ||
      user.email ||
      "U";

    const initial = String(name).trim().charAt(0).toUpperCase();

    setText("profile-avatar", initial);
    setText("user-avatar", initial);

    setText("connection-label", "Connected");
    $("connection-dot")?.classList.add("connected");

    const loading = $("app-loading");
    const app = $("app-container");

    if (loading) loading.hidden = true;
    if (app) app.hidden = false;

    applyTierAccess();

    initializeNavigation();
    initializeWriter();
    initializeCheckin();
    initializeHistory();
    initializeToolkit();
    initializePreferences();
    initializeDialogs();
    initializeTemplates();
    initializeDataManagement();

    setText("today-label", formatDate(todayISO()));

    setDailyPrompt();

    await loadInitialData();
  }

  function showAccessError(message) {
    console.error("Journal access error:", message);

    const loading = $("app-loading");

    if (loading) {
      loading.innerHTML = `
        <div class="loading-brand">LifeTrack</div>
        <p>${escapeHTML(message)}</p>
        <button class="primary-button" onclick="window.location.reload()">
          Try again
        </button>
      `;
    }
  }

  document.addEventListener("lifetrack:ready", event => {
    initialize(event.detail);
  });

  /* =======================================================
     NAVIGATION
  ======================================================= */

  function initializeNavigation() {
    document.querySelectorAll("[data-section]").forEach(button => {
      button.addEventListener("click", () => {
        const section = button.dataset.section;

        if (section === "templates" && !hasPlan("pro")) {
          showToast("Templates are available on Pro.", "warning");
          return;
        }

        navigateTo(section);
      });
    });

    document.querySelectorAll("[data-go-section]").forEach(button => {
      button.addEventListener("click", () => {
        navigateTo(button.dataset.goSection);
      });
    });

    $("new-entry-button")?.addEventListener("click", () => {
      resetWriter();
      navigateTo("writer");
    });

    $("prompt-write")?.addEventListener("click", () => {
      setEntryType("daily_reflection");
      navigateTo("writer");
    });

    $("menu-toggle")?.addEventListener("click", () => {
      $("sidebar")?.classList.add("open");
      $("sidebar-overlay")?.classList.add("visible");
    });

    $("close-sidebar")?.addEventListener("click", closeSidebar);
    $("sidebar-overlay")?.addEventListener("click", closeSidebar);
  }

  function closeSidebar() {
    $("sidebar")?.classList.remove("open");
    $("sidebar-overlay")?.classList.remove("visible");
  }

  function navigateTo(sectionId) {
    const target = $(sectionId);

    if (!target) return;

    document.querySelectorAll(".page-section").forEach(section => {
      section.classList.remove("active");
    });

    document.querySelectorAll(".nav-link[data-section]").forEach(link => {
      link.classList.toggle(
        "active",
        link.dataset.section === sectionId
      );
    });

    target.classList.add("active");

    closeSidebar();

    if (sectionId === "insights") {
      loadInsights();
    }

    if (sectionId === "templates") {
      loadTemplates();
    }

    if (sectionId === "history") {
      renderHistory();
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  /* =======================================================
     INITIAL DATA
  ======================================================= */

    async function loadInitialData() {
    try {
      hideNotice();

      await Promise.all([
        loadEntries(),
        loadCheckins(),
        loadPreferences()
      ]);

      updateDashboard();
      renderHistory();
      loadInsights();

      // Apply the correct features for the user's subscription.
      applyTierAccess();

      // Custom templates are Pro-only.
      if (hasPlan("pro")) {
        await loadTemplates();
      } else {
        templates = [];
        renderTemplates();
      }

    } catch (error) {
      showNotice(getErrorMessage(error), "error");
    }
    }
  
  /* =======================================================
     JOURNAL ENTRIES
  ======================================================= */

  async function loadEntries() {
    const { data, error } = await supabase
      .from(TABLES.entries)
      .select("*")
      .eq("user_id", currentUser.id)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    entries = data || [];
  }

  function collectEntryData() {
    const type = $("entry-type").value;

    return {
      user_id: currentUser.id,
      title: $("entry-title").value.trim(),
      content: $("entry-content").value.trim(),
      entry_type: type === "goal_reflection" ? "other" : type,
      entry_date: $("entry-date").value || todayISO(),

      mood_score: numberOrNull($("entry-mood").value, 1, 10),
      energy_score: numberOrNull($("entry-energy").value, 1, 10),
      stress_score: numberOrNull($("entry-stress").value, 1, 10),

      emotions: parseList($("entry-emotions").value),
      tags: parseList($("entry-tags").value),

      is_favorite: $("entry-favorite").checked,
      is_archived: false
    };
  }

  async function saveEntry() {
    const button = $("save-entry");

    const data = collectEntryData();

    if (!data.content) {
      showToast("Write something before saving.", "warning");
      $("entry-content").focus();
      return;
    }

    if (data.content.length > 50000) {
      showToast("Your entry is too long.", "warning");
      return;
    }

    if (!verifyEntryAccess(data.entry_type)) return;

    setButtonLoading(button, true, "Saving...");

    try {
      let query;

      if (editingEntryId) {
        query = await supabase
          .from(TABLES.entries)
          .update(data)
          .eq("id", editingEntryId)
          .eq("user_id", currentUser.id)
          .select()
          .single();
      } else {
        query = await supabase
          .from(TABLES.entries)
          .insert(data)
          .select()
          .single();
      }

      if (query.error) throw query.error;

      showToast(
        editingEntryId ? "Entry updated." : "Entry saved."
      );

      resetWriter();

      await loadEntries();

      updateDashboard();
      renderHistory();
      loadInsights();

      navigateTo("overview");

    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setButtonLoading(button, false);
    }
  }

  function initializeWriter() {
    $("save-entry")?.addEventListener("click", saveEntry);

    $("clear-entry")?.addEventListener("click", resetWriter);

    $("cancel-edit")?.addEventListener("click", resetWriter);

    $("entry-content")?.addEventListener("input", updateWordCount);

    $("entry-type")?.addEventListener("change", event => {
      const type = event.target.value;

      if (!verifyEntryAccess(type)) {
        event.target.value = "free_write";
        return;
      }

      updateGuidedFields(type);
    });

    $("entry-mood")?.addEventListener("change", event => {
      const value = numberOrNull(event.target.value, 1, 10);
      event.target.value = value ?? "";
    });

    $("entry-energy")?.addEventListener("change", event => {
      const value = numberOrNull(event.target.value, 1, 10);
      event.target.value = value ?? "";
    });

    $("entry-stress")?.addEventListener("change", event => {
      const value = numberOrNull(event.target.value, 1, 10);
      event.target.value = value ?? "";
    });

    $("entry-date").value = todayISO();

    updateGuidedFields("free_write");

    loadRecoveryDraft();

    $("entry-content")?.addEventListener("input", saveRecoveryDraft);
    $("entry-title")?.addEventListener("input", saveRecoveryDraft);
  }

  function updateWordCount() {
    const content = $("entry-content")?.value || "";

    const words = content.trim()
      ? content.trim().split(/\s+/).length
      : 0;

    setText("word-count", words);
    setText("character-count", content.length);

    setText(
      "save-state",
      content.trim() ? "Unsaved changes" : "Not saved"
    );
  }

  function setEntryType(type) {
    if (!canUseEntryType(type)) {
      showToast("This reflection requires a higher plan.", "warning");
      return;
    }

    $("entry-type").value = type;

    updateGuidedFields(type);
  }

  function updateGuidedFields(type) {
    
    const container = $("guided-fields");

    if (!container) return;

    const prompts = GUIDED_PROMPTS[type] || (
      type === "goal_reflection"
        ? [
            "What goal are you working toward?",
            "What progress have you made?",
            "What is currently stopping you?",
            "What is your next practical action?"
          ]
        : []
    );

    const promptText = $("prompt-text");

    if (!prompts.length) {
      container.innerHTML = "";
      if (promptText) {
        promptText.textContent = "Write freely and explore your thoughts.";
      }
      return;
    }

    if (promptText) {
      promptText.textContent = prompts[0];
    }

    container.innerHTML = `
      <div class="guided-questions">
        <h3>${escapeHTML(TYPE_LABELS[type] || "Guided reflection")}</h3>
        <p>Use these questions to organize your reflection.</p>

        ${prompts.map((question, index) => `
          <label class="field-label guided-question">
            ${index + 1}. ${escapeHTML(question)}
            <textarea
              rows="3"
              maxlength="5000"
              data-guided-answer="${index}"
              placeholder="Write your answer..."
            ></textarea>
          </label>
        `).join("")}

        <button type="button" class="secondary-button" id="insert-guided-answers">
          Insert answers into journal
        </button>
      </div>
    `;

    $("insert-guided-answers")?.addEventListener("click", () => {
      const answers = [...container.querySelectorAll("[data-guided-answer]")]
        .map((field, index) => {
          const answer = field.value.trim();

          return answer
            ? `${prompts[index]}\n${answer}`
            : "";
        })
        .filter(Boolean);

      if (!answers.length) {
        showToast("Answer at least one question first.", "warning");
        return;
      }

      const editor = $("entry-content");

      if (!editor) return;

      editor.value = [
        editor.value.trim(),
        answers.join("\n\n")
      ].filter(Boolean).join("\n\n");

      updateWordCount();
      saveRecoveryDraft();

      showToast("Your answers have been added.");
    });
  }

  /* =======================================================
     RECOVERY DRAFT
  ======================================================= */

  const RECOVERY_KEY = "lifetrack_journal_recovery";

  function saveRecoveryDraft() {
    if (!$("journal-autosave")?.checked) return;

    const draft = {
      title: $("entry-title")?.value || "",
      content: $("entry-content")?.value || "",
      type: $("entry-type")?.value || "free_write",
      date: $("entry-date")?.value || todayISO(),
      saved_at: new Date().toISOString()
    };

    try {
      localStorage.setItem(RECOVERY_KEY, JSON.stringify(draft));
      setText("save-state", "Draft saved locally");
    } catch (error) {
      console.warn("Local draft could not be saved:", error);
    }
  }

  function loadRecoveryDraft() {
    try {
      const raw = localStorage.getItem(RECOVERY_KEY);

      if (!raw) return;

      const draft = JSON.parse(raw);

      if (!draft.content && !draft.title) return;

      const restore = window.confirm(
        "A previous unsaved journal draft was found. Restore it?"
      );

      if (!restore) {
        localStorage.removeItem(RECOVERY_KEY);
        return;
      }

      $("entry-title").value = draft.title || "";
      $("entry-content").value = draft.content || "";
      $("entry-date").value = draft.date || todayISO();

      const type = draft.type || "free_write";

      if (verifyEntryAccess(type)) {
        $("entry-type").value = type;
        updateGuidedFields(type);
      } else {
        $("entry-type").value = "free_write";
      }

      updateWordCount();

      showToast("Your previous draft was restored.");

    } catch (error) {
      console.warn("Draft recovery failed:", error);
    }
  }

  function clearRecoveryDraft() {
    try {
      localStorage.removeItem(RECOVERY_KEY);
    } catch (error) {
      console.warn(error);
    }
  }

  /* =======================================================
     RESET JOURNAL WRITER
  ======================================================= */

  function resetWriter() {
    editingEntryId = null;

    if ($("entry-title")) $("entry-title").value = "";
    if ($("entry-content")) $("entry-content").value = "";

    if ($("entry-type")) {
      $("entry-type").value = "free_write";
    }

    if ($("entry-date")) {
      $("entry-date").value = todayISO();
    }

    ["entry-mood", "entry-energy", "entry-stress",
      "entry-emotions", "entry-tags"].forEach(id => {
      if ($(id)) $(id).value = "";
    });

    if ($("entry-favorite")) {
      $("entry-favorite").checked = false;
    }

    setText("word-count", "0");
    setText("character-count", "0");
    setText("save-state", "Not saved");

    if ($("cancel-edit")) {
      $("cancel-edit").hidden = true;
    }

    if ($("edit-indicator")) {
      $("edit-indicator").hidden = true;
    }

    updateGuidedFields("free_write");
    clearRecoveryDraft();
  }

  /* =======================================================
     CHECK-IN SYSTEM
  ======================================================= */

  function initializeCheckin() {
    const ranges = [
      ["mood-score", "mood-value"],
      ["energy-score", "energy-value"],
      ["stress-score", "stress-value"],
      ["sleep-score", "sleep-value"]
    ];

    ranges.forEach(([inputId, outputId]) => {
      $(inputId)?.addEventListener("input", event => {
        setText(outputId, event.target.value);
      });
    });

    $("save-checkin")?.addEventListener("click", saveCheckin);
  }

  async function loadCheckins() {
    const { data, error } = await supabase
      .from(TABLES.checkins)
      .select("*")
      .eq("user_id", currentUser.id)
      .order("checkin_date", { ascending: false })
      .limit(500);

    if (error) throw error;

    checkins = data || [];

    const today = todayISO();

    const todayRecord = checkins.find(item =>
      item.checkin_date === today
    );

    if (todayRecord) {
      setValue("mood-score", todayRecord.mood_score);
      setValue("energy-score", todayRecord.energy_score ?? 5);
      setValue("stress-score", todayRecord.stress_score ?? 5);
      setValue("sleep-score", todayRecord.sleep_quality ?? 3);

      setText("mood-value", todayRecord.mood_score);
      setText("energy-value", todayRecord.energy_score ?? 5);
      setText("stress-value", todayRecord.stress_score ?? 5);
      setText("sleep-value", todayRecord.sleep_quality ?? 3);

      document.querySelectorAll("[data-emotion]").forEach(input => {
        input.checked = (todayRecord.emotions || []).includes(input.value);
      });

      setValue("checkin-note", todayRecord.note || "");

      setText("checkin-state", "Today's check-in is saved.");
    }
  }

  async function saveCheckin() {
    const button = $("save-checkin");

    const mood = numberOrNull($("mood-score")?.value, 1, 10);
    const energy = numberOrNull($("energy-score")?.value, 1, 10);
    const stress = numberOrNull($("stress-score")?.value, 1, 10);
    const sleep = numberOrNull($("sleep-score")?.value, 1, 5);

    if (!mood || !energy || !stress || !sleep) {
      showToast("Complete all four ratings before saving.", "warning");
      return;
    }

    const note = $("checkin-note")?.value.trim() || "";

    if (note.length > 3000) {
      showToast("Your note cannot exceed 3,000 characters.", "warning");
      return;
    }

    const emotions = [
      ...document.querySelectorAll("[data-emotion]:checked")
    ].map(input => input.value);

    const payload = {
      user_id: currentUser.id,
      checkin_date: todayISO(),
      mood_score: mood,
      energy_score: energy,
      stress_score: stress,
      sleep_quality: sleep,
      emotions,
      note
    };

    setButtonLoading(button, true, "Saving...");

    try {
      const { error } = await supabase
        .from(TABLES.checkins)
        .upsert(payload, {
          onConflict: "user_id,checkin_date"
        });

      if (error) throw error;

      showToast("Your daily check-in has been saved.");

      setText("checkin-state", "Saved successfully.");

      await loadCheckins();

      updateDashboard();
      loadInsights();

    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setButtonLoading(button, false);
    }
  }

  /* =======================================================
     JOURNAL HISTORY
  ======================================================= */

  function initializeHistory() {
    $("entry-search")?.addEventListener("input", () => {
      historyOffset = 0;
      renderHistory();
    });

    $("entry-filter")?.addEventListener("change", () => {
      historyOffset = 0;
      renderHistory();
    });

    $("entry-sort")?.addEventListener("change", () => {
      historyOffset = 0;
      renderHistory();
    });

    $("history-load-more")?.addEventListener("click", () => {
      historyOffset += PAGE_SIZE;
      renderHistory();
    });

    $("journal-entry-list")?.addEventListener("click", event => {
      const button = event.target.closest("[data-entry-action]");

      if (!button) return;

      const id = button.dataset.id;

      if (button.dataset.entryAction === "view") {
        openEntry(id);
      }

      if (button.dataset.entryAction === "favorite") {
        toggleFavorite(id);
      }

      if (button.dataset.entryAction === "delete") {
        deleteEntry(id);
      }

      if (button.dataset.entryAction === "archive") {
        archiveEntry(id);
      }
    });

    $("history-tags")?.addEventListener("click", event => {
      const tag = event.target.closest("[data-search-tag]");

      if (!tag) return;

      $("entry-search").value = tag.dataset.searchTag;
      historyOffset = 0;
      renderHistory();
    });

    $("view-entry-edit")?.addEventListener("click", () => {
      if (viewingEntryId) {
        editEntry(viewingEntryId);
      }
    });

    $("view-entry-delete")?.addEventListener("click", () => {
      if (viewingEntryId) {
        deleteEntry(viewingEntryId);
      }
    });
  }

  function getFilteredEntries() {
    const search = $("entry-search")?.value.trim().toLowerCase() || "";
    const filter = $("entry-filter")?.value || "all";
    const sort = $("entry-sort")?.value || "newest";

    let result = entries.filter(entry => {
      const text = [
        entry.title,
        entry.content,
        entry.entry_type,
        ...(entry.tags || []),
        ...(entry.emotions || [])
      ].join(" ").toLowerCase();

      if (search && !text.includes(search)) return false;

      if (filter === "favorites" && !entry.is_favorite) return false;

      if (filter === "archived" && !entry.is_archived) return false;

      if (filter !== "all" &&
          filter !== "favorites" &&
          filter !== "archived" &&
          entry.entry_type !== filter) {
        return false;
      }

      if (filter !== "archived" && entry.is_archived) {
        return false;
      }

      return true;
    });

    result.sort((a, b) => {
      if (sort === "oldest") {
        return new Date(a.entry_date) - new Date(b.entry_date);
      }

      if (sort === "title") {
        return String(a.title || "").localeCompare(String(b.title || ""));
      }

      return new Date(b.entry_date) - new Date(a.entry_date);
    });

    return result;
  }

  function renderHistory() {
    const container = $("journal-entry-list");

    if (!container) return;

    const filtered = getFilteredEntries();

    const visible = filtered.slice(0, historyOffset + PAGE_SIZE);

    if (!filtered.length) {
      container.innerHTML = "";
      $("journal-history-empty")?.classList.remove("hidden");
      $("history-pagination")?.classList.add("hidden");
      return;
    }

    $("journal-history-empty")?.classList.add("hidden");

    container.innerHTML = visible.map(entry => `
      <article class="history-entry" data-entry-id="${escapeHTML(entry.id)}">
        <div class="entry-card-content">
          <h3>${escapeHTML(entry.title || "Untitled entry")}</h3>

          <div class="entry-meta">
            <span>${escapeHTML(TYPE_LABELS[entry.entry_type] || "Journal entry")}</span>
            <span>${escapeHTML(formatDate(entry.entry_date))}</span>
          </div>

          <p>${escapeHTML(
            (entry.content || "").slice(0, 180)
          )}${entry.content?.length > 180 ? "..." : ""}</p>

          <div class="entry-tags">
            ${(entry.tags || []).map(tag =>
              `<span class="entry-tag">${escapeHTML(tag)}</span>`
            ).join("")}
          </div>

          <div class="entry-actions">
            <button class="secondary-button"
              type="button"
              data-entry-action="view"
              data-id="${escapeHTML(entry.id)}">
              View
            </button>

            <button class="secondary-button"
              type="button"
              data-entry-action="favorite"
              data-id="${escapeHTML(entry.id)}">
              ${entry.is_favorite ? "Remove favorite" : "Favorite"}
            </button>

            <button class="secondary-button"
              type="button"
              data-entry-action="archive"
              data-id="${escapeHTML(entry.id)}">
              ${entry.is_archived ? "Archived" : "Archive"}
            </button>

            <button class="danger-button"
              type="button"
              data-entry-action="delete"
              data-id="${escapeHTML(entry.id)}">
              Delete
            </button>
          </div>
        </div>
      </article>
    `).join("");

    const hasMore = visible.length < filtered.length;

    $("history-pagination")?.classList.toggle("hidden", !hasMore);
  }

  function openEntry(id) {
    const entry = entries.find(item => item.id === id);

    if (!entry) {
      showToast("Entry could not be found.", "warning");
      return;
    }

    viewingEntryId = id;

    setText("view-entry-title", entry.title || "Untitled entry");

    setText(
      "view-entry-meta",
      `${TYPE_LABELS[entry.entry_type] || "Journal entry"} · ${formatDate(entry.entry_date)}`
    );

    const content = $("view-entry-content");

    if (content) {
      content.textContent = entry.content || "";
      content.style.whiteSpace = "pre-wrap";
    }

    const tags = $("view-entry-tags");

    if (tags) {
      tags.innerHTML = (entry.tags || []).map(tag =>
        `<span class="entry-tag">${escapeHTML(tag)}</span>`
      ).join("");
    }

    $("entry-view-dialog")?.showModal();
  }

  function editEntry(id) {
    const entry = entries.find(item => item.id === id);

    if (!entry) return;

    if (!verifyEntryAccess(entry.entry_type)) return;

    editingEntryId = entry.id;

    setValue("entry-title", entry.title);
    setValue("entry-content", entry.content);
    setValue("entry-type", entry.entry_type);
    setValue("entry-date", entry.entry_date);

    setValue("entry-mood", entry.mood_score ?? "");
    setValue("entry-energy", entry.energy_score ?? "");
    setValue("entry-stress", entry.stress_score ?? "");

    setValue("entry-emotions", (entry.emotions || []).join(", "));
    setValue("entry-tags", (entry.tags || []).join(", "));

    if ($("entry-favorite")) {
      $("entry-favorite").checked = Boolean(entry.is_favorite);
    }

    $("cancel-edit")?.classList.remove("hidden");
    $("edit-indicator")?.classList.remove("hidden");

    setText("edit-indicator", "Editing existing entry");

    updateGuidedFields(entry.entry_type);
    updateWordCount();

    $("entry-view-dialog")?.close();

    navigateTo("writer");
  }

  async function deleteEntry(id) {
    const entry = entries.find(item => item.id === id);

    if (!entry) return;

    const performDelete = async () => {
      try {
        const { error } = await supabase
          .from(TABLES.entries)
          .delete()
          .eq("id", id)
          .eq("user_id", currentUser.id);

        if (error) throw error;

        $("entry-view-dialog")?.close();

        showToast("Journal entry deleted.");

        await loadEntries();

        updateDashboard();
        renderHistory();
        loadInsights();

      } catch (error) {
        showToast(getErrorMessage(error), "error");
      }
    };

    if ($("journal-confirm-delete")?.checked !== false) {
      askConfirmation(
        "Delete journal entry?",
        "This entry will be permanently deleted.",
        performDelete
      );
    } else {
      await performDelete();
    }
  }

  async function toggleFavorite(id) {
    const entry = entries.find(item => item.id === id);

    if (!entry) return;

    try {
      const { error } = await supabase
        .from(TABLES.entries)
        .update({
          is_favorite: !entry.is_favorite,
          updated_at: new Date().toISOString()
        })
        .eq("id", id)
        .eq("user_id", currentUser.id);

      if (error) throw error;

      await loadEntries();
      renderHistory();
      updateDashboard();

      showToast(
        entry.is_favorite
          ? "Removed from favorites."
          : "Added to favorites."
      );

    } catch (error) {
      showToast(getErrorMessage(error), "error");
    }
  }

  async function archiveEntry(id) {
    const entry = entries.find(item => item.id === id);

    if (!entry) return;

    try {
      const { error } = await supabase
        .from(TABLES.entries)
        .update({
          is_archived: !entry.is_archived,
          updated_at: new Date().toISOString()
        })
        .eq("id", id)
        .eq("user_id", currentUser.id);

      if (error) throw error;

      await loadEntries();

      renderHistory();
      updateDashboard();

      showToast(entry.is_archived ? "Entry restored." : "Entry archived.");

    } catch (error) {
      showToast(getErrorMessage(error), "error");
    }
  }

  /* =======================================================
     DASHBOARD
  ======================================================= */

  function updateDashboard() {
    const activeEntries = entries.filter(entry => !entry.is_archived);

    const now = new Date();

    const monthlyEntries = activeEntries.filter(entry => {
      const date = new Date(`${entry.entry_date}T00:00:00`);

      return date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear();
    });

    setText("metric-month", monthlyEntries.length);
    setText("metric-total", activeEntries.length);

    const moodValues = checkins
      .map(item => Number(item.mood_score))
      .filter(Number.isFinite);

    const averageMood = moodValues.length
      ? moodValues.reduce((sum, value) => sum + value, 0) / moodValues.length
      : null;

    setText(
      "metric-mood",
      averageMood === null ? "—" : averageMood.toFixed(1)
    );

    const activityDates = new Set([
      ...activeEntries.map(item => item.entry_date),
      ...checkins.map(item => item.checkin_date)
    ]);

    let streak = 0;

    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    const today = todayISO();

    const yesterdayDate = new Date(cursor);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);

    const yesterday = [
      yesterdayDate.getFullYear(),
      String(yesterdayDate.getMonth() + 1).padStart(2, "0"),
      String(yesterdayDate.getDate()).padStart(2, "0")
    ].join("-");

    if (!activityDates.has(today) && !activityDates.has(yesterday)) {
      streak = 0;
    } else {
      if (!activityDates.has(today)) {
        cursor.setDate(cursor.getDate() - 1);
      }

      while (activityDates.has([
        cursor.getFullYear(),
        String(cursor.getMonth() + 1).padStart(2, "0"),
        String(cursor.getDate()).padStart(2, "0")
      ].join("-"))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);

      }
    }

    setText("metric-streak", streak);

    const recent = activeEntries
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    const recentContainer = $("recent-entry-list");

    if (recentContainer) {
      recentContainer.innerHTML = recent.length
        ? recent.map(entry => `
          <article class="recent-entry">
            <div>
              <strong>${escapeHTML(entry.title || "Untitled entry")}</strong>
              <small>${escapeHTML(formatDate(entry.entry_date))}</small>
            </div>
            <span>${escapeHTML(TYPE_LABELS[entry.entry_type] || "Journal")}</span>
          </article>
        `).join("")
        : emptyState("Your recent journal entries will appear here.");
    }

    const weekStart = new Date();
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - 6);

    const weekDates = [];

    for (let i = 0; i < 7; i++) {
      const date = new Date(weekStart);
      date.setDate(weekStart.getDate() + i);

      weekDates.push([
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
      ].join("-"));
    }

    const activeDays = new Set([
      ...activeEntries.map(entry => entry.entry_date),
      ...checkins.map(item => item.checkin_date)
    ]);

    const weeklyEntryCount = activeEntries.filter(entry =>
      weekDates.includes(entry.entry_date)
    ).length;

    const weeklyCheckinCount = checkins.filter(item =>
      weekDates.includes(item.checkin_date)
    ).length;

    const weeklyActiveDays = weekDates.filter(date =>
      activeDays.has(date)
    ).length;

    setText("week-entry-count", weeklyEntryCount);
    setText("week-checkin-count", weeklyCheckinCount);
    setText("week-active-days", weeklyActiveDays);

    const strip = $("week-activity-strip");

    if (strip) {
      strip.innerHTML = weekDates.map((date, index) => `
        <div class="activity-day ${activeDays.has(date) ? "active" : ""}">
          <span>${["S", "M", "T", "W", "T", "F", "S"][
            new Date(`${date}T00:00:00`).getDay()
          ]}</span>
          <i></i>
        </div>
      `).join("");
    }
  }

  /* =======================================================
     DAILY PROMPT
  ======================================================= */

  function setDailyPrompt() {
    const day = Math.floor(Date.now() / 86400000);
    const prompt = DAILY_PROMPTS[day % DAILY_PROMPTS.length];

    setText("prompt-title", prompt.title);
    setText("prompt-copy", prompt.copy);
  }

  /* =======================================================
     TOOLKIT AND GUIDED REFLECTION
  ======================================================= */

  function initializeToolkit() {
    document.querySelectorAll("[data-mode]").forEach(button => {
      button.addEventListener("click", () => {
        const mode = button.dataset.mode;

        if (!mode) return;

        if (!verifyEntryAccess(mode)) return;

        setEntryType(mode);
        navigateTo("writer");

        setText(
          "composer-heading",
          TYPE_LABELS[mode] || "Guided reflection"
        );

        updateGuidedFields(mode);
      });
    });

    initializeTriggerReflection();
  }

  function initializeTriggerReflection() {
    const form = $("trigger-reflection-form");

    if (!form) return;

    $("save-trigger-reflection")?.addEventListener("click", async event => {
      event.preventDefault();

      if (!verifyEntryAccess("behavior_reflection")) return;

      const situation = $("trigger-situation")?.value.trim() || "";
      const cause = $("trigger-cause")?.value.trim() || "";
      const feelings = $("trigger-feelings")?.value.trim() || "";
      const response = $("trigger-response")?.value.trim() || "";
      const alternative = $("trigger-alternative")?.value.trim() || "";

      if (!situation || !cause || !response) {
        showToast("Complete the situation, trigger and response fields.", "warning");
        return;
      }

      const content = [
        "Situation:\n" + situation,
        "Trigger:\n" + cause,
        "Feelings:\n" + feelings,
        "My response:\n" + response,
        "Alternative response:\n" + alternative
      ].join("\n\n");

      setValue("entry-title", "Behavior and trigger reflection");
      setValue("entry-content", content);
      setValue("entry-type", "behavior_reflection");
      setValue("entry-date", todayISO());

      updateGuidedFields("behavior_reflection");

      navigateTo("writer");
      showToast("Reflection added to the journal editor. Review and save it there.");
    });
  }

  /* =======================================================
     INSIGHTS AND CHARTS
  ======================================================= */

  function destroyChart(name) {
    if (charts[name]) {
      charts[name].destroy();
      delete charts[name];
    }
  }

  function createJournalChart(name, elementId, config) {
    const canvas = $(elementId);

    if (!canvas || typeof Chart === "undefined") return;

    destroyChart(name);

    charts[name] = new Chart(canvas, config);
  }

  function loadInsights() {
    const period = $("insights-period")?.value || "30";
    const days = Number(period) || 30;

    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - days + 1);

    const cutoffISO = [
      cutoff.getFullYear(),
      String(cutoff.getMonth() + 1).padStart(2, "0"),
      String(cutoff.getDate()).padStart(2, "0")
    ].join("-");

    const selectedCheckins = checkins
      .filter(item => item.checkin_date >= cutoffISO)
      .sort((a, b) => a.checkin_date.localeCompare(b.checkin_date));

    const selectedEntries = entries.filter(entry =>
      !entry.is_archived && entry.entry_date >= cutoffISO
    );

    const average = (field) => {
      const values = selectedCheckins
        .map(item => Number(item[field]))
        .filter(value => Number.isFinite(value));

      return values.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : null;
    };

    const mood = average("mood_score");
    const energy = average("energy_score");
    const stress = average("stress_score");

    setText("insight-entry-count", selectedEntries.length);
    setText("insight-average-mood", mood === null ? "—" : mood.toFixed(1));
    setText("insight-average-energy", energy === null ? "—" : energy.toFixed(1));
    setText("insight-average-stress", stress === null ? "—" : stress.toFixed(1));

    setText("insights-updated", `Updated ${new Date().toLocaleString()}`);

    const labels = selectedCheckins.map(item =>
      formatDate(item.checkin_date)
    );

    createJournalChart("mood", "mood-chart", {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Mood",
          data: selectedCheckins.map(item => item.mood_score),
          tension: 0.35,
          fill: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { min: 1, max: 10 }
        }
      }
    });

    createJournalChart("wellbeing", "wellbeing-chart", {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Energy",
            data: selectedCheckins.map(item => item.energy_score)
          },
          {
            label: "Stress",
            data: selectedCheckins.map(item => item.stress_score)
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { min: 1, max: 10 }
        }
      }
    });

    const emotionCounts = {};

    selectedCheckins.forEach(item => {
      (item.emotions || []).forEach(emotion => {
        emotionCounts[emotion] = (emotionCounts[emotion] || 0) + 1;
      });
    });

    createJournalChart("emotions", "emotion-chart", {
      type: "doughnut",
      data: {
        labels: Object.keys(emotionCounts),
        datasets: [{
          data: Object.values(emotionCounts)
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false
      }
    });

    const weekly = {};

    selectedCheckins.forEach(item => {
      const date = new Date(`${item.checkin_date}T00:00:00`);
      const week = `${date.getFullYear()}-W${Math.ceil(
        (date.getDate() + new Date(date.getFullYear(), date.getMonth(), 1).getDay()) / 7
      )}`;

      weekly[week] ||= [];
      weekly[week].push(Number(item.mood_score));
    });

    const weeklyLabels = Object.keys(weekly).sort();

    createJournalChart("weekly", "weekly-trend-chart", {
      type: "bar",
      data: {
        labels: weeklyLabels,
        datasets: [{
          label: "Average weekly mood",
          data: weeklyLabels.map(key => {
            const values = weekly[key];
            return values.reduce((sum, value) => sum + value, 0) / values.length;
          })
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { min: 1, max: 10 }
        }
      }
    });

    const summary = $("advanced-insight-summary");

    if (summary) {
      if (!hasPlan("advanced")) {
        summary.textContent = "Advanced insights are available on the Advanced and Pro plans.";
      } else if (!selectedCheckins.length) {
        summary.textContent = "Record daily check-ins to build your wellbeing insights.";
      } else {
        summary.textContent =
          `You recorded ${selectedCheckins.length} check-ins during this period. ` +
          `Your average mood was ${mood?.toFixed(1) ?? "not available"}, ` +
          `average energy was ${energy?.toFixed(1) ?? "not available"}, ` +
          `and average stress was ${stress?.toFixed(1) ?? "not available"}. ` +
          "Use these patterns as reflection points, not as a diagnosis.";
      }
    }
  }

  /* =======================================================
     CUSTOM TEMPLATES — PRO
  ======================================================= */

  async function loadTemplates() {
    if (!hasPlan("pro")) {
      templates = [];
      renderTemplates();
      return;
    }

    const { data, error } = await supabase
      .from(TABLES.templates)
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) {
      showToast(getErrorMessage(error), "error");
      return;
    }

    templates = data || [];
    renderTemplates();
  }

  function renderTemplates() {
    const container = $("template-list");

    if (!container) return;

    if (!hasPlan("pro")) {
      container.innerHTML = emptyState("Custom templates are available on the Pro plan.");
      return;
    }

    if (!templates.length) {
      container.innerHTML = emptyState("You have not created any templates yet.");
      return;
    }

    container.innerHTML = templates.map(template => `
      <article class="template-card">
        <div>
          <h3>${escapeHTML(template.title)}</h3>
          <p>${escapeHTML(template.prompt || "")}</p>
          <small>${escapeHTML(TYPE_LABELS[template.entry_type] || "Template")}</small>
        </div>
        <div class="template-actions">
          <button type="button" data-template-use="${escapeHTML(template.id)}">
            Use
          </button>
          <button type="button" data-template-delete="${escapeHTML(template.id)}">
            Delete
          </button>
        </div>
      </article>
    `).join("");
  }

  function initializeTemplates() {
    $("create-template-button")?.addEventListener("click", () => {
      if (!hasPlan("pro")) {
        showToast("Custom templates require the Pro plan.", "warning");
        return;
      }

      currentTemplateId = null;
      setText("template-dialog-title", "Create a template");
      $("template-form")?.reset();
      $("template-dialog")?.showModal();
    });

    $("template-form")?.addEventListener("submit", async event => {
      event.preventDefault();

      if (!hasPlan("pro")) return;

      const title = $("template-title")?.value.trim() || "";
      const entryType = $("template-type")?.value || "other";
      const prompt = $("template-prompt")?.value.trim() || "";
      const prompts = parseList($("template-prompts")?.value || "");

      if (!title || !prompt) {
        showToast("Enter a template title and prompt.", "warning");
        return;
      }

      const allowedTypes = [
        "free_write",
        "daily_reflection",
        "gratitude",
        "thought_record",
        "self_compassion",
        "other"
      ];

      const payload = {
        user_id: currentUser.id,
        title: title.slice(0, 100),
        entry_type: allowedTypes.includes(entryType) ? entryType : "other",
        prompt: prompt.slice(0, 5000),
        prompts
      };

      const button = $("save-template");
      setButtonLoading(button, true, "Saving...");

      try {
        const { error } = await supabase
          .from(TABLES.templates)
          .insert(payload);

        if (error) throw error;

        $("template-dialog")?.close();
        await loadTemplates();

        showToast("Template created successfully.");

      } catch (error) {
        showToast(getErrorMessage(error), "error");
      } finally {
        setButtonLoading(button, false);
      }
    });

    $("template-list")?.addEventListener("click", event => {
      const useButton = event.target.closest("[data-template-use]");
      const deleteButton = event.target.closest("[data-template-delete]");

      if (useButton) {
        const template = templates.find(item =>
          item.id === useButton.dataset.templateUse
        );

        if (!template) return;

        setValue("entry-title", template.title);
        setValue(
          "entry-content",
          [template.prompt, ...(template.prompts || [])].join("\n\n")
        );
        setValue("entry-type", template.entry_type);
        setValue("entry-date", todayISO());

        updateGuidedFields(template.entry_type);
        navigateTo("writer");
      }

      if (deleteButton) {
        const id = deleteButton.dataset.templateDelete;

        askConfirmation(
          "Delete template?",
          "This template will be permanently deleted.",
          async () => {
            const { error } = await supabase
              .from(TABLES.templates)
              .delete()
              .eq("id", id)
              .eq("user_id", currentUser.id);

            if (error) {
              showToast(getErrorMessage(error), "error");
              return;
            }

            await loadTemplates();
            showToast("Template deleted.");
          }
        );
      }
    });
  }

  /* =======================================================
     PREFERENCES
  ======================================================= */

  async function loadPreferences() {
    const { data, error } = await supabase
      .from(TABLES.preferences)
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) {
      showToast(getErrorMessage(error), "error");
      return;
    }

    preferences = data || {};

    if ($("reminder-enabled")) {
      $("reminder-enabled").checked = Boolean(preferences.reminder_enabled);
    }

    setValue("reminder-time", preferences.reminder_time || "20:00");
    setValue("weekly-review-day", preferences.weekly_review_day || "sunday");

    const autosave = localStorage.getItem("lifetrack_journal_autosave");
    if ($("journal-autosave") && autosave !== null) {
      $("journal-autosave").checked = autosave === "true";
    }

    const mood = localStorage.getItem("lifetrack_journal_default_mood");
    if (mood) setValue("journal-default-mood", mood);

    const editorSize = localStorage.getItem("lifetrack_journal_editor_size");
    if (editorSize) setValue("journal-editor-size", editorSize);
  }

  function initializePreferences() {
    $("save-preferences")?.addEventListener("click", async () => {
      const payload = {
        user_id: currentUser.id,
        reminder_enabled: Boolean($("reminder-enabled")?.checked),
        reminder_time: $("reminder-time")?.value || "20:00",
        weekly_review_day: $("weekly-review-day")?.value || "sunday",
        updated_at: new Date().toISOString()
      };

      const button = $("save-preferences");
      setButtonLoading(button, true, "Saving...");

      try {
        const { error } = await supabase
          .from(TABLES.preferences)
          .upsert(payload, { onConflict: "user_id" });

        if (error) throw error;

        localStorage.setItem(
          "lifetrack_journal_autosave",
          String(Boolean($("journal-autosave")?.checked))
        );

        localStorage.setItem(
          "lifetrack_journal_default_mood",
          $("journal-default-mood")?.value || ""
        );

        localStorage.setItem(
          "lifetrack_journal_editor_size",
          $("journal-editor-size")?.value || ""
        );

        preferences = payload;

        setText("preferences-state", "Preferences saved.");
        showToast("Preferences saved.");

      } catch (error) {
        showToast(getErrorMessage(error), "error");
        setText("preferences-state", "Could not save preferences.");
      } finally {
        setButtonLoading(button, false);
      }
    });
  }

  /* =======================================================
     DIALOGS AND CONFIRMATION
  ======================================================= */

  function askConfirmation(title, message, action) {
    currentConfirmAction = action;

    setText("confirm-title", title);
    setText("confirm-message", message);

    const dialog = $("confirm-dialog");

    if (dialog?.showModal) {
      dialog.showModal();
    } else if (window.confirm(message)) {
      Promise.resolve(action()).catch(error =>
        showToast(getErrorMessage(error), "error")
      );
    }
  }

  function initializeDialogs() {
    $("confirm-cancel")?.addEventListener("click", () => {
      currentConfirmAction = null;
      $("confirm-dialog")?.close();
    });

    $("confirm-accept")?.addEventListener("click", async () => {
      const action = currentConfirmAction;

      currentConfirmAction = null;
      $("confirm-dialog")?.close();

      if (typeof action === "function") {
        try {
          await action();
        } catch (error) {
          showToast(getErrorMessage(error), "error");
        }
      }
    });

    $("entry-view-dialog")?.addEventListener("click", event => {
      if (event.target === $("entry-view-dialog")) {
        $("entry-view-dialog").close();
      }
    });

    $("template-dialog")?.addEventListener("click", event => {
      if (event.target === $("template-dialog")) {
        $("template-dialog").close();
      }
    });
  }

  /* =======================================================
     DATA MANAGEMENT
  ======================================================= */

  function initializeDataManagement() {
    $("export-journal")?.addEventListener("click", exportJournal);

    $("delete-journal-data")?.addEventListener("click", () => {
      askConfirmation(
        "Delete all journal data?",
        "This permanently deletes your journal entries, check-ins, templates and preferences. This cannot be undone.",
        deleteAllJournalData
      );
    });
  }

  function exportJournal() {
    const backup = {
      exported_at: new Date().toISOString(),
      user_id: currentUser.id,
      entries,
      checkins,
      templates,
      preferences
    };

    const blob = new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `lifetrack-journal-${todayISO()}.json`;

    
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    showToast("Journal backup exported.");
  }

  async function deleteAllJournalData() {
    const tables = [
      TABLES.entries,
      TABLES.checkins,
      TABLES.templates,
      TABLES.preferences
    ];

    try {
      for (const table of tables) {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq("user_id", currentUser.id);

        if (error) throw error;
      }

      entries = [];
      checkins = [];
      templates = [];
      preferences = {};

      localStorage.removeItem("lifetrack_journal_draft");
      localStorage.removeItem("lifetrack_journal_autosave");
      localStorage.removeItem("lifetrack_journal_default_mood");
      localStorage.removeItem("lifetrack_journal_editor_size");

      renderHistory();
      renderTemplates();
      updateDashboard();
      loadInsights();

      showToast("Your journal data has been deleted.");

    } catch (error) {
      showToast(
        "Some data may have been deleted, but the operation did not finish: " +
        getErrorMessage(error),
        "error"
      );
    }
  }

  /* =======================================================
     INITIAL DATA LOAD
  ======================================================= */

                     async function loadInitialData() {
    try {
      await Promise.all([
        loadEntries(),
        loadCheckins(),
        loadPreferences()
      ]);

      await loadTemplates();

      updateDashboard();
      renderHistory();
      loadInsights();
      applyTierAccess();

    } catch (error) {
      showToast(getErrorMessage(error), "error");
    }
                     }
  /* =======================================================
     INSIGHTS FILTER
  ======================================================= */

  $("insights-period")?.addEventListener("change", loadInsights);

  /* =======================================================
     STARTUP
  ======================================================= */

  if (window.lifeTrackUser?.id) {
    initialize(window.lifeTrackUser);
  }

})();

