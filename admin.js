
/* =========================================================
   LIFETRACK ADMIN DASHBOARD
   PART 1: INITIALIZATION, SECURITY AND DATA
   Potter Tech Creation | 2026
========================================================= */

(function () {
    "use strict";

    /* =====================================================
       1. SUPABASE CONFIGURATION
    ===================================================== */

    const SUPABASE_URL =
        "https://kbehyxxpikalahqfrawr.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";

    const RECEIPT_BUCKET = "Payment-receipts";

    const PLAN_PRICES = {
        standard: 350,
        advanced: 700,
        pro: 1500
    };

    const PLAN_NAMES = {
        standard: "Standard",
        advanced: "Advanced",
        pro: "Pro"
    };

    /* =====================================================
       2. APPLICATION STATE
    ===================================================== */

    const state = {
        supabase: null,
        user: null,
        payments: [],
        profiles: [],
        subscriptions: [],
        vouchers: [],
        redemptions: [],
        notifications: [],
        auditLogs: [],
        notificationRecipients: [],
        busy: false,
        currentView: "overview"
    };

    const $ = id => document.getElementById(id);

    /* =====================================================
       3. SHARED AUTHENTICATION STORAGE

       Uses the same local/session storage strategy
       as the LifeTrack authentication page.
    ===================================================== */

    const authStorage = {
        getItem(key) {
            return (
                localStorage.getItem(key) ||
                sessionStorage.getItem(key)
            );
        },

        setItem(key, value) {
            if (localStorage.getItem(key) !== null) {
                localStorage.setItem(key, value);
                sessionStorage.removeItem(key);
            } else {
                sessionStorage.setItem(key, value);
                localStorage.removeItem(key);
            }
        },

        removeItem(key) {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
        }
    };

    /* =====================================================
       4. COMMON HELPERS
    ===================================================== */

    function escapeHTML(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return new Intl.DateTimeFormat("en-KE", {
            dateStyle: "medium",
            timeStyle: "short"
        }).format(date);
    }

    function formatMoney(value, currency = "KES") {
        const amount = Number(value || 0);

        try {
            return new Intl.NumberFormat("en-KE", {
                style: "currency",
                currency: currency,
                maximumFractionDigits: 2
            }).format(amount);
        } catch (_) {
            return currency + " " + amount.toFixed(2);
        }
    }

    function showTableMessage(id, columns, message) {
        const table = $(id);

        if (!table) return;

        table.innerHTML = `
            <tr>
                <td colspan="${columns}" class="empty-state">
                    ${escapeHTML(message)}
                </td>
            </tr>
        `;
    }

    function showNotificationFeedback(message, type = "success") {
        const feedback = $("notificationFeedback");

        if (!feedback) return;

        feedback.textContent = message;
        feedback.className = "form-feedback " + type;
    }

    function getPlanName(plan) {
        return PLAN_NAMES[plan] || plan || "Unassigned";
    }

    function getStatusClass(status) {
        const allowed = [
            "pending",
            "approved",
            "rejected",
            "active",
            "unused",
            "redeemed",
            "revoked"
        ];

        return allowed.includes(status)
            ? status
            : "pending";
    }

    function statusBadge(status) {
        const safeStatus = escapeHTML(status || "unknown");

        return `
            <span class="status ${getStatusClass(status)}">
                ${safeStatus}
            </span>
        `;
    }

    function showLoaderMessage(message) {
        const loader = $("adminLoader");

        if (!loader) return;

        const paragraph = loader.querySelector("p");

        if (paragraph) {
            paragraph.textContent = message;
        }
    }

    /* =====================================================
       5. INITIALIZE SUPABASE
    ===================================================== */

    function createSupabaseClient() {
        if (
            !window.supabase ||
            typeof window.supabase.createClient !== "function"
        ) {
            throw new Error(
                "Supabase could not load. Check your internet connection."
            );
        }

        state.supabase = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_KEY,
            {
                auth: {
                    storage: authStorage,
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: true,
                    flowType: "pkce"
                }
            }
        );
    }

    /* =====================================================
       6. VERIFY ADMINISTRATOR ACCESS

       Security is checked by Supabase using the
       lifetrack_admins table and is_lifetrack_admin().
       The email address alone is never trusted.
    ===================================================== */

    async function verifyAdministrator() {
        createSupabaseClient();

        const {
            data: sessionData,
            error: sessionError
        } = await state.supabase.auth.getSession();

        if (sessionError) {
            throw sessionError;
        }

        if (!sessionData.session) {
            window.location.replace("auth.html");
            return false;
        }

        const {
            data: userData,
            error: userError
        } = await state.supabase.auth.getUser();

        if (userError || !userData.user) {
            window.location.replace("auth.html");
            return false;
        }

        state.user = userData.user;

        const {
            data: isAdmin,
            error: adminError
        } = await state.supabase.rpc(
            "is_lifetrack_admin"
        );

        if (adminError) {
            throw adminError;
        }

        if (isAdmin !== true) {
            window.location.replace("pay.html");
            return false;
        }

        $("adminEmail").textContent =
            state.user.email || "Administrator";

        $("adminName").textContent =
            state.user.user_metadata?.username ||
            "Administrator";

        $("adminAvatar").textContent =
            (state.user.email || "A")
                .charAt(0)
                .toUpperCase();

        $("settingsAdminEmail").textContent =
            state.user.email || "Administrator";

        $("adminApp").hidden = false;
        $("adminLoader").hidden = true;

        return true;
    }

    /* =====================================================
       7. NAVIGATION
    ===================================================== */

    function closeMobileSidebar() {
        $("adminSidebar").classList.remove("open");
        $("sidebarOverlay").classList.remove("active");
    }

    function openMobileSidebar() {
        $("adminSidebar").classList.add("open");
        $("sidebarOverlay").classList.add("active");
    }

    function showView(viewName) {
        const view = $("view-" + viewName);

        if (!view) return;

        state.currentView = viewName;

        document.querySelectorAll(".admin-view").forEach(section => {
            section.classList.remove("active");
        });

        view.classList.add("active");

        document.querySelectorAll(".nav-item[data-view]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.view === viewName
            );
        });

        const titles = {
            overview: "Overview",
            payments: "Payments",
            vouchers: "Voucher Centre",
            customers: "Customers",
            notifications: "Notifications",
            history: "Activity History",
            settings: "Settings"
        };

        $("pageTitle").textContent =
            titles[viewName] || "Administration";

        closeMobileSidebar();
    }

    function initializeNavigation() {
        document.querySelectorAll(".nav-item[data-view]").forEach(button => {
            button.addEventListener("click", () => {
                showView(button.dataset.view);
            });
        });

        document.querySelectorAll("[data-open-view]").forEach(button => {
            button.addEventListener("click", () => {
                showView(button.dataset.openView);
            });
        });

        $("mobileMenuButton").addEventListener(
            "click",
            openMobileSidebar
        );

        $("sidebarOverlay").addEventListener(
            "click",
            closeMobileSidebar
        );
    }

    /* =====================================================
       8. LOAD DATABASE TABLES
    ===================================================== */

    async function safeQuery(queryFunction, label) {
        try {
            const { data, error } = await queryFunction();

            if (error) {
                throw error;
            }

            return data || [];

        } catch (error) {
            console.error(
                "LifeTrack admin data error:",
                label,
                error
            );

            return [];
        }
    }

    async function loadAllData() {
        if (!state.supabase) return;

        const db = state.supabase;

        const results = await Promise.all([
            safeQuery(
                () => db.from("profiles")
                    .select("*")
                    .order("created_at", { ascending: false }),
                "profiles"
            ),

            safeQuery(
                () => db.from("subscriptions")
                    .select("*")
                    .order("created_at", { ascending: false }),
                "subscriptions"
            ),

            safeQuery(
                () => db.from("payment_submissions")
                    .select("*")
                    .order("created_at", { ascending: false }),
                "payment submissions"
            ),

            safeQuery(
                () => db.from("vouchers")
                    .select("*")
                    .order("created_at", { ascending: false }),
                "vouchers"
            ),

            safeQuery(
                () => db.from("voucher_redemptions")
                    .select("*")
                    .order("redeemed_at", { ascending: false }),
                "voucher redemptions"
            ),

            safeQuery(
                () => db.rpc("admin_get_notifications"),
                "notifications"
            ),

            safeQuery(
                () => db.rpc("admin_get_audit_logs"),
                "audit logs"
            ),

            safeQuery(
                () => db.from("notification_recipients")
                    .select("notification_id,user_id"),
                "notification recipients"
            )
        ]);

        state.profiles = results[0];
        state.subscriptions = results[1];
        state.payments = results[2];
        state.vouchers = results[3];
        state.redemptions = results[4];
        state.notifications = results[5];
        state.auditLogs = results[6];
        state.notificationRecipients = results[7];

        renderAllSections();
    }

    /* =====================================================
       9. REFRESH DASHBOARD
    ===================================================== */

    async function refreshDashboard() {
        const button = $("refreshButton");

        if (state.busy) return;

        state.busy = true;

        if (button) {
            button.disabled = true;
            button.innerHTML =
                '<i class="fa-solid fa-spinner fa-spin"></i>';
        }

        try {
            await loadAllData();
        } finally {
            state.busy = false;

            if (button) {
                button.disabled = false;
                button.innerHTML =
                    '<i class="fa-solid fa-rotate"></i>';
            }
        }
    }

    /* =====================================================
       10. RENDER ALL DASHBOARD SECTIONS

       The section functions are completed in Parts 2
       and 3 of this file.
    ===================================================== */

    function renderAllSections() {
        renderOverview();
        renderPayments();
        renderVouchers();
        renderCustomers();
        renderNotifications();
        renderHistory();
    }

    /* =====================================================
       END OF PART 1
       Paste Part 2 directly below this section.
    ===================================================== */
