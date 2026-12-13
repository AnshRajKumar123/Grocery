import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
    ShieldCheck,
    KeyRound,
    Mail,
    Lock,
    Eye,
    EyeOff,
    ArrowRight,
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    Loader2
} from "lucide-react";
import { adminApiService, ADMIN_TOKEN_KEY } from "../services/adminApi";
import "../adminStyles/AdminLoginPage.css";

export default function AdminLoginPage({ onAdminLoginSuccess, onBackToStore }) {
    const location = useLocation();

    // Step 1: Portal Gate Key | Step 2: Admin Credentials
    const [gateKey, setGateKey] = useState("");
    const [showGateKey, setShowGateKey] = useState(false);
    const [gateToken, setGateToken] = useState("");
    const [isVerifyingGate, setIsVerifyingGate] = useState(false);

    // Step 2: Email & Password
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Optional private bookmark support: /ksm-vault-portal?key=YOUR_KEY
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const queryKey = params.get("key");
        if (!queryKey) return;

        // Immediately strip ?key=... from the browser URL bar
        window.history.replaceState({}, document.title, location.pathname);

        const autoUnlockGate = async () => {
            setIsVerifyingGate(true);
            try {
                const res = await adminApiService.verifyGate(queryKey);
                if (res.ok && res.data?.gateToken) {
                    setGateToken(res.data.gateToken);
                } else {
                    setErrorMsg(res.data?.message || "Invalid portal access key.");
                }
            } catch {
                setErrorMsg("Unable to connect to verification server.");
            } finally {
                setIsVerifyingGate(false);
            }
        };

        autoUnlockGate();
    }, [location.pathname, location.search]);

    const handleVerifyGate = async (e) => {
        e.preventDefault();
        if (isVerifyingGate) return;
        setErrorMsg("");

        if (!gateKey.trim()) {
            setErrorMsg("Please enter the secret portal access key.");
            return;
        }

        setIsVerifyingGate(true);
        try {
            const res = await adminApiService.verifyGate(gateKey.trim());
            if (res.ok && res.data?.gateToken) {
                setGateToken(res.data.gateToken);
                setGateKey("");
            } else {
                setErrorMsg(res.data?.message || "Invalid portal access key.");
            }
        } catch {
            setErrorMsg("Unable to connect to the admin server.");
        } finally {
            setIsVerifyingGate(false);
        }
    };

    const handleSubmitLogin = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setErrorMsg("");

        if (!email.trim() || !password) {
            setErrorMsg("Please enter your admin email and password.");
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await adminApiService.login(email, password, gateToken);
            if (res.ok && res.data?.token) {
                localStorage.setItem(ADMIN_TOKEN_KEY, res.data.token);
                onAdminLoginSuccess(res.data.admin);
            } else {
                if (res.status === 403) {
                    setGateToken("");
                }
                setErrorMsg(res.data?.message || "Invalid admin credentials.");
            }
        } catch {
            setErrorMsg("Unable to connect to the admin server.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="adm-login-canvas">
            <div className="adm-login-topbar">
                <button
                    type="button"
                    className="adm-back-store-btn"
                    onClick={onBackToStore}
                    disabled={isSubmitting || isVerifyingGate}
                >
                    <ArrowLeft size={16} />
                    <span>Back to Storefront</span>
                </button>
            </div>

            <div className="adm-login-card">
                <div className="adm-login-badge">
                    {gateToken ? <ShieldCheck size={26} /> : <KeyRound size={26} />}
                </div>

                <div className="adm-login-header">
                    <span className="adm-role-pill">
                        {gateToken ? "Step 2 of 2 · Verified Gate" : "Step 1 of 2 · Security Gate"}
                    </span>
                    <h2>{gateToken ? "Kisan SuperMall Admin" : "Authorized Access Only"}</h2>
                    <p>
                        {gateToken
                            ? "Enter your administrator credentials to open the dashboard."
                            : "Enter your private portal access key to unlock admin authentication."}
                    </p>
                </div>

                {errorMsg && (
                    <div className="adm-alert-banner error">
                        <AlertCircle size={16} />
                        <span>{errorMsg}</span>
                    </div>
                )}

                {!gateToken ? (
                    /* STEP 1: PORTAL ACCESS KEY GATE */
                    <form onSubmit={handleVerifyGate} className="adm-login-form">
                        <div className="adm-field-group">
                            <label>Portal Access Key</label>
                            <div className="adm-input-wrap has-toggle">
                                <KeyRound size={16} className="adm-field-icon" />
                                <input
                                    type={showGateKey ? "text" : "password"}
                                    placeholder="Enter secret access key"
                                    value={gateKey}
                                    onChange={(e) => setGateKey(e.target.value)}
                                    autoComplete="off"
                                    disabled={isVerifyingGate}
                                    required
                                />
                                <button
                                    type="button"
                                    className="adm-eye-btn"
                                    onClick={() => setShowGateKey((prev) => !prev)}
                                    aria-label={showGateKey ? "Hide key" : "Show key"}
                                    tabIndex={-1}
                                >
                                    {showGateKey ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="adm-submit-btn"
                            disabled={isVerifyingGate}
                        >
                            {isVerifyingGate ? (
                                <>
                                    <Loader2 size={17} className="adm-spin" />
                                    <span>Verifying Key...</span>
                                </>
                            ) : (
                                <>
                                    <span>Unlock Login Portal</span>
                                    <ArrowRight size={17} />
                                </>
                            )}
                        </button>
                    </form>
                ) : (
                    /* STEP 2: ADMIN EMAIL & PASSWORD */
                    <form onSubmit={handleSubmitLogin} className="adm-login-form">
                        <div className="adm-gate-verified-strip">
                            <CheckCircle2 size={15} />
                            <span>Security gate verified</span>
                            <button
                                type="button"
                                onClick={() => {
                                    setGateToken("");
                                    setErrorMsg("");
                                }}
                            >
                                Lock
                            </button>
                        </div>

                        <div className="adm-field-group">
                            <label>Admin Email</label>
                            <div className="adm-input-wrap">
                                <Mail size={16} className="adm-field-icon" />
                                <input
                                    type="email"
                                    placeholder="admin@kisansupermall.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    autoComplete="username"
                                    disabled={isSubmitting}
                                    required
                                />
                            </div>
                        </div>

                        <div className="adm-field-group">
                            <label>Security Password</label>
                            <div className="adm-input-wrap has-toggle">
                                <Lock size={16} className="adm-field-icon" />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    placeholder="Enter admin password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="current-password"
                                    disabled={isSubmitting}
                                    required
                                />
                                <button
                                    type="button"
                                    className="adm-eye-btn"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    tabIndex={-1}
                                >
                                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="adm-submit-btn"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 size={17} className="adm-spin" />
                                    <span>Authenticating...</span>
                                </>
                            ) : (
                                <>
                                    <span>Access Admin Dashboard</span>
                                    <ArrowRight size={17} />
                                </>
                            )}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}