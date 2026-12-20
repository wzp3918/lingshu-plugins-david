// ==Plugin==
// id: ted-talks
// name: TED演讲
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: TED最新演讲，可在灵枢内直接播放（英文，含多语字幕轨）
// sourceUrl: https://www.ted.com/talks
// categories: video
// tags: 演讲,英文,TED
// languages: en
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=ted.com&sz=256
// ==EndPlugin==

// 数据源：TED 官网公开页面 __NEXT_DATA__（最新演讲列表与详情 hlsUrl），免登录。
// 播放为 TED 公开 HLS 地址，不绕登录/付费墙/DRM。

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Referer': 'https://www.ted.com/'
}

function extractNextData(html) {
  const m = String(html || '').match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return null
  try { return JSON.parse(m[1]) } catch (e) { return null }
}

function findHlsUrl(node, depth) {
  if (!node || typeof node !== 'object' || depth > 10) return null
  if (!Array.isArray(node)) {
    if (typeof node.hlsUrl === 'string' && node.hlsUrl.indexOf('.m3u8') >= 0) return node.hlsUrl
    if (node.resources && node.resources.hls && typeof node.resources.hls.stream === 'string') return node.resources.hls.stream
  }
  const vals = Array.isArray(node) ? node : Object.keys(node).map(function (k) { return node[k] })
  for (let i = 0; i < vals.length; i++) {
    const hit = findHlsUrl(vals[i], depth + 1)
    if (hit) return hit
  }
  return null
}

function findTalk(node, depth) {
  if (!node || typeof node !== 'object' || depth > 10) return null
  if (!Array.isArray(node) && node.slug && node.title && (node.description || node.duration)) return node
  const vals = Array.isArray(node) ? node : Object.keys(node).map(function (k) { return node[k] })
  for (let i = 0; i < vals.length; i++) {
    const hit = findTalk(vals[i], depth + 1)
    if (hit) return hit
  }
  return null
}

async function loadTalkPage(url) {
  const res = await $lib.http.get(url, { headers: HEADERS, timeout: 20000 })
  if (res.status >= 400) throw new Error('TED页面请求失败: HTTP ' + res.status)
  const data = extractNextData(res.body)
  if (!data) throw new Error('TED页面信息暂无法解析（页面结构可能已变更）')
  return data
}

module.exports = {
  id: 'ted-talks', name: 'TED演讲', version: '1.0.0',
  async fetchList(entry) {
    let rows = []
    const urls = ['https://www.ted.com/talks', 'https://www.ted.com/talks?sort=newest']
    for (let u = 0; u < urls.length && !rows.length; u++) {
      const res = await $lib.http.get(urls[u], { headers: HEADERS, timeout: 20000 })
      if (res.status >= 400) continue
      const data = extractNextData(res.body)
      const pp = data && data.props && data.props.pageProps
      if (pp && Array.isArray(pp.initialNewest)) rows = pp.initialNewest
      if (!rows.length && pp && pp.initial) {
        const vals = Object.keys(pp.initial).map(function (k) { return pp.initial[k] })
        for (let i = 0; i < vals.length; i++) {
          if (Array.isArray(vals[i]) && vals[i].length && vals[i][0] && vals[i][0].slug) { rows = vals[i]; break }
        }
      }
    }
    const items = rows.filter(function (r) { return r && r.slug && r.title }).map(function (r) {
      const cover = Array.isArray(r.primaryImageSet) && r.primaryImageSet[0] ? r.primaryImageSet[0].url : undefined
      const parts = []
      if (r.presenterDisplayName) parts.push(r.presenterDisplayName)
      if (r.duration) parts.push(Math.round(r.duration / 60) + ' 分钟')
      if (r.videoContext) parts.push(r.videoContext)
      const topics = r.topics && Array.isArray(r.topics.nodes) ? r.topics.nodes.map(function (t) { return t.name }).filter(Boolean).slice(0, 3) : []
      return {
        id: String(r.id || r.slug),
        title: r.title,
        summary: parts.join(' · '),
        coverUrl: cover,
        url: r.canonicalUrl || ('https://www.ted.com/talks/' + r.slug),
        publishTime: r.publishedAt ? Date.parse(r.publishedAt) : undefined,
        tags: topics,
        metadata: { duration: Number(r.duration) || undefined }
      }
    })
    if (!items.length) throw new Error('TED列表暂无数据，请稍后再试')
    return { items: items, pagination: { strategy: 'page', page: 1, hasMore: false } }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const data = await loadTalkPage(url)
    const talk = findTalk(data, 0) || {}
    const blocks = [
      { type: 'video', target: { action: 'play', url: url }, poster: talk.primaryImageSet && talk.primaryImageSet[0] ? talk.primaryImageSet[0].url : undefined, duration: Number(talk.duration) || undefined, platform: 'ted' },
      { type: 'heading', content: '演讲简介', level: 3 }
    ]
    if (talk.description) blocks.push({ type: 'text', content: String(talk.description) })
    const meta = []
    if (talk.presenterDisplayName) meta.push('演讲者: ' + talk.presenterDisplayName)
    if (talk.duration) meta.push('时长: ' + Math.round(talk.duration / 60) + ' 分钟')
    if (meta.length) { blocks.push({ type: 'divider' }); blocks.push({ type: 'text', content: meta.join('  |  ') }) }
    return {
      title: talk.title || 'TED演讲',
      sourceName: 'TED演讲',
      sourceUrl: url,
      author: talk.presenterDisplayName,
      coverUrl: talk.primaryImageSet && talk.primaryImageSet[0] ? talk.primaryImageSet[0].url : undefined,
      blocks: blocks
    }
  },
  async fetchPlayUrl(entry) {
    const url = String((entry && entry.url) || '')
    const data = await loadTalkPage(url)
    const hls = findHlsUrl(data, 0)
    if (!hls) throw new Error('TED未返回可播放地址')
    const talk = findTalk(data, 0) || {}
    return {
      url: hls,
      referer: 'https://www.ted.com/',
      platform: 'ted',
      duration: Number(talk.duration) || undefined
    }
  }
}
