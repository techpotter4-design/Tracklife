/* =========================================================
   LIFETRACK CUSTOMER NOTIFICATIONS
   Uses existing notifications + notification_recipients tables.
   Authentication: supabase.js + auth-guard.js
   Potter Tech Creation | 2026
========================================================= */
(() => {
  "use strict";

  const supabase = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);

  const state = {
    user: null,
    rows: [],
    filter: "all",
    search: "",
    category: "all",
    channel: null,
    loading: false,
    initialized: false
  };

  const categoryIcons = {
    general: "♧",
    payment: "KSh",
    subscription: "◇",
    maintenance: "⚙",
    security: "!",
    announcement: "▣"
  };

  let toastTimer = null;

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function showToast(message, type = "success") {
    const toast = $("notification-toast");
    if (!toast) return;

    toast.textContent = message;
    toast.className = `nt-toast show ${type === "error" ? "error" : ""}`;

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.className = "nt-toast";
    }, 2800);
  }

  function setLoading(message = "Loading notifications") {
    $("notification-feed").innerHTML = `
      <div class="nt-state">
        <span class="nt-spinner"></span>
        <strong>${escapeHTML(message)}</strong>
        <p>Checking your account updates.</p>
      </div>
    `;
  }

  function showFeedMessage(title, message, retry = false) {
    $("notification-feed").innerHTML = `
      <div class="nt-state">
        <span class="nt-state-icon">♧</span>
        <strong>${escapeHTML(title)}</strong>
        <p>${escapeHTML(message)}</p>
        ${retry ? '<button class="nt-retry" id="retry-notifications" type="button">Try again</button>' : ""}
      </div>
    `;

    const retryButton = $("retry-notifications");
    if (retryButton) retryButton.addEventListener("click", loadNotifications);
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return new Intl.DateTimeFormat("en-KE", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  }

  function relativeDate(value) {
    if (!value) return "Recently";

    const date = new Date(value);
    const diff = Date.now() - date.getTime();

    if (!Number.isFinite(diff) || diff < 0) return formatDate(value);

    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;

    return new Intl.DateTimeFormat("en-KE", {
      dateStyle: "medium"
    }).format(date);
  }

  function getNotification(row) {
    const notification = row.notification;
    if (Array.isArray(notification)) return notification[0] || null;
    return notification || null;
  }

  function getRows() {
    return state.rows.filter(row => {
      const notification = getNotification(row);
      if (!notification || notification.status !== "sent") return false;

      const unread = !row.read_at;
      const urgent = Boolean(notification.is_urgent);
      const category = String(notification.category || "general").toLowerCase();

      if (state.filter === "unread" && !unread) return false;
      if (state.filter === "urgent" && !urgent) return false;
      if (state.category !== "all" && category !== state.category) return false;

      if (state.search) {
        const haystack = [
          notification.title,
          notification.message,
          notification.category
        ].join(" ").toLowerCase();

        if (!haystack.includes(state.search)) return false;
      }

      return true;
    });
  }

  function updateSummary() {
    const visibleRows = state.rows.filter(row => {
      const notification = getNotification(row);
      return notification && notification.status === "sent";
    });

    const unread = visibleRows.filter(row => !row.read_at).length;
    const urgent = visibleRows.filter(row => getNotification(row).is_urgent).length;

    $("total-count").textContent = visibleRows.length;
    $("unread-count").textContent = unread;
    $("urgent-count").textContent = urgent;
    $("notification-count").textContent = unread > 99 ? "99+" : String(unread);
    $("feed-count").textContent = `${visibleRows.length} update${visibleRows.length === 1 ? "" : "s"}`;

    const markAll = $("mark-all-read");
    markAll.disabled = unread === 0;
    $("unread-count").setAttribute("aria-label", `${unread} unread notifications`);

    document.dispatchEvent(new CustomEvent("lifetrack:notifications-updated", {
      detail: { total: visibleRows.length, unread, urgent }
    }));
  }

  function render() {
    updateSummary();

    const rows = getRows();
    const titleMap = {
      all: "All updates",
      unread: "Unread updates",
      urgent: "Important updates"
    };

    $("list-title").textContent = titleMap[state.filter];
    $("list-subtitle").textContent = `${rows.length} matching update${rows.length === 1 ? "" : "s"}`;

    document.querySelectorAll("[data-filter]").forEach(button => {
      const active = button.dataset.filter === state.filter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    if (!rows.length) {
      const hasAny = state.rows.some(row => {
        const notification = getNotification(row);
        return notification && notification.status === "sent";
      });

      showFeedMessage(
        hasAny ? "No matching notifications" : "You're all caught up",
        hasAny
          ? "Try another filter or search term to find an update."
          : "New account announcements and updates will appear here."
      );
      return;
    }

    $("notification-feed").innerHTML = rows.map(row => {
      const notification = getNotification(row);
      const category = String(notification.category || "general").toLowerCase();
      const unread = !row.read_at;
      const urgent = Boolean(notification.is_urgent);
      const icon = categoryIcons[category] || "♧";
      const date = notification.sent_at || notification.created_at || row.created_at;

      return `
        <article
          class="nt-item ${unread ? "unread" : ""}"
          data-open-notification="${escapeHTML(row.id)}"
          tabindex="0"
          role="button"
          aria-label="${unread ? "Unread: " : ""}${escapeHTML(notification.title)}. Open notification."
        >
          <span class="nt-item-icon ${escapeHTML(category)}" aria-hidden="true">${escapeHTML(icon)}</span>
          <div class="nt-item-copy">
            <div class="nt-item-top">
              <strong class="nt-item-title">${escapeHTML(notification.title)}</strong>
              ${unread ? '<span class="nt-unread-dot" title="Unread"></span>' : ""}
              <span class="nt-tag">${escapeHTML(category)}</span>
              ${urgent ? '<span class="nt-tag urgent">Important</span>' : ""}
            </div>
            <p class="nt-item-message">${escapeHTML(notification.message)}</p>
            <div class="nt-item-meta">
              <span>${escapeHTML(relativeDate(date))}</span>
              <span>·</span>
              <span>${unread ? "Not yet read" : "Read"}</span>
            </div>
          </div>
          <span class="nt-item-action" aria-hidden="true">›</span>
        </article>
      `;
    }).join("");

    $("notification-feed").querySelectorAll("[data-open-notification]").forEach(item => {
      const open = () => openNotification(item.dataset.openNotification);
      item.addEventListener("click", open);
      item.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    });
  }

  async function loadNotifications() {
    if (!state.user || state.loading) return;

    state.loading = true;
    setLoading();

    try {
      const { data, error } = await supabase
        .from("notification_recipients")
        .select(`
          id,
          notification_id,
          user_id,
          read_at,
          created_at,
          notification:notifications (
            id,
            title,
            category,
            message,
            is_urgent,
            status,
            created_at,
            sent_at,
            attachment_path
          )
        `)
        .eq("user_id", state.user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      state.rows = (data || []).filter(row => getNotification(row));
      render();
      $("connection-label").textContent = "Synced";
      $("connection-label").title = "Notifications are up to date.";

    } catch (error) {
      console.error("LifeTrack notification load failed:", error);
      $("connection-label").textContent = "Sync issue";
      showFeedMessage(
        "We couldn't load your updates",
        error.message || "Check your connection and try again.",
        true
      );
    } finally {
      state.loading = false;
    }
  }

  async function markRead(recipientId) {
    const row = state.rows.find(item => item.id === recipientId);
    if (!row || row.read_at) return;

    const timestamp = new Date().toISOString();

    const { error } = await supabase
      .from("notification_recipients")
      .update({ read_at: timestamp })
      .eq("id", recipientId)
      .eq("user_id", state.user.id);

    if (error) {
      console.error("Unable to mark notification as read:", error);
      showToast("Unable to update read status. Please try again.", "error");
      return false;
    }

    row.read_at = timestamp;
    render();
    return true;
  }

  async function markAllRead() {
    const unreadIds = state.rows
      .filter(row => !row.read_at && getNotification(row)?.status === "sent")
      .map(row => row.id);

    if (!unreadIds.length) return;

    const button = $("mark-all-read");
    button.disabled = true;
    button.textContent = "Updating…";

    try {
      const timestamp = new Date().toISOString();

      const { error } = await supabase
        .from("notification_recipients")
        .update({ read_at: timestamp })
        .eq("user_id", state.user.id)
        .is("read_at", null)
        .in("id", unreadIds);

      if (error) throw error;

      state.rows.forEach(row => {
        if (unreadIds.includes(row.id)) row.read_at = timestamp;
      });

      render();
      showToast("All notifications marked as read.");
    } catch (error) {
      console.error("Mark all notifications read failed:", error);
      showToast(error.message || "Unable to update notifications.", "error");
    } finally {
      button.textContent = "Mark all as read";
      updateSummary();
    }
  }

  async function openNotification(recipientId) {
    const row = state.rows.find(item => item.id === recipientId);
    if (!row) return;

    const notification = getNotification(row);
    if (!notification) return;

    $("dialog-category").textContent = String(notification.category || "General").toUpperCase();
    $("dialog-title").textContent = notification.title || "LifeTrack update";
    $("dialog-date").textContent = formatDate(notification.sent_at || notification.created_at);
    $("dialog-priority").textContent = notification.is_urgent ? "Important update" : "Account notification";
    $("dialog-message").textContent = notification.message || "";

    const dialog = $("notification-dialog");
    if (!dialog.open) dialog.showModal();

    if (!row.read_at) {
      const success = await markRead(recipientId);
      if (!success) return;
    }
  }

  function subscribeToUpdates() {
    if (state.channel) {
      supabase.removeChannel(state.channel);
      state.channel = null;
    }

    state.channel = supabase
      .channel(`lifetrack-notifications-${state.user.id}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notification_recipients",
        filter: `user_id=eq.${state.user.id}`
      }, () => loadNotifications())
      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          $("connection-label").textContent = "Live";
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          $("connection-label").textContent = "Reconnect pending";
        }
      });
  }

  function initializeTheme() {
    const saved = localStorage.getItem("lifetrack-theme");
    if (saved === "dark" || saved === "light") {
      document.body.classList.toggle("dark-theme", saved === "dark");
    } else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      document.body.classList.add("dark-theme");
    }

    $("theme-toggle").addEventListener("click", () => {
      const dark = document.body.classList.toggle("dark-theme");
      localStorage.setItem("lifetrack-theme", dark ? "dark" : "light");
    });
  }

  function initializeSidebar() {
    const sidebar = $("sidebar");
    const overlay = $("sidebar-overlay");

    $("menu-toggle").addEventListener("click", () => {
      sidebar.classList.toggle("open");
      overlay.classList.toggle("show");
    });

    overlay.addEventListener("click", () => {
      sidebar.classList.remove("open");
      overlay.classList.remove("show");
    });

    sidebar.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");
      });
    });
  }

  function initializeProfile() {
    const user = state.user;
    const username = user.user_metadata?.username ||
      user.user_metadata?.full_name ||
      user.email?.split("@")[0] ||
      "Account holder";
    const initial = username.trim().charAt(0).toUpperCase() || "U";
    const plan = String(user.plan || user.subscription?.plan || "active").toUpperCase();

    $("sidebar-user-name").textContent = username;
    $("profile-avatar").textContent = initial;
    $("topbar-avatar").textContent = initial;
    $("sidebar-user-plan").textContent = `${plan} plan`;
    $("subscription-plan").textContent = plan;
    $("subscription-expiry").textContent = user.subscription?.ends_at
      ? `Renews or expires ${formatDate(user.subscription.ends_at)}`
      : "Your subscription is active";
  }

  function initializeControls() {
    document.querySelectorAll("[data-filter]").forEach(button => {
      button.addEventListener("click", () => {
        state.filter = button.dataset.filter;
        render();
      });
    });

    $("notification-search").addEventListener("input", event => {
      state.search = event.target.value.trim().toLowerCase();
      render();
    });

    $("notification-category").addEventListener("change", event => {
      state.category = event.target.value;
      render();
    });

    $("refresh-notifications").addEventListener("click", loadNotifications);
    $("mark-all-read").addEventListener("click", markAllRead);

    const closeDialog = () => $("notification-dialog").close();
    $("close-notification").addEventListener("click", closeDialog);
    $("dialog-done").addEventListener("click", closeDialog);
    $("notification-dialog").addEventListener("click", event => {
      if (event.target === $("notification-dialog")) closeDialog();
    });
  }

  async function initialize(user) {
    if (state.initialized || !user || !supabase) return;

    state.initialized = true;
    state.user = user;

    initializeProfile();
    initializeTheme();
    initializeSidebar();
    initializeControls();

    $("notifications-loading").hidden = true;
    $("notifications-shell").classList.add("ready");

    await loadNotifications();
    subscribeToUpdates();
  }

  function start() {
    if (!supabase) {
      showFeedMessage("Connection unavailable", "The LifeTrack database client did not load. Refresh the page to try again.", true);
      return;
    }

    document.addEventListener("lifetrack:ready", event => {
      initialize(event.detail || window.lifeTrackUser);
    });

    if (window.lifeTrackUser) {
      initialize(window.lifeTrackUser);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && state.user) loadNotifications();
    });

    window.addEventListener("online", () => {
      if (state.user) loadNotifications();
    });

    window.addEventListener("beforeunload", () => {
      if (state.channel) supabase.removeChannel(state.channel);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
