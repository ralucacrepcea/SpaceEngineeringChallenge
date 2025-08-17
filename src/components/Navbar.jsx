import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { useNavigate } from "react-router-dom";

export default function Navbar() {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

  return (
    <nav className="w-full bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-700 shadow-sm">
      <button
        onClick={handleLogout}
        className="bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-md font-semibold transition shadow"
      >
        Logout
      </button>
    </nav>
  );
}
