import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const DEMO_ACCOUNTS = [
  "admin@demo.local",
  "finance@demo.local",
  "analyst@demo.local",
  "ops@demo.local",
  "auditor@demo.local",
  "viewer@demo.local",
];

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email || !password) {
      setError("Email and password are required.");
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ??
          "Unable to sign in. Please check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleDemoLogin(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("demo-password");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="h-12 w-12 rounded-lg bg-primary flex items-center justify-center mb-3">
            <ShieldCheck className="text-primary-foreground" size={24} />
          </div>
          <h1 className="text-lg font-semibold">AI Finance Controller</h1>
          <p className="text-xs text-muted-foreground mt-1">Enterprise financial decision & control platform</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-card border border-border rounded-lg p-6 space-y-4 shadow-sm"
        >
          {error && (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full px-3 py-2 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" className="rounded border-border" />
            Remember this session
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground text-sm font-medium py-2 rounded-md hover:opacity-90 disabled:opacity-60"
          >
            {loading && <Loader2 className="animate-spin" size={14} />}
            Sign in
          </button>

          <button type="button" className="w-full text-xs text-muted-foreground hover:text-foreground">
            Forgot password?
          </button>
        </form>

        <div className="mt-4 bg-card border border-border rounded-lg p-4">
          <p className="text-xs font-medium mb-1">Demo accounts</p>
          <p className="text-[11px] text-muted-foreground mb-2">
            Password for all demo accounts: <span className="font-mono">demo-password</span>
          </p>
          <div className="space-y-1">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc}
                onClick={() => handleDemoLogin(acc)}
                className="w-full text-left text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded px-2 py-1.5 font-mono"
              >
                {acc}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
