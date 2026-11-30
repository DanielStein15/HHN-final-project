from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
from pathlib import Path

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173",
                   "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"]
)

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"

waittimes = pd.read_csv(DATA_DIR / "ride_waits_rows.csv")
attractions = pd.read_csv(DATA_DIR / "rides_rows.csv")

attractions = attractions.rename(columns={
    "id": "ride_id",
    "name": "attraction"
})

data = waittimes.merge(
    attractions[["ride_id", "attraction"]],
    on="ride_id",
    how="left"
)

local_time = pd.to_datetime(
    data["timestamp"], 
    format="mixed",
    errors="coerce", 
    utc=True
).dt.tz_convert("America/New_York")

minute_of_day = local_time.dt.hour * 60 + local_time.dt.minute

data = data.loc[
    (minute_of_day >= 18 * 60 + 30) |
    (minute_of_day <= 2 * 60)
].copy()

data["waittime"] = pd.to_numeric(
    data["waittime"], errors="coerce"
)

data["local_time"] = local_time.loc[data.index]

data = data.dropna(
    subset=["waittime", "attraction", "local_time"]
).copy()

data = data[data["waittime"] >= 0].copy()

data["event_date"] = (
    data["local_time"] - pd.Timedelta(hours=6)
).dt.strftime("%Y-%m-%d")

data["event_hour"] = data["local_time"].dt.hour

night_quality = data.groupby("event_date").agg(
    records=("waittime", "size"),
    attraction_count=("attraction", "nunique"),
    hour_count=("event_hour", "nunique")
)

eligible_nights = night_quality[
    (night_quality["records"] >= 500) &
    (night_quality["attraction_count"] == 14) &
    (night_quality["hour_count"] >= 8)
].index

data = data[
    data["event_date"].isin(eligible_nights)
].copy()

q1_values = data.groupby("attraction")["waittime"].quantile(0.25)
q3_values = data.groupby("attraction")["waittime"].quantile(0.75)

q1 = data["attraction"].map(q1_values)
q3 = data["attraction"].map(q3_values)

iqr = q3 - q1
lower_limit = (q1 - 1.5 * iqr).clip(lower=0)
upper_limit = q3 + 1.5 * iqr

data["is_outlier"] = (
    (data["waittime"] < lower_limit) | (data["waittime"] > upper_limit)
)

def get_analysis_data(
        exclude_edge_hours = False,
        remove_outliers=False
):
    clean = data.copy()

    if remove_outliers:
        clean = clean[~clean["is_outlier"]].copy()

    if exclude_edge_hours:
        minutes = (
            clean["local_time"].dt.hour * 60 + clean["local_time"].dt.minute
        )
        clean = clean.loc[
            (minutes >= 19 * 60 + 30) | (minutes <= 1 * 60) 
        ].copy()

    return clean

@app.get("/")
def home():
    return {"message": "Halloween Horror Nights API is running"}

@app.get("/api/summary")
def summary():
    return{
        "total_records": len(data),
        "outlier_records": int(data["is_outlier"].sum()),
        "attraction_count": int(data["attraction"].nunique()),
        "attractions": sorted(data["attraction"].dropna().unique().tolist())
    }

@app.get("/api/attractions")
def attraction_averages(
    start_date: str | None = None,
    end_date: str | None = None,
    exclude_edge_hours: bool = False,
    remove_outliers: bool = False
):
    clean = get_analysis_data(exclude_edge_hours, remove_outliers)
    clean["waittime"] = pd.to_numeric(
        clean["waittime"], errors = "coerce"
    )

    clean = clean.dropna(subset=["attraction", "waittime"])
    clean = clean[clean["waittime"] >= 0]

    if start_date or end_date:
        clean["timestamp"] = pd.to_datetime(
            clean["timestamp"], format="mixed", errors = "coerce", utc = True
        ).dt.tz_convert("America/New_York")

        clean["date"] = (
            clean["timestamp"] - pd.Timedelta(hours = 6)
        ).dt.strftime("%Y-%m-%d")

        if start_date:
            clean = clean[clean["date"] >= start_date]

        if end_date:
            clean = clean[clean["date"] <= end_date]

    result = (
        clean.groupby("attraction", as_index=False)["waittime"]
        .mean()
        .rename(columns={"waittime": "average_wait"})
        .sort_values("average_wait", ascending=False)
    )

    result["average_wait"] = result["average_wait"].round(1)

    return result.to_dict(orient="records")

@app.get("/api/dates")
def date_averages(exclude_edge_hours: bool = False, remove_outliers: bool = False):
    clean = get_analysis_data(exclude_edge_hours, remove_outliers)

    clean["waittime"] = pd.to_numeric(
        clean["waittime"], errors="coerce"
    )

    clean["timestamp"] = pd.to_datetime(
        clean["timestamp"], format="mixed", errors = "coerce", utc = True
    ).dt.tz_convert("America/New_York")

    clean["date"] = (
        clean["timestamp"] - pd.Timedelta(hours=6)
    ).dt.strftime("%Y-%m-%d")

    clean = clean.dropna(subset=["date", "waittime"])
    clean = clean[clean["waittime"] >= 0]

    result = (
        clean.groupby("date", as_index=False)["waittime"]
        .mean()
        .rename(columns={"waittime": "average_wait"})
        .sort_values("date")
    )

    result["average_wait"] = result["average_wait"].round(1)

    return result.to_dict(orient="records") 


@app.get("/api/hours")
def hourly_averages(
    attraction: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    exclude_edge_hours: bool = False,
    remove_outliers: bool = False
):
    clean = get_analysis_data(exclude_edge_hours, remove_outliers)

    clean["waittime"] = pd.to_numeric(
        clean["waittime"], errors="coerce"
    )

    clean["timestamp"] = pd.to_datetime(
        clean["timestamp"], format="mixed", errors="coerce", utc=True
    ).dt.tz_convert("America/New_York")

    clean = clean.dropna(
        subset=["timestamp", "waittime", "attraction"]
    )
    clean = clean[clean["waittime"] >= 0]

    if attraction:
        clean = clean[clean["attraction"] == attraction]

    if start_date or end_date:
        clean["date"] = (
            clean["timestamp"] - pd.Timedelta(hours=6)
        ).dt.strftime("%Y-%m-%d")

        if start_date:
            clean = clean[clean["date"] >= start_date]

        if end_date:
            clean = clean[clean["date"] <= end_date]

    clean["hour"] = clean["timestamp"].dt.hour

    clean.loc[clean["hour"] < 6, "hour"] += 24

    result = (
        clean.groupby("hour", as_index=False)["waittime"]
        .mean()
        .rename(columns={"waittime": "average_wait"})
        .sort_values("hour")
    )

    result["average_wait"] = result["average_wait"].round(1)

    return result.to_dict(orient="records") 

@app.get("/api/heatmap")
def heatmap_averages(
    start_date: str | None = None,
    end_date: str | None = None,
    exclude_edge_hours: bool = False,
    remove_outliers: bool = False
):
    clean = get_analysis_data(
        exclude_edge_hours,
        remove_outliers
    )

    if start_date:
        clean = clean[clean["event_date"] >= start_date]

    if end_date:
        clean = clean[clean["event_date"] <= end_date]

    clean = clean.copy()

    clean["hour"] = clean["local_time"].dt.hour.astype(float)

    clean.loc[clean["hour"] < 6, "hour"] += 24

    clean.loc[clean["hour"] == 18, "hour"] = 18.5

    result = (
        clean.groupby(["attraction", "hour"], as_index = False)
        .agg(
            average_wait = ("waittime", "mean"),
            observations = ("waittime", "size")
        ).sort_values(["attraction", "hour"])
    )

    result["average_wait"] = result["average_wait"].round(1)

    return result.to_dict(orient="records")







