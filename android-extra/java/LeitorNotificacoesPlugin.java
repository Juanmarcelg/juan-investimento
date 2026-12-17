package app.financajeitosimples;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

/** Ponte entre o leitor de notificações (Android) e a tela do app. */
@CapacitorPlugin(name = "LeitorNotificacoes")
public class LeitorNotificacoesPlugin extends Plugin {
    private static LeitorNotificacoesPlugin atual;

    @Override
    public void load() {
        atual = this;
    }

    static void avisar(JSONObject o) {
        LeitorNotificacoesPlugin p = atual;
        if (p == null) return;
        try {
            p.notifyListeners("notificacao", JSObject.fromJSONObject(o));
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void ativo(PluginCall call) {
        String lista = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        ComponentName cn = new ComponentName(getContext(), LeitorNotificacoesService.class);
        boolean ligado = lista != null && lista.contains(cn.flattenToString());
        JSObject r = new JSObject();
        r.put("ativo", ligado);
        call.resolve(r);
    }

    @PluginMethod
    public void abrirConfiguracoes(PluginCall call) {
        Intent i = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void pegarPendentes(PluginCall call) {
        JSObject r = new JSObject();
        synchronized (LeitorNotificacoesService.class) {
            SharedPreferences p = getContext().getSharedPreferences(LeitorNotificacoesService.PREFS, Context.MODE_PRIVATE);
            String s = p.getString(LeitorNotificacoesService.FILA, "[]");
            p.edit().putString(LeitorNotificacoesService.FILA, "[]").apply();
            try {
                r.put("itens", new JSArray(s));
            } catch (Exception e) {
                r.put("itens", new JSArray());
            }
        }
        call.resolve(r);
    }
}
