'use client';

import { useState } from 'react';
import {
  Image,
  Video,
  CheckCircle,
  XCircle,
  AlertCircle,
  Clock,
  Ban,
  ChevronDown,
  X,
  Calendar,
} from 'lucide-react';

function parseResults(results) {
  if (!results) return {};
  if (typeof results === 'string') {
    try {
      return JSON.parse(results);
    } catch {
      return {};
    }
  }
  return results;
}

function getPlatformResults(results) {
  return Object.entries(parseResults(results)).filter(([key]) => key !== '_scheduled_meta');
}

function getFailureSummary(post) {
  const failures = getPlatformResults(post.results)
    .filter(([, result]) => result && !result.success);

  if (failures.length === 0) return null;

  const formatEntry = ([platform, result]) => {
    const label = platform.charAt(0).toUpperCase() + platform.slice(1);
    return `${label}: ${result.error || 'Unknown error'}`;
  };

  if (failures.length === 1) {
    return formatEntry(failures[0]);
  }

  return failures.map(formatEntry).join(' · ');
}

export default function PostHistory({ posts, mediaMap, onCancelSuccess }) {
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelError, setCancelError] = useState('');

  const toggleExpanded = (postId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  };

  const handleCancel = async (post, e) => {
    e?.stopPropagation();
    setCancellingId(post.id);
    setCancelError('');
    try {
      const res = await fetch(`/api/post/${post.id}/cancel`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel');
      if (onCancelSuccess) onCancelSuccess();
    } catch (err) {
      setCancelError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'posted':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-xs font-medium border border-green-200 dark:border-green-800">
            <CheckCircle className="w-3.5 h-3.5" />
            Posted
          </span>
        );
      case 'partial':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300 text-xs font-medium border border-yellow-200 dark:border-yellow-800">
            <AlertCircle className="w-3.5 h-3.5" />
            Partial
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-xs font-medium border border-red-200 dark:border-red-800">
            <XCircle className="w-3.5 h-3.5" />
            Failed
          </span>
        );
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 text-xs font-medium border border-indigo-200 dark:border-indigo-800">
            <Clock className="w-3.5 h-3.5" />
            Scheduled
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-xs font-medium border border-zinc-200 dark:border-zinc-700">
            <Ban className="w-3.5 h-3.5" />
            Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-medium border border-zinc-200 dark:border-zinc-700">
            <AlertCircle className="w-3.5 h-3.5" />
            Pending
          </span>
        );
    }
  };

  const platformColors = {
    facebook: 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    instagram: 'bg-pink-50 dark:bg-pink-900/20 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800',
    youtube: 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
    tiktok: 'bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    twitter: 'bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    bluesky: 'bg-cyan-50 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800',
    mastodon: 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  };

  return (
    <div className="space-y-3">
      {cancelError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
          {cancelError}
        </div>
      )}

      {posts.map((post) => {
        const media = mediaMap?.[post.media_id];
        const isVideo = media?.file_type?.startsWith('video/');
        const isScheduled = post.status === 'scheduled';
        const isCancelling = cancellingId === post.id;
        const isExpanded = expandedIds.has(post.id);
        const failureSummary = getFailureSummary(post);
        const showFailureHint = (post.status === 'failed' || post.status === 'partial') && failureSummary;
        const platformResults = getPlatformResults(post.results);

        return (
          <div
            key={post.id}
            className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleExpanded(post.id)}
              aria-expanded={isExpanded}
              className="w-full flex items-start gap-4 p-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
            >
              <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 overflow-hidden mt-0.5">
                {media?.public_url && !isVideo ? (
                  <img src={media.public_url} alt="" className="w-full h-full object-cover" />
                ) : isVideo ? (
                  <Video className="w-5 h-5 text-zinc-500" />
                ) : (
                  <Image className="w-5 h-5 text-zinc-500" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {post.caption?.slice(0, 80)}
                  {post.caption?.length > 80 ? '...' : ''}
                </p>

                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  {post.platforms?.map((platform) => (
                    <span
                      key={platform}
                      className={`px-2 py-0.5 rounded-md text-xs font-medium border capitalize ${platformColors[platform] || ''}`}
                    >
                      {platform}
                    </span>
                  ))}
                  {isScheduled && post.scheduled_at ? (
                    <span className="flex items-center gap-1 text-xs text-indigo-500 dark:text-indigo-400 font-medium">
                      <Calendar className="w-3 h-3" />
                      {new Date(post.scheduled_at).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-400">
                      {new Date(post.created_at).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {showFailureHint && !isExpanded && (
                  <p className="mt-2 text-xs text-red-600 dark:text-red-400 line-clamp-2">
                    {failureSummary}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {getStatusBadge(post.status)}
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {isExpanded && (
              <div className="px-4 pb-4 pt-0 border-t border-zinc-100 dark:border-zinc-800">
                <div className="pt-4 space-y-4">
                  <div>
                    <label className="text-xs font-medium text-zinc-500 uppercase tracking-wide">Caption</label>
                    <p className="text-sm mt-1 text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                      {post.caption || '—'}
                    </p>
                  </div>

                  {media?.public_url && (
                    <div>
                      <label className="text-xs font-medium text-zinc-500 uppercase tracking-wide">Media</label>
                      <div className="mt-2 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 max-h-48">
                        {isVideo ? (
                          <video src={media.public_url} controls className="w-full max-h-48 object-contain" />
                        ) : (
                          <img src={media.public_url} alt="" className="w-full max-h-48 object-contain" />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-500 uppercase tracking-wide">Status</label>
                      <div className="mt-1">{getStatusBadge(post.status)}</div>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-zinc-500 uppercase tracking-wide">Created</label>
                      <p className="text-sm mt-1">{new Date(post.created_at).toLocaleString()}</p>
                    </div>
                  </div>

                  {isScheduled && post.scheduled_at && (
                    <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800">
                      <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
                        <Clock className="w-4 h-4" />
                        <span className="text-sm font-medium">Scheduled for</span>
                      </div>
                      <p className="text-sm text-indigo-600 dark:text-indigo-400 mt-1 font-semibold">
                        {new Date(post.scheduled_at).toLocaleString(undefined, {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => handleCancel(post, e)}
                        disabled={isCancelling}
                        className="mt-3 w-full sm:w-auto flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 transition-colors disabled:opacity-50"
                      >
                        {isCancelling ? (
                          <span className="w-3.5 h-3.5 border border-red-400 border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" />
                        )}
                        {isCancelling ? 'Cancelling...' : 'Cancel scheduled post'}
                      </button>
                    </div>
                  )}

                  {post.status !== 'scheduled' && post.status !== 'cancelled' && platformResults.length > 0 && (
                    <div>
                      <label className="text-xs font-medium text-zinc-500 uppercase tracking-wide">
                        Platform results
                      </label>
                      <div className="mt-2 space-y-2">
                        {platformResults.map(([platform, result]) => (
                          <div
                            key={platform}
                            className={`p-3 rounded-xl border ${
                              result.success
                                ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                                : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {result.success ? (
                                <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                              )}
                              <span className="text-sm font-medium capitalize">{platform}</span>
                              <span
                                className={`text-xs font-medium ml-auto ${
                                  result.success
                                    ? 'text-green-600 dark:text-green-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {result.success ? 'Success' : 'Failed'}
                              </span>
                            </div>
                            {result.postId && (
                              <p className="text-xs text-zinc-500 mt-2">Post ID: {result.postId}</p>
                            )}
                            {result.error && (
                              <p className="text-xs text-red-700 dark:text-red-300 mt-2 leading-relaxed">
                                <span className="font-semibold">Reason: </span>
                                {result.error}
                              </p>
                            )}
                            {result.note && (
                              <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 italic">{result.note}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {post.status === 'failed' && platformResults.length === 0 && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                      <p className="text-xs text-red-700 dark:text-red-300">
                        No detailed error information was recorded for this post.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
