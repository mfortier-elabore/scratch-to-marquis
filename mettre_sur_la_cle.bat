@echo off
rem Met les jeux de a-copier-sur-le-pi sur la cle USB du RetroPie, et enleve les
rem anciens lancer.sh qui faisaient apparaitre chaque jeu en double dans le menu.
setlocal
set "CLE="
for %%L in (D E F G H I J K) do if not defined CLE if exist "%%L:\retropie\roms\ports\" set "CLE=%%L:\retropie\roms\ports"
if not defined CLE (
  echo Cle RetroPie introuvable. Branche-la, puis recommence.
  pause
  exit /b 1
)
echo Cle : %CLE%
xcopy "%~dp0a-copier-sur-le-pi" "%CLE%" /E /I /Y /Q
if errorlevel 1 (
  echo La copie a echoue.
  pause
  exit /b 1
)
pushd "%CLE%"
for /d %%J in (*) do call :nettoyer "%%J"
popd
echo Termine. Ejecte la cle, puis branche-la dans le Pi.
pause
exit /b

:nettoyer
if not exist "%~1\marquis.py" exit /b
if not exist "%~1\lancer" exit /b
if exist "%~1\lancer.sh" del /f "%~1\lancer.sh"
exit /b
