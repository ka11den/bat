import fs from 'node:fs'
import path from 'node:path'

const rawVersion = process.argv[2]
if (!rawVersion) {
	console.error('Использование: pnpm bump <версия> (например, pnpm bump 0.2.0)')
	process.exit(1)
}

const version = rawVersion.replace(/^v/, '').trim()
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
	console.error(`Некорректная версия: "${rawVersion}". Ожидается формат X.Y.Z`)
	process.exit(1)
}

const root = process.cwd()

const pkgPath = path.join(root, 'package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
pkg.version = version
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)

const tauriConfPath = path.join(root, 'src-tauri', 'tauri.conf.json')
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'))
tauriConf.version = version
fs.writeFileSync(tauriConfPath, `${JSON.stringify(tauriConf, null, 2)}\n`)

const cargoPath = path.join(root, 'src-tauri', 'Cargo.toml')
const cargoRaw = fs.readFileSync(cargoPath, 'utf8')
const cargoNext = cargoRaw.replace(
	/^(\[package\][\s\S]*?^version\s*=\s*")([^"]+)(")/m,
	`$1${version}$3`,
)
if (cargoNext === cargoRaw && !cargoRaw.includes(`version = "${version}"`)) {
	console.error('Не удалось обновить версию в src-tauri/Cargo.toml')
	process.exit(1)
}
fs.writeFileSync(cargoPath, cargoNext)

console.log(`Версия обновлена до ${version} в:`)
console.log('- package.json')
console.log('- src-tauri/tauri.conf.json')
console.log('- src-tauri/Cargo.toml')
