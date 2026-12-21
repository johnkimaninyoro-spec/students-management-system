package ke.co.marachristian.sms;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import javax.net.ssl.HttpsURLConnection;

final class Cloud {
    private static final String PROJECT = "mara-christian-school";
    private static final String KEY = "AIzaSyDH5MhXMp5WCXLdBtsNaVz1bPs13DrOkFw";
    private static final String DOCS = "https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents/";
    String uid, token;
    private static JSONObject request(String url, String method, JSONObject body, String token) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(20000); c.setRequestMethod(method);
        if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) {
            c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            try (OutputStream out = c.getOutputStream()) { out.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        }
        int code = c.getResponseCode();
        if (code == 404 && method.equals("GET")) { c.disconnect(); return null; }
        InputStream stream = code < 400 ? c.getInputStream() : c.getErrorStream();
        StringBuilder text = new StringBuilder();
        if (stream != null) try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line; while ((line = reader.readLine()) != null) text.append(line);
        }
        c.disconnect();
        if (code >= 400) throw new IOException("School service returned HTTP " + code);
        return text.length() == 0 ? new JSONObject() : new JSONObject(text.toString());
    }
    void signIn(String email, String password) throws Exception {
        JSONObject body = new JSONObject().put("email", email).put("password", password).put("returnSecureToken", true);
        JSONObject result = request("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + KEY, "POST", body, null);
        uid = result.getString("localId"); token = result.getString("idToken");
        JSONObject profile = get("users/" + uid);
        if (profile == null || !(profile.optString("role").equals("admin") || profile.optString("role").equals("finance"))
            || profile.optString("approvalStatus").equals("pending") || profile.optString("approvalStatus").equals("rejected")) {
            uid = null; token = null; throw new IOException("An approved admin or finance account is required.");
        }
    }
    private static Object decode(JSONObject v) throws Exception {
        if (v.has("stringValue")) return v.getString("stringValue");
        if (v.has("integerValue")) return Long.parseLong(v.getString("integerValue"));
        if (v.has("booleanValue")) return v.getBoolean("booleanValue");
        if (v.has("arrayValue")) {
            JSONArray out = new JSONArray(), items = v.getJSONObject("arrayValue").optJSONArray("values");
            if (items != null) for (int i = 0; i < items.length(); i++) out.put(decode(items.getJSONObject(i)));
            return out;
        }
        return JSONObject.NULL;
    }
    JSONObject get(String path) throws Exception {
        JSONObject raw = request(DOCS + path, "GET", null, token);
        if (raw == null) return null;
        JSONObject out = new JSONObject(), fields = raw.optJSONObject("fields");
        if (fields != null) {
            Iterator<String> keys = fields.keys();
            while (keys.hasNext()) { String key = keys.next(); out.put(key, decode(fields.getJSONObject(key))); }
        }
        out.put("_updateTime", raw.optString("updateTime"));
        return out;
    }
    private static JSONObject encode(Object value) throws Exception {
        if (value instanceof JSONArray) return new JSONObject().put("arrayValue", new JSONObject());
        if (value instanceof Number) return new JSONObject().put("integerValue", value.toString());
        return new JSONObject().put("stringValue", value.toString());
    }
    void patch(JSONObject changes, String updateTime) throws Exception {
        JSONObject fields = new JSONObject();
        JSONArray paths = new JSONArray();
        Iterator<String> keys = changes.keys();
        while (keys.hasNext()) {
            String key = keys.next(); paths.put(key); fields.put(key, encode(changes.get(key)));
        }
        JSONObject update = new JSONObject()
            .put("name", "projects/" + PROJECT + "/databases/(default)/documents/smsBatches/" + uid)
            .put("fields", fields);
        JSONObject write = new JSONObject().put("update", update)
            .put("updateMask", new JSONObject().put("fieldPaths", paths));
        if (updateTime != null) write.put("currentDocument", new JSONObject().put("updateTime", updateTime));
        JSONObject body = new JSONObject().put("writes", new JSONArray().put(write));
        request(DOCS.substring(0, DOCS.length() - 1) + ":commit", "POST", body, token);
    }
}
