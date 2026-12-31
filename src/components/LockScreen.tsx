import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Lock, ShieldCheck, Upload } from 'lucide-react';
import { MAX_BACKUP_BYTES } from '../lib/storage';

interface LockScreenProps {
  hasVault: boolean;
  onCreateVault: (password: string) => Promise<void>;
  onUnlockVault: (password: string) => Promise<boolean>;
  onRestoreBackup: (backupJson: string, password: string) => Promise<void>;
}

export function LockScreen({
  hasVault,
  onCreateVault,
  onUnlockVault,
  onRestoreBackup,
}: LockScreenProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingBackupJson, setPendingBackupJson] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const now = Date.now();
    if (now < cooldownUntil) {
      const waitSeconds = Math.ceil((cooldownUntil - now) / 1000);
      setError(`Aguarde ${waitSeconds}s antes de tentar novamente.`);
      return;
    }

    if (!password) {
      setError('Digite sua senha.');
      return;
    }

    setLoading(true);
    try {
      if (pendingBackupJson) {
        await onRestoreBackup(pendingBackupJson, password);
        setFailedAttempts(0);
        setCooldownUntil(0);
        return;
      }

      if (!hasVault) {
        if (password.length < 8) {
          setError('Use pelo menos 8 caracteres na senha.');
          setLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('As senhas não conferem.');
          setLoading(false);
          return;
        }
        await onCreateVault(password);
      } else {
        const ok = await onUnlockVault(password);
        if (!ok) {
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          if (nextAttempts >= 3) {
            const delayMs = Math.min(30_000, 1000 * 2 ** (nextAttempts - 3));
            setCooldownUntil(Date.now() + delayMs);
            setError(`Senha incorreta. Aguarde ${Math.ceil(delayMs / 1000)}s para tentar novamente.`);
          } else {
            setError('Senha incorreta.');
          }
        } else {
          setFailedAttempts(0);
          setCooldownUntil(0);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao acessar o cofre local.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setError('Arquivo de backup excede o limite permitido (50 MB).');
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      setPendingBackupJson(text);
      setError(null);
    } catch {
      setError('Não foi possível ler o arquivo de backup.');
    }
  };

  return (
    <div className="min-h-screen bg-[#1e1f26] text-zinc-100 flex flex-col justify-center px-5 py-8">
      <div className="relative animate-app-enter w-full max-w-sm mx-auto bg-[#262830]/90 backdrop-blur-xl border border-white/10 rounded-3xl p-6 shadow-2xl">
        <span className="absolute top-4 right-5 text-[10px] font-medium text-zinc-400 tabular-nums">
          v{__APP_VERSION__}
        </span>
        <div className="flex items-center gap-3.5 mb-6 pr-12">
          <div className="w-12 h-12 rounded-2xl bg-violet-400/15 border border-violet-400/30 flex items-center justify-center text-violet-300">
            {hasVault ? <Lock className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">MeuDiario</h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              {pendingBackupJson
                ? 'Restaurar backup criptografado'
                : hasVault
                  ? 'Desbloqueie seu diário local'
                  : 'Crie sua senha de criptografia local'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              {pendingBackupJson ? 'Senha do backup' : 'Senha local'}
            </label>
            <input
              type="password"
              autoFocus
              autoComplete={hasVault && !pendingBackupJson ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite sua senha"
              className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3.5 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
            />
          </div>

          {!hasVault && !pendingBackupJson && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Confirmar senha
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita sua senha"
                className="w-full rounded-2xl bg-[#1e1f26] border border-white/[0.10] px-3.5 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-violet-400 hover:bg-violet-300 active:scale-[0.98] disabled:opacity-50 text-[#1e1f26] font-semibold py-3 text-sm transition"
          >
            {loading
              ? 'Processando...'
              : pendingBackupJson
                ? 'Restaurar e Abrir'
                : hasVault
                  ? 'Desbloquear'
                  : 'Criar Diário Criptografado'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-white/[0.08]">
          {pendingBackupJson ? (
            <button
              type="button"
              onClick={() => {
                setPendingBackupJson(null);
                setError(null);
              }}
              className="w-full text-xs text-zinc-400 hover:text-zinc-200 py-1"
            >
              Cancelar restauração
            </button>
          ) : (
            <label className="flex items-center justify-center gap-2 text-xs text-zinc-400 hover:text-violet-300 cursor-pointer py-1">
              <Upload className="w-3.5 h-3.5" />
              <span>Restaurar de um arquivo de backup (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}
        </div>

        <p className="mt-4 text-[11px] text-zinc-500 text-center leading-relaxed">
          Seus dados ficam 100% no seu celular, criptografados com AES-256-GCM. Não há recuperação de senha sem backup.
        </p>
      </div>
    </div>
  );
}
