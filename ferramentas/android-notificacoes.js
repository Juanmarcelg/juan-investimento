// Coloca o leitor de notificações dentro do projeto Android gerado pelo Capacitor.
// Roda no robô do GitHub depois de "npx cap add android".
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const pkgDir = path.join(root, "android", "app", "src", "main", "java", "app", "financajeitosimples");
if (!fs.existsSync(pkgDir)) throw new Error("Pasta do Android não encontrada: " + pkgDir);

for (const f of ["LeitorNotificacoesService.java", "LeitorNotificacoesPlugin.java", "MainActivity.java"]) {
  fs.copyFileSync(path.join(root, "android-extra", "java", f), path.join(pkgDir, f));
}

const manifest = path.join(root, "android", "app", "src", "main", "AndroidManifest.xml");
let xml = fs.readFileSync(manifest, "utf8");
if (!xml.includes("LeitorNotificacoesService")) {
  const service = `
        <service
            android:name="app.financajeitosimples.LeitorNotificacoesService"
            android:label="Finança Jeito Simples"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
`;
  if (!xml.includes("</application>")) throw new Error("AndroidManifest sem </application>");
  xml = xml.replace("</application>", service + "    </application>");
  fs.writeFileSync(manifest, xml);
}
// Permissões para mandar notificações (Android 13+) e refazer os avisos depois de reiniciar o celular
xml = fs.readFileSync(manifest, "utf8");
for (const perm of ["android.permission.POST_NOTIFICATIONS", "android.permission.RECEIVE_BOOT_COMPLETED", "android.permission.WAKE_LOCK", "android.permission.USE_EXACT_ALARM", "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"]) {
  if (!xml.includes('"' + perm + '"')) xml = xml.replace(/<application/, '<uses-permission android:name="' + perm + '" />\n    <application');
}
fs.writeFileSync(manifest, xml);
console.log("Leitor de notificações instalado no projeto Android.");
