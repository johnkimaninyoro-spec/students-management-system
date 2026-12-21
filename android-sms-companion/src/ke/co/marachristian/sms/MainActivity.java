package ke.co.marachristian.sms;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.telephony.SmsManager;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private final Cloud cloud = new Cloud();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private LinearLayout root;
    private EditText email, password;
    private TextView status, preview;
    private Button login, start, discard, signout, check;
    private volatile boolean visible, running, stopRequested;
    private boolean signedIn, checking;
    private JSONObject displayed;
    private String deviceId;
    private final Runnable poll = new Runnable() {
        public void run() {
            if (visible && signedIn && !running) checkBatch();
            if (visible) handler.postDelayed(this, 6000);
        }
    };

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("sms", MODE_PRIVATE);
        deviceId = prefs.getString("deviceId", "");
        if (deviceId.isEmpty()) {
            deviceId = UUID.randomUUID().toString();
            prefs.edit().putString("deviceId", deviceId).commit();
        }
        renderLogin();
    }
    private int dp(int n) { return (int)(n * getResources().getDisplayMetrics().density + .5f); }
    private void layout(String heading) {
        ScrollView scroll = new ScrollView(this);
        root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(22), dp(20), dp(22)); scroll.addView(root); setContentView(scroll);
        TextView title = label(heading, 25); title.setTextColor(0xff174b64);
    }
    private TextView label(String text, int size) {
        TextView v = new TextView(this); v.setText(text); v.setTextSize(size);
        v.setPadding(0, dp(7), 0, dp(7)); root.addView(v); return v;
    }
    private Button button(String text, View.OnClickListener listener) {
        Button b = new Button(this); b.setText(text); b.setOnClickListener(listener); root.addView(b); return b;
    }
    private void renderLogin() {
        layout("Mara SMS Companion");
        label("Sign in with the same approved admin or finance account used on the school website.", 16);
        email = new EditText(this); email.setHint("School login email");
        email.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS); root.addView(email);
        password = new EditText(this); password.setHint("Password");
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD); root.addView(password);
        login = button("Sign in", v -> signIn());
        status = label("Internet is required to retrieve batches.", 14);
    }
    private void signIn() {
        String e = email.getText().toString().trim(), p = password.getText().toString();
        if (e.isEmpty() || p.isEmpty()) { status.setText("Enter your school email and password."); return; }
        login.setEnabled(false); status.setText("Signing in…");
        worker.execute(() -> {
            try {
                cloud.signIn(e, p);
                runOnUiThread(() -> { signedIn = true; password.setText(""); renderDashboard(); checkBatch(); });
            } catch (Exception ex) {
                cloud.uid = null; cloud.token = null;
                runOnUiThread(() -> { login.setEnabled(true); status.setText("Sign-in failed. Check your account and internet connection. " + ex.getMessage()); });
            }
        });
    }
    private void renderDashboard() {
        layout("SMS batches");
        label("Keep this app open while sending. Select the default SMS SIM in your phone settings first.", 15);
        status = label("Checking for a batch…", 16);
        preview = label("", 16);
        start = button("Review and send batch", v -> review(false)); start.setEnabled(false);
        discard = button("Cancel remaining batch", v -> review(true)); discard.setEnabled(false);
        check = button("Check for batch", v -> checkBatch());
        signout = button("Sign out", v -> {
            if (running) return;
            signedIn = false; displayed = null; cloud.uid = null; cloud.token = null; renderLogin();
        });
        label("Sending uses your SIM and may consume airtime or SMS bundles. Sent means accepted by the phone, not delivered to the parent.", 13);
    }
    @Override protected void onResume() {
        super.onResume(); visible = true; handler.removeCallbacks(poll); handler.post(poll);
    }
    @Override protected void onStop() {
        visible = false; handler.removeCallbacks(poll); super.onStop();
    }
    private void checkBatch() {
        if (!signedIn || checking || running) return;
        checking = true;
        worker.execute(() -> {
            try {
                JSONObject batch = cloud.get("smsBatches/" + cloud.uid);
                runOnUiThread(() -> { checking = false; if (!signedIn || running) return; displayed = batch; showBatch(batch); });
            } catch (Exception ex) {
                runOnUiThread(() -> { checking = false; if (signedIn) status.setText("Could not check the queue. Sign in again if your session expired. " + ex.getMessage()); });
            }
        });
    }
    private void showBatch(JSONObject batch) {
        if (batch == null) { status.setText("No batch queued. Select parents on the school website."); preview.setText(""); }
        else {
            String state = batch.optString("status");
            status.setText(state + " · " + batch.optInt("sent") + " sent · " + batch.optInt("failed") + " failed · "
                + batch.optInt("unknown") + " uncertain · " + batch.optInt("total") + " total");
            preview.setText(batch.optString("message", ""));
            if (state.equals("processing") && !deviceId.equals(batch.optString("claim")))
                status.append("\nThis batch is claimed by another phone.");
        }
        boolean own = batch != null && batch.optString("status").equals("processing") && deviceId.equals(batch.optString("claim"));
        boolean queued = batch != null && batch.optString("status").equals("queued");
        start.setEnabled(!running && (queued || own)); discard.setEnabled(!running && (queued || own));
        check.setEnabled(!running); signout.setEnabled(!running);
    }
    private void review(boolean cancel) {
        if (running || displayed == null) return;
        final JSONObject batch = displayed;
        int total = batch.optInt("total");
        String message = batch.optString("message", "");
        String detail = cancel ? "Cancel the remaining messages? Already sent messages cannot be recalled."
            : "Send to " + total + " recipients using your SIM? This may incur SMS charges.\n\n" + message;
        new AlertDialog.Builder(this).setTitle(cancel ? "Cancel batch" : "Confirm SMS batch")
            .setMessage(detail).setNegativeButton("Back", null).setPositiveButton(cancel ? "Cancel batch" : "Continue", (d,w) -> {
                if (!cancel && checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.SEND_SMS}, 10); return;
                }
                runBatch(cancel);
            }).show();
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 10 && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            status.setText("SMS permission granted. Tap Review and send batch to confirm.");
        } else if (code == 10) status.setText("SMS permission was not granted. Check Android app permissions.");
    }
    private void runBatch(boolean cancel) {
        running = true; stopRequested = cancel;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        start.setEnabled(false); discard.setEnabled(!cancel); check.setEnabled(false); signout.setEnabled(false);
        discard.setOnClickListener(v -> { stopRequested = true; discard.setEnabled(false); status.setText("Stopping after the current SMS…"); });
        worker.execute(() -> {
            try { processBatch(); }
            catch (Exception ex) { runOnUiThread(() -> status.setText("Sending paused. Check the connection and sign in again if needed. " + ex.getMessage())); }
            finally {
                runOnUiThread(() -> {
                    running = false; getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    discard.setOnClickListener(v -> review(true)); checkBatch();
                });
            }
        });
    }
    private JSONObject readState(String id) throws Exception {
        String stored = prefs.getString("state:" + id, "");
        return stored.isEmpty() ? null : new JSONObject(stored);
    }
    private void saveState(String id, JSONObject state) {
        if (!prefs.edit().putString("state:" + id, state.toString()).commit())
            throw new IllegalStateException("Could not save local progress.");
    }
    private JSONObject counts(JSONObject state, String status) throws Exception {
        return new JSONObject().put("status", status).put("claim", deviceId)
            .put("sent", state.optInt("sent")).put("failed", state.optInt("failed")).put("unknown", state.optInt("unknown"));
    }
    private void finish(JSONObject state, String id, String finalStatus) throws Exception {
        JSONObject change = counts(state, finalStatus).put("phones", new JSONArray()).put("message", "");
        cloud.patch(change, null);
        prefs.edit().remove("state:" + id).commit();
    }
    private void processBatch() throws Exception {
        JSONObject batch = cloud.get("smsBatches/" + cloud.uid);
        if (batch == null) throw new Exception("No batch found.");
        String id = batch.getString("batchId"), phase = batch.getString("status");
        JSONArray phones = batch.optJSONArray("phones");
        String message = batch.optString("message", "");
        if (phones == null || phones.length() < 1 || phones.length() > 100 || message.isEmpty() || message.length() > 480)
            throw new Exception("Invalid batch.");
        Set<String> unique = new HashSet<>();
        for (int i = 0; i < phones.length(); i++) {
            String phone = phones.getString(i);
            if (!phone.matches("\\+[1-9][0-9]{7,14}") || !unique.add(phone)) throw new Exception("Invalid or duplicate number.");
        }
        JSONObject state = readState(id);
        if (phase.equals("queued")) {
            if (stopRequested) {
                cloud.patch(new JSONObject().put("status", "cancelled").put("phones", new JSONArray()).put("message", ""), batch.getString("_updateTime"));
                return;
            }
            cloud.patch(new JSONObject().put("status", "processing").put("claim", deviceId), batch.getString("_updateTime"));
        } else if (!phase.equals("processing") || !deviceId.equals(batch.optString("claim"))) {
            throw new Exception("Batch is no longer available on this phone.");
        }
        if (state == null) {
            if (batch.optInt("sent") + batch.optInt("failed") + batch.optInt("unknown") > 0)
                throw new Exception("Local progress is missing. Do not resend this batch.");
            state = new JSONObject().put("next", 0).put("sent", 0).put("failed", 0).put("unknown", 0).put("pending", false);
            saveState(id, state);
        }
        cloud.patch(counts(state, "processing"), null);
        SmsManager sms = SmsManager.getDefault();
        while (state.optInt("next") < phones.length()) {
            int index = state.optInt("next");
            if (state.optBoolean("pending")) {
                int parts = state.optInt("parts", 1);
                long since = state.optLong("since", 0);
                int ok = 0, bad = 0;
                while (System.currentTimeMillis() - since < 90000) {
                    ok = 0; bad = 0;
                    for (int part = 0; part < parts; part++) {
                        int result = prefs.getInt("result:" + id + ":" + index + ":" + part, 0);
                        if (result == 1) ok++; else if (result == -1) bad++;
                    }
                    if (ok + bad == parts) break;
                    Thread.sleep(500);
                }
                String field = ok == parts ? "sent" : bad == parts ? "failed" : "unknown";
                state.put(field, state.optInt(field) + 1).put("next", index + 1).put("pending", false);
                saveState(id, state);
                for (int part = 0; part < parts; part++) prefs.edit().remove("result:" + id + ":" + index + ":" + part).apply();
                cloud.patch(counts(state, "processing"), null);
                final JSONObject progress = new JSONObject(state.toString());
                runOnUiThread(() -> status.setText(progress.optInt("next") + " of " + phones.length() + " processed…"));
                if (!visible && !stopRequested) return;
                Thread.sleep(3500);
                continue;
            }
            if (stopRequested) { finish(state, id, "cancelled"); return; }
            if (!visible) return;
            ArrayList<String> parts = sms.divideMessage(message);
            if (parts.isEmpty() || parts.size() > 10) throw new Exception("Message cannot be sent in SMS segments.");
            state.put("pending", true).put("parts", parts.size()).put("since", System.currentTimeMillis());
            saveState(id, state); // Persist before invoking the carrier. Never retry an uncertain attempt.
            ArrayList<PendingIntent> callbacks = new ArrayList<>();
            for (int part = 0; part < parts.size(); part++) {
                String key = "result:" + id + ":" + index + ":" + part;
                Intent intent = new Intent(this, SmsResultReceiver.class).setData(Uri.parse("mara-sms://result/" + id + "/" + index + "/" + part)).putExtra("key", key);
                callbacks.add(PendingIntent.getBroadcast(this, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            }
            try {
                if (parts.size() == 1) sms.sendTextMessage(phones.getString(index), null, parts.get(0), callbacks.get(0), null);
                else sms.sendMultipartTextMessage(phones.getString(index), null, parts, callbacks, null);
            } catch (Exception ex) {
                // The platform may have accepted part of a message. Record as uncertain.
                state.put("unknown", state.optInt("unknown") + 1).put("next", index + 1).put("pending", false);
                saveState(id, state); cloud.patch(counts(state, "processing"), null);
                if (!visible) return;
                Thread.sleep(3500);
            }
        }
        finish(state, id, "completed");
    }
}
