@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

set "APP_EXE=app\CalismaOrtami.exe"
set "RELEASE_EXE=src-tauri\target\release\_tauri_tmp.exe"

echo ========================================================
echo   Çalışma Alanı — Masaüstü Uygulaması Güncelleme Aracı
echo ========================================================
echo.

:check_running
tasklist /FI "IMAGENAME eq CalismaOrtami.exe" /NH 2>nul | find /I "CalismaOrtami.exe" >nul
if not errorlevel 1 (
    echo [UYARI] CalismaOrtami.exe şu anda çalışıyor.
    echo Dosya kilidi hatasını önlemek için lütfen önce "Çalışma Alanı" penceresini kapatın.
    echo.
    set "USER_CHOICE="
    set /p "USER_CHOICE=Kapattıktan sonra devam etmek için Enter'a basın (İptal için Q yazın): "
    if /I "!USER_CHOICE!"=="Q" goto :cancelled
    echo.
    goto :check_running
)

echo [1/4] TypeScript kontrolü çalıştırılıyor (npx tsc --noEmit)...
call npx tsc --noEmit
if errorlevel 1 (
    echo.
    echo [HATA] TypeScript kontrolü başarısız oldu.
    echo Mevcut çalışan "%APP_EXE%" dosyasına dokunulmadı.
    echo.
    pause
    exit /b 1
)
echo [OK] TypeScript kontrolü hatasız tamamlandı.
echo.

echo [2/4] Masaüstü release derlemesi başlatılıyor (npx tauri build --no-bundle)...
call npx tauri build --no-bundle
if errorlevel 1 (
    echo.
    echo [HATA] Tauri release derlemesi başarısız oldu.
    echo Mevcut çalışan "%APP_EXE%" dosyasına dokunulmadı.
    echo.
    pause
    exit /b 1
)

if not exist "%RELEASE_EXE%" (
    echo.
    echo [HATA] Derlenen dosya bulunamadı: "%RELEASE_EXE%"
    echo Mevcut çalışan "%APP_EXE%" dosyasına dokunulmadı.
    echo.
    pause
    exit /b 1
)
echo [OK] Derleme başarıyla tamamlandı.
echo.

:check_running_before_copy
tasklist /FI "IMAGENAME eq CalismaOrtami.exe" /NH 2>nul | find /I "CalismaOrtami.exe" >nul
if not errorlevel 1 (
    echo [UYARI] Derleme sırasında CalismaOrtami.exe tekrar açılmış görünüyor.
    echo Yeni sürümü kopyalayabilmek için lütfen uygulamayı kapatın.
    echo.
    set "USER_CHOICE="
    set /p "USER_CHOICE=Kapattıktan sonra devam etmek için Enter'a basın (İptal için Q yazın): "
    if /I "!USER_CHOICE!"=="Q" goto :cancelled
    echo.
    goto :check_running_before_copy
)

echo [3/4] Yeni uygulama dosyası kopyalanıyor...
if not exist "app" mkdir "app"
copy /Y "%RELEASE_EXE%" "%APP_EXE%" >nul
if errorlevel 1 (
    echo.
    echo [HATA] "%APP_EXE%" üzerine kopyalanamadı. Uygulamanın kapalı olduğundan emin olun.
    echo.
    pause
    exit /b 1
)
echo [OK] Güncel dosya kaydedildi: "%CD%\%APP_EXE%"
echo.

echo [4/4] Masaüstü kısayolu kontrol ediliyor...
set "PROJECT_ROOT=%CD%"
powershell -NoProfile -Command "$desktop = [Environment]::GetFolderPath('Desktop'); $name = ([char]0x00C7) + 'al' + ([char]0x0131) + ([char]0x015F) + 'ma Alan' + ([char]0x0131) + '.lnk'; $lnkPath = Join-Path $desktop $name; if (-not (Test-Path -LiteralPath $lnkPath)) { $root = $env:PROJECT_ROOT; $exe = Join-Path $root 'app\CalismaOrtami.exe'; $workDir = Join-Path $root 'app'; $ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut($lnkPath); $sc.TargetPath = $exe; $sc.WorkingDirectory = $workDir; $sc.IconLocation = ($exe + ',0'); $sc.Description = ([char]0x00C7) + 'al' + ([char]0x0131) + ([char]0x015F) + 'ma Alan' + ([char]0x0131); $sc.Save(); Write-Output 'CREATED' } else { Write-Output 'EXISTS' }" > "%TEMP%\calisma_alani_lnk_status.tmp" 2>nul

set "LNK_STATUS="
if exist "%TEMP%\calisma_alani_lnk_status.tmp" (
    set /p LNK_STATUS=<"%TEMP%\calisma_alani_lnk_status.tmp"
    del /f /q "%TEMP%\calisma_alani_lnk_status.tmp" >nul 2>nul
)

if /I "!LNK_STATUS!"=="CREATED" (
    echo [OK] Masaüstü kısayolu eksikti, otomatik olarak yeniden oluşturuldu.
) else if /I "!LNK_STATUS!"=="EXISTS" (
    echo [OK] Masaüstü kısayolu mevcut.
) else (
    echo [UYARI] Masaüstü kısayolu doğrulanamadı, ancak "%APP_EXE%" başarıyla güncellendi.
)

echo.
echo ========================================================
echo   Güncelleme tamamlandı! Uygulamayı Masaüstü kısayolundan
echo   veya "%APP_EXE%" üzerinden başlatabilirsiniz.
echo ========================================================
echo.
pause
exit /b 0

:cancelled
echo.
echo [İPTAL] Güncelleme kullanıcı tarafından iptal edildi.
echo Mevcut "%APP_EXE%" dosyasına dokunulmadı.
echo.
pause
exit /b 1
