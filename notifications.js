
/* =========================================================
   LIFETRACK NOTIFICATION CENTRE
   Complete client notification system
========================================================= */

(() => {
    "use strict";

    /* =====================================================
       STATE
    ===================================================== */

    let supabase = null;
    let currentUser = null;

    let notifications = [];
    let notificationChannel = null;

    let activeFilter = "all";
    let searchTerm = "";
    let sortMode = "newest";

    let selectionMode = false;
    let selectedIds = new Set();

    let toastTimer = null;
    let previousBodyOverflow = "";

    let initialized = false;

    const $ = id => document.getElementById(id);

    const elements = {
        loading: $("app-loading"),
        app: $("app-container"),

        feed: $("notification-feed"),
        empty: $("notification-empty"),

        total: $("total-notifications"),
        unread: $("unread-notifications"),
        urgent: $("urgent-notifications"),

        sidebarCount: $("sidebar-notification-count"),
        resultCount: $("notification-result-count"),

        search: $("notification-search"),
        sort: $("notification-sort"),

        toast: $("notification-toast"),

        detailModal: $("notification-detail-modal"),
        detailContent: $("notification-detail-content"),

        imageViewer: $("notification-image-viewer"),
        viewerImage: $("notification-viewer-image"),

        bulkToolbar: $("bulk-toolbar"),
        selectAll: $("select-all-notifications"),
        selectedCount: $("selected-notification-count")
    };

    /* =====================================================
       INITIALIZATION
    ===================================================== */

    document.addEventListener(
        "lifetrack:ready",
        event => initialize(event.detail)
    );

    if (window.lifeTrackUser) {
        initialize(window.lifeTrackUser);
    }

    async function initialize(user) {
        if (initialized) {
            return;
        }

        initialized = true;

        try {
            supabase = window.lifeTrackSupabase;
            currentUser = user || window.lifeTrackUser;

            if (!supabase) {
                throw new Error(
                    "Supabase client is unavailable."
                );
            }

            if (!currentUser || !currentUser.id) {
                throw new Error(
                    "Authenticated user not found."
                );
            }

            initializeEvents();

            await loadNotifications();

            subscribeToNotifications();

            initializeProfileInformation();

            hideLoading();

        } catch (error) {
            console.error(
                "Notification initialization failed:",
                error
            );

            showError(
                "We couldn't load your notifications. Please refresh the page."
            );

            hideLoading();
        }
    }

    /* =====================================================
       LOAD NOTIFICATIONS
    ===================================================== */

    /* =====================================================
   LOAD USER NOTIFICATIONS
===================================================== */


    /* =====================================================
       LOAD NOTIFICATIONS
    ===================================================== */

    async function loadNotifications() {
        if (!supabase || !currentUser) {
            throw new Error(
                "Supabase or authenticated user is unavailable."
            );
        }

        showLoadingState();

        try {
            const { data, error } = await supabase
                .from("notification_recipients")
                .select(`
                    id,
                    notification_id,
                    user_id,
                    read_at,
                    created_at,
                    notification:notifications!inner (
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
                .eq("user_id", currentUser.id)
                .order("created_at", {
                    ascending: false
                });

            if (error) {
                throw error;
            }

            notifications = (data || [])
                .filter(row =>
                    row.notification &&
                    row.notification.status === "sent"
                )
                .map(row => {
                    const item = row.notification;

                    return {
                        recipientId: row.id,
                        notificationId: row.notification_id,
                        userId: row.user_id,
                        readAt: row.read_at,
                        receivedAt: row.created_at,
                        title: item.title || "Notification",
                        category: item.category || "updates",
                        message: item.message || "",
                        isUrgent: Boolean(item.is_urgent),
                        status: item.status,
                        createdAt: item.created_at,
                        sentAt: item.sent_at,
                        attachmentPath: item.attachment_path || null
                    };
                });

            updateStatistics();
            renderNotifications();

            return notifications;

        } catch (error) {
            console.error(
                "Loading notifications failed:",
                error
            );

            showError(
                "We couldn't load your notifications. " +
                (error.message || "Please try again.")
            );

            throw error;

        } finally {
            hideLoading();
        }
    }

    /* =====================================================
       LOADING STATE
    ===================================================== */

    function showLoadingState() {
        if (elements.loading) {
            elements.loading.hidden = false;
        }

        if (elements.app) {
            elements.app.hidden = false;
            elements.app.classList.add("ready");
        }
    }

    function hideLoading() {
        if (elements.loading) {
            elements.loading.hidden = true;
        }

        if (elements.app) {
            elements.app.hidden = false;
            elements.app.classList.add("ready");
        }
               }
   

    /* =====================================================
       PROFILE INFORMATION
    ===================================================== */

    function initializeProfileInformation() {
        const metadata = currentUser.user_metadata || {};

        const name =
            metadata.username ||
            metadata.full_name ||
            currentUser.email?.split("@")[0] ||
            "Member";

        const firstLetter = name.charAt(0).toUpperCase();

        if ($("sidebar-user-name")) {
            $("sidebar-user-name").textContent = name;
        }

        if ($("profile-avatar")) {
            $("profile-avatar").textContent = firstLetter;
        }

        if ($("topbar-avatar")) {
            $("topbar-avatar").textContent = firstLetter;
        }
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    function updateStatistics() {
        const total = notifications.length;

        const unread = notifications.filter(
            item => !item.readAt
        ).length;

        const urgent = notifications.filter(
            item => item.isUrgent
        ).length;

        if (elements.total) {
            elements.total.textContent = total;
        }

        if (elements.unread) {
            elements.unread.textContent = unread;
        }

        if (elements.urgent) {
            elements.urgent.textContent = urgent;
        }

        if (elements.sidebarCount) {
            elements.sidebarCount.textContent = unread;
            elements.sidebarCount.hidden = unread === 0;
        }

        document.title = unread > 0
            ? `(${unread}) Notifications | LifeTrack`
            : "Notifications | LifeTrack";
    }

    /* =====================================================
       CATEGORY HELPERS
    ===================================================== */

    function normalizeCategory(category) {
        const value = String(category || "")
            .trim()
            .toLowerCase();

        if (
            value.includes("payment") ||
            value.includes("voucher")
        ) {
            return "payment";
        }

        if (
            value.includes("account") ||
            value.includes("profile") ||
            value.includes("security")
        ) {
            return "account";
        }

        if (
            value.includes("habit") ||
            value.includes("routine")
        ) {
            return "habits";
        }

        if (value.includes("goal")) {
            return "goals";
        }

        if (
            value.includes("fitness") ||
            value.includes("workout")
        ) {
            return "fitness";
        }

        if (
            value.includes("finance") ||
            value.includes("money")
        ) {
            return "finance";
        }

        if (
            value.includes("system") ||
            value.includes("technical")
        ) {
            return "system";
        }

        if (
            value.includes("update") ||
            value.includes("announcement")
        ) {
            return "updates";
        }

        return value || "updates";
    }

    function getCategoryLabel(category) {
        const labels = {
            account: "Account",
            payment: "Payments",
            habits: "Habits",
            goals: "Goals",
            fitness: "Fitness",
            finance: "Finance",
            system: "System",
            updates: "Updates",
            reminder: "Reminder"
        };

        return labels[category] || "Notification";
    }

    /* =====================================================
       FILTER AND SORT
    ===================================================== */

    function getFilteredNotifications() {
        let result = notifications.filter(notification => {
            const category = normalizeCategory(
                notification.category
            );

            const searchableText = [
                notification.title,
                notification.message,
                notification.category
            ].join(" ").toLowerCase();

            const matchesSearch =
                searchableText.includes(searchTerm);

            let matchesFilter = true;

            if (activeFilter === "unread") {
                matchesFilter = !notification.readAt;
            } else if (activeFilter === "urgent") {
                matchesFilter = notification.isUrgent;
            } else {
                matchesFilter =
                    activeFilter === "all" ||
                    category === activeFilter;
            }

            return matchesSearch && matchesFilter;
        });

        result.sort((a, b) => {
            const dateA = new Date(
                a.sentAt || a.createdAt || a.receivedAt
            ).getTime();

            const dateB = new Date(
                b.sentAt || b.createdAt || b.receivedAt
            ).getTime();

            if (sortMode === "oldest") {
                return dateA - dateB;
            }

            if (sortMode === "unread") {
                if (Boolean(a.readAt) !== Boolean(b.readAt)) {
                    return a.readAt ? 1 : -1;
                }

                return dateB - dateA;
            }

            if (sortMode === "important") {
                if (a.isUrgent !== b.isUrgent) {
                    return a.isUrgent ? -1 : 1;
                }

                return dateB - dateA;
            }

            return dateB - dateA;
        });

        return result;
    }

    /* =====================================================
       RENDER FEED
    ===================================================== */

    function renderNotifications() {
        if (!elements.feed) {
            return;
        }

        const filtered = getFilteredNotifications();

        elements.feed.innerHTML = "";

        if (elements.resultCount) {
            elements.resultCount.textContent =
                `${filtered.length} notification${filtered.length === 1 ? "" : "s"}`;
        }

        if (filtered.length === 0) {
            showEmptyState();
            updateBulkToolbar();
            return;
        }

        if (elements.empty) {
            elements.empty.hidden = true;
        }

        filtered.forEach(notification => {
            elements.feed.appendChild(
                createNotificationCard(notification)
            );
        });

        updateBulkToolbar();
    }

    /* =====================================================
       CREATE NOTIFICATION CARD
    ===================================================== */

    function createNotificationCard(notification) {
        const card = document.createElement("article");

        const category = normalizeCategory(
            notification.category
        );

        card.className = "notification-card";

        if (!notification.readAt) {
            card.classList.add("unread");
        }

        if (notification.isUrgent) {
            card.classList.add("urgent");
        }

        card.dataset.notificationId =
            notification.notificationId;

        const checkbox = selectionMode
            ? `
                <label class="notification-select">
                    <input
                        type="checkbox"
                        data-select-id="${escapeHTML(notification.notificationId)}"
                        ${selectedIds.has(notification.notificationId) ? "checked" : ""}
                    >
                    Select notification
                </label>
            `
            : "";

        card.innerHTML = `
            ${checkbox}

            <div class="notification-card-top">

                <span class="notification-tag">
                    ${escapeHTML(getCategoryLabel(category))}
                </span>

                ${
                    notification.isUrgent
                        ? '<span class="notification-priority">IMPORTANT</span>'
                        : ""
                }

            </div>

            <h3>${escapeHTML(notification.title)}</h3>

            <p class="message-preview">${escapeHTML(notification.message)}</p>

            ${
                notification.attachmentPath
                    ? '<span class="attachment-indicator">▧ Image attachment included</span>'
                    : ""
            }

            <div class="notification-card-bottom">

                <span class="notification-meta">
                    ${escapeHTML(formatTime(
                        notification.sentAt ||
                        notification.createdAt ||
                        notification.receivedAt
                    ))}
                    · ${notification.readAt ? "Read" : "Unread"}
                </span>

                <div class="notification-card-actions">

                    <button
                        type="button"
                        class="notification-action primary"
                        data-action="view"
                        data-id="${escapeHTML(notification.notificationId)}">
                        View details
                    </button>

                    ${
                        !notification.readAt
                            ? `
                                <button
                                    type="button"
                                    class="notification-action"
                                    data-action="read"
                                    data-id="${escapeHTML(notification.notificationId)}">
                                    Mark as read
                                </button>
                            `
                            : ""
                    }

                </div>
            </div>
        `;

        return card;
    }

    /* =====================================================
       SAFE TEXT
    ===================================================== */

    function escapeHTML(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]
        );
    }

    function formatTime(value) {
        if (!value) {
            return "Recently";
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Recently";
        }

        return new Intl.DateTimeFormat("en-KE", {
            dateStyle: "medium",
            timeStyle: "short"
        }).format(date);
    }

    /* =====================================================
       NOTIFICATION DETAILS
    ===================================================== */

    async function openNotificationDetails(notification) {
        if (!elements.detailModal || !elements.detailContent) {
            return;
        }

        const content = document.createElement("div");

        const category = document.createElement("span");
        category.className = "detail-category";
        category.textContent = getCategoryLabel(
            normalizeCategory(notification.category)
        );

        const title = document.createElement("h2");
        title.id = "notification-detail-title";
        title.className = "notification-detail-title";
        title.textContent = notification.title;

        const message = document.createElement("p");
        message.className = "notification-detail-message";
        message.textContent = notification.message;

        const timestamp = document.createElement("p");
        timestamp.className = "notification-detail-time";
        timestamp.textContent = formatTime(
            notification.sentAt ||
            notification.createdAt ||
            notification.receivedAt
        );

        content.append(category, title, message);

        if (notification.isUrgent) {
            const priority = document.createElement("p");
            priority.className = "notification-priority";
            priority.textContent = "IMPORTANT ANNOUNCEMENT";
            content.appendChild(priority);
        }

        if (notification.attachmentPath) {
            const image = await getNotificationImage(
                notification.attachmentPath
            );

            if (image) {
                const attachment = document.createElement("img");

                attachment.className = "notification-attachment";
                attachment.src = image;
                attachment.alt = "Notification attachment";
                attachment.loading = "lazy";

                attachment.addEventListener("click", () => {
                    openImageViewer(image, attachment.alt);
                });

                content.appendChild(attachment);
            } else {
                const note = document.createElement("p");
                note.className = "notification-detail-time";
                note.textContent =
                    "The attachment is currently unavailable.";

                content.appendChild(note);
            }
        }

        content.appendChild(timestamp);

        elements.detailContent.replaceChildren(content);

        openOverlay(elements.detailModal);

        if (!notification.readAt) {
            await markNotificationAsRead(notification);
        }
    }

    /* =====================================================
       PRIVATE IMAGE SIGNED URL
    ===================================================== */

    async function getNotificationImage(path) {
        if (!path || !supabase) {
            return null;
        }

        const { data, error } = await supabase
            .storage
            .from("notification-images")
            .createSignedUrl(path, 300);

        if (error) {
            console.error(
                "Notification image access failed:",
                error
            );

            return null;
        }

        return data?.signedUrl || null;
    }

    /* =====================================================
       OVERLAY MANAGEMENT
    ===================================================== */

    function openOverlay(overlay) {
        if (!overlay) {
            return;
        }

        previousBodyOverflow = document.body.style.overflow;

        overlay.hidden = false;
        overlay.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";
    }

    function closeOverlay(overlay) {
        if (!overlay) {
            return;
        }

        overlay.hidden = true;
        overlay.setAttribute("aria-hidden", "true");

        const anotherOverlayOpen =
            (elements.detailModal && !elements.detailModal.hidden) ||
            (elements.imageViewer && !elements.imageViewer.hidden);
        if (!anotherOverlayOpen) {
            document.body.style.overflow = previousBodyOverflow;
        }
    }

    function openImageViewer(imageUrl, altText = "Notification attachment") {
        if (!elements.imageViewer || !elements.viewerImage || !imageUrl) {
            return;
        }

        elements.viewerImage.src = imageUrl;
        elements.viewerImage.alt = altText;

        openOverlay(elements.imageViewer);
    }

    function closeImageViewer() {
        if (!elements.imageViewer) {
            return;
        }

        closeOverlay(elements.imageViewer);

        if (elements.viewerImage) {
            elements.viewerImage.src = "";
        }
    }

    function closeNotificationDetails() {
        closeOverlay(elements.detailModal);
    }
    /* =====================================================
       MARK NOTIFICATION AS READ
    ===================================================== */

    async function markNotificationAsRead(notification) {
        if (!notification || notification.readAt) {
            return;
        }

        const { error } = await supabase
            .from("notification_recipients")
            .update({
                read_at: new Date().toISOString()
            })
            .eq("id", notification.recipientId)
            .eq("user_id", currentUser.id);

        if (error) {
            console.error("Mark as read failed:", error);
            showToast("Could not update notification.", "error");
            return;
        }

        notification.readAt = new Date().toISOString();

        updateStatistics();
        renderNotifications();
    }

    /* =====================================================
       MARK ALL AS READ
    ===================================================== */

    async function markAllNotificationsAsRead() {
        const unreadItems = notifications.filter(
            item => !item.readAt
        );

        if (unreadItems.length === 0) {
            showToast("You have no unread notifications.");
            return;
        }

        const { error } = await supabase
            .from("notification_recipients")
            .update({
                read_at: new Date().toISOString()
            })
            .eq("user_id", currentUser.id)
            .is("read_at", null);

        if (error) {
            console.error("Mark all as read failed:", error);
            showToast("Unable to update notifications.", "error");
            return;
        }

        const readTime = new Date().toISOString();

        notifications.forEach(item => {
            if (!item.readAt) {
                item.readAt = readTime;
            }
        });

        selectedIds.clear();

        updateStatistics();
        renderNotifications();

        showToast("All notifications marked as read.");
    }

    /* =====================================================
       BULK MARK AS READ
    ===================================================== */

    async function markSelectedAsRead() {
        if (selectedIds.size === 0) {
            showToast("Select notifications first.");
            return;
        }

        const selectedItems = notifications.filter(
            item =>
                selectedIds.has(item.notificationId) &&
                !item.readAt
        );

        if (selectedItems.length === 0) {
            showToast("Selected notifications are already read.");
            return;
        }

        const recipientIds = selectedItems.map(
            item => item.recipientId
        );

        const { error } = await supabase
            .from("notification_recipients")
            .update({
                read_at: new Date().toISOString()
            })
            .in("id", recipientIds)
            .eq("user_id", currentUser.id);

        if (error) {
            console.error("Bulk update failed:", error);
            showToast("Unable to update selected notifications.", "error");
            return;
        }

        const readTime = new Date().toISOString();

        selectedItems.forEach(item => {
            item.readAt = readTime;
        });

        selectedIds.clear();
        selectionMode = false;

        updateStatistics();
        renderNotifications();

        showToast("Selected notifications marked as read.");
    }
    /* =====================================================
       SELECTION MODE
    ===================================================== */

    function toggleSelectionMode() {
        selectionMode = !selectionMode;

        selectedIds.clear();

        renderNotifications();
        updateBulkToolbar();
    }

    function handleSelectionChange(event) {
        const checkbox = event.target.closest(
            "[data-select-id]"
        );

        if (!checkbox) {
            return;
        }

        const notificationId = checkbox.dataset.selectId;

        if (checkbox.checked) {
            selectedIds.add(notificationId);
        } else {
            selectedIds.delete(notificationId);
        }

        updateBulkToolbar();
    }

    function selectAllVisibleNotifications(checked) {
        const visibleNotifications = getFilteredNotifications();

        visibleNotifications.forEach(item => {
            if (checked) {
                selectedIds.add(item.notificationId);
            } else {
                selectedIds.delete(item.notificationId);
            }
        });

        renderNotifications();
    }

    function updateBulkToolbar() {
        if (elements.bulkToolbar) {
            elements.bulkToolbar.hidden =
                !selectionMode || selectedIds.size === 0;
        }

        if (elements.selectedCount) {
            elements.selectedCount.textContent =
                selectedIds.size;
        }

        if (elements.selectAll) {
            const visible = getFilteredNotifications();

            elements.selectAll.checked =
                visible.length > 0 &&
                visible.every(item =>
                    selectedIds.has(item.notificationId)
                );
        }
    }

    function cancelSelection() {
        selectionMode = false;
        selectedIds.clear();

        renderNotifications();
        updateBulkToolbar();
    }
    /* =====================================================
       SEARCH
    ===================================================== */

    function handleNotificationSearch() {
        searchTerm = elements.search
            ? elements.search.value.trim().toLowerCase()
            : "";

        renderNotifications();
    }

    /* =====================================================
       FILTERS
    ===================================================== */

    function setNotificationFilter(filter) {
        activeFilter = filter || "all";

        document.querySelectorAll(
            ".filter-button, .category-chip"
        ).forEach(button => {
            const isActive =
                button.dataset.filter === activeFilter;

            button.classList.toggle("active", isActive);
            button.setAttribute(
                "aria-pressed",
                String(isActive)
            );
        });

        selectedIds.clear();

        renderNotifications();
    }

    /* =====================================================
       SORTING
    ===================================================== */

    function handleNotificationSort() {
        sortMode = elements.sort
            ? elements.sort.value
            : "newest";

        renderNotifications();
    }
    /* =====================================================
       EMPTY STATE
    ===================================================== */

    function showEmptyState() {
        if (!elements.empty) {
            return;
        }

        elements.empty.hidden = false;

        const hasNotifications = notifications.length > 0;

        elements.empty.textContent = hasNotifications
            ? "No notifications match your search or filter."
            : "You're all caught up. New notifications will appear here.";

        elements.feed.replaceChildren();
    }

    /* =====================================================
       ERROR STATE
    ===================================================== */

    function showError(message) {
        if (!elements.feed) {
            console.error(message);
            return;
        }

        const errorMessage = document.createElement("div");

        errorMessage.className = "feed-state error";
        errorMessage.textContent = message;

        elements.feed.replaceChildren(errorMessage);
    }

    /* =====================================================
       TOAST MESSAGES
    ===================================================== */

    function showToast(message, type = "success") {
        if (!elements.toast) {
            console.log(message);
            return;
        }

        clearTimeout(toastTimer);

        elements.toast.textContent = message;
        elements.toast.className =
            `notification-toast ${type}`;

        elements.toast.hidden = false;

        toastTimer = setTimeout(() => {
            elements.toast.hidden = true;
        }, 3500);
    }
    /* =====================================================
       EXPORT NOTIFICATIONS AS CSV
    ===================================================== */

    function exportNotifications() {
        if (notifications.length === 0) {
            showToast("There are no notifications to export.");
            return;
        }

        const headers = [
            "Title",
            "Category",
            "Message",
            "Priority",
            "Status",
            "Date Received"
        ];

        const rows = notifications.map(item => [
            item.title,
            item.category,
            item.message,
            item.isUrgent ? "Important" : "Normal",
            item.readAt ? "Read" : "Unread",
            item.sentAt || item.createdAt || item.receivedAt
        ]);

        const escapeCSV = value =>
            `"${String(value ?? "").replace(/"/g, '""')}"`;

        const csv = [
            headers,
            ...rows
        ].map(row =>
            row.map(escapeCSV).join(",")
        ).join("\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "lifetrack-notifications.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        showToast("Notification export downloaded.");
    }
    /* =====================================================
       INITIALIZE EVENT LISTENERS
    ===================================================== */

    function initializeEvents() {

        if (elements.search) {
            elements.search.addEventListener(
                "input",
                handleNotificationSearch
            );
        }

        if (elements.sort) {
            elements.sort.addEventListener(
                "change",
                handleNotificationSort
            );
        }

        document.querySelectorAll(
            ".filter-button, .category-chip"
        ).forEach(button => {
            button.addEventListener("click", () => {
                setNotificationFilter(
                    button.dataset.filter
                );
            });
        });

        if (elements.feed) {
            elements.feed.addEventListener("click", handleFeedClick);

            elements.feed.addEventListener(
                "change",
                handleSelectionChange
            );
        }

        const bindClick = (id, callback) => {
            const element = $(id);

            if (element) {
                element.addEventListener("click", callback);
            }
        };

        bindClick(
            "mark-all-read",
            markAllNotificationsAsRead
        );

        bindClick(
            "refresh-notifications",
            refreshNotifications
        );

        bindClick(
            "toggle-select-mode",
            toggleSelectionMode
        );

        bindClick(
            "bulk-mark-read",
            markSelectedAsRead
        );

        bindClick(
            "cancel-selection",
            cancelSelection
        );

        bindClick(
            "export-notifications",
            exportNotifications
        );

        bindClick(
            "close-notification-modal",
            closeNotificationDetails
        );

        bindClick(
            "close-image-viewer",
            closeImageViewer
        );

        if (elements.selectAll) {
            elements.selectAll.addEventListener(
                "change",
                event => {
                    selectAllVisibleNotifications(
                        event.target.checked
                    );
                }
            );
        }

        if (elements.detailModal) {
            elements.detailModal.addEventListener(
                "click",
                event => {
                    if (event.target === elements.detailModal) {
                        closeNotificationDetails();
                    }
                }
            );
        }

        if (elements.imageViewer) {
            elements.imageViewer.addEventListener(
                "click",
                event => {
                    if (event.target === elements.imageViewer) {
                        closeImageViewer();
                    }
                }
            );
        }

        document.addEventListener("keydown", event => {
            if (event.key !== "Escape") {
                return;
            }

            if (
                elements.imageViewer &&
                !elements.imageViewer.hidden
            ) {
                closeImageViewer();
                return;
            }

            if (
                elements.detailModal &&
                !elements.detailModal.hidden
            ) {
                closeNotificationDetails();
            }
        });

        initializeNavigationEvents();
        initializeThemeEvents();
    }

    /* =====================================================
       FEED CLICK HANDLER
    ===================================================== */

    function handleFeedClick(event) {
        const button = event.target.closest("[data-action]");

        if (!button) {
            return;
        }

        const action = button.dataset.action;
        const notificationId = button.dataset.id;

        const notification = notifications.find(
            item => item.notificationId === notificationId
        );

        if (!notification) {
            return;
        }

        if (action === "view") {
            openNotificationDetails(notification);
        }

        if (action === "read") {
            markNotificationAsRead(notification);
        }
    }
    /* =====================================================
       REFRESH NOTIFICATIONS
    ===================================================== */

    async function refreshNotifications() {
        try {
            await loadNotifications();
            showToast("Notifications refreshed.");
        } catch (error) {
            console.error("Refresh failed:", error);
            showToast("Could not refresh notifications.", "error");
        }
    }

    /* =====================================================
       REALTIME SUBSCRIPTION
    ===================================================== */

    function subscribeToNotifications() {
        if (!supabase || !currentUser) {
            return;
        }

        if (notificationChannel) {
            supabase.removeChannel(notificationChannel);
        }

        notificationChannel = supabase
            .channel(`notification-inbox-${currentUser.id}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "notification_recipients",
                    filter: `user_id=eq.${currentUser.id}`
                },
                async () => {
                    try {
                        await loadNotifications();
                    } catch (error) {
                        console.error(
                            "Realtime notification refresh failed:",
                            error
                        );
                    }
                }
            )
            .subscribe();
    }
    /* =====================================================
       MOBILE NAVIGATION
    ===================================================== */

    
    /* =====================================================
       MOBILE NAVIGATION
    ===================================================== */

    function initializeNavigationEvents() {
        const menuToggle = $("menu-toggle");
        const sidebar = $("sidebar");
        const sidebarOverlay = $("sidebar-overlay");

        if (!menuToggle || !sidebar) {
            return;
        }

        function closeSidebar() {
            sidebar.classList.remove("open");

            if (sidebarOverlay) {
                sidebarOverlay.classList.remove("active");
            }

            menuToggle.setAttribute("aria-expanded", "false");
            document.body.style.overflow = "";
        }

        menuToggle.addEventListener("click", () => {
            const isOpen = sidebar.classList.toggle("open");

            if (sidebarOverlay) {
                sidebarOverlay.classList.toggle("active", isOpen);
            }

            menuToggle.setAttribute(
                "aria-expanded",
                String(isOpen)
            );

            document.body.style.overflow =
                isOpen ? "hidden" : "";
        });

        if (sidebarOverlay) {
            sidebarOverlay.addEventListener(
                "click",
                closeSidebar
            );
        }

        document.querySelectorAll(".nav-link").forEach(link => {
            link.addEventListener("click", closeSidebar);
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeSidebar();
            }
        });
    }

    /* =====================================================
       THEME CONTROLS
    ===================================================== */

    function initializeThemeEvents() {
        const mobileThemeToggle = $("mobile-theme-toggle");
        const desktopThemeToggle = $("desktop-theme-toggle");

        function toggleTheme() {
            const isDark = document.body.classList.toggle(
                "dark-theme"
            );

            document.documentElement.classList.toggle(
                "dark-theme",
                isDark
            );

            try {
                localStorage.setItem(
                    "lifetrack-theme",
                    isDark ? "dark" : "light"
                );
            } catch (error) {
                console.warn("Theme preference could not be saved.");
            }
        }

        if (mobileThemeToggle) {
            mobileThemeToggle.addEventListener(
                "click",
                toggleTheme
            );
        }

        if (desktopThemeToggle) {
            desktopThemeToggle.addEventListener(
                "click",
                toggleTheme
            );
        }
    }
       /* =====================================================
       CLEANUP
    ===================================================== */

    window.addEventListener("beforeunload", () => {
        if (notificationChannel && supabase) {
            supabase.removeChannel(notificationChannel);
        }

        clearTimeout(toastTimer);
    });

    /* =====================================================
       END OF LIFETRACK NOTIFICATION CENTRE
    ===================================================== */

})();
