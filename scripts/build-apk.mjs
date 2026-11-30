// 안드로이드 APK 만들기 — npm run apk → 프로젝트 폴더에 nbbang.apk
// 웹 빌드 → Capacitor 동기화 → Gradle assembleDebug → APK 복사
import { execSync } from 'node:child_process'
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// 한글·공백이 든 경로도 그대로 쓰도록 fileURLToPath 로 바꾼다
const root = fileURLToPath(new URL('..', import.meta.url))
const isWin = process.platform === 'win32'

// Gradle 8.14 는 JDK 21~24 에서 돈다 (Capacitor 8 은 JDK 21 이상 필요)
function jdkMajor(home) {
  try {
    const m = readFileSync(join(home, 'release'), 'utf8').match(/JAVA_VERSION="(\d+)/)
    return m ? Number(m[1]) : 0
  } catch {
    return 0
  }
}
function findJdk() {
  const cands = [process.env.JAVA_HOME]
  for (const base of ['C:/Program Files/Java', 'C:/Program Files/Eclipse Adoptium', 'C:/Program Files/Microsoft']) {
    if (existsSync(base)) for (const d of readdirSync(base)) cands.push(join(base, d))
  }
  cands.push('C:/Program Files/Android/Android Studio/jbr')
  return cands.filter(Boolean).find((h) => {
    const v = jdkMajor(h)
    return v >= 21 && v <= 24
  })
}
function findSdk() {
  const home = process.env.USERPROFILE || process.env.HOME || ''
  return [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    join(home, 'AppData', 'Local', 'Android', 'Sdk'),
    join(home, 'Library', 'Android', 'sdk'),
    join(home, 'Android', 'Sdk'),
  ].find((p) => p && existsSync(join(p, 'platform-tools')))
}

const jdk = findJdk()
const sdk = findSdk()
if (!jdk) throw new Error('JDK 21~24 를 찾지 못했습니다 (JAVA_HOME 지정 필요)')
if (!sdk) throw new Error('Android SDK 를 찾지 못했습니다 (ANDROID_HOME 지정 필요)')
console.log(`JDK: ${jdk}\nSDK: ${sdk}`)

const lp = join(root, 'android', 'local.properties')
// properties 파일은 역슬래시를 이스케이프로 읽으므로 / 로 바꿔 쓴다
if (!existsSync(lp)) writeFileSync(lp, 'sdk.dir=' + sdk.replaceAll('\\', '/') + '\n')

const env = { ...process.env, JAVA_HOME: jdk, ANDROID_HOME: sdk }
const run = (cmd, cwd = root) => execSync(cmd, { cwd, env, stdio: 'inherit' })

run('npm run build')
run('npx cap sync android')
run(`${isWin ? '.\\gradlew.bat' : './gradlew'} assembleDebug --no-daemon`, join(root, 'android'))

const out = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const dest = join(root, 'nbbang.apk')
copyFileSync(out, dest)
console.log(`\nAPK: ${dest}`)
