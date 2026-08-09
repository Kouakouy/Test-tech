#!/usr/bin/env node
/**
 * scripts/package-scaffold.mjs
 *
 * Régénère public/scaffolds/<stack>.zip à partir d'un dossier de travail
 * (technical-test/ par défaut, en sibling de onboarding-app/). À relancer
 * à chaque fois que tu modifies le bug/la fonctionnalité du test, avant de
 * redéployer onboarding-app.
 *
 * Usage :
 *   npm run package-scaffold
 *   npm run package-scaffold -- --src=../mon-autre-dossier --stack=flutter
 *
 * Utilise `archiver` (pur JS) plutôt qu'un binaire `zip` système, pour que
 * ça marche pareil sur macOS, Linux et Windows sans rien installer de plus.
 */
import fs from "fs";
import path from "path";
import { ZipArchive } from "archiver";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
function argValue(flag, fallback) {
  const found = args.find((a) => a.startsWith(`${flag}=`));
  return found ? found.slice(flag.length + 1) : fallback;
}

const srcDir = path.resolve(ROOT, argValue("--src", "../technical-test"));
const stack = argValue("--stack", "nextjs");
const outPath = path.join(ROOT, "public", "scaffolds", `${stack}.zip`);

// Ce qui ne doit jamais finir dans le zip livré aux candidats.
const EXCLUDE_DIRS = new Set(["node_modules", ".next", ".git", "bin", "dist", "build"]);
const EXCLUDE_FILE_PATTERNS = [
  /^\.session-.*\.log$/,
  /^\.DS_Store$/,
  /^package-lock\.json$/, // on laisse `npm install` régénérer un lockfile frais chez le candidat
];

function shouldExclude(name, isDir) {
  if (isDir) return EXCLUDE_DIRS.has(name);
  return EXCLUDE_FILE_PATTERNS.some((re) => re.test(name));
}

function walkAndAdd(archive, dir, base) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (shouldExclude(entry.name, entry.isDirectory())) continue;
    const full = path.join(dir, entry.name);
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) {
      walkAndAdd(archive, full, rel);
    } else {
      archive.file(full, { name: rel });
    }
  }
}

async function main() {
  if (!fs.existsSync(srcDir)) {
    console.error(`✗ Dossier source introuvable : ${srcDir}`);
    console.error(`  Précise le bon chemin avec --src=/chemin/vers/technical-test`);
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const output = fs.createWriteStream(outPath);
  const archive = new ZipArchive({ zlib: { level: 9 } });

  const done = new Promise((resolve, reject) => {
    output.on("close", resolve);
    archive.on("error", reject);
  });

  archive.pipe(output);
  walkAndAdd(archive, srcDir, "");
  await archive.finalize();
  await done;

  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`✓ ${path.relative(ROOT, outPath)} régénéré depuis ${srcDir} (${sizeKb} Ko)`);
  console.log(`  N'oublie pas de redéployer onboarding-app pour que le changement soit en ligne.`);
}

main();
