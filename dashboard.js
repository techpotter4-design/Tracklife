
/* ==========================================
   LIFETRACK APPLICATION
   DASHBOARD JAVASCRIPT
   Potter Tech Creation | 2026
========================================== */

(() => {
    "use strict";

    /* ======================================
       1. APPLICATION REFERENCES
    ====================================== */

    const supabase = window.lifeTrackSupabase;

    const appContainer =
        document.getElementById("app-container");

    const loadingScreen =
        document.getElementById("app-loading");

    const sidebar =
        document.getElementById("sidebar");

    const sidebarOverlay =
        document.getElementById("sidebar-overlay");

    const menuToggle =
        document.getElementById("menu-toggle");

    const logoutButton =
        document.getElementById("logout-button");


    /* ======================================
       2. APPLICATION STATE
    ====================================== */

    let currentUser = null;
    let currentSubscription = null;

    let notificationChannel = null;

    let notifications = [];


    /* ======================================
       3. APPLICATION INITIALIZATION
    ====================================== */

    let dashboardInitialized = false;

document.addEventListener(
    "lifetrack:ready",
    initializeDashboard
);

if (window.lifeTrackUser) {
    initializeDashboard({
        detail: window.lifeTrackUser
    });
}

    async function initializeDashboard(event) {

        try {

            if (!supabase) {
                throw new Error(
                    "Supabase client is unavailable."
                );
            }

            currentUser = event.detail;

            await loadClientProfile();

            await loadNotifications();

            await loadDashboardData();

            initializeNavigation();

            initializeTheme();

            initializeDate();

            initializeLogout();

            subscribeToNotifications();

            showApplication();

        } catch (error) {

            console.error(
                "LifeTrack dashboard initialization:",
                error
            );

            showApplicationError();

        }

    }


    /* ======================================
       4. LOAD CLIENT PROFILE
    ====================================== */

    async function loadClientProfile() {

        const {
            data,
            error
        } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", currentUser.id)
            .maybeSingle();

        if (error) {
            throw error;
        }

        const profile = data || {};

        const displayName =
            profile.username ||
            profile.full_name ||
            currentUser.email?.split("@")[0] ||
            "User";

        const initials =
            displayName
                .trim()
                .charAt(0)
                .toUpperCase();

        setText(
            "welcome-user-name",
            displayName
        );

        setText(
            "sidebar-user-name",
            displayName
        );

        setText(
            "profile-avatar",
            initials
        );

        setText(
            "topbar-avatar",
            initials
        );

        currentSubscription = {
            plan: currentUser.plan,
            endsAt: currentUser.subscriptionEndsAt
        };

        setText(
            "sidebar-user-plan",
            currentUser.plan
        );

        setText(
            "subscription-plan",
            currentUser.plan
        );

        const expiryDate =
            new Date(currentSubscription.endsAt);

        setText(
            "subscription-expiry",
            "Expires " +
            expiryDate.toLocaleDateString(
                "en-KE",
                {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                }
            )
        );

    }


    /* ======================================
       5. LOAD DASHBOARD DATA
    ====================================== */

    async function loadDashboardData() {

        /*
         * Activity modules will receive their own
         * database tables and dedicated logic.
         *
         * These dashboard values will be connected
         * to those tables as we build each module.
         */

        setText("habits-completed", "0/0");
        setText("active-goals", "0");
        setText("tasks-completed", "0/0");
        setText("workout-sessions", "0");

        setProgress("habits-progress", 0);
        setProgress("tasks-progress", 0);

        /*
         * The dashboard must not display invented
         * activity records or financial information.
         */

    }


    /* ======================================
       6. UPDATE TEXT SAFELY
    ====================================== */

    function setText(elementId, value) {

        const element =
            document.getElementById(elementId);

        if (!element) {
            return;
        }

        element.textContent =
            value ?? "";

    }


    /* ======================================
       7. UPDATE PROGRESS INDICATORS
    ====================================== */

    function setProgress(elementId, percentage) {

        const element =
            document.getElementById(elementId);

        if (!element) {
            return;
        }

        const safePercentage =
            Math.max(
                0,
                Math.min(100, Number(percentage) || 0)
            );

        element.style.width =
            safePercentage + "%";

    }


    /* ======================================
       8. INITIALIZE APPLICATION DATE
    ====================================== */

    function initializeDate() {

        const now = new Date();

        setText(
            "current-day",
            now.toLocaleDateString(
                "en-KE",
                {
                    weekday: "long"
                }
            )
        );

        setText(
            "current-date",
            now.toLocaleDateString(
                "en-KE",
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            )
        );

    }


    /* ======================================
       9. MOBILE NAVIGATION
    ====================================== */

    function initializeNavigation() {

        if (menuToggle) {

            menuToggle.addEventListener(
                "click",
                openSidebar
            );

        }

        if (sidebarOverlay) {

            sidebarOverlay.addEventListener(
                "click",
                closeSidebar
            );

        }

        document
            .querySelectorAll(".nav-link")
            .forEach(link => {

                link.addEventListener(
                    "click",
                    closeSidebar
                );

            });

        document.addEventListener(
            "keydown",
            event => {

                if (event.key === "Escape") {
                    closeSidebar();
                }

            }
        );

    }


    function openSidebar() {

        sidebar?.classList.add("open");

        sidebarOverlay?.classList.add("active");

        document.body.style.overflow =
            "hidden";

    }


    function closeSidebar() {

        sidebar?.classList.remove("open");

        sidebarOverlay?.classList.remove("active");

        document.body.style.overflow = "";

    }


    /* ======================================
       10. THEME MANAGEMENT
    ====================================== */

    function initializeTheme() {

        const savedTheme =
            localStorage.getItem(
                "lifetrack-theme"
            );

        const theme =
            savedTheme === "dark"
                ? "dark"
                : "light";

        applyTheme(theme);

        document
            .querySelectorAll(".theme-toggle")
            .forEach(button => {

                button.addEventListener(
                    "click",
                    toggleTheme
                );

            });

    }


    function applyTheme(theme) {

        const isDark =
            theme === "dark";

        document.body.classList.toggle(
            "dark-theme",
            isDark
        );

        localStorage.setItem(
            "lifetrack-theme",
            theme
        );

        document
            .querySelectorAll(".theme-icon")
            .forEach(icon => {

                icon.textContent =
                    isDark ? "☀" : "◐";

            });

    }


    function toggleTheme() {

        const isDark =
            document.body.classList.contains(
                "dark-theme"
            );

        applyTheme(
            isDark ? "light" : "dark"
        );

    }


    /* ======================================
       11. SIGN OUT
    ====================================== */

    function initializeLogout() {

        if (!logoutButton) {
            return;
        }

        logoutButton.addEventListener(
            "click",
            signOut
        );

    }


    async function signOut() {

        const confirmed =
            window.confirm(
                "Are you sure you want to sign out?"
            );

        if (!confirmed) {
            return;
        }

        try {

            logoutButton.disabled = true;

            logoutButton.textContent =
                "Signing out...";

            if (notificationChannel) {

                await supabase
                    .removeChannel(notificationChannel);

            }

            const {
                error
            } = await supabase.auth.signOut();

            if (error) {
                throw error;
            }

            window.location.replace(
                "auth.html"
            );

        } catch (error) {

            console.error(
                "Sign out failed:",
                error
            );

            logoutButton.disabled = false;

            logoutButton.textContent =
                "Sign Out";

            window.alert(
                "Unable to sign out. Please try again."
            );

        }

    }

/* ==========================================
   12. LOAD CLIENT NOTIFICATIONS
========================================== */

async function loadNotifications() {

    const container =
        document.getElementById(
            "dashboard-notifications"
        );

    if (!container) {
        return;
    }

    try {

        const {
            data,
            error
        } = await supabase
            .from("notification_recipients")
            .select(`
                id,
                notification_id,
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
            .eq("notification.status", "sent")
            .order("created_at", {
                ascending: false
            })
            .limit(20);

        if (error) {
            throw error;
        }

        notifications = data || [];

        renderNotifications();

    } catch (error) {

        console.error(
            "Notification loading failed:",
            error
        );

        container.textContent =
            "Unable to load notifications.";

    }

}


/* ==========================================
   13. RENDER CLIENT NOTIFICATIONS
========================================== */

function renderNotifications() {

    const container =
        document.getElementById(
            "dashboard-notifications"
        );

    if (!container) {
        return;
    }

    container.replaceChildren();

    const unreadNotifications =
        notifications.filter(item => !item.read_at);

    updateNotificationIndicators(
        unreadNotifications.length
    );

    if (notifications.length === 0) {

        const emptyMessage =
            document.createElement("div");

        emptyMessage.className = "empty-state";

        emptyMessage.textContent =
            "You're all caught up.";

        container.appendChild(emptyMessage);

        return;

    }

    notifications
        .slice(0, 5)
        .forEach(item => {

            const notification =
                item.notification;

            if (!notification) {
                return;
            }

            const card =
                document.createElement("article");

            card.className =
                "notification-item";

            if (!item.read_at) {
                card.classList.add("unread");
            }

            if (notification.is_urgent) {
                card.classList.add("urgent");
            }

            const content =
                document.createElement("div");

            content.className =
                "notification-content";


            const heading =
                document.createElement("div");

            heading.className =
                "notification-heading";


            const title =
                document.createElement("strong");

            title.textContent =
                notification.title;


            const status =
                document.createElement("span");

            status.className =
                "notification-status";

            status.textContent =
                item.read_at ? "Read" : "New";


            heading.append(
                title,
                status
            );


            const message =
                document.createElement("p");

            message.textContent =
                notification.message;


            const details =
                document.createElement("small");

            const category =
                notification.category || "General";

            const date =
                new Date(
                    notification.sent_at ||
                    notification.created_at
                );

            details.textContent =
                category +
                " · " +
                date.toLocaleDateString(
                    "en-KE",
                    {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                    }
                );


            content.append(
                heading,
                message,
                details
            );

            card.appendChild(content);


            if (!item.read_at) {

                const readButton =
                    document.createElement("button");

                readButton.type = "button";

                readButton.className =
                    "mark-read-button";

                readButton.textContent =
                    "Mark as read";

                readButton.addEventListener(
                    "click",
                    () => markNotificationRead(item.id)
                );

                card.appendChild(readButton);

            }

            container.appendChild(card);

        });

}


/* ==========================================
   14. NOTIFICATION INDICATORS
========================================== */

function updateNotificationIndicators(count) {

    const countElement =
        document.getElementById(
            "notification-count"
        );

    const dotElement =
        document.getElementById(
            "notification-dot"
        );

    if (countElement) {

        countElement.textContent =
            count > 99 ? "99+" : String(count);

        countElement.style.display =
            count > 0 ? "grid" : "none";

    }

    if (dotElement) {

        dotElement.style.display =
            count > 0 ? "block" : "none";

    }

}


/* ==========================================
   15. MARK NOTIFICATION AS READ
========================================== */

async function markNotificationRead(recipientId) {

    const notification =
        notifications.find(
            item => item.id === recipientId
        );

    if (!notification || notification.read_at) {
        return;
    }

    try {

        const readAt =
            new Date().toISOString();

        const {
            error
        } = await supabase
            .from("notification_recipients")
            .update({
                read_at: readAt
            })
            .eq("id", recipientId)
            .eq("user_id", currentUser.id);

        if (error) {
            throw error;
        }

        notification.read_at = readAt;

        renderNotifications();

    } catch (error) {

        console.error(
            "Unable to mark notification as read:",
            error
        );

        window.alert(
            "Unable to update this notification. Please try again."
        );

    }

}


/* ==========================================
   16. REAL-TIME NOTIFICATION UPDATES
========================================== */

function subscribeToNotifications() {

    if (!currentUser) {
        return;
    }

    notificationChannel =
        supabase
            .channel(
                "lifetrack-notifications-" +
                currentUser.id
            )
            .on(
                "postgres_changes",
                {
                    event: "INSERT",
                    schema: "public",
                    table: "notification_recipients",
                    filter:
                        "user_id=eq." + currentUser.id
                },
                async () => {

                    await loadNotifications();

                }
            )
            .subscribe(status => {

                if (status === "SUBSCRIBED") {

                    console.log(
                        "LifeTrack notifications connected."
                    );

                }

                if (status === "CHANNEL_ERROR") {

                    console.error(
                        "Notification real-time connection failed."
                    );

                }

            });

}


/* ==========================================
   17. SHOW APPLICATION
========================================== */

function showApplication() {

    if (loadingScreen) {
        loadingScreen.style.display = "none";
    }

    if (appContainer) {
        appContainer.classList.add("ready");
    }

}


/* ==========================================
   18. APPLICATION ERROR HANDLING
========================================== */

function showApplicationError() {

    if (loadingScreen) {

        loadingScreen.innerHTML = `
            <div class="loading-content">
                <h2>Unable to load LifeTrack</h2>

                <p>
                    We couldn't prepare your workspace.
                    Please try again.
                </p>

                <button
                    type="button"
                    onclick="location.reload()"
                    style="
                        margin-top:20px;
                        padding:12px 20px;
                        border:0;
                        border-radius:8px;
                        background:#2563eb;
                        color:white;
                        font-weight:600;
                    "
                >
                    Try Again
                </button>
            </div>
        `;

    }

}


/* ==========================================
   19. CLEAN UP ON PAGE EXIT
========================================== */

window.addEventListener(
    "pagehide",
    () => {

        if (notificationChannel && supabase) {

            supabase.removeChannel(
                notificationChannel
            );

            notificationChannel = null;

        }

    }
);

})();

