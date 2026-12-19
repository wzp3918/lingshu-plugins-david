// ==Plugin==
// id: douban-movie
// name: 豆瓣电影榜
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: 豆瓣热门电影榜单与评分
// sourceUrl: https://movie.douban.com
// categories: video
// tags: 电影,榜单,评分
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=movie.douban.com&sz=256
// ==EndPlugin==


const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
module.exports = {
  id: 'douban-movie', name: '豆瓣电影榜', version: '1.0.0',
  async fetchList(entry) {
    const page = Math.max(1, Number(entry && entry.page) || 1)
    const start = (page - 1) * 20
    const url = 'https://movie.douban.com/j/search_subjects?type=movie&tag=' + encodeURIComponent('热门') + '&sort=recommend&page_limit=20&page_start=' + start
    const res = await $lib.http.get(url, {
      headers: { 'User-Agent': UA, 'Referer': 'https://movie.douban.com/' }, timeout: 15000
    })
    if (res.status >= 400) throw new Error('豆瓣电影榜请求失败: HTTP ' + res.status)
    const json = JSON.parse(res.body)
    const items = (json.subjects || []).map((s, i) => ({
      id: String(s.id),
      title: s.title,
      summary: s.rate ? '豆瓣评分 ' + s.rate : '暂无评分',
      coverUrl: s.cover,
      coverWidth: s.cover_x, coverHeight: s.cover_y,
      url: s.url,
      tags: s.rate ? ['评分 ' + s.rate] : [],
      badges: s.rate ? { bottomLeft: '★ ' + s.rate } : undefined,
      metadata: { rank: start + i + 1, rating: Number(s.rate) || undefined, isNew: !!s.is_new }
    }))
    if (!items.length) throw new Error('豆瓣电影榜暂无数据')
    return { items, pagination: { strategy: 'page', page: page, hasMore: items.length >= 20 } }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const blocks = []
    let title = '豆瓣电影', coverUrl
    try {
      const res = await $lib.http.get(url, { headers: { 'User-Agent': UA, 'Referer': 'https://movie.douban.com/' }, timeout: 15000 })
      if (res.status < 400) {
        const $ = $lib.cheerio.load(res.body)
        title = $('meta[property="og:title"]').attr('content') || $('title').text().replace(/\(豆瓣\)\s*$/, '').trim() || title
        coverUrl = $('meta[property="og:image"]').attr('content')
        const desc = $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content')
        const info = $('#info').text().replace(/\s+/g, ' ').trim()
        const summary = $('#link-report-intra').text().replace(/\s+/g, ' ').trim() || desc
        if (info) blocks.push({ type: 'text', content: info })
        if (summary) { blocks.push({ type: 'divider' }); blocks.push({ type: 'text', content: summary }) }
      }
    } catch (e) { /* 详情页被拦截时降级为原站跳转 */ }
    if (!blocks.length) {
      blocks.push({ type: 'text', content: '影片详情在豆瓣原站查看，点右上角原页打开。' })
      blocks.push({ type: 'divider' })
      blocks.push({ type: 'text', content: '原站链接: ' + url })
    }
    return { title: title, sourceName: '豆瓣电影', sourceUrl: url, coverUrl: coverUrl, blocks: blocks }
  }
}
