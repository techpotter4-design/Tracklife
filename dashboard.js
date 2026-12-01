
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

    document.addEventListener(
        "lifetrack:ready",
        initializeDashboard
    );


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
