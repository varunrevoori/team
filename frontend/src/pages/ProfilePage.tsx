import React, { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import client from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Spinner } from '../components/ui/Spinner';

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const [form, setForm] = useState({ name: user?.name || '', emailOptOut: user?.emailOptOut || false });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user) setForm({ name: user.name, emailOptOut: user.emailOptOut });
  }, [user]);

  const update = useMutation({
    mutationFn: (data: { name?: string; emailOptOut?: boolean; themePreference?: string }) =>
      client.put(`/users/${user!.id}`, data),
    onSuccess: (res) => {
      updateUser(res.data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const handleThemeChange = async (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    await client.put(`/users/${user!.id}`, { themePreference: newTheme });
    updateUser({ themePreference: newTheme });
  };

  if (!user) return null;

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">Profile Settings</h1>

      <div className="card p-6 space-y-6">
        {/* Avatar */}
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-blue-600 flex items-center justify-center text-white text-2xl font-bold">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-gray-900 dark:text-gray-100">{user.name}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">{user.email}</p>
          </div>
        </div>

        <hr className="border-gray-200 dark:border-gray-700" />

        {/* Profile form */}
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Personal Information</h2>
          <div>
            <label className="label">Display Name</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Email Address</label>
            <input className="input opacity-60 cursor-not-allowed" value={user.email} disabled />
            <p className="text-xs text-gray-400 mt-1">Email cannot be changed</p>
          </div>
        </div>

        <hr className="border-gray-200 dark:border-gray-700" />

        {/* Preferences */}
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Preferences</h2>

          <div>
            <label className="label">Theme</label>
            <div className="flex gap-3">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => handleThemeChange(t)}
                  className={`flex-1 py-3 rounded-xl border-2 text-sm font-medium transition-colors ${
                    theme === t
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  {t === 'light' ? '☀️ Light' : '🌙 Dark'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Email Notifications</p>
              <p className="text-xs text-gray-400 dark:text-gray-500">Receive email alerts for task assignments and RCA reviews</p>
            </div>
            <button
              onClick={() => setForm((f) => ({ ...f, emailOptOut: !f.emailOptOut }))}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${!form.emailOptOut ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'}`}
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${!form.emailOptOut ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
        </div>

        <hr className="border-gray-200 dark:border-gray-700" />

        <div className="flex items-center gap-3">
          <button
            onClick={() => update.mutate({ name: form.name, emailOptOut: form.emailOptOut })}
            disabled={update.isPending}
            className="btn-primary"
          >
            {update.isPending ? <Spinner size="sm" /> : 'Save Changes'}
          </button>
          {saved && <span className="text-sm text-green-600 dark:text-green-400">✓ Saved</span>}
        </div>
      </div>
    </div>
  );
}
