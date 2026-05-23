import Link from 'next/link';
import {
  Hexagon, Zap, Shield, BarChart3, ArrowRight, Check,
  Globe, RefreshCw, Clock, Star, ChevronRight,
} from 'lucide-react';

export const metadata = {
  title: 'PostHive — Post Everywhere, All at Once',
  description: 'PostHive is the ultimate social media command center. Connect all your platforms and publish everywhere with a single click.',
};

const platforms = [
  { name: 'Twitter / X', color: '#000000', abbr: 'X' },
  { name: 'Instagram', color: '#E1306C', abbr: 'IG' },
  { name: 'Facebook', color: '#1877F2', abbr: 'FB' },
  { name: 'YouTube', color: '#FF0000', abbr: 'YT' },
  { name: 'TikTok', color: '#010101', abbr: 'TK' },
  { name: 'Mastodon', color: '#6364FF', abbr: 'MT' },
  { name: 'Bluesky', color: '#0085FF', abbr: 'BS' },
];

const features = [
  {
    icon: Zap,
    title: 'Lightning Fast Publishing',
    description: 'Our optimized pipeline delivers your content to all platforms simultaneously in seconds — never keep your audience waiting.',
    color: 'text-amber-500',
    bg: 'bg-amber-50 dark:bg-amber-900/20',
  },
  {
    icon: Shield,
    title: 'Enterprise-Grade Security',
    description: 'AES-256 encryption protects every credential. Your OAuth tokens are stored securely and never exposed to third parties.',
    color: 'text-emerald-500',
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
  },
  {
    icon: RefreshCw,
    title: 'Real-Time Sync',
    description: 'Platform connections update in real time. Add or revoke access at any time and your dashboard reflects it instantly.',
    color: 'text-indigo-500',
    bg: 'bg-indigo-50 dark:bg-indigo-900/20',
  },
  {
    icon: Globe,
    title: 'Multi-Platform Reach',
    description: 'Connect Twitter, Instagram, Facebook, YouTube, TikTok, Mastodon, and Bluesky from a single unified dashboard.',
    color: 'text-sky-500',
    bg: 'bg-sky-50 dark:bg-sky-900/20',
  },
  {
    icon: Clock,
    title: 'Save Hours Every Week',
    description: 'Stop copy-pasting between apps. PostHive eliminates the repetitive workflow so you can focus on creating great content.',
    color: 'text-violet-500',
    bg: 'bg-violet-50 dark:bg-violet-900/20',
  },
  {
    icon: BarChart3,
    title: 'Unified Post History',
    description: 'View every post you\'ve ever published across all platforms in one searchable, filterable history feed.',
    color: 'text-rose-500',
    bg: 'bg-rose-50 dark:bg-rose-900/20',
  },
];

const steps = [
  {
    step: '01',
    title: 'Connect Your Platforms',
    description: 'OAuth in one click. No passwords stored — we use secure token-based connections for every platform.',
  },
  {
    step: '02',
    title: 'Upload Your Media',
    description: 'Upload images and videos to your PostHive media library. They\'re stored securely and ready to use any time.',
  },
  {
    step: '03',
    title: 'Compose & Publish',
    description: 'Write your caption, choose your platforms, and hit Post Now. PostHive handles the rest simultaneously.',
  },
];

const testimonials = [
  {
    quote: 'PostHive completely changed my content workflow. What used to take 30 minutes now takes 30 seconds.',
    name: 'Amara Osei',
    role: 'Content Creator',
    initials: 'AO',
    color: 'bg-indigo-600',
  },
  {
    quote: 'The API access is a game changer for our agency. We automate client posts directly from our CMS.',
    name: 'David Kim',
    role: 'Digital Marketing Agency Owner',
    initials: 'DK',
    color: 'bg-emerald-600',
  },
  {
    quote: 'Finally a tool that actually supports Mastodon and Bluesky. The coverage is unmatched.',
    name: 'Priya Mehta',
    role: 'Tech Journalist',
    initials: 'PM',
    color: 'bg-violet-600',
  },
];

const stats = [
  { value: '7+', label: 'Platforms Supported' },
  { value: '10x', label: 'Faster Than Manual Posting' },
  { value: '100%', label: 'OAuth Secure' },
  { value: '∞', label: 'Posts, No Limits' },
];

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen">

      {/* ── Hero ─────────────────────────────────────────── */}
      <section className="relative py-24 md:py-36 overflow-hidden bg-white dark:bg-zinc-950">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(99,102,241,0.12),transparent)]" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMwLTkuOTQtOC4wNi0xOC0xOC0xOFMwIDguMDYgMCAxOHM4LjA2IDE4IDE4IDE4IDEwIDAgMTAtMTB2LTBIIDY2VjE4eiIgZmlsbD0icmdiYSg5OSAxMDIgMjQxIDAuMDMpIi8+PC9nPjwvc3ZnPg==')] opacity-50" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center space-y-8">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider border border-indigo-100 dark:border-indigo-800">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
            Now in Beta — Free to Join
          </div>

          <h1 className="text-5xl md:text-7xl font-black tracking-tight leading-[1.1] max-w-4xl mx-auto">
            Post Everywhere.{' '}
            <span className="relative inline-block">
              <span className="relative z-10 text-indigo-600">All at once.</span>
              <span className="absolute -bottom-1 left-0 w-full h-3 bg-indigo-100 dark:bg-indigo-900/40 -skew-x-3 rounded" />
            </span>
          </h1>

          <p className="text-lg md:text-xl text-zinc-500 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            PostHive is the ultimate command center for your social media presence.
            Connect all your accounts and publish to every platform with a single click.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
            <Link
              href="/register"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-xl shadow-indigo-600/25 flex items-center justify-center gap-2 hover:gap-3"
            >
              Get Started for Free <ArrowRight className="w-5 h-5 transition-all" />
            </Link>
            <Link
              href="/about"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white font-bold transition-all flex items-center justify-center gap-2"
            >
              Learn More
            </Link>
          </div>

          <p className="text-xs text-zinc-400">No credit card required · Cancel anytime</p>

          {/* Platform pill strip */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            {platforms.map((p) => (
              <span
                key={p.name}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700"
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                {p.name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Stats Bar ─────────────────────────────────────── */}
      <section className="py-12 bg-indigo-600 dark:bg-indigo-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center text-white">
            {stats.map((s) => (
              <div key={s.label}>
                <div className="text-3xl md:text-4xl font-black">{s.value}</div>
                <div className="text-indigo-200 text-sm mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features Grid ─────────────────────────────────── */}
      <section className="py-24 bg-zinc-50 dark:bg-zinc-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16 space-y-3">
            <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider">
              Why PostHive
            </div>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Everything you need to scale</h2>
            <p className="text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
              Built from the ground up for creators, marketers, and developers who need reliability and speed.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-8 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                >
                  <div className={`w-12 h-12 rounded-2xl ${f.bg} ${f.color} flex items-center justify-center`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold">{f.title}</h3>
                  <p className="text-zinc-500 dark:text-zinc-400 text-sm leading-relaxed">{f.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── How It Works ──────────────────────────────────── */}
      <section className="py-24 bg-white dark:bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16 space-y-3">
            <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider">
              How It Works
            </div>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Up and running in minutes</h2>
            <p className="text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
              No complicated setup. No lengthy docs. Just connect and post.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Connector line (desktop only) */}
            <div className="hidden md:block absolute top-10 left-1/3 right-1/3 h-px bg-gradient-to-r from-indigo-200 via-indigo-400 to-indigo-200 dark:from-indigo-900 dark:via-indigo-600 dark:to-indigo-900" />

            {steps.map((s, i) => (
              <div key={s.step} className="relative flex flex-col items-center text-center space-y-4 group">
                <div className="w-20 h-20 rounded-full bg-indigo-600 text-white flex items-center justify-center text-2xl font-black shadow-xl shadow-indigo-600/25 group-hover:scale-110 transition-transform duration-300 relative z-10">
                  {s.step}
                </div>
                <h3 className="text-lg font-bold">{s.title}</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-sm leading-relaxed max-w-xs">{s.description}</p>
              </div>
            ))}
          </div>

          <div className="text-center mt-12">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-lg shadow-indigo-600/20"
            >
              Start For Free <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Supported Platforms ───────────────────────────── */}
      <section className="py-24 bg-zinc-50 dark:bg-zinc-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16 space-y-3">
            <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider">
              Platforms
            </div>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Every platform. One dashboard.</h2>
            <p className="text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
              We support all the major networks — and we're adding more every month.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4">
            {[
              { name: 'Twitter / X', abbr: 'X', color: '#000000', bg: 'bg-black' },
              { name: 'Instagram', abbr: 'IG', color: '#E1306C', bg: 'bg-gradient-to-br from-pink-500 to-orange-400' },
              { name: 'Facebook', abbr: 'FB', color: '#1877F2', bg: 'bg-blue-600' },
              { name: 'YouTube', abbr: 'YT', color: '#FF0000', bg: 'bg-red-600' },
              { name: 'TikTok', abbr: 'TK', color: '#010101', bg: 'bg-zinc-900' },
              { name: 'Mastodon', abbr: 'MT', color: '#6364FF', bg: 'bg-indigo-500' },
              { name: 'Bluesky', abbr: 'BS', color: '#0085FF', bg: 'bg-sky-500' },
            ].map((p) => (
              <div
                key={p.name}
                className="flex flex-col items-center gap-3 p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:shadow-md hover:-translate-y-1 transition-all duration-300"
              >
                <div className={`w-12 h-12 rounded-xl ${p.bg} flex items-center justify-center text-white font-black text-sm shadow-lg`}>
                  {p.abbr}
                </div>
                <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 text-center">{p.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Testimonials ──────────────────────────────────── */}
      <section className="py-24 bg-white dark:bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16 space-y-3">
            <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider">
              Testimonials
            </div>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Loved by creators worldwide</h2>
            <div className="flex items-center justify-center gap-1 mt-2">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-5 h-5 fill-amber-400 text-amber-400" />
              ))}
              <span className="text-sm text-zinc-500 dark:text-zinc-400 ml-2 font-medium">5.0 average rating</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {testimonials.map((t) => (
              <div
                key={t.name}
                className="p-8 rounded-3xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-6 hover:shadow-lg transition-all duration-300"
              >
                <div className="flex gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <p className="text-zinc-700 dark:text-zinc-300 text-sm leading-relaxed italic">"{t.quote}"</p>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full ${t.color} text-white flex items-center justify-center text-xs font-bold`}>
                    {t.initials}
                  </div>
                  <div>
                    <p className="font-bold text-sm">{t.name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── API / Developer Callout ───────────────────────── */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 p-10 md:p-16 flex flex-col md:flex-row items-center justify-between gap-10">
            <div className="space-y-4 text-white max-w-xl">
              <div className="inline-block px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold uppercase tracking-wider">
                For Developers
              </div>
              <h2 className="text-3xl md:text-4xl font-black tracking-tight">Publish via API</h2>
              <p className="text-indigo-100 leading-relaxed">
                Generate API keys and automate your social posts directly from your own apps, CMS, or CI pipeline.
                Full REST API with cURL, JavaScript, Python, and Node.js examples built in.
              </p>
              <ul className="space-y-2">
                {['Bearer token authentication', 'Multi-platform in one request', 'Interactive API playground'].map((item) => (
                  <li key={item} className="flex items-center gap-2 text-sm text-indigo-100">
                    <Check className="w-4 h-4 text-white flex-shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex-shrink-0">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-white text-indigo-600 font-bold hover:bg-indigo-50 transition-all shadow-xl text-sm"
              >
                Get API Access <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Final CTA ─────────────────────────────────────── */}
      <section className="py-28 bg-white dark:bg-zinc-950 text-center">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-2xl shadow-indigo-600/30">
            <Hexagon className="w-9 h-9" />
          </div>
          <h2 className="text-4xl md:text-5xl font-black tracking-tight">
            Ready to reclaim your time?
          </h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-lg leading-relaxed">
            Join creators and marketers who've cut their posting time by 90%. It's free to start, no credit card required.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/register"
              className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-xl shadow-indigo-600/25 flex items-center justify-center gap-2"
            >
              Create Free Account <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/contact"
              className="w-full sm:w-auto px-10 py-4 rounded-2xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold transition-all flex items-center justify-center gap-2"
            >
              Talk to Us
            </Link>
          </div>
          <p className="text-xs text-zinc-400">Free forever plan available · No setup fees · Cancel anytime</p>
        </div>
      </section>

    </div>
  );
}
