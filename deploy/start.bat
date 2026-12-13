@echo off
REM ──────────────────────────────────────────────
REM CBT-V2 Deployment Launcher (Windows)
REM Double-click this file to start the application.
REM Requires Docker Desktop for Windows to be installed.
REM ──────────────────────────────────────────────

echo ========================================
echo   CBT-V2 Deployment Launcher
echo ========================================
echo.

REM Check if we're in the deploy directory
if not exist "docker-compose.yml" (
    echo ERROR: docker-compose.yml not found!
    echo Please run this file from the deploy/ directory.
    pause
    exit /b 1
)

REM Check if Docker is installed
docker --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo ========================================
    echo   DOCKER NOT FOUND
    echo ========================================
    echo.
    echo Docker Desktop for Windows is required to run CBT-V2.
    echo.
    echo Please install it from: https://www.docker.com/products/docker-desktop/
    echo.
    echo After installation, restart your computer and run this file again.
    echo.
    pause
    exit /b 1
)

echo [OK] Docker is installed: %DOCKER_VERSION%
echo.

REM Check if .env exists
if not exist ".env" (
    echo [SETUP] Creating .env from template...
    copy /Y ".env.example" ".env" >nul
    echo.
    echo IMPORTANT: Edit .env and change the JWT_SECRETE value!
    echo.
    REM Check if this is being run on a server (not localhost)
    for /f "tokens=*" %%i in ('hostname') do set HOSTNAME=%%i
    echo NOTE: If students will connect from other computers, edit .env and add
    echo       your server IP to ALLOWED_ORIGINS, e.g.:
    echo       ALLOWED_ORIGINS=http://192.168.1.100,http://localhost
    echo.
    pause
)

REM Check if frontend is built
if not exist "..\ui\dist\index.html" (
    echo [SETUP] Frontend not built yet...
    echo This may take a few minutes on first run.
    echo.
    
    REM Try to build the frontend
    cd ..\ui
    if not exist "node_modules" (
        echo Installing frontend dependencies...
        call npm install
    )
    echo Building frontend...
    call npm run build
    cd ..\deploy
    
    if errorlevel 1 (
        echo.
        echo ERROR: Frontend build failed!
        echo Please check the errors above and try again.
        pause
        exit /b 1
    )
    echo [OK] Frontend built successfully.
    echo.
)

echo ========================================
echo   Starting CBT-V2...
echo ========================================
echo.
echo This will start:
echo   - MongoDB (database with persistent storage)
echo   - Backend API server (Node.js/Express)
echo   - Nginx (serves the React frontend)
echo.
echo The application will be available at:
echo   http://localhost
echo.

REM Start Docker Compose
docker compose up -d

if errorlevel 1 (
    echo.
    echo ERROR: Failed to start services!
    echo Run 'docker compose logs' to see details.
    pause
    exit /b 1
)

echo.
echo ========================================
echo   CBT-V2 is starting up...
echo ========================================
echo.
echo Please wait 30-60 seconds for MongoDB to initialize.
echo Then open http://localhost in your browser.
echo.
echo To view logs: docker compose logs -f
echo To stop:       docker compose down
echo.

REM Open browser automatically
timeout /t 15 /nobreak >nul
start "" "http://localhost"

echo.
pause
