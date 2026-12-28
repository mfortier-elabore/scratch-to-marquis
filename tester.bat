@echo off
rem Glisser un fichier .sb3 sur ce fichier : il est traduit, puis lance en pygame.
setlocal
if "%~1"=="" (
  echo Glisse un projet .sb3 sur tester.bat
  pause
  exit /b 1
)
python "%~dp0traducteur\traduire.py" "%~1" "%~dp1a-copier-sur-le-pi" --jouer
if errorlevel 1 pause
