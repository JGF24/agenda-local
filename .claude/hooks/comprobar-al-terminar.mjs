// Hook Stop: cuando Claude va a dar algo por terminado, ejecuta las
// comprobaciones del proyecto (npm run comprobar). Si fallan, le devuelve el
// error para que lo corrija. Tras 3 intentos le deja parar y avisa.
//
// No hace nada si no hay cambios en git o si esos mismos cambios ya pasaron.
import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const INTENTOS = 3;

let texto = "";
for await (const trozo of process.stdin) texto += trozo;
let datos = {};
try {
  datos = JSON.parse(texto);
} catch {}

// Si hay algo en marcha en segundo plano, aún no es el final.
if (datos.background_tasks?.length) process.exit(0);

const raiz = process.env.CLAUDE_PROJECT_DIR || datos.cwd || process.cwd();
const git = (orden) => execSync(`git ${orden}`, { cwd: raiz, encoding: "utf8", maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"] });

// Huella de los cambios sin guardar en git: lo modificado y lo nuevo.
let huella;
try {
  if (!git("status --porcelain").trim()) process.exit(0);
  const h = createHash("sha1").update(git("diff HEAD"));
  for (const archivo of git("ls-files -z --others --exclude-standard").split("\0").filter(Boolean)) {
    const { size, mtimeMs } = statSync(path.join(raiz, archivo));
    h.update(`${archivo}:${size}:${mtimeMs}`);
  }
  huella = h.digest("hex");
} catch {
  process.exit(0); // sin git o sin ningún commit: no se comprueba
}

const id = createHash("sha1").update(`${raiz}|${datos.session_id ?? ""}`).digest("hex").slice(0, 16);
const archivoEstado = path.join(tmpdir(), `claude-comprobar-${id}.json`);
let estado = { correcta: "", fallos: 0 };
if (existsSync(archivoEstado)) {
  try {
    estado = JSON.parse(readFileSync(archivoEstado, "utf8"));
  } catch {}
}
const guardar = () => writeFileSync(archivoEstado, JSON.stringify(estado));
if (estado.correcta === huella) process.exit(0);

const r = spawnSync("npm run comprobar", { cwd: raiz, shell: true, encoding: "utf8", maxBuffer: 1e8, env: { ...process.env, CI: "1" } });
if (r.status === 0) {
  estado = { correcta: huella, fallos: 0 };
  guardar();
  process.exit(0);
}

estado.fallos += 1;
if (estado.fallos > INTENTOS) {
  estado.fallos = 0;
  guardar();
  console.log(JSON.stringify({ systemMessage: `Las comprobaciones siguen fallando después de ${INTENTOS} intentos. El trabajo NO está verificado.` }));
  process.exit(0);
}
guardar();
const salida = `${r.stdout ?? ""}\n${r.stderr ?? ""}`.trim().split("\n").slice(-80).join("\n").slice(-8000);
console.log(
  JSON.stringify({
    decision: "block",
    reason: `npm run comprobar falla (intento ${estado.fallos} de ${INTENTOS}). Corrige la causa; no cambies ni borres pruebas para que pase. Si es algo que no puedes resolver, di qué lo bloquea.\n\n${salida}`,
  }),
);
