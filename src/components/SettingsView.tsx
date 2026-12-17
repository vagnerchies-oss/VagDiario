import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, KeyRound, Lock, Plus, Shield, Tag, Trash2, Upload } from 'lucide-react';
import type { QuickCategory, VaultData } from '../types/diary';
import { downloadTextFile } from '../lib/download';
import { getTodayIso } from '../lib/dateUtils';
import { getActiveCategories } from '../lib/categories';

interface SettingsViewProps {
  vault: VaultData;
  onLock: () => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  onExportBackup: (includePhotos: boolean) => Promise<string>;
  onImportBackup: (backupJson: string, password: string) => Promise<void>;
  onAddCategory: (label: string) => boolean;
  onRemoveCategory: (categoryId: string) => void;
}

export function SettingsView({
  vault,
  onLock,
  onChangePassword,
  onExportBackup,
  onImportBackup,
  onAddCategory,
  onRemoveCategory,
}: SettingsViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdMessage, setPwdMessage] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const [restorePassword, setRestorePassword] = useState('');
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [includePhotosInBackup, setIncludePhotosInBackup] = useState(true);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<QuickCategory | null>(null);

  const activeCategories = getActiveCategories(vault);

  const dayCount = Object.keys(vault.days).length;
  const topicCount = Object.values(vault.days).reduce((sum, d) => sum + d.topics.length, 0);
  const placeCount = Object.keys(vault.places).length;
  const photoCount = Object.values(vault.days).reduce(
    (sum, d) => sum + (d.photoIds?.length ?? 0),
    0,
  );

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwdMessage(null);
    setPwdError(null);

    if (newPassword.length < 8) {
      setPwdError('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }

    const ok = await onChangePassword(currentPassword, newPassword);
    if (!ok) {
      setPwdError('Senha atual incorreta.');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setPwdMessage('Senha alterada e cofre recriptografado.');
  };

  const handleExportBackupClick = async () => {
    setBackupError(null);
    setBackupMessage(null);
    try {
      const json = await onExportBackup(includePhotosInBackup);
      downloadTextFile(
        `vagdiario-backup-${getTodayIso()}.json`,
        json,
        'application/json;charset=utf-8',
      );
      setBackupMessage('Backup criptografado baixado.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Erro ao exportar backup.');
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingRestoreJson(await file.text());
    setBackupError(null);
    setBackupMessage(null);
  };

  const handleRestoreSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingRestoreJson) return;
    setBackupError(null);
    try {
      await onImportBackup(pendingRestoreJson, restorePassword);
      setPendingRestoreJson(null);
      setRestorePassword('');
      setBackupMessage('Backup restaurado com sucesso.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Erro ao restaurar backup.');
    }
  };

  return (
    <div className="h-full overflow-y-auto px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-4 space-y-4">
      <section className="bg-slate-900/60 border border-white/[0.07] rounded-3xl p-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-400" />
            Cofre Local
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {dayCount} dias · {topicCount} tópicos · {placeCount} locais · {photoCount} fotos
          </p>
        </div>
        <button
          type="button"
          onClick={onLock}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-slate-200 active:scale-95 transition"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Bloquear</span>
        </button>
      </section>

      <section className="bg-slate-900/60 border border-white/[0.07] rounded-3xl p-4 space-y-3">
        <h2 className="text-sm font-bold text-slate-100">Backup Criptografado</h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          Como seus dados ficam 100% no navegador do celular, faça backups periódicos para não perder registros ao trocar de aparelho.
        </p>

        {photoCount > 0 && (
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includePhotosInBackup}
              onChange={(e) => setIncludePhotosInBackup(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950 text-amber-500"
            />
            <span>Incluir fotos comprimidas no backup</span>
          </label>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportBackupClick}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar Backup</span>
          </button>

          <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Restaurar</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>
        </div>

        {pendingRestoreJson && (
          <form onSubmit={handleRestoreSubmit} className="space-y-2 pt-2 border-t border-slate-800">
            <input
              type="password"
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
              placeholder="Digite a senha do backup"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingRestoreJson(null)}
                className="flex-1 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold"
              >
                Confirmar Restauração
              </button>
            </div>
          </form>
        )}

        {backupMessage && <p className="text-xs text-emerald-400">{backupMessage}</p>}
        {backupError && <p className="text-xs text-rose-400">{backupError}</p>}
      </section>

      <section className="bg-slate-900/60 border border-white/[0.07] rounded-3xl p-4 space-y-3">
        <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-400" />
          Alterar Senha Local
        </h2>

        <form onSubmit={handlePasswordSubmit} className="space-y-2.5">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Senha atual"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nova senha (mín. 8 caracteres)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs"
          />
          {pwdMessage && <p className="text-xs text-emerald-400">{pwdMessage}</p>}
          {pwdError && <p className="text-xs text-rose-400">{pwdError}</p>}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100"
          >
            Atualizar Senha
          </button>
        </form>
      </section>

      <section className="bg-slate-900/60 border border-white/[0.07] rounded-3xl p-4 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Tag className="w-4 h-4 text-amber-400" />
            Categorias Rápidas
          </h2>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Adicione ou remova categorias dos atalhos. Categorias removidas continuam salvas como histórico nos tópicos e fotos anteriores.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCategoryError(null);
            if (!newCategoryName.trim()) {
              setCategoryError('Digite o nome da categoria.');
              return;
            }
            const added = onAddCategory(newCategoryName);
            if (!added) {
              setCategoryError('Categoria já existe ou é inválida.');
              return;
            }
            setNewCategoryName('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="Nova categoria (ex.: Viagem)"
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>
        </form>

        {categoryError && <p className="text-xs text-rose-400">{categoryError}</p>}

        {pendingDeleteCategory && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 space-y-2">
            <p className="text-xs text-rose-200 leading-relaxed">
              Remover a categoria <strong>{pendingDeleteCategory.label}</strong> dos atalhos? Ela continuará salva como histórico nos tópicos e fotos onde já foi usada.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteCategory(null)}
                className="flex-1 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemoveCategory(pendingDeleteCategory.id);
                  setPendingDeleteCategory(null);
                }}
                className="flex-1 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold"
              >
                Confirmar remoção
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {activeCategories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-slate-200"
            >
              <span>{cat.label}</span>
              <button
                type="button"
                onClick={() => setPendingDeleteCategory(cat)}
                aria-label={`Remover categoria ${cat.label}`}
                className="text-slate-500 hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
