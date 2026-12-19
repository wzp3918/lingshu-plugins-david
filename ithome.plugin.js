// ==Plugin==
// id: ithome
// name: IT之家
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: IT之家最新科技资讯
// sourceUrl: https://www.ithome.com
// categories: news
// tags: 科技,资讯
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=ithome.com&sz=256
// ==EndPlugin==


const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
function stripHtml(html) {
  const $ = $lib.cheerio.load(html || '')
  return $.root().text().replace(/\s+/g, ' ').trim()
}
module.exports = {
  id: 'ithome', name: 'IT之家', version: '1.0.0',
  async fetchList(entry) {
    const res = await $lib.http.get('https://www.ithome.com/rss/', {
      headers: { 'User-Agent': UA }, timeout: 15000
    })
    if (res.status >= 400) throw new Error('IT之家请求失败: HTTP ' + res.status)
    const $ = $lib.cheerio.load(res.body, { xmlMode: true })
    const items = []
    $('item').each((i, el) => {
      const $el = $(el)
      const title = $el.find('title').first().text().trim()
      const link = $el.find('link').first().text().trim()
      if (!title || !link) return
      const descHtml = $el.find('description').first().text()
      const img = (descHtml.match(/<img[^>]+src="([^"]+)"/) || [])[1]
      const pub = Date.parse($el.find('pubDate').first().text().trim())
      items.push({
        id: link, title: title,
        summary: stripHtml(descHtml).slice(0, 120),
        coverUrl: img, url: link,
        publishTime: isNaN(pub) ? undefined : pub,
        badges: isNaN(pub) ? undefined : { topRight: { text: { value: pub, format: 'relative' } } }
      })
    })
    if (!items.length) throw new Error('IT之家暂无数据')
    return { items: items.slice(0, 50) }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const res = await $lib.http.get(url, { headers: { 'User-Agent': UA, 'Referer': 'https://www.ithome.com/' }, timeout: 15000 })
    if (res.status >= 400) throw new Error('IT之家文章请求失败: HTTP ' + res.status)
    const $ = $lib.cheerio.load(res.body)
    const title = $('h1').first().text().trim() || $('title').text().trim()
    const blocks = []
    let coverUrl
    const root = $('#paragraph').length ? $('#paragraph') : $('.post_content').first()
    root.find('p, img, h2, h3').each((i, el) => {
      const $el = $(el)
      const tag = String((el && (el.tagName || el.name)) || '').toLowerCase()
      if (tag === 'img') {
        const src = $el.attr('data-original') || $el.attr('src')
        if (src && !/\.gif($|\?)/.test(src)) { if (!coverUrl) coverUrl = src; blocks.push({ type: 'image', url: src }) }
        return
      }
      const text = $el.text().trim()
      if (text) blocks.push({ type: tag === 'p' ? 'text' : 'heading', content: text, level: tag === 'h2' ? 2 : 3 })
    })
    if (!blocks.length) blocks.push({ type: 'text', content: '正文解析失败，请点右上角原页查看。' })
    return { title: title, sourceName: 'IT之家', sourceUrl: url, coverUrl: coverUrl, blocks: blocks }
  }
}
