const fs = require('node:fs')
const assert = require('node:assert/strict')
const {manifest,patch} = require('./build.mjs')
const mode = process.argv[2]
assert(['out','playtest'].includes(mode))
const preview = mode==='playtest'
const {files,version} = manifest()
for (const [platform,exe,native] of [['linux','MMC','linux64/libsteam_api.so'],['win32','MMC.exe','win64/steam_api64.dll']]) {
  const path = mode+'/MMC-'+platform+'-x64/'
  const app = path+'resources/app/'
  assert(fs.statSync(path+exe).size>0)
  const config=JSON.parse(fs.readFileSync(app+'config.json'))
  const pkg=JSON.parse(fs.readFileSync(app+'package.json'))
  assert.equal(pkg.version,version)
  assert.equal(pkg.main,preview?'preview.cjs':'main.cjs')
  assert.equal(Boolean(config.appId),!preview)
  assert.equal(fs.existsSync(app+'node_modules/steamworks.js/dist/'+native),!preview)
  assert.deepEqual(config.files,files)
  for(const file of files) {
    const source=fs.readFileSync('../'+file)
    const expected=/\.(html|js)$/.test(file)?Buffer.from(patch(file,source.toString())):source
    assert(fs.readFileSync(app+'game/'+file).equals(expected),file)
  }
  console.log(mode,platform,version,files.length,'files checked')
}
