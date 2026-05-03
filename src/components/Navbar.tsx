import { Link, useNavigate } from "react-router-dom";
import { auth } from "../firebase";
import { signOut } from "firebase/auth";
import { LogOut, User, Calendar, FileText, Video } from "lucide-react";
import NotificationCenter from "./NotificationCenter";

export default function Navbar() {
  const navigate = useNavigate();
  const user = auth.currentUser;

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

  if (!user) return null;

  return (
    <nav className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 z-50 flex items-center justify-between px-6">
      <Link to="/" className="flex items-center gap-2 font-bold text-xl text-blue-600">
        <Video className="w-6 h-6" />
        <span>HealthSync</span>
      </Link>

      <div className="flex items-center gap-6">
        <Link to="/" className="flex items-center gap-2 text-gray-600 hover:text-blue-600 transition-colors">
          <Calendar className="w-4 h-4" />
          <span className="text-sm font-medium">Appointments</span>
        </Link>
        <Link to="/ehr" className="flex items-center gap-2 text-gray-600 hover:text-blue-600 transition-colors">
          <FileText className="w-4 h-4" />
          <span className="text-sm font-medium">EHR</span>
        </Link>
        <div className="h-6 w-px bg-gray-200 mx-2" />
        <div className="flex items-center gap-3">
          <NotificationCenter />
          <div className="h-6 w-px bg-gray-200 mx-2" />
          <div className="flex flex-col items-end">
            <span className="text-sm font-semibold text-gray-900">{user.displayName || "User"}</span>
            <span className="text-xs text-gray-500 capitalize">{user.email}</span>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 text-gray-400 hover:text-red-500 transition-colors"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </nav>
  );
}
