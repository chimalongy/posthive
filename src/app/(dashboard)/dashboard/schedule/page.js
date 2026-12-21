'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ChevronLeft, ChevronRight, Clock, X, Ban, Plus,
  Calendar, Video, CheckCircle, XCircle, AlertCircle,
  Loader2, Timer, Hourglass, Eye,
} from 'lucide-react';

// ── Platform colour map ───────────────────────────────────────────────────────
const PLATFORM_COLORS = {
  facebook:  { bg: 'bg-blue-500',   dot: 'bg-blue-500',   badge: 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
  instagram: { bg: 'bg-pink-500',   dot: 'bg-pink-500',   badge: 'bg-pink-50 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800' },
  twitter:   { bg: 'bg-sky-500',    dot: 'bg-sky-500',    badge: 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800' },
  youtube:   { bg: 'bg-red-500',    dot: 'bg-red-500',    badge: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800' },
  tiktok:    { bg: 'bg-zinc-800',   dot: 'bg-zinc-700',   badge: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700' },
  bluesky:   { bg: 'bg-cyan-500',   dot: 'bg-cyan-500',   badge: 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800' },
  mastodon:  { bg: 'bg-purple-500', dot: 'bg-purple-500', badge: 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800' },
};

const DAYS   = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Helpers ───────────────────────────────────────────────────────────────────
function startOfMonth(y, m) { return new Date(y, m, 1); }
function daysInMonth(y, m)  { return new Date(y, m + 1, 0).getDate(); }
function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth()    === b.getMonth()    &&
         a.getDate()     === b.getDate();
}
function toDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/** Human-readable time remaining (positive) or time ago (negative) */
function formatTimeRemaining(targetDate, now) {
  const diffMs  = targetDate - now;
  const diffSec = Math.abs(Math.floor(diffMs / 1000));
  const diffMin = Math.floor(diffSec / 60);
  const diffHr  = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr  / 24);

  if (diffDay >= 1)  return diffDay === 1  ? '1 day'   : `${diffDay} days`;
  if (diffHr  >= 1)  return diffHr === 1   ? '1 hour'  : `${diffHr} hours`;
  if (diffMin >= 1)  return diffMin === 1  ? '1 min'   : `${diffMin} mins`;
  return 'moments';
}

// ── Platform dot ─────────────────────────────────────────────────────────────
function PlatformDot({ platform }) {
  const dot = PLATFORM_COLORS[platform]?.dot || 'bg-zinc-400';
  return <span className={`inline-block w-2 h-2 rounded-full ${dot} shrink-0`} title={platform} />;
}

// ── Countdown hook ────────────────────────────────────────────────────────────
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000); // tick every 30s
    return () => clearInterval(id);
  }, []);
  return now;
}

// ── Status banner inside PostCard ────────────────────────────────────────────
function StatusBanner({ post, now }) {
  const scheduled = new Date(post.scheduled_at);
  const isFuture  = scheduled > now;
  const remaining = formatTimeRemaining(scheduled, now);

  switch (post.status) {
    // ── Still waiting ────────────────────────────────────────────────────────
    case 'scheduled':
      return isFuture ? (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800">
          <Timer className="w-4 h-4 text-indigo-500 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Posting in {remaining}</p>
            <p className="text-xs text-indigo-500 dark:text-indigo-400">
              {scheduled.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </p>
            {post.results?.qstashDispatchPending && (
              <p className="text-xs text-indigo-500 dark:text-indigo-400">
                Cloudflare will queue this once it is within QStash&apos;s 7-day window.
              </p>
            )}
          </div>
        </div>
      ) : (
        /* Time passed but QStash hasn't delivered yet (or is in-flight) */
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800">
          <Hourglass className="w-4 h-4 text-yellow-500 shrink-0 animate-pulse" />
          <div>
            <p className="text-xs font-semibold text-yellow-700 dark:text-yellow-300">Pending delivery</p>
            <p className="text-xs text-yellow-600 dark:text-yellow-400">
              {post.qstash_message_id
                ? `Scheduled ${remaining} ago · waiting for queue delivery…`
                : post.results?.qstashDispatchPending
                  ? 'Waiting for Cloudflare to queue this scheduled post.'
                  : 'No queue message recorded; this post may not be queued.'}
            </p>
          </div>
        </div>
      );

    case 'processing':
      return (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800">
          <Loader2 className="w-4 h-4 text-indigo-500 shrink-0 animate-spin" />
          <div>
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Publishing</p>
            <p className="text-xs text-indigo-500 dark:text-indigo-400">The scheduled delivery is being processed.</p>
          </div>
        </div>
      );

    // ── Fully posted ─────────────────────────────────────────────────────────
    case 'posted': {
      const results = post.results || {};
      const entries = Object.entries(results).filter(([k]) => k !== '_scheduled_meta');
      return (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
            <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-green-700 dark:text-green-300">Posted successfully</p>
              <p className="text-xs text-green-600 dark:text-green-400">
                {scheduled.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
          {entries.map(([platform, r]) => (
            <div key={platform} className="flex items-center gap-2 pl-3 text-xs">
              <CheckCircle className="w-3 h-3 text-green-500 shrink-0" />
              <span className="capitalize font-medium">{platform}</span>
              {r.postId && <span className="text-zinc-400 truncate">ID: {r.postId}</span>}
            </div>
          ))}
        </div>
      );
    }

    // ── Failed ───────────────────────────────────────────────────────────────
    case 'failed': {
      const results = post.results || {};
      const entries = Object.entries(results).filter(([k]) => k !== '_scheduled_meta');
      return (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
            <XCircle className="w-4 h-4 text-red-600 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">Failed to post</p>
              <p className="text-xs text-red-600 dark:text-red-400">
                Scheduled for {scheduled.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
          {entries.map(([platform, r]) => (
            <div key={platform} className="flex items-start gap-2 pl-3 text-xs">
              <XCircle className="w-3 h-3 text-red-500 shrink-0 mt-0.5" />
              <div>
                <span className="capitalize font-medium">{platform}: </span>
                <span className="text-zinc-500">{r.error || 'Unknown error'}</span>
              </div>
            </div>
          ))}
        </div>
      );
    }

    // ── Partial ──────────────────────────────────────────────────────────────
    case 'partial': {
      const results = post.results || {};
      const entries = Object.entries(results).filter(([k]) => k !== '_scheduled_meta');
      return (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800">
            <AlertCircle className="w-4 h-4 text-yellow-600 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-yellow-700 dark:text-yellow-300">Partially posted</p>
              <p className="text-xs text-yellow-600 dark:text-yellow-400">Some platforms succeeded</p>
            </div>
          </div>
          {entries.map(([platform, r]) => (
            <div key={platform} className="flex items-start gap-2 pl-3 text-xs">
              {r.success
                ? <CheckCircle className="w-3 h-3 text-green-500 shrink-0 mt-0.5" />
                : <XCircle    className="w-3 h-3 text-red-500 shrink-0 mt-0.5" />
              }
              <div>
                <span className="capitalize font-medium">{platform}</span>
                {!r.success && r.error && <span className="text-zinc-500 ml-1">{r.error}</span>}
              </div>
            </div>
          ))}
        </div>
      );
    }

    // ── Cancelled ────────────────────────────────────────────────────────────
    case 'cancelled':
      return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
          <Ban className="w-4 h-4 text-zinc-400 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-zinc-500">Schedule cancelled</p>
            <p className="text-xs text-zinc-400">
              Was set for {scheduled.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        </div>
      );

    default:
      return null;
  }
}

// ── Post detail card ──────────────────────────────────────────────────────────
function PostCard({ post, onCancel, onViewDetails, cancelling, now }) {
  const isScheduled = post.status === 'scheduled';
  const isVideo = post.media_type?.startsWith('video/');

  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${
      post.status === 'cancelled'
        ? 'bg-zinc-50 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 opacity-60'
        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
    }`}>
      {/* Media thumbnail */}
      {post.media_url && (
        <div className="rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800">
          {isVideo
            ? (
              <button
                type="button"
                onClick={() => onViewDetails(post)}
                className="w-full flex items-center justify-center h-20 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                aria-label={`View details for ${post.caption || 'scheduled video'}`}
              >
                <Video className="w-8 h-8 text-zinc-400" />
              </button>
            )
            : <img src={post.media_url} alt="" className="w-full max-h-32 object-cover" />
          }
        </div>
      )}

      {/* Caption */}
      <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed line-clamp-3">
        {post.caption || <span className="italic text-zinc-400">No caption</span>}
      </p>

      {/* Platforms */}
      <div className="flex flex-wrap gap-1.5">
        {post.platforms?.map((p) => (
          <span key={p} className={`px-2 py-0.5 rounded-md text-xs font-medium border capitalize ${PLATFORM_COLORS[p]?.badge || ''}`}>
            {p}
          </span>
        ))}
      </div>

      {/* Status banner — the main visual change */}
      <StatusBanner post={post} now={now} />

      <button
        type="button"
        onClick={() => onViewDetails(post)}
        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
      >
        <Eye className="w-3.5 h-3.5" /> View post data
      </button>

      {/* Cancel button — show for any post still in 'scheduled' status */}
      {isScheduled && (
        <button
          onClick={() => onCancel(post)}
          disabled={cancelling === post.id}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors disabled:opacity-50"
        >
          {cancelling === post.id
            ? <><span className="w-3 h-3 border border-red-400 border-t-transparent rounded-full animate-spin" /> Cancelling…</>
            : <><Ban className="w-3.5 h-3.5" /> Cancel Schedule</>
          }
        </button>
      )}
    </div>
  );
}

function PostDetailsModal({ post, onClose }) {
  const scheduledMeta = post.results?._scheduled_meta || {};
  const youtubeResult = post.results?.youtube || {};
  const apiRequest = scheduledMeta.apiRequest;
  const youtubeDescription =
    scheduledMeta.youtubeDescription || post.caption || scheduledMeta.youtubeTitle;
  const descriptionSource =
    scheduledMeta.youtubeDescriptionSource ||
    (scheduledMeta.youtubeDescription
      ? 'Saved YouTube description'
      : post.caption
        ? 'Post caption fallback'
        : 'Video title fallback');
  const fields = [
    ['Title', scheduledMeta.youtubeTitle || post.caption],
    ['Description sent to YouTube', youtubeDescription],
    ['Description supplied', scheduledMeta.youtubeDescriptionInput ?? scheduledMeta.youtubeDescription],
    ['Description source', descriptionSource],
    ['Video URL', scheduledMeta.mediaUrl || post.media_url],
    ['Video content type', scheduledMeta.mediaType || post.media_type],
    ['Detected as video', scheduledMeta.isVideo ?? post.media_type?.startsWith('video/')],
    ['Thumbnail URL', scheduledMeta.youtubeThumbnailUrl],
    ['Privacy sent to YouTube', scheduledMeta.uploadAsPrivate ? 'private' : (scheduledMeta.privacyStatus || 'public')],
    ['Upload as private', scheduledMeta.uploadAsPrivate ?? false],
    ['Tags', scheduledMeta.tags],
    ['Category ID', scheduledMeta.categoryId],
    ['Made for kids', typeof scheduledMeta.madeForKids === 'boolean' ? scheduledMeta.madeForKids : 'Not sent (YouTube default)'],
    ['AI-generated disclosure', typeof scheduledMeta.aiGenerated === 'boolean' ? scheduledMeta.aiGenerated : 'Not sent (YouTube default)'],
    ['Video language', scheduledMeta.videoLanguage],
    ['Audio language', scheduledMeta.audioLanguage],
    ['Notify subscribers', scheduledMeta.notifySubscribers ?? true],
    ['Recording details', scheduledMeta.recordingDetails],
    [
      'QStash dispatch',
      post.results?.qstashDispatchPending
        ? 'Awaiting Cloudflare dispatcher'
        : post.qstash_message_id
          ? 'Queued'
          : post.status === 'scheduled'
            ? 'Not queued'
            : 'Delivery no longer queued',
    ],
    ['Scheduled at', post.scheduled_at],
  ];

  const formatValue = (value) => {
    if (value === undefined || value === null || value === '') return 'Not provided';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) return value.length ? value.join(', ') : 'None';
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-details-title"
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl"
      >
        <div className="sticky top-0 flex items-start justify-between gap-4 px-5 py-4 bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800">
          <div className="min-w-0">
            <h2 id="post-details-title" className="text-base font-semibold">Scheduled post data</h2>
            <p className="text-xs text-zinc-500 mt-1 truncate">{post.caption || 'Untitled post'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Close post details"
          >
            <X className="w-4 h-4 text-zinc-500" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`px-2 py-1 rounded-full font-medium capitalize ${chipClass(post.status)}`}>{post.status}</span>
            {post.platforms?.map((platform) => (
              <span key={platform} className={`px-2 py-1 rounded-full border capitalize ${PLATFORM_COLORS[platform]?.badge || ''}`}>
                {platform}
              </span>
            ))}
            {post.qstash_message_id && (
              <span className="text-zinc-500">QStash ID: {post.qstash_message_id}</span>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">Fields sent to PostHive API</h3>
            {apiRequest && Object.keys(apiRequest).length > 0 ? (
              <dl className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-100 dark:border-zinc-800">
                {Object.entries(apiRequest).map(([key, value]) => (
                  <div key={key} className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-1 sm:gap-4 py-2.5 text-sm">
                    <dt className="font-mono text-xs text-zinc-500">{key}</dt>
                    <dd className="text-zinc-800 dark:text-zinc-200 break-words whitespace-pre-wrap">
                      {formatValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-zinc-500 border-y border-zinc-100 dark:border-zinc-800 py-3">
                No API request payload was saved for this post.
              </p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">Effective YouTube upload data</h3>
            <dl className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-100 dark:border-zinc-800">
              {fields.map(([label, value]) => (
                <div key={label} className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-1 sm:gap-4 py-2.5 text-sm">
                  <dt className="text-zinc-500">{label}</dt>
                  <dd className="text-zinc-800 dark:text-zinc-200 break-words whitespace-pre-wrap">{formatValue(value)}</dd>
                </div>
              ))}
            </dl>
            {!post.results?._scheduled_meta && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
                Detailed submission metadata was not saved for this older post.
              </p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">YouTube delivery result</h3>
            <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap break-words overflow-x-auto">
              {Object.keys(youtubeResult).length
                ? JSON.stringify(youtubeResult, null, 2)
                : JSON.stringify(
                    post.results?.error
                      ? { error: post.results.error }
                      : { message: 'No YouTube delivery result recorded yet.' },
                    null,
                    2
                  )}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}

// ── Chip colour per status ────────────────────────────────────────────────────
function chipClass(status) {
  switch (status) {
    case 'posted':    return 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300';
    case 'failed':    return 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300';
    case 'partial':   return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300';
    case 'cancelled': return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 line-through';
    default:          return 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300';
  }
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function SchedulePage() {
  const today = new Date();
  const now   = useNow();
  const [year, setYear]   = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [posts, setPosts] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [selectedDay, setSelectedDay] = useState(null);
  const [cancelling, setCancelling]   = useState(null);
  const [cancelError, setCancelError] = useState('');
  const [detailsPostId, setDetailsPostId] = useState(null);

  const fetchPosts = useCallback(async () => {
    try {
      const res  = await fetch('/api/schedule');
      const data = await res.json();
      setPosts(data.posts || []);
    } catch (err) {
      console.error('Failed to load schedule:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialFetchId = setTimeout(fetchPosts, 0);
    const intervalId = setInterval(fetchPosts, 15_000);
    return () => {
      clearTimeout(initialFetchId);
      clearInterval(intervalId);
    };
  }, [fetchPosts]);

  // Build day → posts map
  const postsByDay = {};
  posts.forEach((post) => {
    const key = toDateKey(new Date(post.scheduled_at));
    if (!postsByDay[key]) postsByDay[key] = [];
    postsByDay[key].push(post);
  });

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear(y => y - 1); } else setMonth(m => m - 1); setSelectedDay(null); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear(y => y + 1); } else setMonth(m => m + 1); setSelectedDay(null); };
  const goToday   = () => { setYear(today.getFullYear()); setMonth(today.getMonth()); setSelectedDay(today); };

  // Build calendar grid
  const firstDayOfWeek = startOfMonth(year, month).getDay();
  const totalDays      = daysInMonth(year, month);
  const totalCells     = Math.ceil((firstDayOfWeek + totalDays) / 7) * 7;
  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const d = i - firstDayOfWeek + 1;
    cells.push(d < 1 || d > totalDays ? null : new Date(year, month, d));
  }

  const selectedKey   = selectedDay ? toDateKey(selectedDay) : null;
  const selectedPosts = selectedKey ? (postsByDay[selectedKey] || []) : [];
  const detailsPost = posts.find((post) => post.id === detailsPostId) || null;

  const upcomingPosts = posts
    .filter(p => p.status === 'scheduled' && new Date(p.scheduled_at) > now)
    .slice(0, 5);

  const thisMonthScheduled = posts.filter(p => {
    const d = new Date(p.scheduled_at);
    return p.status === 'scheduled' && d.getFullYear() === year && d.getMonth() === month;
  }).length;

  const handleCancel = async (post) => {
    setCancelling(post.id);
    setCancelError('');
    try {
      const res  = await fetch(`/api/post/${post.id}/cancel`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel');
      await fetchPosts();
    } catch (err) {
      setCancelError(err.message);
    } finally {
      setCancelling(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Schedule</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {thisMonthScheduled > 0
              ? `${thisMonthScheduled} post${thisMonthScheduled > 1 ? 's' : ''} pending this month`
              : 'No pending posts this month'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={goToday} className="px-3 py-2 text-sm font-medium rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">Today</button>
          <Link href="/dashboard/posts/new" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Schedule Post
          </Link>
        </div>
      </div>

      {cancelError && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />{cancelError}
        </div>
      )}

      <div className="flex flex-col xl:flex-row gap-6">

        {/* ── Calendar ── */}
        <div className="flex-1 min-w-0 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">
          {/* Month nav */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <button onClick={prevMonth} className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"><ChevronLeft className="w-4 h-4" /></button>
            <h2 className="text-base font-semibold">{MONTHS[month]} {year}</h2>
            <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"><ChevronRight className="w-4 h-4" /></button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 border-b border-zinc-100 dark:border-zinc-800">
            {DAYS.map(d => (
              <div key={d} className="py-2 text-center text-xs font-semibold text-zinc-400 uppercase tracking-wide">{d}</div>
            ))}
          </div>

          {/* Cells */}
          {loading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-indigo-600" /></div>
          ) : (
            <div className="grid grid-cols-7 divide-x divide-y divide-zinc-100 dark:divide-zinc-800">
              {cells.map((date, idx) => {
                if (!date) return <div key={`e-${idx}`} className="min-h-[90px] bg-zinc-50/50 dark:bg-zinc-950/30" />;

                const key      = toDateKey(date);
                const dayPosts = postsByDay[key] || [];
                const isToday  = isSameDay(date, today);
                const isSel    = selectedDay && isSameDay(date, selectedDay);
                const isPast   = date < today && !isToday;

                return (
                  <button
                    key={key}
                    onClick={() => setSelectedDay(isSel ? null : date)}
                    className={`min-h-[90px] p-2 text-left flex flex-col gap-1 transition-colors group ${
                      isSel ? 'bg-indigo-50 dark:bg-indigo-900/20' : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    } ${isPast ? 'opacity-60' : ''}`}
                  >
                    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm font-medium ${
                      isToday ? 'bg-indigo-600 text-white'
                      : isSel ? 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'
                      : 'text-zinc-700 dark:text-zinc-300 group-hover:bg-zinc-100 dark:group-hover:bg-zinc-700'
                    }`}>
                      {date.getDate()}
                    </span>

                    <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                      {dayPosts.slice(0, 3).map(post => (
                        <div key={post.id} className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium truncate ${chipClass(post.status)}`}>
                          <div className="flex gap-0.5 shrink-0">
                            {post.platforms?.slice(0, 2).map(p => <PlatformDot key={p} platform={p} />)}
                          </div>
                          <span className="truncate">{post.caption || 'Post'}</span>
                        </div>
                      ))}
                      {dayPosts.length > 3 && <span className="text-xs text-zinc-400 px-1.5">+{dayPosts.length - 3} more</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 px-6 py-3 border-t border-zinc-100 dark:border-zinc-800">
            {[
              { label: 'Scheduled', cls: 'bg-indigo-600' },
              { label: 'Posted',    cls: 'bg-green-500' },
              { label: 'Failed',    cls: 'bg-red-500' },
              { label: 'Partial',   cls: 'bg-yellow-500' },
              { label: 'Cancelled', cls: 'bg-zinc-400' },
            ].map(({ label, cls }) => (
              <div key={label} className="flex items-center gap-1.5 text-xs text-zinc-500">
                <span className={`w-2.5 h-2.5 rounded-full ${cls} inline-block`} />{label}
              </div>
            ))}
          </div>
        </div>

        {/* ── Right panel ── */}
        <div className="xl:w-80 space-y-4">

          {selectedDay ? (
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <div>
                  <h3 className="text-sm font-semibold">
                    {selectedDay.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {selectedPosts.length === 0 ? 'No posts' : `${selectedPosts.length} post${selectedPosts.length > 1 ? 's' : ''}`}
                  </p>
                </div>
                <button onClick={() => setSelectedDay(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
                  <X className="w-4 h-4 text-zinc-400" />
                </button>
              </div>
              <div className="p-4 space-y-3 max-h-[520px] overflow-y-auto">
                {selectedPosts.length === 0 ? (
                  <div className="text-center py-8">
                    <Calendar className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
                    <p className="text-sm text-zinc-400">Nothing scheduled</p>
                    <Link href="/dashboard/posts/new" className="mt-3 inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium">
                      <Plus className="w-3 h-3" /> Schedule a post
                    </Link>
                  </div>
                ) : (
                  selectedPosts.map(post => (
                  <PostCard key={post.id} post={post} onCancel={handleCancel} onViewDetails={(item) => setDetailsPostId(item.id)} cancelling={cancelling} now={now} />
                  ))
                )}
              </div>
            </div>
          ) : (
            /* Upcoming */
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Upcoming</h3>
                <p className="text-xs text-zinc-400 mt-0.5">Next scheduled posts</p>
              </div>
              <div className="p-4 space-y-2 max-h-[460px] overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-indigo-600" /></div>
                ) : upcomingPosts.length === 0 ? (
                  <div className="text-center py-8">
                    <Calendar className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
                    <p className="text-sm text-zinc-400">No upcoming posts</p>
                    <Link href="/dashboard/posts/new" className="mt-3 inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium">
                      <Plus className="w-3 h-3" /> Schedule your first post
                    </Link>
                  </div>
                ) : (
                  upcomingPosts.map(post => {
                    const d = new Date(post.scheduled_at);
                    return (
                      <button key={post.id} onClick={() => { setYear(d.getFullYear()); setMonth(d.getMonth()); setSelectedDay(d); setDetailsPostId(post.id); }}
                        className="w-full text-left flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors">
                        <div className="shrink-0 w-11 text-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 py-1">
                          <p className="text-xs text-zinc-500 leading-none">{MONTHS[d.getMonth()].slice(0,3)}</p>
                          <p className="text-lg font-bold leading-tight text-zinc-800 dark:text-zinc-100">{d.getDate()}</p>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">{post.caption || 'Post'}</p>
                          <p className="text-xs text-indigo-500 dark:text-indigo-400 mt-0.5 flex items-center gap-1">
                            <Timer className="w-3 h-3" />in {formatTimeRemaining(d, now)}
                          </p>
                          <div className="flex gap-1 mt-1.5">{post.platforms?.map(p => <PlatformDot key={p} platform={p} />)}</div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Stats */}
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm p-4">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-3">Overview</h3>
            <div className="space-y-2">
              {[
                { label: 'Pending',   value: posts.filter(p => p.status === 'scheduled').length,           color: 'text-indigo-600 dark:text-indigo-400' },
                { label: 'Posted',    value: posts.filter(p => p.status === 'posted').length,              color: 'text-green-600 dark:text-green-400' },
                { label: 'Failed',    value: posts.filter(p => p.status === 'failed' || p.status === 'partial').length, color: 'text-red-500' },
                { label: 'Cancelled', value: posts.filter(p => p.status === 'cancelled').length,           color: 'text-zinc-400' },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
                  <span className={`font-semibold ${color}`}>{value}</span>
                </div>
              ))}
            </div>
          </div>
          {detailsPost && (
            <PostDetailsModal post={detailsPost} onClose={() => setDetailsPostId(null)} />
          )}
        </div>
      </div>
    </div>
  );
}
