@echo off
setlocal
pushd "%~dp0" || goto :missing
if not exist "package.json" goto :missing
if not exist "package-lock.json" goto :missing
if not exist "server.js" goto :missing
if not exist "iniciar-web.js" goto :missing
where node >nul 2>nul || (echo Instala Node.js 22.13 o superior antes de continuar. & pause & exit /b 1)
if not exist .env (
  copy ".env.example" ".env" >nul || goto :missing
)
node -e "require('qrcode'); require('pdf-lib')" >nul 2>nul
if errorlevel 1 (
  echo Instalando dependencias por primera vez...
  call npm ci --no-audit --no-fund
  if errorlevel 1 (echo No fue posible instalar las dependencias. & pause & exit /b 1)
)
echo.
echo Regala Arte se abrira automaticamente en tu navegador.
echo.
node --env-file-if-exists=.env "%~dp0iniciar-web.js"
if errorlevel 1 pause
popd
exit /b

:missing
echo No se encontraron todos los archivos del proyecto.
echo Abre este archivo desde la carpeta completa Musicala-Regala-Arte.
echo Si esta dentro de un ZIP, extrae primero todos sus archivos.
pause
exit /b 1
