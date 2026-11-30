
// ========================================
// LIFETRACK PASSWORD RECOVERY
// ========================================

const SUPABASE_URL = "https://kbehyxxpikalahqfrawr.supabase.co";

const SUPABASE_KEY = "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);


// ========================================
// ELEMENTS
// ========================================

const emailForm = document.getElementById("emailForm");
const passwordForm = document.getElementById("passwordForm");

const resetEmail = document.getElementById("resetEmail");

const newPassword = document.getElementById("newPassword");
const confirmNewPassword = document.getElementById("confirmNewPassword");

const sendResetButton = document.getElementById("sendResetButton");
const updatePasswordButton = document.getElementById("updatePasswordButton");

const resetMessage = document.getElementById("resetMessage");

const pageTitle = document.getElementById("pageTitle");
const pageDescription = document.getElementById("pageDescription");


// ========================================
// MESSAGE HANDLER
// ========================================

function showMessage(message, type) {
    resetMessage.textContent = message;

    resetMessage.className = "message " + type;

    resetMessage.hidden = false;
}

function hideMessage() {
    resetMessage.hidden = true;
    resetMessage.textContent = "";
}


// ========================================
// BUTTON LOADING
// ========================================

function setLoading(button, loading, text) {
    button.disabled = loading;

    if (loading) {
        button.innerHTML =
            '<i class="fa-solid fa-spinner fa-spin"></i> Please wait...';
    } else {
        button.innerHTML = text;
    }
}


// ========================================
// PASSWORD VISIBILITY
// ========================================

document.querySelectorAll(".password-toggle").forEach(button => {
    button.addEventListener("click", () => {
        const targetId = button.dataset.target;
        const input = document.getElementById(targetId);

        if (!input) return;

        const isPassword = input.type === "password";

        input.type = isPassword ? "text" : "password";

        button.innerHTML = isPassword
            ? '<i class="fa-regular fa-eye-slash"></i>'
            : '<i class="fa-regular fa-eye"></i>';
    });
});


// ========================================
// PASSWORD VALIDATION
// ========================================

function isStrongPassword(password) {
    const requirements = [
        password.length >= 8,
        /[A-Z]/.test(password),
        /[a-z]/.test(password),
        /[0-9]/.test(password),
        /[^A-Za-z0-9]/.test(password)
    ];

    return requirements.every(Boolean);
}


// ========================================
// SEND RESET EMAIL
// ========================================

emailForm.addEventListener("submit", async event => {
    event.preventDefault();

    hideMessage();

    const email = resetEmail.value.trim();

    if (!email) {
        showMessage("Please enter your email address.", "error");
        return;
    }

    setLoading(
        sendResetButton,
        true,
        'Send Reset Link <i class="fa-solid fa-arrow-right"></i>'
    );

    try {
        const redirectUrl =
            window.location.origin +
            window.location.pathname +
            "?mode=reset";

        const { error } =
            await supabaseClient.auth.resetPasswordForEmail(
                email,
                {
                    redirectTo: redirectUrl
                }
            );

        if (error) {
            throw error;
        }

        showMessage(
            "If an account exists for that email, a password reset link will be sent. Check your inbox and spam folder.",
            "success"
        );

    } catch (error) {
        showMessage(
            error.message || "Unable to send the reset email. Please try again.",
            "error"
        );

    } finally {
        setLoading(
            sendResetButton,
            false,
            'Send Reset Link <i class="fa-solid fa-arrow-right"></i>'
        );
    }
});


// ========================================
// SHOW NEW PASSWORD FORM
// ========================================

function showPasswordForm() {
    emailForm.hidden = true;
    passwordForm.hidden = false;

    pageTitle.textContent = "Create new password";

    pageDescription.textContent =
        "Choose a strong new password for your LifeTrack account.";

    hideMessage();
}


// ========================================
// UPDATE PASSWORD
// ========================================

passwordForm.addEventListener("submit", async event => {
    event.preventDefault();

    hideMessage();

    const password = newPassword.value;
    const confirmation = confirmNewPassword.value;

    if (!isStrongPassword(password)) {
        showMessage(
            "Use at least 8 characters, including uppercase, lowercase, a number and a special character.",
            "error"
        );

        return;
    }

    if (password !== confirmation) {
        showMessage(
            "Your passwords do not match.",
            "error"
        );

        return;
    }

    setLoading(
        updatePasswordButton,
        true,
        'Update Password <i class="fa-solid fa-arrow-right"></i>'
    );

    try {
        const { data, error } =
            await supabaseClient.auth.updateUser({
                password: password
            });

        if (error) {
            throw error;
        }

        if (!data.user) {
            throw new Error("Password could not be updated.");
        }

        showMessage(
            "Your password has been updated successfully. You can now sign in with your new password.",
            "success"
        );

        passwordForm.reset();

        updatePasswordButton.disabled = true;

        setTimeout(() => {
            window.location.href = "auth.html";
        }, 2500);

    } catch (error) {
        showMessage(
            error.message || "Unable to update your password. Please try again.",
            "error"
        );

    } finally {
        if (!updatePasswordButton.disabled) {
            setLoading(
                updatePasswordButton,
                false,
                'Update Password <i class="fa-solid fa-arrow-right"></i>'
            );
        }
    }
});


// ========================================
// CHECK RECOVERY SESSION
// ========================================

async function checkRecoverySession() {
    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error) {
        showMessage(
            "Unable to verify your recovery link. Please request a new one.",
            "error"
        );

        return;
    }

    const session = data.session;

    const recoveryMode =
        new URLSearchParams(window.location.search)
            .get("mode") === "reset";

    if (session && recoveryMode) {
        showPasswordForm();
        return;
    }

    if (recoveryMode && !session) {
        showMessage(
            "This recovery link is invalid or has expired. Please request a new password reset email.",
            "error"
        );
    }
}


// ========================================
// AUTHENTICATION EVENTS
// ========================================

supabaseClient.auth.onAuthStateChange(
    (event, session) => {

        if (event === "PASSWORD_RECOVERY" && session) {
            showPasswordForm();
        }

    }
);


// ========================================
// INITIALIZE
// ========================================

checkRecoverySession();
