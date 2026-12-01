
/* ==========================================
   LIFETRACK AUTHENTICATION
   PART 1: SUPABASE AND PAGE SETUP
   Potter Tech Creation | 2026
========================================== */


/* ==========================================
   1. SUPABASE CONFIGURATION
========================================== */

const SUPABASE_URL =
    "https://kbehyxxpikalahqfrawr.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";


/* ==========================================
   2. REMEMBER ME STORAGE
========================================== */

const rememberMeCheckbox =
    document.getElementById("rememberMe");

const authStorage = {

    getItem(key) {

        return (
            localStorage.getItem(key) ||
            sessionStorage.getItem(key)
        );

    },

    setItem(key, value) {

        if (
            rememberMeCheckbox &&
            rememberMeCheckbox.checked
        ) {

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


/* ==========================================
   3. CREATE SUPABASE CLIENT
========================================== */

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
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


/* ==========================================
   4. PAGE ELEMENTS
========================================== */

const signInForm =
    document.getElementById("signInForm");

const signUpForm =
    document.getElementById("signUpForm");

const signInTab =
    document.getElementById("signInTab");

const signUpTab =
    document.getElementById("signUpTab");

const openSignUp =
    document.getElementById("openSignUp");

const openSignIn =
    document.getElementById("openSignIn");

const authTitle =
    document.getElementById("authTitle");

const authSubtitle =
    document.getElementById("authSubtitle");

const authMessage =
    document.getElementById("authMessage");

const authLoader =
    document.getElementById("authLoader");

const authThemeToggle =
    document.getElementById("authThemeToggle");

const authThemeIcon =
    document.getElementById("authThemeIcon");


/* ==========================================
   5. MESSAGE HANDLER
========================================== */

function showAuthMessage(message, type = "error") {

    if (!authMessage) {
        return;
    }

    authMessage.textContent = message;

    authMessage.className =
        "auth-message show " + type;

}


function clearAuthMessage() {

    if (!authMessage) {
        return;
    }

    authMessage.textContent = "";
    authMessage.className = "auth-message";

}


/* ==========================================
   6. BUTTON LOADING STATE
========================================== */

function setButtonLoading(button, loading, text) {

    if (!button) {
        return;
    }

    if (loading) {

        button.disabled = true;
        button.dataset.originalText =
            button.textContent.trim();

        button.textContent = text;

    } else {

        button.disabled = false;

        if (button.dataset.originalText) {
            button.textContent =
                button.dataset.originalText;
        }

    }

}


/* ==========================================
   7. PAGE LOADER
========================================== */

function hideAuthLoader() {

    if (authLoader) {

        authLoader.classList.add("hide");

    }

}


window.addEventListener("load", function () {

    setTimeout(hideAuthLoader, 350);

});


setTimeout(hideAuthLoader, 5000);


/* ==========================================
   8. THEME MANAGEMENT
========================================== */

function applyAuthTheme(theme) {

    const darkMode = theme === "dark";

    document.body.classList.toggle(
        "dark-mode",
        darkMode
    );

    if (authThemeIcon) {

        authThemeIcon.innerHTML = darkMode
            ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';

    }

    const themeMeta =
        document.querySelector('meta[name="theme-color"]');

    if (themeMeta) {

        themeMeta.setAttribute(
            "content",
            darkMode ? "#101C2B" : "#EAF7FF"
        );

    }

    localStorage.setItem(
        "lifetrack-auth-theme",
        theme
    );

}


const savedAuthTheme =
    localStorage.getItem("lifetrack-auth-theme");

const preferredAuthTheme =
    window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";

applyAuthTheme(
    savedAuthTheme || preferredAuthTheme
);


if (authThemeToggle) {

    authThemeToggle.addEventListener("click", function () {

        const isDark =
            document.body.classList.contains("dark-mode");

        applyAuthTheme(
            isDark ? "light" : "dark"
        );

    });

}


/* ==========================================
   9. SIGN IN / SIGN UP SWITCHING
========================================== */

function showSignIn() {

    clearAuthMessage();

    signInForm.style.display = "block";
    signUpForm.style.display = "none";

    signInTab.classList.add("active");
    signUpTab.classList.remove("active");

    authTitle.textContent = "Welcome back";

    authSubtitle.textContent =
        "Sign in to continue your journey.";

}


function showSignUp() {

    clearAuthMessage();

    signInForm.style.display = "none";
    signUpForm.style.display = "block";

    signInTab.classList.remove("active");
    signUpTab.classList.add("active");

    authTitle.textContent = "Create your account";

    authSubtitle.textContent =
        "Start building a better version of yourself.";

}


signInTab.addEventListener("click", showSignIn);
signUpTab.addEventListener("click", showSignUp);

openSignUp.addEventListener("click", showSignUp);
openSignIn.addEventListener("click", showSignIn);


/* ==========================================
   END OF PART 1
========================================== */

/* ==========================================
   PART 2: SIGNUP AND FORM VALIDATION
========================================== */


/* ==========================================
   10. INTERNATIONAL WHATSAPP INPUT
========================================== */


/* INTERNATIONAL WHATSAPP INPUT */

const whatsappInput =
    document.getElementById("whatsappNumber");

let whatsappPhone = null;

if (
    whatsappInput &&
    typeof window.intlTelInput === "function"
) {

    whatsappPhone = window.intlTelInput(
        whatsappInput,
        {
            initialCountry: "ke",
            separateDialCode: true,
            nationalMode: true,
            countrySearch: true,

            preferredCountries: [
                "ke",
                "ug",
                "tz",
                "gb",
                "us"
            ],

            loadUtils: () =>
                import(
                    "https://cdn.jsdelivr.net/npm/intl-tel-input@25.3.1/build/js/utils.js"
                )
        }
    );

}



/* ==========================================
   11. PASSWORD VISIBILITY
========================================== */

document.querySelectorAll(".password-toggle").forEach(
    function (button) {

        button.addEventListener("click", function () {

            const passwordInput =
                document.getElementById(button.dataset.target);

            if (!passwordInput) {
                return;
            }

            const showPassword =
                passwordInput.type === "password";

            passwordInput.type =
                showPassword ? "text" : "password";

            const icon = button.querySelector("i");

            if (icon) {

                icon.classList.toggle(
                    "fa-eye",
                    !showPassword
                );

                icon.classList.toggle(
                    "fa-eye-slash",
                    showPassword
                );

            }

            button.setAttribute(
                "aria-label",
                showPassword
                    ? "Hide password"
                    : "Show password"
            );

        });

    }
);


/* ==========================================
   12. PASSWORD STRENGTH
========================================== */

const signUpPassword =
    document.getElementById("signUpPassword");

const strengthBar =
    document.getElementById("strengthBar");

const strengthText =
    document.getElementById("strengthText");


function checkPasswordStrength(password) {

    let score = 0;

    if (password.length >= 8) {
        score++;
    }

    if (/[A-Z]/.test(password)) {
        score++;
    }

    if (/[a-z]/.test(password)) {
        score++;
    }

    if (/[0-9]/.test(password)) {
        score++;
    }

    if (/[^A-Za-z0-9]/.test(password)) {
        score++;
    }

    return score;

}


if (signUpPassword) {

    signUpPassword.addEventListener(
        "input",
        function () {

            const password = signUpPassword.value;

            const score =
                checkPasswordStrength(password);

            const levels = [
                {
                    width: "0%",
                    text: "Use at least 8 characters.",
                    color: "#DC3545"
                },
                {
                    width: "20%",
                    text: "Very weak password.",
                    color: "#DC3545"
                },
                {
                    width: "40%",
                    text: "Weak password.",
                    color: "#F97316"
                },
                {
                    width: "60%",
                    text: "Fair password.",
                    color: "#EAB308"
                },
                {
                    width: "80%",
                    text: "Good password.",
                    color: "#0EA5E9"
                },
                {
                    width: "100%",
                    text: "Strong password.",
                    color: "#16A34A"
                }
            ];

            const level = levels[score];

            strengthBar.style.width = level.width;
            strengthBar.style.background = level.color;

            strengthText.textContent = level.text;

        }
    );

}


/* ==========================================
   13. PASSWORD VALIDATION
========================================== */

function validateNewPassword(password) {

    if (password.length < 8) {
        return "Your password must contain at least 8 characters.";
    }

    if (!/[A-Z]/.test(password)) {
        return "Add at least one uppercase letter.";
    }

    if (!/[a-z]/.test(password)) {
        return "Add at least one lowercase letter.";
    }

    if (!/[0-9]/.test(password)) {
        return "Add at least one number.";
    }

    if (!/[^A-Za-z0-9]/.test(password)) {
        return "Add at least one special character.";
    }

    return null;

}


/* ==========================================
   14. WHATSAPP VALIDATION
========================================== */

async function getValidWhatsAppNumber() {

    if (!whatsappInput || !whatsappInput.value.trim()) {
        throw new Error(
            "Enter your active WhatsApp number."
        );
    }

    if (!whatsappPhone) {
        throw new Error(
            "Phone number selector failed to load. Refresh and try again."
        );
    }

    try {
        await whatsappPhone.promise;
    } catch (error) {
        throw new Error(
            "Phone validation could not load. Check your internet connection."
        );
    }

    if (!whatsappPhone.isValidNumber()) {
        throw new Error(
            "Enter a valid WhatsApp number for the selected country."
        );
    }

    return whatsappPhone.getNumber();
}

/* ==========================================
   15. SIGNUP FORM SUBMISSION
========================================== */

signUpForm.addEventListener(
    "submit",
    async function (event) {

        event.preventDefault();

        clearAuthMessage();

        const signUpButton =
            document.getElementById("signUpButton");

        const username =
            document.getElementById("signUpUsername")
                .value.trim();

        const email =
            document.getElementById("signUpEmail")
                .value.trim().toLowerCase();

        const password =
            document.getElementById("signUpPassword")
                .value;

        const confirmPassword =
            document.getElementById("confirmPassword")
                .value;

        const acceptTerms =
            document.getElementById("acceptTerms");

        if (username.length < 3) {

            showAuthMessage(
                "Your username must contain at least 3 characters."
            );

            return;

        }

        if (username.length > 30) {

            showAuthMessage(
                "Your username cannot exceed 30 characters."
            );

            return;

        }

        if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {

            showAuthMessage(
                "Use only letters, numbers, dots, underscores or hyphens in your username."
            );

            return;

        }

        const passwordError =
            validateNewPassword(password);

        if (passwordError) {

            showAuthMessage(passwordError);

            return;

        }

        if (password !== confirmPassword) {

            showAuthMessage(
                "Your passwords do not match."
            );

            return;

        }

        if (!acceptTerms.checked) {

            showAuthMessage(
                "Please accept the Terms and Conditions to continue."
            );

            return;

        }

        let whatsapp;

        try {

            whatsapp = await getValidWhatsAppNumber();

        } catch (error) {

            showAuthMessage(error.message);

            return;

        }

        setButtonLoading(
            signUpButton,
            true,
            "Creating account..."
        );

        try {

            const { data, error } =
                await supabaseClient.auth.signUp({

                    email: email,

                    password: password,

                    options: {

                        data: {
                            username: username,
                            whatsapp: whatsapp
                        },

                        emailRedirectTo:
                            window.location.origin +
                            "/auth.html"

                    }

                });

            if (error) {
                throw error;
            }

            if (data.session) {

                showAuthMessage(
                    "Your account has been created. Please wait while we check your account.",
                    "success"
                );

                await checkUserAccess(data.session.user);

                return;

            }

            showAuthMessage(
                "Account created successfully. Check your email and confirm your address before signing in.",
                "success"
            );

            signUpForm.reset();

            if (whatsappPhone) {
                whatsappPhone.setNumber("");
            }

            if (strengthBar) {
                strengthBar.style.width = "0%";
            }

            if (strengthText) {
                strengthText.textContent =
                    "Use at least 8 characters.";
            }

            showSignIn();

            showAuthMessage(
                "Check your email for the LifeTrack confirmation link. Confirm your email before signing in.",
                "success"
            );

        } catch (error) {

            console.error("LifeTrack signup error:", error);

            showAuthMessage(
                error.message ||
                "We could not create your account. Please try again."
            );

        } finally {

            setButtonLoading(
                signUpButton,
                false
            );

        }

    }
);


/* ==========================================
   END OF PART 2
========================================== */

/* ==========================================
   PART 3: SIGN IN AND PLAN ACCESS
========================================== */


/* ==========================================
   16. CHECK SUBSCRIPTION AND ROUTE USER
========================================== */

async function checkUserAccess(user) {

    if (!user) {

        window.location.replace("auth.html");
        return;

    }


    /* EMAIL VERIFICATION CHECK */

    if (!user.email_confirmed_at) {

        showAuthMessage(
            "Please confirm your email address before continuing."
        );

        await supabaseClient.auth.signOut();

        return;

    }
       /* =====================================
       ADMIN AUTHORIZATION CHECK
    ===================================== */

    if (
        user.email?.toLowerCase() ===
        "techpotter4@gmail.com"
    ) {

        const {
            data: isAdmin,
            error: adminError
        } = await supabaseClient.rpc(
            "is_lifetrack_admin"
        );

        if (adminError) {

            console.error(
                "Admin authorization check failed:",
                adminError
            );

            showAuthMessage(
                "We could not verify administrator access. Please try again."
            );

            return;

        }

        if (isAdmin === true) {

            window.location.replace("admin.html");
            return;

        }

        showAuthMessage(
            "This account is not registered as a LifeTrack administrator."
        );

        return;

    }


    /* CHECK USER SUBSCRIPTION */

    const { data: subscription, error } =
        await supabaseClient
            .from("subscriptions")
            .select("plan, status, starts_at, ends_at")
            .eq("user_id", user.id)
            .maybeSingle();


    if (error) {

        console.error(
            "Subscription lookup error:",
            error
        );

        showAuthMessage(
            "We could not verify your subscription. Please try again."
        );

        return;

    }


    /* NO SUBSCRIPTION */

    if (!subscription) {

        window.location.replace("pay.html");
        return;

    }


    /* CHECK SUBSCRIPTION STATUS */

    if (subscription.status !== "active") {

        window.location.replace("pay.html");
        return;

    }


    /* CHECK SUBSCRIPTION START DATE */

    const now = new Date();

    if (
        subscription.starts_at &&
        new Date(subscription.starts_at) > now
    ) {

        window.location.replace("pay.html");
        return;

    }


    /* CHECK SUBSCRIPTION EXPIRY */

    if (
        subscription.ends_at &&
        new Date(subscription.ends_at) <= now
    ) {

        window.location.replace("pay.html");
        return;

    }


    /* VALIDATE PLAN */

    const allowedPlans = [
        "standard",
        "advanced",
        "pro"
    ];

    if (!allowedPlans.includes(subscription.plan)) {

        showAuthMessage(
            "Your subscription plan could not be verified. Contact support."
        );

        return;

    }


    /*
       The dashboard must independently fetch this
       subscription from Supabase and enforce feature
       permissions using secure backend policies.
    */

    window.location.replace("dashboard.html");

}


/* ==========================================
   17. SIGN IN FORM
========================================== */

signInForm.addEventListener(
    "submit",
    async function (event) {

        event.preventDefault();

        clearAuthMessage();

        const signInButton =
            document.getElementById("signInButton");

        const email =
            document.getElementById("signInEmail")
                .value.trim().toLowerCase();

        const password =
            document.getElementById("signInPassword")
                .value;

        setButtonLoading(
            signInButton,
            true,
            "Signing in..."
        );

        try {

            const { data, error } =
                await supabaseClient.auth.signInWithPassword({

                    email: email,
                    password: password

                });

            if (error) {
                throw error;
            }

            if (!data.user) {

                throw new Error(
                    "We could not verify your account."
                );

            }

            await checkUserAccess(data.user);

        } catch (error) {

            console.error(
                "LifeTrack sign-in error:",
                error
            );

            showAuthMessage(
                error.message ||
                "Sign in failed. Check your email and password."
            );

        } finally {

            setButtonLoading(
                signInButton,
                false
            );

        }

    }
);


/* ==========================================
   18. GOOGLE AND GITHUB AUTHENTICATION
========================================== */

async function signInWithProvider(provider, button) {

    clearAuthMessage();

    if (button) {
        button.disabled = true;
    }

    try {

        const { error } =
            await supabaseClient.auth.signInWithOAuth({

                provider: provider,

                options: {

                    redirectTo:
                        window.location.origin +
                        "/auth.html"

                }

            });

        if (error) {
            throw error;
        }

    } catch (error) {

        console.error(
            provider + " authentication error:",
            error
        );

        showAuthMessage(
            error.message ||
            "Unable to sign in with " + provider + "."
        );

        if (button) {
            button.disabled = false;
        }

    }

}


const googleSignIn =
    document.getElementById("googleSignIn");

const githubSignIn =
    document.getElementById("githubSignIn");


if (googleSignIn) {

    googleSignIn.addEventListener(
        "click",
        function () {

            signInWithProvider(
                "google",
                googleSignIn
            );

        }
    );

}


if (githubSignIn) {

    githubSignIn.addEventListener(
        "click",
        function () {

            signInWithProvider(
                "github",
                githubSignIn
            );

        }
    );

}


/* ==========================================
   19. RESTORE EXISTING SESSION
========================================== */

async function checkExistingSession() {

    try {

        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        if (data.session && data.session.user) {

            await checkUserAccess(data.session.user);

        } else {

            hideAuthLoader();

        }

    } catch (error) {

        console.error(
            "Session verification error:",
            error
        );

        showAuthMessage(
            "We could not verify your session. Please sign in again."
        );

        hideAuthLoader();

    }

}


/* ==========================================
   20. AUTHENTICATION STATE CHANGES
========================================== */

supabaseClient.auth.onAuthStateChange(
    function (event, session) {

        if (
            event === "SIGNED_IN" &&
            session &&
            session.user
        ) {

            /*
               SIGNED_IN is also fired during page
               initialization. The session check above
               handles the initial session separately.
            */

        }

    }
);


/* ==========================================
   21. INITIALIZE AUTHENTICATION
========================================== */

checkExistingSession();


/* ==========================================
   END OF LIFETRACK AUTHENTICATION
========================================== */
