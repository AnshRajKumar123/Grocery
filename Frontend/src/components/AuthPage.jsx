import React, { useState, useEffect } from "react";
import "../styles/AuthAndProfile.css";
import { apiService } from "../services/api";
import {
    User,
    Mail,
    Lock,
    Phone,
    ArrowLeft,
    ArrowRight,
    ShieldCheck,
    CheckCircle2,
    Clock,
    Loader2,
    Eye,
    EyeOff,
    Check,
    AlertCircle,
    ShoppingBag
} from "lucide-react";

export default function AuthPage({ onLoginSuccess, onBackToStore }) {
    const [authMode, setAuthMode] = useState("signin");
    const [signUpStep, setSignUpStep] = useState(1);

    // Sign In states
    const [signInEmail, setSignInEmail] = useState("");
    const [signInPassword, setSignInPassword] = useState("");
    const [showSignInPassword, setShowSignInPassword] = useState(false);
    const [loginNotice, setLoginNotice] = useState("");

    // Sign Up states
    const [regName, setRegName] = useState("");
    const [regEmail, setRegEmail] = useState("");
    const [regPhone, setRegPhone] = useState("");
    const [regPassword, setRegPassword] = useState("");
    const [showRegPassword, setShowRegPassword] = useState(false);
    const [signUpNotice, setSignUpNotice] = useState("");
    const [successBanner, setSuccessBanner] = useState("");

    // OTP states
    const [otp, setOtp] = useState("");
    const [generatedOtp, setGeneratedOtp] = useState("");

    // Lockout & Loading states
    const [lockoutTimer, setLockoutTimer] = useState(0);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Real-time inline password rules (validates as user types)
    const passwordRules = [
        {
            id: "length",
            label: "8+ characters",
            met: regPassword.length >= 8
        },
        {
            id: "number",
            label: "A number",
            met: /\d/.test(regPassword)
        },
        {
            id: "symbol",
            label: "A symbol",
            met: /[^A-Za-z0-9]/.test(regPassword)
        }
    ];

    const isRegPasswordValid = passwordRules.every((rule) => rule.met);

    useEffect(() => {
        if (authMode === "signin") {
            setLockoutTimer(0);
            setLoginNotice("");
        } else {
            setSignUpNotice("");
        }
    }, [authMode]);

    useEffect(() => {
        if (lockoutTimer <= 0) return;
        const interval = setInterval(() => {
            setLockoutTimer((prev) => {
                if (prev <= 1) {
                    setLoginNotice("");
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(interval);
    }, [lockoutTimer]);

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, "0");
        const s = (seconds % 60).toString().padStart(2, "0");
        return `${m}:${s}`;
    };

    // ==========================================
    // DIRECT LOGIN HANDLER
    // ==========================================
    const handleSignIn = async (e) => {
        e.preventDefault();
        if (lockoutTimer > 0 || isSubmitting) return;

        if (!signInEmail || !signInPassword) {
            setLoginNotice("Please provide both email and password.");
            return;
        }

        setIsSubmitting(true);
        setLoginNotice("");
        setSuccessBanner("");
        try {
            const response = await apiService.login(signInEmail, signInPassword);

            if (response.ok) {
                setLockoutTimer(0);
                setLoginNotice("");
                onLoginSuccess(response.data.user, response.data.token);
            } else {
                const msg = response.data.message || "Login failed";
                setLoginNotice(msg);
                if (response.status === 429 || response.status === 403) {
                    setLockoutTimer(900); // 15 mins
                }
            }
        } catch (error) {
            setLoginNotice("An error occurred during login. Please check server.");
        } finally {
            setIsSubmitting(false);
        }
    };

    // ==========================================
    // REGISTRATION HANDLERS (With OTP)
    // ==========================================
    const handleSignUpInitiate = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setSignUpNotice("");

        if (!regName.trim() || !regEmail.trim() || !regPhone || !regPassword) {
            setSignUpNotice("Please fill in all registration fields.");
            return;
        }

        if (!/^\d{10}$/.test(regPhone)) {
            setSignUpNotice("Mobile number must be exactly 10 digits.");
            return;
        }

        if (!isRegPasswordValid) {
            setSignUpNotice("Please complete all password requirements below.");
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await apiService.sendRegisterOtp(regEmail);
            if (response.ok) {
                setGeneratedOtp(response.data.otp);
                setSignUpStep(2);
            } else {
                setSignUpNotice(response.data.message || "Failed to send OTP");
            }
        } catch (error) {
            setSignUpNotice("An error occurred. Please check server.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleVerifyRegisterOtpAndCreate = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setSignUpNotice("");

        if (!/^\d{10}$/.test(regPhone)) {
            setSignUpNotice("Mobile number must be exactly 10 digits.");
            return;
        }

        if (otp !== generatedOtp.toString()) {
            setSignUpNotice("Invalid OTP Code. Please check your email.");
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await apiService.register({
                name: regName,
                email: regEmail,
                phone: regPhone,
                password: regPassword
            });
            if (response.ok) {
                setOtp("");
                setRegPhone("");
                setRegPassword("");
                setSignInEmail(regEmail);
                setAuthMode("signin");
                setSignUpStep(1);
                setSuccessBanner("Account created successfully! Sign in to continue.");
            } else {
                setSignUpNotice(response.data.message || "Registration failed");
            }
        } catch (error) {
            setSignUpNotice("An error occurred during registration.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const showTabs = authMode === "signin" || (authMode === "signup" && signUpStep === 1);

    return (
        <div className="auth-page-canvas">
            {/* Minimal Top Bar with Only Back Button */}
            <div className="auth-minimal-topbar">
                <button
                    type="button"
                    className="auth-back-pill-btn"
                    onClick={onBackToStore}
                    disabled={isSubmitting}
                >
                    <ArrowLeft size={16} />
                    <span>Back to Store</span>
                </button>
            </div>

            <div className="auth-card-container">
                <div className="auth-brand-emblem">
                    <ShoppingBag size={24} />
                </div>

                <div className="auth-header-block">
                    <h2>
                        {authMode === "signin"
                            ? "Welcome back"
                            : signUpStep === 1
                            ? "Create your account"
                            : "Verify your email"}
                    </h2>
                    <p>
                        {authMode === "signin"
                            ? "Sign in to Kisan SuperMall for fast checkout & live order tracking"
                            : signUpStep === 1
                            ? "Join Kisan & Parivaar SuperMall for wholesale & retail doorstep delivery"
                            : `Enter the 6-digit verification code sent to ${regEmail}`}
                    </p>
                </div>

                {showTabs && (
                    <div className="auth-tabs-nav">
                        <button
                            type="button"
                            className={`auth-tab-btn ${authMode === "signin" ? "active" : ""}`}
                            disabled={isSubmitting}
                            onClick={() => {
                                setAuthMode("signin");
                                setOtp("");
                                setSuccessBanner("");
                            }}
                        >
                            Sign In
                        </button>
                        <button
                            type="button"
                            className={`auth-tab-btn ${authMode === "signup" ? "active" : ""}`}
                            disabled={isSubmitting}
                            onClick={() => {
                                setAuthMode("signup");
                                setSignUpStep(1);
                                setOtp("");
                                setSuccessBanner("");
                            }}
                        >
                            Sign Up
                        </button>
                    </div>
                )}

                {successBanner && (
                    <div className="auth-banner success">
                        <CheckCircle2 size={16} />
                        <span>{successBanner}</span>
                    </div>
                )}

                {/* ========================================== */}
                {/* DIRECT SIGN IN FLOW */}
                {/* ========================================== */}
                {authMode === "signin" ? (
                    <form onSubmit={handleSignIn} className="auth-form-cluster">
                        {loginNotice && (
                            <div className="auth-banner error">
                                <AlertCircle size={16} />
                                <span>{loginNotice}</span>
                            </div>
                        )}

                        <div className="input-field-group">
                            <label>Email Address</label>
                            <div className="input-wrapper">
                                <Mail size={16} className="field-icon" />
                                <input
                                    type="email"
                                    placeholder="name@gmail.com"
                                    value={signInEmail}
                                    onChange={(e) => setSignInEmail(e.target.value)}
                                    autoComplete="email"
                                    disabled={isSubmitting}
                                    required
                                />
                            </div>
                        </div>

                        <div className="input-field-group">
                            <label>Password</label>
                            <div className="input-wrapper has-toggle">
                                <Lock size={16} className="field-icon" />
                                <input
                                    type={showSignInPassword ? "text" : "password"}
                                    placeholder="Enter your password"
                                    value={signInPassword}
                                    onChange={(e) => setSignInPassword(e.target.value)}
                                    autoComplete="current-password"
                                    disabled={isSubmitting}
                                    required
                                />
                                <button
                                    type="button"
                                    className="password-eye-btn"
                                    onClick={() => setShowSignInPassword((prev) => !prev)}
                                    aria-label={showSignInPassword ? "Hide password" : "Show password"}
                                    tabIndex={-1}
                                >
                                    {showSignInPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="btn-auth-submit"
                            disabled={lockoutTimer > 0 || isSubmitting}
                        >
                            {lockoutTimer > 0 ? (
                                <>
                                    <Clock size={16} /> Try again in {formatTime(lockoutTimer)}
                                </>
                            ) : isSubmitting ? (
                                <>
                                    <Loader2 size={16} className="spin-icon" /> Signing in...
                                </>
                            ) : (
                                <>
                                    Sign In <ArrowRight size={16} />
                                </>
                            )}
                        </button>

                        <div className="auth-toggle-note">
                            Don't have an account yet?{" "}
                            <span onClick={() => !isSubmitting && setAuthMode("signup")}>
                                Create account
                            </span>
                        </div>
                    </form>
                ) : signUpStep === 1 ? (
                    /* ========================================== */
                    /* SIGN UP STEP 1: LIVE INLINE VALIDATION */
                    /* ========================================== */
                    <form onSubmit={handleSignUpInitiate} className="auth-form-cluster">
                        {signUpNotice && (
                            <div className="auth-banner error">
                                <AlertCircle size={16} />
                                <span>{signUpNotice}</span>
                            </div>
                        )}

                        <div className="input-field-group">
                            <label>Full Name</label>
                            <div className="input-wrapper">
                                <User size={16} className="field-icon" />
                                <input
                                    type="text"
                                    placeholder="e.g. Golu Kumar"
                                    value={regName}
                                    onChange={(e) => setRegName(e.target.value)}
                                    autoComplete="name"
                                    disabled={isSubmitting}
                                    required
                                />
                            </div>
                        </div>

                        <div className="input-field-group">
                            <label>Email Address</label>
                            <div className="input-wrapper">
                                <Mail size={16} className="field-icon" />
                                <input
                                    type="email"
                                    placeholder="golu@gmail.com"
                                    value={regEmail}
                                    onChange={(e) => setRegEmail(e.target.value)}
                                    autoComplete="email"
                                    disabled={isSubmitting}
                                    required
                                />
                            </div>
                        </div>

                        <div className="input-field-group">
                            <label>Mobile Number</label>
                            <div className="input-wrapper">
                                <Phone size={16} className="field-icon" />
                                <input
                                    type="tel"
                                    inputMode="numeric"
                                    pattern="\d{10}"
                                    placeholder="10-digit mobile number"
                                    value={regPhone}
                                    onChange={(e) =>
                                        setRegPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                                    }
                                    minLength="10"
                                    maxLength="10"
                                    autoComplete="tel"
                                    disabled={isSubmitting}
                                    required
                                />
                            </div>
                        </div>

                        <div className="input-field-group">
                            <label>Password</label>
                            <div className="input-wrapper has-toggle">
                                <Lock size={16} className="field-icon" />
                                <input
                                    type={showRegPassword ? "text" : "password"}
                                    placeholder="Create a strong password"
                                    value={regPassword}
                                    onChange={(e) => {
                                        setRegPassword(e.target.value);
                                        if (signUpNotice) setSignUpNotice("");
                                    }}
                                    autoComplete="new-password"
                                    disabled={isSubmitting}
                                    required
                                />
                                <button
                                    type="button"
                                    className="password-eye-btn"
                                    onClick={() => setShowRegPassword((prev) => !prev)}
                                    aria-label={showRegPassword ? "Hide password" : "Show password"}
                                    tabIndex={-1}
                                >
                                    {showRegPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>

                            {/* Live Inline Password Validation Checklist */}
                            <ul className="password-rules-list" aria-live="polite">
                                {passwordRules.map((rule) => (
                                    <li
                                        key={rule.id}
                                        className={`password-rule-item ${rule.met ? "met" : ""}`}
                                    >
                                        <span className="rule-status-circle">
                                            {rule.met && <Check size={11} strokeWidth={3} />}
                                        </span>
                                        <span>{rule.label}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <button
                            type="submit"
                            className="btn-auth-submit"
                            disabled={isSubmitting || !isRegPasswordValid}
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 size={16} className="spin-icon" /> Sending OTP...
                                </>
                            ) : (
                                <>
                                    Create Account <ArrowRight size={16} />
                                </>
                            )}
                        </button>

                        <div className="auth-toggle-note">
                            Already have an account?{" "}
                            <span onClick={() => !isSubmitting && setAuthMode("signin")}>
                                Sign in here
                            </span>
                        </div>
                    </form>
                ) : (
                    /* ========================================== */
                    /* SIGN UP STEP 2: VERIFY OTP */
                    /* ========================================== */
                    <form onSubmit={handleVerifyRegisterOtpAndCreate} className="auth-form-cluster">
                        {signUpNotice && (
                            <div className="auth-banner error">
                                <AlertCircle size={16} />
                                <span>{signUpNotice}</span>
                            </div>
                        )}

                        <div className="otp-verification-box">
                            <div className="otp-icon-circle">
                                <ShieldCheck size={26} />
                            </div>
                            <h4>Check your inbox</h4>
                            <p>
                                We sent a 6-digit code to <strong>{regEmail}</strong>
                            </p>
                        </div>

                        <div className="input-field-group">
                            <label>Verification Code</label>
                            <div className="input-wrapper">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="000000"
                                    value={otp}
                                    onChange={(e) =>
                                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                                    }
                                    maxLength="6"
                                    autoComplete="one-time-code"
                                    disabled={isSubmitting}
                                    className="otp-code-input"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="btn-auth-submit"
                            disabled={isSubmitting || otp.length < 6}
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 size={16} className="spin-icon" /> Creating Account...
                                </>
                            ) : (
                                <>
                                    Verify & Create Account <CheckCircle2 size={16} />
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            className="auth-secondary-link-btn"
                            disabled={isSubmitting}
                            onClick={() => {
                                setSignUpStep(1);
                                setOtp("");
                                setSignUpNotice("");
                            }}
                        >
                            Edit email or details
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}