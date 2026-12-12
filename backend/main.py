import os
import re
from collections import Counter
from datetime import datetime
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
import httpx
from timezonefinder import TimezoneFinder
from zoneinfo import ZoneInfo

load_dotenv()

API_KEY = os.getenv("OPENWEATHER_API_KEY", "").strip()
BASE_URL = "https://api.openweathermap.org"

app = FastAPI(title="Weather API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

tf = TimezoneFinder()


def require_key() -> None:
    if not API_KEY:
        raise HTTPException(status_code=500, detail="OPENWEATHER_API_KEY is not configured on the server.")


def normalize_query(q: str) -> str:
    return " ".join(q.strip().split())


async def ow_request(path: str, params: Dict[str, Any]) -> Any:
    require_key()
    params = {**params, "appid": API_KEY, "units": "metric"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{BASE_URL}{path}", params=params)
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Upstream request failed: {exc}")
    if resp.status_code == 401:
        raise HTTPException(status_code=401, detail="Invalid or unauthorized API key.")
    if resp.status_code >= 400:
        try:
            msg = resp.json().get("message", resp.text)
        except Exception:
            msg = resp.text
        raise HTTPException(status_code=resp.status_code, detail=str(msg))
    try:
        return resp.json()
    except Exception:
        raise HTTPException(status_code=502, detail="Invalid response from upstream.")


async def geocode_owm(query: str) -> List[Dict[str, Any]]:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{BASE_URL}/geo/1.0/direct",
                params={"q": query, "limit": 5, "appid": API_KEY},
            )
    except httpx.RequestError:
        return []
    if resp.status_code != 200:
        return []
    try:
        data = resp.json()
    except Exception:
        return []
    if not isinstance(data, list):
        return []
    out = []
    for item in data:
        out.append(
            {
                "name": item.get("name"),
                "state": item.get("state"),
                "country": item.get("country"),
                "lat": item.get("lat"),
                "lon": item.get("lon"),
            }
        )
    return out


async def geocode_openmeteo(query: str) -> List[Dict[str, Any]]:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": query, "count": 5, "language": "en"},
            )
    except httpx.RequestError:
        return []
    if resp.status_code != 200:
        return []
    try:
        data = resp.json()
    except Exception:
        return []
    results = data.get("results") if isinstance(data, dict) else None
    if not isinstance(results, list):
        return []
    out = []
    for item in results:
        out.append(
            {
                "name": item.get("name"),
                "state": item.get("admin1"),
                "country": item.get("country") or item.get("country_code"),
                "lat": item.get("latitude"),
                "lon": item.get("longitude"),
            }
        )
    return out


_search_cache: Dict[str, List[Dict[str, Any]]] = {}

async def search_locations(query: str) -> List[Dict[str, Any]]:
    require_key()
    q = normalize_query(query)
    if not q:
        return []
    if q in _search_cache:
        return _search_cache[q]

    # Build candidate queries to try.
    candidates: List[str] = []
    common_prefixes = ["new", "san", "los", "las", "saint", "st", "port", "fort", "lake", "mount", "north", "south", "east", "west", "upper", "lower", "old", "great"]
    low = q.lower()
    # spaced variant for known prefixes
    for p in common_prefixes:
        if low.startswith(p) and len(q) > len(p):
            variant = q[:len(p)] + " " + q[len(p):]
            if variant not in candidates:
                candidates.append(variant)
    # camelCase split
    spaced_camel = re.sub(r"([a-z])([A-Z])", r"\1 \2", q)
    if spaced_camel != q and spaced_camel not in candidates:
        candidates.append(spaced_camel)
    # original
    if q not in candidates:
        candidates.append(q)
    # text before comma
    if "," in q:
        before = normalize_query(q.split(",")[0])
        if before not in candidates:
            candidates.append(before)

    seen = set()
    results: List[Dict[str, Any]] = []
    for cand in candidates:
        # primary
        res = await geocode_owm(cand)
        if not res:
            res = await geocode_openmeteo(cand)
        for r in res:
            key = (r.get("name"), r.get("lat"), r.get("lon"))
            if key in seen:
                continue
            seen.add(key)
            results.append(r)
            if len(results) >= 5:
                break
        if len(results) >= 5:
            break

    out = results[:5]
    _search_cache[q] = out
    return out


@app.get("/api/search")
async def search(q: str = Query(..., min_length=1)):
    results = await search_locations(q)
    return {"results": results}


async def reverse_geocode_state(lat: float, lon: float) -> Optional[str]:
    if not API_KEY:
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{BASE_URL}/geo/1.0/reverse",
                params={"lat": lat, "lon": lon, "limit": 1, "appid": API_KEY},
            )
    except httpx.RequestError:
        return None
    if resp.status_code != 200:
        return None
    try:
        data = resp.json()
    except Exception:
        return None
    if not isinstance(data, list) or not data:
        return None
    return data[0].get("state")


def tz_name_for(lat: float, lon: float) -> str:
    try:
        name = tf.timezone_at(lat=lat, lng=lon)
    except Exception:
        name = None
    return name or "UTC"


def build_current(data: Dict[str, Any], state: Optional[str]) -> Dict[str, Any]:
    coord = data.get("coord", {}) or {}
    lat = coord.get("lat")
    lon = coord.get("lon")
    tz_name = tz_name_for(lat, lon) if lat is not None and lon is not None else "UTC"
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo("UTC")
        tz_name = "UTC"
    local_dt = datetime.fromtimestamp(data.get("dt", 0), tz=tz)
    weather = (data.get("weather") or [{}])[0]
    main = data.get("main", {}) or {}
    wind = data.get("wind", {}) or {}
    sys = data.get("sys", {}) or {}
    return {
        "city": data.get("name"),
        "state": state,
        "country": sys.get("country"),
        "temperature": main.get("temp"),
        "feels_like": main.get("feels_like"),
        "temp_min": main.get("temp_min"),
        "temp_max": main.get("temp_max"),
        "condition": weather.get("main"),
        "description": weather.get("description"),
        "icon": weather.get("icon"),
        "humidity": main.get("humidity"),
        "wind_speed": wind.get("speed"),
        "pressure": main.get("pressure"),
        "visibility": data.get("visibility"),
        "sunrise": sys.get("sunrise"),
        "sunset": sys.get("sunset"),
        "timezone": tz_name,
        "local_datetime": local_dt.isoformat(),
        "lat": lat,
        "lon": lon,
    }


@app.get("/api/weather")
async def weather_by_city(city: str = Query(..., min_length=1)):
    # geocode first
    results = await search_locations(city)
    if not results:
        raise HTTPException(status_code=404, detail=f"We couldn't find '{city}'. Check the spelling or try 'City, Country'.")
    r = results[0]
    data = await ow_request("/data/2.5/weather", {"lat": r["lat"], "lon": r["lon"]})
    state = r.get("state") or await reverse_geocode_state(r["lat"], r["lon"])
    # override name from geocoding if present
    if r.get("name"):
        data["name"] = r["name"]
    if r.get("country"):
        data.setdefault("sys", {})["country"] = r["country"]
    return build_current(data, state)


@app.get("/api/weather/coords")
async def weather_by_coords(lat: float = Query(...), lon: float = Query(...)):
    data = await ow_request("/data/2.5/weather", {"lat": lat, "lon": lon})
    state = await reverse_geocode_state(lat, lon)
    return build_current(data, state)


@app.get("/api/forecast")
async def forecast(lat: float = Query(...), lon: float = Query(...)):
    data = await ow_request("/data/2.5/forecast", {"lat": lat, "lon": lon})
    tz_name = tz_name_for(lat, lon)
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo("UTC")
        tz_name = "UTC"

    # group 3-hour entries by local date
    days: Dict[str, Dict[str, Any]] = {}
    for item in data.get("list", []):
        dt = item.get("dt")
        if dt is None:
            dt_txt = item.get("dt_txt", "")
            if not dt_txt:
                continue
            try:
                dt = int(datetime.strptime(dt_txt, "%Y-%m-%d %H:%M:%S").replace(tzinfo=ZoneInfo("UTC")).timestamp())
            except Exception:
                continue
        local_date = datetime.fromtimestamp(dt, tz=tz).date().isoformat()
        main = item.get("main", {}) or {}
        weather = (item.get("weather") or [{}])[0]
        bucket = days.setdefault(local_date, {"temps": [], "conditions": [], "descriptions": [], "icons": [], "dts": []})
        if main.get("temp") is not None:
            bucket["temps"].append(main["temp"])
        bucket["conditions"].append(weather.get("main"))
        bucket["descriptions"].append(weather.get("description"))
        bucket["icons"].append(weather.get("icon"))
        bucket["dts"].append(dt)

    result: List[Dict[str, Any]] = []
    for date in sorted(days)[:5]:
        b = days[date]
        temps = b["temps"] or [0]
        cond_counts = Counter(c for c in b["conditions"] if c)
        condition = cond_counts.most_common(1)[0][0] if cond_counts else None
        desc_counts = Counter(d for d in b["descriptions"] if d)
        description = desc_counts.most_common(1)[0][0] if desc_counts else None
        matching_icons = [ic for ic, c in zip(b["icons"], b["conditions"]) if c == condition]
        icon = None
        for ic in matching_icons:
            if ic and ic.endswith("d"):
                icon = ic
                break
        if icon is None and matching_icons:
            icon = matching_icons[len(matching_icons) // 2]
        if icon is None and b["icons"]:
            icon = b["icons"][len(b["icons"]) // 2]
        try:
            day_name = datetime.strptime(date, "%Y-%m-%d").strftime("%a")
        except ValueError:
            day_name = date
        result.append(
            {
                "date": date,
                "day": day_name,
                "min": round(min(temps), 1),
                "max": round(max(temps), 1),
                "condition": condition,
                "description": description,
                "icon": icon,
            }
        )

    # hourly: next 24 hours (up to 8 entries)
    hourly = []
    for item in data.get("list", [])[:8]:
        dt = item.get("dt")
        if dt is None:
            continue
        local_dt = datetime.fromtimestamp(dt, tz=tz)
        main = item.get("main", {}) or {}
        weather = (item.get("weather") or [{}])[0]
        hourly.append(
            {
                "time": local_dt.isoformat(),
                "temp": main.get("temp"),
                "condition": weather.get("main"),
                "description": weather.get("description"),
                "icon": weather.get("icon"),
            }
        )

    return {"forecast": result, "hourly": hourly, "timezone": tz_name}


@app.get("/health")
async def health():
    return {"status": "ok"}
