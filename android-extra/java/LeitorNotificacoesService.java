package app.financajeitosimples;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lê as notificações que chegam no celular, mesmo com o app fechado.
 * Só guarda as que têm valor em reais ("R$"). Quando é um gasto ou uma entrada,
 * já avisa no celular e confere o limite do mês. O app lança o gasto quando for aberto.
 */
public class LeitorNotificacoesService extends NotificationListenerService {
    static final String PREFS = "leitor_notificacoes";
    static final String FILA = "fila";
    private static final String CANAL = "gastos";
    private static final Pattern VALOR = Pattern.compile("R\\$\\s?(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+,\\d{2})");
    private static final Pattern IGNORAR = Pattern.compile("(fatura|vence|vencimento|limite dispon|oferta|empr[eé]stimo|cashback|rendeu|rendimento|pr[eé]-aprovad|investi|cofrinho|lembrete|agendad|negad|recusad|n[aã]o aprovad|cancelad)");
    private static final Pattern ENTRADA = Pattern.compile("(voc[eê] recebeu|recebid[ao]|recebeu|caiu na conta|dep[oó]sito|estorno|reembolso)");
    private static final Pattern GASTO = Pattern.compile("(compra|pagamento|pago|pix enviado|enviou|enviado|transfer[eê]ncia|d[eé]bito|aprovad|saque|boleto|gastou)");
    private static final Pattern LOJA = Pattern.compile("\\b(?:em|para)\\s+([^.;,]{2,40})", Pattern.CASE_INSENSITIVE);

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
            avisarNoCelular(sbn.getPackageName(), titulo, texto);
        } catch (Exception ignored) {
            // Uma notificação estranha nunca pode derrubar o app.
        }
    }

    private void avisarNoCelular(String pacote, String titulo, String texto) {
        if (pacote.startsWith("com.whatsapp") || pacote.startsWith("org.telegram") || pacote.startsWith("com.instagram")
                || pacote.startsWith("com.facebook") || pacote.startsWith("com.google.android.gm")) return;
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!p.getBoolean("ligado", true)) return;
        String t = (titulo + " . " + texto).replaceAll("\\s+", " ");
        String low = t.toLowerCase(Locale.ROOT);
        if (IGNORAR.matcher(low).find()) return;
        Matcher m = VALOR.matcher(t);
        if (!m.find()) return;
        double valor = Double.parseDouble(m.group(1).replace(".", "").replace(",", "."));
        if (valor <= 0) return;
        boolean entrada = ENTRADA.matcher(low).find();
        boolean gasto = !entrada && GASTO.matcher(low).find();
        if (!entrada && !gasto) return;

        String loja = "";
        Matcher ml = LOJA.matcher(t.substring(m.end()));
        if (ml.find()) {
            loja = ml.group(1).replaceAll("(?i)\\s+(aprovad|realizad|no cart|para o cart|cart[aã]o|final\\s*\\d|às?\\s*\\d|com sucesso).*$", "").trim();
        }
        String valorTxt = String.format(new Locale("pt", "BR"), "R$ %,.2f", valor);
        notificar(entrada ? "Entrada registrada" : "Gasto lançado",
                valorTxt + (loja.isEmpty() ? "" : " · " + loja) + ". Toque para conferir no Finança Jeito Simples.", 1000);

        if (!gasto) return;
        // Limite do mês, conferido aqui mesmo com o app fechado
        float limite = p.getFloat("limite", 0f);
        if (limite <= 0) return;
        String mes = new SimpleDateFormat("yyyy-MM", Locale.ROOT).format(new Date());
        boolean mesmoMes = mes.equals(p.getString("mes", ""));
        float gastoMes = (mesmoMes ? p.getFloat("gasto", 0f) : 0f) + (float) valor;
        String avisados = mesmoMes ? p.getString("avisados", "") : "";
        int[] niveis = {100, 80, 50};
        for (int nivel : niveis) {
            if (gastoMes >= limite * nivel / 100f && !("," + avisados + ",").contains("," + nivel + ",")) {
                String gastoTxt = String.format(new Locale("pt", "BR"), "R$ %,.2f", gastoMes);
                String limTxt = String.format(new Locale("pt", "BR"), "R$ %,.2f", limite);
                notificar(nivel >= 100 ? "Você passou do limite do mês" : "Você já usou " + nivel + "% do limite do mês",
                        "Gastou " + gastoTxt + " de " + limTxt + ".", 2000);
                StringBuilder av = new StringBuilder();
                for (int k : new int[]{50, 80, 100}) if (k <= nivel) av.append(av.length() == 0 ? "" : ",").append(k);
                avisados = av.toString();
                break;
            }
        }
        p.edit().putString("mes", mes).putFloat("gasto", gastoMes).putString("avisados", avisados).apply();
    }

    private void notificar(String titulo, String texto, int base) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new NotificationChannel(CANAL, "Gastos e alertas", NotificationManager.IMPORTANCE_DEFAULT));
            }
            Intent abrir = getPackageManager().getLaunchIntentForPackage(getPackageName());
            PendingIntent pi = PendingIntent.getActivity(this, base, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
            b.setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle(titulo)
                    .setContentText(texto)
                    .setStyle(new Notification.BigTextStyle().bigText(texto))
                    .setContentIntent(pi)
                    .setAutoCancel(true);
            nm.notify(base + (int) (System.currentTimeMillis() % 100000), b.build());
        } catch (Exception ignored) {
        }
    }
}
