// ==Plugin==
// id: kr36-flash
// name: 36氪快讯
// version: 1.0.0
// updatedAt: 2026-12-20
// author: G36002
// description: 36氪实时商业科技快讯
// sourceUrl: https://36kr.com/newsflashes
// categories: news
// tags: 快讯,商业,科技
// languages: zh-Hans
// contentRating: safe
// minRuntimeVersion: 1.7.0
// iconUrl: https://www.google.com/s2/favicons?domain=36kr.com&sz=256
// ==EndPlugin==


const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
async function fetchFlash() {
  const body = {
    partner_id: 'web', timestamp: Date.now(),
    param: { siteId: 1, platformId: 2, pageSize: 30, pageEvent: 0 }
  }
  const opts = { headers: { 'User-Agent': UA, 'Referer': 'https://36kr.com/newsflashes' }, timeout: 15000 }
  let res
  try {
    res = await $lib.http.post('https://gateway.36kr.com/api/mis/nav/newsflash/flow', body, opts)
  } catch (e) {
    // 部分运行环境 https 连接被网关断开时回退 http
    res = await $lib.http.post('http://gateway.36kr.com/api/mis/nav/newsflash/flow', body, opts)
  }
  if (res.status >= 400) throw new Error('36氪快讯请求失败: HTTP ' + res.status)
  try {
    const json = JSON.parse(res.body)
    return (json.data && json.data.itemList) || []
  } catch (e) {
    // 网关偶发截断响应时，抢救已完整返回的条目
    const items = []
    const re = /"itemId":(\d+),"itemType":\d+,"templateMaterial":\{"itemId":\d+,"templateType":\d+,"publishTime":(\d+),"widgetTitle":"((?:[^"\\]|\\.)*)","widgetContent":"((?:[^"\\]|\\.)*)"/g
    let m
    while ((m = re.exec(res.body)) !== null) {
      const unesc = t => { try { return JSON.parse('"' + t + '"') } catch (err) { return t } }
      items.push({ itemId: m[1], templateMaterial: { publishTime: Number(m[2]), widgetTitle: unesc(m[3]), widgetContent: unesc(m[4]) } })
    }
    if (items.length) return items
    throw e
  }
}
module.exports = {
  id: 'kr36-flash', name: '36氪快讯', version: '1.0.0',
  async fetchList(entry) {
    const list = await fetchFlash()
    const items = list.map(it => {
      const m = it.templateMaterial || {}
      const pub = Number(m.publishTime) || undefined
      return {
        id: String(it.itemId),
        title: m.widgetTitle || '36氪快讯',
        summary: (m.widgetContent || '').slice(0, 120),
        url: 'https://36kr.com/newsflashes/' + it.itemId,
        publishTime: pub,
        tags: pub ? [$lib.dayjs(pub).format('HH:mm')] : [],
        metadata: { publishTime: pub }
      }
    }).filter(x => x.title)
    if (!items.length) throw new Error('36氪快讯暂无数据')
    return { items }
  },
  async fetchDetail(entry) {
    const url = String((entry && entry.url) || '')
    const id = (url.match(/newsflashes\/(\d+)/) || [])[1]
    const list = await fetchFlash()
    const found = list.find(it => String(it.itemId) === String(id))
    if (!found) {
      return {
        title: '36氪快讯', sourceName: '36氪快讯', sourceUrl: url,
        blocks: [{ type: 'text', content: '这条快讯已滚出最新列表，请点右上角原页查看。' }]
      }
    }
    const m = found.templateMaterial || {}
    return {
      title: m.widgetTitle || '36氪快讯', sourceName: '36氪快讯', sourceUrl: url,
      publishTime: Number(m.publishTime) || undefined,
      blocks: [{ type: 'text', content: m.widgetContent || '' }]
    }
  }
}
