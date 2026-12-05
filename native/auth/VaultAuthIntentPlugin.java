package __PACKAGE__;

import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Transport only: no token exchange, storage, logging or authentication authority.
@CapacitorPlugin(name = "VaultAuthIntent")
public class VaultAuthIntentPlugin extends Plugin {
    private static final long TTL_MS = 120000L;
    private static String pending;
    private static long capturedAt;
    private static VaultAuthIntentPlugin active;

    @Override public void load() {
        synchronized (VaultAuthIntentPlugin.class) { active = this; }
    }

    @Override protected void handleOnDestroy() {
        synchronized (VaultAuthIntentPlugin.class) {
            if (active == this) active = null;
        }
        super.handleOnDestroy();
    }

    public static void capture(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null || !uri.isHierarchical() || !"vault".equals(uri.getScheme())
            || !"callback".equals(uri.getEncodedAuthority())) return;
        String path = uri.getEncodedPath();
        if (path != null && !path.isEmpty() && !"/".equals(path)) return;
        if (uri.toString().length() > 4096) return;
        try {
            java.util.List<String> flags = uri.getQueryParameters("recovery");
            if (flags.size() != 1 || !"1".equals(flags.get(0))) return;
        } catch (RuntimeException e) { return; }
        VaultAuthIntentPlugin receiver;
        synchronized (VaultAuthIntentPlugin.class) {
            long now = SystemClock.elapsedRealtime();
            if (uri.toString().equals(pending) && now - capturedAt < 3000L) return;
            pending = uri.toString();
            capturedAt = now;
            receiver = active;
        }
        // Signal only; raw URI remains in memory and is consumed once.
        if (receiver != null) receiver.notifyListeners("recoveryAvailable", new JSObject());
    }

    @PluginMethod public void consume(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (VaultAuthIntentPlugin.class) {
            if (pending != null && SystemClock.elapsedRealtime() - capturedAt <= TTL_MS)
                result.put("url", pending);
            pending = null;
            capturedAt = 0;
        }
        call.resolve(result);
    }
}
