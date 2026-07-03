import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Shield, Loader2 } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { BACKEND_API } from "../config";
import Logo from "../assets/fire_logo.png";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${BACKEND_API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Login failed");
      }

      login(data.access_token);
      navigate("/dashboard");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6 bg-zinc-900/50 p-8 rounded-xl border border-zinc-800">
        <div className="flex flex-col items-center gap-2">
          <img src={Logo} alt="FireWatch" className="w-12 h-12 rounded-full border border-zinc-700" />
          <h1 className="text-xl font-bold text-white tracking-widest uppercase">FireWatch</h1>
          <p className="text-sm text-zinc-500">Sign in to the control panel</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1">
            <Input
              type="email"
              placeholder="Admin Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-zinc-950 border-zinc-800 text-zinc-200 focus-visible:ring-zinc-700"
              required
            />
          </div>
          <div className="space-y-1">
            <Input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-zinc-950 border-zinc-800 text-zinc-200 focus-visible:ring-zinc-700"
              required
            />
          </div>

          {error && <div className="text-xs text-red-500 bg-red-500/10 p-2 rounded border border-red-500/20">{error}</div>}

          <Button type="submit" disabled={loading} className="w-full bg-white text-black hover:bg-zinc-200">
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Shield className="h-4 w-4 mr-2" />}
            Authenticate
          </Button>
        </form>
      </div>
    </div>
  );
}