
/* =========================================
   LIFETRACK ADMIN PANEL
   PART 1: SECURITY AND INITIALIZATION
========================================= */

(() => {
    "use strict";

    /* =====================================
       SUPABASE CONFIGURATION
    ===================================== */

    const SUPABASE_URL =
        "https://kbehyxxpikalahqfrawr.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";

    const supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );


    /* =====================================
       ADMIN CONFIGURATION
    ===================================== */

    const ADMIN_EMAIL = "techpotter4@gmail.com";

    const $ = (id) => document.getElementById(id);

    let currentAdmin = null;
    let currentSection = "overview";


    /* =====================================
       ELEMENT REFERENCES
    ===================================== */

    const loader = $("adminLoader");
    const application = $("adminApplication");
    const sidebar = $("adminSidebar");
    const overlay = $("sidebarOverlay");


    /* =====================================
       LOADER
    ===================================== */

    function showLoader() {
        if (loader) {
            loader.hidden = false;
        }

        if (application) {
            application.hidden = true;
        }
    }


    function hideLoader() {
        if (loader) {
            loader.hidden = true;
        }

        if (application) {
            application.hidden = false;
        }
    }


    /* =====================================
       TOAST NOTIFICATIONS
    ===================================== */

    function showToast(message, type = "info") {
        const toast = $("adminToast");

        if (!toast) {
            return;
        }

        toast.textContent = message;
        toast.className = `admin-toast ${type} show`;

        window.clearTimeout(showToast.timer);

        showToast.timer = window.setTimeout(() => {
            toast.classList.remove("show");
        }, 3500);
    }


    /* =====================================
       ADMIN AUTHENTICATION
    ===================================== */

    async function verifyAdmin() {
        const {
            data: { session },
            error
        } = await supabaseClient.auth.getSession();

        if (error || !session) {
            window.location.replace("auth.html");
            return false;
        }

        currentAdmin = session.user;

        if (
            currentAdmin.email?.toLowerCase() !==
            ADMIN_EMAIL.toLowerCase()
        ) {
            await denyAccess();
            return false;
        }

        const {
            data: isAdmin,
            error: adminError
        } = await supabaseClient.rpc("is_lifetrack_admin");

        if (adminError || isAdmin !== true) {
            await denyAccess();
            return false;
        }

        return true;
    }


    async function denyAccess() {
        await supabaseClient.auth.signOut();

        window.location.replace("auth.html");
    }


    /* =====================================
       ADMIN PROFILE DISPLAY
    ===================================== */

    function displayAdminIdentity() {
        if ($("adminEmail")) {
            $("adminEmail").textContent =
                currentAdmin?.email || ADMIN_EMAIL;
        }

        if ($("securityAdminEmail")) {
            $("securityAdminEmail").textContent =
                currentAdmin?.email || ADMIN_EMAIL;
        }

        if ($("adminVerificationStatus")) {
            $("adminVerificationStatus").textContent =
                "Verified";
        }

        if ($("adminSessionStatus")) {
            $("adminSessionStatus").textContent =
                "Active";
        }
    }


    /* =====================================
       SECTION NAVIGATION
    ===================================== */

    function switchSection(sectionName) {
        const targetSection = $(`section-${sectionName}`);

        if (!targetSection) {
            return;
        }

        document.querySelectorAll(".admin-section").forEach(section => {
            section.classList.remove("active");
        });

        targetSection.classList.add("active");

        document.querySelectorAll("[data-section]").forEach(link => {
            link.classList.toggle(
                "active",
                link.dataset.section === sectionName
            );
        });

        currentSection = sectionName;

        const titles = {
            overview: ["Dashboard Overview", "Monitor your LifeTrack platform."],
            analytics: ["Analytics", "Understand platform performance."],
            payments: ["Payment Management", "Review customer payment submissions."],
            customers: ["Customers", "Manage registered customers."],
            subscriptions: ["Subscriptions", "Monitor customer subscriptions."],
            vouchers: ["Voucher Management", "Create and manage access vouchers."],
            notifications: ["Notifications Centre", "Communicate with customers."],
            security: ["Security & Audit", "Monitor administrator security."],
            settings: ["System Settings", "Manage platform configuration."]
        };

        const details = titles[sectionName];

        if (details) {
            if ($("pageTitle")) {
                $("pageTitle").textContent = details[0];
            }

            if ($("pageDescription")) {
                $("pageDescription").textContent = details[1];
            }
        }

        closeSidebar();
    }


    function initializeNavigation() {
        document.querySelectorAll("[data-section]").forEach(link => {
            link.addEventListener("click", () => {
                switchSection(link.dataset.section);
            });
        });

        switchSection("overview");
    }


    /* =====================================
       MOBILE SIDEBAR
    ===================================== */

    function openSidebar() {
        sidebar?.classList.add("open");
        overlay?.classList.add("active");
    }


    function closeSidebar() {
        sidebar?.classList.remove("open");
        overlay?.classList.remove("active");
    }


    function initializeSidebar() {
        $("sidebarToggle")?.addEventListener(
            "click",
            openSidebar
        );

        $("sidebarClose")?.addEventListener(
            "click",
            closeSidebar
        );

        overlay?.addEventListener(
            "click",
            closeSidebar
        );
    }


    /* =====================================
       THEME MANAGEMENT
    ===================================== */

    function initializeTheme() {
        const savedTheme = localStorage.getItem("lifetrack-admin-theme");

        if (savedTheme === "dark") {
            document.body.classList.add("dark-mode");
        }

        $("adminThemeToggle")?.addEventListener("click", () => {
            document.body.classList.toggle("dark-mode");

            const theme = document.body.classList.contains("dark-mode")
                ? "dark"
                : "light";

            localStorage.setItem("lifetrack-admin-theme", theme);
        });
    }


    /* =====================================
       LOGOUT
    ===================================== */

    function initializeLogout() {
        $("adminLogout")?.addEventListener("click", async () => {
            const confirmed = window.confirm(
                "Are you sure you want to sign out?"
            );

            if (!confirmed) {
                return;
            }

            const { error } = await supabaseClient.auth.signOut();

            if (error) {
                showToast("Unable to sign out. Try again.", "error");
                return;
            }

            window.location.replace("auth.html");
        });
    }


    /* =====================================
       AUTH SESSION MONITOR
    ===================================== */

    function monitorSession() {
        supabaseClient.auth.onAuthStateChange((event, session) => {
            if (
                event === "SIGNED_OUT" ||
                !session
            ) {
                window.location.replace("auth.html");
            }
        });
    }


    /* =====================================
       INITIALIZE ADMIN
    ===================================== */

    async function initializeAdmin() {
        showLoader();

        try {
            const authorized = await verifyAdmin();

            if (!authorized) {
                return;
            }

            displayAdminIdentity();

            initializeNavigation();
            initializeSidebar();
            initializeTheme();
            initializeLogout();

            monitorSession();

            hideLoader();

        } catch (error) {
            console.error("Admin initialization failed:", error);

            window.location.replace("auth.html");
        }
    }


    /* =====================================
       START APPLICATION
    ===================================== */

    document.addEventListener(
        "DOMContentLoaded",
        initializeAdmin
    );

})();
