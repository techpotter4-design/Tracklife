
// =============================================
// LIFETRACK GLOBAL PAYMENT SYSTEM
// PART 1: INITIALIZATION AND GLOBAL QUOTATIONS
// =============================================

(function () {
    "use strict";

    // SUPABASE CONFIGURATION
    const SUPABASE_URL =
        "https://kbehyxxpikalahqfrawr.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";

    const PAYMENT_TABLE = "payment_submissions";
    const RECEIPT_BUCKET = "Payment-receipts";

    // OFFICIAL BASE PRICES IN KENYAN SHILLINGS
    const PLANS = {
        standard: {
            name: "Standard",
            price: 350
        },
        advanced: {
            name: "Advanced",
            price: 700
        },
        pro: {
            name: "Pro",
            price: 1500
        }
    };

    // ADD YOUR VERIFIED RECEIVING DETAILS HERE LATER.
    // Do not publish unverified payment details.
    const PAYMENT_DETAILS = {
        airtel: {
            recipientName: "",
            number: ""
        },

        binance: {
            receivingId: ""
        }
    };

    const MAX_FILE_SIZE = 5 * 1024 * 1024;

    const state = {
        supabase: null,
        user: null,
        countries: [],
        rates: null,
        ratesUpdated: null,
        quote: null,
        busy: false
    };

    const $ = id => document.getElementById(id);

    const money = (amount, currency) => {
        try {
            return new Intl.NumberFormat(
                undefined,
                {
                    style: "currency",
                    currency: currency,
                    maximumFractionDigits: 2
                }
            ).format(amount);
        } catch (_) {
            return currency + " " + Number(amount).toFixed(2);
        }
    };

    function showMessage(message, type = "error") {
        const box = $("paymentMessage");

        box.textContent = message;
        box.className = "payment-message " + type;
        box.hidden = false;
    }

    function hideMessage() {
        $("paymentMessage").hidden = true;
        $("paymentMessage").textContent = "";
    }

    function hideLoader() {
        $("pageLoader").hidden = true;
    }

    function showLoader() {
        $("pageLoader").hidden = false;
    }


    // =============================================
    // THEME
    // =============================================

    function initializeTheme() {
        let theme = "light";

        try {
            const saved = localStorage.getItem("lifetrack-theme");

            if (saved === "dark" || saved === "light") {
                theme = saved;
            } else if (
                window.matchMedia("(prefers-color-scheme: dark)").matches
            ) {
                theme = "dark";
            }
        } catch (_) {}

        document.body.classList.toggle(
            "dark-theme",
            theme === "dark"
        );

        updateThemeIcon(theme);
    }

    function updateThemeIcon(theme) {
        $("themeIcon").className =
            theme === "dark"
                ? "fa-regular fa-sun"
                : "fa-regular fa-moon";
    }

    function toggleTheme() {
        const dark =
            !document.body.classList.contains("dark-theme");

        document.body.classList.toggle("dark-theme", dark);

        const theme = dark ? "dark" : "light";

        updateThemeIcon(theme);

        try {
            localStorage.setItem("lifetrack-theme", theme);
        } catch (_) {}
    }


    // =============================================
    // SUPABASE AUTHENTICATION
    // =============================================

    

/* =============================================
   CUSTOMER INFORMATION
============================================= */

async function fillCustomerInformation() {
    if (!state.user || !state.supabase) return;

    const customerName = $("customerName");
    const customerEmail = $("customerEmail");
    const customerPhone = $("customerPhone");

    const metadata = state.user.user_metadata || {};

    // Default account information
    customerEmail.value = state.user.email || "";

    customerName.value =
        metadata.full_name ||
        metadata.name ||
        "";

    customerPhone.value =
        metadata.whatsapp ||
        "";

    // Load registered profile information
    const { data, error } = await state.supabase
        .from("profiles")
        .select("username, email, whatsapp")
        .eq("id", state.user.id)
        .maybeSingle();

    if (error) {
        console.error("Profile information error:", error);
        return;
    }

    if (data) {
        customerName.value =
            customerName.value ||
            data.username ||
            "";

        customerEmail.value =
            data.email ||
            state.user.email ||
            "";

        customerPhone.value =
            data.whatsapp ||
            customerPhone.value ||
            "";
    }
}


/* =============================================
   SUPABASE INITIALIZATION
============================================= */

/* =============================================
   CUSTOMER INFORMATION
============================================= */

async function fillCustomerInformation() {
    if (!state.user || !state.supabase) return;

    const customerName = $("customerName");
    const customerEmail = $("customerEmail");
    const customerPhone = $("customerPhone");

    const metadata = state.user.user_metadata || {};

    // Default account information
    customerEmail.value = state.user.email || "";

    customerName.value =
        metadata.full_name ||
        metadata.name ||
        "";

    customerPhone.value =
        metadata.whatsapp ||
        "";

    // Load registered profile information
    const { data, error } = await state.supabase
        .from("profiles")
        .select("username, email, whatsapp")
        .eq("id", state.user.id)
        .maybeSingle();

    if (error) {
        console.error("Profile information error:", error);
        return;
    }

    if (data) {
        customerName.value =
            customerName.value ||
            data.username ||
            "";

        customerEmail.value =
            data.email ||
            state.user.email ||
            "";

        customerPhone.value =
            data.whatsapp ||
            customerPhone.value ||
            "";
    }
}


/* =============================================
   SUPABASE INITIALIZATION
============================================= */

async function initializeSupabase() {
    if (
        !window.supabase ||
        !window.supabase.createClient
    ) {
        throw new Error(
            "Supabase could not load. Check your internet connection."
        );
    }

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

    state.supabase = window.supabase.createClient(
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

    const { data, error } =
        await state.supabase.auth.getSession();

    if (error) {
        throw error;
    }

    if (!data.session) {
        window.location.replace("auth.html");
        return false;
    }

    state.user = data.session.user;

    if (!state.user.email_confirmed_at) {
        await state.supabase.auth.signOut();
        window.location.replace("auth.html");
        return false;
    }

    await fillCustomerInformation();

    return true;
}

    

    // =============================================
    // COUNTRY AND CURRENCY DATA
    // =============================================

    const FALLBACK_COUNTRIES = [
        ["KE", "Kenya", "KES"],
        ["UG", "Uganda", "UGX"],
        ["TZ", "Tanzania", "TZS"],
        ["NG", "Nigeria", "NGN"],
        ["GH", "Ghana", "GHS"],
        ["ZA", "South Africa", "ZAR"],
        ["RW", "Rwanda", "RWF"],
        ["ET", "Ethiopia", "ETB"],
        ["EG", "Egypt", "EGP"],
        ["US", "United States", "USD"],
        ["GB", "United Kingdom", "GBP"],
        ["CA", "Canada", "CAD"],
        ["AU", "Australia", "AUD"],
        ["IN", "India", "INR"],
        ["PK", "Pakistan", "PKR"],
        ["BD", "Bangladesh", "BDT"],
        ["AE", "United Arab Emirates", "AED"],
        ["SA", "Saudi Arabia", "SAR"],
        ["CN", "China", "CNY"],
        ["JP", "Japan", "JPY"],
        ["SG", "Singapore", "SGD"],
        ["MY", "Malaysia", "MYR"],
        ["PH", "Philippines", "PHP"],
        ["ID", "Indonesia", "IDR"],
        ["BR", "Brazil", "BRL"],
        ["MX", "Mexico", "MXN"],
        ["CH", "Switzerland", "CHF"],
        ["DE", "Germany", "EUR"],
        ["FR", "France", "EUR"],
        ["IT", "Italy", "EUR"],
        ["ES", "Spain", "EUR"],
        ["NL", "Netherlands", "EUR"],
        ["IE", "Ireland", "EUR"],
        ["BE", "Belgium", "EUR"],
        ["PT", "Portugal", "EUR"],
        ["SE", "Sweden", "SEK"],
        ["NO", "Norway", "NOK"],
        ["DK", "Denmark", "DKK"],
        ["PL", "Poland", "PLN"],
        ["TR", "Türkiye", "TRY"],
        ["IL", "Israel", "ILS"],
        ["KR", "South Korea", "KRW"],
        ["NZ", "New Zealand", "NZD"],
        ["AR", "Argentina", "ARS"],
        ["CL", "Chile", "CLP"],
        ["CO", "Colombia", "COP"],
        ["PE", "Peru", "PEN"],
        ["UA", "Ukraine", "UAH"],
        ["RU", "Russia", "RUB"],
        ["ZM", "Zambia", "ZMW"],
        ["MW", "Malawi", "MWK"],
        ["MZ", "Mozambique", "MZN"],
        ["SN", "Senegal", "XOF"],
        ["CI", "Ivory Coast", "XOF"],
        ["CM", "Cameroon", "XAF"],
        ["CD", "DR Congo", "CDF"],
        ["MA", "Morocco", "MAD"],
        ["TN", "Tunisia", "TND"],
        ["DZ", "Algeria", "DZD"]
    ];

    async function loadCountries() {
        const countrySelect = $("customerCountry");

        countrySelect.innerHTML =
            '<option value="">Loading countries...</option>';

        try {
            const response = await fetch(
                "https://restcountries.com/v3.1/all?fields=name,cca2,currencies"
            );

            if (!response.ok) {
                throw new Error("Country service unavailable.");
            }

            const data = await response.json();

            state.countries = data
                .filter(country =>
                    country.cca2 &&
                    country.name &&
                    country.currencies
                )
                .map(country => {
                    const currencies =
                        Object.keys(country.currencies || {});

                    return {
                        code: country.cca2,
                        name: country.name.common,
                        currency: currencies[0] || ""
                    };
                })
                .sort((a, b) =>
                    a.name.localeCompare(b.name)
                );

        } catch (_) {
            state.countries = FALLBACK_COUNTRIES.map(item => ({
                code: item[0],
                name: item[1],
                currency: item[2]
            }));
        }

        countrySelect.innerHTML =
            '<option value="">Select your country</option>';

        state.countries.forEach(country => {
            const option = document.createElement("option");

            option.value = country.code;
            option.textContent = country.name;

            countrySelect.appendChild(option);
        });

        const kenya = state.countries.find(
            country => country.code === "KE"
        );

        if (kenya) {
            countrySelect.value = "KE";
            updateCountryCurrency();
        }
    }

    function updateCountryCurrency() {
        const code = $("customerCountry").value;

        const country = state.countries.find(
            item => item.code === code
        );

        const currencySelect = $("customerCurrency");

        currencySelect.innerHTML = "";

        if (!country || !country.currency) {
            currencySelect.innerHTML =
                '<option value="">Currency unavailable</option>';

            return;
        }

        const option = document.createElement("option");

        option.value = country.currency;
        option.textContent = country.currency;

        currencySelect.appendChild(option);

        updateQuotation();
    }


    // =============================================
    // LIVE EXCHANGE RATES
    // =============================================

    async function loadExchangeRates() {
        const response = await fetch(
            "https://open.er-api.com/v6/latest/USD",
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error("Exchange-rate service unavailable.");
        }

        const data = await response.json();

        if (
            data.result !== "success" ||
            !data.rates ||
            !data.rates.KES
        ) {
            throw new Error("Unable to retrieve exchange rates.");
        }

        state.rates = data.rates;
        state.ratesUpdated = data.time_last_update_utc;

        updateQuotation();
    }

    function updateQuotation() {
        const selected = document.querySelector(
            'input[name="selectedPlan"]:checked'
        );

        const currency = $("customerCurrency").value;

        if (!selected) {
            $("quotePlan").textContent = "Not selected";
            $("basePrice").textContent = "KSh 0";
            $("usdPrice").textContent = "Awaiting quotation";
            $("localPrice").textContent =
                "Select a plan and country";

            return;
        }

        const plan = PLANS[selected.value];

        if (!plan) return;

        $("quotePlan").textContent = plan.name;

        $("basePrice").textContent =
            "KSh " + plan.price.toLocaleString("en-KE");

        if (!state.rates || !currency) {
            $("usdPrice").textContent = "Loading rates...";
            $("localPrice").textContent = "Loading quotation...";
            return;
        }

        const kesRate = state.rates.KES;
        const localRate = state.rates[currency];

        if (!kesRate || !localRate) {
            $("usdPrice").textContent = "Unavailable";
            $("localPrice").textContent =
                "Currency conversion unavailable";

            return;
        }

        const usd = plan.price / kesRate;
        const local = usd * localRate;

        state.quote = {
            plan: selected.value,
            baseAmount: plan.price,
            usdAmount: usd,
            localAmount: local,
            currency: currency,
            rateDate: state.ratesUpdated
        };

        $("usdPrice").textContent =
            money(usd, "USD");

        $("localPrice").textContent =
            money(local, currency);

        $("quotationNote").textContent =
            "Indicative conversion using the latest available exchange rate. Your confirmed payment amount must follow the instructions for your selected payment method.";
    }


    // =============================================
    // SUBSCRIPTION PLAN SELECTION
    // =============================================

    function initializePlans() {
        document.querySelectorAll(
            'input[name="selectedPlan"]'
        ).forEach(input => {
            input.addEventListener("change", updateQuotation);
        });
    }


    // =============================================
    // PAYMENT METHOD SELECTION
    // =============================================

    function initializePaymentMethods() {
        document.querySelectorAll(
            'input[name="paymentMethod"]'
        ).forEach(input => {
            input.addEventListener("change", updatePaymentMethod);
        });
    }

    function updatePaymentMethod() {
        const selected = document.querySelector(
            'input[name="paymentMethod"]:checked'
        );

        if (!selected) return;

        const method = selected.value;

        $("paymentInstructions").hidden = false;
        $("payerDetails").hidden = false;

        const content = $("instructionContent");

        $("payerPhoneGroup").hidden =
            method !== "airtel_money";

        $("binanceIdGroup").hidden =
            method !== "binance";

        if (method === "airtel_money") {
            if (
                PAYMENT_DETAILS.airtel.number &&
                PAYMENT_DETAILS.airtel.recipientName
            ) {
                content.textContent =
                    "Send your payment to " +
                    PAYMENT_DETAILS.airtel.recipientName +
                    " using Airtel Money number " +
                    PAYMENT_DETAILS.airtel.number +
                    ". Confirm the recipient before sending.";
            } else {
                content.textContent =
                    "Airtel Money is selected. Receiving instructions will appear here once the verified LifeTrack receiving details are configured. Do not send money to an unverified number.";
            }
        }

        if (method === "binance") {
            if (PAYMENT_DETAILS.binance.receivingId) {
                content.textContent =
                    "Send your payment using Binance to receiving ID " +
                    PAYMENT_DETAILS.binance.receivingId +
                    ". Confirm the recipient and asset before sending.";
            } else {
                content.textContent =
                    "Binance is selected. The verified receiving Binance ID will appear here once configured. Do not send funds to an unverified account.";
            }
        }

        $("payerPhone").required =
            method === "airtel_money";

        $("senderBinanceId").required =
            method === "binance";
    }


    // =============================================
    // RECEIPT VALIDATION AND PREVIEW
    // =============================================

    function initializeReceiptUpload() {
        $("paymentScreenshot").addEventListener(
            "change",
            event => {
                const file = event.target.files[0];
                const preview = $("filePreview");

                preview.hidden = true;
                preview.textContent = "";

                if (!file) return;

                const allowedTypes = [
                    "image/jpeg",
                    "image/png",
                    "image/webp",
                    "application/pdf"
                ];

                if (!allowedTypes.includes(file.type)) {
                    event.target.value = "";

                    showMessage(
                        "Upload a JPG, PNG, WebP or PDF receipt.",
                        "error"
                    );

                    return;
                }

                if (file.size > MAX_FILE_SIZE) {
                    event.target.value = "";

                    showMessage(
                        "Your receipt exceeds the 5 MB file limit.",
                        "error"
                    );

                    return;
                }

                hideMessage();

                preview.textContent =
                    file.name +
                    " · " +
                    (file.size / 1024 / 1024).toFixed(2) +
                    " MB";

                preview.hidden = false;
            }
        );
    }


    // =============================================
    // COPY PAYMENT INFORMATION
    // =============================================

    function initializeCopyButtons() {
        document.querySelectorAll("[data-copy]").forEach(button => {
            button.addEventListener("click", async () => {
                const value = button.dataset.copy;

                if (!value) return;

                try {
                    await navigator.clipboard.writeText(value);

                    const original = button.textContent;

                    button.textContent = "Copied";

                    setTimeout(() => {
                        button.textContent = original;
                    }, 1500);

                } catch (_) {
                    showMessage(
                        "Copy is unavailable. Please copy the information manually.",
                        "warning"
                    );
                }
            });
        });
    }

/* =====================================
   PAYMENT SUBMISSION
===================================== */

async function handlePaymentSubmit() {
    if (state.busy) {
        return;
    }

    const button = document.getElementById("submitPayment");
    const file = document.getElementById("paymentScreenshot").files[0];

    const plan = document.querySelector(
        'input[name="selectedPlan"]:checked'
    );

    const method = document.querySelector(
        'input[name="paymentMethod"]:checked'
    );

    const delivery = document.querySelector(
        'input[name="deliveryMethod"]:checked'
    );

    const customerName = document.getElementById("customerName").value.trim();
    const customerEmail = document.getElementById("customerEmail").value.trim();
    const customerPhone = document.getElementById("customerPhone").value.trim();
    const country = document.getElementById("customerCountry").value;
    const currency = document.getElementById("customerCurrency").value;

    const transactionReference = document.getElementById("transactionId").value.trim();
    const amountPaid = Number(document.getElementById("amountPaid").value);

    const payerPhone = document.getElementById("payerPhone").value.trim();
    const senderBinanceId = document.getElementById("senderBinanceId").value.trim();

    const note = document.getElementById("paymentNote").value.trim();
    const acceptedTerms = document.getElementById("acceptTerms").checked;

    if (
        !plan ||
        !method ||
        !delivery ||
        !customerName ||
        !customerEmail ||
        !customerPhone ||
        !country ||
        !currency ||
        !transactionReference ||
        !Number.isFinite(amountPaid) ||
        amountPaid <= 0 ||
        !file ||
        !acceptedTerms
    ) {
        showMessage("error", "Please complete all required fields and upload your payment receipt.");
        return;
    }

    if (
        method.value === "airtel_money" &&
        !payerPhone
    ) {
        showMessage("error", "Enter the phone number used to make the Airtel Money payment.");
        return;
    }

    if (
        method.value === "binance" &&
        !senderBinanceId
    ) {
        showMessage("error", "Enter the Binance ID used to make the payment.");
        return;
    }

    if (file.size > MAX_FILE_SIZE) {
        showMessage("error", "Your receipt must not exceed 5 MB.");
        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf"
    ];

    if (!allowedTypes.includes(file.type)) {
        showMessage("error", "Upload a JPG, PNG, WebP or PDF receipt.");
        return;
    }

    if (!state.user || !state.supabase) {
        showMessage("error", "Your session has expired. Please sign in again.");
        return;
    }

    state.busy = true;

    const originalButtonText = button.textContent;
    button.disabled = true;
    button.textContent = "Submitting payment...";

    let uploadedPath = null;

    try {
        const userId = state.user.id;

        const extension = file.name.split(".").pop().toLowerCase();

        const uniqueName =
            Date.now() + "-" +
            Math.random().toString(36).slice(2) +
            "." + extension;

        uploadedPath = userId + "/" + uniqueName;

        const { error: uploadError } = await state.supabase
            .storage
            .from(RECEIPT_BUCKET)
            .upload(uploadedPath, file, {
                cacheControl: "3600",
                contentType: file.type,
                upsert: false
            });

        if (uploadError) {
            throw uploadError;
        }

        const paymentRecord = {
            user_id: userId,
            requested_plan: plan.value,
            payment_method: method.value,
            transaction_reference: transactionReference,
            screenshot_path: uploadedPath,
            note: note || null,
            status: "pending",

            customer_name: customerName,
            customer_email: state.user.email,
            customer_phone: customerPhone,
            country: country,
            currency: currency,
            amount_paid: amountPaid,

            payer_phone: method.value === "airtel_money"
                ? payerPhone
                : null,

            sender_binance_id: method.value === "binance"
                ? senderBinanceId
                : null,

            delivery_method: delivery.value
        };

        const { data, error: insertError } = await state.supabase
            .from(PAYMENT_TABLE)
            .insert(paymentRecord)
            .select("id")
            .single();

        if (insertError) {
            throw insertError;
        }

        document.getElementById("paymentStatusSection").hidden = false;

        document.getElementById("submissionReference").textContent =
            data.id;

        showMessage(
            "success",
            "Your payment details have been submitted. Your account is awaiting verification. Once your payment is approved, your voucher will be sent through your selected delivery method. You must redeem the voucher to access your dashboard."
        );

        button.textContent = "Submission received";

    } catch (error) {
        console.error("Payment submission error:", error);

        if (uploadedPath) {
            await state.supabase
                .storage
                .from(RECEIPT_BUCKET)
                .remove([uploadedPath]);
        }

        showMessage(
            "error",
            error.message || "Payment submission failed. Please try again."
        );

        button.disabled = false;
        button.textContent = originalButtonText;

    } finally {
        state.busy = false;
    }
}

    // =============================================
    // INITIALIZE PAGE
    // =============================================

    async function initializePage() {
        showLoader();
        initializeTheme();

        $("themeToggle").addEventListener(
            "click",
            toggleTheme
        );

        // LOGOUT BUTTON
        const logoutButton = $("logoutButton");

        if (logoutButton) {
            logoutButton.addEventListener(
                "click",
                async () => {
                    const { error } =
                        await state.supabase.auth.signOut();

                    if (error) {
                        showMessage(
                            "Unable to sign out. Please try again.",
                            "error"
                        );
                        return;
                    }

                    window.location.replace("auth.html");
                }
            );
        }

        try {
            const authenticated =
                await initializeSupabase();

            if (!authenticated) return;

            await loadCountries();

            initializePlans();
            initializePaymentMethods();
            initializeReceiptUpload();
            initializeCopyButtons();

            $("customerCountry").addEventListener(
                "change",
                updateCountryCurrency
            );

            $("customerCurrency").addEventListener(
                "change",
                updateQuotation
            );

            await loadExchangeRates().catch(error => {
                console.error("Exchange rates:", error);

                $("quotationNote").textContent =
                    "Live exchange rates are temporarily unavailable. Please try again later.";
            });

            $("submitPayment").addEventListener(
                "click",
                handlePaymentSubmit
            );

            hideLoader();

        } catch (error) {
            console.error(error);

            hideLoader();

            showMessage(
                error.message ||
                "LifeTrack could not initialize the payment page.",
                "error"
            );
        }
    }

    document.addEventListener(
        "DOMContentLoaded",
        initializePage
    );

})();

    
