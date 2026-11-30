let processedDataPromise = null;

function loadProcessedData() {
    if (!processedDataPromise) {
        processedDataPromise = fetch("./processed_data.json")
            .then(response => {
                if (!response.ok) {
                    throw new Error("Unable to load processed data");
                }
                return response.json();
            });
    }

    return processedDataPromise;
}

async function getLocalData(endpoint, params = new URLSearchParams()) {
    const data = await loadProcessedData();

    const excludeHours = params.get("exclude_edge_hours") === "true";
    const removeOutliers = params.get("remove_outliers") === "true";

    const startDate = params.get("start_date");
    const endDate = params.get("end_date");
    const attraction = params.get("attraction");

    const clean = data.filter(d => {
        if (removeOutliers && d.is_outlier) {
            return false;
        }

        if (excludeHours) {
            if (!(d.minute_of_day >= 1170 || d.minute_of_day <= 60)) {
                return false;
            }
        }

        if (startDate && d.event_date < startDate) {
            return false;
        }

        if (endDate && d.event_date > endDate) {
            return false;
        }

        if (attraction && d.attraction !== attraction) {
            return false;
        }

        return true;
    });

    function average(records) {
        return Number(d3.mean(records, d => d.waittime).toFixed(1));
    }

    function eventHour(d) {
        return d.event_hour < 6
            ? d.event_hour + 24
            : d.event_hour;
    }

    if (endpoint === "/api/dates") {
        return Array.from(
            d3.group(clean, d => d.event_date),
            ([date, records]) => ({
                date: date,
                average_wait: average(records)
            })
        ).sort((a, b) => a.date.localeCompare(b.date));
    }

    if (endpoint === "/api/attractions") {
        return Array.from(
            d3.group(clean, d => d.attraction),
            ([name, records]) => ({
                attraction: name,
                average_wait: average(records)
            })
        ).sort((a, b) => b.average_wait - a.average_wait);
    }

    if (endpoint === "/api/hours") {
        return Array.from(
            d3.group(clean, eventHour),
            ([hour, records]) => ({
                hour: hour,
                average_wait: average(records)
            })
        ).sort((a, b) => a.hour - b.hour);
    }

    if (endpoint === "/api/heatmap") {
        const grouped = d3.group(
            clean,
            d => d.attraction,
            d => eventHour(d) === 18 ? 18.5 : eventHour(d)
        );

        const result = [];

        for (const [name, hours] of grouped) {
            for (const [hour, records] of hours) {
                result.push({
                    attraction: name,
                    hour: hour,
                    average_wait: average(records),
                    observations: records.length
                });
            }
        }

        return result.sort((a, b) =>
            a.attraction.localeCompare(b.attraction) ||
            a.hour - b.hour
        );
    }

    throw new Error("Unknown endpoint: " + endpoint);
}

async function localFetch(url) {
    const parsed = new URL(url, window.location.href);

    const result = await getLocalData(
        parsed.pathname,
        parsed.searchParams
    );

    return {
        ok: true,
        json: async () => result
    };
}