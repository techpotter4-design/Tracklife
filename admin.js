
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

/* =========================================
   PART 2: DASHBOARD OVERVIEW
========================================= */

/* =====================================
   DASHBOARD STATE
===================================== */

const dashboardState = {
    payments: [],
    profiles: [],
    subscriptions: [],
    vouchers: []
};


/* =====================================
   FORMAT HELPERS
===================================== */

function formatCurrency(amount) {
    return new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);
}


function formatDate(dateValue) {
    if (!dateValue) {
        return "—";
    }

    return new Date(dateValue).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}


function setText(id, value) {
    const element = $(id);

    if (element) {
        element.textContent = value;
    }
}


/* =====================================
   LOAD PAYMENT STATISTICS
===================================== */

async function loadPaymentStatistics() {
    const { data, error } = await supabaseClient
        .from("payment_submissions")
        .select("id, requested_plan, amount_paid, status, created_at");

    if (error) {
        throw error;
    }

    dashboardState.payments = data || [];

    const payments = dashboardState.payments;

    const pending = payments.filter(payment =>
        payment.status === "pending"
    );

    const approved = payments.filter(payment =>
        payment.status === "approved"
    );

    const rejected = payments.filter(payment =>
        payment.status === "rejected"
    );

    const revenue = approved.reduce((total, payment) => {
        return total + (Number(payment.amount_paid) || 0);
    }, 0);

    setText("totalPayments", payments.length);
    setText("pendingPayments", pending.length);
    setText("approvedPayments", approved.length);
    setText("rejectedPayments", rejected.length);
    setText("approvedRevenue", formatCurrency(revenue));

    setText("pendingPaymentCount", pending.length);
}


/* =====================================
   LOAD CUSTOMER STATISTICS
===================================== */

async function loadCustomerStatistics() {
    const { data, error } = await supabaseClient
        .from("profiles")
        .select("id, username, email, created_at");

    if (error) {
        throw error;
    }

    dashboardState.profiles = data || [];

    setText("totalCustomers", dashboardState.profiles.length);
}


/* =====================================
   LOAD SUBSCRIPTION STATISTICS
===================================== */

async function loadSubscriptionStatistics() {
    /*
       Subscription table columns have not yet
       been verified. Do not guess their names.

       We will connect this section after checking
       the actual Supabase subscriptions schema.
    */

    setText("activeSubscriptions", "—");
}


/* =====================================
   LOAD VOUCHER STATISTICS
===================================== */

async function loadVoucherStatistics() {
    const { data, error } = await supabaseClient
        .from("vouchers")
        .select("id, is_active, expires_at, used_count");

    if (error) {
        throw error;
    }

    dashboardState.vouchers = data || [];

    const now = new Date();

    const active = dashboardState.vouchers.filter(voucher => {
        const notExpired =
            !voucher.expires_at ||
            new Date(voucher.expires_at) > now;

        return voucher.is_active && notExpired;
    });

    const expired = dashboardState.vouchers.filter(voucher => {
        return voucher.expires_at &&
            new Date(voucher.expires_at) <= now;
    });

    const redeemed = dashboardState.vouchers.reduce((total, voucher) => {
        return total + (Number(voucher.used_count) || 0);
    }, 0);

    setText("totalVouchers", dashboardState.vouchers.length);
    setText("activeVouchers", active.length);
    setText("expiredVouchers", expired.length);
    setText("redeemedVouchers", redeemed);

    setText("vouchersRedeemed", redeemed);
}


/* =====================================
   RECENT PAYMENT ACTIVITY
===================================== */

function renderRecentPayments() {
    const tableBody = $("recentActivityBody");

    if (!tableBody) {
        return;
    }

    const recentPayments = [...dashboardState.payments]
        .sort((a, b) => {
            return new Date(b.created_at) - new Date(a.created_at);
        })
        .slice(0, 6);

    if (recentPayments.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5">No payment activity available.</td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = recentPayments.map(payment => {
        const plan = escapeHTML(payment.requested_plan || "Unknown");
        const status = escapeHTML(payment.status || "unknown");

        return `
            <tr>
                <td>${plan}</td>
                <td>${formatCurrency(payment.amount_paid)}</td>
                <td>
                    <span class="status-badge ${status}">
                        ${status}
                    </span>
                </td>
                <td>${formatDate(payment.created_at)}</td>
            </tr>
        `;
    }).join("");
}


/* =====================================
   HTML ESCAPING
===================================== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}


/* =====================================
   LOAD ALL OVERVIEW DATA
===================================== */

async function loadDashboardOverview() {
    try {
        await Promise.all([
            loadPaymentStatistics(),
            loadCustomerStatistics(),
            loadVoucherStatistics(),
            loadSubscriptionStatistics()
        ]);

        renderRecentPayments();

    } catch (error) {
        console.error("Dashboard loading error:", error);

        showToast(
            "Some dashboard information could not be loaded.",
            "error"
        );
    }
}


/* =====================================
   REFRESH DASHBOARD
===================================== */

function initializeDashboardRefresh() {
    $("refreshDashboard")?.addEventListener("click", async () => {
        const button = $("refreshDashboard");

        if (button) {
            button.disabled = true;
        }

        await loadDashboardOverview();

        if (button) {
            button.disabled = false;
        }

        showToast("Dashboard refreshed.", "success");
    });
}


/* =====================================
   INITIAL DASHBOARD LOAD
===================================== */

const originalInitializeAdmin = initializeAdmin;

initializeAdmin = async function() {
    await originalInitializeAdmin();

    if (currentAdmin) {
        initializeDashboardRefresh();
        await loadDashboardOverview();
    }
};


})();
