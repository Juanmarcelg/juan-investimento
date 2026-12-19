package app.financajeitosimples;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.PowerManager;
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
    public void abrirNotificacoesDoApp(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void notificacoesPermitidas(PluginCall call) {
        JSObject r = new JSObject();
        r.put("permitidas", androidx.core.app.NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(r);
    }

    /** Diz se o Android deixa o app funcionar em segundo plano sem economia de bateria. */
    @PluginMethod
    public void bateriaLivre(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("livre", pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }

    /** Abre a pergunta do próprio Android; quem decide é a pessoa. */
    @PluginMethod
    public void liberarBateria(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("Não consegui abrir a tela de bateria.");
        }
    }

    /** O app manda o limite e o gasto do mês para o aviso funcionar com o app fechado. */
    @PluginMethod
    public void definirResumo(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(LeitorNotificacoesService.PREFS, Context.MODE_PRIVATE);
        Double limite = call.getDouble("limite", 0.0);
        Double gasto = call.getDouble("gasto", 0.0);
        Boolean ligado = call.getBoolean("ligado", true);
        p.edit()
                .putFloat("limite", limite == null ? 0f : limite.floatValue())
                .putFloat("gasto", gasto == null ? 0f : gasto.floatValue())
                .putString("mes", call.getString("mes", ""))
                .putString("avisados", call.getString("avisados", ""))
                .putBoolean("ligado", ligado == null || ligado)
                .apply();
        call.resolve();
    }

    @PluginMethod
    public void resumo(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(LeitorNotificacoesService.PREFS, Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        r.put("mes", p.getString("mes", ""));
        r.put("avisados", p.getString("avisados", ""));
        r.put("gasto", (double) p.getFloat("gasto", 0f));
        call.resolve(r);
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
