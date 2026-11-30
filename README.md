HALLOWEEN HORROR NIGHTS WAIT TIME DASHBOARD

REQUIREMENTS:
python 3.10+
internet connection for D3.js

SETUP AND RUN:
open a terminal in the main project folder and install dependencies:
    python -m pip install fastapi uvicorn pandas
start the backend:
    python -m uvicorn backend.main:app --reload --port 8000
open a second terminal in the main project folder and start the frontend:
    python -m http.server 5173 --directory frontend
open http://127.0.0.1:5173 in your browser

FEATURES:
Average wait times by date, attraction, and hour
drag across dates to filter attraction averages
click an attraction to filter hourly wait times
clear selections to restore original views

DATA:
The data folder contains ride_waits_rows.csv and rides_rows.csv. The backend loads and joins these files
Application runs locally on ports 8000 and 5173. No environment variables or API keys needed