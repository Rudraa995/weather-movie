"use client";

import { motion } from "framer-motion";

export default function ForecastCard({
  day,
  min,
  max,
  condition,
  icon,
  unit,
  convert,
}: {
  day: string;
  min: number;
  max: number;
  condition?: string | null;
  icon?: string | null;
  unit: "C" | "F";
  convert: (c: number) => number;
}) {
  const url = icon ? `https://openweathermap.org/img/wn/${icon}.png` : undefined;
  return (
    <motion.div
      whileHover={{ y: -6, scale: 1.03 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      className="glass rounded-2xl p-4 flex flex-col items-center gap-2 min-w-[100px] flex-1 basis-[100px]"
    >
      <span className="text-sm font-semibold opacity-80">{day}</span>
      {url && <img src={url} alt={condition || ""} width={56} height={56} />}
      <span className="text-xs opacity-70 capitalize">{condition}</span>
      <div className="flex gap-2 text-sm font-medium">
        <span>{Math.round(convert(max))}°{unit}</span>
        <span className="opacity-60">{Math.round(convert(min))}°{unit}</span>
      </div>
    </motion.div>
  );
}
