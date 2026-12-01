// Monta a pasta "www" que vira o app Android (Capacitor).
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const www = path.join(root, "www");
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, "icones"), { recursive: true });
fs.copyFileSync(path.join(root, "financa-jeito-simples.html"), path.join(www, "index.html"));
for (const f of ["icone-192.png", "icone-512.png"]) fs.copyFileSync(path.join(root, "icones", f), path.join(www, "icones", f));
console.log("Pasta www pronta.");
