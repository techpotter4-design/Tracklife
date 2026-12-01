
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

/* ==========================================
   PART 2: INTERACTIONS AND LIVE UPDATES
========================================== */

/* ======================================
   INITIALIZE PAGE EVENTS
====================================== */

function initializeNotificationEvents() {

    if (elements.search) {
        elements.search.addEventListener(
            "input",
            event => {
                searchTerm = event.target.value
                    .trim()
                    .toLowerCase();

                renderNotifications();
            }
        );
    }

    document.querySelectorAll(".filter-button")
        .forEach(button => {

            button.addEventListener("click", () => {

                document.querySelectorAll(".filter-button")
                    .forEach(item => {
                        item.classList.remove("active");
                    });

                button.classList.add("active");

                activeFilter =
                    button.dataset.filter || "all";

                renderNotifications();
            });
        });

    if (elements.feed) {
        elements.feed.addEventListener(
            "click",
            handleNotificationAction
        );
    }

    const markAllButton = document.getElementById(
        "mark-all-read"
    );

    if (markAllButton) {
        markAllButton.addEventListener(
            "click",
            markAllNotificationsAsRead
        );
    }

    const refreshButton = document.getElementById(
        "refresh-notifications"
    );

    if (refreshButton) {
        refreshButton.addEventListener(
            "click",
            refreshNotifications
        );
    }

    initializeNotificationModal();

    initializeImageViewer();

    initializeNotificationNavigation();
}

/* ======================================
   HANDLE NOTIFICATION ACTIONS
====================================== */

async function handleNotificationAction(event) {

    const button = event.target.closest(
        "[data-action]"
    );

    if (!button) {
        return;
    }

    const notificationId = button.dataset.id;

    const action = button.dataset.action;

    if (!notificationId) {
        return;
    }

    const notification = notifications.find(
        item => item.notificationId === notificationId
    );

    if (!notification) {
        return;
    }

    if (action === "read") {
        await markNotificationAsRead(notification);
        return;
    }

    if (action === "view") {
        await openNotificationDetails(notification);
    }
}

/* ======================================
   MARK ONE NOTIFICATION AS READ
====================================== */

async function markNotificationAsRead(notification) {

    if (!notification || notification.readAt) {
        return;
    }

    const readAt = new Date().toISOString();

    const { error } = await supabase
        .from("notification_recipients")
        .update({
            read_at: readAt
        })
        .eq("id", notification.recipientId)
        .eq("user_id", currentUser.id)
        .is("read_at", null);

    if (error) {
        console.error(
            "Unable to mark notification as read:",
            error
        );

        showNotificationToast(
            "Unable to update notification. Please try again."
        );

        return;
    }

    notification.readAt = readAt;

    updateNotificationStatistics();

    renderNotifications();

    showNotificationToast(
        "Notification marked as read."
    );
}

/* ======================================
   MARK ALL NOTIFICATIONS AS READ
====================================== */

async function markAllNotificationsAsRead() {

    const unreadNotifications = notifications.filter(
        item => !item.readAt
    );

    if (unreadNotifications.length === 0) {
        showNotificationToast(
            "You have no unread notifications."
        );

        return;
    }

    const recipientIds = unreadNotifications.map(
        item => item.recipientId
    );

    const readAt = new Date().toISOString();

    const { error } = await supabase
        .from("notification_recipients")
        .update({
            read_at: readAt
        })
        .in("id", recipientIds)
        .eq("user_id", currentUser.id)
        .is("read_at", null);

    if (error) {
        console.error(
            "Unable to mark all notifications as read:",
            error
        );

        showNotificationToast(
            "Unable to update notifications."
        );

        return;
    }

    notifications.forEach(notification => {
        if (!notification.readAt) {
            notification.readAt = readAt;
        }
    });

    updateNotificationStatistics();

    renderNotifications();

    showNotificationToast(
        "All notifications marked as read."
    );
}

/* ======================================
   OPEN NOTIFICATION DETAILS
====================================== */

async function openNotificationDetails(notification) {

    if (!elements.detailModal || !elements.detailContent) {
        return;
    }

    elements.detailContent.innerHTML = "";

    const content = document.createElement("div");

    const category = document.createElement("span");

    category.className =
        "notification-category " +
        normalizeCategory(notification.category);

    category.textContent = getCategoryLabel(
        normalizeCategory(notification.category)
    );

    const heading = document.createElement("h2");

    heading.textContent = notification.title;

    const message = document.createElement("p");

    message.textContent = notification.message;

    message.style.whiteSpace = "pre-wrap";

    const timestamp = document.createElement("p");

    timestamp.className = "notification-time";

    timestamp.textContent = formatNotificationTime(
        notification.sentAt ||
        notification.createdAt
    );

    content.append(
        category,
        heading,
        message,
        timestamp
    );

    if (notification.isUrgent) {
        const urgent = document.createElement("p");

        urgent.className = "notification-urgent-label";

        urgent.textContent = "Important notification";

        content.appendChild(urgent);
    }

    elements.detailContent.appendChild(content);

    elements.detailModal.classList.add("active");

    elements.detailModal.setAttribute(
        "aria-hidden",
        "false"
    );

    document.body.style.overflow = "hidden";

    if (!notification.readAt) {
        await markNotificationAsRead(notification);
    }
}

/* ======================================
   CLOSE NOTIFICATION DETAILS
====================================== */

function closeNotificationDetails() {

    if (!elements.detailModal) {
        return;
    }

    elements.detailModal.classList.remove("active");

    elements.detailModal.setAttribute(
        "aria-hidden",
        "true"
    );

    document.body.style.overflow = "";
}

/* ======================================
   MODAL EVENTS
====================================== */

function initializeNotificationModal() {

    const closeButton = document.getElementById(
        "close-notification-modal"
    );

    if (closeButton) {
        closeButton.addEventListener(
            "click",
            closeNotificationDetails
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

    document.addEventListener(
        "keydown",
        event => {

            if (event.key === "Escape") {
                closeNotificationDetails();

                closeNotificationImageViewer();
            }
        }
    );
}

/* ======================================
   IMAGE VIEWER
====================================== */

function initializeImageViewer() {

    const closeButton = document.getElementById(
        "close-image-viewer"
    );

    if (closeButton) {
        closeButton.addEventListener(
            "click",
            closeNotificationImageViewer
        );
    }

    if (elements.imageViewer) {

        elements.imageViewer.addEventListener(
            "click",
            event => {

                if (event.target === elements.imageViewer) {
                    closeNotificationImageViewer();
                }
            }
        );
    }

    if (elements.feed) {

        elements.feed.addEventListener(
            "click",
            event => {

                const image = event.target.closest(
                    ".notification-image"
                );

                if (!image) {
                    return;
                }

                openNotificationImageViewer(
                    image.src,
                    image.alt
                );
            }
        );
    }
}

function openNotificationImageViewer(src, alt) {

    const viewerImage = document.getElementById(
        "notification-viewer-image"
    );

    if (!elements.imageViewer || !viewerImage) {
        return;
    }

    viewerImage.src = src;

    viewerImage.alt = alt || "Notification image";

    elements.imageViewer.classList.add("active");

    elements.imageViewer.setAttribute(
        "aria-hidden",
        "false"
    );

    document.body.style.overflow = "hidden";
}

function closeNotificationImageViewer() {

    if (!elements.imageViewer) {
        return;
    }

    elements.imageViewer.classList.remove("active");

    elements.imageViewer.setAttribute(
        "aria-hidden",
        "true"
    );

    document.body.style.overflow = "";
}

/* ======================================
   REFRESH NOTIFICATIONS
====================================== */

async function refreshNotifications() {

    const refreshButton = document.getElementById(
        "refresh-notifications"
    );

    if (refreshButton) {
        refreshButton.disabled = true;
    }

    try {
        await loadNotifications();

        showNotificationToast(
            "Notifications refreshed."
        );

    } catch (error) {

        console.error(
            "Notification refresh failed:",
            error
        );

        showNotificationToast(
            "Refresh failed. Please try again."
        );

    } finally {

        if (refreshButton) {
            refreshButton.disabled = false;
        }
    }
}

/* ======================================
   REALTIME NOTIFICATION UPDATES
====================================== */

function subscribeToNotifications() {

    if (!supabase || !currentUser) {
        return;
    }

    if (notificationChannel) {
        supabase.removeChannel(notificationChannel);
    }

    notificationChannel = supabase
        .channel(
            "lifetrack-notifications-" + currentUser.id
        )
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "notification_recipients",
                filter: "user_id=eq." + currentUser.id
            },
            handleRealtimeNotificationChange
        )
        .subscribe(status => {

            console.log(
                "LifeTrack notification connection:",
                status
            );

        });
}

/* ======================================
   HANDLE REALTIME EVENTS
====================================== */

async function handleRealtimeNotificationChange(payload) {

    const eventType = payload.eventType;

    if (
        eventType === "INSERT" ||
        eventType === "UPDATE" ||
        eventType === "DELETE"
    ) {

        try {

            await loadNotifications();

            if (eventType === "INSERT") {

                showNotificationToast(
                    "You have received a new notification."
                );
            }

        } catch (error) {

            console.error(
                "Realtime notification update failed:",
                error
            );
        }
    }
}

/* ======================================
   NAVIGATION CLEANUP
====================================== */

function initializeNotificationNavigation() {

    window.addEventListener(
        "pagehide",
        () => {

            if (notificationChannel && supabase) {

                supabase.removeChannel(
                    notificationChannel
                );

                notificationChannel = null;
            }
        },
        { once: true }
    );
}

// ==========================================
// PART 3: ACCESSIBILITY AND PAGE LIFECYCLE
// ==========================================

function initializeNotificationAccessibility() {
    const closeModalButton = document.getElementById(
        "close-notification-modal"
    );

    const closeViewerButton = document.getElementById(
        "close-image-viewer"
    );

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            if (
                elements.imageViewer &&
                elements.imageViewer.classList.contains("active")
            ) {
                if (closeViewerButton) {
                    closeViewerButton.click();
                }

                return;
            }

            if (
                elements.detailModal &&
                elements.detailModal.classList.contains("active")
            ) {
                if (closeModalButton) {
                    closeModalButton.click();
                }
            }
        }

        if (event.key === "Tab") {
            handleModalFocus(event);
        }
    });

    if (elements.feed) {
        elements.feed.setAttribute("aria-live", "polite");
        elements.feed.setAttribute("aria-relevant", "additions text");
    }

    if (elements.toast) {
        elements.toast.setAttribute("role", "status");
        elements.toast.setAttribute("aria-live", "polite");
    }

    if (elements.detailModal) {
        elements.detailModal.setAttribute("aria-modal", "true");
        elements.detailModal.setAttribute("role", "dialog");
    }

    if (elements.imageViewer) {
        elements.imageViewer.setAttribute("aria-modal", "true");
        elements.imageViewer.setAttribute("role", "dialog");
    }
}


// Keep keyboard navigation inside an open modal.
function handleModalFocus(event) {
    const activeModal = [
        elements.imageViewer,
        elements.detailModal
    ].find(function (modal) {
        return modal &&
            modal.classList.contains("active");
    });

    if (!activeModal) {
        return;
    }

    const focusableElements = activeModal.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );

    if (!focusableElements.length) {
        return;
    }

    const firstElement = focusableElements[0];

    const lastElement =
        focusableElements[focusableElements.length - 1];

    if (
        event.shiftKey &&
        document.activeElement === firstElement
    ) {
        event.preventDefault();
        lastElement.focus();
    } else if (
        !event.shiftKey &&
        document.activeElement === lastElement
    ) {
        event.preventDefault();
        firstElement.focus();
    }
}


// Refresh notifications when the page becomes active again.
function initializeNotificationLifecycle() {
    document.addEventListener(
        "visibilitychange",
        function () {
            if (
                document.visibilityState === "visible" &&
                currentUser
            ) {
                refreshNotifications();
            }
        }
    );

    window.addEventListener("online", function () {
        if (currentUser) {
            showNotificationToast(
                "Connection restored. Refreshing notifications.",
                "success"
            );

            refreshNotifications();
        }
    });

    window.addEventListener("offline", function () {
        showNotificationToast(
            "You are offline. Notifications may not update.",
            "warning"
        );
    });
}


// ==========================================
// INITIALIZE FINAL FEATURES
// ==========================================

initializeNotificationAccessibility();
initializeNotificationLifecycle();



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
