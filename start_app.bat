@echo off
REM Double-click this file to start AgroDoc (backend + frontend).
cd /d "%~dp0"

echo Starting AgroDoc backend...
start "AgroDoc Backend" cmd /k python backend/main.py

echo Waiting for the backend to load the AI model...
:wait
timeout /t 3 /nobreak >nul
curl -s http://127.0.0.1:5000/health >nul 2>&1 || goto wait

echo Starting AgroDoc frontend...
start "AgroDoc Frontend" cmd /k python -m streamlit run frontend/app.py

echo.
echo AgroDoc is starting. Your browser will open at http://localhost:8501
echo To stop it, close the "AgroDoc Backend" and "AgroDoc Frontend" windows.
timeout /t 5 >nul
