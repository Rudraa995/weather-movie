"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ThemeBackground from "@/components/ThemeBackground";
import WeatherIcon from "@/components/WeatherIcon";
import ForecastCard from "@/components/ForecastCard";
import Skeleton from "@/components/Skeleton";
import { themes, ThemeKey } from "@/lib/themeConfig";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Weather = {
  city: string;
  state: string | null;
  country: string | null;
  temperature: number;
  feels_like: number;
  temp_min: number;
  temp_max: number;
  condition: string;
  description: string;
  icon: string;
  humidity: number;
  wind_speed: number;
  pressure: number;
  visibility: number;
  sunrise: number;
  sunset: number;
  timezone: string;
  local_datetime: string;
  lat: number;
  lon: number;
};

type Suggestion = { name: string; state: string | null; country: string | null; lat: number; lon: number };

type ForecastDay = {
  date: string;
  day: string;
  min: number;
  max: number;
  condition: string;
  description: string;
  icon: string;
};

type Hourly = {
  time: string;
  temp: number;
  condition: string;
  description: string;
  icon: string;
};

function determineTheme(w: Weather): ThemeKey {
  const cond = w.condition;
  let isNight = false;
  try {
    const now = new Date(w.local_datetime).getTime();
    if (w.sunrise && w.sunset) {
      const sr = w.sunrise * 1000;
      const ss = w.sunset * 1000;
      if (now < sr || now > ss) isNight = true;
    } else {
      const hour = parseInt(w.local_datetime.slice(11, 13), 10);
      isNight = hour >= 19 || hour < 6;
    }
  } catch {
    /* ignore */
  }

  if (cond === "Thunderstorm") return "storm";
  if (cond === "Rain" || cond === "Drizzle") return "rain";
  if (cond === "Snow" || w.temperature <= 10) return "snow";
  if (isNight) return "night";
  if (cond === "Clouds" || cond === "Mist" || cond === "Haze" || cond === "Fog" || cond === "Smoke") return "clouds";
  if (w.temperature <= 24) return "mild";
  if (w.temperature <= 34) return "warm";
  return "hot";
}

function cToF(c: number) {
  return (c * 9) / 5 + 32;
}

function formatTime(ts: number, tz: string) {
  try {
    return new Date(ts * 1000).toLocaleTimeString([], { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  } catch {
    return new Date(ts * 1000).toLocaleTimeString();
  }
}

function formatLocalDate(iso: string, tz: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { timeZone: tz, weekday: "long", month: "long", day: "numeric", year: "numeric" });
  } catch {
    return iso;
  }
}

export default function Home() {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [forecast, setForecast] = useState<ForecastDay[]>([]);
  const [hourly, setHourly] = useState<Hourly[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unit, setUnit] = useState<"C" | "F">("C");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSug, setShowSug] = useState(false);
  const [selIdx, setSelIdx] = useState(-1);
  const [theme, setTheme] = useState<ThemeKey>("default");
  const [mounted, setMounted] = useState(false);
  const [baseTime, setBaseTime] = useState<number | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const debounceRef = useRef<any>(null);

  useEffect(() => setMounted(true), []);

  const convert = useCallback((c: number) => (unit === "C" ? c : cToF(c)), [unit]);

  const fetchByCoords = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const [wRes, fRes] = await Promise.all([
        fetch(`${API_BASE}/api/weather/coords?lat=${lat}&lon=${lon}`),
        fetch(`${API_BASE}/api/forecast?lat=${lat}&lon=${lon}`),
      ]);
      if (!wRes.ok) {
        const e = await wRes.json().catch(() => ({}));
        throw new Error(e.detail || "Failed to fetch weather");
      }
      const w: Weather = await wRes.json();
      const f = await fRes.json();
      setWeather(w);
      setForecast(f.forecast || []);
      setHourly(f.hourly || []);
      setTheme(determineTheme(w));
      setBaseTime(new Date(w.local_datetime).getTime());
      setFetchedAt(Date.now());
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchByCity = useCallback(async (city: string) => {
    setLoading(true);
    setError(null);
    try {
      const sRes = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(city)}`);
      if (!sRes.ok) {
        const e = await sRes.json().catch(() => ({}));
        throw new Error(e.detail || "Search failed");
      }
      const sData = await sRes.json();
      const results: Suggestion[] = sData.results || [];
      if (!results.length) {
        throw new Error(`We couldn't find '${city}'. Check the spelling or try 'City, Country'.`);
      }
      const r = results[0];
      // fetch weather by coords
      const [wRes, fRes] = await Promise.all([
        fetch(`${API_BASE}/api/weather/coords?lat=${r.lat}&lon=${r.lon}`),
        fetch(`${API_BASE}/api/forecast?lat=${r.lat}&lon=${r.lon}`),
      ]);
      if (!wRes.ok) {
        const e = await wRes.json().catch(() => ({}));
        throw new Error(e.detail || "Failed to fetch weather");
      }
      const w: Weather = await wRes.json();
      // override with geocoded names
      w.city = r.name;
      w.state = r.state;
      w.country = r.country;
      const f = await fRes.json();
      setWeather(w);
      setForecast(f.forecast || []);
      setHourly(f.hourly || []);
      setTheme(determineTheme(w));
      setBaseTime(new Date(w.local_datetime).getTime());
      setFetchedAt(Date.now());
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  const useMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      fetchByCity("Ahmedabad");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchByCoords(pos.coords.latitude, pos.coords.longitude),
      () => fetchByCity("Ahmedabad"),
      { timeout: 10000 }
    );
  }, [fetchByCoords, fetchByCity]);

  useEffect(() => {
    useMyLocation();
  }, [useMyLocation]);

  // debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setShowSug(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = await res.json();
        setSuggestions(data.results || []);
        setShowSug(true);
        setSelIdx(-1);
      } catch {
        /* ignore */
      }
    }, 400);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const localDateStr = (() => {
    if (!mounted || !weather) return "";
    try {
      return formatLocalDate(weather.local_datetime, weather.timezone);
    } catch {
      return "";
    }
  })();

  const displayTime = (() => {
    if (!mounted || !weather || baseTime === null || fetchedAt === null) return "";
    try {
      const live = baseTime + (Date.now() - fetchedAt);
      void tick;
      return new Date(live).toLocaleTimeString([], { timeZone: weather.timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" });
    } catch {
      return "";
    }
  })();

  const selectSuggestion = (s: Suggestion) => {
    setShowSug(false);
    setSuggestions([]);
    setQuery(s.name);
    fetchByCoords(s.lat, s.lon).then(() => {
      // override names after fetch
      setWeather((prev) => (prev ? { ...prev, city: s.name, state: s.state, country: s.country } : prev));
    });
  };

  const onSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setShowSug(false);
    if (selIdx >= 0 && suggestions[selIdx]) {
      selectSuggestion(suggestions[selIdx]);
      return;
    }
    if (suggestions.length > 0) {
      selectSuggestion(suggestions[0]);
      return;
    }
    if (query.trim()) fetchByCity(query.trim());
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!showSug || suggestions.length === 0) {
      if (e.key === "Enter") onSearch();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelIdx((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const s = selIdx >= 0 ? suggestions[selIdx] : suggestions[0];
      selectSuggestion(s);
    } else if (e.key === "Escape") {
      setShowSug(false);
    }
  };

  const isDark = themes[theme]?.dark ?? true;
  const badge = themes[theme]?.badge ?? "";

  return (
    <main className={`relative min-h-screen ${isDark ? "text-white" : "text-slate-900"} font-semibold`}>
      <ThemeBackground theme={theme} />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* Header / Search */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-8 flex-wrap"
        >
          <form onSubmit={onSearch} className="flex-1 flex gap-2 relative min-w-[200px]">
            <div className="flex-1 relative">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                onFocus={() => suggestions.length > 0 && setShowSug(true)}
                placeholder="Search city..."
                className="w-full glass rounded-full px-5 py-3 text-sm outline-none placeholder:opacity-60"
              />
              <AnimatePresence>
                {showSug && suggestions.length > 0 && (
                  <motion.ul
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute z-20 left-0 right-0 mt-2 glass rounded-2xl overflow-hidden"
                  >
                    {suggestions.map((s, i) => (
                      <li
                        key={`${s.lat}-${s.lon}`}
                        onMouseDown={() => selectSuggestion(s)}
                        className={`px-5 py-3 text-sm cursor-pointer transition ${i === selIdx ? "bg-white/20" : "hover:bg-white/10"}`}
                      >
                        {s.name}{s.state ? `, ${s.state}` : ""}{s.country ? `, ${s.country}` : ""}
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
            <button
              type="submit"
              className="glass rounded-full px-5 py-3 text-sm font-medium hover:bg-white/20 transition"
            >
              Search
            </button>
          </form>
          <button
            onClick={useMyLocation}
            className="glass rounded-full px-5 py-3 text-sm font-medium hover:bg-white/20 transition whitespace-nowrap"
          >
            📍 Use my location
          </button>
          <button
            onClick={() => setUnit((u) => (u === "C" ? "F" : "C"))}
            className="glass rounded-full px-5 py-3 text-sm font-medium hover:bg-white/20 transition"
          >
            °{unit === "C" ? "F" : "C"}
          </button>
        </motion.div>

        {error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`glass rounded-2xl p-4 mb-6 text-sm ${isDark ? "text-red-200" : "text-red-600"}`}
          >
            {error}
          </motion.div>
        )}

        {loading && !weather ? (
          <div className="glass rounded-3xl p-8">
            <Skeleton />
          </div>
        ) : weather ? (
          <AnimatePresence mode="wait">
            <motion.div
              key={weather.city + weather.local_datetime}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="space-y-6"
            >
              {/* Main dashboard card */}
              <div className="glass rounded-3xl p-6 sm:p-8">
                <div className="flex flex-col lg:flex-row items-center gap-6 lg:gap-10">
                  {/* Left: city + big temp */}
                  <div className="flex-1 text-center lg:text-left">
                    <div className="flex items-center gap-2 justify-center lg:justify-start flex-wrap">
                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                        {weather.city}
                        {weather.state ? `, ${weather.state}` : ""}
                        {weather.country ? `, ${weather.country}` : ""}
                      </h1>
                      {badge && (
                        <span className="glass rounded-full px-3 py-1 text-xs font-medium">
                          {badge}
                        </span>
                      )}
                    </div>
                    <p className="text-sm opacity-80 mt-1">{localDateStr}</p>

                    <div className="mt-4 flex items-end justify-center lg:justify-start gap-2">
                      <span className="text-6xl sm:text-7xl md:text-8xl font-extrabold leading-none">
                        {Math.round(convert(weather.temperature))}
                      </span>
                      <span className="text-3xl sm:text-4xl font-semibold mb-2 opacity-80">
                        °{unit}
                      </span>
                    </div>

                    <p className="mt-2 text-lg capitalize opacity-90">
                      {weather.description}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-3 justify-center lg:justify-start text-sm">
                      <span className="glass rounded-full px-3 py-1">
                        🌡 Feels like {Math.round(convert(weather.feels_like))}°{unit}
                      </span>
                      <span className="glass rounded-full px-3 py-1">
                        💧 {weather.humidity}%
                      </span>
                      <span className="glass rounded-full px-3 py-1">
                        💨 {weather.wind_speed} m/s
                      </span>
                      <span className="glass rounded-full px-3 py-1">
                        🧭 {weather.pressure} hPa
                      </span>
                      <span className="glass rounded-full px-3 py-1">
                        👁 {(weather.visibility / 1000).toFixed(1)} km
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3 justify-center lg:justify-start text-xs opacity-80">
                      <span>🌅 Sunrise {formatTime(weather.sunrise, weather.timezone)}</span>
                      <span>🌇 Sunset {formatTime(weather.sunset, weather.timezone)}</span>
                    </div>

                    <p className="mt-4 text-xs opacity-60">
                      Timezone: {weather.timezone} · {displayTime}
                    </p>
                  </div>

                  {/* Right: icon + details */}
                  <div className="flex flex-col items-center gap-4">
                    <WeatherIcon icon={weather.icon} condition={weather.condition} />
                    <div className="glass rounded-2xl p-4 text-center min-w-[180px]">
                      <p className="text-sm opacity-70">Condition</p>
                      <p className="text-xl font-semibold">{weather.condition}</p>
                      <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="opacity-60">Min</p>
                          <p className="font-medium">{Math.round(convert(weather.temp_min))}°{unit}</p>
                        </div>
                        <div>
                          <p className="opacity-60">Max</p>
                          <p className="font-medium">{Math.round(convert(weather.temp_max))}°{unit}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Hourly forecast strip */}
              {hourly.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold mb-3 opacity-90">Hourly (next 24h)</h2>
                  <div className="flex flex-wrap sm:flex-nowrap gap-3 overflow-x-auto pb-2">
                    {hourly.map((h, i) => (
                      <motion.div
                        key={i}
                        whileHover={{ y: -4 }}
                        className="glass rounded-2xl p-3 flex flex-col items-center gap-1 min-w-[80px]"
                      >
                        <span className="text-xs opacity-70">
                          {new Date(h.time).toLocaleTimeString([], { timeZone: weather.timezone, hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <img src={`https://openweathermap.org/img/wn/${h.icon}.png`} alt={h.condition} width={40} height={40} />
                        <span className="text-sm font-medium">{Math.round(convert(h.temp))}°{unit}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* Forecast row */}
              <div>
                <h2 className="text-lg font-semibold mb-3 opacity-90">5-Day Forecast</h2>
                <div className="flex flex-wrap sm:flex-nowrap gap-3 overflow-x-auto pb-2">
                  {forecast.map((f) => (
                    <ForecastCard
                      key={f.date}
                      day={f.day}
                      min={f.min}
                      max={f.max}
                      condition={f.condition}
                      icon={f.icon}
                      unit={unit}
                      convert={convert}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </main>
  );
}
