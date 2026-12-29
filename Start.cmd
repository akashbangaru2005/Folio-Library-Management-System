@echo off
setlocal
cd /d "%~dp0"
where javac >nul 2>nul || (echo Install JDK 17 or 21 and add its bin folder to PATH. & pause & exit /b 1)
if not exist target\local mkdir target\local
javac -encoding UTF-8 -parameters --release 17 -cp "runtime/*" -d target/local src/main/java/folio/Folio.java src/main/java/folio/Library.java
if errorlevel 1 (pause & exit /b 1)
if not defined PORT set PORT=8080
echo Once Folio has started, open http://localhost:%PORT%
java -cp "target/local;src/main/resources;runtime/*" folio.Folio
if errorlevel 1 pause
