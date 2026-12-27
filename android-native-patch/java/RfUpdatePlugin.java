package com.kasojol.sumenep;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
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

/**
 * Pembaruan di dalam aplikasi: mengunduh APK dari Releases lalu membuka pemasang Android.
 * Android tetap memeriksa tanda tangan, jadi hanya APK resmi yang bisa menimpa aplikasi ini.
 */
@CapacitorPlugin(name = "RfUpdate")
public class RfUpdatePlugin extends Plugin {
    private static final String ALLOWED_PREFIX =
        "https://github.com/aliimron1909/kas-ojol-sumenep/releases/download/";
    /** Alamat setelah repo dipindahkan. */
    private static final String MOVED_PREFIX =
        "https://github.com/rffamily/kas-ojol-sumenep/releases/download/";
    private static final long MIN_APK_BYTES = 1_000_000L;

    private static final Object LOCK = new Object();
    private static String state = "idle"; // idle | downloading | ready | error
    private static int percent = 0;
    private static String message = "";
    private static File apk = null;

    @PluginMethod
    public void start(PluginCall call) {
        final String url = call.getString("url", "");
        if (url == null || !(url.startsWith(ALLOWED_PREFIX) || url.startsWith(MOVED_PREFIX))) {
            call.reject("Alamat pembaruan tidak dikenal.");
            return;
        }
        synchronized (LOCK) {
            if ("downloading".equals(state)) {
                call.resolve();
                return;
            }
            state = "downloading";
            percent = 0;
            message = "";
        }
        final Context context = getContext().getApplicationContext();
        new Thread(() -> download(context, url)).start();
        call.resolve();
    }

    private static void download(Context context, String url) {
        try {
            File dir = new File(context.getCacheDir(), "updates");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) //noinspection ResultOfMethodCallIgnored
                f.delete();
            File target = new File(dir, "kas-ojol-sumenep.apk");

            HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            if (conn.getResponseCode() != 200) {
                throw new IllegalStateException("Server menjawab " + conn.getResponseCode());
            }
            long total = conn.getContentLengthLong();
            long done = 0;
            byte[] head = new byte[2];
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(target)) {
                byte[] chunk = new byte[16384];
                int n;
                boolean first = true;
                while ((n = in.read(chunk)) > 0) {
                    if (first && n >= 2) {
                        head[0] = chunk[0];
                        head[1] = chunk[1];
                        first = false;
                    }
                    out.write(chunk, 0, n);
                    done += n;
                    if (total > 0) {
                        synchronized (LOCK) {
                            percent = (int) Math.min(99, done * 100 / total);
                        }
                    }
                }
            }
            if (done < MIN_APK_BYTES || head[0] != 'P' || head[1] != 'K') {
                //noinspection ResultOfMethodCallIgnored
                target.delete();
                throw new IllegalStateException("Berkas pembaruan tidak valid.");
            }
            synchronized (LOCK) {
                apk = target;
                percent = 100;
                state = "ready";
            }
        } catch (Exception e) {
            synchronized (LOCK) {
                state = "error";
                message = e.getMessage() == null ? "Gagal mengunduh pembaruan." : e.getMessage();
            }
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (LOCK) {
            result.put("state", state);
            result.put("percent", percent);
            result.put("message", message);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void install(PluginCall call) {
        File file;
        synchronized (LOCK) {
            file = apk;
        }
        if (file == null || !file.exists()) {
            call.reject("Berkas pembaruan belum siap.");
            return;
        }
        Context context = getContext();
        JSObject result = new JSObject();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.getPackageManager().canRequestPackageInstalls()) {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName()));
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(settings);
                result.put("needsPermission", true);
                call.resolve(result);
                return;
            }
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, "application/vnd.android.package-archive");
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(view);
            result.put("needsPermission", false);
            call.resolve(result);
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Gagal membuka pemasang." : e.getMessage());
        }
    }
}
