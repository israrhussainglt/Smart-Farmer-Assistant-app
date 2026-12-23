@echo off
REM Double-click this file to start AgroDoc. One server runs the API and the website.
cd /d "%~dp0"

echo Starting AgroDoc...
start "AgroDoc Server" cmd /k python backend/main.py

echo Waiting for the AI model to load (about 10-25 seconds)...
:wait
timeout /t 3 /nobreak >nul
curl -s http://127.0.0.1:5000/health >nul 2>&1 || goto wait

start "" http://localhost:5000
echo.
echo AgroDoc is running at http://localhost:5000
echo To stop it, close the "AgroDoc Server" window.
echo (The old Streamlit screen still works: python -m streamlit run frontend/app.py)
timeout /t 5 >nul
