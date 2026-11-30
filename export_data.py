from backend.main import data
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

output = data[
    ["attraction", "waittime", "event_date", "event_hour", "is_outlier"]
].copy()

output["minute_of_day"] = (
    data["local_time"].dt.hour * 60
    + data["local_time"].dt.minute
)

output.to_json(
    BASE_DIR / "docs" / "processed_data.json",
    orient="records"
)

print("Export successful!")
print("Total observations:", len(output))