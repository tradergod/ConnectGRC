package com.connectgrc.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "ConnectGrcNative")
public class ConnectGrcNativePlugin extends Plugin {

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        try {
            PackageInfo info = getContext()
                .getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.1");
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            ret.put("versionCode", code);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to read installed version", e);
        }
    }

    @PluginMethod
    public void checkWatchApps(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("healthConnectInstalled", isPackageInstalled("com.google.android.apps.healthdata") || Build.VERSION.SDK_INT >= 34);
        ret.put("garminInstalled", isPackageInstalled("com.garmin.android.apps.connectmobile"));
        ret.put("samsungHealthInstalled", isPackageInstalled("com.sec.android.app.shealth"));
        ret.put("galaxyWearableInstalled", isPackageInstalled("com.samsung.android.app.watchmanager"));
        ret.put("stravaInstalled", isPackageInstalled("com.strava"));
        call.resolve(ret);
    }

    @PluginMethod
    public void readHealthConnectWorkouts(PluginCall call) {
        int days = call.getInt("days", 30);
        HealthConnectHelper.INSTANCE.readRecentWorkouts(
            getContext(),
            days,
            () -> {
                if (getActivity() != null) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            Intent permIntent = HealthConnectHelper.INSTANCE.createPermissionIntent(getContext());
                            getActivity().startActivity(permIntent);
                        } catch (Exception e) {
                            openHealthConnectFallback();
                        }
                    });
                }
                return kotlin.Unit.INSTANCE;
            },
            result -> {
                call.resolve(result);
                return kotlin.Unit.INSTANCE;
            }
        );
    }

    @PluginMethod
    public void openCompanionApp(PluginCall call) {
        String packageName = call.getString("packageName", "");
        JSObject ret = new JSObject();
        if (packageName == null || packageName.isEmpty()) {
            ret.put("opened", false);
            call.resolve(ret);
            return;
        }
        try {
            Intent launchIntent = getContext().getPackageManager().getLaunchIntentForPackage(packageName);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(launchIntent);
                ret.put("opened", true);
            } else {
                ret.put("opened", false);
            }
            call.resolve(ret);
        } catch (Exception e) {
            ret.put("opened", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openHealthConnectSettings(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("opened", openHealthConnectFallback());
        call.resolve(ret);
    }

    private boolean openHealthConnectFallback() {
        try {
            Intent intent = new Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            return true;
        } catch (Exception e) {
            try {
                Intent fallback = getContext()
                    .getPackageManager()
                    .getLaunchIntentForPackage("com.google.android.apps.healthdata");
                if (fallback != null) {
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(fallback);
                    return true;
                }
            } catch (Exception ignored) {
            }
        }
        return false;
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String downloadUrl = call.getString("url");
        String fileName = call.getString("fileName", "ConnectGRC-update.apk");
        if (downloadUrl == null || downloadUrl.isEmpty()) {
            call.reject("APK download URL is required");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(permIntent);
                JSObject ret = new JSObject();
                ret.put("started", false);
                ret.put("message", "앱 설치 권한을 허용한 뒤 다시 업데이트 버튼을 눌러주세요.");
                call.resolve(ret);
                return;
            }
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir != null && !dir.exists()) {
                    dir.mkdirs();
                }
                File outFile = new File(dir, fileName);

                String currentUrl = downloadUrl;
                for (int hop = 0; hop < 5; hop++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("User-Agent", "ConnectGRC-Android-Updater");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(45000);
                    conn.connect();

                    int status = conn.getResponseCode();
                    if (status >= 300 && status < 400) {
                        String redirect = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (redirect == null || redirect.isEmpty()) {
                            throw new Exception("Redirect location missing");
                        }
                        currentUrl = redirect;
                        continue;
                    }
                    if (status != HttpURLConnection.HTTP_OK) {
                        throw new Exception("HTTP " + status);
                    }
                    break;
                }

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    byte[] buf = new byte[16384];
                    int len;
                    while ((len = in.read(buf)) != -1) {
                        out.write(buf, 0, len);
                    }
                }

                if (!outFile.exists() || outFile.length() < 100_000) {
                    throw new Exception("다운로드된 APK 파일이 손상되었습니다.");
                }

                Uri apkUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    outFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("message", "최신 APK 다운로드 완료! 안드로이드 설치 화면을 실행했습니다.");
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("APK 다운로드/설치 실패: " + e.getMessage(), e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getContext().getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
