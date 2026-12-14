import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuthStore } from "../store/useAuthStore";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { BrandMark, Wordmark } from "../components/brand/Brand";
import { RoadScene } from "../components/brand/RoadScene";

export function Login() {
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg flex">
      {/* Panneau de marque : grand écran seulement. */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-primary flex-col justify-between px-14 pt-14 pb-0 text-white overflow-hidden">
        <div className="flex items-center gap-3">
          <Wordmark height={30} tone="light" />
          <span className="text-sm font-medium text-white/65 mt-1.5">Admin</span>
        </div>
        <div className="max-w-md">
          <p className="text-[15px] font-medium text-citron">Covoiturage entre les villes du Sénégal</p>
          <h1 className="text-[44px] leading-[1.05] font-semibold tracking-[-0.02em] mt-3">
            Ensemble, c’est moins cher.
          </h1>
          <p className="text-white/75 text-base mt-5 leading-relaxed">
            Trajets, chauffeurs, alertes SOS et crédit des chauffeurs : tout le suivi de la plateforme au même
            endroit.
          </p>
        </div>
        <RoadScene className="w-[calc(100%+3.5rem)] -mr-14 h-auto block" />
      </div>

      {/* Formulaire */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[400px]">
          <div className="flex flex-col items-start mb-8">
            <BrandMark size={44} className="mb-6 lg:hidden" />
            <h2 className="text-[28px] font-semibold text-ink-primary tracking-[-0.01em]">Connexion</h2>
            <p className="text-sm text-ink-secondary mt-1.5">
              Espace réservé à l’équipe Bokkoo. Connectez-vous avec votre compte administrateur.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate={false}>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-sm font-medium text-ink-primary">
                Adresse e-mail
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12"
                placeholder="nom@bokkoo.com"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium text-ink-primary">
                Mot de passe
              </label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-sm flex items-center justify-center text-ink-muted hover:text-ink-primary hover:bg-bg"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3.5 py-2.5">
                {error}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full h-12 text-[15px] mt-1">
              {loading ? <Loader2 size={18} className="animate-spin" aria-label="Connexion en cours" /> : "Se connecter"}
            </Button>
          </form>

          <p className="text-[13px] text-ink-muted mt-8">
            Un souci d’accès ? Écrivez à <span className="text-ink-secondary">support@bokkoo.com</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
