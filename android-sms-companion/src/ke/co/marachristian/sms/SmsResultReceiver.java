package ke.co.marachristian.sms;
import android.app.Activity;
import android.content.*;

public final class SmsResultReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String key = intent.getStringExtra("key");
        if (key == null) return;
        int result = getResultCode() == Activity.RESULT_OK ? 1 : -1;
        context.getSharedPreferences("sms", Context.MODE_PRIVATE).edit().putInt(key, result).commit();
    }
}
