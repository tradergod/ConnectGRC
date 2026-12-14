package com.connectgrc.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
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
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.2");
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
        ret.put("healthConnectInstalled", HealthConnectHelper.INSTANCE.isSdkAvailable(getContext()));
        ret.put("garminInstalled", isPackageInstalled("com.garmin.android.apps.connectmobile"));
        ret.put("samsungHealthInstalled", isPackageInstalled("com.sec.android.app.shealth"));
        ret.put("galaxyWearableInstalled", isPackageInstalled("com.samsung.android.app.watchmanager"));
        ret.put("stravaInstalled", isPackageInstalled("com.strava"));
        call.resolve(ret);
    }

    @PluginMethod
    public void readHealthConnectWorkouts(PluginCall call) {
        int days = call.getInt("days", 30);

        HealthConnectHelper.INSTANCE.checkPermissionState(getContext(), state -> {
            if ("UNAVAILABLE".equals(state)) {
                JSObject ret = new JSObject();
                ret.put("status", "unavailable");
                ret.put("daysScanned", days);
                ret.put("workouts", new JSArray());
                ret.put("message", "이 단말에서 Android Health Connect를 사용할 수 없습니다. Play 스토어에서 '헬스 커넥트'를 설치해 주세요.");
                call.resolve(ret);
            } else if ("NEED_PERMISSION".equals(state)) {
                // MUST launch via startActivityForResult on Android 14/15/16 so callingPackage is non-null!
                if (getActivity() == null) {
                    JSObject ret = new JSObject();
                    ret.put("status", "error");
                    ret.put("workouts", new JSArray());
                    ret.put("message", "권한 요청 화면을 열 수 없습니다.");
                    call.resolve(ret);
                    return kotlin.Unit.INSTANCE;
                }
                getActivity().runOnUiThread(() -> {
                    try {
                        Intent permIntent = HealthConnectHelper.INSTANCE.createPermissionIntent(getContext());
                        startActivityForResult(call, permIntent, "onHealthConnectPermissionResult");
                    } catch (Exception e) {
                        openHealthConnectFallback();
                        JSObject ret = new JSObject();
                        ret.put("status", "permission_required");
                        ret.put("daysScanned", days);
                        ret.put("workouts", new JSArray());
                        ret.put("message", "Health Connect 설정 화면을 열었습니다. ConnectGRC에 운동·심박·거리 읽기 권한을 허용한 뒤 다시 동기화 버튼을 눌러주세요.");
                        call.resolve(ret);
                    }
                });
            } else if ("GRANTED".equals(state)) {
                HealthConnectHelper.INSTANCE.readRecentWorkoutsNow(getContext(), days, result -> {
                    call.resolve(result);
                    return kotlin.Unit.INSTANCE;
                });
            } else {
                JSObject ret = new JSObject();
                ret.put("status", "error");
                ret.put("daysScanned", days);
                ret.put("workouts", new JSArray());
                ret.put("message", "Health Connect 상태 확인 오류: " + state);
                call.resolve(ret);
            }
            return kotlin.Unit.INSTANCE;
        });
    }

    @ActivityCallback
    private void onHealthConnectPermissionResult(PluginCall call, ActivityResult activityResult) {
        if (call == null) return;
        int days = call.getInt("days", 30);
        // Immediately read workouts right after the user returns from the Health Connect permission dialog!
        HealthConnectHelper.INSTANCE.readRecentWorkoutsNow(getContext(), days, result -> {
            call.resolve(result);
            return kotlin.Unit.INSTANCE;
        });
    }

    @PluginMethod
    public void openCompanionApp(PluginCall call) {
        String packageName = call.getString("packageName", "");
        JSObject ret = new JSObject();
        if (packageName == null || packageName.isEmpty()) {
            ret.put("opened", false);
            ret.put("message", "실행할 외부 앱 정보가 없습니다.");
            call.resolve(ret);
            return;
        }
        try {
            Intent launchIntent = getContext().getPackageManager().getLaunchIntentForPackage(packageName);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(launchIntent);
                ret.put("opened", true);
                ret.put("message", "워치 동반 앱을 실행했습니다.");
            } else {
                ret.put("opened", false);
                ret.put("message", "해당 앱(" + packageName + ")이 휴대폰에 설치되어 있지 않습니다.");
            }
            call.resolve(ret);
        } catch (Exception e) {
            ret.put("opened", false);
            ret.put("message", "앱 실행 중 오류: " + e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openHealthConnectSettings(PluginCall call) {
        JSObject ret = new JSObject();
        boolean opened = openHealthConnectFallback();
        ret.put("opened", opened);
        ret.put("message", opened
            ? "Android Health Connect 화면을 열었습니다."
            : "Health Connect 화면을 열지 못했습니다. 안드로이드 설정에서 '헬스 커넥트'를 검색해 주세요.");
        call.resolve(ret);
    }

    private boolean openHealthConnectFallback() {
        String[] actions = new String[] {
            "android.health.connect.action.HEALTH_HOME_SETTINGS",
            "androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"
        };
        for (String action : actions) {
            try {
                Intent intent = new Intent(action);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                return true;
            } catch (Exception ignored) {
            }
        }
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
