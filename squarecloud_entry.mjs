import { spawn } from "child_process";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const tsx = path.join(__dirname, "node_modules", ".bin", "tsx");
const entry = path.join(__dirname, "artifacts", "discord-bot", "src", "index.ts");

const proc = spawn(tsx, [entry], {
  stdio: "inherit",
  env: process.env,
  cwd: path.join(__dirname, "artifacts", "discord-bot"),
});

proc.on("exit", (code) => process.exit(code ?? 0));
proc.on("error", (err) => {
  console.error("Erro ao iniciar o bot:", err);
  process.exit(1);
});
