'use client';

import { useState } from 'react';
import { KeyRound, Save, Settings2, ShieldAlert } from 'lucide-react';
import { PasskeyForm } from '@/components/auth/PasskeyForm';
import { portal } from '@/lib/portal-client';
import { type PlatformSettingRow, formatIst, isFreshAuthError } from './types';

export function SettingsSecurityPanel({
  settings,

  onReload,
  onRequireReauth,
}: {
  settings: PlatformSettingRow[];

  onReload: () => Promise<void>;
  onRequireReauth: (message: string) => void;
}) {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('{}');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function saveSetting(key: string, rawJson: string) {
    setError('');
    setNotice('');
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      setError(`Setting "${key}" value must be valid JSON.`);
      return;
    }
    setBusy(true);
    try {
      await portal(
        'admin',
        `admin/settings/${encodeURIComponent(key)}`,
        { value: parsed },
        'PUT',
      );
      setNotice(`Saved setting "${key}".`);
      setNewKey('');
      await onReload();
    } catch (err) {
      if (isFreshAuthError(err)) {
        onRequireReauth((err as Error).message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
        >
          {notice}
        </p>
      )}

      {/* Backup Passkey Enrollment */}
      <section className="rounded-2xl border border-[#141613]/10 bg-white p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#272b22]" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[#141613]">
            Security & backup passkey enrollment
          </h3>
        </div>
        <p className="mt-1 text-sm text-[#141613]/70">
          Register a secondary WebAuthn passkey (hardware key or synced passkey)
          within 5 minutes of signing in so you never lose staff portal access.
        </p>
        <div className="mt-4 max-w-md rounded-xl border border-[#141613]/10 bg-[#f5f6f3]/50 p-4">
          <PasskeyForm scope="admin" backup />
        </div>
      </section>

      {/* Platform Settings */}
      <section className="space-y-4 rounded-2xl border border-[#141613]/10 bg-white p-5">
        <div className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-[#272b22]" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[#141613]">
            Platform configuration flags
          </h3>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {settings
            .filter((s) => s.key !== 'announcements')
            .map((setting) => (
              <SettingEditorCard
                key={setting.key}
                setting={setting}
                busy={busy}
                onSave={saveSetting}
              />
            ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^[a-zA-Z0-9_-]+$/.test(newKey.trim())) {
              setError(
                'Setting key can only contain letters, numbers, _ and -.',
              );
              return;
            }
            saveSetting(newKey.trim(), newVal);
          }}
          className="grid gap-3 rounded-xl border border-dashed border-[#141613]/20 bg-[#f5f6f3]/50 p-4 sm:grid-cols-[1fr_1.4fr_auto]"
        >
          <label className="text-xs font-medium">
            New setting key
            <input
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="e.g. maintenance_mode"
              className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 bg-white px-3 text-sm"
            />
          </label>
          <label className="text-xs font-medium">
            JSON value
            <input
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              placeholder='e.g. {"enabled":false}'
              className="mt-1 min-h-11 w-full rounded-xl border border-[#141613]/20 bg-white px-3 font-mono text-xs"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#10120f] px-4 text-sm font-semibold text-white hover:bg-[#272b22] disabled:opacity-50"
            >
              Add / Update
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function SettingEditorCard({
  setting,
  busy,
  onSave,
}: {
  setting: PlatformSettingRow;
  busy: boolean;
  onSave: (key: string, rawJson: string) => Promise<void>;
}) {
  const [val, setVal] = useState(JSON.stringify(setting.value, null, 2));
  return (
    <div className="space-y-2 rounded-xl border border-[#141613]/10 p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-[#272b22]">
          {setting.key}
        </span>
        <span className="text-[#141613]/55">
          Updated {formatIst(setting.updated_at)}
        </span>
      </div>
      <textarea
        rows={3}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        className="w-full rounded-lg border border-[#141613]/20 p-2 font-mono text-xs"
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => onSave(setting.key, val)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#10120f] px-3.5 text-xs font-semibold text-white hover:bg-[#252823] disabled:opacity-50"
      >
        <Save className="h-3.5 w-3.5" aria-hidden="true" />
        Save {setting.key}
      </button>
    </div>
  );
}
