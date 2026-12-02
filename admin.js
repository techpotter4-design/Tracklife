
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

/* =========================================================
   PART 2: DASHBOARD DATA, PAYMENTS, VOUCHERS AND CUSTOMERS
========================================================= */

/* =========================================================
   11. OVERVIEW STATISTICS
========================================================= */

function renderOverview() {
    const profiles = state.profiles;
    const subscriptions = state.subscriptions;
    const payments = state.payments;
    const vouchers = state.vouchers;

    const activeSubscriptions = subscriptions.filter(item => {
        return (
            item.status === "active" &&
            (!item.ends_at || new Date(item.ends_at) > new Date())
        );
    });

    const pendingPayments = payments.filter(
        item => item.status === "pending"
    );

    const approvedPayments = payments.filter(
        item => item.status === "approved"
    );

    const revenue = approvedPayments.reduce((total, payment) => {
        return total + (PLAN_PRICES[payment.requested_plan] || 0);
    }, 0);

    const redeemedVouchers = vouchers.filter(
        item => Number(item.used_count || 0) > 0
    );

    const availableVouchers = vouchers.filter(item => {
        return (
            item.is_active &&
            Number(item.used_count || 0) <
                Number(item.max_uses || 1) &&
            (!item.expires_at ||
                new Date(item.expires_at) > new Date())
        );
    });

    $("totalCustomers").textContent = profiles.length;
    $("activeSubscriptions").textContent =
        activeSubscriptions.length;

    $("pendingPayments").textContent =
        pendingPayments.length;

    $("totalRevenue").textContent =
        formatMoney(revenue, "KES");

    $("pendingPaymentCount").textContent =
        pendingPayments.length;

    $("totalVouchers").textContent =
        vouchers.length;

    $("redeemedVouchers").textContent =
        redeemedVouchers.length;

    $("availableVouchers").textContent =
        availableVouchers.length;

    const recent = payments.slice(0, 6);
    const table = $("recentPaymentsTable");

    if (!recent.length) {
        showTableMessage(
            "recentPaymentsTable",
            4,
            "No payment submissions have been recorded."
        );
        return;
    }

    table.innerHTML = recent.map(payment => `
        <tr>
            <td>
                <strong>
                    ${escapeHTML(payment.customer_name || "Customer")}
                </strong>
            </td>

            <td>${escapeHTML(getPlanName(payment.requested_plan))}</td>

            <td>
                ${escapeHTML(
                    formatMoney(
                        payment.amount_paid,
                        payment.currency || "KES"
                    )
                )}
            </td>

            <td>${statusBadge(payment.status)}</td>
        </tr>
    `).join("");
}

/* =========================================================
   12. PAYMENT FILTERING
========================================================= */

function getFilteredPayments() {
    const search = $("paymentSearch").value
        .trim()
        .toLowerCase();

    const status = $("paymentStatusFilter").value;

    return state.payments.filter(payment => {
        const searchable = [
            payment.customer_name,
            payment.customer_email,
            payment.customer_phone,
            payment.transaction_reference,
            payment.sender_binance_id,
            payment.payer_phone
        ].join(" ").toLowerCase();

        const matchesSearch =
            !search || searchable.includes(search);

        const matchesStatus =
            status === "all" || payment.status === status;

        return matchesSearch && matchesStatus;
    });
}

/* =========================================================
   13. PAYMENT TABLE
========================================================= */

function renderPayments() {
    const table = $("paymentsTable");
    const payments = getFilteredPayments();

    if (!payments.length) {
        showTableMessage(
            "paymentsTable",
            7,
            "No matching payment records were found."
        );
        return;
    }

    table.innerHTML = payments.map(payment => `
        <tr>
            <td>
                <strong>
                    ${escapeHTML(payment.customer_name || "Customer")}
                </strong>
                <br>
                <small>
                    ${escapeHTML(payment.customer_email || "")}
                </small>
            </td>

            <td>
                ${escapeHTML(getPlanName(payment.requested_plan))}
            </td>

            <td>
                ${escapeHTML(payment.payment_method || "—")}
            </td>

            <td>
                ${escapeHTML(
                    formatMoney(
                        payment.amount_paid,
                        payment.currency || "KES"
                    )
                )}
            </td>

            <td>
                ${escapeHTML(payment.transaction_reference || "—")}
            </td>

            <td>${statusBadge(payment.status)}</td>

            <td>
                <button
                    type="button"
                    data-payment-action="view"
                    data-id="${escapeHTML(payment.id)}"
                >
                    View details
                </button>
            </td>
        </tr>
    `).join("");

    table.querySelectorAll("[data-payment-action='view']")
        .forEach(button => {
            button.addEventListener("click", () => {
                showPaymentDetails(button.dataset.id);
            });
        });
}

/* =========================================================
   14. PAYMENT DETAILS AND RECEIPT
========================================================= */

async function showPaymentDetails(paymentId) {
    const payment = state.payments.find(
        item => item.id === paymentId
    );

    if (!payment) return;

    const panel = $("paymentDetailPanel");

    panel.hidden = false;

    let receiptContent = `
        <p>Receipt information is not available.</p>
    `;

    if (payment.screenshot_path) {
        const {
            data,
            error
        } = await state.supabase
            .storage
            .from(RECEIPT_BUCKET)
            .createSignedUrl(payment.screenshot_path, 3600);

        if (!error && data?.signedUrl) {
            const receiptUrl = escapeHTML(data.signedUrl);

            const isPDF = payment.screenshot_path
                .toLowerCase()
                .endsWith(".pdf");

            receiptContent = `
                <a
                    href="${receiptUrl}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="secondary-button"
                >
                    <i class="fa-solid fa-file-arrow-up"></i>
                    Open payment receipt
                </a>

                ${isPDF ? "" : `
                    <img
                        src="${receiptUrl}"
                        alt="Customer payment receipt"
                        loading="lazy"
                    >
                `}
            `;
        } else {
            receiptContent = `
                <p>
                    Receipt access is not configured yet.
                    The private storage bucket needs an
                    administrator-only read policy.
                </p>
            `;
        }
    }

    const details = [
        ["Customer name", payment.customer_name],
        ["Customer email", payment.customer_email],
        ["Customer phone", payment.customer_phone],
        ["Country", payment.country],
        ["Selected plan", getPlanName(payment.requested_plan)],
        ["Payment method", payment.payment_method],
        ["Amount paid", formatMoney(
            payment.amount_paid,
            payment.currency || "KES"
        )],
        ["Transaction reference", payment.transaction_reference],
        ["Airtel payer phone", payment.payer_phone],
        ["Sender Binance ID", payment.sender_binance_id],
        ["Voucher delivery method", payment.delivery_method],
        ["Payment status", payment.status],
        ["Submitted", formatDate(payment.created_at)],
        ["Customer note", payment.note]
    ];

    const detailRows = details.map(([label, value]) => `
        <p>
            <strong>${escapeHTML(label)}:</strong>
            ${escapeHTML(value || "Not provided")}
        </p>
    `).join("");

    const actions = payment.status === "pending"
        ? `
            <button
                type="button"
                class="primary-button"
                id="approvePaymentButton"
            >
                <i class="fa-solid fa-check"></i>
                Approve and generate voucher
            </button>

            <button
                type="button"
                class="secondary-button"
                id="rejectPaymentButton"
            >
                <i class="fa-solid fa-xmark"></i>
                Reject payment
            </button>
        `
        : `
            <p>
                This payment has already been processed.
            </p>
        `;

    panel.innerHTML = `
        <div class="panel-heading">
            <div>
                <h3>Payment Submission Details</h3>
                <p>
                    Reference:
                    ${escapeHTML(payment.id)}
                </p>
            </div>

            <button
                type="button"
                class="secondary-button"
                id="closePaymentDetails"
            >
                Close
            </button>
        </div>

        <div class="payment-detail-content">
            ${detailRows}

            <h4>Uploaded Payment Receipt</h4>

            ${receiptContent}

            <h4>Payment Review</h4>

            <div class="payment-review-actions">
                ${actions}
            </div>
        </div>
    `;

    $("closePaymentDetails").addEventListener("click", () => {
        panel.hidden = true;
        panel.innerHTML = "";
    });

    if (payment.status === "pending") {
        $("approvePaymentButton").addEventListener(
            "click",
            () => approvePayment(payment.id)
        );

        $("rejectPaymentButton").addEventListener(
            "click",
            () => rejectPayment(payment.id)
        );
    }

    panel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

/* =========================================================
   15. APPROVE PAYMENT
========================================================= */

async function approvePayment(paymentId) {
    const confirmed = window.confirm(
        "Confirm that you have verified this payment and want to approve it?"
    );

    if (!confirmed) return;

    const button = $("approvePaymentButton");

    if (button) {
        button.disabled = true;
        button.textContent = "Processing...";
    }

    try {
        const {
            data,
            error
        } = await state.supabase.rpc(
            "admin_approve_payment",
            {
                p_payment_id: paymentId
            }
        );

        if (error) throw error;

        if (!data?.success) {
            throw new Error(
                "The payment approval could not be completed."
            );
        }

        const voucherCode = data.voucher_code || "";

        window.alert(
            "Payment approved successfully.\n\n" +
            "Plan: " + getPlanName(data.plan) + "\n" +
            "Generated voucher: " + voucherCode +
            "\n\nThe customer must redeem this voucher " +
            "before accessing the dashboard."
        );

        $("paymentDetailPanel").hidden = true;

        await refreshDashboard();

    } catch (error) {
        console.error("Payment approval failed:", error);

        window.alert(
            error.message || "Unable to approve this payment."
        );

        if (button) {
            button.disabled = false;
            button.textContent = "Approve and generate voucher";
        }
    }
}

/* =========================================================
   16. REJECT PAYMENT
========================================================= */

async function rejectPayment(paymentId) {
    const reason = window.prompt(
        "Enter the reason for rejecting this payment:"
    );

    if (reason === null) return;

    if (reason.trim().length < 3) {
        window.alert(
            "Please enter a clear rejection reason."
        );
        return;
    }

    try {
        const {
            data,
            error
        } = await state.supabase.rpc(
            "admin_reject_payment",
            {
                p_payment_id: paymentId,
                p_reason: reason.trim()
            }
        );

        if (error) throw error;

        if (!data?.success) {
            throw new Error(
                "The payment rejection could not be completed."
            );
        }

        window.alert("Payment rejected.");

        $("paymentDetailPanel").hidden = true;

        await refreshDashboard();

    } catch (error) {
        console.error("Payment rejection failed:", error);

        window.alert(
            error.message || "Unable to reject this payment."
        );
    }
}

/* =========================================================
   17. VOUCHER STATUS
========================================================= */

function getVoucherStatus(voucher) {
    if (!voucher.is_active) {
        return "revoked";
    }

    if (
        voucher.expires_at &&
        new Date(voucher.expires_at) <= new Date()
    ) {
        return "expired";
    }

    if (
        Number(voucher.used_count || 0) >=
        Number(voucher.max_uses || 1)
    ) {
        return "redeemed";
    }

    return "unused";
}

/* =========================================================
   18. VOUCHER FILTERING
========================================================= */

function getFilteredVouchers() {
    const search = $("voucherSearch").value
        .trim()
        .toLowerCase();

    const plan = $("voucherPlanFilter").value;
    const status = $("voucherStatusFilter").value;

    return state.vouchers.filter(voucher => {
        const voucherStatus = getVoucherStatus(voucher);

        const matchesSearch =
            !search ||
            String(voucher.code || "")
                .toLowerCase()
                .includes(search);

        const matchesPlan =
            plan === "all" || voucher.plan === plan;

        const matchesStatus =
            status === "all" ||
            voucherStatus === status;

        return (
            matchesSearch &&
            matchesPlan &&
            matchesStatus
        );
    });
}

/* =========================================================
   19. VOUCHER TABLE AND STATISTICS
========================================================= */

function renderVouchers() {
    const table = $("vouchersTable");
    const vouchers = getFilteredVouchers();

    const unused = state.vouchers.filter(
        item => getVoucherStatus(item) === "unused"
    );

    const redeemed = state.vouchers.filter(
        item => getVoucherStatus(item) === "redeemed"
    );

    const revoked = state.vouchers.filter(
        item => getVoucherStatus(item) === "revoked"
    );

    $("voucherCountAll").textContent =
        state.vouchers.length;

    $("voucherCountUnused").textContent =
        unused.length;

    $("voucherCountRedeemed").textContent =
        redeemed.length;

    $("voucherCountRevoked").textContent =
        revoked.length;

    if (!vouchers.length) {
        showTableMessage(
            "vouchersTable",
            6,
            "No matching vouchers were found."
        );
        return;
    }

    table.innerHTML = vouchers.map(voucher => {
        const status = getVoucherStatus(voucher);

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(voucher.code)}</strong>
                </td>

                <td>
                    ${escapeHTML(getPlanName(voucher.plan))}
                </td>

                <td>${formatDate(voucher.created_at)}</td>

                <td>${formatDate(voucher.expires_at)}</td>

                <td>${statusBadge(status)}</td>

                <td>
                    ${
                        voucher.is_active
                            ? `
                                <button
                                    type="button"
                                    class="danger-button"
                                    data-voucher-action="revoke"
                                    data-id="${escapeHTML(voucher.id)}"
                                >
                                    Revoke
                                </button>
                            `
                            : "—"
                    }
                </td>
            </tr>
        `;
    }).join("");

    table.querySelectorAll("[data-voucher-action='revoke']")
        .forEach(button => {
            button.addEventListener("click", () => {
                deactivateVoucher(button.dataset.id);
            });
        });
}

/* =========================================================
   20. CREATE VOUCHER
========================================================= */

async function createVoucher() {
    const plan = window.prompt(
        "Choose a plan:\nstandard\nadvanced\npro"
    );

    if (plan === null) return;

    const normalizedPlan = plan.trim().toLowerCase();

    if (!PLAN_PRICES[normalizedPlan]) {
        window.alert(
            "Invalid plan. Use standard, advanced or pro."
        );
        return;
    }

    const expiryInput = window.prompt(
        "Enter expiry date and time (optional).\n" +
        "Example: 2027-01-30T23:59\n" +
        "Leave blank for no expiry."
    );

    if (expiryInput === null) return;

    let expiresAt = null;

    if (expiryInput.trim()) {
        const expiryDate = new Date(expiryInput);

        if (
            Number.isNaN(expiryDate.getTime()) ||
            expiryDate <= new Date()
        ) {
            window.alert(
                "Enter a valid future expiry date."
            );
            return;
        }

        expiresAt = expiryDate.toISOString();
    }

    const usesInput = window.prompt(
        "Maximum number of redemptions?",
        "1"
    );

    if (usesInput === null) return;

    const maxUses = Number(usesInput);

    if (
        !Number.isInteger(maxUses) ||
        maxUses < 1 ||
        maxUses > 1000
    ) {
        window.alert(
            "Enter a whole number between 1 and 1000."
        );
        return;
    }

    try {
        const {
            data,
            error
        } = await state.supabase.rpc(
            "admin_create_voucher",
            {
                p_plan: normalizedPlan,
                p_expires_at: expiresAt,
                p_max_uses: maxUses
            }
        );

        if (error) throw error;

        if (!data?.success) {
            throw new Error(
                "Voucher creation failed."
            );
        }

        window.alert(
            "Voucher created successfully.\n\n" +
            "Code: " + data.code + "\n" +
            "Plan: " + getPlanName(data.plan) + "\n" +
            "Maximum uses: " + maxUses
        );

        await refreshDashboard();

    } catch (error) {
        console.error("Voucher creation failed:", error);

        window.alert(
            error.message || "Unable to create voucher."
        );
    }
}

/* =========================================================
   21. REVOKE VOUCHER

   We deactivate vouchers rather than deleting records.
   This preserves the audit trail and redemption history.
========================================================= */

async function deactivateVoucher(voucherId) {
    const confirmed = window.confirm(
        "Revoke this voucher? It will no longer be redeemable."
    );

    if (!confirmed) return;

    try {
        const {
            data,
            error
        } = await state.supabase.rpc(
            "admin_deactivate_voucher",
            {
                p_voucher_id: voucherId
            }
        );

        if (error) throw error;

        if (!data?.success) {
            throw new Error(
                "Voucher revocation failed."
            );
        }

        await refreshDashboard();

    } catch (error) {
        console.error("Voucher revocation failed:", error);

        window.alert(
            error.message || "Unable to revoke this voucher."
        );
    }
}
/* =========================================================
   22. CUSTOMER FILTERING
========================================================= */

function getFilteredCustomers() {
    const search = $("customerSearch").value
        .trim()
        .toLowerCase();

    const plan = $("customerPlanFilter").value;

    return state.profiles.filter(profile => {
        const subscription = state.subscriptions.find(
            item => item.user_id === profile.id
        );

        const customerPlan = subscription?.plan || "";

        const searchable = [
            profile.username,
            profile.email,
            profile.whatsapp
        ].join(" ").toLowerCase();

        const matchesSearch =
            !search || searchable.includes(search);

        const matchesPlan =
            plan === "all" || customerPlan === plan;

        return matchesSearch && matchesPlan;
    });
}

/* =========================================================
   23. CUSTOMER TABLE
========================================================= */

function renderCustomers() {
    const table = $("customersTable");
    const customers = getFilteredCustomers();

    if (!customers.length) {
        showTableMessage(
            "customersTable",
            6,
            "No matching customer profiles were found."
        );
        return;
    }

    table.innerHTML = customers.map(profile => {
        const subscription = state.subscriptions.find(
            item => item.user_id === profile.id
        );

        const plan = subscription?.plan
            ? getPlanName(subscription.plan)
            : "No plan";

        const status = subscription?.status || "pending";

        return `
            <tr>
                <td>
                    <strong>
                        ${escapeHTML(profile.username || "Customer")}
                    </strong>
                </td>

                <td>${escapeHTML(profile.email || "—")}</td>

                <td>${escapeHTML(profile.whatsapp || "—")}</td>

                <td>
                    ${escapeHTML(plan)}
                    <br>
                    ${statusBadge(status)}
                </td>

                <td>${formatDate(profile.created_at)}</td>

                <td>
                    ${
                        profile.email
                            ? `
                                <button
                                    type="button"
                                    data-customer-action="notify"
                                    data-email="${escapeHTML(profile.email)}"
                                >
                                    Notify
                                </button>
                            `
                            : "—"
                    }
                </td>
            </tr>
        `;
    }).join("");

    table.querySelectorAll("[data-customer-action='notify']")
        .forEach(button => {
            button.addEventListener("click", () => {
                openIndividualNotification(
                    button.dataset.email
                );
            });
        });
}

/* =========================================================
   END OF PART 2
   Paste Part 3 directly below this section.
========================================================= */

/* =========================================================
   PART 3: NOTIFICATIONS, ACTIVITY HISTORY AND STARTUP
========================================================= */

/* =========================================================
   24. NOTIFICATION HISTORY
========================================================= */

function renderNotifications() {
    const container = $("notificationHistory");

    if (!container) return;

    if (!state.notifications.length) {
        container.innerHTML = `
            <div class="empty-state">
                No notifications have been sent yet.
            </div>
        `;
        return;
    }

    container.innerHTML = state.notifications.map(notification => {
        const recipients = state.notificationRecipients.filter(
            item => item.notification_id === notification.id
        );

        const priority = notification.is_urgent
            ? "Urgent"
            : (notification.category || "Normal");

        return `
            <article class="notification-history-item">
                <div class="panel-heading">
                    <strong>${escapeHTML(notification.title)}</strong>
                    ${statusBadge(notification.status || "sent")}
                </div>

                <p>${escapeHTML(notification.message)}</p>

                <small>
                    Audience: ${escapeHTML(notification.audience || "—")}
                </small>

                <small>
                    Priority: ${escapeHTML(priority)}
                </small>

                <small>
                    Recipients: ${recipients.length}
                </small>

                <small>
                    Sent: ${formatDate(
                        notification.sent_at || notification.created_at
                    )}
                </small>
            </article>
        `;
    }).join("");
}

/* =========================================================
   25. INDIVIDUAL CUSTOMER NOTIFICATION
========================================================= */

function openIndividualNotification(email) {
    const audience = $("notificationAudience");
    const recipient = $("notificationRecipient");
    const field = $("individualRecipientField");

    if (!audience || !recipient || !field) return;

    audience.value = "individual";
    recipient.value = email || "";

    field.hidden = false;

    $("notificationTitle").focus();

    showView("notifications");
}

/* =========================================================
   26. SEND NOTIFICATION
========================================================= */

async function sendNotification(event) {
    event.preventDefault();

    if (state.busy) return;

    const title = $("notificationTitle").value.trim();
    const message = $("notificationMessage").value.trim();
    const audience = $("notificationAudience").value;
    const priority = $("notificationPriority").value;
    const button = $("sendNotificationButton");

    if (!title || !message) {
        showNotificationFeedback(
            "Enter a notification title and message.",
            "error"
        );
        return;
    }

    let customerId = null;

    if (audience === "individual") {
        const email = $("notificationRecipient").value
            .trim()
            .toLowerCase();

        if (!email) {
            showNotificationFeedback(
                "Enter the customer's registered email.",
                "error"
            );
            return;
        }

        const customer = state.profiles.find(profile =>
            String(profile.email || "").toLowerCase() === email
        );

        if (!customer) {
            showNotificationFeedback(
                "No customer profile was found for that email.",
                "error"
            );
            return;
        }

        customerId = customer.id;
    }

    state.busy = true;
    button.disabled = true;
    button.textContent = "Sending...";

    try {
        const { data, error } = await state.supabase.rpc(
            "admin_send_notification",
            {
                p_title: title,
                p_category: priority,
                p_message: message,
                p_audience: audience,
                p_customer_id: customerId,
                p_is_urgent: priority === "urgent"
            }
        );

        if (error) throw error;

        if (!data?.success) {
            throw new Error(
                "The notification could not be sent."
            );
        }

        $("notificationForm").reset();
        $("individualRecipientField").hidden = true;

        showNotificationFeedback(
            "Notification sent successfully to " +
            Number(data.recipient_count || 0) +
            " customer(s).",
            "success"
        );

        await loadAllData();

    } catch (error) {
        console.error("Notification error:", error);

        showNotificationFeedback(
            error.message || "Unable to send notification.",
            "error"
        );

    } finally {
        state.busy = false;
        button.disabled = false;
        button.innerHTML =
            '<i class="fa-solid fa-paper-plane"></i> Send Notification';
    }
}

/* =========================================================
   27. ACTIVITY HISTORY
========================================================= */

function renderHistory() {
    const table = $("historyTable");

    if (!table) return;

    if (!state.auditLogs.length) {
        showTableMessage(
            "historyTable",
            4,
            "No administrative activity has been recorded."
        );
        return;
    }

    table.innerHTML = state.auditLogs.map(log => `
        <tr>
            <td>${escapeHTML(log.action || "—")}</td>

            <td>
                ${escapeHTML(log.admin_email || "Administrator")}
            </td>

            <td>
                ${escapeHTML(
                    typeof log.details === "string"
                        ? log.details
                        : JSON.stringify(log.details || {})
                )}
            </td>

            <td>${formatDate(log.created_at)}</td>
        </tr>
    `).join("");
}
   
/* =========================================================
   NOTIFICATION IMAGE PREVIEW AND VALIDATION
========================================================= */

let notificationImagePreviewUrl = null;

function initializeNotificationImageUpload() {
    const input = $("notificationImage");
    const preview = $("notificationImagePreview");
    const previewImage = $("notificationPreviewImage");
    const removeButton = $("removeNotificationImage");
    const form = $("notificationForm");

    if (!input || !preview || !previewImage || !removeButton) {
        console.error(
            "Notification image upload elements are missing."
        );
        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    ];

    const maximumSize = 5 * 1024 * 1024;

    function clearPreview() {
        if (notificationImagePreviewUrl) {
            URL.revokeObjectURL(
                notificationImagePreviewUrl
            );

            notificationImagePreviewUrl = null;
        }

        input.value = "";
        previewImage.removeAttribute("src");
        preview.hidden = true;
    }

    input.addEventListener("change", () => {
        const file = input.files?.[0];

        if (!file) {
            clearPreview();
            return;
        }

        if (!allowedTypes.includes(file.type)) {
            clearPreview();

            showNotificationFeedback(
                "Choose a JPEG, PNG, WebP or GIF image.",
                "error"
            );

            return;
        }

        if (file.size > maximumSize) {
            clearPreview();

            showNotificationFeedback(
                "The image must not exceed 5 MB.",
                "error"
            );

            return;
        }

        if (notificationImagePreviewUrl) {
            URL.revokeObjectURL(
                notificationImagePreviewUrl
            );
        }

        notificationImagePreviewUrl =
            URL.createObjectURL(file);

        previewImage.src = notificationImagePreviewUrl;

        preview.hidden = false;
    });

    removeButton.addEventListener(
        "click",
        clearPreview
    );

    if (form) {
        form.addEventListener("reset", () => {
            window.setTimeout(clearPreview, 0);
        });
    }
}
   

/* =========================================================
   28. FILTER AND ACTION LISTENERS
========================================================= */

function initializeDashboardControls() {
    const paymentSearch = $("paymentSearch");
    const paymentStatus = $("paymentStatusFilter");
    const voucherSearch = $("voucherSearch");
    const voucherPlan = $("voucherPlanFilter");
    const voucherStatus = $("voucherStatusFilter");
    const customerSearch = $("customerSearch");
    const customerPlan = $("customerPlanFilter");

    paymentSearch.addEventListener("input", renderPayments);
    paymentStatus.addEventListener("change", renderPayments);

    voucherSearch.addEventListener("input", renderVouchers);
    voucherPlan.addEventListener("change", renderVouchers);
    voucherStatus.addEventListener("change", renderVouchers);

    customerSearch.addEventListener("input", renderCustomers);
    customerPlan.addEventListener("change", renderCustomers);

    $("loadPaymentsButton").addEventListener(
        "click",
        refreshDashboard
    );

    $("createVoucherButton").addEventListener(
        "click",
        createVoucher
    );

    $("notificationAudience").addEventListener(
        "change",
        () => {
            const individual =
                $("notificationAudience").value === "individual";

            $("individualRecipientField").hidden = !individual;

            $("notificationRecipient").required = individual;
        }
    );

    $("notificationForm").addEventListener(
        "submit",
        sendNotification
    );

    $("refreshButton").addEventListener(
        "click",
        refreshDashboard
    );

    $("logoutButton").addEventListener(
        "click",
        logoutAdministrator
    );

    $("settingsLogoutButton").addEventListener(
        "click",
        logoutAdministrator
    );
}

/* =========================================================
   29. ADMINISTRATOR LOGOUT
========================================================= */

async function logoutAdministrator() {
    if (!state.supabase) return;

    const { error } = await state.supabase.auth.signOut();

    if (error) {
        window.alert(
            error.message || "Unable to sign out."
        );
        return;
    }

    window.location.replace("auth.html");
}

/* =========================================================
   30. INITIALIZE ADMIN DASHBOARD
========================================================= */

async function initializeAdminPage() {
    try {
        showLoaderMessage("Verifying administrator access...");

        const authorized = await verifyAdministrator();

        if (!authorized) return;

        initializeNavigation();
        initializeDashboardControls();
       initializeNotificationImageUpload();
       

        $("currentDate").textContent =
            new Intl.DateTimeFormat("en-KE", {
                dateStyle: "full"
            }).format(new Date());

        await refreshDashboard();

    } catch (error) {
        console.error(
            "LifeTrack administrator initialization failed:",
            error
        );

        const loader = $("adminLoader");

        if (loader) {
            const spinner = loader.querySelector(".loader-spinner");

            if (spinner) {
                spinner.hidden = true;
            }

            showLoaderMessage(
                "Administrator verification failed: " +
                (error.message || "Unknown error") +
                " Please refresh the page and try again."
            );
        }
    }
}

/* =========================================================
   31. START APPLICATION
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    initializeAdminPage
);

/* CLOSE THE MAIN APPLICATION WRAPPER */

})();
