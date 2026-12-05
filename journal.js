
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

      if (hasPlan("pro")) {
        await loadTemplates();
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
    const container = $("guid
