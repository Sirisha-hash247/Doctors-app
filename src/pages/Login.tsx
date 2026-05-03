import { useState } from "react";
import { auth, db } from "../firebase";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { Stethoscope, User as UserIcon, LogIn } from "lucide-react";
import { motion } from "motion/react";

export default function Login() {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (role: "doctor" | "patient") => {
    setLoading(role === "doctor" ? "doctor" : "patient");
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Check if user exists in Firestore
      const userRef = doc(db, "users", user.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          role: role,
          createdAt: serverTimestamp(),
        });
      }

      navigate("/");
    } catch (error) {
      console.error("Login error:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-white rounded-3xl shadow-xl p-10 border border-gray-100"
      >
        <div className="text-center mb-10">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-200">
            <Stethoscope className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">HealthSync</h1>
          <p className="text-gray-500">Secure Telehealth & EHR Platform</p>
        </div>

        <div className="space-y-4">
          <button
            onClick={() => handleLogin("doctor")}
            disabled={!!loading}
            className="w-full flex items-center justify-between p-5 bg-white border-2 border-gray-100 rounded-2xl hover:border-blue-600 hover:bg-blue-50 transition-all group disabled:opacity-50"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center group-hover:bg-blue-600 transition-colors">
                <Stethoscope className="w-6 h-6 text-blue-600 group-hover:text-white" />
              </div>
              <div className="text-left">
                <p className="font-bold text-gray-900">I'm a Doctor</p>
                <p className="text-sm text-gray-500">Manage appointments & EHR</p>
              </div>
            </div>
            <LogIn className="w-5 h-5 text-gray-300 group-hover:text-blue-600" />
          </button>

          <button
            onClick={() => handleLogin("patient")}
            disabled={!!loading}
            className="w-full flex items-center justify-between p-5 bg-white border-2 border-gray-100 rounded-2xl hover:border-blue-600 hover:bg-blue-50 transition-all group disabled:opacity-50"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center group-hover:bg-blue-600 transition-colors">
                <UserIcon className="w-6 h-6 text-green-600 group-hover:text-white" />
              </div>
              <div className="text-left">
                <p className="font-bold text-gray-900">I'm a Patient</p>
                <p className="text-sm text-gray-500">Book visits & view records</p>
              </div>
            </div>
            <LogIn className="w-5 h-5 text-gray-300 group-hover:text-blue-600" />
          </button>
        </div>

        <p className="mt-8 text-center text-xs text-gray-400">
          By signing in, you agree to our Terms of Service and Privacy Policy.
        </p>
      </motion.div>
    </div>
  );
}
