package app.financajeitosimples;

import android.app.Notification;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lê as notificações que chegam no celular. Só guarda as que têm um valor em reais ("R$"),
 * para o app transformar em gasto. As outras são ignoradas e nunca ficam salvas.
 */
public class LeitorNotificacoesService extends NotificationListenerService {
    static final String PREFS = "leitor_notificacoes";
    static final String FILA = "fila";

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null || n.extras == null) return;
            Bundle ex = n.extras;
            CharSequence t = ex.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence tx = ex.getCharSequence(Notification.EXTRA_TEXT);
            CharSequence big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT);
            String titulo = t == null ? "" : t.toString();
            String texto = big != null ? big.toString() : (tx == null ? "" : tx.toString());
            if (!(titulo + " " + texto).contains("R$")) return;

            JSONObject o = new JSONObject();
            o.put("pacote", sbn.getPackageName());
            o.put("titulo", titulo);
            o.put("texto", texto);
            o.put("quando", sbn.getPostTime());
            o.put("chave", sbn.getPackageName() + ":" + sbn.getPostTime() + ":" + sbn.getId());

            synchronized (LeitorNotificacoesService.class) {
                SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
                JSONArray fila = new JSONArray(p.getString(FILA, "[]"));
                fila.put(o);
                while (fila.length() > 200) fila.remove(0);
                p.edit().putString(FILA, fila.toString()).apply();
            }
            LeitorNotificacoesPlugin.avisar(o);
        } catch (Exception ignored) {
            // Uma notificação estranha nunca pode derrubar o app.
        }
    }
}
