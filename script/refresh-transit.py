"""Extract the two campus stops from the redistributable VBN and DELFI GTFS snapshots.
Pass a directory with VBN.zip and DELFI.zip to use already downloaded feeds.
"""
import csv
import io
import json
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path


def table(archive, name):
    with archive.open(name + ".txt") as data:
        yield from csv.DictReader(io.TextIOWrapper(data, encoding="utf-8-sig"))


def extract(archive, source, station, lines):
    stops = {s["stop_id"]: s["platform_code"] for s in table(archive, "stops")
             if s["stop_name"] == station and s["location_type"] in ("", "0")}
    routes = {r["route_id"]: r["route_short_name"] for r in table(archive, "routes")
              if r["route_short_name"] in lines}
    # The national stop_times table is several GB. Stream and filter before CSV parsing.
    rail = {r["trip_id"].encode() for r in table(archive, "trips")
            if r["route_id"] in routes} if source == "DELFI" else set()
    starts = {}
    trips = {}
    with archive.open("stop_times.txt") as stream:
        header = next(stream).decode("utf-8-sig")
        identifiers = tuple(key.encode() for key in stops)
        for row in csv.DictReader((line.decode() for line in stream if (line.partition(b",")[0] in rail if rail else any(key in line for key in identifiers))),
                                   fieldnames=next(csv.reader([header]))):
            if rail: starts.setdefault(row["trip_id"], row["departure_time"])
            if row["stop_id"] in stops and row["pickup_type"] != "1":
                trips[row["trip_id"]] = (row["departure_time"], stops[row["stop_id"]])
    departures = []
    for row in table(archive, "trips"):
        key = row["trip_id"]
        if key in trips and row["route_id"] in routes:
            clock, platform = trips[key]
            h, m, s = map(int, clock.split(":"))
            departures.append([row["service_id"], h*3600+m*60+s, routes[row["route_id"]],
                               row["trip_headsign"], key, platform, starts.get(key, "")])
    if {r[2] for r in departures} != set(lines):
        raise ValueError(f"{source}: missing departures for {station}")
    services = {row[0] for row in departures}
    exceptions = {key: {} for key in services}
    for row in table(archive, "calendar_dates"):
        if row["service_id"] in services:
            exceptions[row["service_id"]][row["date"]] = row["exception_type"] == "1"
    calendars = {key: ["", "", "0000000", exceptions[key]] for key in sorted(services)}
    for row in table(archive, "calendar"):
        key = row["service_id"]
        if key in services:
            calendars[key][:3] = [row["start_date"], row["end_date"],
                                  "".join(row[day] for day in "sunday monday tuesday wednesday thursday friday saturday".split())]
    print(source, len(departures), len(calendars), sorted({r[3] for r in departures}), flush=True)
    return dict(calendars=calendars, trips=sorted(departures))


def main():
    result = {}
    with tempfile.TemporaryDirectory() as temp:
        for name, stop, lines in [("VBN", "Bremen Taunusstraße", ["94", "95"]), ("DELFI", "Bremen-Schönebeck", ["RS1"])]:
            path = Path(sys.argv[1] if len(sys.argv) > 1 else temp) / (name + ".zip")
            if len(sys.argv) == 1:
                urllib.request.urlretrieve(f"https://api.transitous.org/source-data/processed/de_{name}.gtfs.zip", path)
            with zipfile.ZipFile(path) as archive:
                result[name] = extract(archive, name, stop, lines)
    destination = Path(__file__).resolve().parents[1] / "src/engine/campus-gtfs.json"
    destination.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf8")


if __name__ == "__main__":
    main()
