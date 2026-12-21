const achievements = new Set(['MMC_LICENCED','MMC_STREET_WIN'])
const scenes = new Map([
  ['garage','Garage'],['collection','Garage'],['race','Race'],['racing','Race'],
  ['shop','Shop'],['service','Garage'],['town','Town'],['map','Town']
])
module.exports = client => {
  let current
  return value => {
    if (typeof value!=='string') return
    try {
      if (achievements.has(value)) {
        if (!client.achievement.isActivated(value) && !client.achievement.activate(value))
          console.warn('Steam achievement unavailable',value)
      } else if (value.startsWith('scene:')) {
        const token = '#MMC_'+(scenes.get(value.slice(6)) || 'Playing')
        if (token===current) return
        client.localplayer.setRichPresence('steam_display',token)
        current = token
      }
    } catch (error) { console.warn('Steam event failed',error.message) }
  }
}
