import React, { useState, useEffect, useMemo } from "react";
import {
    Search,
    Users,
    Unlock,
    Lock,
    Phone,
    MapPin,
    ShoppingBag,
    IndianRupee
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import "../adminStyles/AdminCustomersPage.css";

export default function AdminCustomersPage({ onUnauthorized }) {
    const [customers, setCustomers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filterType, setFilterType] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");

    useEffect(() => {
        const loadCustomers = async () => {
            setIsLoading(true);
            try {
                const res = await adminApiService.getCustomers();
                if (res.ok) {
                    setCustomers(res.data.customers || []);
                } else if (res.status === 401 || res.status === 403) {
                    onUnauthorized();
                }
            } catch (err) {
                console.error("Failed to fetch customers:", err);
            } finally {
                setIsLoading(false);
            }
        };
        loadCustomers();
    }, []);

    const filteredCustomers = useMemo(() => {
        return customers
            .filter((c) => {
                if (filterType === "udhar" && !c.isUdharUnlocked) return false;
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                return (
                    c.name?.toLowerCase().includes(q) ||
                    c.email?.toLowerCase().includes(q) ||
                    c.phone?.includes(q)
                );
            })
            .sort((a, b) => b.totalSpent - a.totalSpent);
    }, [customers, filterType, searchQuery]);

    return (
        <div className="ac-page-stack">
            <div className="ac-toolbar-card">
                <div className="ac-filter-pills">
                    <button
                        type="button"
                        className={`ac-pill-btn ${filterType === "all" ? "active" : ""}`}
                        onClick={() => setFilterType("all")}
                    >
                        All Customers ({customers.length})
                    </button>
                    <button
                        type="button"
                        className={`ac-pill-btn ${filterType === "udhar" ? "active" : ""}`}
                        onClick={() => setFilterType("udhar")}
                    >
                        Udhar Unlocked ({customers.filter((c) => c.isUdharUnlocked).length})
                    </button>
                </div>

                <div className="ac-search-box">
                    <Search size={15} />
                    <input
                        type="text"
                        placeholder="Search name, email, or mobile..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {isLoading ? (
                <div className="ac-grid">
                    {[1, 2, 3, 4].map((n) => (
                        <div
                            key={n}
                            className="skeleton-box"
                            style={{ height: "190px", borderRadius: "18px" }}
                        />
                    ))}
                </div>
            ) : filteredCustomers.length === 0 ? (
                <div className="ac-empty-card">
                    <Users size={36} color="#94a3b8" />
                    <h4>No Customers Found</h4>
                    <p>No customer accounts match your current filter.</p>
                </div>
            ) : (
                <div className="ac-grid">
                    {filteredCustomers.map((cust) => {
                        const primaryAddr = cust.addresses?.[0];
                        return (
                            <article key={cust._id} className="ac-customer-card">
                                <div className="ac-card-head">
                                    <div className="ac-avatar">
                                        {(cust.name || "U").charAt(0).toUpperCase()}
                                    </div>
                                    <div className="ac-identity">
                                        <h4>{cust.name || "Customer"}</h4>
                                        <span>{cust.email}</span>
                                    </div>
                                    <span
                                        className={`ac-udhar-pill ${
                                            cust.isUdharUnlocked ? "unlocked" : "locked"
                                        }`}
                                    >
                                        {cust.isUdharUnlocked ? (
                                            <>
                                                <Unlock size={11} /> Udhar Active
                                            </>
                                        ) : (
                                            <>
                                                <Lock size={11} /> {cust.validOrders}/10 Orders
                                            </>
                                        )}
                                    </span>
                                </div>

                                <div className="ac-metrics-strip">
                                    <div>
                                        <span>
                                            <ShoppingBag size={12} /> Orders
                                        </span>
                                        <strong>{cust.validOrders}</strong>
                                    </div>
                                    <div>
                                        <span>
                                            <IndianRupee size={12} /> Total Spend
                                        </span>
                                        <strong>₹{cust.totalSpent.toLocaleString("en-IN")}</strong>
                                    </div>
                                    <div>
                                        <span>Joined</span>
                                        <strong>
                                            {new Date(cust.createdAt).toLocaleDateString("en-IN", {
                                                day: "2-digit",
                                                month: "short"
                                            })}
                                        </strong>
                                    </div>
                                </div>

                                <div className="ac-contact-footer">
                                    <span>
                                        <Phone size={12} /> {cust.phone || "No phone"}
                                    </span>
                                    {primaryAddr && (
                                        <span>
                                            <MapPin size={12} /> {primaryAddr.city} -{" "}
                                            {primaryAddr.pincode}
                                        </span>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}