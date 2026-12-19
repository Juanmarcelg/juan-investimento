// Monta a pasta "www" que vira o app Android (Capacitor).
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const www = path.join(root, "www");
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, "icones"), { recursive: true });
// grava o número da versão (o mesmo do release no GitHub) para o app avisar quando sair outra
const versao = parseInt(process.env.GITHUB_RUN_NUMBER) || 0;
fs.writeFileSync(path.join(www, "index.html"), fs.readFileSync(path.join(root, "financa-jeito-simples.html"), "utf8").replace("APP_VERSAO=0/*VERSAO*/", "APP_VERSAO=" + versao));
for (const f of ["icone-192.png", "icone-512.png"]) fs.copyFileSync(path.join(root, "icones", f), path.join(www, "icones", f));
console.log("Pasta www pronta.");
