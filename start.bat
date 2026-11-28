@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  ==========================================
echo    혀니크라프트 (HyuniCraft) 서버 켜는 중...
echo  ==========================================
echo.
echo  [PC에서]     http://localhost:8080
echo  [태블릿에서] 같은 와이파이에서 아래 주소 중 하나로 접속하세요:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=*" %%b in ("%%a") do echo                http://%%b:8080
echo.
echo  이 창을 닫으면 게임 서버가 꺼져요.
echo.
python -m http.server 8080 --bind 0.0.0.0
pause
