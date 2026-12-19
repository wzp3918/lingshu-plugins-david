// ==Plugin==
// id: weibo-hot
// name: 微博热搜
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: 微博实时热搜榜单与热度
// sourceUrl: https://s.weibo.com/top/summary?cate=realtimehot
// categories: news
// tags: 热搜,社交
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=weibo.com&sz=256
// ==EndPlugin==


const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
function fmtHot(n) {
  n = Number(n) || 0
  if (n >= 100000000) return (n / 100000000).toFixed(1) + '亿'
  if (n >= 10000) return (n / 10000).toFixed(1) + '万'
  return String(n)
}
module.exports = {
  id: 'weibo-hot', name: '微博热搜', version: '1.0.0',
  async fetchList(entry) {
    const res = await $lib.http.get('https://weibo.com/ajax/side/hotSearch', {
      headers: { 'User-Agent': UA, 'Referer': 'https://weibo.com/', 'X-Requested-With': 'XMLHttpRequest' }, timeout: 15000
    })
    if (res.status >= 400) throw new Error('微博热搜请求失败: HTTP ' + res.status + '（当前网络被微博访客系统拦截时会出现，换网络或稍后再试）')
    let json
    try { json = JSON.parse(res.body) } catch (e) { throw new Error('微博热搜返回异常（可能被访客系统拦截），稍后再试') }
    const list = (json.data && json.data.realtime) || []
    const items = list.filter(w => w && w.word).map((w, i) => ({
      id: String(i + 1) + '-' + w.word,
      title: (i + 1) + '. ' + w.word,
      summary: (w.num ? '热度 ' + fmtHot(w.num) : '') + (w.label_name ? ' · ' + w.label_name : ''),
      url: 'https://s.weibo.com/weibo?q=' + encodeURIComponent('#' + w.word + '#') + '&Refer=top',
      tags: [w.num ? '热度 ' + fmtHot(w.num) : '热搜'].concat(w.label_name ? [w.label_name] : []),
      metadata: { rank: i + 1, hotValue: w.num, word: w.word }
    }))
    if (!items.length) throw new Error('微博热搜暂无数据')
    return { items }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const m = url.match(/[?&]q=([^&]+)/)
    const word = m ? decodeURIComponent(m[1]).replace(/^#|#$/g, '') : '微博热搜'
    return {
      title: word, sourceName: '微博热搜', sourceUrl: url,
      blocks: [
        { type: 'text', content: '该话题的微博内容在微博原站查看，点右上角原页打开。' },
        { type: 'divider' },
        { type: 'text', content: '原站链接: ' + url }
      ]
    }
  }
}
