'use client';

import { useState } from 'react';
import { X, Eye, EyeOff, ExternalLink, AlertTriangle } from 'lucide-react';

const platformConfig = {
  facebook: {
    name: 'Facebook',
    fields: [
      { key: 'appId', label: 'App ID', type: 'text', help: 'https://developers.facebook.com/apps/' },
      { key: 'appSecret', label: 'App Secret', type: 'password', help: 'https://developers.facebook.com/apps/' },
      {
        key: 'pageId',
        label: 'Page ID (Optional — only if auto-detection fails)',
        type: 'text',
        optional: true,
        help: 'https://developers.facebook.com/tools/explorer/',
      },
      {
        key: 'pageAccessToken',
        label: 'Page Access Token (Optional — only if auto-detection fails)',
        type: 'password',
        optional: true,
        help: 'https://developers.facebook.com/tools/explorer/',
      },
    ],
    warning:
      'Enter your App ID and App Secret, then click "Save & Authorize". ' +
      'PostHive will auto-detect your Facebook Page. ' +
      'If auto-detection fails, open the Graph API Explorer (link next to each field), ' +
      'run GET /me/accounts to get your Page ID and Page Access Token, then enter them above.',
  },


  instagram: {
    name: 'Instagram',
    fields: [
      { key: 'igBusinessAccountId', label: 'Instagram Business Account ID', type: 'text', help: 'https://developers.facebook.com/tools/explorer/' },
      { key: 'pageAccessToken', label: 'Facebook Page Access Token', type: 'password', help: 'https://developers.facebook.com/tools/explorer/' },
      { key: 'pageId', label: 'Facebook Page ID', type: 'text', help: 'https://developers.facebook.com/tools/explorer/' },
    ],
    warning:
      'App Review is required for Instagram posting in production. The Instagram account must be connected to a Facebook Page.',
  },

  youtube: {
    name: 'YouTube (via Anaella)',
    fields: [
      {
        key: 'anaellaApiKey',
        label: 'Anaella API Key',
        type: 'password',
        help: 'https://anaella.com',
      },
      {
        key: 'channelId',
        label: 'YouTube Channel ID (Optional — auto-detected if empty)',
        type: 'text',
        optional: true,
        help: 'https://api.anaella.com/swagger',
      },
    ],
    warning:
      'PostHive uploads to YouTube through the Anaella API (anaella.com). ' +
      'Generate an API Key (ana_...) in your Anaella workspace (Settings → API keys) and paste it here. ' +
      'If a YouTube channel is already linked in your Anaella workspace, PostHive will detect it automatically; ' +
      'otherwise you will be redirected to Anaella to authorize your YouTube channel.',
  },

  tiktok: {
    name: 'TikTok (via Buffer)',
    fields: [
      {
        key: 'bufferApiKey',
        label: 'Buffer API Key',
        type: 'password',
        help: 'https://publish.buffer.com/settings/api',
      },
      {
        key: 'channelId',
        label: 'TikTok Channel ID (Optional — auto-detected if empty)',
        type: 'text',
        optional: true,
        help: 'https://publish.buffer.com/settings/channels',
      },
    ],
    warning:
      'PostHive connects to TikTok using the Buffer API. First, ensure your TikTok account is added as a connected channel in Buffer (at publish.buffer.com). Then generate your API Key in Buffer Settings (publish.buffer.com/settings/api) and paste it here.',
  },

  // ─── Twitter / X ──────────────────────────────────────────────────────────
  // Uses OAuth 1.0a.  The modal only asks for the Consumer Key pair — the
  // Access Token + Secret are obtained automatically via the OAuth redirect
  // flow (authorize → callback routes).  Do NOT use OAuth 2.0 credentials here.
  twitter: {
    name: 'Twitter / X',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key (Consumer Key)',
        type: 'text',
        help: 'https://developer.x.com/en/portal/projects-and-apps',
      },
      {
        key: 'apiKeySecret',
        label: 'API Key Secret (Consumer Secret)',
        type: 'password',
        help: 'https://developer.x.com/en/portal/projects-and-apps',
      },
    ],
    warning:
      'Enter your OAuth 1.0a API Key and API Key Secret from the X Developer Portal (Keys and Tokens tab). ' +
      'Do NOT use the OAuth 2.0 Client ID / Client Secret — those are different. ' +
      'CRITICAL: Your Developer App MUST be attached to a Project in the X Developer Portal. Standalone Apps cannot access the API v2 endpoints used for posting and will fail with a 403 error. Also, make sure to enable OAuth 1.0a in User Authentication Settings, set permissions to "Read and Write", and regenerate your API Keys after moving the app to a Project.',
  },

  bluesky: {
    name: 'Bluesky',
    fields: [
      { key: 'identifier', label: 'Handle or Email', type: 'text', help: 'https://bsky.app/' },
      { key: 'password', label: 'App Password', type: 'password', help: 'https://bsky.app/settings/app-passwords' },
    ],
    warning:
      'Enter your Bluesky handle (e.g. yourname.bsky.social) or email, and an App Password. ' +
      'For security, you should NOT use your main account password. Go to Settings > App Passwords in your Bluesky client to create a dedicated App Password for PostHive.',
  },

  mastodon: {
    name: 'Mastodon',
    fields: [
      { key: 'instanceUrl', label: 'Instance URL / Domain', type: 'text', help: 'https://joinmastodon.org/servers' },
    ],
    warning:
      'Enter the domain of your Mastodon instance (e.g. mastodon.social, mstdn.social). ' +
      'PostHive will dynamically register a client app on your instance and redirect you to authorize and log in.',
  },
};

// ---------------------------------------------------------------------------

export default function CredentialModal({ platform, onSave, onClose }) {
  const config = platformConfig[platform];

  const [values, setValues] = useState(() => {
    const init = {};
    config.fields.forEach((f) => {
      init[f.key] = f.type === 'checkbox' ? false : '';
    });
    return init;
  });

  const [showPassword, setShowPassword] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const toggleShow = (key) =>
    setShowPassword((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleChange = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const emptyField = config.fields.find((f) => {
      if (f.type === 'checkbox') return false;
      if (f.optional) return false;  // skip optional fields
      return !values[f.key]?.trim();
    });

    if (emptyField) {
      setError(`Please fill in all fields (${emptyField.label} is empty).`);
      return;
    }

    setLoading(true);
    try {
      const result = await onSave(values);
      if (result?.redirectUrl) {
        window.location.href = result.redirectUrl;
      } else {
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save credentials.');
    } finally {
      setLoading(false);
    }
  };

  const needsOAuth =
    platform === 'facebook' ||
    platform === 'twitter' ||
    platform === 'mastodon';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 w-full max-w-md shadow-xl border border-zinc-200 dark:border-zinc-800 max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">Connect {config.name}</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning banner */}
        <div className="mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-sm flex gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium mb-0.5">Important</p>
            <p>{config.warning}</p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {config.fields.map((field) => (
            <div key={field.key}>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium">{field.label}</label>
                <a
                  href={field.help}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  Where do I find this?
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="relative">
                {field.type === 'checkbox' ? (
                  <div className="flex items-center gap-2 py-1">
                    <input
                      id={`field-${field.key}`}
                      type="checkbox"
                      checked={values[field.key] === true}
                      onChange={(e) => handleChange(field.key, e.target.checked)}
                      className="w-4 h-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label
                      htmlFor={`field-${field.key}`}
                      className="text-sm text-zinc-600 dark:text-zinc-400"
                    >
                      Enabled
                    </label>
                  </div>
                ) : (
                  <>
                    <input
                      type={showPassword[field.key] ? 'text' : field.type}
                      value={values[field.key]}
                      onChange={(e) => handleChange(field.key, e.target.value)}
                      className="w-full border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 pr-10 text-sm bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder={`Enter your ${field.label}`}
                    />
                    {field.type === 'password' && (
                      <button
                        type="button"
                        onClick={() => toggleShow(field.key)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                      >
                        {showPassword[field.key]
                          ? <EyeOff className="w-4 h-4" />
                          : <Eye className="w-4 h-4" />}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="pt-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">
              Your credentials are stored securely. Treat them like passwords.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2 font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : needsOAuth ? 'Save & Authorize' : 'Save Credentials'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
