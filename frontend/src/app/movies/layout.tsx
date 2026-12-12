import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Movie Search",
  description: "Search movies and explore their details",
};

export default function MoviesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
