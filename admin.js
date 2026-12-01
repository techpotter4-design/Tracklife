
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

    /* =====================================
   SHARED AUTH SESSION STORAGE
===================================== */

const sharedAuthStorage = {

    getItem(key) {
        return (
            localStorage.getItem(key) ??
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


const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            storage: sharedAuthStorage,
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            flowType: "pkce"
        }
    }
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

/* =========================================
   PART 3: PAYMENT MANAGEMENT
========================================= */

/* =====================================
   PAYMENT MANAGEMENT STATE
===================================== */

let selectedPayment = null;

let paymentFilters = {
    search: "",
    status: ""
};


/* =====================================
   LOAD PAYMENT RECORDS
===================================== */

async function loadPayments() {
    const tableBody = $("paymentsTableBody");

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7">Loading payments...</td>
            </tr>
        `;
    }

    const { data, error } = await supabaseClient
        .from("payment_submissions")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Payment loading error:", error);

        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7">Unable to load payments.</td>
                </tr>
            `;
        }

        showToast("Could not load payment records.", "error");
        return;
    }

    dashboardState.payments = data || [];

    renderPaymentsTable();
    updatePaymentCounters();
}


/* =====================================
   UPDATE PAYMENT COUNTERS
===================================== */

function updatePaymentCounters() {
    const payments = dashboardState.payments;

    const pending = payments.filter(
        payment => payment.status === "pending"
    ).length;

    const approved = payments.filter(
        payment => payment.status === "approved"
    ).length;

    const rejected = payments.filter(
        payment => payment.status === "rejected"
    ).length;

    setText("pendingPaymentCount", pending);
    setText("pendingPayments", pending);
    setText("approvedPayments", approved);
    setText("rejectedPayments", rejected);
}


/* =====================================
   FILTER PAYMENT RECORDS
===================================== */

function getFilteredPayments() {
    return dashboardState.payments.filter(payment => {
        const searchText = paymentFilters.search.toLowerCase();

        const matchesSearch =
            !searchText ||
            String(payment.customer_name || "")
                .toLowerCase()
                .includes(searchText) ||
            String(payment.customer_email || "")
                .toLowerCase()
                .includes(searchText) ||
            String(payment.transaction_reference || "")
                .toLowerCase()
                .includes(searchText);

        const matchesStatus =
            !paymentFilters.status ||
            payment.status === paymentFilters.status;

        return matchesSearch && matchesStatus;
    });
}


/* =====================================
   RENDER PAYMENT TABLE
===================================== */

function renderPaymentsTable() {
    const tableBody = $("paymentsTableBody");

    if (!tableBody) {
        return;
    }

    const payments = getFilteredPayments();

    if (payments.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7">No matching payment records.</td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = payments.map(payment => {
        const id = escapeHTML(payment.id);
        const name = escapeHTML(payment.customer_name || "Unknown");
        const email = escapeHTML(payment.customer_email || "—");
        const plan = escapeHTML(payment.requested_plan || "—");
        const method = escapeHTML(payment.payment_method || "—");
        const status = escapeHTML(payment.status || "unknown");

        return `
            <tr>
                <td>
                    <strong>${name}</strong>
                    <small>${email}</small>
                </td>

                <td>${plan}</td>

                <td>${method}</td>

                <td>${formatCurrency(payment.amount_paid)}</td>

                <td>
                    <span class="status-badge ${status}">
                        ${status}
                    </span>
                </td>

                <td>${formatDate(payment.created_at)}</td>

                <td>
                    <button
                        type="button"
                        class="admin-button secondary small"
                        data-review-payment="${id}"
                    >
                        Review
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}


/* =====================================
   PAYMENT SEARCH AND FILTERS
===================================== */

function initializePaymentFilters() {
    $("paymentSearch")?.addEventListener("input", event => {
        paymentFilters.search = event.target.value.trim();
        renderPaymentsTable();
    });

    $("paymentStatusFilter")?.addEventListener("change", event => {
        paymentFilters.status = event.target.value;
        renderPaymentsTable();
    });

    $("refreshPayments")?.addEventListener("click", loadPayments);

    $("paymentsTableBody")?.addEventListener("click", event => {
        const button = event.target.closest("[data-review-payment]");

        if (!button) {
            return;
        }

        openPaymentReview(button.dataset.reviewPayment);
    });
}


/* =====================================
   OPEN PAYMENT REVIEW
===================================== */

async function openPaymentReview(paymentId) {
    selectedPayment = dashboardState.payments.find(
        payment => payment.id === paymentId
    );

    if (!selectedPayment) {
        showToast("Payment record not found.", "error");
        return;
    }

    const modal = $("paymentReviewModal");
    const content = $("paymentReviewContent");

    if (!modal || !content) {
        return;
    }

    content.innerHTML = `
        <p>Loading payment details...</p>
    `;

    modal.hidden = false;

    const payment = selectedPayment;

    let receiptMarkup = `
        <p>Receipt not available.</p>
    `;

    if (payment.screenshot_path) {
        const { data, error } = await supabaseClient
            .storage
            .from("Payment-receipts")
            .createSignedUrl(payment.screenshot_path, 60);

        if (!error && data?.signedUrl) {
            const safeUrl = escapeHTML(data.signedUrl);

            receiptMarkup = `
                <a
                    href="${safeUrl}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="admin-button secondary"
                >
                    <i class="fas fa-file-image"></i>
                    Open Private Receipt
                </a>
            `;
        } else {
            receiptMarkup = `
                <p>Unable to access the private receipt.</p>
            `;
        }
    }

    content.innerHTML = `
        <div class="payment-review-details">

            <div class="security-detail">
                <span>Customer</span>
                <strong>${escapeHTML(payment.customer_name || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Email</span>
                <strong>${escapeHTML(payment.customer_email || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Phone</span>
                <strong>${escapeHTML(payment.customer_phone || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Country</span>
                <strong>${escapeHTML(payment.country || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Plan</span>
                <strong>${escapeHTML(payment.requested_plan || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Payment Method</span>
                <strong>${escapeHTML(payment.payment_method || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Transaction Reference</span>
                <strong>${escapeHTML(payment.transaction_reference || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Amount Paid</span>
                <strong>${escapeHTML(payment.currency || "KES")} ${escapeHTML(payment.amount_paid ?? "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Payer Phone</span>
                <strong>${escapeHTML(payment.payer_phone || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Sender Binance ID</span>
                <strong>${escapeHTML(payment.sender_binance_id || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Submission Date</span>
                <strong>${formatDate(payment.created_at)}</strong>
            </div>

            <div class="security-detail">
                <span>Customer Note</span>
                <strong>${escapeHTML(payment.note || "No note provided")}</strong>
            </div>

            <div class="security-detail">
                <span>Receipt</span>
                ${receiptMarkup}
            </div>

            <div class="security-detail">
                <span>Current Status</span>
                <strong>${escapeHTML(payment.status || "unknown")}</strong>
            </div>

        </div>
    `;

    const isPending = payment.status === "pending";

    if ($("approvePaymentButton")) {
        $("approvePaymentButton").disabled = !isPending;
    }

    if ($("rejectPaymentButton")) {
        $("rejectPaymentButton").disabled = !isPending;
    }
}


/* =====================================
   APPROVE PAYMENT
===================================== */

async function approveSelectedPayment() {
    if (!selectedPayment) {
        return;
    }

    if (selectedPayment.status !== "pending") {
        showToast("This payment has already been processed.", "error");
        return;
    }

    const confirmed = window.confirm(
        "Confirm that you have verified this payment. A plan-specific voucher will be generated."
    );

    if (!confirmed) {
        return;
    }

    const button = $("approvePaymentButton");

    if (button) {
        button.disabled = true;
        button.textContent = "Processing...";
    }

    try {
        /*
           This RPC must be created in Supabase before
           payment approval can work.

           It must verify admin authorization internally,
           lock the payment record, approve it, generate
           a voucher for the correct plan and write an
           audit record atomically.
        */

        const { data, error } = await supabaseClient.rpc(
            "admin_approve_payment",
            {
                p_payment_id: selectedPayment.id
            }
        );

        if (error) {
            throw error;
        }

        $("paymentReviewModal").hidden = true;

        selectedPayment = null;

        showToast(
            "Payment approved. Voucher generated.",
            "success"
        );

        await loadPayments();
        await loadDashboardOverview();

        if (data?.code) {
            window.alert(
                `Generated voucher: ${data.code}`
            );
        }

    } catch (error) {
        console.error("Payment approval error:", error);

        showToast(
            error.message || "Payment approval failed.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML = `
                <i class="fas fa-check"></i>
                Approve & Generate Voucher
            `;
        }
    }
}


/* =====================================
   REJECT PAYMENT
===================================== */

async function rejectSelectedPayment() {
    if (!selectedPayment) {
        return;
    }

    if (selectedPayment.status !== "pending") {
        showToast("This payment has already been processed.", "error");
        return;
    }

    const reason = window.prompt(
        "Enter the reason for rejecting this payment:"
    );

    if (reason === null) {
        return;
    }

    if (!reason.trim()) {
        showToast("A rejection reason is required.", "error");
        return;
    }

    const button = $("rejectPaymentButton");

    if (button) {
        button.disabled = true;
        button.textContent = "Processing...";
    }

    try {
        /*
           This secure RPC must be created in Supabase.
           It must verify admin authorization internally
           and record the rejection reason and audit log.
        */

        const { error } = await supabaseClient.rpc(
            "admin_reject_payment",
            {
                p_payment_id: selectedPayment.id,
                p_reason: reason.trim()
            }
        );

        if (error) {
            throw error;
        }

        $("paymentReviewModal").hidden = true;

        selectedPayment = null;

        showToast("Payment rejected.", "success");

        await loadPayments();
        await loadDashboardOverview();

    } catch (error) {
        console.error("Payment rejection error:", error);

        showToast(
            error.message || "Payment rejection failed.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML = `
                <i class="fas fa-times"></i>
                Reject Payment
            `;
        }
    }
}


/* =====================================
   PAYMENT REVIEW ACTIONS
===================================== */

function initializePaymentActions() {
    initializePaymentFilters();

    $("approvePaymentButton")?.addEventListener(
        "click",
        approveSelectedPayment
    );

    $("rejectPaymentButton")?.addEventListener(
        "click",
        rejectSelectedPayment
    );

    document.querySelectorAll("[data-close-modal]").forEach(button => {
        button.addEventListener("click", () => {
            const modalId = button.dataset.closeModal;

            if ($(modalId)) {
                $(modalId).hidden = true;
            }

            selectedPayment = null;
        });
    });
}


/* =====================================
   LOAD PAYMENT SECTION ON NAVIGATION
===================================== */

const previousSwitchSection = switchSection;

switchSection = function(sectionName) {
    previousSwitchSection(sectionName);

    if (sectionName === "payments") {
        loadPayments();
    }
};


/* =====================================
   INITIALIZE PAYMENT MANAGEMENT
===================================== */

initializePaymentActions();

/* =========================================
   PART 4: CUSTOMER MANAGEMENT
========================================= */

/* =====================================
   CUSTOMER MANAGEMENT STATE
===================================== */

let customerFilters = {
    search: ""
};

let selectedCustomer = null;


/* =====================================
   LOAD CUSTOMERS
===================================== */

async function loadCustomers() {
    const tableBody = $("customersTableBody");

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5">Loading customers...</td>
            </tr>
        `;
    }

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("id, username, email, whatsapp, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Customer loading error:", error);

        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5">Unable to load customers.</td>
                </tr>
            `;
        }

        showToast("Could not load customers.", "error");
        return;
    }

    dashboardState.profiles = data || [];

    renderCustomersTable();

    setText("totalCustomers", dashboardState.profiles.length);
}


/* =====================================
   FILTER CUSTOMERS
===================================== */

function getFilteredCustomers() {
    const search = customerFilters.search.toLowerCase();

    return dashboardState.profiles.filter(customer => {
        if (!search) {
            return true;
        }

        return (
            String(customer.username || "")
                .toLowerCase()
                .includes(search) ||

            String(customer.email || "")
                .toLowerCase()
                .includes(search) ||

            String(customer.whatsapp || "")
                .toLowerCase()
                .includes(search)
        );
    });
}


/* =====================================
   RENDER CUSTOMERS
===================================== */

function renderCustomersTable() {
    const tableBody = $("customersTableBody");

    if (!tableBody) {
        return;
    }

    const customers = getFilteredCustomers();

    if (customers.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5">No matching customers found.</td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = customers.map(customer => {
        const id = escapeHTML(customer.id);

        return `
            <tr>
                <td>
                    <strong>
                        ${escapeHTML(customer.username || "Unnamed")}
                    </strong>
                </td>

                <td>${escapeHTML(customer.email || "—")}</td>

                <td>${escapeHTML(customer.whatsapp || "—")}</td>

                <td>${formatDate(customer.created_at)}</td>

                <td>
                    <button
                        type="button"
                        class="admin-button secondary small"
                        data-customer-id="${id}"
                    >
                        View Details
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}


/* =====================================
   CUSTOMER SEARCH
===================================== */

function initializeCustomerSearch() {
    $("customerSearch")?.addEventListener("input", event => {
        customerFilters.search = event.target.value.trim();

        renderCustomersTable();
    });

    $("refreshCustomers")?.addEventListener(
        "click",
        loadCustomers
    );

    $("customersTableBody")?.addEventListener("click", event => {
        const button = event.target.closest("[data-customer-id]");

        if (!button) {
            return;
        }

        openCustomerDetails(button.dataset.customerId);
    });
}


/* =====================================
   LOAD CUSTOMER DETAILS
===================================== */

async function openCustomerDetails(customerId) {
    selectedCustomer = dashboardState.profiles.find(
        customer => customer.id === customerId
    );

    if (!selectedCustomer) {
        showToast("Customer record not found.", "error");
        return;
    }

    const modal = $("customerModal");
    const content = $("customerDetailsContent");

    if (!modal || !content) {
        return;
    }

    modal.hidden = false;

    content.innerHTML = `
        <p>Loading customer information...</p>
    `;

    const customer = selectedCustomer;

    /*
       Payment records are selected by customer ID.
       RLS must grant the verified administrator
       access through a secure backend policy.
    */

    const { data: payments, error: paymentError } =
        await supabaseClient
            .from("payment_submissions")
            .select("requested_plan, amount_paid, currency, status, created_at")
            .eq("user_id", customer.id)
            .order("created_at", { ascending: false });

    if (paymentError) {
        console.error("Customer payment history error:", paymentError);
    }

    const paymentHistory = payments || [];

    const paymentMarkup = paymentHistory.length
        ? paymentHistory.map(payment => `
            <tr>
                <td>${escapeHTML(payment.requested_plan || "—")}</td>
                <td>
                    ${escapeHTML(payment.currency || "KES")}
                    ${escapeHTML(payment.amount_paid ?? "—")}
                </td>
                <td>${escapeHTML(payment.status || "—")}</td>
                <td>${formatDate(payment.created_at)}</td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="4">No payment history available.</td>
            </tr>
        `;

    content.innerHTML = `
        <div class="customer-detail-profile">

            <h3>${escapeHTML(customer.username || "Unnamed Customer")}</h3>

            <div class="security-detail">
                <span>Customer ID</span>
                <strong>${escapeHTML(customer.id)}</strong>
            </div>

            <div class="security-detail">
                <span>Email</span>
                <strong>${escapeHTML(customer.email || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>WhatsApp</span>
                <strong>${escapeHTML(customer.whatsapp || "—")}</strong>
            </div>

            <div class="security-detail">
                <span>Registration Date</span>
                <strong>${formatDate(customer.created_at)}</strong>
            </div>

        </div>

        <div class="customer-payment-history">

            <h3>Payment History</h3>

            <div class="table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th>Plan</th>
                            <th>Amount</th>
                            <th>Status</th>
                            <th>Date</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${paymentMarkup}
                    </tbody>
                </table>
            </div>

        </div>
    `;
}


/* =====================================
   CUSTOMER NAVIGATION
===================================== */

const previousSwitchSectionCustomers = switchSection;

switchSection = function(sectionName) {
    previousSwitchSectionCustomers(sectionName);

    if (sectionName === "customers") {
        loadCustomers();
    }
};


/* =====================================
   INITIALIZE CUSTOMER MANAGEMENT
===================================== */

function initializeCustomerManagement() {
    initializeCustomerSearch();
}

initializeCustomerManagement();


/* =========================================
   PART 5: VOUCHER MANAGEMENT
========================================= */

/* =====================================
   VOUCHER STATE
===================================== */

let voucherFilters = {
    search: "",
    plan: "",
    status: ""
};


/* =====================================
   GENERATE RANDOM VOUCHER CODE
===================================== */

function generateVoucherCode() {
    const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    const randomValues = new Uint32Array(16);

    window.crypto.getRandomValues(randomValues);

    let code = "LIFE-";

    randomValues.forEach((value, index) => {
        code += characters[value % characters.length];

        if (index === 3 || index === 7 || index === 11) {
            code += "-";
        }
    });

    return code;
}


/* =====================================
   LOAD VOUCHERS
===================================== */

async function loadVouchers() {
    const tableBody = $("vouchersTableBody");

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6">Loading vouchers...</td>
            </tr>
        `;
    }

    const { data, error } = await supabaseClient
        .from("vouchers")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Voucher loading error:", error);

        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6">Unable to load vouchers.</td>
                </tr>
            `;
        }

        showToast("Could not load vouchers.", "error");
        return;
    }

    dashboardState.vouchers = data || [];

    renderVouchersTable();
    updateVoucherStatistics();
}


/* =====================================
   UPDATE VOUCHER STATISTICS
===================================== */

function updateVoucherStatistics() {
    const vouchers = dashboardState.vouchers;
    const now = new Date();

    const active = vouchers.filter(voucher => {
        const notExpired =
            !voucher.expires_at ||
            new Date(voucher.expires_at) > now;

        return voucher.is_active && notExpired;
    });

    const expired = vouchers.filter(voucher => {
        return voucher.expires_at &&
            new Date(voucher.expires_at) <= now;
    });

    const redeemed = vouchers.reduce((total, voucher) => {
        return total + (Number(voucher.used_count) || 0);
    }, 0);

    setText("totalVouchers", vouchers.length);
    setText("activeVouchers", active.length);
    setText("expiredVouchers", expired.length);
    setText("redeemedVouchers", redeemed);
    setText("vouchersRedeemed", redeemed);
}


/* =====================================
   VOUCHER FILTERING
===================================== */

function getFilteredVouchers() {
    const now = new Date();

    return dashboardState.vouchers.filter(voucher => {
        const code = String(voucher.code || "").toLowerCase();

        const matchesSearch =
            !voucherFilters.search ||
            code.includes(voucherFilters.search.toLowerCase());

        const matchesPlan =
            !voucherFilters.plan ||
            voucher.plan === voucherFilters.plan;

        let status = "active";

        if (!voucher.is_active) {
            status = "inactive";
        } else if (
            voucher.expires_at &&
            new Date(voucher.expires_at) <= now
        ) {
            status = "expired";
        }

        const matchesStatus =
            !voucherFilters.status ||
            status === voucherFilters.status;

        return matchesSearch && matchesPlan && matchesStatus;
    });
}


/* =====================================
   RENDER VOUCHER TABLE
===================================== */

function renderVouchersTable() {
    const tableBody = $("vouchersTableBody");

    if (!tableBody) {
        return;
    }

    const vouchers = getFilteredVouchers();

    if (vouchers.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6">No matching vouchers found.</td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = vouchers.map(voucher => {
        const now = new Date();

        let status = "active";

        if (!voucher.is_active) {
            status = "inactive";
        } else if (
            voucher.expires_at &&
            new Date(voucher.expires_at) <= now
        ) {
            status = "expired";
        }

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(voucher.code || "—")}</strong>
                </td>

                <td>${escapeHTML(voucher.plan || "—")}</td>

                <td>
                    ${Number(voucher.used_count) || 0}
                    /
                    ${voucher.max_uses ?? "Unlimited"}
                </td>

                <td>${formatDate(voucher.expires_at)}</td>

                <td>
                    <span class="status-badge ${status}">
                        ${status}
                    </span>
                </td>

                <td>
                    ${
                        voucher.is_active
                            ? `
                                <button
                                    type="button"
                                    class="admin-button danger small"
                                    data-deactivate-voucher="${escapeHTML(voucher.id)}"
                                >
                                    Deactivate
                                </button>
                            `
                            : "—"
                    }
                </td>
            </tr>
        `;
    }).join("");
}


/* =====================================
   CREATE VOUCHER
===================================== */

async function createVoucher(event) {
    event.preventDefault();

    const plan = $("voucherPlan")?.value;
    const expiry = $("voucherExpiry")?.value;
    const maxUses = Number($("voucherMaxUses")?.value);

    if (!["standard", "advanced", "pro"].includes(plan)) {
        showToast("Select a valid subscription plan.", "error");
        return;
    }

    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000) {
        showToast("Maximum uses must be between 1 and 1000.", "error");
        return;
    }

    let expiryDate = null;

    if (expiry) {
        expiryDate = new Date(`${expiry}T23:59:59`);

        if (Number.isNaN(expiryDate.getTime()) || expiryDate <= new Date()) {
            showToast("Choose a future expiration date.", "error");
            return;
        }
    }

    const button = $("voucherForm")?.querySelector(
        'button[type="submit"]'
    );

    if (button) {
        button.disabled = true;
        button.textContent = "Creating...";
    }

    try {
        /*
           Secure RPC required:
           admin_create_voucher

           The backend must:
           - Verify is_lifetrack_admin()
           - Generate the voucher code securely
           - Validate plan and expiry
           - Insert the voucher
           - Record an audit event

           This browser-generated code is not trusted
           for authorization or security.
        */

        const { data, error } = await supabaseClient.rpc(
            "admin_create_voucher",
            {
                p_plan: plan,
                p_expires_at: expiryDate
                    ? expiryDate.toISOString()
                    : null,
                p_max_uses: maxUses
            }
        );

        if (error) {
            throw error;
        }

        const voucher = Array.isArray(data) ? data[0] : data;

        if (!voucher?.code) {
            throw new Error("The server did not return a voucher code.");
        }

        setText("generatedVoucherCode", voucher.code);

        if ($("voucherResult")) {
            $("voucherResult").hidden = false;
        }

        showToast("Voucher created successfully.", "success");

        await loadVouchers();

    } catch (error) {
        console.error("Voucher creation error:", error);

        showToast(
            error.message || "Unable to create voucher.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML = `
                <i class="fas fa-ticket-alt"></i>
                Generate Voucher
            `;
        }
    }
}


/* =====================================
   DEACTIVATE VOUCHER
===================================== */

async function deactivateVoucher(voucherId) {
    const confirmed = window.confirm(
        "Are you sure you want to deactivate this voucher?"
    );

    if (!confirmed) {
        return;
    }

    try {
        /*
           Secure RPC required:
           admin_deactivate_voucher

           It must verify administrator authorization
           and record the action in the audit log.
        */

        const { error } = await supabaseClient.rpc(
            "admin_deactivate_voucher",
            {
                p_voucher_id: voucherId
            }
        );

        if (error) {
            throw error;
        }

        showToast("Voucher deactivated.", "success");

        await loadVouchers();

    } catch (error) {
        console.error("Voucher deactivation error:", error);

        showToast(
            error.message || "Unable to deactivate voucher.",
            "error"
        );
    }
}


/* =====================================
   VOUCHER SEARCH AND FILTERS
===================================== */

function initializeVoucherFilters() {
    $("voucherSearch")?.addEventListener("input", event => {
        voucherFilters.search = event.target.value.trim();
        renderVouchersTable();
    });

    $("voucherPlanFilter")?.addEventListener("change", event => {
        voucherFilters.plan = event.target.value;
        renderVouchersTable();
    });

    $("voucherStatusFilter")?.addEventListener("change", event => {
        voucherFilters.status = event.target.value;
        renderVouchersTable();
    });

    $("refreshVouchers")?.addEventListener("click", loadVouchers);

    $("vouchersTableBody")?.addEventListener("click", event => {
        const button = event.target.closest(
            "[data-deactivate-voucher]"
        );

        if (!button) {
            return;
        }

        deactivateVoucher(button.dataset.deactivateVoucher);
    });
}


/* =====================================
   VOUCHER MODAL
===================================== */

function initializeVoucherModal() {
    $("openVoucherCreator")?.addEventListener("click", () => {
        if ($("voucherResult")) {
            $("voucherResult").hidden = true;
        }

        $("voucherModal").hidden = false;
    });

    $("voucherForm")?.addEventListener("submit", createVoucher);

    $("copyVoucherCode")?.addEventListener("click", async () => {
        const code = $("generatedVoucherCode")?.textContent;

        if (!code) {
            return;
        }

        try {
            await navigator.clipboard.writeText(code);

            showToast("Voucher code copied.", "success");

        } catch {
            showToast("Could not copy voucher code.", "error");
        }
    });
}


/* =====================================
   VOUCHER SECTION NAVIGATION
===================================== */

const previousSwitchSectionVouchers = switchSection;

switchSection = function(sectionName) {
    previousSwitchSectionVouchers(sectionName);

    if (sectionName === "vouchers") {
        loadVouchers();
    }
};


/* =====================================
   INITIALIZE VOUCHER MANAGEMENT
===================================== */

function initializeVoucherManagement() {
    initializeVoucherFilters();
    initializeVoucherModal();
}

initializeVoucherManagement();

/* =========================================
   PART 6: NOTIFICATIONS, AUDIT AND SETTINGS
========================================= */

/* =====================================
   NOTIFICATION STATE
===================================== */

let notificationHistory = [];

let notificationFilter = "all";


/* =====================================
   NOTIFICATION MESSAGE FEEDBACK
===================================== */

function showNotificationMessage(message, type = "info") {
    const element = $("notificationMessageBox");

    if (!element) {
        showToast(message, type);
        return;
    }

    element.textContent = message;
    element.className = `form-message ${type}`;
}


/* =====================================
   NOTIFICATION CHARACTER COUNT
===================================== */

function initializeNotificationCounter() {
    $("notificationMessage")?.addEventListener("input", event => {
        const count = event.target.value.length;

        setText(
            "notificationCharacterCount",
            `${count} / 1000 characters`
        );
    });
}


/* =====================================
   NOTIFICATION AUDIENCE
===================================== */

function initializeNotificationAudience() {
    $("notificationAudience")?.addEventListener("change", event => {
        const individual =
            event.target.value === "individual";

        if ($("individualCustomerGroup")) {
            $("individualCustomerGroup").hidden = !individual;
        }

        if (individual) {
            loadNotificationCustomers();
        }
    });
}


/* =====================================
   LOAD CUSTOMERS FOR NOTIFICATIONS
===================================== */

async function loadNotificationCustomers() {
    const select = $("notificationCustomer");

    if (!select) {
        return;
    }

    select.innerHTML = `
        <option value="">Loading customers...</option>
    `;

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("id, username, email")
        .order("username", { ascending: true });

    if (error) {
        console.error("Notification customer loading error:", error);

        select.innerHTML = `
            <option value="">Unable to load customers</option>
        `;

        return;
    }

    select.innerHTML = `
        <option value="">Select a customer</option>
        ${(data || []).map(customer => `
            <option value="${escapeHTML(customer.id)}">
                ${escapeHTML(customer.username || customer.email || "Customer")}
                — ${escapeHTML(customer.email || "")}
            </option>
        `).join("")}
    `;
}


/* =====================================
   COLLECT NOTIFICATION FORM DATA
===================================== */

function getNotificationFormData() {
    const title = $("notificationTitle")?.value.trim();
    const category = $("notificationCategory")?.value;
    const message = $("notificationMessage")?.value.trim();
    const audience = $("notificationAudience")?.value;
    const customerId = $("notificationCustomer")?.value || null;
    const urgent = $("notificationUrgent")?.checked || false;

    if (!title || !message) {
        throw new Error("Enter a notification title and message.");
    }

    if (title.length > 100 || message.length > 1000) {
        throw new Error("The notification exceeds the allowed length.");
    }

    const allowedCategories = [
        "general",
        "payment",
        "subscription",
        "maintenance",
        "security"
    ];

    const allowedAudiences = [
        "all",
        "standard",
        "advanced",
        "pro",
        "individual"
    ];

    if (!allowedCategories.includes(category)) {
        throw new Error("Select a valid notification category.");
    }

    if (!allowedAudiences.includes(audience)) {
        throw new Error("Select a valid notification audience.");
    }

    if (audience === "individual" && !customerId) {
        throw new Error("Select the customer who should receive this notification.");
    }

    return {
        p_title: title,
        p_category: category,
        p_message: message,
        p_audience: audience,
        p_customer_id: audience === "individual" ? customerId : null,
        p_is_urgent: urgent
    };
}


/* =====================================
   SAVE NOTIFICATION DRAFT
===================================== */

async function saveNotificationDraft() {
    try {
        const notification = getNotificationFormData();

        const { error } = await supabaseClient.rpc(
            "admin_save_notification_draft",
            notification
        );

        if (error) {
            throw error;
        }

        showNotificationMessage(
            "Draft saved successfully.",
            "success"
        );

        await loadNotificationHistory();

    } catch (error) {
        console.error("Notification draft error:", error);

        showNotificationMessage(
            error.message || "Unable to save draft.",
            "error"
        );
    }
}


/* =====================================
   SEND NOTIFICATION
===================================== */

async function sendNotification(event) {
    event.preventDefault();

    const confirmed = window.confirm(
        "Send this notification to the selected audience?"
    );

    if (!confirmed) {
        return;
    }

    const button = $("sendNotification");

    try {
        const notification = getNotificationFormData();

        if (button) {
            button.disabled = true;
            button.textContent = "Sending...";
        }

        /*
           This RPC must be created before sending works.

           It must:
           - Verify administrator privileges.
           - Validate the notification and audience.
           - Resolve eligible recipients securely.
           - Create notification records.
           - Record the administrator and timestamp.
           - Return the actual recipient count.

           It must not claim email or SMS delivery unless
           a delivery provider confirms that separately.
        */

        const { data, error } = await supabaseClient.rpc(
            "admin_send_notification",
            notification
        );

        if (error) {
            throw error;
        }

        const result = Array.isArray(data) ? data[0] : data;

        const recipientCount =
            Number(result?.recipient_count ?? 0);

        showNotificationMessage(
            `Notification created for ${recipientCount} recipient(s).`,
            "success"
        );

        $("notificationForm")?.reset();

        setText("notificationCharacterCount", "0 / 1000 characters");

        if ($("individualCustomerGroup")) {
            $("individualCustomerGroup").hidden = true;
        }

        await loadNotificationHistory();

    } catch (error) {
        console.error("Notification sending error:", error);

        showNotificationMessage(
            error.message || "Unable to create notification.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML = `
                <i class="fas fa-paper-plane"></i>
                Send Notification
            `;
        }
    }
}


/* =====================================
   LOAD NOTIFICATION HISTORY
===================================== */

async function loadNotificationHistory() {
    const list = $("notificationHistoryList");

    if (list) {
        list.innerHTML = "<p>Loading notification history...</p>";
    }

    /*
       This RPC must return only notification records
       the verified administrator is authorized to view.
    */

    const { data, error } = await supabaseClient.rpc(
        "admin_get_notifications"
    );

    if (error) {
        console.error("Notification history error:", error);

        if (list) {
            list.innerHTML = `
                <p>Notification history is not connected yet.</p>
            `;
        }

        return;
    }

    notificationHistory = data || [];

    renderNotificationHistory();
}


/* =====================================
   RENDER NOTIFICATION HISTORY
===================================== */

function renderNotificationHistory() {
    const list = $("notificationHistoryList");

    if (!list) {
        return;
    }

    let records = notificationHistory;

    if (notificationFilter !== "all") {
        records = records.filter(item => {
            return item.status === notificationFilter;
        });
    }

    if (records.length === 0) {
        list.innerHTML = "<p>No notifications available.</p>";
        return;
    }

    list.innerHTML = records.map(item => `
        <article class="notification-history-item">

            <div class="notification-history-heading">
                <strong>${escapeHTML(item.title || "Untitled")}</strong>

                <span class="status-badge ${escapeHTML(item.status || "draft")}">
                    ${escapeHTML(item.status || "draft")}
                </span>
            </div>

            <p>${escapeHTML(item.message || "")}</p>

            <small>
                ${escapeHTML(item.category || "general")}
                ·
                ${formatDate(item.created_at)}
            </small>

        </article>
    `).join("");
}


/* =====================================
   NOTIFICATION FILTER
===================================== */

function initializeNotificationFilter() {
    $("notificationHistoryFilter")?.addEventListener("change", event => {
        notificationFilter = event.target.value;

        renderNotificationHistory();
    });
}


/* =====================================
   NOTIFICATION INITIALIZATION
===================================== */

function initializeNotifications() {
    initializeNotificationCounter();
    initializeNotificationAudience();
    initializeNotificationFilter();

    $("saveNotificationDraft")?.addEventListener(
        "click",
        saveNotificationDraft
    );

    $("notificationForm")?.addEventListener(
        "submit",
        sendNotification
    );
}


/* =====================================
   AUDIT LOGS
===================================== */

async function loadAuditLogs() {
    const tableBody = $("auditLogBody");

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">Loading audit logs...</td>
            </tr>
        `;
    }

    /*
       The backend function must enforce admin access.
       Do not expose audit logs through unrestricted
       direct table access.
    */

    const { data, error } = await supabaseClient.rpc(
        "admin_get_audit_logs"
    );

    if (error) {
        console.error("Audit log error:", error);

        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4">Audit log backend is not connected.</td>
                </tr>
            `;
        }

        return;
    }

    if (!tableBody) {
        return;
    }

    if (!data || data.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">No audit records available.</td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = data.map(record => `
        <tr>
            <td>${escapeHTML(record.action || "—")}</td>
            <td>${escapeHTML(record.admin_email || "—")}</td>
            <td>${escapeHTML(record.details || "—")}</td>
            <td>${formatDate(record.created_at)}</td>
        </tr>
    `).join("");
}


/* =====================================
   PAYMENT SETTINGS
===================================== */

async function loadPaymentSettings() {
    /*
       Payment settings must be stored in a protected
       backend table and accessed through an admin-only
       RPC. The table and RPC are not created yet.
    */

    const { data, error } = await supabaseClient.rpc(
        "admin_get_payment_settings"
    );

    if (error) {
        console.warn("Payment settings are not connected:", error.message);
        return;
    }

    if (!data) {
        return;
    }

    const settings = Array.isArray(data) ? data[0] : data;

    if ($("airtelRecipientName")) {
        $("airtelRecipientName").value =
            settings.airtel_recipient_name || "";
    }

    if ($("airtelRecipientNumber")) {
        $("airtelRecipientNumber").value =
            settings.airtel_recipient_number || "";
    }

    if ($("binanceReceivingId")) {
        $("binanceReceivingId").value =
            settings.binance_receiving_id || "";
    }
}


/* =====================================
   SAVE PAYMENT SETTINGS
===================================== */

async function savePaymentSettings(event) {
    event.preventDefault();

    const airtelName = $("airtelRecipientName")?.value.trim() || "";
    const airtelNumber = $("airtelRecipientNumber")?.value.trim() || "";
    const binanceId = $("binanceReceivingId")?.value.trim() || "";

    if (!airtelName || !airtelNumber || !binanceId) {
        showToast(
            "Complete all payment receiving details.",
            "error"
        );

        return;
    }

    const button = $("paymentSettingsForm")?.querySelector(
        'button[type="submit"]'
    );

    try {
        if (button) {
            button.disabled = true;
            button.textContent = "Saving...";
        }

        const { error } = await supabaseClient.rpc(
            "admin_update_payment_settings",
            {
                p_airtel_recipient_name: airtelName,
                p_airtel_recipient_number: airtelNumber,
                p_binance_receiving_id: binanceId
            }
        );

        if (error) {
            throw error;
        }

        showToast("Payment settings saved.", "success");

    } catch (error) {
        console.error("Payment settings error:", error);

        showToast(
            error.message || "Unable to save payment settings.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML = `
                <i class="fas fa-save"></i>
                Save Payment Settings
            `;
        }
    }
}


/* =====================================
   SETTINGS AND AUDIT INITIALIZATION
===================================== */

function initializeSettingsAndAudit() {
    $("refreshAuditLogs")?.addEventListener(
        "click",
        loadAuditLogs
    );

    $("paymentSettingsForm")?.addEventListener(
        "submit",
        savePaymentSettings
    );
}


/* =====================================
   SECTION NAVIGATION
===================================== */

const previousSwitchSectionFinal = switchSection;

switchSection = function(sectionName) {
    previousSwitchSectionFinal(sectionName);

    if (sectionName === "notifications") {
        loadNotificationHistory();
    }

    if (sectionName === "security") {
        loadAuditLogs();
    }

    if (sectionName === "settings") {
        loadPaymentSettings();
    }
};


/* =====================================
   INITIALIZE REMAINING FEATURES
===================================== */

initializeNotifications();
initializeSettingsAndAudit();


/* =====================================
   FINAL ADMIN INITIALIZATION CHECK
===================================== */

console.log("LifeTrack Admin JavaScript loaded.");




})();
