

const API_URL = "";
let selectedAttraction = null;
let selectedStartDate = null;
let selectedEndDate = null;
let excludeDateHours = false;
let excludeAttractionHours = false;
let excludeHourlyHours = false;
let removeDateOutliers = false;
let removeAttractionOutliers = false;
let removeHourlyOutliers = false;

async function getFixedScaleMax(endpoint, baseParams = new URLSearchParams()){
    const combinations = [
        [false, false],
        [false, true],
        [true, false],
        [true, true]
    ];


    const datasets = await Promise.all(
        combinations.map(async ([excludeHours, removeOutliers]) => {
            const params = new URLSearchParams(baseParams);

            params.set("exclude_edge_hours", String(excludeHours));
            params.set("remove_outliers", String(removeOutliers));

            const response = await localFetch(API_URL + endpoint + "?" + params.toString());
            
            if (!response.ok){
                throw new Error("Failed to fetch scale comparison data");
            }

            return response.json();
        })
    );

    return d3.max(
        datasets.flat(),
        d => +d.average_wait
    ) || 1;
}

async function loadDateChart(){
    try{
        const response = await localFetch(`${API_URL}/api/dates?exclude_edge_hours=${excludeDateHours}&remove_outliers=${removeDateOutliers}`);

        if(!response.ok){
            throw new Error("Failed to fetch data");
        }

        const data = await response.json();

        const comparisonResponse = await localFetch(
            `${API_URL}/api/dates?exclude_edge_hours=${!excludeDateHours}&remove_outliers=${removeDateOutliers}`
        );
        if(!comparisonResponse.ok){
            throw new Error("Failed to fetch comparison data");
        }

        const comparisonData = await comparisonResponse.json()

        const fixedDateMax = await getFixedScaleMax("/api/dates");

        const parseDate=d3.timeParse("%Y-%m-%d");

        data.forEach(d => {
            d.date = parseDate(d.date);
            d.average_wait = +d.average_wait;
        });

        comparisonData.forEach(d => {
            d.date = parseDate(d.date);
            d.average_wait = +d.average_wait
    });

        const width = 1000;
        const height = 360;

        const margin = {
            top: 20,
            right: 30,
            bottom: 65,
            left: 65
        };


const dateChartContainer = d3.select("#date-chart");

dateChartContainer.selectAll("*").remove();
dateChartContainer.style("position", "relative");

const clickTooltip = dateChartContainer
    .append("div")
    .attr("class", "chart-tooltip");

const svg = dateChartContainer
    .append("svg")
    .attr("viewBox", "0 0 " + width + " " + height)
    .attr("width", "100%");


        const x = d3.scaleTime()
            .domain(d3.extent(data, d=> d.date))
            .range([margin.left, width - margin.right]);

        const y = d3.scaleLinear()
            .domain([0, fixedDateMax])
            .nice()
            .range([height - margin.bottom, margin.top]);
        
            svg.append("g")
        .attr("transform", "translate(0," + (height - margin.bottom) + ")")
        .call(d3.axisBottom(x).ticks(8));
        
        svg.append("g")
            .attr("transform", "translate(" + margin.left +",0)")
            .call(d3.axisLeft(y));

        const line=d3.line()
            .x(d => x(d.date))
            .y(d => y(d.average_wait));

        if (excludeDateHours){
            svg.append("path")
            .datum(comparisonData)
                .attr("fill", "none")
                .attr("stroke", "#ff5252")
                .attr("stroke-width", 3)
                .attr("stroke-opacity", 0.3)
                .attr("stroke-dasharray", "6,5")
                .attr("d", line);

            svg.append("text")
                .attr("x", width - margin.right)
                .attr("y", 15)
                .attr("text-anchor", "end")
                .attr("fill", "#bbbbbb")
                .style("font-size", "13px")
                .text("Solid: Excluding hours | Faded: Full night");
        }

        svg.append("path")
            .datum(data)
            .attr("fill", "none")
            .attr("stroke", "#ff5252")
            .attr("stroke-width", 3)
            .attr("d", line)

        let ignoreBrushEnd = false;
        const brush = d3.brushX()
            .extent([
                [margin.left, margin.top],
                [width - margin.right, height - margin.bottom]
            ])
.on("end", function(event){
    if (ignoreBrushEnd) return;

    if(event.selection){
                    const start = x.invert(event.selection[0]);
                    const end = x.invert(event.selection[1]);

                    selectedStartDate = d3.timeFormat("%Y-%m-%d")(start);
                    selectedEndDate = d3.timeFormat("%Y-%m-%d")(end);
                } else{
                    selectedStartDate = null;
                    selectedEndDate = null;
                }

                d3.select("#selected-date-range").text(
                    selectedStartDate
                    ? "Selected: " + selectedStartDate + 
                    " through " + selectedEndDate
                    : "Showing all dates"
                );

                loadAttractionChart();
                loadHourChart(selectedAttraction);
                loadHeatmap();
            });

        const brushLayer = svg.append("g")
            .attr("class", "date-brush")
            .call(brush);


        d3.select("#date-chart")
            .append("button")
            .text("Clear Date Range")
            .on("click", function() {
                brushLayer.call(brush.move, null);
                clickTooltip.style("display", "none");
            });


        d3.select("#date-chart")
            .append("p")
            .attr("id", "selected-date-range")
            .text(selectedStartDate
                ? "Selected: " + selectedStartDate + " through " + selectedEndDate : "Showing all dates"
            );

       
        svg.selectAll("circle")
            .data(data)
            .enter()
            .append("circle")
            .attr("cx", d => x(d.date))
            .attr("cy", d => y(d.average_wait))
            .attr("r", 5)
            .attr("fill", "#ff5252")
            .attr("stroke", d =>
                selectedStartDate === selectedEndDate &&
                selectedStartDate === d3.timeFormat("%Y-%m-%d")(d.date)
                    ? "white" : "none"
            )
            .attr("stroke-width", 2)
            .style("cursor", "pointer")
            .on("mouseover", function(){
                d3.select(this).attr("r", 8);
            })
            .on("mouseout", function(){
                d3.select(this).attr("r", 5);
            })
.on("click", function(event, d){
    event.stopPropagation();

    const date = d3.timeFormat("%Y-%m-%d")(d.date);

    ignoreBrushEnd = true;
    brushLayer.call(brush.move, null);
    ignoreBrushEnd = false;

    selectedStartDate = date;
    selectedEndDate = date;

    d3.select("#selected-date-range")
        .text("Selected: " + d3.timeFormat("%B %d, %Y")(d.date));

    svg.selectAll("circle")
        .attr("stroke", point =>
            d3.timeFormat("%Y-%m-%d")(point.date) === date
                ? "white" : "none"
        );

    loadAttractionChart();
    loadHourChart(selectedAttraction);
    loadHeatmap();

    const svgRect = svg.node().getBoundingClientRect();
    const viewBox = svg.node().viewBox.baseVal;

    const scaleX = svgRect.width / viewBox.width;
    const scaleY = svgRect.height / viewBox.height;

    const tooltipLeft = x(d.date) * scaleX;
    const tooltipTop = y(d.average_wait) * scaleY;

    clickTooltip
        .style("display", "block")
        .style("left", tooltipLeft + "px")
        .style("top", tooltipTop + "px")
        .html(
            "<strong>" + d3.timeFormat("%B %d, %Y")(d.date) + "</strong><br>" +
            "Average Wait: " + d.average_wait + " minutes"
        );
});


            svg.append("text")
                .attr("x", width /2)
                .attr("y", height - 12)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Date");

            svg.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -height / 2)
                .attr("y", 20)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Average Wait Time (minutes)");

            svg.selectAll(".tick text")
                .attr("fill", "white");

            svg.selectAll(".domain, .tick line")
                .attr("stroke", "#888888");
        
    } catch (error){
        console.error("Error loading date chart:", error);
        d3.select("#date-chart")
            .text("Unable to load wait-time data.");
        
    }
}

loadDateChart();




async function loadAttractionChart(){
    try{
        const params = new URLSearchParams();
        if(selectedStartDate && selectedEndDate){
            params.set("start_date", selectedStartDate);
            params.set("end_date", selectedEndDate);
        }

        params.set("exclude_edge_hours", String(excludeAttractionHours));
        params.set("remove_outliers", String(removeAttractionOutliers));
        let url = API_URL + "/api/attractions?" + params.toString();

        const response = await localFetch(url)

        if(!response.ok) {
            throw new Error("Failed to fetch attraction data");
        }

        const data = await response.json();

       const comparisonParams = new URLSearchParams(params);

       comparisonParams.set(
            "exclude_edge_hours",
            String(!excludeAttractionHours)
       );

       const comparisonResponse = await localFetch(
            API_URL + "/api/attractions?" + comparisonParams.toString()
       );

       if(!comparisonResponse.ok){
            throw new Error("Failed to fetch comparison data");
       }

       const comparisonData = await comparisonResponse.json();

       const fixedAttractionMax = await getFixedScaleMax(
            "/api/attractions",
            params
       );
        


        d3.select("#attraction-chart").selectAll("*").remove();

        if(data.length === 0){
            d3.select("#attraction-chart")
                .text("No attractions found for this date range.");
            return;
        }

        const width = 1100;
        const height = 650;

        const margin = {
            top: 20,
            right: 40,
            bottom: 65,
            left: 350
        };

        const svg = d3.select("#attraction-chart")
            .append("svg")
            .attr("viewBox", "0 0 " + width + " " + height)
            .attr("width", "100%");
    

        const x = d3.scaleLinear()
            .domain([0, fixedAttractionMax])
            .nice()
            .range([margin.left, width - margin.right]);

        const y = d3.scaleBand()
            .domain(data.map(d => d.attraction))
            .range([margin.top, height - margin.bottom])
            .padding(0.2)

        svg.append("g")
            .attr("transform", "translate(0," + (height - margin.bottom) + ")")
            .call(d3.axisBottom(x));

        svg.append("g")
            .attr("transform", "translate(" + margin.left + ",0)")
            .call(d3.axisLeft(y));
        
        if (excludeAttractionHours){
            const includedWaits = new Map(
                comparisonData.map(d => [
                    d.attraction,
                    +d.average_wait
                ])
            );

        svg.selectAll(".included-bar")
            .data(data.filter(d => includedWaits.has(d.attraction)))
            .enter()
            .append("rect")
            .attr("class", "included-bar")
            .attr("x", d => x(Math.min(
                +d.average_wait,
                includedWaits.get(d.attraction)
            )))
            .attr("y", d => y(d.attraction))
            .attr("width", d => Math.abs(x(+d.average_wait) -x(includedWaits.get(d.attraction))
        ))
            .attr("height", y.bandwidth())
            .attr("fill", d=> +d.average_wait > includedWaits.get(d.attraction) ? "#ff9999" : "#8b3030")
            .style("pointer-events", "none");

        svg.append("text")
            .attr("x", width - margin.right)
            .attr("y", 15)
            .attr("text-anchor", "end")
            .attr("fill", "#bbbbbb")
            .style("font-size", "13px")
            .text("Bright: Excluding hours | Dark: Full night");
        }
        
        svg.selectAll(".bar")
            .data(data)
            .enter()
            .append("rect")
            .attr("class", "bar")
            .style("cursor", "pointer")
            .attr("x", margin.left)
            .attr("y", d => y(d.attraction))
            .attr("width", d => x(d.average_wait) - margin.left)
            .attr("height", y.bandwidth())
            .attr("fill", "#ff5252")
            .attr("fill-opacity", 1)
            .attr("stroke", d =>
                d.attraction === selectedAttraction ? "white" : "none"
            )
            .attr("stroke-width", 3)
            .on("mouseover", function(){
                d3.select(this).attr("fill", "#ff9999");
            })
            .on("mouseout", function(){
                d3.select(this).attr("fill", "#ff5252");
            })
            .on("click", function(event, d){
                if(selectedAttraction === d.attraction){
                    selectedAttraction = null;
                } else {
                    selectedAttraction = d.attraction;
                }

                d3.selectAll("#attraction-chart .bar")
                    .attr("stroke", bar =>
                        bar.attraction === selectedAttraction ? "white" : "none"
                    )
                    .attr("stroke-width", 3);

                loadHourChart(selectedAttraction);
            })
            .append("title")
            .text(d => d.attraction + ": " + d.average_wait + "minutes");
            if(excludeAttractionHours){
                svg.selectAll(".included-bar").raise();
            }
            svg.selectAll(".attraction-value-label")
                .data(data)
                .enter()
                .append("text")
                .attr("class","attraction-value-label")
                .attr("x", d=> x(+d.average_wait) + 8)
                .attr("y", d => y(d.attraction) + y.bandwidth() / 2)
                .attr("dominant-baseline", "middle")
                .attr("fill", "white")
                .style("font-size", "13px")
                .style("pointer-events", "none")
                .text(d => (+d.average_wait).toFixed(1))

            svg.append("text")
                .attr("x", (margin.left + width - margin.right) / 2)
                .attr("y", height - 10)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Average Wait Time (minutes)");

            svg.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -(margin.top + height - margin.bottom) / 2)
                .attr("y", 20)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Attraction");

            svg.selectAll(".tick text")
                .attr("fill", "white")
                .style("font-size", "13px");
            
                svg.selectAll(".domain, .tick line")
                    .attr("stroke", "#888888");



        } catch (error) {
            console.error("Error loading attraction chart:", error);

            d3.select("#attraction-chart")
                .text("Unable to load attraction data.");
        }
    
}

loadAttractionChart();

async function loadHourChart(attraction = null){
    try{
        let url = API_URL + "/api/hours";

        const params = new URLSearchParams();

        if (attraction) {
            params.set("attraction", attraction);
        }

        if(selectedStartDate && selectedEndDate){
            params.set("start_date", selectedStartDate);
            params.set("end_date", selectedEndDate);
        }

        params.set("exclude_edge_hours", String(excludeHourlyHours));
        params.set("remove_outliers", String(removeHourlyOutliers));

        if (params.toString()){
            url += "?" + params.toString();
        }

        const response = await localFetch(url);

        if (!response.ok){
            throw new Error("Failed to fetch hourly data");
        }

        const data = await response.json();

        const fixedHourlyMax = await getFixedScaleMax(
            "/api/hours",
            params
        )

        data.forEach(d => {
            d.hour = +d.hour;
            d.average_wait = +d.average_wait;

            if(d.hour === 18){
                d.hour = 18.5;
            }
        });

        d3.select("#hour-chart").selectAll("*").remove();

        if(data.length === 0){
            d3.select("#hour-chart").text("No hourly data available.");
            return;
        }

        const width = 1000;
        const height = 380;

        const margin = {
            top: 25,
            right: 40,
            bottom: 70,
            left: 65
        };

        const svg = d3.select("#hour-chart")
            .append("svg")
            .attr("viewBox", "0 0 " + width + " " + height)
            .attr("width", "100%");

        const x = d3.scaleLinear()
            .domain(excludeHourlyHours ? [19, 25] : [18.5, 26])
            .range([margin.left, width - margin.right]);

        const y = d3.scaleLinear()
            .domain([0, fixedHourlyMax])
            .nice()
            .range([height - margin.bottom, margin.top]);
        
            function formatHour(hour){
                if(hour === 18.5){
                    return "6:30 PM";
                }
                if(hour === 19 && excludeHourlyHours){
                    return "7:30 PM";
                }
                const actualHour = hour % 24;
                const displayHour = actualHour % 12 || 12;
                const period = actualHour < 12 ? "AM" : "PM";

                return displayHour + " " + period;
            }

            svg.append("g")
                .attr("transform", "translate(0," + (height - margin.bottom) + ")")
                .call(
                    d3.axisBottom(x)
                        .tickValues(
                            excludeHourlyHours
                            ? [19, 20, 21, 22, 23, 24, 25]
                            : [18.5, 19, 20, 21, 22, 23, 24, 25, 26])
                        .tickFormat(formatHour)
                );
            
            svg.append("g")
                .attr("transform", "translate(" + margin.left + ",0)")
                .call(d3.axisLeft(y));

            const allHours = [18.5, 19, 20, 21, 22, 23, 24, 25, 26];

            const lineData = allHours.map(hour => {
                const record = data.find(d => d.hour === hour);

                return record || {
                    hour: hour,
                    average_wait: null
                };
            });
            const line = d3.line()
            .defined(d => d.average_wait !== null)
                .x(d => x(d.hour))
                .y(d => y(d.average_wait));

            svg.append("path")
                .datum(data)
                .attr("fill", "none")
                .attr("stroke", "#ff5252")
                .attr("stroke-width", 3)
                .attr("d", line);
            
            svg.selectAll("circle")
                .data(data)
                .enter()
                .append("circle")
                .attr("cx", d => x(d.hour))
                .attr("cy", d => y(d.average_wait))
                .attr("r", 5)
                .attr("fill", "#ff5252")
                .on("mouseover", function(){
                    d3.select(this)
                        .attr("r", 8)
                        .attr("fill", "#ff9999")
                })
                .on("mouseout", function(){
                    d3.select(this)
                        .attr("r", 5)
                        .attr("fill", "#ff5252");
                })
                .append("title")
                .text(d =>
                    formatHour(d.hour) + ": " + d.average_wait + " minutes"
                );

                svg.selectAll(".attraction-value-label") 
                    .data(data) 
                    .enter() 
                    .append("text") 
                    .attr("class","hour-value-label") 
                    .attr("x", d=> x(+d.hour)) 
                    .attr("y", d => y(d.average_wait) -13 ) 
                    .attr("text-anchor", "middle") 
                    .attr("fill", "white") 
                    .style("font-size", "13px") 
                    .style("pointer-events", "none") 
                    .text(d => (+d.average_wait).toFixed(1));

            svg.append("text")
                .attr("x", width / 2)
                .attr("y", height - 12)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Time of Day")

            svg.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -height / 2)
                .attr("y", 20)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Average Wait Time (minutes)");

            svg.selectAll(".tick text")
                .attr("fill", "white");

            svg.selectAll(".domain, .tick line")
                .attr("stroke", "#888888");

            } catch (error) {
                console.error("Error loading hourly chart:", error);

                d3.select("#hour-chart")
                    .text("Unable to load hourly wait-time data.");
            }
    }

loadHourChart();


document.getElementById("exclude-attraction-hours").addEventListener("change", function(){
    excludeAttractionHours = this.checked;
    loadAttractionChart();
    loadHeatmap();
});

document.getElementById("exclude-hourly-hours").addEventListener("change", function(){
    excludeHourlyHours = this.checked;
    loadHourChart(selectedAttraction)
});


document.getElementById("exclude-date-hours").addEventListener("change", function(){
    excludeDateHours = this.checked;
    loadDateChart();
});





document.getElementById("remove-date-outliers").addEventListener("change", function(){
    removeDateOutliers = this.checked;
    loadDateChart();
});

document.getElementById("remove-attraction-outliers").addEventListener("change", function(){
    removeAttractionOutliers = this.checked;
    loadAttractionChart();
    loadHeatmap();
});

document.getElementById("remove-hourly-outliers").addEventListener("change", function(){
    removeHourlyOutliers = this.checked;
    loadHourChart(selectedAttraction);
});

async function loadHeatmap(){
    const container = d3.select("#heatmap-chart");
    

    try{
        const params = new URLSearchParams();

        if (selectedStartDate && selectedEndDate){
            params.set("start_date", selectedStartDate);
            params.set("end_date", selectedEndDate);
        }

        params.set(
            "exclude_edge_hours",
            String(document.getElementById("exclude-heatmap-hours").checked)
        );

        params.set(
            "remove_outliers",
            String(document.getElementById("remove-heatmap-outliers").checked)
        );

        const response = await localFetch(
            API_URL + "/api/heatmap?" + params.toString()
        );

        if(!response.ok){
            throw new Error("Failed to fetch heatmap data");
        }

        const data = await response.json();
        container.selectAll("*").remove();

        if(data.length === 0){
            container.text("No heatmap data available.");
            return;
        }

        container.append("p")
            .style("font-size", "13px")
            .style("color", "#bbbbbb")
            .text(
                (params.get("exclude_edge_hours") === "true"
            ? "First/last hour excluded"
        : "All hours included") +
        " | " +
        (params.get("remove_outliers") === "true"
                ? "Outliers removed"
                : "Outliers included")
            );

        const sortParams = new URLSearchParams();

        if(selectedStartDate && selectedEndDate){
            sortParams.set("start_date", selectedStartDate);
            sortParams.set("end_date", selectedEndDate);
        }

        sortParams.set("exclude_edge_hours", String(excludeAttractionHours));
        sortParams.set("remove_outliers", String(removeAttractionOutliers));
        
        const sortResponse = await localFetch(
            API_URL + "/api/attractions?" + sortParams.toString()
        );

        if(!sortResponse.ok){
            throw new Error("Failed to load attraction order");
        }

        const sortedData = await sortResponse.json();
        const availableAttractioins = new Set(
            data.map(d => d.attraction)
        );

        const attractions = sortedData 
            .map(d => d.attraction)
            .filter(name => availableAttractioins.has(name));

        const excludeHeatmapHours = 
            params.get("exclude_edge_hours") === "true";

        const hours = excludeHeatmapHours
            ? [19, 20, 21, 22, 23, 24, 25]
            : [18.5, 19, 20, 21, 22, 23, 24, 25, 26];

        const width = 1150;
        const height = 690;

        const margin = {
            top: 35,
            right: 40,
            bottom: 115,
            left: 370
        };

        const svg = container.append("svg")
            .attr("viewBox", `0 0 ${width} ${height}`)
            .attr("width", "100%");

        const x = d3.scaleBand()
            .domain(hours)
            .range([margin.left, width - margin.right])
            .padding(0.06);

        const y = d3.scaleBand()
            .domain(attractions)
            .range([margin.top, height - margin.bottom])
            .padding(0.08);

        const color = d3.scaleLinear()
            .domain([0, 60, 120])
            .range(["#302121", "#a72f2f", "#ff5252"])
            .clamp(true);

        function formatHour(hour) {
            if(hour === 18.5) return "6:30PM";
        
        if(hour === 19 && excludeHeatmapHours){
            return "7:30 PM";
        }

        const actual = hour % 24;
        const display = actual % 12 || 12;
        const period = actual < 12 ? "AM" : "PM";
        return display + " " + period;
    }

    const records = new Map(
        data.map(d => [
            d.attraction + "|" + Number(d.hour),
            d
        ])
    );

    const cells = attractions.flatMap(attraction =>
        hours.map(hour => {
            const record = records.get(attraction + "|" + hour);

            return{
                attraction,
                hour,
                average_wait: record ? Number(record.average_wait) : null, observations: record ? Number(record.observations) : 0

            };
        })
    );

    svg.selectAll(".heatmap-cell")
        .data(cells)
        .enter()
        .append("rect")
        .attr("class", "heatmap-cell")
        .attr("x", d => x(d.hour))
        .attr("y", d => y(d.attraction))
        .attr("width", x.bandwidth())
        .attr("height", y.bandwidth())
        .attr("rx", 3)
        .attr("fill", d =>
            d.average_wait === null ? "#292929" : color(d.average_wait)
        )
        .append("title")
        .text(d => d.attraction + "\n" + formatHour(d.hour) + "\n" + (d.average_wait === null ? "No observations" : "Average: " + d.average_wait.toFixed(1) + " minutes\nObservations: " + d.observations)
    );

svg.append("g")
    .attr(
        "transform", `translate(0, ${height - margin.bottom})`
    )
    .call(
        d3.axisBottom(x)
            .tickSize(0)
            .tickFormat(formatHour)
    );
svg.append("g")
    .attr(
        "transform",
        `translate(${margin.left},0)`

    )
    .call(d3.axisLeft(y).tickSize(0));

svg.selectAll(".tick text")
    .attr("fill", "white")
    .style("font-size", "14px")

svg.selectAll(".domain")
    .remove();


            svg.append("text")
                .attr("x", (margin.left + width - margin.right) / 2)
                .attr("y", height - margin.bottom + 27)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Time of Day");

            svg.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -(margin.top + height - margin.bottom) / 2)
                .attr("y", 20)
                .attr("text-anchor", "middle")
                .attr("fill", "white")
                .text("Attraction");



const gradient = svg.append("defs")
    .append("linearGradient")
    .attr("id", "heatmap-gradient");

    [
        ["0%", "#302121"],
        ["50%","#a72f2f"],
        ["100%","#ff5252"]
    ].forEach(([offset, colorValue]) => {
        gradient.append("stop")
            .attr("offset", offset)
            .attr("stop-color", colorValue)

    });

    svg.append("text")
        .attr("x", margin.left)
        .attr("y", height - 70)
        .attr("fill", "white")
        .text("Average Wait Time (minutes)");

    svg.append("rect")
        .attr("x", margin.left)
        .attr("y", height - 55)
        .attr("width", 300)
        .attr("height", 14)
        .attr("fill", "url(#heatmap-gradient)");

    [0, 60, 120].forEach((value, index) => {
        svg.append("text")
            .attr("x", margin.left + index * 150)
            .attr("y", height - 23)
            .attr("text-anchor", "middle")
            .attr("fill", "white")
            .style("font-size", "13px")
            .text(value);
                    
    });

} catch (error) {
    console.error("Error loading heatmap:", error);
    container.text("Unable to load heatmap data.");
}
}
loadHeatmap();
    
    
document.getElementById("exclude-heatmap-hours")
    .addEventListener("change", loadHeatmap);
document.getElementById("remove-heatmap-outliers")
    .addEventListener("change", loadHeatmap);    
    
    