"use client";

import React, { useState, useEffect } from "react";
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  getDocs,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { useOperations } from "../context/OperationsContext";
import { createStaffAccountWithAuth } from "../lib/db";
import {
  Users,
  Shield,
  Trash2,
  Plus,
  Pencil,
  X,
  CheckCircle2,
  AlertCircle,
  Save,
  Mail,
  User as UserIcon,
  AtSign,
  Lock,
  Loader2,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StaffUser {
  uid: string;
  email: string;
  role: string;
  displayName?: string;
  username?: string;
  permissions?: string[];
  createdAt?: any;
}

const ALL_PERMISSIONS = [
  { key: "manage_bookings", label: "Manage Bookings", desc: "Create, edit, cancel bookings" },
  { key: "edit_rooms", label: "Edit Rooms", desc: "Modify room rates and statuses" },
  { key: "view_reports", label: "View Reports", desc: "Access analytics & reports" },
  { key: "manage_guests", label: "Manage Guests", desc: "Edit guest profiles" },
  { key: "housekeeping", label: "Housekeeping", desc: "Manage housekeeping tasks" },
  { key: "manage_payments", label: "Manage Payments", desc: "Confirm & process payments" },
];

// ─── Sandbox helpers ──────────────────────────────────────────────────────────

const getSandboxStaff = (): StaffUser[] => {
  try {
    const raw = localStorage.getItem("see2ru_sandbox_staff");
    return raw ? JSON.parse(raw) : [
      {
        uid: "sandbox_staff_id",
        email: "demo_staff@see2ru.com",
        role: "staff",
        displayName: "Demo Staff Operator",
        username: "demostaff",
        permissions: ["manage_bookings", "manage_guests", "housekeeping"],
      },
    ];
  } catch { return []; }
};

const saveSandboxStaff = (list: StaffUser[]) => {
  localStorage.setItem("see2ru_sandbox_staff", JSON.stringify(list));
  window.dispatchEvent(new Event("see2ru_local_update"));
};

// ─── Toast helper ─────────────────────────────────────────────────────────────

function useToast() {
  const [toasts, setToasts] = useState<{ id: string; msg: string; type: "success" | "error" }[]>([]);
  const show = (msg: string, type: "success" | "error" = "success") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((p) => [...p, { id, msg, type }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  };
  return { toasts, show };
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function StaffManagement() {
  const { currentUser } = useOperations();
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSandbox, setIsSandbox] = useState(false);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);

  // Form fields
  const [form, setForm] = useState({
    displayName: "",
    username: "",
    email: "",
    password: "",
    department: "hotel" as "hotel" | "lounge",
    permissions: [] as string[],
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { toasts, show } = useToast();

  // ── Bootstrap ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const sb = localStorage.getItem("see2ru_sandbox_mode") === "true";
    setIsSandbox(sb);

    if (sb) {
      setStaffList(getSandboxStaff());
      setLoading(false);
      const handler = () => setStaffList(getSandboxStaff());
      window.addEventListener("see2ru_local_update", handler);
      return () => window.removeEventListener("see2ru_local_update", handler);
    }

    const constraints = [where("role", "in", ["hotel_staff", "lounge_staff"])];
    if (currentUser?.role !== "super_admin" && currentUser?.role !== "auditor") {
      constraints.push(where("department", "==", currentUser?.department ?? "hotel"));
    }
    const q = query(collection(db, "users"), ...constraints);
    const unsub = onSnapshot(q, (snap) => {
      setStaffList(snap.docs.map((d) => {
        const data = d.data();
        return { uid: d.id, ...data, displayName: data.displayName ?? data.name } as StaffUser;
      }));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // ── Open modal ─────────────────────────────────────────────────────────────
  const openAdd = () => {
    setEditingStaff(null);
    setForm({ displayName: "", username: "", email: "", password: "", department: "hotel", permissions: [] });
    setFormError(null);
    setShowModal(true);
  };

  const openEdit = (staff: StaffUser) => {
    setEditingStaff(staff);
    setForm({
      displayName: staff.displayName || "",
      username: staff.username || "",
      email: staff.email,
      password: "",
      department: "hotel",
      permissions: staff.permissions || [],
    });
    setFormError(null);
    setShowModal(true);
  };

  const togglePermission = (key: string) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((p) => p !== key)
        : [...f.permissions, key],
    }));
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      if (editingStaff) {
        // ── EDIT: update permissions + name only ──────────────────────────
        if (isSandbox) {
          const updated = staffList.map((s) =>
            s.uid === editingStaff.uid
              ? { ...s, displayName: form.displayName, username: form.username, permissions: form.permissions }
              : s
          );
          saveSandboxStaff(updated);
          show("Staff member updated.");
        } else {
          await updateDoc(doc(db, "users", editingStaff.uid), {
            name: form.displayName,
            username: form.username,
            permissions: form.permissions,
            updatedAt: serverTimestamp(),
          });
          show("Staff member updated.");
        }
      } else {
        // ── ADD: create new staff ─────────────────────────────────────────
        if (!form.displayName || !form.username || !form.email || !form.password) {
          setFormError("All fields are required.");
          return;
        }
        if (form.password.length < 6) {
          setFormError("Password must be at least 6 characters.");
          return;
        }

        // Check username uniqueness
        if (isSandbox) {
          const existing = staffList.find((s) => s.username === form.username.toLowerCase());
          if (existing) { setFormError("Username is already taken."); return; }

          const newStaff: StaffUser = {
            uid: "sandbox_staff_" + Date.now(),
            email: form.email,
            role: "staff",
            displayName: form.displayName,
            username: form.username.toLowerCase(),
            permissions: form.permissions,
          };
          saveSandboxStaff([...staffList, newStaff]);
          show("Staff member created (Sandbox Mode).");
        } else {
          // Check username uniqueness in Firestore
          const dupCheck = await getDocs(
            query(collection(db, "users"), where("username", "==", form.username.toLowerCase()))
          );
          if (!dupCheck.empty) { setFormError("Username is already taken."); return; }

          await createStaffAccountWithAuth({
            id: "",
            name: form.displayName.trim(),
            username: form.username.toLowerCase(),
            email: form.email.trim().toLowerCase(),
            role: form.department === "hotel" ? "hotel_staff" : "lounge_staff",
            department: form.department,
            status: "active",
          }, form.password, false);
          show("Staff account created. Share the temporary password securely.");
        }
      }

      setShowModal(false);
    } catch (err: any) {
      console.error(err);
      setFormError(err.message || "An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Revoke/Delete ──────────────────────────────────────────────────────────
  const handleDelete = async (staff: StaffUser) => {
    if (!confirm(`Revoke access for ${staff.displayName || staff.email}? They will lose all staff permissions.`)) return;
    try {
      if (isSandbox) {
        saveSandboxStaff(staffList.filter((s) => s.uid !== staff.uid));
        show("Access revoked.");
      } else {
        await updateDoc(doc(db, "users", staff.uid), { role: "client", permissions: [] });
        show("Access revoked. User demoted to client.");
      }
    } catch (err: any) {
      show(err.message || "Failed to revoke access.", "error");
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">

      {/* Toasts */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={`pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-2xl shadow-xl text-sm font-semibold ${
                t.type === "success"
                  ? "bg-emerald-600 text-white"
                  : "bg-red-600 text-white"
              }`}
            >
              {t.type === "success" ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Header */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 relative overflow-hidden shadow-lg border border-slate-800">
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none transform translate-x-6 translate-y-6">
          <Shield className="w-48 h-48" />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/10 rounded-2xl backdrop-blur-sm">
              <Users className="w-7 h-7 text-indigo-200" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">Staff Management</h2>
              <p className="text-indigo-200 text-xs sm:text-sm font-light mt-0.5">
                Manage staff accounts, roles, and permissions.
              </p>
            </div>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all"
          >
            <Plus className="w-4 h-4" />
            Add Staff
          </button>
        </div>
      </div>

      {/* Sandbox banner */}
      {isSandbox && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-700 font-medium">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>
            <strong>Sandbox Mode:</strong> Changes are saved to localStorage only. Firebase mode creates staff accounts directly with Firebase Authentication.
          </span>
        </div>
      )}

      {/* Staff Table */}
      <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            Active Staff Accounts
          </h3>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2.5 py-1 rounded-full">
            {staffList.length} member{staffList.length !== 1 ? "s" : ""}
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
          </div>
        ) : staffList.length === 0 ? (
          <div className="py-16 text-center">
            <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-500">No staff accounts found.</p>
            <p className="text-xs text-slate-400 mt-1">Click &quot;Add Staff&quot; to create the first member.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700">
            {staffList.map((staff) => (
              <motion.div
                key={staff.uid}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors"
              >
                {/* Avatar + info */}
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold text-sm shadow flex-shrink-0">
                    {(staff.displayName || staff.email || "S")[0].toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                        {staff.displayName || "—"}
                      </p>
                      {staff.username && (
                        <span className="text-[10px] font-mono text-indigo-500 bg-indigo-50 dark:bg-indigo-900/40 px-1.5 py-0.5 rounded-md">
                          @{staff.username}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{staff.email}</p>
                    {staff.permissions && staff.permissions.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {staff.permissions.slice(0, 3).map((p) => {
                          const perm = ALL_PERMISSIONS.find((ap) => ap.key === p);
                          return (
                            <span key={p} className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-600">
                              {perm?.label || p}
                            </span>
                          );
                        })}
                        {staff.permissions.length > 3 && (
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-400 border border-slate-200 dark:border-slate-600">
                            +{staff.permissions.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => openEdit(staff)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:border-indigo-200 hover:text-indigo-600 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(staff)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-700 border border-red-100 dark:border-red-900/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* ── Modal ── */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl w-full max-w-lg relative flex flex-col max-h-[90vh]"
            >
              {/* Modal header */}
              <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-700 flex-shrink-0">
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                    {editingStaff ? "Edit Staff Member" : "Add New Staff Member"}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {editingStaff ? "Update permissions and display name." : "Fill in details to create a new staff account."}
                  </p>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal body — scrollable */}
              <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">

                  {formError && (
                    <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-xl px-3 py-2.5 text-xs font-medium">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      {formError}
                    </div>
                  )}

                  {/* Name */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={form.displayName}
                        onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                        placeholder="Jane Operator"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
                        required
                      />
                    </div>
                  </div>

                  {/* Username */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Username</label>
                    <div className="relative">
                      <AtSign className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={form.username}
                        onChange={(e) => setForm((f) => ({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, "") }))}
                        placeholder="janeoperator"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-medium font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
                        required
                      />
                    </div>
                  </div>

                  {!editingStaff && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Department</label>
                      <select
                        value={form.department}
                        onChange={(e) => setForm((f) => ({ ...f, department: e.target.value as "hotel" | "lounge" }))}
                        className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-medium"
                      >
                        <option value="hotel">Hotel</option>
                        <option value="lounge">Lounge</option>
                      </select>
                    </div>
                  )}

                  {/* Email (disabled if editing) */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="jane@yourhotel.com"
                        disabled={!!editingStaff}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        required={!editingStaff}
                      />
                    </div>
                    {editingStaff && <p className="text-[10px] text-slate-400">Email cannot be changed after creation.</p>}
                  </div>

                  {/* Password (only for new staff) */}
                  {!editingStaff && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Temporary Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                        <input
                          type="password"
                          value={form.password}
                          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                          placeholder="Min. 6 characters"
                          className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
                          required={!editingStaff}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {isSandbox
                          ? "In sandbox, password is stored locally for demo purposes only."
                          : "Firebase Authentication creates the account directly. Share the temporary password securely."}
                      </p>
                    </div>
                  )}

                  {/* Permissions checklist */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Permissions</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ALL_PERMISSIONS.map((perm) => {
                        const checked = form.permissions.includes(perm.key);
                        return (
                          <button
                            key={perm.key}
                            type="button"
                            onClick={() => togglePermission(perm.key)}
                            className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all ${
                              checked
                                ? "border-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 dark:border-indigo-600"
                                : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/30 hover:border-slate-300"
                            }`}
                          >
                            <div className={`w-4 h-4 rounded flex-shrink-0 mt-0.5 flex items-center justify-center border ${
                              checked
                                ? "bg-indigo-600 border-indigo-600"
                                : "border-slate-300 dark:border-slate-500 bg-white dark:bg-slate-700"
                            }`}>
                              {checked && <CheckCircle2 className="w-3 h-3 text-white" />}
                            </div>
                            <div>
                              <p className={`text-xs font-bold ${checked ? "text-indigo-700 dark:text-indigo-300" : "text-slate-700 dark:text-slate-300"}`}>
                                {perm.label}
                              </p>
                              <p className="text-[10px] text-slate-400 font-normal">{perm.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Modal footer */}
                <div className="flex gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-700 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 text-xs font-bold uppercase tracking-wider rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-colors flex items-center justify-center gap-2 shadow-md shadow-indigo-200"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        {editingStaff ? "Save Changes" : "Create Staff"}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
