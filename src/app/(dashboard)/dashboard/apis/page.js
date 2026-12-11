'use client';

import { useState, useEffect } from 'react';
import { Key, Plus, Trash2, Clipboard, Check, Eye, EyeOff, Code, Terminal, Send, HelpCircle, AlertTriangle } from 'lucide-react';

export default function ApisPage() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyName, setKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  
  // Modal states for created key
  const [showCreatedModal, setShowCreatedModal] = useState(false);
  const [createdKeyData, setCreatedKeyData] = useState(null);
  const [copied, setCopied] = useState(false);

  // Playground / Docs states
  const [activeTab, setActiveTab] = useState('curl');
  const [hostUrl, setHostUrl] = useState('');

  // Default playground model
  const [playgroundKey, setPlaygroundKey] = useState('ph_live_your_actual_api_key_here');
  const [showApiToken, setShowApiToken] = useState(false);
  const [playgroundPlatform, setPlaygroundPlatform] = useState('twitter');
  const [playgroundCaption, setPlaygroundCaption] = useState('Hello world from the PostHive API! 🚀');
  const [playgroundMediaUrl, setPlaygroundMediaUrl] = useState('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800');
  
  // YouTube specific playground states (via Anaella)
  const [playgroundYoutubeTitle, setPlaygroundYoutubeTitle] = useState('My Amazing Video Tutorial');
  const [playgroundYoutubeDescription, setPlaygroundYoutubeDescription] = useState('Learn how to use PostHive in under 5 minutes with our automated API publishing integrations!');
  const [playgroundYoutubeThumbnailUrl, setPlaygroundYoutubeThumbnailUrl] = useState('');
  const [playgroundYoutubePrivacy, setPlaygroundYoutubePrivacy] = useState('public');
  const [playgroundYoutubeTags, setPlaygroundYoutubeTags] = useState('posthive, tutorial, api');
  const [playgroundYoutubeCategoryId, setPlaygroundYoutubeCategoryId] = useState('22');
  const [playgroundYoutubeMadeForKids, setPlaygroundYoutubeMadeForKids] = useState(false);
  const [playgroundYoutubeAiGenerated, setPlaygroundYoutubeAiGenerated] = useState(false);

  const [playgroundResponse, setPlaygroundResponse] = useState(null);
  const [sendingPlayground, setSendingPlayground] = useState(false);
  const [connectionTestKey, setConnectionTestKey] = useState('');
  const [showConnectionTestKey, setShowConnectionTestKey] = useState(false);
  const [connectionTestResponse, setConnectionTestResponse] = useState(null);
  const [testingConnection, setTestingConnection] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setHostUrl(window.location.origin);
    }
    fetchKeys();
  }, []);

  const fetchKeys = async () => {
    try {
      const res = await fetch('/api/keys');
      if (res.ok) {
        const data = await res.json();
        setKeys(data.keys || []);
      }
    } catch (err) {
      console.error('Failed to fetch keys:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateKey = async (e) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: keyName }),
      });
      const data = await res.json();
      if (res.ok) {
        setCreatedKeyData(data);
        if (data.rawKey) setConnectionTestKey(data.rawKey);
        setShowCreatedModal(true);
        setKeyName('');
        fetchKeys();
      } else {
        alert(data.error || 'Failed to create API key');
      }
    } catch (err) {
      console.error('Create key error:', err);
      alert('An error occurred. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeKey = async (id) => {
    if (!confirm('Are you sure you want to revoke this API key? Any applications currently using this key will immediately lose access.')) {
      return;
    }
    setRevokingId(id);
    try {
      const res = await fetch('/api/keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setKeys(prev => prev.filter(k => k.id !== id));
      } else {
        alert('Failed to revoke API key');
      }
    } catch (err) {
      console.error('Revoke key error:', err);
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopyKey = () => {
    if (!createdKeyData?.rawKey) return;
    navigator.clipboard.writeText(createdKeyData.rawKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const testApiConnection = async () => {
    setTestingConnection(true);
    setConnectionTestResponse(null);
    try {
      const res = await fetch('/api/test-connection', {
        headers: { Authorization: `Bearer ${connectionTestKey.trim()}` },
      });
      const data = await res.json();
      setConnectionTestResponse({ status: res.status, statusText: res.statusText, data });
      if (res.ok) fetchKeys();
    } catch (err) {
      setConnectionTestResponse({
        status: 500,
        statusText: 'Internal Error',
        data: { connected: false, error: err.message },
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const testApiPublish = async () => {
    setSendingPlayground(true);
    setPlaygroundResponse(null);
    try {
      const isYoutube = playgroundPlatform === 'youtube';
      const parsedTags = playgroundYoutubeTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const bodyPayload = isYoutube ? {
        platform: 'youtube',
        post_title: playgroundYoutubeTitle,
        description: playgroundYoutubeDescription,
        media_url: playgroundMediaUrl,
        privacy_status: playgroundYoutubePrivacy,
        ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
        ...(playgroundYoutubeCategoryId ? { category_id: playgroundYoutubeCategoryId } : {}),
        ...(playgroundYoutubeThumbnailUrl ? { thumbnail_url: playgroundYoutubeThumbnailUrl } : {}),
        made_for_kids: playgroundYoutubeMadeForKids,
        ai_generated: playgroundYoutubeAiGenerated,
      } : {
        platform: playgroundPlatform,
        caption: playgroundCaption,
        mediaUrl: playgroundMediaUrl || undefined,
      };

      const res = await fetch('/api/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${playgroundKey}`,
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      setPlaygroundResponse({
        status: res.status,
        statusText: res.statusText,
        data,
      });
    } catch (err) {
      setPlaygroundResponse({
        status: 500,
        statusText: 'Internal Error',
        data: { error: err.message },
      });
    } finally {
      setSendingPlayground(false);
    }
  };

  const isYoutube = playgroundPlatform === 'youtube';
  const parsedPlaygroundTags = playgroundYoutubeTags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const youtubePayloadStr = JSON.stringify({
    platform: 'youtube',
    post_title: playgroundYoutubeTitle,
    description: playgroundYoutubeDescription,
    media_url: playgroundMediaUrl,
    privacy_status: playgroundYoutubePrivacy,
    ...(parsedPlaygroundTags.length > 0 ? { tags: parsedPlaygroundTags } : {}),
    ...(playgroundYoutubeCategoryId ? { category_id: playgroundYoutubeCategoryId } : {}),
    ...(playgroundYoutubeThumbnailUrl ? { thumbnail_url: playgroundYoutubeThumbnailUrl } : {}),
    made_for_kids: playgroundYoutubeMadeForKids,
    ai_generated: playgroundYoutubeAiGenerated,
  }, null, 2);

  const standardPayloadStr = JSON.stringify({
    platform: playgroundPlatform,
    caption: playgroundCaption,
    mediaUrl: playgroundMediaUrl || undefined
  }, null, 2);

  const currentPayloadStr = isYoutube ? youtubePayloadStr : standardPayloadStr;

  const codeSnippets = {
    curl: `curl -X POST "${hostUrl}/api/publish" \\
  -H "Authorization: Bearer ${playgroundKey}" \\
  -H "Content-Type: application/json" \\
  -d '${currentPayloadStr.replace(/\n/g, '\n    ')}'`,
    js: `fetch('${hostUrl}/api/publish', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ${playgroundKey}',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(${currentPayloadStr.replace(/\n/g, '\n  ')})
})
.then(res => res.json())
.then(data => console.log(data))
.catch(err => console.error(err));`,
    nodejs: `const axios = require('axios');

async function publishPost() {
  try {
    const response = await axios.post('${hostUrl}/api/publish', ${currentPayloadStr.replace(/\n/g, '\n    ')}, {
      headers: {
        'Authorization': 'Bearer ${playgroundKey}',
        'Content-Type': 'application/json'
      }
    });

    console.log('Success:', response.data);
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
  }
}

publishPost();`,
    python: `import requests

url = "${hostUrl}/api/publish"
headers = {
    "Authorization": "Bearer ${playgroundKey}",
    "Content-Type": "application/json"
}
payload = ${currentPayloadStr.replace(/\n/g, '\n    ')}

response = requests.post(url, json=payload, headers=headers)
print(response.status_code)
print(response.json())`
  };

  return (
    <div className="space-y-10 pb-16">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold">Developer APIs</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Manage your secure API keys and programmatically publish content directly to social media networks using PostHive.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: API Key management */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
            <h2 className="text-base font-bold flex items-center gap-2 mb-2">
              <Key className="w-5 h-5 text-indigo-600" />
              Generate API Key
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              API keys allow you to send authenticated post requests to social media channels programmatically.
            </p>

            <form onSubmit={handleCreateKey} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Key Name</label>
                <input
                  type="text"
                  placeholder="e.g. Personal Blog Integration"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  className="w-full text-sm px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={creating || !keyName.trim()}
                className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {creating ? 'Generating...' : 'Create API Key'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
            <h2 className="text-base font-bold mb-4">Active API Keys</h2>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : keys.length === 0 ? (
              <div className="text-center py-8 text-zinc-500 text-sm">
                No API keys generated yet. Create one above to get started.
              </div>
            ) : (
              <div className="space-y-4">
                {keys.map((k) => (
                  <div
                    key={k.id}
                    className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 flex flex-col gap-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="text-sm font-bold text-zinc-800 dark:text-zinc-200 truncate max-w-[160px]">{k.name}</h4>
                        <code className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-950/30 px-2 py-0.5 rounded-md mt-1 inline-block">
                          {k.key_prefix}••••••••
                        </code>
                      </div>
                      <button
                        onClick={() => handleRevokeKey(k.id)}
                        disabled={revokingId === k.id}
                        className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors"
                        title="Revoke API key"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="border-t border-zinc-200 dark:border-zinc-800/80 pt-2 flex flex-col gap-1 text-[11px] text-zinc-500">
                      <div>Created: {new Date(k.created_at).toLocaleDateString()}</div>
                      <div>Last Used: {k.last_used ? new Date(k.last_used).toLocaleString() : 'Never'}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: API Documentation & Interactive playground */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
            <h2 className="text-base font-bold flex items-center gap-2 mb-2">
              <HelpCircle className="w-5 h-5 text-indigo-600" />
              Test Connection
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">
              Verify your API key before publishing. No post is created.
            </p>
            <div className="flex items-center gap-2 flex-wrap mb-3">
              <span className="text-[11px] font-bold text-white bg-blue-600 px-2 py-0.5 rounded uppercase">GET</span>
              <code className="text-xs font-bold bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 rounded-md">/api/test-connection</code>
            </div>
            <pre className="text-[11px] bg-zinc-950 text-zinc-300 p-3 rounded-xl overflow-x-auto font-mono mb-4">{`curl "${hostUrl}/api/test-connection" \\
  -H "Authorization: Bearer ph_live_your_key"`}</pre>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
                API key
              </label>
              <div className="relative">
                <input
                  type={showConnectionTestKey ? 'text' : 'password'}
                  placeholder="ph_live_..."
                  value={connectionTestKey}
                  onChange={(e) => {
                    setConnectionTestKey(e.target.value);
                    setConnectionTestResponse(null);
                  }}
                  className="w-full text-sm px-4 py-2.5 pr-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 transition-colors font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowConnectionTestKey((s) => !s)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                  aria-label={showConnectionTestKey ? 'Hide API key' : 'Show API key'}
                >
                  {showConnectionTestKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={testApiConnection}
                disabled={testingConnection || !connectionTestKey.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {testingConnection ? 'Testing...' : 'Test connection'}
              </button>
            </div>
            {connectionTestResponse && (
              <pre className={`mt-4 text-[11px] p-3 rounded-xl overflow-x-auto font-mono ${
                connectionTestResponse.data?.connected
                  ? 'bg-green-50 dark:bg-green-950/20 text-green-800 dark:text-green-300'
                  : 'bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-300'
              }`}>
                {JSON.stringify(connectionTestResponse, null, 2)}
              </pre>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between flex-wrap gap-4 bg-zinc-50/50 dark:bg-zinc-950/10">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Code className="w-5 h-5 text-indigo-600" />
                  Publish Post Endpoint
                </h2>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[11px] font-bold text-white bg-green-600 px-2 py-0.5 rounded uppercase">POST</span>
                  <code className="text-xs text-zinc-700 dark:text-zinc-300 font-bold bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 rounded-md">
                    /api/publish
                  </code>
                </div>
              </div>
              
              {/* Tab Selector */}
              <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
                {['curl', 'js', 'nodejs', 'python'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      activeTab === tab
                        ? 'bg-white dark:bg-zinc-900 shadow-sm text-zinc-950 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300'
                    }`}
                  >
                    {tab === 'curl' ? 'cURL' : tab === 'js' ? 'Fetch' : tab === 'nodejs' ? 'Node.js' : 'Python'}
                  </button>
                ))}
              </div>
            </div>

            {/* Code Snippet Box */}
            <div className="relative group bg-zinc-950 text-zinc-300 p-5 font-mono text-xs overflow-x-auto min-h-[160px] border-b border-zinc-200 dark:border-zinc-800">
              <pre className="whitespace-pre">{codeSnippets[activeTab]}</pre>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(codeSnippets[activeTab]);
                  alert('Code copied to clipboard!');
                }}
                className="absolute top-4 right-4 p-2 rounded-lg bg-zinc-900/50 hover:bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800/80 transition-colors opacity-0 group-hover:opacity-100"
                title="Copy code snippet"
              >
                <Clipboard className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Playground Controller */}
            <div className="p-6 space-y-6">
              <h3 className="text-sm font-bold flex items-center gap-2 text-zinc-800 dark:text-zinc-200">
                <Terminal className="w-4 h-4 text-indigo-600" />
                API Playground
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">API Token</label>
                    <div className="relative">
                      <input
                        type={showApiToken ? 'text' : 'password'}
                        placeholder="ph_live_..."
                        value={playgroundKey}
                        onChange={(e) => setPlaygroundKey(e.target.value)}
                        className="w-full text-xs px-3 py-2 pr-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiToken((s) => !s)}
                        className="absolute inset-y-0 right-0 flex items-center px-2.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                        aria-label={showApiToken ? 'Hide token' : 'Show token'}
                        tabIndex={-1}
                      >
                        {showApiToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Social Platform</label>
                    <select
                      value={playgroundPlatform}
                      onChange={(e) => setPlaygroundPlatform(e.target.value)}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                    >
                      <option value="twitter">Twitter / X</option>
                      <option value="mastodon">Mastodon</option>
                      <option value="facebook">Facebook</option>
                      <option value="instagram">Instagram</option>
                      <option value="youtube">YouTube</option>
                      <option value="tiktok">TikTok</option>
                      <option value="bluesky">Bluesky</option>
                    </select>
                  </div>

                  {playgroundPlatform === 'youtube' ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Video Title</label>
                        <input
                          type="text"
                          placeholder="e.g. Setting up PostHive APIs"
                          value={playgroundYoutubeTitle}
                          onChange={(e) => setPlaygroundYoutubeTitle(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Description</label>
                        <textarea
                          placeholder="Write video description..."
                          rows={3}
                          value={playgroundYoutubeDescription}
                          onChange={(e) => setPlaygroundYoutubeDescription(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors resize-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                          Video URL
                          <span className="text-[10px] text-red-500 font-bold">*Required for YouTube</span>
                        </label>
                        <input
                          type="text"
                          placeholder="https://example.com/video.mp4"
                          value={playgroundMediaUrl}
                          onChange={(e) => setPlaygroundMediaUrl(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                          Thumbnail URL
                          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-normal lowercase">(optional public HTTPS JPEG/PNG)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="https://example.com/thumbnail.jpg"
                          value={playgroundYoutubeThumbnailUrl}
                          onChange={(e) => setPlaygroundYoutubeThumbnailUrl(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Privacy</label>
                          <select
                            value={playgroundYoutubePrivacy}
                            onChange={(e) => setPlaygroundYoutubePrivacy(e.target.value)}
                            className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                          >
                            <option value="public">public</option>
                            <option value="unlisted">unlisted</option>
                            <option value="private">private</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Category ID</label>
                          <input
                            type="text"
                            placeholder="22"
                            value={playgroundYoutubeCategoryId}
                            onChange={(e) => setPlaygroundYoutubeCategoryId(e.target.value)}
                            className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Tags (comma-separated)</label>
                        <input
                          type="text"
                          placeholder="posthive, tutorial, api"
                          value={playgroundYoutubeTags}
                          onChange={(e) => setPlaygroundYoutubeTags(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                        />
                      </div>

                      <div className="flex items-center gap-4">
                        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={playgroundYoutubeMadeForKids}
                            onChange={(e) => setPlaygroundYoutubeMadeForKids(e.target.checked)}
                            className="rounded border-zinc-300 text-indigo-600"
                          />
                          made_for_kids
                        </label>
                        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={playgroundYoutubeAiGenerated}
                            onChange={(e) => setPlaygroundYoutubeAiGenerated(e.target.checked)}
                            className="rounded border-zinc-300 text-indigo-600"
                          />
                          ai_generated
                        </label>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide">Caption</label>
                        <textarea
                          placeholder="Write post content..."
                          rows={3}
                          value={playgroundCaption}
                          onChange={(e) => setPlaygroundCaption(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors resize-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                          Media URL
                          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-normal lowercase">(optional public image/video URL)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="https://example.com/image.jpg"
                          value={playgroundMediaUrl}
                          onChange={(e) => setPlaygroundMediaUrl(e.target.value)}
                          className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 transition-colors"
                        />
                      </div>
                    </>
                  )}

                  <button
                    onClick={testApiPublish}
                    disabled={sendingPlayground}
                    className="inline-flex items-center justify-center gap-2 w-full px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingPlayground ? 'Executing Request...' : 'Send API Request'}
                  </button>
                </div>

                {/* API Response Display */}
                <div className="flex flex-col border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-zinc-50 dark:bg-zinc-950/40">
                  <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/50 dark:bg-zinc-900/50 flex items-center justify-between text-xs font-bold">
                    <span className="text-zinc-500 uppercase tracking-wider text-[10px]">Response Inspector</span>
                    {playgroundResponse && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        playgroundResponse.status === 200
                          ? 'bg-green-100 dark:bg-green-950/30 text-green-700 dark:text-green-400'
                          : 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-400'
                      }`}>
                        STATUS: {playgroundResponse.status} {playgroundResponse.statusText}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 p-4 font-mono text-[11px] overflow-auto max-h-[300px] text-zinc-700 dark:text-zinc-400">
                    {playgroundResponse ? (
                      <pre className="whitespace-pre-wrap">{JSON.stringify(playgroundResponse.data, null, 2)}</pre>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full text-center text-zinc-400 gap-1.5 py-12">
                        <HelpCircle className="w-6 h-6 stroke-1" />
                        <p>Configure parameters and click "Send Request" to examine API responses.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Raw API Key Exposure Modal (One-time Display) */}
      {showCreatedModal && createdKeyData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 w-full max-w-lg shadow-2xl border border-zinc-200 dark:border-zinc-800 animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-indigo-600" />
              API Key Generated Successfully
            </h3>
            
            <p className="text-xs text-zinc-500 mt-2">
              Below is your generated API key. Copy this key and save it securely. For your security, **you will not be able to view this key again** once you close this modal.
            </p>

            <div className="mt-4 p-4 rounded-xl border border-yellow-200 dark:border-yellow-900/30 bg-yellow-50 dark:bg-yellow-950/20 text-yellow-800 dark:text-yellow-200/90 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-yellow-600" />
              <span>
                <strong>Warning:</strong> Treat this key like a password. Do not store it in publicly accessible code or commit it to GitHub.
              </span>
            </div>

            <div className="mt-6 space-y-2">
              <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Raw API Token</label>
              <div className="flex items-center gap-2 bg-zinc-950 text-white rounded-xl p-3.5 font-mono text-xs overflow-x-auto relative group">
                <span className="select-all break-all pr-12">{createdKeyData.rawKey}</span>
                <button
                  onClick={handleCopyKey}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors"
                  title="Copy to clipboard"
                >
                  {copied ? <Check className="w-4 h-4 text-green-500" /> : <Clipboard className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                onClick={() => {
                  setShowCreatedModal(false);
                  setCreatedKeyData(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold transition-colors shadow"
              >
                I have saved this key
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
