// ==Plugin==
// id: douyin-hot
// name: 抖音热榜
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: 抖音热榜话题与热度
// sourceUrl: https://www.douyin.com/hot
// categories: news
// tags: 热榜,短视频
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=douyin.com&sz=256
// ==EndPlugin==


const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
function fmtHot(n) {
  n = Number(n) || 0
  if (n >= 100000000) return (n / 100000000).toFixed(1) + '亿'
  if (n >= 10000) return (n / 10000).toFixed(1) + '万'
  return String(n)
}
module.exports = {
  id: 'douyin-hot', name: '抖音热榜', version: '1.0.0',
  async fetchList(entry) {
    const res = await $lib.http.get('https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/', {
      headers: { 'User-Agent': UA, 'Referer': 'https://www.douyin.com/hot' }, timeout: 15000
    })
    if (res.status >= 400) throw new Error('抖音热榜请求失败: HTTP ' + res.status)
    const json = JSON.parse(res.body)
    const list = json.word_list || []
    const items = list.map((w, i) => ({
      id: String(i + 1) + '-' + w.word,
      title: (i + 1) + '. ' + w.word,
      summary: '热度 ' + fmtHot(w.hot_value),
      url: 'https://www.douyin.com/search/' + encodeURIComponent(w.word),
      tags: ['热度 ' + fmtHot(w.hot_value)],
      metadata: { rank: i + 1, hotValue: w.hot_value, word: w.word }
    }))
    if (!items.length) throw new Error('抖音热榜暂无数据')
    return { items }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const m = url.match(/douyin\.com\/search\/([^/?#]+)/)
    const word = m ? decodeURIComponent(m[1]) : '抖音热榜'
    return {
      title: word, sourceName: '抖音热榜', sourceUrl: url,
      blocks: [
        { type: 'text', content: '该话题的视频内容在抖音原站查看，点右上角原页打开。' },
        { type: 'divider' },
        { type: 'text', content: '原站链接: ' + url }
      ]
    }
  }
}
