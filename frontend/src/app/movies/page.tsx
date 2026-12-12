"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useUser } from "@/context/UserContext";

type Movie = {
  id: number;
  title: string;
  year: number | null;
  genre: string[];
  genre_ids: number[];
  rating: number;
  overview: string;
  poster: string | null;
  release_date: string | null;
};

type Details = {
  id: number;
  title: string;
  year: number | null;
  genres: string[];
  rating: number;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  runtime: number | null;
  tagline: string;
  status: string;
  release_date: string | null;
};

type Favorite = {
  id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  release_date: string | null;
  vote_average: number | null;
  genre_ids: number[] | null;
};

type HistoryItem = { id: string; query: string; created_at: string };

const FALLBACK_POSTER = "https://placehold.co/500x750/475569/ffffff?text=No+Poster";

function formatRuntime(min: number | null) {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export default function MoviesPage() {
  const { userId } = useUser();

  // Search state
  const [query, setQuery] = useState("");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [lastQuery, setLastQuery] = useState("");
  const [validation, setValidation] = useState<string | null>(null);

  // Details
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [credits, setCredits] = useState<{ director: string | null; cast: any[] } | null>(null);
  const [video, setVideo] = useState<{ key: string; name: string } | null>(null);
  const [similar, setSimilar] = useState<Movie[]>([]);

  // Favorites
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [favLoading, setFavLoading] = useState(false);

  // History
  const [history, setHistory] = useState<HistoryItem[]>([]);

  // Tab
  const [tab, setTab] = useState<"search" | "favorites" | "ai">("search");

  // AI
  const [aiMode, setAiMode] = useState<"favorites" | "genre" | "similar" | "prompt">("prompt");
  const [aiGenre, setAiGenre] = useState("Action");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiSimilarTitle, setAiSimilarTitle] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<any[]>([]);
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const lastSavedQuery = useRef("");

  const authHeaders = useCallback(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (userId) h["X-User-Id"] = userId;
    return h;
  }, [userId]);

  // Load favorites & history when userId available
  useEffect(() => {
    if (!userId) return;
    loadFavorites();
    loadHistory();
  }, [userId]);

  const loadFavorites = useCallback(async () => {
    if (!userId) return;
    setFavLoading(true);
    try {
      const res = await fetch("/api/favorites", { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setFavorites(data.favorites || []);
      }
    } catch {}
    setFavLoading(false);
  }, [userId, authHeaders]);

  const loadHistory = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch("/api/search-history", { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setHistory(data.history || []);
      }
    } catch {}
  }, [userId, authHeaders]);

  const saveHistory = useCallback(async (q: string) => {
    if (!userId) return;
    if (!q.trim()) return;
    if (q === lastSavedQuery.current) return;
    lastSavedQuery.current = q;
    try {
      await fetch("/api/search-history", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ query: q }),
      });
      loadHistory();
    } catch {}
  }, [userId, authHeaders, loadHistory]);

  const isFavorite = (tmdbId: number) => favorites.some((f) => f.tmdb_id === tmdbId);

  const toggleFavorite = useCallback(async (movie: Movie | any) => {
    if (!userId) return;
    const tmdbId = movie.id;
    const wasFav = isFavorite(tmdbId);
    // optimistic
    if (wasFav) {
      setFavorites((prev) => prev.filter((f) => f.tmdb_id !== tmdbId));
    } else {
      setFavorites((prev) => [
        { id: crypto.randomUUID(), tmdb_id: tmdbId, title: movie.title, poster_path: movie.poster, release_date: movie.release_date, vote_average: movie.rating, genre_ids: null },
        ...prev,
      ]);
    }
    try {
      if (wasFav) {
        await fetch(`/api/favorites?tmdb_id=${tmdbId}`, { method: "DELETE", headers: authHeaders() });
      } else {
        await fetch("/api/favorites", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            tmdb_id: tmdbId,
            title: movie.title,
            poster_path: movie.poster,
            release_date: movie.release_date,
            vote_average: movie.rating,
            genre_ids: movie.genre_ids || [],
          }),
        });
      }
    } catch {
      // rollback
      loadFavorites();
    }
  }, [userId, authHeaders, favorites, loadFavorites]);

  const clearHistory = async () => {
    if (!userId) return;
    try {
      await fetch("/api/search-history", { method: "DELETE", headers: authHeaders() });
      setHistory([]);
    } catch {}
  };

  const doSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setValidation("Please enter a movie name");
      return;
    }
    setValidation(null);
    setError(null);
    setSearched(true);
    setLastQuery(trimmed);
    setLoading(true);
    setMovies([]);
    setSelectedId(null);
    setDetails(null);

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    try {
      const res = await fetch(`/api/movies?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
      if (!res.ok) {
        let msg = "Failed to load movies";
        try { const data = await res.json(); msg = data.error || msg; } catch {}
        throw new Error(msg);
      }
      const data = await res.json();
      if (reqId !== requestIdRef.current) return;
      setMovies(data.movies || []);
      saveHistory(trimmed);
    } catch (err: any) {
      if (err.name === "AbortError") return;
      if (reqId !== requestIdRef.current) return;
      setError(err.message || "Something went wrong");
    } finally {
      if (reqId === requestIdRef.current) setLoading(false);
    }
  }, [saveHistory]);

  const loadDetails = useCallback(async (id: number) => {
    if (selectedId === id) {
      setSelectedId(null);
      setDetails(null);
      setCredits(null);
      setVideo(null);
      setSimilar([]);
      return;
    }
    setSelectedId(id);
    setDetails(null);
    setDetailsError(null);
    setDetailsLoading(true);
    setCredits(null);
    setVideo(null);
    setSimilar([]);
    try {
      const [dRes, cRes, vRes, sRes] = await Promise.all([
        fetch(`/api/tmdb/movie/${id}`),
        fetch(`/api/tmdb/movie/${id}/credits`),
        fetch(`/api/tmdb/movie/${id}/videos`),
        fetch(`/api/tmdb/movie/${id}/similar`),
      ]);
      if (!dRes.ok) throw new Error("Failed to load details");
      const d = await dRes.json();
      setDetails(d);
      if (cRes.ok) setCredits(await cRes.json());
      if (vRes.ok) {
        const vd = await vRes.json();
        setVideo(vd.video || null);
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        setSimilar(sd.movies || []);
      }
    } catch (err: any) {
      setDetailsError(err.message || "Something went wrong");
    } finally {
      setDetailsLoading(false);
    }
  }, [selectedId]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doSearch(query);
  };

  const onTryAgain = () => {
    if (lastQuery) doSearch(lastQuery);
  };

  // AI recommend
  const runRecommend = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiResults([]);
    try {
      const body: any = { mode: aiMode };
      if (aiMode === "genre") body.genre = aiGenre;
      if (aiMode === "similar") body.movieTitle = aiSimilarTitle;
      if (aiMode === "prompt") body.prompt = aiPrompt;
      const res = await fetch("/api/ai/recommend", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) throw new Error(`Rate limited. Try again in ${res.headers.get("Retry-After") || "60"} seconds.`);
        throw new Error(data.error || data.message || "Failed");
      }
      if (data.message) {
        setAiError(data.message);
      }
      setAiResults(data.recommendations || []);
    } catch (err: any) {
      setAiError(err.message || "Something went wrong");
    } finally {
      setAiLoading(false);
    }
  };

  // Chat
  const sendChat = async () => {
    const text = chatInput.trim();
    if (!text) return;
    const newMsgs = [...chatMessages, { role: "user" as const, content: text }];
    setChatMessages(newMsgs);
    setChatInput("");
    setChatLoading(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ messages: newMsgs.slice(-10) }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) throw new Error(`Rate limited. Try again in ${res.headers.get("Retry-After") || "60"} seconds.`);
        throw new Error(data.error || "Failed");
      }
      setChatMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
    } catch (err: any) {
      setChatMessages((prev) => [...prev, { role: "assistant", content: `Error: ${err.message}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, []);

  return (
    <div className="min-h-screen bg-[#0f172a] text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="text-center mb-6">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Discover Your Next Movie</h1>
          <p className="text-slate-400 mt-2 text-sm sm:text-base">Search movies and explore their details.</p>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 justify-center flex-wrap">
          {(["search", "favorites", "ai"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition ${tab === t ? "bg-blue-600 text-white" : "glass text-slate-300 hover:bg-white/10"}`}
            >
              {t === "search" ? "Search" : t === "favorites" ? "My Favorites" : "AI Assistant"}
            </button>
          ))}
        </div>

        {/* Search tab */}
        {tab === "search" && (
          <>
            <form onSubmit={onSubmit} className="mb-4">
              <div className="flex items-center gap-3 bg-white rounded-full px-5 py-3 shadow-lg">
                <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <label htmlFor="movie-search" className="sr-only">Search movies</label>
                <input
                  id="movie-search"
                  type="text"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); if (validation) setValidation(null); }}
                  placeholder="Search Avengers, Inception..."
                  className="flex-1 text-slate-800 text-sm sm:text-base outline-none bg-transparent placeholder:text-slate-400"
                />
                <button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-5 py-2 rounded-full transition">
                  {loading ? "Searching..." : "Search"}
                </button>
              </div>
              {validation && <p className="text-red-400 text-sm mt-2 ml-5">{validation}</p>}
            </form>

            {/* Recent searches */}
            {history.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400">Recent:</span>
                {history.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => { setQuery(h.query); doSearch(h.query); }}
                    className="text-xs glass rounded-full px-3 py-1 hover:bg-white/10 transition"
                  >
                    {h.query}
                  </button>
                ))}
                <button onClick={clearHistory} className="text-xs text-red-400 hover:text-red-300 ml-2">
                  Clear history
                </button>
              </div>
            )}

            {!searched && !loading && (
              <div className="text-center text-slate-400 py-16">
                <p className="text-lg">Search for a movie to get started</p>
              </div>
            )}

            {loading && (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="animate-pulse flex gap-4 p-4 rounded-2xl bg-[#1a2438]">
                    <div className="w-24 h-36 bg-slate-700 rounded-lg shrink-0" />
                    <div className="flex-1 space-y-3">
                      <div className="h-5 w-1/2 bg-slate-700 rounded" />
                      <div className="h-4 w-1/3 bg-slate-700 rounded" />
                      <div className="h-4 w-full bg-slate-700 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="text-center py-12">
                <p className="text-red-400 mb-4">{error}</p>
                <button onClick={onTryAgain} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-5 py-2 rounded-full transition">Try again</button>
              </div>
            )}

            {!loading && !error && searched && movies.length === 0 && (
              <div className="text-center text-slate-400 py-12">
                <p className="text-lg">No movies found for &apos;{lastQuery}&apos;</p>
                <p className="text-sm mt-2">Try another title.</p>
              </div>
            )}

            {!loading && !error && movies.length > 0 && (
              <>
                <h2 className="text-xl font-semibold mb-4">Search Results</h2>
                <AnimatePresence>
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="space-y-4">
                    {movies.map((m, idx) => (
                      <motion.div
                        key={m.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: idx * 0.05 }}
                        className="flex flex-col sm:flex-row gap-4 p-4 rounded-2xl bg-[#1a2438] border border-slate-700/50 hover:border-slate-500/50 hover:shadow-lg transition"
                      >
                        <div className="shrink-0">
                          <img
                            src={m.poster || FALLBACK_POSTER}
                            alt={`${m.title} poster`}
                            onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_POSTER; }}
                            className="w-full sm:w-28 h-44 sm:h-40 object-cover rounded-xl border border-slate-600"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <h3 className="text-lg font-semibold text-white">{m.title}</h3>
                            {m.year && <span className="text-slate-400 text-sm">({m.year})</span>}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-sm">
                            <span className="text-yellow-400 font-medium">★ {m.rating.toFixed(1)} / 10</span>
                            {m.genre.length > 0 && <span className="text-slate-400">{m.genre.join(", ")}</span>}
                          </div>
                          <p className="text-sm text-slate-400 mt-2 leading-relaxed">{m.overview}</p>
                          <div className="flex items-center gap-3 mt-3">
                            <button onClick={() => loadDetails(m.id)} className="text-sm text-blue-400 hover:text-blue-300 transition">
                              {selectedId === m.id ? "Hide details" : "View details"}
                            </button>
                            <button
                              onClick={() => toggleFavorite(m)}
                              className={`text-sm transition ${isFavorite(m.id) ? "text-red-400" : "text-slate-400 hover:text-red-400"}`}
                            >
                              {isFavorite(m.id) ? "❤️ Favorited" : "🤍 Favorite"}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </>
            )}

            {/* Details section */}
            {selectedId && (
              <div className="mt-8">
                {detailsLoading && (
                  <div className="animate-pulse p-6 rounded-2xl bg-[#1a2438] space-y-3">
                    <div className="h-6 w-1/2 bg-slate-700 rounded" />
                    <div className="h-4 w-full bg-slate-700 rounded" />
                    <div className="h-4 w-2/3 bg-slate-700 rounded" />
                  </div>
                )}
                {detailsError && <p className="text-red-400 text-sm">{detailsError}</p>}
                {details && (
                  <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="p-6 rounded-2xl bg-[#1a2438] border border-slate-700/50">
                    <div className="flex flex-col sm:flex-row gap-4">
                      <img
                        src={details.poster || FALLBACK_POSTER}
                        alt={`${details.title} poster`}
                        onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_POSTER; }}
                        className="w-full sm:w-40 h-60 object-cover rounded-xl border border-slate-600 shrink-0"
                      />
                      <div className="flex-1">
                        <h3 className="text-2xl font-bold text-white">{details.title}</h3>
                        {details.tagline && <p className="text-slate-400 italic text-sm mt-1">{details.tagline}</p>}
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-sm">
                          <span className="text-yellow-400 font-medium">★ {details.rating.toFixed(1)} / 10</span>
                          {details.year && <span className="text-slate-400">{details.year}</span>}
                          {details.runtime && <span className="text-slate-400">{formatRuntime(details.runtime)}</span>}
                          {details.status && <span className="text-slate-400">{details.status}</span>}
                        </div>
                        {details.genres.length > 0 && <p className="text-sm text-slate-400 mt-2">{details.genres.join(", ")}</p>}
                        <p className="text-sm text-slate-300 mt-3 leading-relaxed">{details.overview}</p>
                        {credits && (
                          <div className="mt-3 text-sm text-slate-400">
                            {credits.director && <p>Director: {credits.director}</p>}
                            {credits.cast.length > 0 && <p>Cast: {credits.cast.map((c) => c.name).join(", ")}</p>}
                          </div>
                        )}
                        {video && (
                          <div className="mt-4 aspect-video w-full max-w-xl">
                            <iframe
                              src={`https://www.youtube-nocookie.com/embed/${video.key}`}
                              title={video.name}
                              className="w-full h-full rounded-xl"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        )}
                        {similar.length > 0 && (
                          <div className="mt-4">
                            <p className="text-sm font-semibold mb-2">Similar movies</p>
                            <div className="flex gap-3 overflow-x-auto pb-2">
                              {similar.map((s) => (
                                <div key={s.id} className="min-w-[100px] text-center">
                                  <img src={s.poster || FALLBACK_POSTER} alt={s.title} className="w-24 h-36 object-cover rounded-lg mx-auto border border-slate-600" />
                                  <p className="text-xs mt-1 line-clamp-2">{s.title}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        <button onClick={() => loadDetails(details.id)} className="mt-4 text-sm text-blue-400 hover:text-blue-300 transition">Hide details</button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            )}
          </>
        )}

        {/* Favorites tab */}
        {tab === "favorites" && (
          <div>
            <h2 className="text-xl font-semibold mb-4">My Favorites</h2>
            {favLoading && <p className="text-slate-400">Loading...</p>}
            {!favLoading && favorites.length === 0 && <p className="text-slate-400">No favorites yet. Add some from search results.</p>}
            <div className="space-y-4">
              {favorites.map((f) => (
                <div key={f.id} className="flex gap-4 p-4 rounded-2xl bg-[#1a2438] border border-slate-700/50">
                  <img src={f.poster_path ? `https://image.tmdb.org/t/p/w500${f.poster_path}` : FALLBACK_POSTER} alt={f.title} className="w-20 h-28 object-cover rounded-lg border border-slate-600" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-white">{f.title}</h3>
                    {f.release_date && <p className="text-sm text-slate-400">{f.release_date.slice(0, 4)}</p>}
                    {f.vote_average != null && <p className="text-sm text-yellow-400">★ {Number(f.vote_average).toFixed(1)} / 10</p>}
                  </div>
                  <button onClick={() => toggleFavorite({ id: f.tmdb_id, title: f.title, poster: f.poster_path ? `https://image.tmdb.org/t/p/w500${f.poster_path}` : null, release_date: f.release_date, rating: f.vote_average || 0, genre: [], genre_ids: f.genre_ids || [] })} className="text-red-400 hover:text-red-300 text-sm">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI tab */}
        {tab === "ai" && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-[#1a2438] border border-slate-700/50">
              <h2 className="text-lg font-semibold mb-3">Recommendations</h2>
              <div className="flex flex-wrap gap-2 mb-3">
                <button onClick={() => setAiMode("favorites")} className={`px-3 py-1 rounded-full text-sm ${aiMode === "favorites" ? "bg-blue-600" : "glass"}`}>From my favorites</button>
                <button onClick={() => setAiMode("genre")} className={`px-3 py-1 rounded-full text-sm ${aiMode === "genre" ? "bg-blue-600" : "glass"}`}>By genre</button>
                <button onClick={() => setAiMode("similar")} className={`px-3 py-1 rounded-full text-sm ${aiMode === "similar" ? "bg-blue-600" : "glass"}`}>More like...</button>
                <button onClick={() => setAiMode("prompt")} className={`px-3 py-1 rounded-full text-sm ${aiMode === "prompt" ? "bg-blue-600" : "glass"}`}>Custom prompt</button>
              </div>
              {aiMode === "genre" && (
                <select value={aiGenre} onChange={(e) => setAiGenre(e.target.value)} className="bg-slate-800 text-white rounded-lg px-3 py-2 text-sm mb-3">
                  {["Action","Comedy","Drama","Horror","Science Fiction","Romance","Thriller","Animation","Fantasy","Crime"].map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              )}
              {aiMode === "similar" && (
                <input value={aiSimilarTitle} onChange={(e) => setAiSimilarTitle(e.target.value)} placeholder="Movie title" className="bg-slate-800 text-white rounded-lg px-3 py-2 text-sm mb-3 w-full" />
              )}
              {aiMode === "prompt" && (
                <textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="e.g. Best sci-fi of the 2010s" className="bg-slate-800 text-white rounded-lg px-3 py-2 text-sm mb-3 w-full" rows={2} />
              )}
              <button onClick={runRecommend} disabled={aiLoading} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-5 py-2 rounded-full transition">
                {aiLoading ? "Thinking..." : "Get recommendations"}
              </button>
              {aiError && <p className="text-red-400 text-sm mt-3">{aiError}</p>}
              {aiResults.length > 0 && (
                <div className="mt-4 space-y-3">
                  {aiResults.map((r) => (
                    <div key={r.id} className="flex gap-3 p-3 rounded-xl bg-[#0f172a] border border-slate-700/50">
                      <img src={r.poster || FALLBACK_POSTER} alt={r.title} className="w-16 h-24 object-cover rounded-lg border border-slate-600" />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-white text-sm">{r.title} {r.year && <span className="text-slate-400">({r.year})</span>}</h4>
                        <p className="text-xs text-yellow-400">★ {Number(r.rating).toFixed(1)} / 10</p>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{r.reason}</p>
                        <div className="flex gap-2 mt-2">
                          <button onClick={() => { setTab("search"); loadDetails(r.id); }} className="text-xs text-blue-400 hover:text-blue-300">View details</button>
                          <button onClick={() => toggleFavorite(r)} className="text-xs text-slate-400 hover:text-red-400">
                            {isFavorite(r.id) ? "❤️ Favorited" : "🤍 Favorite"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Chat */}
            <div className="p-4 rounded-2xl bg-[#1a2438] border border-slate-700/50">
              <h2 className="text-lg font-semibold mb-3">Chat</h2>
              <div className="h-64 overflow-y-auto mb-3 space-y-2 pr-1">
                {chatMessages.length === 0 && (
                  <p className="text-slate-400 text-sm">Ask me anything about movies.</p>
                )}
                {chatMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm ${m.role === "user" ? "bg-blue-600 text-white" : "bg-slate-700 text-slate-100"}`}>
                      {m.content}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="px-3 py-2 rounded-2xl text-sm bg-slate-700 text-slate-400">Thinking...</div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div className="flex gap-2 mb-3 flex-wrap">
                {["Best sci-fi of the 2010s", "Movies like Inception"].map((s) => (
                  <button key={s} onClick={() => setChatInput(s)} className="text-xs glass rounded-full px-3 py-1 hover:bg-white/10 transition">{s}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") sendChat(); }}
                  placeholder="Type a message..."
                  className="flex-1 bg-slate-800 text-white rounded-full px-4 py-2 text-sm outline-none placeholder:text-slate-400"
                />
                <button onClick={sendChat} disabled={chatLoading} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-full transition">
                  Send
                </button>
              </div>
            </div>
          </div>
        )}

        <p className="text-xs text-slate-500 text-center mt-10">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </div>
  );
}
