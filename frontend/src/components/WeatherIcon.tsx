"use client";

import { motion } from "framer-motion";

export default function WeatherIcon({ icon, condition }: { icon?: string | null; condition?: string | null }) {
  const code = icon || "01d";
  const url = `https://openweathermap.org/img/wn/${code}@2x.png`;

  const isRain = condition === "Rain" || condition === "Drizzle" || condition === "Thunderstorm";
  const isSnow = condition === "Snow";
  const isCloud = condition === "Clouds";

  return (
    <motion.div
      className="relative flex items-center justify-center"
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 120, damping: 12 }}
    >
      <motion.img
        src={url}
        alt={condition || "weather"}
        width={180}
        height={180}
        className="drop-shadow-2xl"
        animate={
          isRain
            ? { y: [0, 6, 0] }
            : isSnow
            ? { rotate: [0, 8, -8, 0] }
            : isCloud
            ? { x: [0, 8, 0] }
            : { y: [0, -8, 0] }
        }
        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
      />
    </motion.div>
  );
}
