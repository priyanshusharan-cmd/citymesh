@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
 echo Build not found. Run npm ci and npm run build in this directory first.
 pause
 exit /b 1
)
start "" "%~dp0dist\index.html"
