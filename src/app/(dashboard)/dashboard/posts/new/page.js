'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PlatformSelector from '@/components/PlatformSelector';
import {
  Loader2, ArrowLeft, Send, Clock, Zap, Calendar,
  CheckCircle2, Video, ImageIcon, X, Check,
} from 'lucide-react';

export default function NewPostPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    }>
      <NewPostContent />
    </Suspense>
  );
}

function NewPostContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [media, setMedia] = useState([]);
  const [selectedMediaId, setSelectedMediaId] = useState(searchParams.get('mediaId') || '');
  const [caption, setCaption] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState([]);
  const [connectedPlatforms, setConnectedPlatforms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const [results, setResults] = useState(null);

  // Scheduling
  const [postMode, setPostMode] = useState('now');
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduledConfirm, setScheduledConfirm] = useState(null);

  // YouTube Data API v3 parameters
  const [youtubeTitle, setYoutubeTitle] = useState('');
  const [youtubeDescription, setYoutubeDescription] = useState('');
  const [youtubePrivacyStatus, setYoutubePrivacyStatus] = useState('public');
  const [youtubeTags, setYoutubeTags] = useState('');
  const [youtubeCategoryId, setYoutubeCategoryId] = useState('');
  const [youtubeThumbnailUrl, setYoutubeThumbnailUrl] = useState('');
  const [youtubeMadeForKids, setYoutubeMadeForKids] = useState(false);
  const [youtubeAiGenerated, setYoutubeAiGenerated] = useState(false);
  const [youtubeVideoLanguage, setYoutubeVideoLanguage] = useState('');
  const [youtubeAudioLanguage, setYoutubeAudioLanguage] = useState('');
  const [youtubeNotifySubscribers, setYoutubeNotifySubscribers] = useState(true);
  const [youtubeRecordingDate, setYoutubeRecordingDate] = useState('');
  const [youtubeLocationDescription, setYoutubeLocationDescription] = useState('');
  const [youtubeLatitude, setYoutubeLatitude] = useState('');
  const [youtubeLongitude, setYoutubeLongitude] = useState('');
  const [youtubeAltitude, setYoutubeAltitude] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [mediaRes, platformsRes] = await Promise.all([
        fetch('/api/upload').then(r => r.json()).catch(() => ({ media: [] })),
        fetch('/api/platforms').then(r => r.json()).catch(() => ({ platforms: [] })),
      ]);
      if (mediaRes.media) setMedia(mediaRes.media);
      if (platformsRes.platforms) setConnectedPlatforms(platformsRes.platforms.map(p => p.platform));
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const getMinDateTime = () => {
    const d = new Date(Date.now() + 5 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!selectedMediaId) { setError('Please select a media item.'); return; }
    if (!caption.trim())  { setError('Please enter a caption.'); return; }
    if (selectedPlatforms.length === 0) { setError('Please select at least one platform.'); return; }

    if (postMode === 'schedule') {
      if (!scheduledAt) { setError('Please pick a date and time.'); return; }
      if (new Date(scheduledAt) < new Date(Date.now() + 2 * 60 * 1000)) {
        setError('Scheduled time must be at least 2 minutes in the future.'); return;
      }
    }

    setLoading(true);
    try {
      const payload = {
        media_id: selectedMediaId,
        caption: caption.trim(),
        platforms: selectedPlatforms,
        ...(selectedPlatforms.includes('youtube') && {
          youtube_title: youtubeTitle.trim() || undefined,
          youtube_description: youtubeDescription.trim() || undefined,
          youtube_privacy_status: youtubePrivacyStatus,
          youtube_tags: youtubeTags.trim() || undefined,
          youtube_category_id: youtubeCategoryId || undefined,
          youtube_thumbnail_url: youtubeThumbnailUrl.trim() || undefined,
          youtube_made_for_kids: youtubeMadeForKids,
          youtube_ai_generated: youtubeAiGenerated,
          youtube_video_language: youtubeVideoLanguage.trim() || undefined,
          youtube_audio_language: youtubeAudioLanguage.trim() || undefined,
          youtube_notify_subscribers: youtubeNotifySubscribers,
          youtube_recording_date: youtubeRecordingDate || undefined,
          youtube_recording_location: {
            ...(youtubeLocationDescription.trim()
              ? { description: youtubeLocationDescription.trim() }
              : {}),
            ...(youtubeLatitude.trim() ? { latitude: youtubeLatitude.trim() } : {}),
            ...(youtubeLongitude.trim() ? { longitude: youtubeLongitude.trim() } : {}),
            ...(youtubeAltitude.trim() ? { altitude: youtubeAltitude.trim() } : {}),
          },
        }),
        ...(postMode === 'schedule' && {
          scheduled_at: new Date(scheduledAt).toISOString(),
        }),
      };

      const res = await fetch('/api/post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create post');

      if (data.scheduled) {
        setScheduledConfirm({
          postId: data.postId,
          scheduledAt: data.scheduledAt,
          dispatchPending: data.dispatchPending,
        });
      } else {
        setResults(data.results);
      }
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const selectedMedia = media.find(m => m.id === selectedMediaId);
  const isVideo = selectedMedia?.file_type?.startsWith('video/');

  const resetForm = () => {
    setCaption('');
    setSelectedMediaId('');
    setSelectedPlatforms([]);
    setScheduledAt('');
    setPostMode('now');
    setYoutubeTitle('');
    setYoutubeDescription('');
    setYoutubePrivacyStatus('public');
    setYoutubeTags('');
    setYoutubeCategoryId('');
    setYoutubeThumbnailUrl('');
    setYoutubeMadeForKids(false);
    setYoutubeAiGenerated(false);
    setYoutubeVideoLanguage('');
    setYoutubeAudioLanguage('');
    setYoutubeNotifySubscribers(true);
    setYoutubeRecordingDate('');
    setYoutubeLocationDescription('');
    setYoutubeLatitude('');
    setYoutubeLongitude('');
    setYoutubeAltitude('');
    setError('');
  };

  // ── Scheduled confirmation ─────────────────────────────────────────────────
  if (scheduledConfirm) {
    const scheduledDate = new Date(scheduledConfirm.scheduledAt);
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-6 text-center max-w-md mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
          <Calendar className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
        </div>
        <div>
          <h2 className="text-2xl font-bold">Post Scheduled!</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2">Your post will be published on</p>
          <p className="text-lg font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
            {scheduledDate.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
          <p className="text-base font-medium text-zinc-700 dark:text-zinc-300">
            at {scheduledDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
          </p>
          {scheduledConfirm.dispatchPending && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2">
              The Cloudflare dispatcher will queue this once it is within QStash&apos;s 7-day window.
            </p>
          )}
        </div>


        <p className="text-xs text-zinc-400">You can cancel this from the Schedule page before the scheduled time.</p>
        <div className="flex gap-3 w-full">
          <button onClick={() => { setScheduledConfirm(null); resetForm(); }}
            className="flex-1 border border-zinc-300 dark:border-zinc-700 rounded-xl px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">
            Create Another
          </button>
          <button onClick={() => router.push('/dashboard/schedule')}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2 text-sm font-medium transition-colors">
            View Schedule
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-7xl">
      {/* Page header */}
      <div className="flex items-center gap-3">
        <button onClick={() => router.push('/dashboard/posts')}
          className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold">Create Post</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">Compose and publish to your connected platforms.</p>
        </div>
      </div>

      {fetching ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          {/* ── Two-column layout ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">

            {/* ── LEFT: Media picker ── */}
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <div>
                  <h2 className="text-sm font-semibold">Select Media</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {media.length} item{media.length !== 1 ? 's' : ''} in your library
                  </p>
                </div>
                <Link href="/dashboard/upload"
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium">
                  Upload more
                </Link>
              </div>

              {media.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                  <ImageIcon className="w-10 h-10 text-zinc-300 dark:text-zinc-600 mb-3" />
                  <p className="text-sm text-zinc-500">No media yet.</p>
                  <Link href="/dashboard/upload"
                    className="mt-3 text-sm text-indigo-600 dark:text-indigo-400 hover:underline font-medium">
                    Go to Media Library →
                  </Link>
                </div>
              ) : (
                <>
                  {/* Scrollable grid — fixed height so it never pushes other content down */}
                  <div className="overflow-y-auto" style={{ maxHeight: '340px' }}>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 p-4">
                      {media.map((item) => {
                        const isVid = item.file_type?.startsWith('video/');
                        const isSel = item.id === selectedMediaId;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedMediaId(isSel ? '' : item.id)}
                            className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all focus:outline-none ${
                              isSel
                                ? 'border-indigo-600 ring-2 ring-indigo-500/30 scale-[0.97]'
                                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                            }`}
                          >
                            {item.public_url && !isVid ? (
                              <img src={item.public_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                                {isVid
                                  ? <Video className="w-5 h-5 text-zinc-400" />
                                  : <ImageIcon className="w-5 h-5 text-zinc-400" />
                                }
                              </div>
                            )}
                            {isSel && (
                              <div className="absolute inset-0 bg-indigo-600/10 flex items-center justify-center">
                                <div className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center shadow-lg">
                                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                                </div>
                              </div>
                            )}
                            {isVid && (
                              <div className="absolute bottom-1 left-1">
                                <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-black/60 text-white">VID</span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected media preview — compact strip */}
                  {selectedMedia ? (
                    <div className="border-t border-zinc-100 dark:border-zinc-800 p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0">
                          {isVideo
                            ? <div className="w-full h-full flex items-center justify-center"><Video className="w-5 h-5 text-zinc-400" /></div>
                            : <img src={selectedMedia.public_url} alt="" className="w-full h-full object-cover" />
                          }
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                            {selectedMedia.file_name || 'Selected media'}
                          </p>
                          <p className="text-xs text-zinc-400 mt-0.5 capitalize">
                            {isVideo ? 'Video' : 'Image'} · {selectedMedia.file_type}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedMediaId('')}
                          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors shrink-0"
                          title="Deselect"
                        >
                          <X className="w-3.5 h-3.5 text-zinc-400" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-zinc-100 dark:border-zinc-800 px-4 py-3">
                      <p className="text-xs text-zinc-400 text-center">No media selected</p>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* ── RIGHT: Compose panel ── */}
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <h2 className="text-sm font-semibold">Compose</h2>
                <p className="text-xs text-zinc-400 mt-0.5">Write your caption, pick platforms & timing.</p>
              </div>

              <div className="p-5 space-y-5 flex-1">

                {/* Caption */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wide">Caption</label>
                    <span className={`text-xs tabular-nums ${caption.length > 260 ? 'text-red-500' : 'text-zinc-400'}`}>
                      {caption.length}/280
                    </span>
                  </div>
                  <textarea
                    value={caption}
                    onChange={e => setCaption(e.target.value)}
                    rows={5}
                    maxLength={500}
                    placeholder="Write your caption here…"
                    className="w-full border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2.5 text-sm bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-indigo-500 outline-none resize-none transition-shadow"
                  />
                </div>

                {/* Platforms */}
                <div>
                  <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wide mb-1.5 block">
                    Platforms
                  </label>
                  <PlatformSelector
                    connectedPlatforms={connectedPlatforms}
                    selected={selectedPlatforms}
                    onChange={setSelectedPlatforms}
                  />
                </div>

                {/* YouTube Data API v3 Video Parameters */}
                {selectedPlatforms.includes('youtube') && (
                  <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/30 dark:bg-red-950/10 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-md bg-red-600 text-white flex items-center justify-center shrink-0">
                        <Video className="w-3 h-3" />
                      </div>
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        YouTube Upload Settings
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Video Title <span className="text-zinc-400">(optional, defaults to caption; max 100 chars)</span>
                        </label>
                        <input
                          type="text"
                          maxLength={100}
                          value={youtubeTitle}
                          onChange={(e) => setYoutubeTitle(e.target.value)}
                          placeholder="Leave blank to use caption"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Video Description <span className="text-zinc-400">(optional, defaults to caption)</span>
                        </label>
                        <textarea
                          rows={2}
                          value={youtubeDescription}
                          onChange={(e) => setYoutubeDescription(e.target.value)}
                          placeholder="Leave blank to use caption"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none resize-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Privacy Status
                        </label>
                        <select
                          value={youtubePrivacyStatus}
                          onChange={(e) => setYoutubePrivacyStatus(e.target.value)}
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        >
                          <option value="public">Public</option>
                          <option value="unlisted">Unlisted</option>
                          <option value="private">Private</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Category
                        </label>
                        <select
                          value={youtubeCategoryId}
                          onChange={(e) => setYoutubeCategoryId(e.target.value)}
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        >
                          <option value="">Default</option>
                          <option value="22">People &amp; Blogs (22)</option>
                          <option value="27">Education (27)</option>
                          <option value="28">Science &amp; Technology (28)</option>
                          <option value="24">Entertainment (24)</option>
                          <option value="26">Howto &amp; Style (26)</option>
                          <option value="20">Gaming (20)</option>
                          <option value="10">Music (10)</option>
                          <option value="25">News &amp; Politics (25)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Tags <span className="text-zinc-400">(comma-separated)</span>
                        </label>
                        <input
                          type="text"
                          value={youtubeTags}
                          onChange={(e) => setYoutubeTags(e.target.value)}
                          placeholder="posthive, tutorial, automation"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Custom Thumbnail URL <span className="text-zinc-400">(optional HTTPS JPEG/PNG)</span>
                        </label>
                        <input
                          type="url"
                          value={youtubeThumbnailUrl}
                          onChange={(e) => setYoutubeThumbnailUrl(e.target.value)}
                          placeholder="https://example.com/thumbnail.jpg"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={youtubeMadeForKids}
                          onChange={(e) => setYoutubeMadeForKids(e.target.checked)}
                          className="rounded border-zinc-300 text-red-600 focus:ring-red-500"
                        />
                        Made for kids
                      </label>

                      <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={youtubeAiGenerated}
                          onChange={(e) => setYoutubeAiGenerated(e.target.checked)}
                          className="rounded border-zinc-300 text-red-600 focus:ring-red-500"
                        />
                        AI-generated / altered content
                      </label>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Video language <span className="text-zinc-400">(BCP-47, e.g. en)</span>
                        </label>
                        <input
                          type="text"
                          value={youtubeVideoLanguage}
                          onChange={(e) => setYoutubeVideoLanguage(e.target.value)}
                          placeholder="en"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Audio language <span className="text-zinc-400">(BCP-47, e.g. en-US)</span>
                        </label>
                        <input
                          type="text"
                          value={youtubeAudioLanguage}
                          onChange={(e) => setYoutubeAudioLanguage(e.target.value)}
                          placeholder="en-US"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <label className="sm:col-span-2 flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={youtubeNotifySubscribers}
                          onChange={(e) => setYoutubeNotifySubscribers(e.target.checked)}
                          className="rounded border-zinc-300 text-red-600 focus:ring-red-500"
                        />
                        Notify subscribers when this video is published
                      </label>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Recording date
                        </label>
                        <input
                          type="date"
                          value={youtubeRecordingDate}
                          onChange={(e) => setYoutubeRecordingDate(e.target.value)}
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Recording location description <span className="text-zinc-400">(defaults to California, United States)</span>
                        </label>
                        <input
                          type="text"
                          value={youtubeLocationDescription}
                          onChange={(e) => setYoutubeLocationDescription(e.target.value)}
                          placeholder="City, venue, or place"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Latitude
                        </label>
                        <input
                          type="number"
                          min="-90"
                          max="90"
                          step="any"
                          value={youtubeLatitude}
                          onChange={(e) => setYoutubeLatitude(e.target.value)}
                          placeholder="Optional"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Longitude
                        </label>
                        <input
                          type="number"
                          min="-180"
                          max="180"
                          step="any"
                          value={youtubeLongitude}
                          onChange={(e) => setYoutubeLongitude(e.target.value)}
                          placeholder="Optional"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Altitude (meters)
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={youtubeAltitude}
                          onChange={(e) => setYoutubeAltitude(e.target.value)}
                          placeholder="Optional"
                          className="w-full border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-red-500 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* When to post */}
                <div>
                  <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wide mb-1.5 block">
                    When to Post
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPostMode('now')}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border-2 text-left transition-all ${
                        postMode === 'now'
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-900/20'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        postMode === 'now' ? 'bg-indigo-600 text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}>
                        <Zap className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold ${postMode === 'now' ? 'text-indigo-700 dark:text-indigo-300' : 'text-zinc-700 dark:text-zinc-300'}`}>Post Now</p>
                        <p className="text-xs text-zinc-400 truncate">Immediately</p>
                      </div>
                      {postMode === 'now' && <CheckCircle2 className="w-4 h-4 text-indigo-600 ml-auto shrink-0" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setPostMode('schedule')}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border-2 text-left transition-all ${
                        postMode === 'schedule'
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-900/20'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        postMode === 'schedule' ? 'bg-indigo-600 text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}>
                        <Clock className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold ${postMode === 'schedule' ? 'text-indigo-700 dark:text-indigo-300' : 'text-zinc-700 dark:text-zinc-300'}`}>Schedule</p>
                        <p className="text-xs text-zinc-400 truncate">Pick date & time</p>
                      </div>
                      {postMode === 'schedule' && <CheckCircle2 className="w-4 h-4 text-indigo-600 ml-auto shrink-0" />}
                    </button>
                  </div>

                  {postMode === 'schedule' && (
                    <div className="mt-3 space-y-1.5">
                      <input
                        type="datetime-local"
                        value={scheduledAt}
                        min={getMinDateTime()}
                        onChange={e => setScheduledAt(e.target.value)}
                        className="w-full border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2.5 text-sm bg-white dark:bg-zinc-950 focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                      <p className="text-xs text-zinc-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        At least 2 minutes in the future · powered by QStash
                      </p>

                      {selectedPlatforms.includes('youtube') && (
                        <div className="mt-3.5 p-3.5 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20 space-y-2.5 text-left">
                          <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded-md bg-red-600 text-white flex items-center justify-center shrink-0">
                              <Video className="w-3 h-3" />
                            </div>
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              YouTube Scheduling Method
                            </span>
                          </div>

                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            PostHive will upload this video through YouTube Data API v3 at the scheduled time.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Error */}
                {error && (
                  <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-3 rounded-xl">
                    {error}
                  </p>
                )}
              </div>

              {/* Submit — sticky at bottom of right panel */}
              <div className="px-5 pb-5">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl px-4 py-3 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {postMode === 'schedule'
                    ? <><Clock className="w-4 h-4" />{loading ? 'Scheduling…' : 'Schedule Post'}</>
                    : <><Send className="w-4 h-4" />{loading ? 'Posting…' : 'Post Now'}</>
                  }
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ── Immediate post results modal ── */}
      {results && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 w-full max-w-md shadow-xl border border-zinc-200 dark:border-zinc-800 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold mb-4">Post Results</h3>
            <div className="space-y-3">
              {results.map(result => (
                <div key={result.platform} className={`p-3 rounded-xl border ${
                  result.success
                    ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                    : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                }`}>
                  <div className="flex items-center gap-2">
                    {result.success
                      ? <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                      : <X className="w-4 h-4 text-red-600 dark:text-red-400" />
                    }
                    <span className="text-sm font-medium capitalize">{result.platform}</span>
                  </div>
                  {result.postId && <p className="text-xs text-zinc-500 mt-1">Post ID: {result.postId}</p>}
                  {result.error && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{result.error}</p>}
                  {result.note  && <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 italic">{result.note}</p>}
                </div>
              ))}
            </div>
            <button
              onClick={() => { setResults(null); router.push('/dashboard/posts'); }}
              className="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2 font-medium text-sm transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
