"use client";

import React, { useState, useEffect, useRef } from "react";
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged, 
  User as FirebaseUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  updateProfile,
  sendPasswordResetEmail
} from "firebase/auth";
import { 
  collection, 
  query, 
  where, 
  onSnapshot,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import GuestsList from "../components/GuestsList";
import GuestProfile from "../components/GuestProfile";
import CalendarTimeline from "../components/CalendarTimeline";
import ClientPortal from "../components/ClientPortal";
import Housekeeping from "../components/Housekeeping";
import AdminSettings from "../components/AdminSettings";
import Sidebar from "../components/Sidebar";
import AdminCenter from "../components/AdminCenter";
import StaffManagement from "../components/StaffManagement";
import RoomManager from "../components/RoomManager";
import NotificationBell from "../components/NotificationBell";
import Settings from "../components/Settings";
import ReportsDashboard from "../components/ReportsDashboard";
import ShiftLogbook from "../components/ShiftLogbook";
import { 
  LogIn, 
  LogOut, 
  ShieldAlert, 
  CheckCircle2, 
  BedDouble, 
  Users, 
  DollarSign, 
  Calendar, 
  Compass,
  Key,
  Sparkles,
  HelpCircle,
  Eye,
  EyeOff,
  User as UserIcon,
  Menu,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

// Staff accounts are created exclusively by Admins via StaffManagement.

export interface Room {
  id: string;
  roomNumber: string;
  tier: "Standard" | "Deluxe" | "Executive" | string;
  price: number;
  status: "active" | "maintenance" | "dirty";
  colorCode: string;
}

// Seed local storage with mock guests and reservations for a vibrant sandbox demo
const ensureLocalSeedData = (staffUid: string) => {
  if (typeof window === "undefined") return;
  
  if (!localStorage.getItem("innsphere_sandbox_guests")) {
    const defaultGuests = [
      {
        id: "guest_seed_1",
        name: "John Doe",
        email: "john@doe.com",
        phone: "+1 (555) 0100",
        notes: "Likes high floor rooms, repeat customer.",
        ownerId: staffUid
      },
      {
        id: "guest_seed_2",
        name: "Jane Smith",
        email: "jane@smith.com",
        phone: "+1 (555) 0200",
        notes: "Allergic to feathers, extra towels requested.",
        ownerId: staffUid
      },
      {
        id: "guest_seed_3",
        name: "Marcus Aurelius",
        email: "philosopher@rome.org",
        phone: "+1 (555) 0300",
        notes: "Quiet room requested for writing.",
        ownerId: staffUid
      }
    ];
    localStorage.setItem("innsphere_sandbox_guests", JSON.stringify(defaultGuests));
  }

  // Seed sandbox staff with usernames
  if (!localStorage.getItem("innsphere_sandbox_staff")) {
    const defaultStaff = [
      {
        uid: "sandbox_staff_id",
        email: "demo_staff@innsphere.com",
        role: "staff",
        displayName: "Demo Staff Operator",
        username: "demostaff",
        permissions: ["manage_bookings", "manage_guests", "housekeeping"],
      },
    ];
    localStorage.setItem("innsphere_sandbox_staff", JSON.stringify(defaultStaff));
  }

  if (!localStorage.getItem("innsphere_sandbox_bookings")) {
    const defaultBookings = [
      {
        id: "booking_seed_1",
        guestId: "guest_seed_1",
        guestName: "John Doe",
        roomNumber: "101",
        checkIn: "2026-07-05",
        checkOut: "2026-07-08",
        status: "checked_in",
        totalAmount: 594000,
        notes: "VIP check-in",
        ownerId: staffUid
      },
      {
        id: "booking_seed_2",
        guestId: "guest_seed_2",
        guestName: "Jane Smith",
        roomNumber: "202",
        checkIn: "2026-07-06",
        checkOut: "2026-07-11",
        status: "confirmed",
        totalAmount: 1361250,
        notes: "Late arrival",
        ownerId: staffUid
      },
      {
        id: "booking_seed_3",
        guestId: "guest_seed_3",
        guestName: "Marcus Aurelius",
        roomNumber: "105",
        checkIn: "2026-07-05",
        checkOut: "2026-07-15",
        status: "checked_in",
        totalAmount: 2310000,
        notes: "Brings own scrolls",
        ownerId: staffUid
      }
    ];
    localStorage.setItem("innsphere_sandbox_bookings", JSON.stringify(defaultBookings));
  }

  if (!localStorage.getItem("innsphere_sandbox_rooms")) {
    const defaultRooms: Room[] = [
      { id: "room_101", roomNumber: "101", tier: "Standard", price: 20000, status: "active", colorCode: "bg-emerald-500" },
      { id: "room_102", roomNumber: "102", tier: "Standard", price: 20000, status: "active", colorCode: "bg-emerald-500" },
      { id: "room_103", roomNumber: "103", tier: "Standard", price: 20000, status: "active", colorCode: "bg-emerald-500" },
      { id: "room_104", roomNumber: "104", tier: "Standard", price: 20000, status: "active", colorCode: "bg-emerald-500" },
      { id: "room_201", roomNumber: "201", tier: "Deluxe", price: 35000, status: "active", colorCode: "bg-indigo-500" },
      { id: "room_202", roomNumber: "202", tier: "Deluxe", price: 35000, status: "maintenance", colorCode: "bg-red-500" },
      { id: "room_203", roomNumber: "203", tier: "Deluxe", price: 35000, status: "active", colorCode: "bg-indigo-500" },
      { id: "room_301", roomNumber: "301", tier: "Executive", price: 50000, status: "active", colorCode: "bg-purple-500" },
      { id: "room_302", roomNumber: "302", tier: "Executive", price: 50000, status: "active", colorCode: "bg-purple-500" },
      { id: "room_303", roomNumber: "303", tier: "Executive", price: 50000, status: "active", colorCode: "bg-purple-500" }
    ];
    localStorage.setItem("innsphere_sandbox_rooms", JSON.stringify(defaultRooms));
  }
};

export default function Home() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userRole, setUserRole] = useState<"staff" | "client" | "admin" | null>(null);
  const [activeView, setActiveView] = useState<string>("");
  const [authLoading, setAuthLoading] = useState(true);
  const [checkingRole, setCheckingRole] = useState(false);
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // State for Mobile Sidebar
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Authentication Page States
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [loginInput, setLoginInput] = useState(""); // email or username
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isAnonymousLogin, setIsAnonymousLogin] = useState(false);

  // Live Metrics (for Staff Dashboard)
  const [totalBookingsCount, setTotalBookingsCount] = useState(0);
  const [activeGuestsCount, setActiveGuestsCount] = useState(0);
  const [roomOccupancyRate, setRoomOccupancyRate] = useState(0);
  const [projectedRevenue, setProjectedRevenue] = useState(0);

  // Staff Dashboard Tabs
  const [activeTab, setActiveTab] = useState<"frontdesk" | "rooms">("frontdesk");

  // Toast Notifications State
  const [toasts, setToasts] = useState<{ id: string; title: string; message: string; type: "success" | "info" }[]>([]);
  const knownBookingIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef(true);

  const addToast = (title: string, message: string, type: "success" | "info" = "info") => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  // Auth Observer
  useEffect(() => {
    // Check if we are in local sandbox mode first
    const isSandbox = typeof window !== "undefined" && localStorage.getItem("innsphere_sandbox_mode") === "true";
    const sandboxUid = typeof window !== "undefined" ? localStorage.getItem("innsphere_sandbox_user_id") : null;
    
    if (isSandbox && sandboxUid) {
      const role = sandboxUid.includes("staff") ? "staff" : "client";
      setUser({
        uid: sandboxUid,
        email: `demo_${role}@innsphere.com`,
        displayName: role === "staff" ? "Demo Staff Operator" : "Demo Client Guest",
        emailVerified: true,
        isAnonymous: false,
      } as any);
      setUserRole(role as "staff" | "client");
      setAuthLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setCheckingRole(true);
        try {
          let finalRole: "staff" | "client" | "admin" = "client";
          
          // CRITICAL ADMIN LOGIC: Check if email is admin email
          if (currentUser.email === "jegbase@gmail.com") {
            finalRole = "admin";
            setActiveView("admin_dashboard");
          } else {
            // Fetch from database
            const userDocRef = doc(db, "users", currentUser.uid);
            const userDocSnap = await getDoc(userDocRef);
            
            if (userDocSnap.exists()) {
              finalRole = userDocSnap.data().role as "staff" | "client" | "admin";
            } else {
              finalRole = "client";
              await setDoc(userDocRef, {
                uid: currentUser.uid,
                email: currentUser.email || "anonymous@innsphere.com",
                role: finalRole,
                createdAt: serverTimestamp()
              });
            }
            
            // Set activeView based on role
            if (finalRole === "staff") {
              setActiveView("Hotel");
            } else if (finalRole === "client") {
              setActiveView("book");
            }
          }
          
          setUserRole(finalRole);
        } catch (err) {
          console.error("Error fetching user role:", err);
          setUserRole("client"); // Safe fallback
          setActiveView("book");
        } finally {
          setCheckingRole(false);
        }
      } else {
        setUserRole(null);
        setActiveView("");
        setCheckingRole(false);
      }
      setAuthLoading(false);
      setSelectedGuestId(null);
    });
    return () => unsubscribe();
  }, []);

  // Compute live dashboard metrics in real-time (Only if staff)
  useEffect(() => {
    if (!user || userRole !== "staff") return;

    const isSandbox = user.uid.startsWith("sandbox_") || localStorage.getItem("innsphere_sandbox_mode") === "true";

    if (isSandbox) {
      const loadLocalMetrics = () => {
        try {
          const raw = localStorage.getItem("innsphere_sandbox_bookings");
          const allBookings: any[] = raw ? JSON.parse(raw) : [];
          
          let bookingsCount = 0;
          let activeGuests = 0;
          let occupiedRooms = new Set<string>();
          let revenueSum = 0;

          const currentOwnerBookings = allBookings.filter((data) => data.ownerId === user.uid);

          if (!isInitialLoadRef.current) {
            currentOwnerBookings.forEach((data) => {
              if (!knownBookingIdsRef.current.has(data.id)) {
                addToast("New Booking Alert", `Guest ${data.guestName} booked room ${data.roomNumber || "TBD"}`, "success");
              }
            });
          }

          // Update known booking IDs
          knownBookingIdsRef.current = new Set(currentOwnerBookings.map(b => b.id));

          const todayStr = new Date().toISOString().split('T')[0];

          currentOwnerBookings.forEach((data) => {
            bookingsCount++;
            revenueSum += Number(data.totalAmount) || 0;

            if (data.status === "checked_in") {
              activeGuests++;
              if (data.roomNumber) {
                occupiedRooms.add(data.roomNumber);
              }
              if (data.checkOut === todayStr && !isInitialLoadRef.current) {
                addToast("Checkout Alert", `Booking for ${data.guestName} ends today!`, "info");
                
                // Save to local notifications
                const rawNotifs = localStorage.getItem("innsphere_sandbox_notifications");
                const allNotifs = rawNotifs ? JSON.parse(rawNotifs) : [];
                allNotifs.push({
                  id: "notif_checkout_" + Date.now(),
                  recipientId: "staff_all",
                  title: "Checkout Reminder",
                  message: `Booking for ${data.guestName} ends today.`,
                  type: "checkout",
                  status: "unread",
                  actionState: "seen"
                });
                localStorage.setItem("innsphere_sandbox_notifications", JSON.stringify(allNotifs));
                window.dispatchEvent(new Event("innsphere_local_update"));
              }
            }
          });

          setTotalBookingsCount(bookingsCount);
          setActiveGuestsCount(activeGuests);
          setProjectedRevenue(revenueSum);
          
          // We have 10 fixed rooms
          const rate = Math.round((occupiedRooms.size / 10) * 100);
          setRoomOccupancyRate(rate);

          isInitialLoadRef.current = false;
        } catch (e) {
          console.error("Error loading local metrics", e);
        }
      };

      loadLocalMetrics();

      const handleStorageChange = () => {
        loadLocalMetrics();
      };
      window.addEventListener("storage", handleStorageChange);
      window.addEventListener("innsphere_local_update", handleStorageChange);
      return () => {
        window.removeEventListener("storage", handleStorageChange);
        window.removeEventListener("innsphere_local_update", handleStorageChange);
      };
    } else {
      const bookingsQuery = query(
        collection(db, "bookings"),
        where("ownerId", "==", user.uid)
      );

      const unsubscribe = onSnapshot(bookingsQuery, (snapshot) => {
        let bookingsCount = 0;
        let activeGuests = 0;
        let occupiedRooms = new Set<string>();
        let revenueSum = 0;

        snapshot.docChanges().forEach((change) => {
          if (change.type === "added" && !isInitialLoadRef.current) {
            const data = change.doc.data();
            addToast("New Booking", `Guest ${data.guestName} created a new reservation.`, "success");
          }
        });

        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          bookingsCount++;
          revenueSum += Number(data.totalAmount) || 0;

          if (data.status === "checked_in") {
            activeGuests++;
            if (data.roomNumber) {
              occupiedRooms.add(data.roomNumber);
            }
          }
        });

        setTotalBookingsCount(bookingsCount);
        setActiveGuestsCount(activeGuests);
        setProjectedRevenue(revenueSum);

        // Check for checkouts today (End of Stay Logic)
        const todayStr = new Date().toISOString().split('T')[0];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.status === "checked_in" && data.checkOut === todayStr && !isInitialLoadRef.current) {
            addToast("Checkout Alert", `Booking for ${data.guestName} ends today!`, "info");
            
            // Optionally write to DB notifications if not sandbox
            const notifRef = doc(collection(db, "notifications"));
            setDoc(notifRef, {
              recipientId: "staff_all",
              title: "Checkout Reminder",
              message: `Booking for ${data.guestName} ends today.`,
              type: "checkout",
              status: "unread",
              actionState: "seen",
              createdAt: serverTimestamp()
            }).catch(console.error);
          }
        });

        // We have 10 fixed rooms
        const rate = Math.round((occupiedRooms.size / 10) * 100);
        setRoomOccupancyRate(rate);

        isInitialLoadRef.current = false;
      });

      return () => unsubscribe();
    }
  }, [user, userRole]);

  // Handle Google Sign-In
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSubmitting(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      // Ensure Google verified email
      if (!result.user.emailVerified) {
        await signOut(auth);
        setAuthError("Email verification is required. Please use an authenticated Google account.");
        return;
      }

      // Check if user has role in db. If not, write as client by default
      const userDocRef = doc(db, "users", result.user.uid);
      const userDocSnap = await getDoc(userDocRef);
      
      let finalRole: "staff" | "client" | "admin" = "client";
      
      // CRITICAL ADMIN LOGIC: Check if email is admin email
      if (result.user.email === "jegbase@gmail.com") {
        finalRole = "admin";
        setActiveView("admin_dashboard");
      } else {
        if (!userDocSnap.exists()) {
          await setDoc(userDocRef, {
            uid: result.user.uid,
            email: result.user.email || "",
            role: "client",
            createdAt: serverTimestamp()
          });
        } else {
          finalRole = userDocSnap.data().role as "staff" | "client" | "admin";
        }
        
        // Set activeView based on role
        if (finalRole === "staff") {
          setActiveView("Hotel");
        } else if (finalRole === "client") {
          setActiveView("book");
        }
      }
      
      setUserRole(finalRole);
    } catch (err: any) {
      console.error(err);
      if (err.code === "auth/network-request-failed") {
        setAuthError("A network request failed. Google Sign-In popups/requests are often blocked by browsers inside sandboxed iframes. Please open the app in a new tab, or click 'Demo Staff' or 'Demo Client' below to instantly enter the fully local Sandbox Mode!");
      } else if (err.code === "auth/operation-not-allowed") {
        setAuthError("Google Sign-In is disabled in your Firebase Console. Please enable the Google Sign-In provider in your Firebase project's Authentication settings, or click 'Demo Staff' or 'Demo Client' below to instantly enter the fully local Sandbox Mode!");
      } else {
        setAuthError("Google Sign-In was interrupted or blocked. Please try Email & Password login below, or use the instant Local Sandbox Mode.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Anonymous Login
  const handleAnonymousLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);

    if (!fullName.trim()) {
      setAuthError("Please provide your full name to continue.");
      setSubmitting(false);
      return;
    }

    try {
      const result = await signInAnonymously(auth);
      
      const userDocRef = doc(db, "users", result.user.uid);
      await setDoc(userDocRef, {
        uid: result.user.uid,
        email: `anonymous_${result.user.uid}@guest.local`,
        role: "client",
        isAnonymous: true,
        createdAt: serverTimestamp()
      });

      const guestDocRef = doc(db, "guests", result.user.uid);
      await setDoc(guestDocRef, {
        name: fullName.trim(),
        email: `anonymous_${result.user.uid}@guest.local`,
        phone: "",
        notes: "Anonymous guest session",
        ownerId: result.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setUserRole("client");
      setActiveView("book");
    } catch (err: any) {
      console.error(err);
      setAuthError(err.message || "Anonymous login failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Forgot Password
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      setResetSent(true);
    } catch (err: any) {
      setAuthError(err.message || "Failed to send reset email.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Email Registration & Authentication (Client Sign-Up only)
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);

    if (!password || password.length < 6) {
      setAuthError("Password must be at least 6 characters long.");
      setSubmitting(false);
      return;
    }

    try {
      if (isSignUp) {
        // Sign-Up is CLIENTS ONLY
        if (!email || !fullName || !username) {
          setAuthError("Please fill in all required fields.");
          setSubmitting(false);
          return;
        }

        // Check username uniqueness
        const usernameQuery = query(collection(db, "users"), where("username", "==", username.toLowerCase()));
        const usernameSnap = await getDocs(usernameQuery);
        if (!usernameSnap.empty) {
          setAuthError("That username is already taken. Please choose another.");
          setSubmitting(false);
          return;
        }

        // Register new client
        const result = await createUserWithEmailAndPassword(auth, email, password);
        if (fullName) await updateProfile(result.user, { displayName: fullName });

        const userDocRef = doc(db, "users", result.user.uid);
        await setDoc(userDocRef, {
          uid: result.user.uid,
          email: email,
          username: username.toLowerCase(),
          displayName: fullName,
          role: "client",
          createdAt: serverTimestamp()
        });

        const guestDocRef = doc(db, "guests", result.user.uid);
        await setDoc(guestDocRef, {
          name: fullName,
          email: email,
          phone: "",
          notes: "Self-registered guest",
          ownerId: result.user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        setUserRole("client");
        setActiveView("book");
      } else {
        // LOGIN — accept email OR username
        let resolvedEmail = loginInput.trim();

        if (!resolvedEmail.includes("@")) {
          // Look up by username
          const q = query(collection(db, "users"), where("username", "==", resolvedEmail.toLowerCase()));
          const snap = await getDocs(q);
          if (snap.empty) {
            setAuthError("No account found with that username.");
            setSubmitting(false);
            return;
          }
          resolvedEmail = snap.docs[0].data().email;
        }

        await signInWithEmailAndPassword(auth, resolvedEmail, password);
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === "auth/email-already-in-use") {
        setAuthError("This email address is already registered. Try logging in instead.");
      } else if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password" || err.code === "auth/user-not-found") {
        setAuthError("Incorrect credentials. Please verify your email/username and password.");
      } else if (err.code === "auth/operation-not-allowed") {
        setAuthError("Email & Password Sign-In is disabled. Use Demo Sandbox below.");
      } else if (err.code === "auth/network-request-failed") {
        setAuthError("Network request failed. Try the Sandbox demo buttons below.");
      } else {
        setAuthError(err.message || "Authentication failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Instant Demo Bypass Login (Configures a fully active Client-Side Sandbox Mode)
  const handleDemoBypass = async (role: "staff" | "client") => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const sandboxUid = role === "staff" ? "sandbox_staff_id" : "sandbox_client_id";
      
      // Save Sandbox Mode configuration
      localStorage.setItem("innsphere_sandbox_mode", "true");
      localStorage.setItem("innsphere_sandbox_user_id", sandboxUid);

      // Seed local storage with default demo data if first load
      ensureLocalSeedData(sandboxUid);

      // Set activeView based on role
      if (role === "staff") {
        setActiveView("Hotel");
      } else if (role === "client") {
        setActiveView("book");
      }

      // Set user structure that mocks FirebaseUser
      setUser({
        uid: sandboxUid,
        email: `demo_${role}@innsphere.com`,
        displayName: role === "staff" ? "Demo Staff Operator" : "Demo Client Guest",
        emailVerified: true,
        isAnonymous: false,
      } as any);

      setUserRole(role);
    } catch (err: any) {
      console.error(err);
      setAuthError(`Demo bypass failed: ${err.message || err}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem("innsphere_sandbox_mode");
    localStorage.removeItem("innsphere_sandbox_user_id");
    signOut(auth);
    setUser(null);
    setUserRole(null);
    setActiveView("");
  };

  if (authLoading || checkingRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50" id="auth-loading-screen">
        <div className="text-center space-y-4">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Loading... Please wait.</p>
        </div>
      </div>
    );
  }

  // --- UNAUTHENTICATED LOGIN / SIGN UP FLOW ---
  if (!user || !userRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-indigo-50/30 to-slate-100 p-4" id="login-screen">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="max-w-md w-full bg-white rounded-3xl shadow-2xl shadow-slate-200/60 border border-slate-100 overflow-hidden"
        >
          {/* Gradient bar */}
          <div className="h-1.5 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />

          <div className="p-8 space-y-5">
            {/* Brand */}
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-indigo-200">
                <Compass className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Innsphere</h1>
              <p className="text-xs text-slate-400 font-medium">Boutique Getaway · Reservation & Hotel Dashboard</p>
            </div>

            {/* Error */}
            <AnimatePresence>
              {authError && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="p-3.5 bg-red-50 border border-red-200 rounded-2xl flex flex-col gap-3 text-xs text-red-600 font-medium"
                >
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                  {authError.toLowerCase().includes("sandbox") && (
                    <div className="flex gap-2 pt-1 border-t border-red-200/60">
                      <button onClick={() => handleDemoBypass("staff")} className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-[10px] uppercase tracking-wide transition-all">
                        Demo Staff
                      </button>
                      <button onClick={() => handleDemoBypass("client")} className="flex-1 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold rounded-lg text-[10px] uppercase tracking-wide transition-all">
                        Demo Client
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* ── FORGOT PASSWORD VIEW ── */}
            {isForgotPassword ? (
              <AnimatePresence mode="wait">
                {resetSent ? (
                  <motion.div key="reset-sent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center space-y-4 py-4">
                    <div className="w-14 h-14 bg-emerald-50 rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-7 h-7 text-emerald-500" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-800">Check your inbox!</p>
                      <p className="text-xs text-slate-500 mt-1">A password reset link was sent to <strong>{resetEmail}</strong>.</p>
                    </div>
                    <button
                      onClick={() => { setIsForgotPassword(false); setResetSent(false); setResetEmail(""); setAuthError(null); }}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Back to Sign In
                    </button>
                  </motion.div>
                ) : (
                  <motion.form key="reset-form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <p className="text-sm font-bold text-slate-800 mb-1">Reset your password</p>
                      <p className="text-xs text-slate-500">Enter your account email and we&apos;ll send a reset link.</p>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
                      <input
                        type="email"
                        placeholder="you@example.com"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                        required
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => { setIsForgotPassword(false); setAuthError(null); }}
                        className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold uppercase tracking-wider rounded-xl transition-colors"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-colors flex items-center justify-center gap-2"
                      >
                        {submitting ? <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : "Send Reset Link"}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            ) : isAnonymousLogin ? (
              /* ── ANONYMOUS GUEST VIEW ── */
              <form onSubmit={handleAnonymousLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
                  <input
                    type="text"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                    required
                  />
                  <p className="text-[9px] text-slate-400">We need your name to identify your booking.</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setIsAnonymousLogin(false)} disabled={submitting} className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold uppercase tracking-wider rounded-xl transition-colors">
                    Back
                  </button>
                  <button type="submit" disabled={submitting} className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-colors flex items-center justify-center gap-2">
                    {submitting ? "Processing..." : "Start Booking"}
                  </button>
                </div>
              </form>
            ) : (
              /* ── MAIN LOGIN / SIGNUP VIEW ── */
              <>
                {/* Tab toggle */}
                <div className="flex bg-slate-100 p-1 rounded-xl">
                  <button
                    onClick={() => { setIsSignUp(false); setAuthError(null); }}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${!isSignUp ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => { setIsSignUp(true); setAuthError(null); }}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${isSignUp ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  >
                    Create Account
                  </button>
                </div>

                {isSignUp && (
                  <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-100 rounded-xl px-3 py-2">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
                    <p className="text-[10px] text-indigo-600 font-medium">
                      Sign-up is for <strong>hotel guests</strong> only. Staff accounts are created by the Admin.
                    </p>
                  </div>
                )}

                <form onSubmit={handleEmailAuth} className="space-y-3.5">
                  {/* Sign-Up extras */}
                  {isSignUp && (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
                        <input
                          type="text"
                          placeholder="Your full name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Username</label>
                        <div className="relative">
                          <span className="absolute left-3 top-3 text-slate-400 text-xs font-bold">@</span>
                          <input
                            type="text"
                            placeholder="yourhandle"
                            value={username}
                            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
                            className="w-full pl-7 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                            required
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Email or Username (login only) / Email (signup) */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {isSignUp ? "Email Address" : "Email or Username"}
                    </label>
                    <input
                      type={isSignUp ? "email" : "text"}
                      placeholder={isSignUp ? "you@example.com" : "you@example.com or @username"}
                      value={isSignUp ? email : loginInput}
                      onChange={(e) => isSignUp ? setEmail(e.target.value) : setLoginInput(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                      required
                    />
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex justify-between items-center">
                      <span>Password</span>
                      {!isSignUp && (
                        <button
                          type="button"
                          onClick={() => { setIsForgotPassword(true); setAuthError(null); }}
                          className="text-[9px] text-indigo-500 hover:text-indigo-700 font-semibold transition-colors"
                        >
                          Forgot password?
                        </button>
                      )}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-10 text-slate-800"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md shadow-indigo-100 flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <><div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" /> Authenticating...</>
                    ) : (
                      <><LogIn className="w-3.5 h-3.5" /> {isSignUp ? "Create My Account" : "Sign In"}</>
                    )}
                  </button>
                </form>
              </>
            )}

            {/* Divider */}
            {!isForgotPassword && !isAnonymousLogin && (
              <>
                <div className="relative flex items-center gap-3">
                  <div className="flex-1 h-px bg-slate-100" />
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Quick Demoplay</span>
                  <div className="flex-1 h-px bg-slate-100" />
                </div>

                <div className="grid grid-cols-2 gap-3" id="quick-demoplay-bypass">
                  <button
                    onClick={() => handleDemoBypass("staff")}
                    disabled={submitting}
                    className="py-2.5 px-3 bg-slate-50 hover:bg-indigo-50 border border-slate-100 hover:border-indigo-200 text-slate-600 hover:text-indigo-600 rounded-xl text-[10px] font-bold uppercase tracking-wide transition-all flex items-center justify-center gap-1.5"
                  >
                    <Key className="w-3.5 h-3.5" /> Demo Staff
                  </button>
                  <button
                    onClick={() => handleDemoBypass("client")}
                    disabled={submitting}
                    className="py-2.5 px-3 bg-slate-50 hover:bg-indigo-50 border border-slate-100 hover:border-indigo-200 text-slate-600 hover:text-indigo-600 rounded-xl text-[10px] font-bold uppercase tracking-wide transition-all flex items-center justify-center gap-1.5"
                  >
                    <UserIcon className="w-3.5 h-3.5" /> Demo Client
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    onClick={handleGoogleSignIn}
                    disabled={submitting}
                    className="w-full py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[10px] font-bold uppercase tracking-wide rounded-xl transition-all flex items-center justify-center gap-2"
                  >
                    Sign In with Google Account
                  </button>
                  <button
                    onClick={() => { setIsAnonymousLogin(true); setAuthError(null); }}
                    disabled={submitting}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wide rounded-xl transition-all flex items-center justify-center gap-2"
                  >
                    Continue as Guest
                  </button>
                </div>
              </>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // --- UNIFIED AUTHENTICATED LAYOUT WITH SIDEBAR AND ROLE-BASED VIEWS ---
  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden relative">
      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <Sidebar 
        role={userRole}
        userName={user?.displayName || user?.email?.split("@")[0] || "User"}
        activeView={activeView}
        setActiveView={(view) => {
          setActiveView(view);
          setIsMobileSidebarOpen(false); // Close on mobile navigation
        }}
        onSignOut={handleSignOut}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto relative w-full flex flex-col">
        {/* Mobile Header */}
        <div className="md:hidden flex items-center justify-between p-4 bg-white border-b border-slate-200 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-600"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-bold text-slate-800 text-sm">Innsphere CRM</span>
          </div>
          <NotificationBell userRole={userRole} currentUserId={user?.uid || null} />
        </div>

        <div className="absolute top-4 right-6 z-50 hidden md:block">
          <NotificationBell userRole={userRole} currentUserId={user?.uid || null} />
        </div>
        
        <div className="flex-1 overflow-x-hidden p-0 md:p-6 pb-20">
          {/* Admin Dashboard View */}
        {userRole === "admin" && activeView === "admin_dashboard" && (
          <AdminCenter />
        )}

        {/* Admin Manage Staff View */}
        {userRole === "admin" && activeView === "staff_management" && (
          <div className="max-w-7xl w-full mx-auto p-4 md:p-0">
            <StaffManagement />
          </div>
        )}

        {/* Admin Manage Rooms View */}
        {userRole === "admin" && activeView === "rooms_management" && (
          <div className="p-6 max-w-7xl w-full mx-auto h-[800px]">
            <RoomManager />
          </div>
        )}

        {/* Admin System Settings View */}
        {userRole === "admin" && activeView === "system_settings" && (
          <div className="p-6 max-w-7xl w-full mx-auto">
            <AdminSettings />
          </div>
        )}

        {/* Staff Housekeeping View */}
        {userRole === "staff" && activeView === "housekeeping" && (
          <div className="max-w-7xl w-full mx-auto p-4 md:p-0">
            <Housekeeping />
          </div>
        )}

        {/* Analytics & Reports View (Staff + Admin) */}
        {(userRole === "staff" || userRole === "admin") && activeView === "analytics" && (
          <div className="max-w-7xl w-full mx-auto p-4 md:p-0">
            <ReportsDashboard />
          </div>
        )}

        {/* Staff Hotel Dashboard View */}
        {userRole === "staff" && activeView === "Hotel" && (
          <div className="max-w-7xl w-full mx-auto space-y-6 p-4 md:p-0">

            {/* Shift Logbook - first thing staff sees */}
            <ShiftLogbook />
            
            {/* Dashboard Metrics Bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="metrics-dashboard-bar">
              
              <div className="bg-white border border-slate-100 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Total Bookings</p>
                  <h3 className="text-lg font-bold text-slate-800 mt-0.5">{totalBookingsCount}</h3>
                </div>
              </div>

              <div className="bg-white border border-slate-100 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Active Guests</p>
                  <h3 className="text-lg font-bold text-slate-800 mt-0.5">{activeGuestsCount}</h3>
                </div>
              </div>

              <div className="bg-white border border-slate-100 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <BedDouble className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Rooms Occupancy</p>
                  <h3 className="text-lg font-bold text-slate-800 mt-0.5">{roomOccupancyRate}%</h3>
                </div>
              </div>

              <div className="bg-white border border-slate-100 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Log Revenue</p>
                  <h3 className="text-lg font-bold text-slate-800 mt-0.5">${projectedRevenue}</h3>
                </div>
              </div>

            </div>

            {/* Tabs for Front Desk */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-px">
              <button
                onClick={() => setActiveTab("frontdesk")}
                className={`px-4 py-2 text-sm font-bold capitalize transition-colors border-b-2 ${activeTab === "frontdesk" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}
              >
                Front Desk
              </button>
              <button
                onClick={() => setActiveTab("rooms")}
                className={`px-4 py-2 text-sm font-bold capitalize transition-colors border-b-2 ${activeTab === "rooms" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}
              >
                Room Management
              </button>
            </div>

            {/* Tab Content */}
            {activeTab === "frontdesk" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                
                {/* Left Column: Guest Registry */}
              <div className="lg:col-span-1 h-[600px]">
                <GuestsList
                  onSelectGuest={setSelectedGuestId}
                  selectedGuestId={selectedGuestId}
                />
              </div>

              {/* Right Columns: Calendar Timeline Scheduler or Guest Detailed File */}
              <div className="lg:col-span-2 min-h-[600px]">
                <AnimatePresence mode="wait">
                  {selectedGuestId ? (
                    <motion.div
                      key="guest-profile"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      className="h-full"
                    >
                      <GuestProfile
                        guestId={selectedGuestId}
                        onClose={() => setSelectedGuestId(null)}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="timeline"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      className="h-full"
                    >
                      <CalendarTimeline
                        onSelectGuest={setSelectedGuestId}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

            </div>
            )}

            {activeTab === "rooms" && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full h-[600px]"
              >
                <RoomManager />
              </motion.div>
            )}

          </div>
        )}

        {/* Staff Registry View */}
        {userRole === "staff" && activeView === "registry" && (
          <div className="max-w-7xl w-full mx-auto p-4 md:p-0">
            <GuestsList
              onSelectGuest={setSelectedGuestId}
              selectedGuestId={selectedGuestId}
            />
          </div>
        )}

        {/* Staff Timeline View */}
        {userRole === "staff" && activeView === "timeline" && (
          <div className="max-w-7xl w-full mx-auto p-4 md:p-0">
            <CalendarTimeline
              onSelectGuest={setSelectedGuestId}
            />
          </div>
        )}

        {/* Client Portal Views */}
        {userRole === "client" && (
          <ClientPortal 
            user={user} 
            activeTab={
              activeView === "book" ? "book" : 
              activeView === "bookings" ? "bookings" : 
              "profile"
            }
          />
        )}
        {activeView === "settings" && <Settings user={user} role={userRole} />}
        </div>
      </main>

      {/* Real-time Toast Notifications */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none" id="toast-notifications-container">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9, transition: { duration: 0.2 } }}
              className="bg-white/95 backdrop-blur-md border border-slate-150 shadow-2xl shadow-slate-200/50 rounded-2xl p-4 flex items-start gap-3 pointer-events-auto relative overflow-hidden"
              id={`toast-${toast.id}`}
            >
              {/* Subtle colored accent left bar */}
              <div className={`absolute left-0 top-0 bottom-0 w-1 ${toast.type === "success" ? "bg-emerald-500" : "bg-indigo-500"}`} />

              <div className="flex-1 ml-1">
                <div className="flex items-start justify-between gap-4">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 leading-none">
                    {toast.type === "success" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                    )}
                    {toast.title}
                  </h4>
                  <button
                    onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                    className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors leading-none -mt-1 -mr-1"
                    id={`close-toast-${toast.id}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10px] text-slate-600 font-medium mt-1.5 pr-4 leading-normal">{toast.message}</p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
