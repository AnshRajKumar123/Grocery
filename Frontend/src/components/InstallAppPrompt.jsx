import React, { useState, useEffect } from "react";
import { Download, X, Share } from "lucide-react";
import { WebImage } from "../assets/asset";
import "../styles/InstallAppPrompt.css";

const DISMISS_KEY = "ksm_install_dismissed";

export default function InstallAppPrompt() {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [isVisible, setIsVisible] = useState(false);
    const [isIos, setIsIos] = useState(false);
    const [showIosGuide, setShowIosGuide] = useState(false);

    useEffect(() => {
        const isStandalone =
            window.matchMedia("(display-mode: fullscreen)").matches ||
            window.matchMedia("(display-mode: standalone)").matches ||
            window.navigator.standalone === true;

        const isMobile = window.innerWidth <= 768;
        const wasDismissed = sessionStorage.getItem(DISMISS_KEY) === "true";

        if (isStandalone || !isMobile || wasDismissed) return;

        const ua = window.navigator.userAgent.toLowerCase();
        const iosDevice = /iphone|ipad|ipod/.test(ua);
        setIsIos(iosDevice);

        // On iOS Safari there is no beforeinstallprompt event
        if (iosDevice) {
            const timer = setTimeout(() => setIsVisible(true), 1200);
            return () => clearTimeout(timer);
        }

        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
            setIsVisible(true);
        };

        const handleAppInstalled = () => {
            setIsVisible(false);
            setDeferredPrompt(null);
        };

        window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
        window.addEventListener("appinstalled", handleAppInstalled);

        return () => {
            window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
            window.removeEventListener("appinstalled", handleAppInstalled);
        };
    }, []);

    const handleInstallClick = async () => {
        if (isIos) {
            setShowIosGuide(true);
            return;
        }
        if (!deferredPrompt) return;

        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === "accepted") {
            setIsVisible(false);
        }
        setDeferredPrompt(null);
    };

    const handleLaterClick = () => {
        sessionStorage.setItem(DISMISS_KEY, "true");
        setIsVisible(false);
    };

    if (!isVisible) return null;

    return (
        <div className="ksm-pwa-backdrop" onClick={handleLaterClick}>
            <div
                className="ksm-pwa-card"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label="Install Kisan SuperMall App"
            >
                <button
                    type="button"
                    className="ksm-pwa-close"
                    onClick={handleLaterClick}
                    aria-label="Dismiss install prompt"
                >
                    <X size={18} />
                </button>

                <div className="ksm-pwa-header">
                    <div className="ksm-pwa-logo">
                        <img src={WebImage.WebsiteLogo} alt="Kisan SuperMall" />
                    </div>
                    <div>
                        <h4>Install Kisan SuperMall</h4>
                        <p>Get the full-screen app experience with no browser bar &amp; faster checkout.</p>
                    </div>
                </div>

                {showIosGuide ? (
                    <div className="ksm-pwa-ios-guide">
                        <Share size={16} />
                        <span>
                            Tap the <strong>Share</strong> button in Safari, then choose{" "}
                            <strong>Add to Home Screen</strong>.
                        </span>
                    </div>
                ) : null}

                <div className="ksm-pwa-actions">
                    <button
                        type="button"
                        className="ksm-pwa-later-btn"
                        onClick={handleLaterClick}
                    >
                        Later
                    </button>
                    <button
                        type="button"
                        className="ksm-pwa-install-btn"
                        onClick={handleInstallClick}
                    >
                        <Download size={16} />
                        <span>{isIos ? "How to Install" : "Install App"}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}