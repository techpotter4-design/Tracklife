
/* ==========================================
   LIFETRACK NOTIFICATIONS
   PART 1: INITIALIZATION AND DATA LOADING
========================================== */

(function () {
    "use strict";

    let supabase = null;
    let currentUser = null;

    let notifications = [];
    let notificationChannel = null;

    let activeFilter = "all";
    let searchTerm = "";

    let notificationsInitialized = false;

    const elements = {
        loading: document.getElementById("app-loading"),
        app: document.getElementById("app-container"),

        total: document.getElementById("total-notifications"),
        unread: document.getElementById("unread-notifications"),
        urgent: document.getElementById("urgent-notifications"),

        sidebarCount: document.getElementById(
            "sidebar-notification-count"
        ),

        resultCount: document.getElementById(
            "notification-result-count"
        ),

        feed: document.getElementById("notification-feed"),
        empty: document.getElementById("notification-empty"),

        search: document.getElementById("notification-search"),

        toast: document.getElementById("notification-toast"),

        detailModal: document.getElementById(
            "notification-detail-modal"
        ),

        detailContent: document.getElementById(
            "notification-detail-content"
        ),

        imageViewer: document.getElementById(
            "notification-image-viewer"
        )
    };

    /* ======================================
       INITIALIZATION
    ====================================== */

    document.addEventListener(
        "lifetrack:ready",
        initializeNotifications
    );

    if (window.lifeTrackUser) {
        initializeNotifications({
            detail: window.lifeTrackUser
        });
    }

    async function initializeNotifications(event) {
        if (notificationsInitialized) {
            return;
        }

        notificationsInitialized = true;

        try {
            supabase = window.lifeTrackSupabase;

            currentUser = event.detail || window.lifeTrackUser;

            if (!supabase) {
                throw new Error(
                    "LifeTrack Supabase client is unavailable."
                );
            }

            if (!currentUser || !currentUser.id) {
                throw new Error(
                    "Your authenticated account could not be identified."
                );
            }

            await loadNotifications();

            initializeNotificationEvents();

            subscribeToNotifications();

            showNotificationsApplication();

        } catch (error) {
            console.error(
                "LifeTrack notifications initialization:",
                error
            );

            showNotificationError(
                "Unable to load notifications. Please refresh the page."
            );

            showNotificationsApplication();
        }
    }

    /* ======================================
       LOAD CUSTOMER NOTIFICATIONS
    ====================================== */

    async function loadNotifications() {
        if (!currentUser) {
            return;
        }

        showNotificationLoading();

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
                    sent_at
                )
            `)
            .eq("user_id", currentUser.id)
            .order("created_at", {
                ascending: false
            });

        if (error) {
            console.error(
                "Notification loading error:",
                error
            );

            throw error;
        }

        notifications = (data || [])
            .filter(item => item.notification)
            .map(item => ({
                recipientId: item.id,
                notificationId: item.notification_id,
                userId: item.user_id,

                readAt: item.read_at,

                receivedAt: item.created_at,

                title: item.notification.title,
                category: item.notification.category,
                message: item.notification.message,

                isUrgent: item.notification.is_urgent,

                status: item.notification.status,

                createdAt: item.notification.created_at,
                sentAt: item.notification.sent_at
            }));

        updateNotificationStatistics();

        renderNotifications();
    }

    /* ======================================
       NOTIFICATION STATISTICS
    ====================================== */

    function updateNotificationStatistics() {
        const totalCount = notifications.length;

        const unreadCount = notifications.filter(
            notification => !notification.readAt
        ).length;

        const urgentCount = notifications.filter(
            notification => notification.isUrgent
        ).length;

        if (elements.total) {
            elements.total.textContent = totalCount;
        }

        if (elements.unread) {
            elements.unread.textContent = unreadCount;
        }

        if (elements.urgent) {
            elements.urgent.textContent = urgentCount;
        }

        if (elements.sidebarCount) {
            elements.sidebarCount.textContent = unreadCount;

            elements.sidebarCount.hidden = unreadCount === 0;
        }
    }

    /* ======================================
       RENDER NOTIFICATION FEED
    ====================================== */

    function renderNotifications() {
        if (!elements.feed) {
            return;
        }

        const filteredNotifications = getFilteredNotifications();

        if (elements.resultCount) {
            elements.resultCount.textContent =
                `${filteredNotifications.length} notifications`;
        }

        elements.feed.innerHTML = "";

        if (filteredNotifications.length === 0) {
            showNotificationEmptyState();
            return;
        }

        if (elements.empty) {
            elements.empty.hidden = true;
        }

        filteredNotifications.forEach(notification => {
            const card = createNotificationCard(notification);

            elements.feed.appendChild(card);
        });
    }

    /* ======================================
       FILTER NOTIFICATIONS
    ====================================== */

    function getFilteredNotifications() {
        return notifications.filter(notification => {
            const matchesSearch =
                notification.title.toLowerCase().includes(searchTerm) ||
                notification.message.toLowerCase().includes(searchTerm);

            const matchesFilter = (() => {
                switch (activeFilter) {
                    case "unread":
                        return !notification.readAt;

                    case "urgent":
                        return notification.isUrgent;

                    case "account":
                        return normalizeCategory(
                            notification.category
                        ) === "account";

                    case "payment":
                        return normalizeCategory(
                            notification.category
                        ) === "payment";

                    case "updates":
                        return normalizeCategory(
                            notification.category
                        ) === "updates";

                    default:
                        return true;
                }
            })();

            return matchesSearch && matchesFilter;
        });
    }

    /* ======================================
       CREATE NOTIFICATION CARD
    ====================================== */

    function createNotificationCard(notification) {
        const card = document.createElement("article");

        card.className = "notification-card";

        if (!notification.readAt) {
            card.classList.add("unread");
        }

        if (notification.isUrgent) {
            card.classList.add("urgent");
        }

        card.dataset.notificationId =
            notification.notificationId;

        const category = normalizeCategory(
            notification.category
        );

        const categoryLabel = getCategoryLabel(category);

        const time = formatNotificationTime(
            notification.sentAt ||
            notification.createdAt ||
            notification.receivedAt
        );

        card.innerHTML = `
            <div class="notification-card-header">

                <span class="notification-category ${category}">
                    ${escapeNotificationText(categoryLabel)}
                </span>

                ${
                    notification.isUrgent
                        ? '<span class="notification-urgent-label">Important</span>'
                        : ""
                }

            </div>

            <h3>
                ${escapeNotificationText(notification.title)}
            </h3>

            <p class="notification-message">
                ${escapeNotificationText(notification.message)}
            </p>

            <div class="notification-card-footer">

                <span class="notification-time">
                    ${escapeNotificationText(time)}
                    ${notification.readAt ? " · Read" : " · Unread"}
                </span>

                <div class="notification-actions">

                    <button
                        type="button"
                        class="notification-action primary"
                        data-action="view"
                        data-id="${notification.notificationId}"
                    >
                        View details
                    </button>

                    ${
                        !notification.readAt
                            ? `
                                <button
                                    type="button"
                                    class="notification-action"
                                    data-action="read"
                                    data-id="${notification.notificationId}"
                                >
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

    /* ======================================
       CATEGORY HELPERS
    ====================================== */

    function normalizeCategory(category) {
        const value = String(category || "")
            .trim()
            .toLowerCase();

        if (value.includes("payment") || value.includes("voucher")) {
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
            value.includes("update") ||
            value.includes("announcement") ||
            value.includes("system")
        ) {
            return "updates";
        }

        if (
            value.includes("reminder") ||
            value.includes("subscription")
        ) {
            return "reminder";
        }

        return "updates";
    }

    function getCategoryLabel(category) {
        const labels = {
            account: "Account",
            payment: "Payment",
            updates: "Update",
            reminder: "Reminder"
        };

        return labels[category] || "Notification";
    }

    /* ======================================
       SAFE TEXT AND DATE HELPERS
    ====================================== */

    function escapeNotificationText(value) {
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

    function formatNotificationTime(value) {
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

    /* ======================================
       LOADING AND EMPTY STATES
    ====================================== */

    function showNotificationLoading() {
        if (elements.empty) {
            elements.empty.hidden = true;
        }

        if (elements.feed) {
            elements.feed.innerHTML = `
                <div class="notification-loading">
                    Loading your notifications...
                </div>
            `;
        }
    }

    function showNotificationEmptyState() {
        if (elements.empty) {
            elements.empty.hidden = false;
        }

        if (elements.feed) {
            elements.feed.innerHTML = "";
        }
    }

    function showNotificationError(message) {
        if (elements.feed) {
            elements.feed.innerHTML = `
                <div class="notification-empty">
                    <h3>Something went wrong</h3>
                    <p>${escapeNotificationText(message)}</p>
                </div>
            `;
        }

        if (elements.empty) {
            elements.empty.hidden = true;
        }
    }

    function showNotificationsApplication() {
        if (elements.loading) {
            elements.loading.hidden = true;
        }

        if (elements.app) {
            elements.app.hidden = false;
        }
    }

    /* ======================================
       TOAST MESSAGE
    ====================================== */

    function showNotificationToast(message) {
        if (!elements.toast) {
            return;
        }

        elements.toast.textContent = message;

        elements.toast.classList.add("show");

        window.clearTimeout(
            showNotificationToast.timeout
        );

        showNotificationToast.timeout = window.setTimeout(
            () => {
                elements.toast.classList.remove("show");
            },
            3000
        );
    }

    /* ======================================
       ERROR HANDLING
    ====================================== */

    window.addEventListener("error", event => {
        console.error(
            "LifeTrack notification page error:",
            event.message
        );
    });

})();
