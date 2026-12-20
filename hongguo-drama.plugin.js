// ==Plugin==
// id: hongguo-drama
// name: 红果短剧热播榜
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: 红果短剧官方公开热播榜：剧名、封面、热度、评分与集数，详情简介并跳回红果原页观看
// sourceUrl: https://hongguoduanju.com/rank/hot-drama
// categories: video
// tags: 短剧,榜单,红果
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=hongguoduanju.com&sz=256
// ==EndPlugin==

// 数据源：红果短剧官网公开榜单页 https://hongguoduanju.com/rank/hot-drama
// 该页为服务端渲染，榜单数据以 window._ROUTER_DATA 内嵌 JSON 形式随页面公开下发，
// 免登录、无签名。本插件只读榜单与剧目资料页的公开字段（剧名/封面/简介/热度/评分/集数），
// 不取播放地址、不绕登录/付费墙/DRM；正片观看跳回红果原页/App。

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const BASE = 'https://hongguoduanju.com'
const RANK_URL = BASE + '/rank/hot-drama'

function absUrl(u) {
  if (!u) return undefined
  u = String(u)
  if (/^https?:\/\//.test(u)) return u
  if (u.indexOf('//') === 0) return 'https:' + u
  return BASE + (u.charAt(0) === '/' ? u : '/' + u)
}

// 从 HTML 里提取 window._ROUTER_DATA = {...} 的 JSON（括号配平，跳过字符串内括号）
function extractRouterData(html) {
  const marker = '_ROUTER_DATA = '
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

function pageContent(data) {
  const loader = data && data.loaderData
  if (!loader) return null
  const keys = Object.keys(loader)
  for (let k = 0; k < keys.length; k++) {
    if (keys[k].slice(-5) === '/page') return loader[keys[k]] && loader[keys[k]].content
  }
  return null
}

// 在任意嵌套结构里找第一个同时带 title 与 description 的对象（详情页资料）
function findDramaInfo(node, depth) {
  if (!node || typeof node !== 'object' || depth > 8) return null
  if (!Array.isArray(node) && node.title && (node.description || node.heatText || node.episodeCount)) return node
  const vals = Array.isArray(node) ? node : Object.keys(node).map(function (k) { return node[k] })
  for (let i = 0; i < vals.length; i++) {
    const hit = findDramaInfo(vals[i], depth + 1)
    if (hit) return hit
  }
  return null
}

function metaLine(r) {
  const parts = []
  if (r.heatText) parts.push(String(r.heatText).indexOf('热度') >= 0 ? r.heatText : r.heatText + '热度')
  if (r.scoreText) parts.push('评分 ' + r.scoreText)
  if (r.episodeCount) parts.push(r.episodeCount + ' 集')
  if (r.favoriteText) parts.push(String(r.favoriteText).indexOf('收藏') >= 0 ? r.favoriteText : r.favoriteText + '收藏')
  return parts.join(' · ')
}

module.exports = {
  id: 'hongguo-drama', name: '红果短剧热播榜', version: '1.0.0',
  async fetchList(entry) {
    const page = Math.min(5, Math.max(1, Number(entry && entry.page) || 1))
    const url = RANK_URL + (page > 1 ? '?page=' + page : '')
    const res = await $lib.http.get(url, {
      headers: { 'User-Agent': UA, 'Referer': BASE + '/', 'Accept-Language': 'zh-CN,zh;q=0.9' }, timeout: 15000
    })
    if (res.status >= 400) throw new Error('红果短剧榜单请求失败: HTTP ' + res.status + '，请稍后再试')
    const content = pageContent(extractRouterData(res.body))
    const rows = (content && content.rankList) || []
    if (!rows.length) throw new Error('红果短剧榜单暂无数据（官网页面结构可能已变更），请稍后再试')
    const items = rows.filter(function (r) { return r && r.title }).map(function (r, i) {
      const rank = Number(r.rank) || ((page - 1) * 20 + i + 1)
      const tags = Array.isArray(r.tags) ? r.tags.map(String).slice(0, 4) : []
      if (r.isPaid) tags.push('付费剧')
      const summaryParts = []
      const ml = metaLine(r)
      if (ml) summaryParts.push(ml)
      if (r.description) summaryParts.push(String(r.description).replace(/\s+/g, ' ').trim())
      return {
        id: String(r.seriesId || r.id || rank),
        title: rank + '. ' + r.title,
        summary: summaryParts.join('\n'),
        coverUrl: absUrl(r.cover),
        url: absUrl(r.href) || RANK_URL,
        tags: tags,
        badges: r.heatText ? { bottomLeft: String(r.heatText) } : undefined,
        metadata: {
          rank: rank,
          seriesId: r.seriesId ? String(r.seriesId) : undefined,
          episodeCount: Number(r.episodeCount) || undefined,
          isPaid: !!r.isPaid
        }
      }
    })
    if (!items.length) throw new Error('红果短剧榜单暂无数据，请稍后再试')
    return { items: items, pagination: { strategy: 'page', page: page, hasMore: page < 5 && items.length >= 20 } }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || RANK_URL)
    const blocks = []
    let title = '红果短剧', coverUrl
    try {
      const res = await $lib.http.get(url, {
        headers: { 'User-Agent': UA, 'Referer': RANK_URL, 'Accept-Language': 'zh-CN,zh;q=0.9' }, timeout: 15000
      })
      if (res.status < 400) {
        const info = findDramaInfo(extractRouterData(res.body), 0)
        if (info) {
          title = String(info.title) || title
          coverUrl = absUrl(info.cover)
          const ml = metaLine(info)
          if (ml) blocks.push({ type: 'text', content: ml })
          if (Array.isArray(info.tags) && info.tags.length) {
            blocks.push({ type: 'text', content: '标签：' + info.tags.map(String).join(' / ') })
          }
          if (info.description) {
            blocks.push({ type: 'divider' })
            blocks.push({ type: 'text', content: String(info.description).replace(/\s+/g, ' ').trim() })
          }
        }
        if (!blocks.length && $lib.cheerio) {
          const $ = $lib.cheerio.load(res.body)
          const ogTitle = $('meta[property="og:title"]').attr('content')
          if (ogTitle) title = ogTitle.replace(/_高清免费观看_红果短剧\s*$/, '').trim() || title
          coverUrl = coverUrl || $('meta[property="og:image"]').attr('content')
          let desc = $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content')
          if (desc) {
            desc = desc.replace(/^《[^》]*》高清在线观看，剧情[:：]\s*/, '').trim()
            blocks.push({ type: 'text', content: desc })
          }
        }
      }
    } catch (e) { /* 详情页取不到时降级为原站跳转，不报错 */ }
    blocks.push({ type: 'divider' })
    blocks.push({ type: 'text', content: '正片在红果短剧 App / 官网观看（免费与付费权益以红果为准），点右上角原页打开即可跳转。' })
    blocks.push({ type: 'text', content: '原站链接: ' + url })
    return { title: title, sourceName: '红果短剧', sourceUrl: url, coverUrl: coverUrl, blocks: blocks }
  }
}
