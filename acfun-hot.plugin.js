// ==Plugin==
// id: acfun-hot
// name: AcFun热门
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: AcFun日榜热门视频，可在灵枢内直接播放
// sourceUrl: https://www.acfun.cn/rank/list/
// categories: video
// tags: 视频,榜单,AcFun
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=acfun.cn&sz=256
// ==EndPlugin==

// 数据源：AcFun 公开日榜接口与视频页 window.videoInfo，免登录。
// 播放地址为视频页公开下发的 HLS（ksPlayJson），不绕登录/付费墙/DRM，不生成签名。

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Referer': 'https://www.acfun.cn/'
}

function fmtCount(n) {
  n = Number(n) || 0
  if (n >= 10000) return (n / 10000).toFixed(1) + '万'
  return String(n)
}

// 从 HTML 提取 window.videoInfo = {...}（括号配平）
function extractVideoInfo(html) {
  const marker = 'window.videoInfo = '
  const i = String(html || '').indexOf(marker)
  if (i < 0) return null
  const start = html.indexOf('{', i + marker.length)
  if (start < 0) return null
  let depth = 0, inStr = false, esc = false
  for (let j = start; j < html.length; j++) {
    const c = html.charAt(j)
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
    } else if (c === '"') inStr = true
    else if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) {
        try { return JSON.parse(html.slice(start, j + 1)) } catch (e) { return null }
      }
    }
  }
  return null
}

async function loadVideoInfo(url) {
  const res = await $lib.http.get(url, { headers: HEADERS, timeout: 20000 })
  if (res.status >= 400) throw new Error('AcFun视频页请求失败: HTTP ' + res.status)
  const info = extractVideoInfo(res.body)
  if (!info) throw new Error('AcFun视频信息暂无法解析（页面结构可能已变更）')
  return info
}

module.exports = {
  id: 'acfun-hot', name: 'AcFun热门', version: '1.0.0',
  async fetchList(entry) {
    const url = 'https://www.acfun.cn/rest/pc-direct/rank/channel?channelId=0&rankPeriod=DAY&rankLimit=30'
    const res = await $lib.http.get(url, { headers: HEADERS, timeout: 20000 })
    if (res.status >= 400) throw new Error('AcFun榜单请求失败: HTTP ' + res.status)
    const json = JSON.parse(res.body)
    const rows = (json.rankList || []).filter(function (r) { return r && r.contentId && r.contentTitle })
    const items = rows.map(function (r, i) {
      const parts = []
      if (r.userName) parts.push('UP主 ' + r.userName)
      if (r.viewCount) parts.push('播放 ' + fmtCount(r.viewCount))
      if (r.danmuCount) parts.push('弹幕 ' + fmtCount(r.danmuCount))
      if (r.channelName) parts.push(r.channelName)
      return {
        id: String(r.contentId),
        title: (i + 1) + '. ' + r.contentTitle,
        summary: parts.join(' · '),
        coverUrl: r.videoCover || r.coverUrl,
        url: 'https://www.acfun.cn/v/ac' + r.contentId,
        publishTime: r.contributeTime || undefined,
        tags: r.channelName ? [String(r.channelName)] : [],
        metadata: { rank: i + 1, playCount: Number(r.viewCount) || undefined, danmakuCount: Number(r.danmuCount) || undefined }
      }
    })
    if (!items.length) throw new Error('AcFun榜单暂无数据，请稍后再试')
    return { items: items, pagination: { strategy: 'page', page: 1, hasMore: false } }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const info = await loadVideoInfo(url)
    const duration = info.durationMillis ? Math.round(info.durationMillis / 1000) : undefined
    const blocks = [
      { type: 'video', target: { action: 'play', url: url }, poster: info.coverUrl, duration: duration, platform: 'acfun' },
      { type: 'heading', content: '视频简介', level: 3 }
    ]
    const desc = String(info.description || info.fansOnlyDesc || '').replace(/<[^>]+>/g, '').trim()
    if (desc) desc.split('\n').filter(Boolean).forEach(function (p) { blocks.push({ type: 'text', content: p }) })
    const meta = []
    if (info.user && info.user.name) meta.push('UP主: ' + info.user.name)
    if (info.viewCountShow) meta.push('播放: ' + info.viewCountShow)
    if (info.danmakuCountShow) meta.push('弹幕: ' + info.danmakuCountShow)
    if (meta.length) { blocks.push({ type: 'divider' }); blocks.push({ type: 'text', content: meta.join('  |  ') }) }
    return {
      title: info.title || 'AcFun视频',
      sourceName: 'AcFun热门',
      sourceUrl: url,
      author: info.user && info.user.name,
      coverUrl: info.coverUrl,
      blocks: blocks
    }
  },
  async fetchPlayUrl(entry) {
    const url = String((entry && entry.url) || '')
    const info = await loadVideoInfo(url)
    const cvi = info.currentVideoInfo || {}
    if (!cvi.ksPlayJson) throw new Error('AcFun未返回可播放地址（可能需要登录或为付费内容）')
    const ks = JSON.parse(cvi.ksPlayJson)
    const reps = (((ks.adaptationSet || [])[0] || {}).representation || []).filter(function (r) { return r && r.url })
    if (!reps.length) throw new Error('AcFun未返回可播放地址')
    // 按 qualityType 选不超过720p的最高一档（竖屏宽高互换，不能只看 height）
    function q(r) { return parseInt(String(r.qualityType || ''), 10) || Math.min(Number(r.width) || 0, Number(r.height) || 0) }
    const sorted = reps.slice().sort(function (a, b) { return q(b) - q(a) })
    const pick = sorted.filter(function (r) { return q(r) <= 720 })[0] || sorted[sorted.length - 1]
    return {
      url: pick.url,
      referer: 'https://www.acfun.cn/',
      platform: 'acfun',
      duration: info.durationMillis ? Math.round(info.durationMillis / 1000) : undefined
    }
  }
}
