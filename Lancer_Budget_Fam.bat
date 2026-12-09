@echo off
title BudgetFam - Gestion de Budget Premium
echo ======================================================================
echo                 Lancement de l'Application BudgetFam
echo ======================================================================
echo.
echo [*] Verification de l'environnement Python...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERREUR] Python n'est pas detecte sur votre systeme.
    echo Veuillez installer Python (version 3 ou superieure) et cocher 
    echo l'option "Add Python to PATH" lors de l'installation.
    echo Telechargement : https://www.python.org/downloads/
    echo.
    pause
    exit /b
)

echo [+] Python est disponible.
echo [*] Verification des dependances locales et demarrage du serveur...
echo.
echo ----------------------------------------------------------------------
echo  CONSIGNE : Laissez cette console ouverte pendant l'utilisation.
echo  Pour arreter l'application, fermez simplement cette fenetre
echo  ou appuyez sur Ctrl+C dans la console.
echo ----------------------------------------------------------------------
echo.

python app.py
if %errorlevel% neq 0 (
    echo.
    echo [!] Le serveur s'est arrete avec une erreur.
    pause
)
