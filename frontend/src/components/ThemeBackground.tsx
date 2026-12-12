"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { themes, ThemeKey } from "@/lib/themeConfig";

export default function ThemeBackground({ theme }: { theme: ThemeKey }) {
  const [mounted, setMounted] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
  }, []);

  const t = themes[theme] || themes.default;

  if (!mounted) {
    return <div className="fixed inset-0 -z-10" style={{ background: t.gradient }} />;
  }

  const showParticles = !reduced;

  return (
    <motion.div
      className="fixed inset-0 -z-10 overflow-hidden"
      animate={{ background: t.gradient }}
      transition={{ duration: 0.8, ease: "easeInOut" }}
      style={{ background: t.gradient }}
    >
      {/* Rain / Storm */}
      {(theme === "rain" || theme === "storm") && showParticles && (
        <div className="absolute inset-0 pointer-events-none">
          {Array.from({ length: 80 }).map((_, i) => (
            <span
              key={i}
              className="absolute bg-blue-200/60"
              style={{
                left: `${Math.random() * 100}%`,
                top: `-${Math.random() * 20}%`,
                width: "2px",
                height: `${12 + Math.random() * 18}px`,
                animation: `raindrop ${0.8 + Math.random() * 0.6}s linear infinite`,
                animationDelay: `${Math.random() * 2}s`,
              }}
            />
          ))}
          {theme === "storm" && (
            <div
              className="absolute inset-0 bg-white pointer-events-none"
              style={{ animation: "lightning 6s infinite" }}
            />
          )}
        </div>
      )}

      {/* Snow */}
      {theme === "snow" && showParticles && (
        <div className="absolute inset-0 pointer-events-none">
          {Array.from({ length: 40 }).map((_, i) => (
            <span
              key={i}
              className="absolute text-white/80"
              style={{
                left: `${Math.random() * 100}%`,
                top: `-${Math.random() * 20}%`,
                fontSize: `${8 + Math.random() * 14}px`,
                animation: `snowfall ${6 + Math.random() * 6}s linear infinite`,
                animationDelay: `${Math.random() * 6}s`,
              }}
            >
              ❄
            </span>
          ))}
        </div>
      )}

      {/* Mild: floating clouds */}
      {theme === "mild" && showParticles && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute text-white/60"
              style={{ top: `${10 + i * 12}%`, fontSize: `${40 + i * 10}px` }}
              animate={{ x: ["-20%", "120%"] }}
              transition={{ duration: 30 + i * 5, repeat: Infinity, ease: "linear", delay: i * 3 }}
            >
              ☁
            </motion.div>
          ))}
        </div>
      )}

      {/* Warm: sun glow */}
      {theme === "warm" && showParticles && (
        <div className="absolute top-10 right-10 pointer-events-none">
          <motion.div
            className="w-40 h-40 rounded-full bg-yellow-300/40 blur-2xl animate-glow"
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      )}

      {/* Hot: heat shimmer */}
      {theme === "hot" && showParticles && (
        <div className="absolute inset-0 pointer-events-none opacity-30">
          {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute bg-orange-300/30 blur-xl rounded-full"
              style={{ left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%`, width: 60, height: 60 }}
              animate={{ y: [0, -20, 0], opacity: [0.2, 0.5, 0.2] }}
              transition={{ duration: 4 + Math.random() * 2, repeat: Infinity, ease: "easeInOut", delay: Math.random() * 2 }}
            />
          ))}
        </div>
      )}

      {/* Clouds: drifting fog */}
      {theme === "clouds" && showParticles && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-60">
          {Array.from({ length: 5 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute bg-white/40 blur-2xl rounded-full"
              style={{ top: `${15 + i * 15}%`, width: `${200 + i * 50}px`, height: `${80 + i * 20}px` }}
              animate={{ x: ["-30%", "130%"] }}
              transition={{ duration: 40 + i * 8, repeat: Infinity, ease: "linear", delay: i * 4 }}
            />
          ))}
        </div>
      )}

      {/* Night: stars */}
      {theme === "night" && showParticles && (
        <div className="absolute inset-0 pointer-events-none">
          {Array.from({ length: 60 }).map((_, i) => (
            <span
              key={i}
              className="absolute bg-white rounded-full animate-twinkle"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                width: `${1 + Math.random() * 2}px`,
                height: `${1 + Math.random() * 2}px`,
                animationDelay: `${Math.random() * 3}s`,
              }}
            />
          ))}
          <motion.div
            className="absolute bottom-0 right-10 text-6xl"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          >
            🌙
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
