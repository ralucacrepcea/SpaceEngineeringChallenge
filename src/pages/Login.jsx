import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();

    if (!email || !password) {
      return toast.error("Please enter both email and password.");
    }

    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      const uid = userCred.user.uid;

      const userDoc = await getDoc(doc(db, "users", uid));
      const role = userDoc.data()?.role;

      toast.success("Logged in successfully!");

      if (role === "admin") navigate("/admin");
      else if (role === "professor") navigate("/professor");
      else if (role === "team") navigate("/team");
      else navigate("/dashboard");
    } catch (error) {
      toast.error("Login failed: " + error.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center px-4">
      <form onSubmit={handleLogin} className="bg-slate-800 p-8 rounded-xl shadow-md w-full max-w-md">
        <h2 className="text-3xl font-bold mb-6 text-center">🚀 Login</h2>

        <label className="text-sm mb-1 block">Email address</label>
        <input
          type="email"
          className="w-full mb-4 px-4 py-2 bg-slate-700 border border-slate-600 rounded-md placeholder-slate-400"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label className="text-sm mb-1 block">Password</label>
        <input
          type="password"
          className="w-full mb-6 px-4 py-2 bg-slate-700 border border-slate-600 rounded-md placeholder-slate-400"
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 py-2 rounded-md font-semibold">
          Login
        </button>

        <div className="mt-6 text-center text-sm text-slate-400">
          Don't have an account?{" "}
          <Link to="/signup" className="text-indigo-400 underline">
            Sign up
          </Link>
        </div>

        <div className="mt-2 text-center text-sm text-slate-400">
          <Link to="/" className="text-slate-400 underline">
            ← Back to landing page
          </Link>
        </div>
      </form>
    </div>
  );
}
