@echo off
rem Double-clic : joue le Pong d'exemple. Ou glisser un fichier .sb3 dessus.
rem Tout le travail est dans tester.py ; ici, on trouve seulement Python.
setlocal
set "PY="
rem L'alias du Microsoft Store repond a "python" sans etre Python : on essaie vraiment.
call :essayer python
if not defined PY call :essayer py -3
if not defined PY goto sans_python

if "%~1"=="" (
  %PY% "%~dp0tester.py"
) else (
  %PY% "%~dp0tester.py" "%~1"
)
if %errorlevel% equ 0 exit /b 0
echo.
pause
exit /b 1

:sans_python
echo ERREUR : Python 3.8 ou plus recent est introuvable sur ce PC.
echo.
echo Installe-le depuis https://www.python.org/downloads/
echo et coche "Add python.exe to PATH", puis relance tester.bat.
echo.
pause
exit /b 1

:essayer
%* -c "import sys; sys.exit(sys.version_info < (3, 8))" >nul 2>nul
if %errorlevel% equ 0 set "PY=%*"
exit /b 0
